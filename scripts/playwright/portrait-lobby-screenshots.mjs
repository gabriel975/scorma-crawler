/**
 * Lobby tab screenshots for portrait (390x844) and desktop (1366x768).
 * Usage: SHOT_DIR=/path OUT_PREFIX=before- node scripts/playwright/portrait-lobby-screenshots.mjs
 */
import '../stub-location.mjs';
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { SAVE_KEY } from '../../src/config.js';

const TABS = [
  ['loadout', 'stash'],
  ['quests', 'quests'],
  ['crafting', 'crafting'],
  ['trader', 'trader'],
  ['journal', 'journal'],
  ['attributes', 'skills'],
];

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHOT_DIR = process.env.SHOT_DIR || '/opt/cursor/artifacts/portrait-lobby';
const PREFIX = process.env.OUT_PREFIX || '';
const PORT = Number(process.env.SCORMA_PORT || 5197);
const BASE = process.env.SCORMA_URL || `http://127.0.0.1:${PORT}/scorma-crawler/`;

const VIEWPORTS = [
  { tag: '390x844', width: 390, height: 844 },
  { tag: '1366x768', width: 1366, height: 768 },
];

function baseSave() {
  return {
    version: 6,
    name: 'AuditBot',
    nameSet: true,
    credits: 5000,
    xp: 5000,
    level: 10,
    attrPoints: 5,
    attrNodes: ['core'],
    abilityLoadout: [null, null, null],
    keystoneToggles: {},
    stash: [
      { uid: 's1', id: 'c_bandage', qty: 3 },
      { uid: 's2', id: 'ammo_light', qty: 40 },
    ],
    stashUpgrades: 0,
    loadoutPresets: [],
    loadout: {
      bag: [],
      primary: { uid: 'p1', id: 'gun_scrap_smg', qty: 1 },
      secondary: null,
      melee: null,
      helmet: null,
      vest: null,
      boots: null,
      kit: { uid: 'k1', id: 'kit_basic', qty: 1 },
      quick1: null,
      quick2: null,
      quick3: null,
      quick4: null,
      quick5: null,
      quick6: null,
      quick7: null,
      safe1: null,
      safe2: null,
    },
    freeKit: false,
    freeLoadout: false,
    lore: ['lore_mines_1'],
    unlockedBlueprints: [],
    stats: { raids: 2, extractions: 1, deaths: 1, kills: 12, bossKills: 0, creditsEarned: 400 },
    settings: { sound: false, shake: true, lowFx: false },
    cosmetics: { outfit: 'outfit_none', hat: 'hat_none', aura: 'aura_none', weaponSkin: 'weaponSkin_none' },
    selectedMap: 'foundry',
    selectedTier: 'standard',
    selectedMutators: [],
    raidTiers: {},
    bestScores: {},
    questProgress: {},
    questClaimed: [],
  };
}

async function waitForServer(url, ms = 45000) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    try {
      const res = await fetch(url, { redirect: 'manual' });
      if (res.ok || res.status === 304) return;
    } catch (_) { /* retry */ }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`server not reachable: ${url}`);
}

async function ensureVite(usePreview) {
  const url = BASE;
  try {
    await waitForServer(url, 1500);
    return null;
  } catch (_) { /* start */ }
  const cmd = usePreview
    ? ['vite', 'preview', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1']
    : ['vite', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'];
  const child = spawn('npx', cmd, {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env },
    detached: true,
  });
  await waitForServer(url, 45000);
  return child;
}

async function main() {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  const usePreview = process.env.USE_PREVIEW === '1';
  const vite = await ensureVite(usePreview);
  const { chromium } = await import('playwright');
  const browser = await chromium.launch({ headless: true });
  const paths = [];

  try {
    for (const vp of VIEWPORTS) {
      const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
      await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await page.evaluate(({ key, save }) => {
        localStorage.setItem(key, JSON.stringify(save));
      }, { key: SAVE_KEY, save: baseSave() });
      await page.reload({ waitUntil: 'domcontentloaded', timeout: 60000 });
      await page.waitForSelector('text=Start', { timeout: 30000 });
      await page.click('text=Start');
      await page.waitForSelector('.top-nav-tab', { timeout: 30000 });

      for (const [tabId, slug] of TABS) {
        await page.locator(`.top-nav-tab[data-tab="${tabId}"]`).click();
        await page.waitForTimeout(400);
        const name = `${PREFIX}${slug}-${vp.tag}.png`;
        const dest = path.join(SHOT_DIR, name);
        await page.screenshot({ path: dest, type: 'png' });
        paths.push(dest);
        console.log('wrote', dest);
      }
      await page.close();
    }
  } finally {
    await browser.close();
    if (vite) try { process.kill(-vite.pid, 'SIGTERM'); } catch (_) { vite.kill('SIGTERM'); }
  }
  console.log(JSON.stringify({ shotDir: SHOT_DIR, paths }, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});