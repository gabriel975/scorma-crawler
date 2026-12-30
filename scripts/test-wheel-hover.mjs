/**
 * Playwright: open the Q radial menu and assert hover/selection matches the
 * exact visual geometry of every slot (centers + inner/outer edges) across
 * default and non-default viewports. Saves a verification screenshot.
 *
 * Skips cleanly when the dev/preview server or Playwright is unavailable
 * (same pattern as test-mp-return-lobby.mjs).
 */
import './stub-location.mjs';
import fs from 'fs';
import path from 'path';
import http from 'http';
import { resolveArtifactsDir } from './artifactsDir.mjs';

const baseRaw = process.env.SCORMA_URL || 'http://127.0.0.1:5173/scorma-crawler/';
const baseUrl = new URL(baseRaw, 'http://127.0.0.1');
baseUrl.searchParams.set('debug', '1');
const BASE = baseUrl.href;
const OUT = resolveArtifactsDir();

function reachable(url, timeoutMs = 1500) {
  return new Promise((resolve) => {
    try {
      const req = http.get(url, (res) => {
        res.resume();
        resolve(res.statusCode >= 200 && res.statusCode < 500);
      });
      req.on('error', () => resolve(false));
      req.setTimeout(timeoutMs, () => {
        req.destroy();
        resolve(false);
      });
    } catch (_) {
      resolve(false);
    }
  });
}

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch (_) {
  console.log('test-wheel-hover: skip playwright (not installed)');
  process.exit(0);
}

if (!(await reachable(BASE.replace(/\?.*$/, '')))) {
  console.log('test-wheel-hover: skip playwright (dev server not reachable)');
  process.exit(0);
}

const SAVE = {
  version: 3,
  name: 'WheelHover',
  credits: 5000,
  xp: 0,
  level: 1,
  attrPoints: 0,
  attrNodes: ['core'],
  stash: [],
  loadout: {
    weapon1: { uid: 'w1', id: 'gun_scrap_smg', qty: 1, mods: [null, null, null, null] },
    weapon2: null,
    weapon3: null,
    kit: { uid: 'k1', id: 'kit_scout_2', qty: 1 },
    shield: null,
    quick1: { uid: 'q1', id: 'c_bandage', qty: 2 },
    quick2: { uid: 'q2', id: 'c_frag', qty: 1 },
    quick3: { uid: 'q3', id: 'c_antidote', qty: 1 },
    quick4: { uid: 'q4', id: 'c_stim', qty: 1 },
    quick5: { uid: 'q5', id: 'c_medkit', qty: 1 },
    quick6: null,
    quick7: null,
    quick8: null,
    quick9: null,
    safe1: null,
    safe2: null,
    safe3: null,
    bag: [{ uid: 'a1', id: 'ammo_light', qty: 40 }],
  },
  freeKit: false,
  lore: [],
  stats: { raids: 0, extractions: 0, deaths: 0, kills: 0, bossKills: 0, creditsEarned: 0 },
  settings: { sound: false, shake: false },
};

const FORCED = [
  { uid: 'q1', id: 'c_bandage', qty: 2 },
  { uid: 'q2', id: 'c_frag', qty: 1 },
  { uid: 'q3', id: 'c_antidote', qty: 1 },
  { uid: 'q4', id: 'c_stim', qty: 1 },
  { uid: 'q5', id: 'c_medkit', qty: 1 },
  null,
  null,
];

async function clickBtn(page, re) {
  const buttons = page.locator('button');
  const n = await buttons.count();
  for (let i = 0; i < n; i++) {
    const b = buttons.nth(i);
    if (!(await b.isVisible().catch(() => false))) continue;
    const text = ((await b.innerText().catch(() => '')) || '').replace(/\s+/g, ' ').trim();
    if (re.test(text)) {
      await b.click();
      await page.waitForTimeout(400);
      return true;
    }
  }
  return false;
}

async function waitForRaid(page, attempts = 45) {
  for (let i = 0; i < attempts; i++) {
    await page.waitForTimeout(400);
    const ok = await page.evaluate(() => {
      const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
      const lobby = /LOBBY|TRADER|CRAFTING/i.test(document.body?.innerText || '');
      return !!(raid?.me && raid?.wheel && !lobby);
    });
    if (ok) return true;
  }
  return false;
}

async function deploy(page) {
  await page.addInitScript((data) => {
    localStorage.setItem('scorma.save.v1', JSON.stringify(data));
  }, SAVE);
  await page.goto(BASE, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(800);
  if (await clickBtn(page, /^Start$/i)) {
    await page.waitForTimeout(400);
  }
  const hooked = await page.evaluate(() => {
    const app = window.__scorma?.app;
    if (!app?.soloRaid) return false;
    app.soloRaid('training', { trainingMonsters: false });
    return true;
  });
  if (hooked && (await waitForRaid(page))) return;

  // UI fallback (dev-only flows / older saves)
  await clickBtn(page, /^Ready Up$/i);
  await page.waitForTimeout(300);
  if (!(await clickBtn(page, /Ready Up with Free Loadout/i))) {
    await clickBtn(page, /^Ready Up$/i);
  }
  await clickBtn(page, /Take Free Loadout|Take it|Deploy anyway/i);
  if (await waitForRaid(page)) return;
  throw new Error('failed to enter raid');
}

/** Visual sample points for every filled slot via SVG CTM (same space as wedges). */
async function visualSamples(page, items) {
  return page.evaluate((itemList) => {
    const raid = window.__scorma.game.scene.getScene('Raid');
    raid.wheel.show(itemList);
    const svg = raid.wheel.svg;
    const ctm = svg.getScreenCTM();
    const INNER = 52;
    const OUTER = 140;
    const ICON = 96;
    const SLOTS = 8;
    const out = [];
    for (let i = 0; i < itemList.length; i++) {
      if (!itemList[i]) continue;
      const a = (i / SLOTS) * Math.PI * 2 - Math.PI / 2;
      const pts = [
        { label: 'center', r: ICON, da: 0 },
        { label: 'inner', r: INNER + 4, da: 0 },
        { label: 'outer', r: OUTER - 4, da: 0 },
        { label: 'ccw', r: ICON, da: -Math.PI / 16 },
        { label: 'cw', r: ICON, da: Math.PI / 16 },
      ];
      for (const p of pts) {
        const ang = a + p.da;
        const pt = new DOMPoint(Math.cos(ang) * p.r, Math.sin(ang) * p.r).matrixTransform(ctm);
        out.push({ slot: i, label: p.label, x: pt.x, y: pt.y });
      }
    }
    return out;
  }, items);
}

async function readHot(page) {
  return page.evaluate(() => {
    const raid = window.__scorma.game.scene.getScene('Raid');
    // Drive the same path as the game loop (pointer already updated by mouse.move).
    const p = raid.input.activePointer;
    const bounds = raid.scale.canvasBounds;
    const ds = raid.scale.displayScale;
    raid.wheel.update(bounds.left + p.x / ds.x, bounds.top + p.y / ds.y);
    const hotClass = [...document.querySelectorAll('.wheel .seg')].findIndex((s) =>
      s.classList.contains('hot'),
    );
    return { hot: raid.wheel.hot, hotClass };
  });
}

async function runViewport(browser, viewport, { screenshot = false } = {}) {
  const page = await browser.newPage({ viewport });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await deploy(page);

  // Equip known quick slots so hold-Q / consumables() match FORCED.
  await page.evaluate((forced) => {
    const raid = window.__scorma.game.scene.getScene('Raid');
    const inv = raid.me.inv;
    for (let i = 0; i < forced.length; i++) {
      inv.eq[`quick${i + 1}`] = forced[i];
    }
  }, FORCED);

  await page.keyboard.down('q');
  await page.waitForTimeout(120);
  // wheelInput may have shown from consumables — force FORCED for stable asserts
  await page.evaluate((forced) => {
    window.__scorma.game.scene.getScene('Raid').wheel.show(forced);
  }, FORCED);

  const samples = await visualSamples(page, FORCED);
  // Re-show after visualSamples (it calls show); keep Q held
  await page.evaluate((forced) => {
    window.__scorma.game.scene.getScene('Raid').wheel.show(forced);
  }, FORCED);

  const failures = [];
  let shotSlot = null;
  for (const s of samples) {
    await page.mouse.move(s.x, s.y);
    await page.waitForTimeout(40);
    const { hot, hotClass } = await readHot(page);
    if (hot !== s.slot || hotClass !== s.slot) {
      failures.push({
        viewport,
        ...s,
        hot,
        hotClass,
      });
    } else if (screenshot && !shotSlot && s.label === 'center' && s.slot === 0) {
      shotSlot = s;
      // Settle on the visual icon center of the top wedge before capturing proof.
      await page.mouse.move(s.x, s.y);
      await page.waitForTimeout(100);
      await readHot(page);
      await page.screenshot({
        path: path.join(OUT, 'wheel-hover-aligned.png'),
        fullPage: false,
      });
    }
  }

  await page.keyboard.up('q');
  await page.close();
  return { failures, errors, sampleCount: samples.length };
}

const browser = await chromium.launch({ headless: true });
const allFailures = [];
const allErrors = [];

{
  const r = await runViewport(browser, { width: 1280, height: 800 }, { screenshot: true });
  allFailures.push(...r.failures);
  allErrors.push(...r.errors);
  console.log(`viewport 1280x800: ${r.sampleCount - r.failures.length}/${r.sampleCount} ok`);
}

{
  // Non-default / letterboxed aspect — this is where the old canvas-center math failed.
  const r = await runViewport(browser, { width: 900, height: 700 });
  allFailures.push(...r.failures);
  allErrors.push(...r.errors);
  console.log(`viewport 900x700: ${r.sampleCount - r.failures.length}/${r.sampleCount} ok`);
}

await browser.close();

if (allErrors.length) {
  console.error('page errors', allErrors.slice(0, 5));
  process.exit(1);
}
if (allFailures.length) {
  console.error('hover mismatches', JSON.stringify(allFailures.slice(0, 12), null, 2));
  process.exit(1);
}

console.log('test-wheel-hover ok');
console.log('screenshot', path.join(OUT, 'wheel-hover-aligned.png'));
