/**
 * Regression for multiplayer "Back to party" black screen.
 * Root cause: StashScreen constructor called setLevel → roster → render() before mount set this.root.
 *
 * Static checks always run. Optional Playwright multiplayer check runs when SCORMA_URL
 * (or local Vite) is reachable and Playwright Chromium is installed.
 */
import './stub-location.mjs';
import assert from 'assert';
import fs from 'fs';
import { readStashSource } from './stash-src.mjs';

const stashSrc = readStashSource();
const appSrc = fs.readFileSync('src/app.js', 'utf8');

// Constructor must not bind net / setLevel (those emit roster → render).
const ctorBlock = stashSrc.slice(stashSrc.indexOf('constructor(tab)'), stashSrc.indexOf('makeInventory()'));
assert.ok(!ctorBlock.includes('bindNet'), 'constructor must not bindNet');
assert.ok(!ctorBlock.includes('setLevel'), 'constructor must not setLevel');

// mount() must bind after root is assigned.
assert.ok(/mount\(\)\s*\{[\s\S]*this\.root\s*=\s*root[\s\S]*bindNet\(liveNet\)/.test(stashSrc), 'mount binds net after root');
assert.ok(/render\(\)\s*\{[\s\S]*if\s*\(\s*!this\.root\s*\)\s*return/.test(stashSrc), 'render guards missing root');

assert.ok(/returnToParty\([\s\S]*detachStash\(\)/.test(appSrc), 'returnToParty detaches stash');
assert.ok(/startRaid\([\s\S]*detachStash\(\)/.test(appSrc), 'startRaid detaches stash');
assert.ok(/export function showStash[\s\S]*detachStash\(\)/.test(stashSrc), 'showStash detaches prior screen');

console.log('test-mp-return-lobby: static ok');

const base = process.env.SCORMA_URL || 'http://127.0.0.1:5173/scorma-crawler/';
let reachable = false;
try {
  const res = await fetch(base, { signal: AbortSignal.timeout(1500) });
  reachable = res.ok;
} catch (_) {
  reachable = false;
}
if (!reachable) {
  console.log('test-mp-return-lobby: skip playwright (dev server not reachable)');
  process.exit(0);
}

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch (_) {
  console.log('test-mp-return-lobby: skip playwright (not installed)');
  process.exit(0);
}

const SAVE = {
  version: 2,
  name: 'Host',
  credits: 5000,
  xp: 50,
  level: 4,
  attrPoints: 0,
  attrNodes: ['core'],
  stash: [],
  loadout: {
    weapon1: { uid: 'w1', id: 'gun_scrap_smg', qty: 1 },
    weapon2: null, weapon3: null,
    kit: { uid: 'k1', id: 'kit_basic', qty: 1 },
    shield: null,
    quick1: null, quick2: null, quick3: null, quick4: null, quick5: null, quick6: null, quick7: null,
    safe1: null, safe2: null,
    bag: [{ uid: 'a1', id: 'ammo_light', qty: 40 }],
  },
  freeKit: false,
  lore: [],
  stats: { raids: 0, extractions: 0, deaths: 0, kills: 0, bossKills: 0, creditsEarned: 0 },
  settings: { sound: false, shake: false },
};

async function boot(browser, name) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e?.stack || e)));
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.evaluate((save) => {
    localStorage.setItem('scorma.save.v1', JSON.stringify({ ...save, name }));
  }, SAVE);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: 'Start' }).click();
  await page.waitForSelector('.stash', { timeout: 15000 });
  return { ctx, page, errors };
}

const browser = await chromium.launch({ headless: true });
const host = await boot(browser, 'Host');
const guest = await boot(browser, 'Guest');

await host.page.getByRole('button', { name: 'Host Room' }).click();
await host.page.waitForSelector('.party-code-val', { timeout: 45000 });
const code = (await host.page.locator('.party-code-val').innerText()).trim();

await guest.page.getByRole('button', { name: 'Join Room' }).click();
await guest.page.locator('input.field').fill(code);
await guest.page.getByRole('button', { name: 'Join', exact: true }).click();
await guest.page.waitForSelector('.party-code-val', { timeout: 45000 });
await host.page.waitForTimeout(600);

async function backToParty(page) {
  // Match endRaidToParty: close UI, show result while PeerJS room stays live, then Back to party.
  await page.evaluate(async () => {
    const urls = performance.getEntriesByType('resource').map((r) => r.name);
    const resultUrl = urls.find((u) => u.includes('/src/ui/result.js'));
    const domUrl = urls.find((u) => u.includes('/src/ui/dom.js'));
    const { closeAllUi } = await import(domUrl);
    const { showResult } = await import(resultUrl);
    closeAllUi();
    showResult({
      outcome: 'extracted',
      biome: { name: 'Collapsing Mines', id: 'mines' },
      kills: 0, credits: 10, xp: 5, levelsGained: 0,
      keptItems: [], lostItems: [], time: 12,
      extractType: 'debug', cause: null, loreFound: 0, multiplayer: true,
    });
  });
  await page.waitForTimeout(200);
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find((x) => /Back to party/i.test(x.textContent || ''));
    if (!b) throw new Error('Back to party missing');
    b.click();
  });
  await page.waitForTimeout(600);
  return page.evaluate(() => ({
    hasStash: !!document.querySelector('.stash'),
    hasReady: [...document.querySelectorAll('button')].some((b) => /Ready Up/i.test(b.textContent || '')),
    room: document.querySelector('.party-code-val')?.textContent?.trim() || '',
  }));
}

const hostAfter = await backToParty(host.page);
const guestAfter = await backToParty(guest.page);

assert.ok(hostAfter.hasStash, 'host lobby stash visible after Back to party');
assert.ok(hostAfter.hasReady, 'host Ready Up visible');
assert.ok(hostAfter.room, 'host still in room');
assert.ok(guestAfter.hasStash, 'guest lobby stash visible after Back to party');
assert.ok(guestAfter.hasReady, 'guest Ready Up visible');
assert.ok(!host.errors.some((e) => /firstChild/i.test(e)), 'host no clear(undefined) crash: ' + host.errors.join('\n'));
assert.ok(!guest.errors.some((e) => /firstChild/i.test(e)), 'guest no clear(undefined) crash: ' + guest.errors.join('\n'));

// Second return (start another "raid summary" cycle) still works.
const hostAgain = await backToParty(host.page);
assert.ok(hostAgain.hasStash && hostAgain.hasReady, 'host can return to lobby again');

await browser.close();
console.log('test-mp-return-lobby: ok');
