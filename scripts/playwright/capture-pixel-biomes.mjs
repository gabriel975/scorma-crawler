/**
 * Capture raids in multiple biomes + inventory for v3.5.0 pixel art QA.
 */
import '../stub-location.mjs';
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { SAVE_KEY } from '../../src/config.js';
import { makeItem } from '../../src/data/items.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OPT = '/opt/cursor/artifacts';
fs.mkdirSync(OPT, { recursive: true });

const PORT = Number(process.env.SCORMA_PORT || 5198);
const BASE = `http://127.0.0.1:${PORT}/scorma-crawler/`;
const PAGE_URL = `${BASE}?debug=1`;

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
    detached: true,
  });
  await waitForServer(BASE, 45000);
  return child;
}

function armorPiece(id) {
  return makeItem(id, 1);
}

function baseSave(map = 'foundry') {
  return {
    version: 6,
    name: 'PixelQA',
    nameSet: true,
    credits: 99999,
    xp: 5000,
    level: 12,
    attrPoints: 0,
    attrNodes: ['core'],
    abilityLoadout: [null, null, null],
    keystoneToggles: {},
    stash: [
      makeItem('gun_service_pistol', 1),
      makeItem('c_medkit', 2),
      makeItem('mat_scrap', 5),
      makeItem('c_stim', 2),
      armorPiece('armor_pathfinder_helmet'),
    ].filter(Boolean),
    stashUpgrades: 2,
    loadoutPresets: [],
    loadout: {
      bag: [makeItem('c_frag', 2), makeItem('c_bandage', 3)],
      primary: makeItem('gun_service_pistol', 1),
      secondary: makeItem('gun_scrap_smg', 1),
      melee: makeItem('melee_crowbar', 1),
      helmet: armorPiece('armor_scrap_helmet'),
      vest: armorPiece('armor_scrap_vest'),
      boots: armorPiece('armor_scrap_boots'),
    },
    freeKit: false,
    freeLoadout: false,
    lore: [],
    unlockedBlueprints: [],
    stats: { raids: 0, extractions: 0, deaths: 0, kills: 0, bossKills: 0, creditsEarned: 0 },
    settings: { sound: false, shake: true, lowFx: false },
    cosmetics: { outfit: 'outfit_none', hat: 'hat_none', aura: 'aura_none', weaponSkin: 'weaponSkin_none' },
    selectedMap: map,
    selectedTier: 'standard',
    selectedMutators: [],
    raidTiers: {},
    bestScores: {},
    questProgress: {},
    questClaimed: [],
  };
}

async function main() {
  const { chromium } = await import('playwright');
  const vite = await ensureVite();
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto(PAGE_URL, { waitUntil: 'networkidle', timeout: 90000 });
  await page.evaluate(({ key, save }) => {
    localStorage.setItem(key, JSON.stringify(save));
  }, { key: SAVE_KEY, save: baseSave('foundry') });
  await page.reload({ waitUntil: 'networkidle', timeout: 90000 });
  await page.waitForTimeout(1000);

  // Inventory / stash icons
  await page.evaluate(() => { window.__scorma?.app?.stash?.(); });
  await page.waitForTimeout(600);
  await page.evaluate(() => {
    const tabs = [...document.querySelectorAll('button')];
    tabs.find((b) => /^(stash|inventory|loadout)$/i.test((b.textContent || '').trim()))?.click();
  });
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(OPT, 'inventory-pixel-icons.png'), fullPage: true });
  console.log('wrote inventory-pixel-icons.png');

  // Lobby (no frame)
  await page.evaluate(() => {
    const tabs = [...document.querySelectorAll('button')];
    tabs.find((b) => /^lobby$/i.test((b.textContent || '').trim()))?.click();
  });
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(OPT, 'lobby-pixel-no-frame.png'), fullPage: true });
  console.log('wrote lobby-pixel-no-frame.png');

  const biomes = ['foundry', 'conservatory', 'catacombs', 'observatory', 'training'];
  for (const biome of biomes) {
    await page.evaluate(({ key, save }) => {
      localStorage.setItem(key, JSON.stringify(save));
    }, { key: SAVE_KEY, save: baseSave(biome) });
    await page.reload({ waitUntil: 'networkidle', timeout: 90000 });
    await page.waitForTimeout(800);
    const started = await page.evaluate((b) => {
      try {
        window.__scorma?.app?.soloRaid?.(b, { freeKit: false });
        return { ok: true };
      } catch (e) {
        return { ok: false, reason: String(e?.message || e) };
      }
    }, biome);
    await page.waitForTimeout(3500);
    if (!started.ok) {
      errors.push(`${biome}: ${started.reason}`);
      console.warn('raid failed', biome, started);
      continue;
    }
    await page.keyboard.down('KeyD');
    await page.waitForTimeout(400);
    await page.keyboard.up('KeyD');
    await page.waitForTimeout(200);
    const name = `raid-pixel-${biome}.png`;
    await page.screenshot({ path: path.join(OPT, name) });
    console.log('wrote', name);

    // Return to menu for next biome
    await page.evaluate(() => {
      try {
        window.__scorma?.app?.returnToMenu?.() || window.__scorma?.app?.stash?.();
      } catch (_) { /* ignore */ }
    });
    await page.waitForTimeout(500);
  }

  await browser.close();
  if (vite) {
    try { process.kill(-vite.pid, 'SIGTERM'); } catch (_) { vite.kill('SIGTERM'); }
  }
  if (errors.length) {
    console.error('errors', errors);
    process.exitCode = 1;
  } else {
    console.log('capture-pixel-biomes: PASS');
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
