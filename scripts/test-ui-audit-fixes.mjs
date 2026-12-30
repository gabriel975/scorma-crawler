/**
 * Regression checks for UI audit fixes (settings bounds, Deep Dive null text, map-select stacking).
 * Playwright section runs when SCORMA_URL / preview is reachable.
 */
import './stub-location.mjs';
import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { resolveArtifactsDir } from './artifactsDir.mjs';

const lobby = fs.readFileSync('src/ui/stash/lobby.js', 'utf8');
const menu = fs.readFileSync('src/ui/menu.js', 'utf8');
const css = fs.readFileSync('src/ui/style.css', 'utf8');
const dom = fs.readFileSync('src/ui/dom.js', 'utf8');

assert.ok(lobby.includes('append(ddRow,'), 'Deep Dive row uses append() so null is not stringified');
assert.ok(!lobby.includes('ddRow.append('), 'Deep Dive row must not use native Element.append with null');
assert.ok(menu.includes('settings-panel'), 'Settings panel uses settings-panel class for responsive width');
assert.ok(css.includes('.screen.transparent .panel.settings-panel'), 'CSS constrains settings panel on phones');
assert.ok(css.includes('calc(100vw - 24px)'), 'viewport-safe modal width');
assert.ok(dom.includes('modal-panel'), 'modal panels use modal-panel class');
assert.ok(/\.stash-body\.map-select-body\s*>\s*\.map-select\.stash-main/.test(css), 'portrait map-select main pane grid placement');
assert.ok(css.includes('.hideout-panel .list-item'), 'hideout upgrade list layout');

console.log('test-ui-audit-fixes: static ok');

const BASE = process.env.SCORMA_URL || 'http://127.0.0.1:4173/scorma-crawler/';
const PAGE_URL = `${BASE}${BASE.includes('?') ? '&' : '?'}debug=1`;

async function waitReachable(url, attempts = 24) {
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(1500) });
      if (res.ok) return true;
    } catch (_) { /* retry */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

if (!(await waitReachable(BASE))) {
  console.log('test-ui-audit-fixes: skip playwright (server not reachable)');
  process.exit(0);
}

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch (_) {
  console.log('test-ui-audit-fixes: skip playwright (not installed)');
  process.exit(0);
}

const SAVE = {
  version: 6,
  name: 'Crawler',
  nameSet: true,
  credits: 300,
  xp: 0,
  level: 1,
  stash: [],
  loadout: {
    weapon1: { uid: 'w1', id: 'gun_scrap_smg', qty: 1 },
    weapon2: null, weapon3: null,
    kit: { uid: 'k1', id: 'kit_basic', qty: 1 },
    shield: null,
    quick1: null, quick2: null, quick3: null, quick4: null, quick5: null, quick6: null, quick7: null,
    safe1: null, safe2: null,
    bag: [],
  },
  settings: { sound: false, shake: false },
  raidTiers: {},
  bestDeepDepth: {},
};

const OUT = resolveArtifactsDir();

async function openMapSelect(page) {
  await page.getByRole('button', { name: 'Start' }).click();
  await page.waitForSelector('.stash', { timeout: 15000 });
  const mapBtn = page.getByRole('button', { name: /Select Map/i });
  await mapBtn.first().click();
  await page.waitForSelector('h2:text-is("Select Map")', { timeout: 10000 });
}

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
await page.goto(PAGE_URL, { waitUntil: 'networkidle' });
await page.evaluate((save) => {
  localStorage.setItem('scorma.save.v1', JSON.stringify(save));
}, SAVE);
await page.reload({ waitUntil: 'networkidle' });

// Settings panel bounds @ 390px
await page.getByRole('button', { name: 'Settings' }).first().click();
await page.waitForSelector('.panel.settings-panel', { timeout: 8000 });
const settingsBounds = await page.evaluate(() => {
  const panel = document.querySelector('.panel.settings-panel');
  const r = panel.getBoundingClientRect();
  return { left: r.left, right: r.right, width: r.width, vw: window.innerWidth };
});
assert.ok(settingsBounds.left >= 4, `settings left=${settingsBounds.left}`);
assert.ok(settingsBounds.right <= settingsBounds.vw - 4, `settings right=${settingsBounds.right} vw=${settingsBounds.vw}`);
assert.ok(settingsBounds.width <= settingsBounds.vw - 16, `settings width=${settingsBounds.width}`);
await page.screenshot({ path: path.join(OUT, 'ui-audit-settings-390-after.png') });
await page.getByRole('button', { name: 'Cancel' }).click();
await page.waitForTimeout(300);

await openMapSelect(page);
const ddText = await page.evaluate(() => {
  const el = document.querySelector('.deep-dive-toggle');
  return el ? el.textContent : '';
});
assert.ok(!/\bnull\b/i.test(ddText || ''), `Deep Dive block must not render "null": ${JSON.stringify(ddText)}`);
await page.screenshot({ path: path.join(OUT, 'ui-audit-mapselect-390-after.png') });

// Bug #3: Training Ground card not obscured by mutator sidebar when main list is scrolled
const training = page.locator('.map-select-grid .biome', { hasText: 'Training Ground' }).first();
await training.scrollIntoViewIfNeeded();
await page.waitForTimeout(200);
const overlap = await training.evaluate((el) => {
  const desc = el.querySelector('.bd');
  if (!desc) return { ok: false, reason: 'no desc' };
  const r = desc.getBoundingClientRect();
  const x = r.left + r.width / 2;
  const y = r.top + r.height / 2;
  const top = document.elementFromPoint(x, y);
  if (!top) return { ok: false, reason: 'no hit' };
  if (top.closest('.mutator-chip') || top.closest('.stash-side')) {
    return { ok: false, reason: 'covered', tag: top.className };
  }
  if (!top.closest('.biome')) return { ok: false, reason: 'foreign', tag: top.className };
  return { ok: true };
});
assert.ok(overlap.ok, `Training Ground description obscured: ${JSON.stringify(overlap)}`);
await page.evaluate(() => {
  const main = document.querySelector('.map-select.stash-main');
  if (main) main.scrollTop = main.scrollHeight;
});
await page.waitForTimeout(200);
const overlapScrolled = await training.evaluate((el) => {
  const desc = el.querySelector('.bd');
  if (!desc) return { ok: false, reason: 'no desc' };
  const r = desc.getBoundingClientRect();
  if (r.bottom < 0 || r.top > window.innerHeight) return { ok: true, skipped: 'offscreen' };
  const x = r.left + r.width / 2;
  const y = r.top + r.height / 2;
  const top = document.elementFromPoint(x, y);
  if (!top) return { ok: false, reason: 'no hit' };
  if (top.closest('.mutator-chip')) return { ok: false, reason: 'mutator-over-desc', tag: top.className };
  if (top.closest('.stash-side') && !top.closest('.biome')) {
    return { ok: false, reason: 'side-over-desc', tag: top.className };
  }
  return { ok: true };
});
assert.ok(overlapScrolled.ok, `Training Ground after scroll: ${JSON.stringify(overlapScrolled)}`);
await page.screenshot({ path: path.join(OUT, 'ui-audit-mapselect-390-scrolled-after.png'), fullPage: true });

await browser.close();
console.log('test-ui-audit-fixes: playwright ok');