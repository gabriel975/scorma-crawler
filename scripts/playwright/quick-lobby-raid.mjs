import '../stub-location.mjs';
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { SAVE_KEY } from '../../src/config.js';
import { makeItem } from '../../src/data/items.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = Number(process.env.SCORMA_PORT || 5211);
const BASE = `http://127.0.0.1:${PORT}/scorma-crawler/`;
const OPT = '/opt/cursor/artifacts';
fs.mkdirSync(OPT, { recursive: true });

async function wait(url, ms = 60000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    try {
      const r = await fetch(url, { redirect: 'manual' });
      if (r.ok || r.status === 304) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('server down');
}

let vite = null;
try {
  await wait(BASE, 1500);
} catch {
  vite = spawn('npx', ['vite', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], {
    cwd: ROOT, stdio: 'ignore', detached: true,
  });
  await wait(BASE, 60000);
}

const { chromium } = await import('playwright');
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const save = {
  version: 6, name: 'HostPilot', nameSet: true, credits: 5000, xp: 2000, level: 12,
  attrPoints: 0, attrNodes: ['core'], abilityLoadout: [null, null, null], keystoneToggles: {},
  stash: [], stashUpgrades: 1, loadoutPresets: [],
  loadout: {
    bag: [], primary: makeItem('gun_service_pistol', 1), secondary: null, melee: makeItem('melee_crowbar', 1),
    helmet: makeItem('armor_ironclad_helmet', 1), vest: makeItem('armor_ironclad_vest', 1), boots: makeItem('armor_ironclad_boots', 1),
  },
  freeKit: false, freeLoadout: false, lore: [], unlockedBlueprints: [],
  stats: { raids: 0, extractions: 0, deaths: 0, kills: 0, bossKills: 0, creditsEarned: 0 },
  settings: { sound: false, shake: true, lowFx: true },
  cosmetics: { outfit: 'outfit_foundry', hat: 'hat_archon_crown', aura: 'aura_ember', weaponSkin: 'weaponSkin_none' },
  selectedMap: 'foundry', selectedTier: 'standard', selectedMutators: [], raidTiers: {}, bestScores: {}, questProgress: {}, questClaimed: [],
};
await page.goto(`${BASE}?debug=1`, { waitUntil: 'networkidle', timeout: 90000 });
await page.evaluate(({ key, save }) => localStorage.setItem(key, JSON.stringify(save)), { key: SAVE_KEY, save });
await page.reload({ waitUntil: 'networkidle', timeout: 90000 });
await page.waitForTimeout(800);
await page.evaluate(() => window.__scorma?.app?.stash?.());
await page.waitForTimeout(500);
await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => /^lobby$/i.test((b.textContent || '').trim()))?.click());
await page.waitForTimeout(700);
const badge = await page.evaluate(() => document.querySelector('.version-badge')?.textContent || '');
await page.screenshot({ path: path.join(OPT, 'ship-lobby.png') });
await page.evaluate(() => window.__scorma?.app?.soloRaid?.('conservatory', { freeKit: false }));
await page.waitForTimeout(3500);
const raid = await page.evaluate(() => {
  const r = window.__scorma?.game?.scene?.getScene?.('Raid');
  const keys = ['player_down', 'e_zombie', 'crate', 'e_drill_colossus', 'e_aethelgard', 'tiles_conservatory'];
  return {
    badge: document.querySelector('.version-badge')?.textContent || '',
    hasMe: !!r?.me,
    missing: keys.filter((k) => r && !r.textures.exists(k)),
  };
});
await page.screenshot({ path: path.join(OPT, 'ship-raid-conservatory.png') });
console.log(JSON.stringify({ badge, raid, errors: errors.slice(0, 8) }, null, 2));
await browser.close();
if (vite) try { process.kill(-vite.pid, 'SIGTERM'); } catch {}
if (errors.length || !raid.hasMe || raid.missing.length) {
  console.error('quick-lobby-raid: FAIL');
  process.exitCode = 1;
} else console.log('quick-lobby-raid: PASS');
