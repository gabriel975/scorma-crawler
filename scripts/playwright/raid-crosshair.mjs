/**
 * Playwright verification: custom raid crosshair in combat vs inventory/pause/lobby.
 * Checks cursor:none, crosshair DOM, and OS cursor restoration. Fails on page/console errors.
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
import { resolveArtifactsDir } from '../artifactsDir.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = resolveArtifactsDir();

const PORT = Number(process.env.SCORMA_PORT || 5188);
const BASE = process.env.SCORMA_URL || `http://127.0.0.1:${PORT}/scorma-crawler/`;
const PAGE_URL = `${BASE}${BASE.includes('?') ? '&' : '?'}debug=1`;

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
    try { process.kill(-child.pid, 'SIGTERM'); } catch (_) { child.kill('SIGTERM'); }
    throw new Error(`${e.message}\n${log}`);
  }
  return child;
}

const SAVE = {
  version: 3,
  name: 'Crosshair',
  credits: 20000,
  xp: 50,
  level: 5,
  attrPoints: 0,
  attrNodes: ['core'],
  stash: [],
  loadout: {
    weapon1: { uid: 'w1', id: 'gun_scrap_smg', qty: 1, mag: 24 },
    weapon2: null, weapon3: null,
    kit: { uid: 'k1', id: 'kit_basic', qty: 1 },
    shield: null,
    quick1: { uid: 'q1', id: 'c_bandage', qty: 2 },
    quick2: null, quick3: null, quick4: null, quick5: null, quick6: null,
    safe1: null, safe2: null,
    bag: [{ uid: 'a1', id: 'ammo_light', qty: 60 }],
  },
  freeKit: false,
  lore: [],
  stats: { raids: 0, extractions: 0, deaths: 0, kills: 0, bossKills: 0, creditsEarned: 0 },
  settings: { sound: false, shake: false },
};

async function clickBtn(page, re, label) {
  const buttons = page.locator('button');
  const n = await buttons.count();
  for (let i = 0; i < n; i++) {
    const b = buttons.nth(i);
    if (!(await b.isVisible().catch(() => false))) continue;
    const text = ((await b.innerText().catch(() => '')) || '').replace(/\s+/g, ' ').trim();
    if (re.test(text)) {
      console.log('click', label, JSON.stringify(text));
      await b.click({ timeout: 8000 });
      await page.waitForTimeout(400);
      return true;
    }
  }
  console.log('miss', label, String(re));
  return false;
}

async function waitRaid(page) {
  for (let i = 0; i < 50; i++) {
    await page.waitForTimeout(300);
    const info = await page.evaluate(() => {
      const g = window.__scorma?.game || window.Phaser?.GAMES?.[0];
      const raid = g?.scene?.isActive?.('Raid') || g?.scene?.getScene?.('Raid')?.sys?.settings?.active;
      const canvases = [...document.querySelectorAll('canvas')];
      const big = canvases.some((c) => (c.offsetWidth || 0) >= 480);
      return { raid: !!raid, big };
    });
    if (info.raid && info.big) {
      console.log('raid ok', info);
      return true;
    }
  }
  return false;
}

async function startRaid(page) {
  await page.evaluate(() => {
    const app = window.__scorma?.app;
    if (!app?.soloRaid) throw new Error('__scorma.app.soloRaid missing (need ?debug=1)');
    app.soloRaid('training', { trainingMonsters: false });
  });
  if (!(await waitRaid(page))) throw new Error('failed to enter raid');
}

async function crosshairState(page) {
  return page.evaluate(() => {
    const app = document.getElementById('app');
    const game = document.getElementById('game');
    const canvas = game?.querySelector('canvas');
    const xh = document.querySelector('.raid-crosshair');
    const cs = canvas ? getComputedStyle(canvas).cursor : null;
    const gs = game ? getComputedStyle(game).cursor : null;
    return {
      hasClass: !!(app?.classList.contains('raid-cursor-none') || game?.classList.contains('raid-cursor-none')),
      canvasCursor: cs,
      gameCursor: gs,
      crosshairExists: !!xh,
      crosshairHidden: xh ? !!xh.hidden : null,
      arms: xh ? xh.querySelectorAll('.xh-light .xh-arm').length : 0,
      invOpen: !!document.querySelector('.raid-inv'),
      pauseOpen: !!document.querySelector('.pause'),
      lobbyish: /LOBBY|Ready Up|STASH|TRADER/i.test(document.body?.innerText || ''),
    };
  });
}

async function shot(page, name) {
  const p = path.join(OUT, `crosshair-${name}.png`);
  await page.screenshot({ path: p, fullPage: false });
  console.log('screenshot', p);
}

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
  const pageErrors = [];
  const consoleErrors = [];
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => pageErrors.push(String(e?.stack || e)));
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !isNoise(msg.text())) consoleErrors.push(msg.text());
  });

  await page.addInitScript((key, data) => {
    try { localStorage.setItem(key, JSON.stringify(data)); } catch (_) { /* ignore */ }
  }, SAVE_KEY, SAVE);

  await page.goto(PAGE_URL, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(800);

  // Lobby baseline: no combat cursor
  if (!(await clickBtn(page, /^Start$/i, 'Start'))) throw new Error('Start missing');
  await page.waitForTimeout(600);
  await page.waitForFunction(() => !!window.__scorma?.app, { timeout: 15000 });
  await page.mouse.move(700, 450);
  await page.waitForTimeout(200);
  let st = await crosshairState(page);
  console.log('lobby', st);
  if (st.hasClass || (st.crosshairExists && !st.crosshairHidden)) {
    throw new Error('lobby should not hide OS cursor / show crosshair');
  }
  await shot(page, '01-lobby');

  // Enter training raid via debug API (same path as skill-tree e2e)
  await startRaid(page);
  await page.waitForTimeout(800);

  // Active combat: move mouse over canvas, expect cursor:none + visible crosshair
  const box = await page.locator('#game canvas').first().boundingBox();
  if (!box) throw new Error('no game canvas');
  await page.mouse.move(box.x + box.width * 0.55, box.y + box.height * 0.45);
  await page.waitForTimeout(250);
  // Nudge the scene update loop
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(200);
  await page.keyboard.up('KeyD');
  await page.waitForTimeout(200);

  st = await crosshairState(page);
  console.log('combat', st);
  await shot(page, '02-combat');
  if (!st.crosshairExists) throw new Error('crosshair DOM missing in raid');
  if (st.crosshairHidden) throw new Error('crosshair hidden during active combat');
  if (!st.hasClass) throw new Error('raid-cursor-none class missing during combat');
  if (st.canvasCursor !== 'none' && st.gameCursor !== 'none') {
    throw new Error(`expected cursor:none, got canvas=${st.canvasCursor} game=${st.gameCursor}`);
  }
  if (st.arms < 4) throw new Error('crosshair arms missing');

  // Inventory restores OS cursor
  await page.keyboard.press('Tab');
  await page.waitForTimeout(500);
  st = await crosshairState(page);
  console.log('inventory', st);
  await shot(page, '03-inventory');
  if (!st.invOpen) throw new Error('inventory did not open');
  if (!st.crosshairHidden) throw new Error('crosshair should hide with inventory open');
  if (st.hasClass) throw new Error('raid-cursor-none should clear with inventory open');

  await page.keyboard.press('Tab');
  await page.waitForTimeout(400);

  // Pause menu restores OS cursor
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  st = await crosshairState(page);
  console.log('pause', st);
  await shot(page, '04-pause');
  if (!st.pauseOpen) throw new Error('pause menu did not open');
  if (!st.crosshairHidden) throw new Error('crosshair should hide while paused');
  if (st.hasClass) throw new Error('raid-cursor-none should clear while paused');

  // Resume → combat cursor again
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.5);
  await page.waitForTimeout(200);
  st = await crosshairState(page);
  console.log('resumed', st);
  if (st.crosshairHidden || !st.hasClass) throw new Error('crosshair should return after resume');

  // Leave raid back to lobby
  await page.evaluate(() => {
    const app = window.__scorma?.app;
    const g = window.__scorma?.game || window.Phaser?.GAMES?.[0];
    const raid = g?.scene?.getScene?.('Raid');
    if (raid?.endTraining) raid.endTraining();
    else app?.stash?.('lobby');
  });
  await page.waitForTimeout(1000);
  await page.mouse.move(700, 450);
  await page.waitForTimeout(200);
  st = await crosshairState(page);
  console.log('after exit', st);
  await shot(page, '05-lobby-after');
  if (st.hasClass) throw new Error('cursor:none stuck after leaving raid');
  if (st.crosshairExists && !st.crosshairHidden) throw new Error('crosshair still visible after leaving raid');

  await browser.close();
  if (vite) {
    try { process.kill(-vite.pid, 'SIGTERM'); } catch (_) { try { vite.kill('SIGTERM'); } catch (_) {} }
  }

  console.log('\n=== RAID CROSSHAIR PLAYWRIGHT ===');
  console.log('pageErrors', pageErrors.length ? pageErrors : 'none');
  console.log('consoleErrors', consoleErrors.length ? consoleErrors : 'none');
  if (pageErrors.length || consoleErrors.length) {
    console.error('FAIL');
    process.exit(1);
  }
  console.log('PASS');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
