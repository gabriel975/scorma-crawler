/**
 * Capture a death-screen screenshot showing a readable cause (Dread Knight).
 * Uses ?debug=1 + __scorma.app.soloRaid, then forces onLocalDeath with an enemy id.
 */
import '../stub-location.mjs';
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { SAVE_KEY } from '../../src/config.js';
import { resolveArtifactsDir } from '../artifactsDir.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = resolveArtifactsDir();
const ARTIFACTS = '/opt/cursor/artifacts';

const PORT = Number(process.env.SCORMA_PORT || 5191);
const BASE = process.env.SCORMA_URL || `http://127.0.0.1:${PORT}/scorma-crawler/`;
const PAGE_URL = `${BASE}${BASE.includes('?') ? '&' : '?'}debug=1`;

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

const SAVE = {
  version: 3,
  name: 'DeathShot',
  credits: 5000,
  xp: 10,
  level: 3,
  attrPoints: 0,
  attrNodes: ['core'],
  stash: [],
  loadout: {
    weapon1: { uid: 'w1', id: 'gun_scrap_smg', qty: 1, mag: 24 },
    weapon2: null, weapon3: null,
    kit: { uid: 'k1', id: 'kit_basic', qty: 1 },
    shield: null,
    quick1: null, quick2: null, quick3: null, quick4: null, quick5: null, quick6: null,
    safe1: null, safe2: null,
    bag: [],
  },
  freeKit: false,
  lore: [],
  stats: { raids: 0, extractions: 0, deaths: 0, kills: 0, bossKills: 0, creditsEarned: 0 },
  settings: { sound: false, shake: false },
};

async function main() {
  let playwright;
  try {
    playwright = await import('playwright');
  } catch (_) {
    console.error('playwright missing — run: npm install --no-save playwright && npx playwright install chromium');
    process.exit(1);
  }
  const { chromium } = playwright;
  const vite = await ensureVite();
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();

  await page.addInitScript((key, data) => {
    try { localStorage.setItem(key, JSON.stringify(data)); } catch (_) { /* ignore */ }
  }, SAVE_KEY, SAVE);

  await page.goto(PAGE_URL, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(800);

  const start = page.locator('button', { hasText: /^Start$/i });
  if (await start.count()) {
    await start.first().click();
    await page.waitForTimeout(600);
  }
  await page.waitForFunction(() => !!window.__scorma?.app, { timeout: 15000 });

  await page.evaluate(() => {
    const app = window.__scorma?.app;
    if (!app?.soloRaid) throw new Error('soloRaid missing');
    app.soloRaid('catacombs', {});
  });

  await page.waitForFunction(() => {
    const g = window.__scorma?.game || window.Phaser?.GAMES?.[0];
    return !!(g?.scene?.isActive?.('Raid') || g?.scene?.getScene?.('Raid')?.sys?.settings?.active);
  }, { timeout: 20000 });
  await page.waitForTimeout(800);

  // Force a death with an enemy-type source so the result line shows "Dread Knight".
  await page.evaluate(() => {
    const g = window.__scorma?.game || window.Phaser?.GAMES?.[0];
    const raid = g?.scene?.getScene?.('Raid') || g?.scene?.scenes?.find((s) => s.me);
    if (!raid?.me || !raid.onLocalDeath) throw new Error('raid/me missing');
    raid.solo = true;
    raid.training = false;
    raid.me.invuln = 0;
    raid.me.hp = 1;
    raid.me.takeDamage(9999, { source: 'dread_knight' });
  });

  await page.waitForSelector('.panel.result, .headline.lose, h1.headline', { timeout: 8000 });
  await page.waitForTimeout(400);

  const text = await page.evaluate(() => document.querySelector('.panel.result')?.innerText || document.body.innerText.slice(0, 800));
  console.log('result text:\n', text);
  if (!/Dread Knight/i.test(text)) {
    throw new Error(`expected "Dread Knight" on death screen, got: ${text.slice(0, 400)}`);
  }
  if (!/LOST IN THE DARK/i.test(text)) {
    throw new Error('expected LOST IN THE DARK headline');
  }

  fs.mkdirSync(OUT, { recursive: true });
  fs.mkdirSync(ARTIFACTS, { recursive: true });
  const outName = 'death-screen-dread-knight.png';
  const outPath = path.join(OUT, outName);
  const artPath = path.join(ARTIFACTS, outName);
  await page.screenshot({ path: outPath, fullPage: false });
  fs.copyFileSync(outPath, artPath);
  console.log('screenshot', outPath);
  console.log('artifact', artPath);

  await browser.close();
  if (vite) {
    try { process.kill(-vite.pid, 'SIGTERM'); } catch (_) { vite.kill('SIGTERM'); }
  }
  console.log('death-cause-shot: ok');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
