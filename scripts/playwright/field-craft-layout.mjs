/**
 * Playwright: Field Craft starts closed; toggle opens panel LEFT of Inventory;
 * 2-col recipe grid fits without scroll at 1280/1366/1920; Hatch Key craftable.
 * Screenshots → /opt/cursor/artifacts/field-craft-hatch-key.png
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

const PORT = Number(process.env.SCORMA_PORT || 5191);
const BASE = process.env.SCORMA_URL || `http://127.0.0.1:${PORT}/scorma-crawler/`;
const PAGE_URL = `${BASE}${BASE.includes('?') ? '&' : '?'}debug=1`;

function isNoise(msg) {
  const s = String(msg || '');
  return /favicon|DevTools|Download the React|CursorBrowser|vite.*hmr|Failed to load resource.*favicon|AudioContext|WebGL|GL_|swiftshader|GroupMarkerNotSet|\[vite\]/i.test(s);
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

const SAVE = {
  version: 3,
  name: 'FieldCraft',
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
    quick1: null, quick2: null, quick3: null, quick4: null, quick5: null, quick6: null,
    safe1: null, safe2: null,
    bag: [
      { uid: 'a1', id: 'ammo_light', qty: 60 },
      { uid: 'm1', id: 'mat_alloy', qty: 2 },
      { uid: 'm2', id: 'mat_circuit', qty: 3 },
      { uid: 'm3', id: 'mat_crystal', qty: 2 },
    ],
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
    if (info.raid && info.big) return true;
  }
  return false;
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

  const viewports = [
    { width: 1280, height: 720, tag: '1280' },
    { width: 1366, height: 768, tag: '1366' },
    { width: 1920, height: 1080, tag: '1920' },
  ];

  try {
    for (const vp of viewports) {
      const ctx = await browser.newContext({ viewport: vp });
      const page = await ctx.newPage();
      page.on('pageerror', (e) => pageErrors.push(`${vp.tag}: ${String(e?.stack || e)}`));
      page.on('console', (msg) => {
        if (msg.type() === 'error' && !isNoise(msg.text())) consoleErrors.push(`${vp.tag}: ${msg.text()}`);
      });

      await page.addInitScript((key, data) => {
        try { localStorage.setItem(key, JSON.stringify(data)); } catch (_) { /* ignore */ }
      }, SAVE_KEY, SAVE);

      await page.goto(PAGE_URL, { waitUntil: 'networkidle', timeout: 60000 });
      await page.waitForTimeout(600);
      if (!(await clickBtn(page, /^Start$/i, 'Start'))) throw new Error('Start missing');
      await page.waitForFunction(() => !!window.__scorma?.app, { timeout: 15000 });

      await page.evaluate(() => {
        const app = window.__scorma?.app;
        if (!app?.soloRaid) throw new Error('__scorma.app.soloRaid missing (need ?debug=1)');
        app.soloRaid('training', { trainingMonsters: false });
      });
      if (!(await waitRaid(page))) throw new Error(`failed to enter raid @ ${vp.tag}`);
      await page.waitForTimeout(500);

      const seeded = await page.evaluate(() => {
        const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
        const inv = raid?.me?.inv;
        if (!inv?.add) return { ok: false, reason: 'raid inventory missing' };
        for (const [id, qty] of [['mat_alloy', 2], ['mat_circuit', 3], ['mat_crystal', 2]]) {
          const left = inv.add({
            id,
            uid: `seed_${id}_${Math.random().toString(36).slice(2, 8)}`,
            qty,
          });
          if (left > 0) return { ok: false, reason: `could not add ${id}`, left };
        }
        return { ok: true };
      });
      if (!seeded.ok) throw new Error(`seed mats failed: ${JSON.stringify(seeded)}`);

      await page.keyboard.press('Tab');
      await page.waitForSelector('.raid-inv', { timeout: 5000 });
      await page.waitForTimeout(200);

      // Starts closed: Inventory + Item Info only
      const closed = await page.evaluate(() => {
        const root = document.querySelector('.raid-inv');
        const craft = root?.querySelector('.inv-craft');
        const main = root?.querySelector('.inv-main');
        const side = root?.querySelector('.inv-side:not(.inv-craft)');
        const toggle = [...(main?.querySelectorAll('button') || [])]
          .find((b) => /Field Craft/i.test(b.textContent || ''));
        return {
          ok: !!root && !!main && !!side && !craft && !root.classList.contains('craft-open') && !!toggle,
          hasCraft: !!craft, hasToggle: !!toggle, craftOpen: root?.classList.contains('craft-open'),
        };
      });
      console.log('closed', vp.tag, closed);
      if (!closed.ok) throw new Error(`Field Craft should start closed @ ${vp.tag}: ${JSON.stringify(closed)}`);

      if (!(await clickBtn(page, /^Field Craft$/i, 'Field Craft toggle'))) {
        throw new Error('Field Craft toggle missing');
      }
      await page.waitForTimeout(200);

      const layout = await page.evaluate(() => {
        const root = document.querySelector('.raid-inv');
        const main = root?.querySelector('.inv-main');
        const craft = root?.querySelector('.inv-craft');
        const side = root?.querySelector('.inv-side:not(.inv-craft)');
        if (!root || !main || !craft || !side) {
          return { ok: false, reason: 'missing panels', has: { root: !!root, main: !!main, craft: !!craft, side: !!side } };
        }
        const rr = root.getBoundingClientRect();
        const mr = main.getBoundingClientRect();
        const cr = craft.getBoundingClientRect();
        const sr = side.getBoundingClientRect();
        const sameRow = Math.abs(mr.top - cr.top) < 8 && Math.abs(mr.top - sr.top) < 8;
        // Craft is LEFT of Inventory
        const craftLeftOfInv = cr.right <= mr.left + 2;
        const invLeftOfSide = mr.right <= sr.left + 2;
        const noOverlap = cr.right <= mr.left + 1 && mr.right <= sr.left + 1;
        const noClip = rr.left >= -1 && rr.right <= window.innerWidth + 1
          && rr.top >= -1 && rr.bottom <= window.innerHeight + 1;
        const panel = craft.querySelector('.field-craft');
        const cards = [...craft.querySelectorAll('.field-craft-card')];
        const hatchCard = cards.find((c) => /Hatch Key/i.test(c.textContent || ''));
        const hatchVisible = !!hatchCard && hatchCard.getBoundingClientRect().height > 0;
        const noScroll = (panel?.scrollHeight || 0) <= (panel?.clientHeight || 0) + 2
          && (craft.scrollHeight || 0) <= (craft.clientHeight || 0) + 2;
        const craftEnabled = !!hatchCard && !hatchCard.querySelector('button')?.disabled;
        return {
          ok: sameRow && craftLeftOfInv && invLeftOfSide && noOverlap && noClip
            && hatchVisible && noScroll && cards.length >= 10,
          sameRow, craftLeftOfInv, invLeftOfSide, noOverlap, noClip,
          hatchVisible, noScroll, craftEnabled, cardCount: cards.length,
          scrollH: panel?.scrollHeight, clientH: panel?.clientHeight,
          vw: window.innerWidth, vh: window.innerHeight,
        };
      });
      console.log('layout', vp.tag, layout);
      if (!layout.ok) throw new Error(`layout failed @ ${vp.tag}: ${JSON.stringify(layout)}`);

      if (vp.tag === '1280') {
        const craftResult = await page.evaluate(() => {
          const craft = document.querySelector('.raid-inv .inv-craft');
          const card = [...(craft?.querySelectorAll('.field-craft-card') || [])]
            .find((r) => /Hatch Key/i.test(r.textContent || ''));
          if (!card) return { ok: false, reason: 'Hatch Key card missing' };
          const btn = card.querySelector('button');
          if (!btn || btn.disabled) return { ok: false, reason: 'craft button disabled or missing' };
          btn.click();
          return { ok: true };
        });
        if (!craftResult.ok) throw new Error(`craft click failed: ${JSON.stringify(craftResult)}`);
        await page.waitForTimeout(400);

        const after = await page.evaluate(() => {
          const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
          const inv = raid?.me?.inv;
          const items = inv?.allItems?.() || [];
          const hasKey = items.some((i) => i?.id === 'key_hatch');
          const alloy = items.filter((i) => i?.id === 'mat_alloy').reduce((n, i) => n + (i.qty || 1), 0);
          const circuit = items.filter((i) => i?.id === 'mat_circuit').reduce((n, i) => n + (i.qty || 1), 0);
          const crystal = items.filter((i) => i?.id === 'mat_crystal').reduce((n, i) => n + (i.qty || 1), 0);
          return { hasKey, alloy, circuit, crystal };
        });
        console.log('crafted', after);
        if (!after.hasKey) throw new Error(`Hatch Key not granted: ${JSON.stringify(after)}`);
        if (after.alloy !== 0 || after.circuit !== 0 || after.crystal !== 0) {
          throw new Error(`mats not consumed: ${JSON.stringify(after)}`);
        }

        const shotPath = path.join(OUT, 'field-craft-hatch-key.png');
        await page.screenshot({ path: shotPath, fullPage: false });
        console.log('screenshot', shotPath);
        if (!fs.existsSync(shotPath)) throw new Error('screenshot missing');
      }

      await ctx.close();
    }

    if (pageErrors.length) throw new Error(`pageerror:\n${pageErrors.join('\n')}`);
    if (consoleErrors.length) throw new Error(`console.error:\n${consoleErrors.join('\n')}`);
    console.log('field-craft-layout: ok');
  } finally {
    await browser.close();
    if (vite) {
      try { process.kill(-vite.pid, 'SIGTERM'); } catch (_) { vite.kill('SIGTERM'); }
    }
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
