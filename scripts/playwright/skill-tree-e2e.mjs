/**
 * Headless Playwright E2E for the Skills tree, abilities, keystones, and related raid stats.
 * Starts Vite if SCORMA_URL is not already serving. Screenshots go to /opt/cursor/artifacts.
 *
 * Playwright is not a package.json dependency (same as other repo shot scripts).
 * If missing: npm install --no-save playwright && npx playwright install chromium
 */
import '../stub-location.mjs';
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { SAVE_KEY } from '../../src/config.js';
import {
  SKILL_TREE_VER, NODES, NEIGHBORS, ACTIVES, allNodeIds, canUnlock, spentPoints, nodeCost,
} from '../../src/data/attributes.js';
import { resolveArtifactsDir } from '../artifactsDir.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = resolveArtifactsDir();

const PORT = Number(process.env.SCORMA_PORT || 5173);
const BASE = process.env.SCORMA_URL || `http://127.0.0.1:${PORT}/scorma-crawler/`;
const PAGE_URL = `${BASE}${BASE.includes('?') ? '&' : '?'}debug=1`;

const ACTIVE_IDS = Object.keys(ACTIVES);

function isNoise(msg) {
  const s = String(msg || '');
  return /favicon|DevTools|Download the React|CursorBrowser|vite.*hmr|Failed to load resource.*favicon|\[vite\]/i.test(s);
}

async function waitForServer(url, ms = 30000) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    try {
      const res = await fetch(url, { redirect: 'manual' });
      if (res.ok || res.status === 304 || res.status === 404) return;
    } catch (_) { /* retry */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`server not reachable: ${url}`);
}

async function ensureVite() {
  try {
    await waitForServer(BASE, 1200);
    return null;
  } catch (_) { /* start our own */ }
  const child = spawn('npx', ['vite', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env },
    detached: true,
  });
  let log = '';
  child.stdout.on('data', (d) => { log += d; });
  child.stderr.on('data', (d) => { log += d; });
  try {
    await waitForServer(BASE, 30000);
  } catch (e) {
    child.kill('SIGTERM');
    throw new Error(`${e.message}\n${log}`);
  }
  return child;
}

function baseSave(extra = {}) {
  return {
    version: 6,
    name: 'TreeTester',
    nameSet: true,
    credits: 99999,
    xp: 0,
    level: 20,
    attrPoints: 400,
    attrNodes: ['core'],
    skillTreeVer: SKILL_TREE_VER,
    abilityLoadout: [null, null, null],
    keystoneToggles: {},
    stash: [
      { uid: 'w1', id: 'gun_scrap_smg', qty: 1 },
      { uid: 'a1', id: 'ammo_light', qty: 80 },
      { uid: 'm1', id: 'c_medkit', qty: 3 },
    ],
    stashUpgrades: 0,
    loadoutPresets: [],
    loadout: {
      primary: { uid: 'eq1', id: 'gun_scrap_smg', qty: 1 },
      secondary: null, melee: null, kit: null,
      helmet: null, vest: null, boots: null,
      quick1: { uid: 'q1', id: 'c_medkit', qty: 2 },
      quick2: null, quick3: null, quick4: null, quick5: null, quick6: null,
      safe1: null, bag: [],
    },
    freeKit: false,
    freeLoadout: false,
    lore: [],
    unlockedBlueprints: [],
    stats: { raids: 0, extractions: 0, deaths: 0, kills: 0, bossKills: 0, creditsEarned: 0 },
    settings: { sound: false, shake: false, lowFx: false },
    cosmetics: {},
    selectedMap: 'training',
    traderDay: -1,
    traderStock: null,
    ...extra,
  };
}

function unlockUntil(minSpent, { skip = [] } = {}) {
  const skipSet = new Set(skip);
  const active = ['core'];
  let guard = 0;
  while (spentPoints(active) < minSpent && guard++ < 500) {
    const next = allNodeIds().find((id) => {
      if (active.includes(id) || skipSet.has(id)) return false;
      if (NODES[id].type === 'Slot') return false;
      return canUnlock(id, active);
    });
    if (!next) throw new Error(`could not reach ${minSpent} spent points (now ${spentPoints(active)})`);
    active.push(next);
  }
  return active;
}

function unlockIncluding(ids) {
  const want = new Set(ids);
  const active = ['core'];
  let guard = 0;
  while ([...want].some((id) => !active.includes(id)) && guard++ < 800) {
    const next = allNodeIds().find((id) => {
      if (active.includes(id)) return false;
      if (!canUnlock(id, active)) return false;
      if (want.has(id)) return true;
      // Prefer a neighbor of a still-missing target.
      return [...want].some((t) => !active.includes(t) && NEIGHBORS[t]?.has(id));
    }) || allNodeIds().find((id) => !active.includes(id) && canUnlock(id, active) && NODES[id].type !== 'Slot');
    if (!next) break;
    active.push(next);
  }
  const missing = [...want].filter((id) => !active.includes(id));
  if (missing.length) throw new Error(`could not unlock ${missing.join(', ')}`);
  return active;
}

async function clickNav(page, label) {
  const tab = page.locator('.top-nav-tab', { hasText: new RegExp(`^${label}$`) });
  await tab.first().click();
  await page.waitForTimeout(250);
}

async function openSkills(page) {
  await clickNav(page, 'Skills');
  await page.waitForSelector('svg.tree-svg', { timeout: 8000 });
}

async function nodeScreenPoint(page, nodeId) {
  return page.evaluate((id) => {
    const g = document.querySelector(`[data-node="${id}"]`);
    if (!g) return null;
    const hit = g.querySelector('.node-hit') || g.querySelector('.node-shape') || g;
    const r = hit.getBoundingClientRect();
    if (!r.width && !r.height) return null;
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, nodeId);
}

async function bringNodeOnScreen(page, id) {
  const svg = page.locator('svg.tree-svg');
  for (let i = 0; i < 10; i++) {
    const box = await svg.boundingBox();
    const pt = await nodeScreenPoint(page, id);
    if (box && pt
      && pt.x > box.x + 24 && pt.x < box.x + box.width - 24
      && pt.y > box.y + 24 && pt.y < box.y + box.height - 24) {
      return pt;
    }
    if (!box || !pt) throw new Error(`node ${id} is not on the tree`);
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx + (cx - pt.x) * 0.6, cy + (cy - pt.y) * 0.6, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(80);
  }
  const pt = await nodeScreenPoint(page, id);
  if (!pt) throw new Error(`could not bring ${id} on screen`);
  return pt;
}

async function clickNode(page, id) {
  const pt = await bringNodeOnScreen(page, id);
  await page.mouse.move(pt.x, pt.y);
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForTimeout(200);
  return pt;
}

async function applySave(page, data) {
  await page.evaluate(({ key, data }) => {
    localStorage.setItem(key, JSON.stringify(data));
  }, { key: SAVE_KEY, data });
  await page.goto(PAGE_URL, { waitUntil: 'networkidle' });
  await page.waitForTimeout(300);
  const start = page.getByRole('button', { name: 'Start' });
  if (await start.count()) {
    await start.click();
    await page.waitForTimeout(300);
  }
}

async function panelText(page) {
  return page.locator('.tree-panel, .stash-side').innerText();
}

async function pressBind(page, key) {
  await page.keyboard.down(key);
  await page.waitForTimeout(90);
  await page.keyboard.up(key);
  await page.waitForTimeout(120);
}

async function waitRaid(page) {
  await page.waitForFunction(() => {
    const sc = window.__scorma;
    const raid = sc?.game?.scene?.getScene('Raid');
    return !!(raid && sc.game.scene.isActive('Raid') && raid.me && raid.hud);
  }, null, { timeout: 25000 });
  await page.waitForTimeout(400);
}

async function startRaid(page, biomeId, opts = {}) {
  await page.evaluate(({ biomeId, opts }) => {
    window.__scorma.app.soloRaid(biomeId, opts);
  }, { biomeId, opts });
  await waitRaid(page);
}

async function leaveRaid(page) {
  await page.evaluate(() => window.__scorma.app.stash('lobby'));
  await page.waitForTimeout(300);
}

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch (e) {
  console.error('playwright is not installed. Run: npm install --no-save playwright && npx playwright install chromium');
  process.exit(1);
}

const vite = await ensureVite();
const errors = [];
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
page.on('console', (msg) => {
  const text = msg.text();
  if ((msg.type() === 'error' || /texture|missing/i.test(text)) && !isNoise(text)) {
    errors.push(`${msg.type()}: ${text}`);
  }
});

try {
  await page.goto(PAGE_URL, { waitUntil: 'networkidle' });
  await applySave(page, baseSave());

  const navLabels = await page.locator('.top-nav-tab').allTextContents();
  if (!navLabels.includes('Skills')) throw new Error(`Skills tab missing: ${navLabels.join(', ')}`);
  if (navLabels.includes('Skill Tree')) throw new Error('old Skill Tree tab label is still present');

  await openSkills(page);
  const nodeCount = await page.locator('[data-node]').count();
  if (nodeCount !== 284) throw new Error(`expected 284 skill tree nodes, got ${nodeCount}`);
  const labeled = await page.locator('svg.tree-svg text').count();
  if (labeled !== 0) throw new Error(`skill tree should be icon-only, found ${labeled} text labels`);
  const icons = await page.locator('svg.tree-svg .node-icon').count();
  if (icons !== 284) throw new Error(`expected 284 compound icons on nodes, got ${icons}`);
  const iconAudit = await page.evaluate(() => {
    const nodes = [...document.querySelectorAll('svg.tree-svg .node')];
    const bad = [];
    for (const g of nodes) {
      const id = g.getAttribute('data-node');
      const icon = g.querySelector('.node-icon');
      if (!icon) { bad.push(`${id}: missing icon`); continue; }
      const vb = icon.getAttribute('viewBox') || '';
      if (!/^-?\d+(\.\d+)?\s+-?\d+(\.\d+)?\s+\d+(\.\d+)?\s+\d+(\.\d+)?$/.test(vb.trim())) {
        bad.push(`${id}: bad viewBox ${vb}`);
      }
      const kids = icon.querySelectorAll('path, circle, rect, g, polygon, line');
      if (!kids.length) bad.push(`${id}: empty icon`);
      const bb = icon.getBBox?.();
      if (bb && (bb.width < 0.5 || bb.height < 0.5)) bad.push(`${id}: 0x0 bbox`);
    }
    return { total: nodes.length, bad };
  });
  if (iconAudit.bad.length) {
    throw new Error(`broken live icons (${iconAudit.bad.length}): ${iconAudit.bad.slice(0, 20).join('; ')}`);
  }

  await page.getByRole('button', { name: 'Fit All' }).click();
  await page.waitForTimeout(200);
  const stateLegend = await page.locator('.tree-state-legend').count();
  if (!stateLegend) throw new Error('missing Unlocked/Available/Locked state legend');
  await page.screenshot({ path: path.join(OUT, 'skill-tree-ui.png'), fullPage: false });
  await page.locator('.tree-stage').screenshot({ path: path.join(OUT, 'skill-tree-full.png') });

  // Zoomed branch closeups: pan to a core-adjacent hub, wheel-zoom in, screenshot.
  const branchHubs = {
    combat: 'combat_weapon_damage_1',
    arcane: 'arcane_spell_damage_1',
    surv: 'surv_shield_capacity_1',
    mobility: 'mobility_max_stamina_1',
    tech: 'tech_carry_weight_1',
  };
  for (const [branch, hubId] of Object.entries(branchHubs)) {
    const pt = await bringNodeOnScreen(page, hubId);
    await page.mouse.move(pt.x, pt.y);
    for (let z = 0; z < 6; z++) {
      await page.mouse.wheel(0, -180);
      await page.waitForTimeout(40);
    }
    await page.waitForTimeout(100);
    await page.locator('.tree-stage').screenshot({ path: path.join(OUT, `skill-tree-branch-${branch}.png`) });
    await page.getByRole('button', { name: 'Fit All' }).click();
    await page.waitForTimeout(80);
  }

  const hoverId = await page.evaluate(() => {
    const avail = document.querySelector('[data-node].available');
    return (avail || document.querySelector('[data-node="core"]'))?.getAttribute('data-node');
  });
  const hp = await bringNodeOnScreen(page, hoverId);
  await page.mouse.move(hp.x, hp.y);
  await page.waitForTimeout(180);
  const tipVisible = await page.locator('.tree-tip').evaluate((el) => !el.hidden && (el.textContent || '').length > 0);
  if (!tipVisible) throw new Error('hover did not show tooltip');
  await page.screenshot({ path: path.join(OUT, 'skill-tree-hover.png') });

  await clickNode(page, hoverId);
  const panel = await panelText(page);
  if (!/Unlock|Unlocked|Cost:|Prerequisites|Core/i.test(panel)) {
    throw new Error(`side panel missing details: ${panel.slice(0, 240)}`);
  }
  await page.screenshot({ path: path.join(OUT, 'skill-tree-panel.png') });

  const creditsBeforeUnlock = await page.evaluate(() => window.__scorma.save.data.credits);
  const unlockTarget = await page.evaluate(() => {
    const avail = [...document.querySelectorAll('[data-node].available')].find((g) => g.getAttribute('data-kind') === 'stat');
    return avail?.getAttribute('data-node') || null;
  });
  if (!unlockTarget) throw new Error('no available stat node to unlock');
  await clickNode(page, unlockTarget);
  await page.getByRole('button', { name: /^Unlock/ }).first().click();
  await page.waitForTimeout(200);
  const unlocked = await page.evaluate((id) => window.__scorma.save.data.attrNodes.includes(id), unlockTarget);
  if (!unlocked) throw new Error(`Unlock did not add ${unlockTarget}`);

  await clickNode(page, unlockTarget);
  const respecBtn = page.getByRole('button', { name: /Respec \(120\)/ });
  if (!(await respecBtn.count())) throw new Error('respec button missing 120 cr cost');
  await respecBtn.click();
  await page.getByRole('button', { name: /^Respec$/ }).click();
  await page.waitForTimeout(250);
  const afterRespec = await page.evaluate((id) => ({
    has: window.__scorma.save.data.attrNodes.includes(id),
    credits: window.__scorma.save.data.credits,
  }), unlockTarget);
  if (afterRespec.has) throw new Error('respec did not remove the node');
  if (afterRespec.credits !== creditsBeforeUnlock - 120) {
    throw new Error(`respec cost ${creditsBeforeUnlock - afterRespec.credits}, expected 120`);
  }

  // Slot II stays locked until requireSpent (15) points are spent, then unlocks from the side panel.
  // Build an exact under-threshold set (avoid unlockUntil overshoot past the gate).
  const slot2Need = 15;
  const under = (() => {
    const nodes = ['core'];
    while (spentPoints(nodes) < slot2Need - 1) {
      const next = allNodeIds().find((id) => {
        if (nodes.includes(id) || NODES[id].type === 'Slot') return false;
        if (!canUnlock(id, nodes)) return false;
        const cost = NODES[id].cost || 1;
        return spentPoints(nodes) + cost <= slot2Need - 1;
      });
      if (!next) break;
      nodes.push(next);
    }
    return nodes;
  })();
  if (spentPoints(under) >= slot2Need) throw new Error(`under-threshold set overshot: ${spentPoints(under)}`);
  await applySave(page, baseSave({ attrNodes: under, attrPoints: 200 }));
  await openSkills(page);
  await clickNode(page, 'slot_2');
  let slotPanel = await panelText(page);
  if (await page.getByRole('button', { name: /^Unlock/ }).count()) {
    throw new Error(`slot II unlock button should be hidden before ${slot2Need} points (spent=${spentPoints(under)}): ${slotPanel.slice(0, 240)}`);
  }
  if (!/Unlockable once|Needs \d+ points spent|Requires \d+ points spent/i.test(slotPanel)) {
    throw new Error(`slot II should show gated copy at ${spentPoints(under)} spent: ${slotPanel.slice(0, 240)}`);
  }

  await applySave(page, baseSave({ attrNodes: unlockUntil(slot2Need), attrPoints: 200 }));
  await openSkills(page);
  await clickNode(page, 'slot_2');
  await page.getByRole('button', { name: /^Unlock/ }).first().click();
  await page.waitForTimeout(200);
  if (!(await page.evaluate(() => window.__scorma.save.data.attrNodes.includes('slot_2')))) {
    throw new Error(`slot II did not unlock at ${slot2Need} spent points`);
  }

  // slot_3 requireSpent is 35 (see SLOT_NODES in attributes.js)
  const slot3Need = 35;
  const under3 = (() => {
    const nodes = ['core'];
    while (spentPoints(nodes) < slot3Need - 1) {
      const next = allNodeIds().find((id) => {
        if (nodes.includes(id) || NODES[id].type === 'Slot') return false;
        if (!canUnlock(id, nodes)) return false;
        const cost = NODES[id].cost || 1;
        return spentPoints(nodes) + cost <= slot3Need - 1;
      });
      if (!next) break;
      nodes.push(next);
    }
    return nodes;
  })();
  await applySave(page, baseSave({ attrNodes: under3, attrPoints: 200 }));
  await openSkills(page);
  await clickNode(page, 'slot_3');
  slotPanel = await panelText(page);
  if (await page.getByRole('button', { name: /^Unlock/ }).count()) {
    throw new Error(`slot III unlock should be hidden before ${slot3Need} spent: ${slotPanel.slice(0, 240)}`);
  }

  await applySave(page, baseSave({ attrNodes: unlockUntil(slot3Need, { skip: ['slot_2', 'slot_3'] }), attrPoints: 200 }));
  await openSkills(page);
  await clickNode(page, 'slot_3');
  await page.getByRole('button', { name: /^Unlock/ }).first().click();
  await page.waitForTimeout(200);
  if (!(await page.evaluate(() => window.__scorma.save.data.attrNodes.includes('slot_3')))) {
    throw new Error(`slot III did not unlock at ${slot3Need} spent points`);
  }

  // Keystone On/Off persists and marks the node.
  const keyId = 'surv_keystone_second_wind';
  const keyNodes = unlockIncluding([keyId]);
  await applySave(page, baseSave({ attrNodes: keyNodes, attrPoints: 80, keystoneToggles: { [keyId]: true } }));
  await openSkills(page);
  await clickNode(page, keyId);
  const toggle = page.locator('.tree-keystone-toggle');
  if (!(await toggle.count())) throw new Error('keystone toggle missing');
  await toggle.click();
  await page.waitForTimeout(200);
  const toggled = await page.evaluate((id) => ({
    off: window.__scorma.save.data.keystoneToggles[id] === false,
    marked: document.querySelector(`[data-node="${id}"]`)?.classList.contains('keystone-off'),
    label: document.querySelector('.tree-keystone-toggle')?.textContent || '',
  }), keyId);
  if (!toggled.off || !toggled.marked || !/Off/.test(toggled.label)) {
    throw new Error(`keystone toggle did not turn off: ${JSON.stringify(toggled)}`);
  }

  // Equip an unlocked active into slot 1.
  const activeId = 'combat_active_point_blank_blast';
  await applySave(page, baseSave({
    attrNodes: unlockIncluding([activeId]),
    attrPoints: 80,
    abilityLoadout: [null, null, null],
  }));
  await openSkills(page);
  await clickNode(page, activeId);
  await page.getByRole('button', { name: /^Slot 1/ }).click();
  await page.waitForTimeout(200);
  const equipped = await page.evaluate(() => window.__scorma.save.data.abilityLoadout[0]);
  if (equipped !== activeId) throw new Error(`equip failed, slot 1 is ${equipped}`);

  // Search and branch filter still leave the tree mounted.
  await page.locator('.tree-search').fill('Slot');
  await page.waitForTimeout(200);
  const hits = await page.locator('[data-node].search-hit').count();
  if (hits < 1) throw new Error('search did not highlight slot nodes');
  await page.locator('.tree-search').fill('');
  await page.waitForTimeout(150);

  // Default Z/X/C binds, then rebind ability 1.
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.waitForTimeout(300);
  const settingsText = await page.locator('.panel').innerText();
  if (!/\bZ\b/.test(settingsText) || !/\bX\b/.test(settingsText) || !/\bC\b/.test(settingsText)) {
    throw new Error('settings missing Z/X/C ability binds');
  }
  if (!/Active ability 1/i.test(settingsText)) throw new Error('settings missing Active ability 1');
  await page.locator('[data-bind="ability1"] .bind-key').click();
  await page.keyboard.press('v');
  await page.waitForTimeout(150);
  await page.getByRole('button', { name: 'Save' }).click();
  await page.waitForTimeout(200);
  const rebound = await page.evaluate(() => JSON.parse(localStorage.getItem('scorma.keybinds') || '{}').ability1);
  if (rebound !== 'V') throw new Error(`ability 1 rebind failed, got ${rebound}`);
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.waitForTimeout(200);
  await page.getByRole('button', { name: /Reset controls to defaults/ }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await page.waitForTimeout(200);

  // Training raid: HUD slots, fire abilities, keystone toggle, medic heal speed.
  const xpNodes = allNodeIds().filter((id) => NODES[id].stat === 'xp');
  const healNodes = allNodeIds().filter((id) => NODES[id].stat === 'healUse');
  const combatSave = baseSave({
    attrNodes: [...new Set([
      ...unlockIncluding([...ACTIVE_IDS, keyId, 'slot_2', 'slot_3']),
      ...xpNodes,
      ...healNodes,
    ])],
    attrPoints: 40,
    abilityLoadout: ['combat_active_point_blank_blast', 'mobility_active_burst_sprint', 'tech_active_tactical_scan'],
    keystoneToggles: { [keyId]: true },
    loadout: {
      primary: { uid: 'eq1', id: 'gun_scrap_smg', qty: 1 },
      secondary: null, melee: null,
      kit: { uid: 'kit1', id: 'kit_medic_4', qty: 1 },
      helmet: null, vest: null, boots: null,
      quick1: { uid: 'q1', id: 'c_medkit', qty: 2 },
      quick2: null, quick3: null, quick4: null, quick5: null, quick6: null,
      safe1: null,
      bag: [{ uid: 'a2', id: 'ammo_light', qty: 40 }],
    },
  });
  // Slot nodes require spent thresholds; unlockIncluding may add them only if reachable.
  if (spentPoints(combatSave.attrNodes) < slot3Need) {
    throw new Error(`combat save spent ${spentPoints(combatSave.attrNodes)}, need ${slot3Need} for slot III`);
  }
  if (!combatSave.attrNodes.includes('slot_2') || !combatSave.attrNodes.includes('slot_3')) {
    throw new Error('combat save is missing ability slots');
  }
  await applySave(page, combatSave);
  await startRaid(page, 'training', { trainingMonsters: true });
  // Wait for ability HUD to paint (first raid tick after bake).
  await page.waitForSelector('.hud-abilities .ability-slot', { timeout: 10000 });
  await page.waitForTimeout(400);

  const hud = await page.evaluate(() => {
    const slots = [...document.querySelectorAll('.ability-slot')];
    const me = window.__scorma.game.scene.getScene('Raid')?.me;
    return {
      count: slots.length,
      binds: slots.map((el) => el.querySelector('.ab-bind')?.textContent || ''),
      names: slots.map((el) => el.querySelector('.ab-name')?.textContent || ''),
      slotsStat: me?.stats?.activeSlots,
      heal: me?.stats?.healUseSpeed,
      xpMul: me?.stats?.xpMul,
    };
  });
  if (hud.count !== 3) throw new Error(`HUD should show 3 ability slots, got ${hud.count} (activeSlots=${hud.slotsStat})`);
  if (hud.binds.join('') !== 'ZXC') throw new Error(`HUD binds ${hud.binds.join(',')}, expected Z X C`);
  if (!(hud.heal < 0.75)) throw new Error(`medic + tree heal speed should beat 0.75, got ${hud.heal}`);

  await page.evaluate(() => {
    const me = window.__scorma.game.scene.getScene('Raid').me;
    me.mana = me.stats.mana;
    me.hp = Math.max(1, me.stats.hp - 20);
  });

  for (const id of ACTIVE_IDS) {
    const fired = await page.evaluate(async (abilityId) => {
      const raid = window.__scorma.game.scene.getScene('Raid');
      const me = raid.me;
      window.__scorma.save.data.abilityLoadout = [abilityId, null, null];
      me.abilityCd = {};
      me.mana = Math.max(me.stats.mana || 0, 80);
      if (abilityId === 'combat_active_breach_charge') return { skip: true };
      return { skip: false };
    }, id);
    if (fired.skip) continue;
    await pressBind(page, 'z');
    const cd = await page.evaluate((abilityId) => {
      const me = window.__scorma.game.scene.getScene('Raid').me;
      return me.abilityCd?.[abilityId] || 0;
    }, id);
    if (!(cd > 0)) {
      const why = await page.evaluate((abilityId) => {
        const raid = window.__scorma.game.scene.getScene('Raid');
        const me = raid.me;
        return {
          abilityId,
          mana: me.mana,
          max: me.stats.mana,
          paused: raid.paused,
          dead: me.dead,
          loadout: window.__scorma.save.data.abilityLoadout,
          unlocked: window.__scorma.save.data.attrNodes.includes(abilityId),
          slots: me.stats.activeSlots,
        };
      }, id);
      throw new Error(`${id} did not start a cooldown ${JSON.stringify(why)}`);
    }
  }

  await page.evaluate(() => {
    window.__scorma.save.data.abilityLoadout = [
      'mobility_active_burst_sprint',
      'tech_active_emp_pulse',
      'surv_active_fortify',
    ];
    const me = window.__scorma.game.scene.getScene('Raid').me;
    me.abilityCd = {};
  });
  await pressBind(page, 'x');
  await pressBind(page, 'c');
  const multi = await page.evaluate(() => {
    const me = window.__scorma.game.scene.getScene('Raid').me;
    return {
      x: me.abilityCd.tech_active_emp_pulse || 0,
      c: me.abilityCd.surv_active_fortify || 0,
      hudCd: [...document.querySelectorAll('.ability-slot .ab-cdt')].map((el) => el.textContent),
    };
  });
  if (!(multi.x > 0) || !(multi.c > 0)) throw new Error(`X/C did not fire slotted abilities: ${JSON.stringify(multi)}`);
  if (!multi.hudCd.length) throw new Error('HUD did not show ability cooldowns');

  await page.evaluate(() => {
    window.__scorma.save.data.abilityLoadout = ['mobility_active_burst_sprint', 'tech_active_emp_pulse', 'surv_active_fortify'];
  });
  await pressBind(page, 'z');
  await page.screenshot({ path: path.join(OUT, 'hud-abilities.png') });
  const hudBox = await page.locator('.hud-br').boundingBox();
  if (hudBox) {
    await page.screenshot({
      path: path.join(OUT, 'hud-abilities-close.png'),
      clip: {
        x: Math.max(0, hudBox.x - 12),
        y: Math.max(0, hudBox.y - 12),
        width: Math.min(hudBox.width + 24, 1400 - Math.max(0, hudBox.x - 12)),
        height: Math.min(hudBox.height + 24, 900 - Math.max(0, hudBox.y - 12)),
      },
    });
  }

  const medic = await page.evaluate(() => {
    const me = window.__scorma.game.scene.getScene('Raid').me;
    me.usingItem = 0;
    me.hp = Math.max(1, me.stats.hp - 30);
    const item = me.inv.eq.quick1;
    const ok = me.useConsumable(item);
    return { ok, total: me.usingItemTotal, speed: me.stats.healUseSpeed };
  });
  const expectedUse = Math.max(0.08, 1.5 * medic.speed);
  if (!medic.ok || Math.abs(medic.total - expectedUse) > 0.02) {
    throw new Error(`medic heal channel ${JSON.stringify(medic)} expected ${expectedUse}`);
  }

  const windOn = await page.evaluate(async () => {
    const raid = window.__scorma.game.scene.getScene('Raid');
    const me = raid.me;
    window.__scorma.save.data.keystoneToggles.surv_keystone_second_wind = true;
    me.keystoneState = {};
    me.hp = me.stats.hp * 0.1;
    await new Promise((r) => setTimeout(r, 250));
    return !!me.keystoneState.secondWindUsed;
  });
  if (!windOn) throw new Error('Second Wind did not fire while toggled on');

  const windOff = await page.evaluate(async () => {
    const me = window.__scorma.game.scene.getScene('Raid').me;
    window.__scorma.save.data.keystoneToggles.surv_keystone_second_wind = false;
    me.keystoneState = { secondWindUsed: false };
    me.hp = me.stats.hp * 0.1;
    await new Promise((r) => setTimeout(r, 250));
    return !!me.keystoneState.secondWindUsed;
  });
  if (windOff) throw new Error('Second Wind fired while toggled off');

  await leaveRaid(page);

  // Real raid: Breach Charge, kill XP, Heart Seed nest drop.
  const raidSave = baseSave({
    attrNodes: combatSave.attrNodes,
    attrPoints: 40,
    abilityLoadout: ['combat_active_breach_charge', null, null],
    keystoneToggles: {},
    loadout: combatSave.loadout,
  });
  await applySave(page, raidSave);
  await startRaid(page, 'roots');

  const breach = await page.evaluate(() => {
    const raid = window.__scorma.game.scene.getScene('Raid');
    const me = raid.me;
    let target = null;
    for (const b of raid.breaches.values()) {
      if (b.broken) continue;
      const crack = (b.room.cracks || [])[0];
      if (!crack) continue;
      target = { x: crack[0] * 16 + 8, y: crack[1] * 16 + 8 };
      break;
    }
    if (!target) {
      for (const c of raid.containers.values()) {
        if (c.opened) continue;
        if (c.sealed || c.kind === 'breach' || (c.vineLocked && !c.vinesCut)) {
          target = { x: c.wx, y: c.wy };
          break;
        }
      }
    }
    if (!target) return { ok: false, reason: 'no breach target' };
    const x = target.x - 18;
    const y = target.y;
    me.sprite.setPosition(x, y);
    me.sprite.body?.reset?.(x, y);
    me.aim = 0;
    me.aimPointX = target.x;
    me.aimPointY = target.y;
    raid.autoAim = { x: target.x, y: target.y };
    me.abilityCd = {};
    window.__scorma.save.data.abilityLoadout = ['combat_active_breach_charge', null, null];
    return { ok: true, target, px: me.x, py: me.y };
  });
  if (!breach.ok) throw new Error(`roots raid has no breach target: ${breach.reason}`);
  await page.waitForTimeout(120);
  await pressBind(page, 'z');
  const breachCd = await page.evaluate((target) => {
    const raid = window.__scorma.game.scene.getScene('Raid');
    const me = raid.me;
    return {
      cd: me.abilityCd?.combat_active_breach_charge || 0,
      x: me.x, y: me.y, aim: me.aim, target,
      dist: Math.hypot(me.x - target.x, me.y - target.y),
    };
  }, breach.target);
  if (!(breachCd.cd > 0)) throw new Error(`Breach Charge did not fire (${JSON.stringify(breachCd)})`);

  const xpGain = await page.evaluate(() => {
    const raid = window.__scorma.game.scene.getScene('Raid');
    const me = raid.me;
    const enemy = [...raid.enemies.values()].find((e) => !e.dead && e.def && !e.def.dummy);
    if (!enemy) return { ok: false, reason: 'no enemy' };
    const before = me.xp;
    const raw = enemy.def.xp || 0;
    const mul = me.stats.xpMul;
    raid.damageEnemy(enemy, {
      amount: 99999, element: 'physical', isBullet: true, ap: 1, knock: 0, angle: 0, from: me.id,
    });
    return { ok: true, gained: me.xp - before, expect: Math.round(raw * mul), mul, raw };
  });
  if (!xpGain.ok) throw new Error(xpGain.reason);
  if (xpGain.gained !== xpGain.expect) {
    throw new Error(`kill XP ${xpGain.gained} != ${xpGain.expect} (mul ${xpGain.mul}, raw ${xpGain.raw})`);
  }
  if (!(xpGain.mul > 1)) throw new Error(`xp nodes did not raise xpMul (${xpGain.mul})`);

  const seed = await page.evaluate(() => {
    const raid = window.__scorma.game.scene.getScene('Raid');
    const me = raid.me;
    const nest = [...raid.enemies.values()].find((e) => e.nest && !e.dead);
    if (!nest) return { ok: false, reason: `no nest enemy among ${raid.enemies.size}` };
    const before = [...raid.pickups.values()].filter((p) => p.item?.id === 'quest_heart_seed').length;
    raid.hostRng.chance = () => true;
    raid.damageEnemy(nest, {
      amount: 99999, element: 'physical', isBullet: true, ap: 1, knock: 0, angle: 0, from: me.id,
    });
    const after = [...raid.pickups.values()].filter((p) => p.item?.id === 'quest_heart_seed').length;
    return { ok: true, before, after, biome: raid.biome?.id };
  });
  if (!seed.ok) throw new Error(seed.reason);
  if (!(seed.after > seed.before)) throw new Error(`Heart Seed did not drop from roots nest (${JSON.stringify(seed)})`);

  await page.screenshot({ path: path.join(OUT, 'hud-roots-raid.png') });

  if (errors.length) {
    throw new Error(`page/console errors:\n${errors.join('\n')}`);
  }
  console.log('skill-tree-e2e: ok', { nodes: nodeCount, errors: errors.length });
} finally {
  await browser.close();
  if (vite?.pid) {
    try { process.kill(-vite.pid, 'SIGTERM'); } catch (_) { try { vite.kill('SIGTERM'); } catch (__) { /* ignore */ } }
  }
}
