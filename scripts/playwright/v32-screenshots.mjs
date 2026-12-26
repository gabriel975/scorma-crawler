/**
 * v3.2.0 verification screenshots → /opt/cursor/artifacts/
 * Captures lobby portrait/stage, stash icons + Merge Stacks, raid combat/drops, sprite showcase.
 */
import '../stub-location.mjs';
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { SAVE_KEY } from '../../src/config.js';
import { resolveArtifactsDir } from '../artifactsDir.mjs';
import { ITEMS, makeItem } from '../../src/data/items.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = resolveArtifactsDir();
fs.mkdirSync(OUT, { recursive: true });

const PORT = Number(process.env.SCORMA_PORT || 5191);
const BASE = process.env.SCORMA_URL || `http://127.0.0.1:${PORT}/scorma-crawler/`;
const PAGE_URL = `${BASE}${BASE.includes('?') ? '&' : '?'}debug=1`;

function isNoise(msg) {
  const s = String(msg || '');
  return /favicon|DevTools|Download the React|CursorBrowser|vite.*hmr|Failed to load resource.*favicon|\[vite\]|WebGL/i.test(s);
}

async function waitForServer(url, ms = 45000) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    try {
      const res = await fetch(url, { redirect: 'manual' });
      if (res.ok || res.status === 304 || res.status === 404) return;
    } catch (_) { /* retry */ }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`server not reachable: ${url}`);
}

async function ensureVite() {
  try {
    await waitForServer(BASE, 1500);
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
    await waitForServer(BASE, 45000);
  } catch (e) {
    try { process.kill(-child.pid, 'SIGTERM'); } catch (_) { child.kill('SIGTERM'); }
    throw new Error(`${e.message}\n${log}`);
  }
  return child;
}

function stashItems() {
  const ids = [
    'gun_service_pistol', 'gun_repulsor', 'gun_rusty_carbine', 'melee_crowbar',
    'c_bandage', 'c_medkit', 'ammo_light', 'ammo_rifle', 'ammo_shell',
    'mat_scrap', 'mat_cloth', 'gem_ruby_fine', 'key_supply',
  ];
  const out = [];
  for (const id of ids) {
    if (!ITEMS[id]) continue;
    const qty = ITEMS[id].type === 'ammo' ? 18 : (ITEMS[id].stack > 1 ? 3 : 1);
    const it = makeItem(id, qty);
    if (it) out.push(it);
  }
  // Duplicate stacks to exercise Merge Stacks
  if (ITEMS.ammo_light) {
    const a = makeItem('ammo_light', 8);
    const b = makeItem('ammo_light', 7);
    if (a) out.push(a);
    if (b) out.push(b);
  }
  return out;
}

function baseSave(extra = {}) {
  return {
    version: 6,
    name: 'VectorTester',
    nameSet: true,
    credits: 99999,
    xp: 5000,
    level: 12,
    attrPoints: 0,
    attrNodes: ['core'],
    abilityLoadout: [null, null, null],
    keystoneToggles: {},
    stash: stashItems(),
    stashUpgrades: 2,
    loadoutPresets: [],
    loadout: { bag: [], primary: null, secondary: null, melee: null, helmet: null, vest: null, boots: null },
    freeKit: false,
    freeLoadout: false,
    lore: [],
    unlockedBlueprints: [],
    stats: { raids: 0, extractions: 0, deaths: 0, kills: 0, bossKills: 0, creditsEarned: 0 },
    settings: { sound: false, shake: true, lowFx: false },
    cosmetics: {
      outfit: 'outfit_foundry',
      hat: 'hat_archon_crown',
      aura: 'aura_rift_wide',
      weaponSkin: 'weaponSkin_gold',
    },
    selectedMap: 'foundry',
    selectedTier: 'standard',
    selectedMutators: [],
    raidTiers: {},
    bestScores: {},
    questProgress: {},
    questClaimed: [],
    ...extra,
  };
}

async function main() {
  const { chromium } = await import('playwright');
  const vite = await ensureVite();
  const errors = [];
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !isNoise(msg.text())) errors.push(`console: ${msg.text()}`);
  });

  await page.goto(PAGE_URL, { waitUntil: 'networkidle', timeout: 60000 });
  // Seed save after first paint, then reload.
  // Playwright page.evaluate only accepts a single argument — pass { key, save }.
  const seeded = baseSave();
  await page.evaluate(({ key, save }) => {
    localStorage.setItem(key, JSON.stringify(save));
  }, { key: SAVE_KEY, save: seeded });
  await page.reload({ waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(1000);
  const seedCheck = await page.evaluate((key) => {
    try {
      const d = JSON.parse(localStorage.getItem(key) || 'null');
      return { name: d?.name, stashLen: d?.stash?.length || 0, credits: d?.credits };
    } catch {
      return { name: null, stashLen: 0, credits: 0 };
    }
  }, SAVE_KEY);
  if (seedCheck.stashLen < 5) {
    errors.push(`save seed failed: ${JSON.stringify(seedCheck)}`);
  }

  // Open stash → lobby tab
  await page.evaluate(() => {
    const app = window.__scorma?.app;
    app?.stash?.();
  });
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    const tabs = [...document.querySelectorAll('button, .nav button, .tabs button')];
    const lobby = tabs.find((b) => /^lobby$/i.test((b.textContent || '').trim()));
    lobby?.click();
  });
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(OUT, 'v32-lobby.png'), fullPage: true });

  // Stash inventory
  await page.evaluate(() => {
    const tabs = [...document.querySelectorAll('button, .nav button, .tabs button')];
    const stash = tabs.find((b) => /^(stash|inventory|loadout)$/i.test((b.textContent || '').trim()));
    stash?.click();
  });
  await page.waitForTimeout(700);
  const stashUi = await page.evaluate(() => {
    const text = document.body?.innerText || '';
    return {
      hasMerge: /merge stacks/i.test(text),
      hasRepairAll: /repair all/i.test(text),
      hasClassPresets: /class presets/i.test(text),
      iconCount: document.querySelectorAll('.slot img, .grid img').length,
    };
  });
  if (!stashUi.hasMerge) errors.push('Merge Stacks button missing');
  if (stashUi.hasRepairAll) errors.push('Repair All still present');
  if (stashUi.hasClassPresets) errors.push('Class Presets still present');
  await page.screenshot({ path: path.join(OUT, 'v32-stash-icons.png'), fullPage: true });

  // Trader showcase for weapons/icons
  await page.evaluate(() => {
    const tabs = [...document.querySelectorAll('button, .nav button, .tabs button')];
    const trader = tabs.find((b) => /^trader$/i.test((b.textContent || '').trim()));
    trader?.click();
  });
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(OUT, 'v32-sprite-showcase.png'), fullPage: true });

  // Raid with drops
  const started = await page.evaluate(() => {
    const app = window.__scorma?.app;
    try {
      app?.soloRaid?.('training', { freeKit: true });
      return { ok: true };
    } catch (e) {
      return { ok: false, reason: String(e?.message || e) };
    }
  });
  await page.waitForTimeout(3500);
  if (started.ok) {
    // Spawn ground pickups near the player for scale verification + cosmetics
    await page.evaluate(async () => {
      const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
      const me = raid?.me;
      if (!raid || !me) return;
      me.avatar?.applyCosmetics?.({
        outfit: 'outfit_foundry', hat: 'hat_archon_crown', aura: 'aura_rift_wide', weaponSkin: 'weaponSkin_gold',
      });
      const { makeItem } = await import('/scorma-crawler/src/data/items.js');
      const drops = [
        { x: me.x + 28, y: me.y + 4, item: makeItem('ammo_light', 14) },
        { x: me.x - 24, y: me.y + 8, item: makeItem('c_bandage', 1) },
        { x: me.x + 8, y: me.y - 26, credits: 40 },
        { x: me.x - 8, y: me.y + 30, item: makeItem('ammo_shell', 6) },
      ];
      for (const d of drops) raid.spawnPickup?.(d);
      for (const pk of raid.pickups?.values?.() || []) {
        pk.seen = true;
        if (pk.sprite) {
          pk.sprite.setVisible(true);
          pk.sprite.setAlpha(1);
        }
      }
      // Ensure a nearby enemy/dummy is visible if present
      for (const e of raid.enemies?.values?.() || []) {
        e.visible = true;
        e.sprite?.setVisible?.(true);
      }
    });
    await page.keyboard.down('KeyD');
    await page.waitForTimeout(200);
    await page.keyboard.up('KeyD');
    await page.mouse.click(920, 360);
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(OUT, 'v32-raid-drops-combat.png') });
  } else {
    errors.push(`raid start failed: ${JSON.stringify(started)}`);
    await page.screenshot({ path: path.join(OUT, 'v32-raid-drops-combat.png') });
  }

  // Also copy into /opt/cursor/artifacts explicitly
  const opt = '/opt/cursor/artifacts';
  fs.mkdirSync(opt, { recursive: true });
  for (const name of ['v32-lobby.png', 'v32-stash-icons.png', 'v32-raid-drops-combat.png', 'v32-sprite-showcase.png']) {
    const src = path.join(OUT, name);
    if (fs.existsSync(src)) fs.copyFileSync(src, path.join(opt, name));
  }

  await browser.close();
  if (vite) {
    try { process.kill(-vite.pid, 'SIGTERM'); } catch (_) { vite.kill('SIGTERM'); }
  }

  const real = errors.filter((e) => !isNoise(e));
  console.log('stashUi', stashUi);
  console.log('artifacts', OUT);
  if (real.length) {
    console.error(real.join('\n'));
    process.exit(1);
  }
  console.log('v32-screenshots: PASS');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
