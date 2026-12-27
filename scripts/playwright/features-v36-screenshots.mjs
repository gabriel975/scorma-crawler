/**
 * Screenshots: cosmetics screen (left/right layout) + live deep-dive raid HUD.
 */
import '../stub-location.mjs';
import { spawn } from 'child_process';
import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SAVE_KEY } from '../../src/config.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '../..');
const OUT = path.join(ROOT, 'screenshots-v36');
const ARTIFACTS = '/opt/cursor/artifacts';
const PORT = Number(process.env.SCORMA_PORT || 4173);
const BASE = process.env.BASE_URL || `http://127.0.0.1:${PORT}/scorma-crawler/`;

fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(ARTIFACTS, { recursive: true });

async function waitServer(url, ms = 60000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    try {
      const r = await fetch(url, { redirect: 'manual' });
      if (r.ok || r.status === 304) return;
    } catch (_) { /* retry */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`server not up: ${url}`);
}

const SAVE = {
  version: 6,
  name: 'Screenshot',
  nameSet: true,
  raidTiers: { foundry: 2, conservatory: 2, catacombs: 2, observatory: 2 },
  styleTokens: 120,
  cosmeticOwned: ['outfit_foundry', 'outfit_void', 'hat_scout', 'hat_archon_crown', 'aura_ember', 'aura_rift_wide', 'weaponSkin_gold', 'weaponSkin_void'],
  cosmetics: {
    outfit: 'outfit_foundry',
    hat: 'hat_scout',
    aura: 'aura_ember',
    weaponSkin: 'weaponSkin_none',
  },
  credits: 500,
  xp: 0,
  level: 5,
  stash: [],
  loadout: { bag: [], helmet: null, vest: null, boots: null, weapon1: null, weapon2: null, weapon3: null },
  settings: { sound: false, shake: false, lowFx: true, graphics: 'performance', volumeMaster: 1, volumeSfx: 1, volumeMusic: 1 },
};

async function main() {
  let vite = null;
  try {
    await waitServer(BASE, 2000);
  } catch {
    vite = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], {
      cwd: ROOT, stdio: 'ignore', detached: true,
    });
    await waitServer(BASE, 90000);
  }

  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const errors = [];

  for (const [label, viewport] of [['desktop', { width: 1280, height: 720 }], ['mobile', { width: 390, height: 844 }]]) {
    const page = await browser.newPage({ viewport });
    page.on('pageerror', (e) => errors.push(`${label}: ${e.message}`));

    await page.goto(`${BASE}?debug=1`, { waitUntil: 'networkidle', timeout: 120000 });
    await page.evaluate(({ key, save }) => {
      localStorage.setItem(key, JSON.stringify(save));
    }, { key: SAVE_KEY, save: SAVE });
    await page.reload({ waitUntil: 'networkidle', timeout: 120000 });
    await page.waitForTimeout(600);
    await page.evaluate(() => window.__scorma?.app?.stash?.());
    await page.waitForTimeout(400);
    await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => /^lobby$/i.test((b.textContent || '').trim()))?.click());
    await page.waitForTimeout(500);

    await page.click('button:has-text("Cosmetics")');
    await page.waitForSelector('.cosmetics-body');
    await page.waitForTimeout(400);
    const cosmeticShot = path.join(OUT, `cosmetics-screen-${label}.png`);
    await page.screenshot({ path: cosmeticShot, fullPage: false });
    if (label === 'desktop') {
      fs.copyFileSync(cosmeticShot, path.join(ARTIFACTS, 'cosmetics-screen.png'));
    }

    for (const tab of ['Hat', 'Aura', 'Weapon Skin', 'Outfit']) {
      await page.click(`button.cosmetics-tab:has-text("${tab}")`);
      await page.waitForTimeout(200);
    }
    await page.click('button:has-text("Close")');
    await page.waitForTimeout(300);
    await page.close();
  }

  const raidPage = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  raidPage.on('pageerror', (e) => errors.push(`raid: ${e.message}`));
  await raidPage.goto(`${BASE}?debug=1`, { waitUntil: 'networkidle', timeout: 120000 });
  await raidPage.evaluate(({ key, save }) => {
    localStorage.setItem(key, JSON.stringify(save));
  }, { key: SAVE_KEY, save: SAVE });
  await raidPage.reload({ waitUntil: 'networkidle', timeout: 120000 });
  await raidPage.waitForTimeout(500);
  await raidPage.evaluate(() => {
    window.__scorma?.app?.soloRaid?.('foundry', { deepDive: true, freeKit: true });
  });
  await raidPage.waitForFunction(() => {
    const r = window.__scorma?.game?.scene?.getScene?.('Raid');
    return !!(r?.me && r?.deepDive?.active && r.deepDive.depth === 1);
  }, { timeout: 45000 });
  await raidPage.evaluate(() => {
    window.__scorma.game.scene.getScene('Raid').beginDeepDescent();
  });
  await raidPage.waitForFunction(() => {
    const r = window.__scorma?.game?.scene?.getScene?.('Raid');
    return !!(r?.me && r?.deepDive?.active && r.deepDive.depth === 2 && window.__scorma.game.scene.isActive('Raid'));
  }, { timeout: 60000 });
  await raidPage.waitForTimeout(1200);
  const raidInfo = await raidPage.evaluate(() => {
    const r = window.__scorma?.game?.scene?.getScene?.('Raid');
    return {
      depth: r?.deepDive?.depth,
      raidActive: window.__scorma?.game?.scene?.isActive?.('Raid'),
      hasHud: !!document.querySelector('.hud'),
      deepHud: document.querySelector('.hud-deep-top')?.textContent || '',
      versionBadge: document.querySelector('.version-badge')?.textContent || '',
    };
  });
  const raidShot = path.join(OUT, 'deep-dive-raid.png');
  await raidPage.screenshot({ path: raidShot, fullPage: false });
  fs.copyFileSync(raidShot, path.join(ARTIFACTS, 'deep-dive-raid.png'));

  await browser.close();
  if (vite) try { process.kill(-vite.pid, 'SIGTERM'); } catch (_) { /* ignore */ }

  console.log(JSON.stringify({ raidInfo, errors, out: OUT, artifacts: ARTIFACTS }, null, 2));
  if (errors.length || raidInfo.depth !== 2 || !raidInfo.raidActive) {
    console.error('features-v36-screenshots: FAIL');
    process.exit(1);
  }
  console.log('features-v36-screenshots: OK');
}

main().catch((e) => { console.error(e); process.exit(1); });