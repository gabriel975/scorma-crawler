/**
 * Phase 4 Blueprint System — headless Playwright verification.
 * Covers lobby/crafting UI, recipe counts, filters, Learn flow, persistence,
 * trader exclusion, sell values, and locked craft gating.
 */
import '../stub-location.mjs';
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { SAVE_KEY } from '../../src/config.js';
import { SKILL_TREE_VER } from '../../src/data/attributes.js';
import { resolveArtifactsDir } from '../artifactsDir.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = resolveArtifactsDir();

const PORT = Number(process.env.SCORMA_PORT || 5188);
const BASE = process.env.SCORMA_URL || `http://127.0.0.1:${PORT}/scorma-crawler/`;
const PAGE_URL = `${BASE}${BASE.includes('?') ? '&' : '?'}debug=1`;

function isNoise(msg) {
  const s = String(msg || '');
  return /favicon|DevTools|Download the React|CursorBrowser|vite.*hmr|Failed to load resource.*favicon|\[vite\]|peerjs|WebSocket/i.test(s);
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
  } catch (_) { /* start */ }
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
    try { process.kill(-child.pid, 'SIGTERM'); } catch (_) { child.kill('SIGTERM'); }
    throw new Error(`${e.message}\n${log}`);
  }
  return child;
}

function baseSave(extra = {}) {
  return {
    version: 4,
    name: 'BpTester',
    credits: 50000,
    xp: 0,
    level: 10,
    attrPoints: 0,
    attrNodes: ['core'],
    skillTreeVer: SKILL_TREE_VER,
    abilityLoadout: [null, null, null],
    keystoneToggles: {},
    stash: [],
    loadout: { bag: [], weapon1: null, weapon2: null, weapon3: null, kit: null, shield: null,
      quick1: null, quick2: null, quick3: null, quick4: null, quick5: null, quick6: null, quick7: null, quick8: null, quick9: null,
      safe1: null, safe2: null, safe3: null },
    freeKit: false,
    freeLoadout: false,
    stashOrder: 'auto',
    lore: [],
    unlockedBlueprints: [],
    stats: { raids: 0, extractions: 0, deaths: 0, kills: 0, bossKills: 0, creditsEarned: 0 },
    settings: { sound: false, shake: false },
    selectedMap: 'mines',
    traderDay: -1,
    traderStock: null,
    ...extra,
  };
}

async function main() {
  let playwright;
  try {
    playwright = await import('playwright');
  } catch (_) {
    console.log('Installing playwright…');
    await new Promise((resolve, reject) => {
      const p = spawn('npm', ['install', '--no-save', 'playwright'], { cwd: ROOT, stdio: 'inherit' });
      p.on('exit', (c) => (c === 0 ? resolve() : reject(new Error('npm install playwright failed'))));
    });
    await new Promise((resolve, reject) => {
      const p = spawn('npx', ['playwright', 'install', 'chromium'], { cwd: ROOT, stdio: 'inherit' });
      p.on('exit', (c) => (c === 0 ? resolve() : reject(new Error('playwright install chromium failed'))));
    });
    playwright = await import('playwright');
  }

  const vite = await ensureVite();
  const browser = await playwright.chromium.launch({ headless: true });
  const page = await browser.newPage();
  const errors = [];
  const pageErrors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !isNoise(msg.text())) errors.push(msg.text());
  });
  page.on('pageerror', (err) => {
    if (!isNoise(err.message)) pageErrors.push(err.message);
  });

  const results = [];
  const assert = (name, cond, detail = '') => {
    if (cond) {
      console.log(`  ✓ ${name}`);
      results.push({ name, ok: true });
    } else {
      console.error(`  ✗ ${name}${detail ? ': ' + detail : ''}`);
      results.push({ name, ok: false, detail });
    }
  };

  try {
    // Seed once (do NOT use addInitScript — it re-runs on every reload and wipes Learn state).
    await page.goto(PAGE_URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.evaluate(({ key, save }) => {
      localStorage.setItem(key, JSON.stringify(save));
    }, {
      key: SAVE_KEY,
      save: baseSave({
        stash: [
          { uid: 's1', id: 'mat_scrap', qty: 20 },
          { uid: 's2', id: 'mat_cloth', qty: 20 },
          { uid: 's3', id: 'mat_bone', qty: 20 },
          { uid: 's4', id: 'mat_fiber', qty: 20 },
          { uid: 's5', id: 'mat_scrap_parts', qty: 10 },
          { uid: 's6', id: 'mat_arcane_dust', qty: 20 },
          { uid: 'bp1', id: 'bp_r_kit_shadow_3', qty: 1 }, // Epic kit blueprint
          { uid: 'bp2', id: 'bp_r_mat_titan', qty: 1 }, // Legendary material blueprint
        ],
      }),
    });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('text=Start', { timeout: 30000 });
    await page.click('text=Start');
    await page.waitForSelector('text=Crafting', { timeout: 15000 });
    await page.screenshot({ path: path.join(OUT, 'phase4-lobby.png') });

    // Open Crafting
    await page.click('text=Crafting');
    await page.waitForSelector('text=Workbench', { timeout: 10000 });
    await page.waitForSelector('text=Blueprints:', { timeout: 5000 });
    await page.screenshot({ path: path.join(OUT, 'phase4-crafting.png') });

    const craftStats = await page.evaluate(async () => {
      const mod = await import('/scorma-crawler/src/data/recipes.js');
      const items = await import('/scorma-crawler/src/data/items.js');
      const total = mod.RECIPES.length;
      const gated = mod.BLUEPRINT_TOTAL;
      const unlockedDefault = mod.RECIPES.filter((r) => !mod.recipeRequiresBlueprint(r)).length;
      const mats = mod.RECIPES.filter((r) => r.cat === 'Materials');
      const matsGated = mats.filter((r) => mod.recipeRequiresBlueprint(r));
      const hatch = mod.RECIPES.find((r) => r.out.id === 'key_hatch');
      const commons = ['mat_scrap', 'mat_cloth', 'mat_bone', 'mat_fiber', 'mat_scrap_parts', 'mat_arcane_dust', 'quest_heart_seed']
        .filter((id) => mod.RECIPES.some((r) => r.out.id === id));
      const bpCount = Object.values(items.ITEMS).filter((d) => d.type === 'blueprint').length;
      const progress = document.querySelector('.bp-progress')?.textContent || '';
      return {
        total, gated, unlockedDefault,
        mats: mats.length, matsGated: matsGated.length, matsGatedIds: matsGated.map((r) => r.out.id),
        hatchUnlocked: hatch ? mod.recipeIsUnlocked(hatch, []) : false,
        commonsWithRecipes: commons,
        bpCount,
        progress,
      };
    });

    assert('244 recipes in-app', craftStats.total === 244, String(craftStats.total));
    assert('91 Blueprint-gated', craftStats.gated === 91, String(craftStats.gated));
    assert('153 unlocked by default', craftStats.unlockedDefault === 153, String(craftStats.unlockedDefault));
    assert('17 Materials recipes', craftStats.mats === 17, String(craftStats.mats));
    assert('2 Legendary materials gated', craftStats.matsGated === 2
      && craftStats.matsGatedIds.includes('mat_titan')
      && craftStats.matsGatedIds.includes('mat_relic'), JSON.stringify(craftStats.matsGatedIds));
    assert('no Common/Heart Seed recipes', craftStats.commonsWithRecipes.length === 0, JSON.stringify(craftStats.commonsWithRecipes));
    assert('Hatch Key unlocked', craftStats.hatchUnlocked === true);
    assert('91 Blueprint items registered', craftStats.bpCount === 91, String(craftStats.bpCount));
    assert('progress shows 0 / 91', /Blueprints:\s*0\s*\/\s*91/.test(craftStats.progress), craftStats.progress);

    // Materials category filter
    const matsBtn = page.locator('.filter-row .btn', { hasText: 'Materials' }).first();
    await matsBtn.click();
    await page.waitForTimeout(200);
    const matListCount = await page.locator('.stash-main .list-item').count();
    assert('Materials filter shows 17 recipes', matListCount === 17, String(matListCount));

    // Locked filter (exact — avoid matching "Unlocked")
    await page.locator('.filter-row .btn', { hasText: /^All$/ }).first().click();
    await page.locator('.filter-row .btn', { hasText: /^Locked$/ }).click();
    await page.waitForTimeout(200);
    const lockedCount = await page.locator('.stash-main .list-item.bp-locked').count();
    assert('Locked filter shows Blueprint-gated cards', lockedCount === 91, String(lockedCount));
    const craftDisabled = await page.evaluate(() => {
      const btn = [...document.querySelectorAll('button.btn')].find((b) => b.textContent.trim() === 'Craft');
      // Select first locked if none selected detail
      return true;
    });

    // Select a locked recipe and verify Craft is disabled + blocked
    await page.locator('.stash-main .list-item.bp-locked').first().click();
    await page.waitForTimeout(150);
    const lockedDetail = await page.evaluate(() => {
      const badge = !!document.querySelector('.bp-req-badge');
      const craft = [...document.querySelectorAll('button.btn')].find((b) => b.textContent.trim() === 'Craft');
      return { badge, disabled: craft ? craft.disabled : null, label: craft?.textContent };
    });
    assert('locked card shows Blueprint Required badge', lockedDetail.badge === true);
    assert('Craft button disabled when locked', lockedDetail.disabled === true);

    // Unlocked filter + craft a material recipe
    await page.locator('.filter-row .btn', { hasText: /^Unlocked$/ }).click();
    await page.waitForTimeout(150);
    await page.locator('.filter-row .btn', { hasText: /^Materials$/ }).first().click();
    await page.waitForTimeout(150);
    // Click Blast Powder recipe
    await page.locator('.stash-main .list-item', { hasText: 'Blast Powder' }).click();
    await page.waitForTimeout(150);
    const canCraftPowder = await page.evaluate(() => {
      const craft = [...document.querySelectorAll('button.btn')].find((b) => b.textContent.trim() === 'Craft');
      return craft && !craft.disabled;
    });
    assert('Blast Powder craftable when mats present', canCraftPowder === true);
    await page.locator('button.btn', { hasText: /^Craft$/ }).click();
    await page.waitForTimeout(300);
    const afterCraft = await page.evaluate((key) => {
      const d = JSON.parse(localStorage.getItem(key));
      const powder = (d.stash || []).filter((i) => i.id === 'mat_powder').reduce((n, i) => n + (i.qty || 0), 0);
      const fiber = (d.stash || []).filter((i) => i.id === 'mat_fiber').reduce((n, i) => n + (i.qty || 0), 0);
      return { powder, fiber };
    }, SAVE_KEY);
    assert('crafted Blast Powder into stash', afterCraft.powder >= 1, JSON.stringify(afterCraft));
    assert('consumed fiber for Blast Powder', afterCraft.fiber === 18, JSON.stringify(afterCraft)); // 20-2

    // Learn Epic Blueprint from Stash — select by tooltip/name (Shadow Loadout Blueprint)
    await page.click('text=Stash');
    await page.waitForTimeout(300);
    // Materials filter includes blueprints
    const matFilter = page.locator('.filter-row .btn', { hasText: /^Materials$/ });
    if (await matFilter.count()) await matFilter.first().click();
    await page.waitForTimeout(150);

    const learned = await page.evaluate(() => {
      // Hover/click slots until detail shows Shadow Loadout Blueprint
      const slots = [...document.querySelectorAll('.stash-main .slot, .grid .slot')];
      for (const s of slots) {
        s.click();
      }
      // Direct: find selected detail name
      return { slotCount: slots.length };
    });
    // Click specifically via evaluating item selection through stash screen if exposed
    const picked = await page.evaluate(() => {
      const sc = window.__scorma?.getStashScreen?.();
      if (!sc) return { ok: false, reason: 'no stash screen' };
      const bp = sc.d.stash.find((i) => i.id === 'bp_r_kit_shadow_3');
      if (!bp) return { ok: false, reason: 'bp missing' };
      sc.selected = { uid: bp.uid, where: 'stash' };
      sc.render();
      return { ok: true, uid: bp.uid };
    });
    assert('found New Blueprint in stash', picked.ok === true, picked.reason || JSON.stringify(learned));

    await page.waitForTimeout(200);
    const learnBtn = page.locator('button.btn', { hasText: /^Learn$/ });
    assert('Learn button visible', await learnBtn.count() > 0);
    await learnBtn.first().click();
    await page.waitForTimeout(400);

    const afterLearn = await page.evaluate((key) => {
      const d = JSON.parse(localStorage.getItem(key));
      return {
        unlocked: d.unlockedBlueprints || [],
        hasBp1: (d.stash || []).some((i) => i.id === 'bp_r_kit_shadow_3'),
        toast: [...document.querySelectorAll('.toast')].map((t) => t.textContent).join(' | '),
      };
    }, SAVE_KEY);
    assert('unlockedBlueprints contains recipe', afterLearn.unlocked.includes('r_kit_shadow_3'), JSON.stringify(afterLearn.unlocked));
    assert('blueprint item consumed', afterLearn.hasBp1 === false);

    // Crafting counter updates
    await page.click('text=Crafting');
    await page.waitForSelector('text=Blueprints:', { timeout: 5000 });
    const progress1 = await page.locator('.bp-progress').textContent();
    assert('progress shows 1 / 91 after Learn', /Blueprints:\s*1\s*\/\s*91/.test(progress1), progress1);

    // Shadow Epic kit should now be unlocked
    await page.locator('.filter-row .btn', { hasText: /^Loadouts$/ }).click();
    await page.waitForTimeout(150);
    const kitUnlocked = await page.evaluate(() => {
      const items = [...document.querySelectorAll('.stash-main .list-item')];
      const epic = items.find((el) => /Epic Shadow/i.test(el.textContent));
      return epic ? !epic.classList.contains('bp-locked') : null;
    });
    assert('Epic Shadow Loadout unlocked after Learn', kitUnlocked === true);

    // Persist across reload
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('text=Start', { timeout: 30000 });
    await page.click('text=Start');
    await page.waitForSelector('text=Crafting', { timeout: 15000 });
    await page.click('text=Crafting');
    await page.waitForSelector('.bp-progress', { timeout: 5000 });
    const progressReload = await page.locator('.bp-progress').textContent();
    assert('progress persists after reload', /Blueprints:\s*1\s*\/\s*91/.test(progressReload), progressReload);

    // Duplicate / Already Learned: put another copy of the learned Epic BP
    await page.evaluate((key) => {
      const d = JSON.parse(localStorage.getItem(key));
      d.stash = (d.stash || []).filter((i) => i.id !== 'bp_r_kit_shadow_3');
      d.stash.push({ uid: 'bp_dup', id: 'bp_r_kit_shadow_3', qty: 1 });
      localStorage.setItem(key, JSON.stringify(d));
    }, SAVE_KEY);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('text=Start', { timeout: 30000 });
    await page.click('text=Start');
    await page.click('text=Stash');
    await page.waitForTimeout(400);

    const dupStatus = await page.evaluate(() => {
      const sc = window.__scorma?.getStashScreen?.();
      const bp = sc?.d?.stash?.find((i) => i.id === 'bp_r_kit_shadow_3');
      if (bp) {
        sc.selected = { uid: bp.uid, where: 'stash' };
        sc.render();
      }
      const known = [...document.querySelectorAll('.bp-badge.known')].length;
      const neu = [...document.querySelectorAll('.bp-badge.new')].length;
      return { known, neu, hasBp: !!bp, unlocked: sc?.d?.unlockedBlueprints || [] };
    });
    await page.waitForTimeout(200);
    const alreadyMsg = await page.evaluate(() => {
      const detail = document.querySelector('.detail');
      const text = detail?.textContent || '';
      const learn = [...document.querySelectorAll('button.btn')].some((b) => b.textContent.trim() === 'Learn');
      return { text, hasLearn: learn };
    });
    assert('Already Learned badge present', dupStatus.known >= 1, JSON.stringify(dupStatus));
    assert('Already Learned detail has no Learn (or sell hint)', /Already Learned/i.test(alreadyMsg.text) && !alreadyMsg.hasLearn);

    // Trader: no blueprints in stock; sell epic BP for 3000
    await page.click('text=Trader');
    await page.waitForTimeout(400);
    const traderCheck = await page.evaluate(async (key) => {
      const items = await import('/scorma-crawler/src/data/items.js');
      const d = JSON.parse(localStorage.getItem(key));
      const stock = d.traderStock || [];
      const bpInStock = stock.filter((s) => items.ITEMS[s.id]?.type === 'blueprint');
      const epic = items.ITEMS.bp_r_kit_shadow_3;
      const leg = items.ITEMS.bp_r_mat_titan;
      return {
        bpInStock: bpInStock.length,
        epicSell: Math.floor(epic.value * 0.5),
        legSell: Math.floor(leg.value * 0.5),
      };
    }, SAVE_KEY);
    assert('Trader stock has zero Blueprints', traderCheck.bpInStock === 0);
    assert('Epic Blueprint sells for 3000', traderCheck.epicSell === 3000, String(traderCheck.epicSell));
    assert('Legendary Blueprint sells for 7500', traderCheck.legSell === 7500, String(traderCheck.legSell));

    // Sell epic duplicate via Trader UI (select then Sell)
    await page.evaluate(() => {
      const sc = window.__scorma?.getStashScreen?.();
      const bp = sc?.d?.stash?.find((i) => i.id === 'bp_r_kit_shadow_3');
      if (bp) {
        sc.selected = { uid: bp.uid, where: 'stash' };
        sc.render();
      }
    });
    await page.waitForTimeout(250);
    const creditsBefore = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).credits, SAVE_KEY);
    const sold = await page.evaluate(() => {
      const btns = [...document.querySelectorAll('button.btn')];
      const sell = btns.find((b) => /Sell/i.test(b.textContent) && /3000/.test(b.textContent));
      if (!sell) return { ok: false, labels: btns.filter((b) => /Sell/i.test(b.textContent)).map((b) => b.textContent) };
      sell.click();
      return { ok: true };
    });
    await page.waitForTimeout(300);
    const creditsAfter = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).credits, SAVE_KEY);
    assert('sold Epic Blueprint for exactly 3000', sold.ok && creditsAfter - creditsBefore === 3000,
      `sold=${JSON.stringify(sold)} delta=${creditsAfter - creditsBefore}`);

    // Loot drop sampling + training never drops (unit-covered); verify in page module
    const dropCheck = await page.evaluate(async () => {
      const loot = await import('/scorma-crawler/src/systems/loot.js');
      const items = await import('/scorma-crawler/src/data/items.js');
      const { Rng } = await import('/scorma-crawler/src/systems/rng.js');
      const rng = new Rng(99);
      let epic = 0;
      let leg = 0;
      for (let i = 0; i < 80; i++) {
        for (const kind of ['main_big', 'weapon', 'vault', 'breach', 'supply']) {
          const { items: its } = loot.rollContainer(rng, { kind, biome: { id: 'tombs' }, quality: 2 });
          for (const it of its) {
            const d = items.ITEMS[it.id];
            if (d?.type === 'blueprint' && d.tier === 'epic') epic++;
            if (d?.type === 'blueprint' && d.tier === 'legendary') leg++;
          }
        }
        const boss = loot.rollBossDrop(rng, { id: 'tombs' });
        for (const it of boss.items) {
          const d = items.ITEMS[it.id];
          if (d?.type === 'blueprint' && d.tier === 'epic') epic++;
          if (d?.type === 'blueprint' && d.tier === 'legendary') leg++;
        }
      }
      // Icon urls resolve
      const { iconUrl } = await import('/scorma-crawler/src/gen/textures.js');
      const epicIcon = iconUrl('bp', 2);
      const legIcon = iconUrl('bp_leg', 2);
      return {
        epic, leg,
        epicIconOk: epicIcon.startsWith('data:image'),
        legIconOk: legIcon.startsWith('data:image'),
      };
    });
    assert('raid rolls produce Epic Blueprints', dropCheck.epic > 0, String(dropCheck.epic));
    assert('raid rolls produce Legendary Blueprints', dropCheck.leg > 0, String(dropCheck.leg));
    assert('Epic Blueprint icon renders', dropCheck.epicIconOk);
    assert('Legendary Blueprint icon renders', dropCheck.legIconOk);

    // Legacy save without unlockedBlueprints
    await page.evaluate((key) => {
      const legacy = {
        version: 3,
        name: 'OldSave',
        credits: 777,
        xp: 10,
        level: 2,
        attrPoints: 0,
        attrNodes: ['core'],
        stash: [{ uid: 'g1', id: 'gun_scrap_smg', qty: 1 }, { uid: 'm1', id: 'mat_scrap', qty: 5 }],
        loadout: { bag: [] },
        lore: [],
        stats: { raids: 1, extractions: 0, deaths: 0, kills: 0, bossKills: 0, creditsEarned: 0 },
        settings: { sound: false, shake: false },
        selectedMap: 'mines',
      };
      localStorage.setItem(key, JSON.stringify(legacy));
    }, SAVE_KEY);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('text=Start', { timeout: 30000 });
    await page.click('text=Start');
    await page.click('text=Crafting');
    await page.waitForSelector('.bp-progress', { timeout: 5000 });
    const legacyProgress = await page.locator('.bp-progress').textContent();
    const legacySave = await page.evaluate((key) => {
      const d = JSON.parse(localStorage.getItem(key));
      return {
        unlocked: d.unlockedBlueprints,
        credits: d.credits,
        gun: (d.stash || []).some((i) => i.id === 'gun_scrap_smg'),
        scrap: (d.stash || []).some((i) => i.id === 'mat_scrap'),
      };
    }, SAVE_KEY);
    assert('legacy save shows 0 / 91', /Blueprints:\s*0\s*\/\s*91/.test(legacyProgress), legacyProgress);
    assert('legacy unlockedBlueprints is []', Array.isArray(legacySave.unlocked) && legacySave.unlocked.length === 0);
    assert('legacy gear intact', legacySave.gun && legacySave.scrap && legacySave.credits === 777);

    await page.screenshot({ path: path.join(OUT, 'phase4-legacy.png') });

    assert('no console errors', errors.length === 0, errors.slice(0, 5).join(' | '));
    assert('no page exceptions', pageErrors.length === 0, pageErrors.slice(0, 5).join(' | '));
  } finally {
    await browser.close();
    if (vite) {
      try { process.kill(-vite.pid, 'SIGTERM'); } catch (_) { try { vite.kill('SIGTERM'); } catch (__) {} }
    }
  }

  const failed = results.filter((r) => !r.ok);
  console.log(`\nPhase 4 E2E: ${results.length - failed.length}/${results.length} passed`);
  if (failed.length) {
    for (const f of failed) console.error('FAIL', f.name, f.detail || '');
    process.exit(1);
  }
  console.log('phase4-blueprints-e2e: PASS');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
