/**
 * Headless Playwright E2E for the skill tree UI.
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
import { SKILL_TREE_VER } from '../../src/data/attributes.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = '/opt/cursor/artifacts';
fs.mkdirSync(OUT, { recursive: true });

const PORT = Number(process.env.SCORMA_PORT || 5173);
const BASE = process.env.SCORMA_URL || `http://127.0.0.1:${PORT}/scorma-crawler/`;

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

function cheatSave() {
  return {
    version: 3,
    name: 'TreeTester',
    credits: 99999,
    xp: 0,
    level: 20,
    attrPoints: 100,
    attrNodes: ['core'],
    skillTreeVer: SKILL_TREE_VER,
    abilityLoadout: [null, null, null],
    keystoneToggles: {},
    stash: [
      { uid: 'w1', id: 'gun_scrap_smg', qty: 1 },
      { uid: 'a1', id: 'ammo_light', qty: 40 },
    ],
    loadout: {
      weapon1: { uid: 'eq1', id: 'gun_scrap_smg', qty: 1 },
      weapon2: null, weapon3: null, kit: null, shield: null,
      quick1: null, quick2: null, quick3: null, quick4: null, quick5: null, quick6: null,
      safe1: null, safe2: null, safe3: null, bag: [],
    },
    freeKit: false,
    freeLoadout: false,
    stashOrder: 'auto',
    lore: [],
    stats: { raids: 0, extractions: 0, deaths: 0, kills: 0, bossKills: 0, creditsEarned: 0 },
    settings: { sound: false, shake: false },
    traderDay: -1,
    traderStock: null,
  };
}

async function clickNav(page, label) {
  const tab = page.locator('.top-nav-tab', { hasText: label });
  await tab.first().click();
  await page.waitForTimeout(250);
}

async function nodeScreenPoint(page, nodeId) {
  return page.evaluate((id) => {
    const g = document.querySelector(`[data-node="${id}"]`);
    const svg = document.querySelector('svg.tree-svg');
    if (!g || !svg) return null;
    const hit = g.querySelector('.node-hit') || g.querySelector('.node-shape') || g;
    const r = hit.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, nodeId);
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
  if (msg.type() === 'error' && !isNoise(msg.text())) errors.push(`console: ${msg.text()}`);
});

try {
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.evaluate(({ key, data }) => {
    localStorage.setItem(key, JSON.stringify(data));
  }, { key: SAVE_KEY, data: cheatSave() });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(400);

  await page.getByRole('button', { name: 'Start' }).click();
  await page.waitForTimeout(400);
  await clickNav(page, 'Skill Tree');
  await page.waitForSelector('svg.tree-svg', { timeout: 8000 });

  const nodeCount = await page.locator('[data-node]').count();
  if (nodeCount < 10) throw new Error(`expected skill tree nodes, got ${nodeCount}`);
  const blank = await page.evaluate(() => (document.body?.innerText || '').trim().length);
  if (blank < 20) throw new Error('blank screen');

  // Zoom toward core so hover/click hit targets are large enough after Fit All.
  const treeBox = await page.locator('svg.tree-svg').boundingBox();
  if (!treeBox) throw new Error('tree svg has no box');
  await page.mouse.move(treeBox.x + treeBox.width / 2, treeBox.y + treeBox.height / 2);
  for (let i = 0; i < 8; i++) {
    await page.mouse.wheel(0, -240);
    await page.waitForTimeout(40);
  }
  await page.waitForTimeout(150);

  await page.screenshot({ path: path.join(OUT, 'skill-tree-ui.png') });

  // Hover a core neighbor if possible, else core.
  const hoverId = await page.evaluate(() => {
    const avail = document.querySelector('[data-node].available');
    const core = document.querySelector('[data-node="core"]');
    return (avail || core)?.getAttribute('data-node');
  });
  const hp = await nodeScreenPoint(page, hoverId);
  if (!hp) throw new Error('could not locate a node on screen');
  await page.mouse.move(hp.x, hp.y);
  await page.waitForTimeout(150);
  const tipVisible = await page.locator('.tree-tip').evaluate((el) => !el.hidden && (el.textContent || '').length > 0);
  if (!tipVisible) throw new Error('hover did not show tooltip');

  await page.mouse.click(hp.x, hp.y);
  await page.waitForTimeout(250);
  const panel = await page.locator('.tree-panel, .stash-side').innerText();
  if (!/Unlock|Unlocked|Cost:|Prerequisites|Core/i.test(panel)) {
    throw new Error(`side panel missing details: ${panel.slice(0, 200)}`);
  }
  await page.screenshot({ path: path.join(OUT, 'skill-tree-panel.png') });

  // Unlock a few available nodes via the side panel.
  for (let i = 0; i < 6; i++) {
    const target = await page.evaluate(() => {
      const nodes = [...document.querySelectorAll('[data-node]')];
      const avail = nodes.find((g) => g.classList.contains('available'));
      return avail?.getAttribute('data-node') || null;
    });
    if (!target) break;
    const pt = await nodeScreenPoint(page, target);
    if (!pt) break;
    await page.mouse.click(pt.x, pt.y);
    await page.waitForTimeout(200);
    const unlockBtn = page.getByRole('button', { name: /^Unlock/ });
    if (await unlockBtn.count()) {
      await unlockBtn.first().click();
      await page.waitForTimeout(200);
    }
  }
  const ptsAfter = await page.locator('.stash-side .gold').first().innerText();
  const ptsNum = Number(String(ptsAfter).replace(/[^\d]/g, ''));
  if (!(ptsNum < 100)) throw new Error(`expected unlocks to spend points, still ${ptsAfter}`);

  // Spend toward slot_2 if the button is reachable with remaining points.
  await page.evaluate(() => {
    const search = document.querySelector('.tree-search');
    if (search) {
      search.value = 'Slot';
      search.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });
  await page.waitForTimeout(250);

  const slot2 = await nodeScreenPoint(page, 'slot_2');
  if (slot2) {
    await page.mouse.click(slot2.x, slot2.y);
    await page.waitForTimeout(200);
  }

  // Toggle a keystone if one is unlocked.
  const keyId = await page.evaluate(() => {
    const g = [...document.querySelectorAll('[data-node]')].find((el) => el.getAttribute('data-kind') === 'keystone' && el.classList.contains('active'));
    return g?.getAttribute('data-node') || null;
  });
  if (keyId) {
    const pt = await nodeScreenPoint(page, keyId);
    if (pt) {
      await page.mouse.click(pt.x, pt.y);
      await page.waitForTimeout(200);
      const tog = page.locator('.tree-keystone-toggle');
      if (await tog.count()) {
        await tog.first().click();
        await page.waitForTimeout(200);
      }
    }
  }

  // Equip an unlocked active if present.
  const actId = await page.evaluate(() => {
    const g = [...document.querySelectorAll('[data-node]')].find((el) => el.getAttribute('data-kind') === 'active' && el.classList.contains('active'));
    return g?.getAttribute('data-node') || null;
  });
  if (actId) {
    const pt = await nodeScreenPoint(page, actId);
    if (pt) {
      await page.mouse.click(pt.x, pt.y);
      await page.waitForTimeout(200);
      const slotBtn = page.getByRole('button', { name: /Slot 1/ });
      if (await slotBtn.count()) {
        await slotBtn.first().click();
        await page.waitForTimeout(200);
      }
    }
  }

  // Settings: Z/X/C ability binds.
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.waitForTimeout(300);
  const settingsText = await page.locator('.panel').innerText();
  if (!/\bZ\b/.test(settingsText) || !/\bX\b/.test(settingsText) || !/\bC\b/.test(settingsText)) {
    throw new Error('settings missing Z/X/C ability binds');
  }
  if (!/Ability/i.test(settingsText)) throw new Error('settings missing Ability bind labels');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.waitForTimeout(200);

  // Best-effort training: Select Map → Training Ground → Ready Up → Deploy, then press Z.
  try {
    await clickNav(page, 'Lobby');
    const selectMap = page.getByRole('button', { name: /Select Map/i });
    if (await selectMap.count()) {
      await selectMap.first().click();
      await page.waitForTimeout(250);
      const train = page.locator('.biome', { hasText: 'Training Ground' });
      if (await train.count()) {
        await train.first().click();
        await page.waitForTimeout(250);
      }
      const done = page.getByRole('button', { name: /^Done$/ });
      if (await done.count()) {
        await done.first().click();
        await page.waitForTimeout(250);
      }
    }
    const ready = page.getByRole('button', { name: /^Ready Up$/ });
    if (await ready.count()) {
      await ready.first().click();
      await page.waitForTimeout(300);
    }
    const freeReady = page.getByRole('button', { name: /Ready Up with Free Loadout/i });
    if (await freeReady.count()) {
      await freeReady.first().click();
      await page.waitForTimeout(300);
      const takeIt = page.getByRole('button', { name: /^Take it$/i });
      if (await takeIt.count()) {
        await takeIt.first().click();
        await page.waitForTimeout(1800);
      }
    }
    const deployBtn = page.getByRole('button', { name: /^Deploy$/ });
    if (await deployBtn.count()) {
      await deployBtn.first().click();
      await page.waitForTimeout(400);
    }
    const anyway = page.getByRole('button', { name: /Deploy anyway|Continue|anyway/i });
    if (await anyway.count()) await anyway.first().click();
    await page.waitForTimeout(1800);
    await page.keyboard.press('z');
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(OUT, 'hud-abilities.png') });
  } catch (e) {
    console.warn('training/ability fire best-effort skipped:', e.message);
    await page.screenshot({ path: path.join(OUT, 'hud-abilities.png') });
  }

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
