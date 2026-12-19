import './stub-location.mjs';
import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

const OUT = '/opt/cursor/artifacts';
fs.mkdirSync(OUT, { recursive: true });
const base = process.env.SCORMA_URL || 'http://127.0.0.1:5173/scorma-crawler/';

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));

await page.goto(base, { waitUntil: 'networkidle' });
await page.evaluate(() => {
  const stash = [];
  for (let i = 0; i < 40; i++) stash.push({ uid: `s${i}`, id: 'c_bandage', qty: 1 });
  localStorage.setItem('scorma.save.v1', JSON.stringify({
    version: 2,
    name: 'Anthony',
    credits: 2000,
    xp: 0,
    level: 1,
    attrPoints: 0,
    attrNodes: ['core'],
    stash,
    loadout: {
      weapon1: { uid: 'w1', id: 'gun_scrap_smg', qty: 1 },
      weapon2: null, weapon3: null,
      kit: { uid: 'k1', id: 'kit_basic', qty: 1 },
      shield: null,
      quick1: { uid: 'q1', id: 'c_bandage', qty: 2 },
      quick2: null, quick3: null, quick4: null, quick5: null, quick6: null, quick7: null,
      safe1: null, safe2: null,
      bag: [{ uid: 'a1', id: 'ammo_light', qty: 20 }],
    },
    freeKit: false,
    lore: [],
    stats: { raids: 0, extractions: 0, deaths: 0, kills: 0, bossKills: 0, creditsEarned: 0 },
    settings: { sound: true, shake: true },
  }));
});
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(300);
await page.getByRole('button', { name: 'Start' }).click();
await page.waitForTimeout(500);

const layout = await page.evaluate(() => {
  const loadout = document.querySelector('.loadout-pane');
  const stash = document.querySelector('.stash-pane');
  const side = document.querySelector('.stash-side');
  const body = document.querySelector('.stash-body.loadout-body');
  if (!loadout || !stash || !side || !body) {
    return { ok: false, reason: 'missing panes' };
  }
  const lr = loadout.getBoundingClientRect();
  const sr = stash.getBoundingClientRect();
  const dr = side.getBoundingClientRect();
  const br = body.getBoundingClientRect();
  const overlapX = Math.max(0, Math.min(lr.right, sr.right) - Math.max(lr.left, sr.left));
  const loadoutCs = getComputedStyle(loadout);
  const stashCs = getComputedStyle(stash);
  return {
    ok: true,
    viewport: { w: window.innerWidth, h: window.innerHeight },
    body: { w: br.width, h: br.height, top: br.top, bottom: br.bottom },
    loadout: { left: lr.left, right: lr.right, top: lr.top, bottom: lr.bottom, w: lr.width, h: lr.height, overflowY: loadoutCs.overflowY },
    stash: { left: sr.left, right: sr.right, top: sr.top, bottom: sr.bottom, w: sr.width, h: sr.height, overflowY: stashCs.overflowY },
    detail: { left: dr.left, right: dr.right, w: dr.width },
    sideBySide: lr.right <= sr.left + 1 && Math.abs(lr.top - sr.top) < 4,
    noOverlap: overlapX < 2,
    fullyInView: lr.bottom <= window.innerHeight + 1 && sr.bottom <= window.innerHeight + 1
      && lr.top >= 0 && sr.top >= 0
      && lr.left >= 0 && sr.right <= window.innerWidth + 1,
    hasLoadoutH2: !!loadout.querySelector('h2'),
    hasStashH2: /Stash/i.test(stash.querySelector('h2')?.textContent || ''),
    stashScrollable: stash.scrollHeight > stash.clientHeight,
  };
});
console.log('layout', layout);
await page.screenshot({ path: path.join(OUT, 'stash_loadout_side_by_side.png') });

if (!layout.ok) throw new Error(layout.reason);
if (!layout.sideBySide) throw new Error('loadout and stash are not side by side');
if (!layout.noOverlap) throw new Error('loadout and stash overlap');
if (!layout.fullyInView) throw new Error('panes not fully visible at 1280x800');
if (layout.loadout.overflowY !== 'auto' || layout.stash.overflowY !== 'auto') {
  throw new Error('expected independent overflow:auto on both panes');
}
if (!layout.hasStashH2) throw new Error('stash pane missing heading');

// Drag from stash into loadout bag via Playwright native DnD
const stashSlot = page.locator('.stash-pane .slot:not(.empty)').first();
const bagSlot = page.locator('.loadout-pane .grid .slot').first();
await stashSlot.dragTo(bagSlot);
await page.waitForTimeout(200);
const dnd = await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem('scorma.save.v1') || '{}');
  const bagHas = (raw.loadout?.bag || []).some((i) => i && i.id === 'c_bandage');
  const stashBandages = (raw.stash || []).filter((i) => i.id === 'c_bandage').length;
  const stillSide = !!document.querySelector('.stash-body.loadout-body .loadout-pane')
    && !!document.querySelector('.stash-body.loadout-body .stash-pane');
  return { bagHas, stashBandages, stillSide };
});
console.log('dnd', dnd);
if (!dnd.stillSide) throw new Error('layout broke after drop');
if (!dnd.bagHas && dnd.stashBandages >= 40) throw new Error('drag-drop stash→bag did not move item');
await page.screenshot({ path: path.join(OUT, 'stash_loadout_after_dnd.png') });

if (errors.length) {
  console.error(errors.slice(0, 5));
  throw new Error('page errors');
}
console.log('smoke-stash-side-layout ok');
await browser.close();
