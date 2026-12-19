/**
 * Reproduce multiplayer "Back to party" black screen with two Playwright contexts.
 */
import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

const OUT = '/opt/cursor/artifacts/mp-return-lobby';
fs.mkdirSync(OUT, { recursive: true });
const base = process.env.SCORMA_URL || 'http://127.0.0.1:5173/scorma-crawler/?debug=1';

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

async function bootPage(browser, name) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e?.stack || e)));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console: ${msg.text()}`);
  });
  // Expose hooks before modules load so we can drive app/net without dynamic import.
  await page.addInitScript(() => {
    window.__scormaHooks = true;
  });
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.evaluate((save) => {
    localStorage.setItem('scorma.save.v1', JSON.stringify({ ...save, name }));
  }, SAVE);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(600);
  // Patch main exports onto window if debug hook missing
  await page.evaluate(() => {
    if (!window.__scorma) {
      // Fallback: stash a pointer when Start is clicked via DOM only.
      window.__scorma = window.__scorma || null;
    }
  });
  await page.getByRole('button', { name: 'Start' }).click();
  await page.waitForSelector('.stash', { timeout: 15000 });
  return { ctx, page, errors, name };
}

async function uiSnapshot(page) {
  return page.evaluate(() => {
    const ui = document.getElementById('ui');
    const stash = document.querySelector('.stash');
    const result = document.querySelector('.result');
    const buttons = [...document.querySelectorAll('button')].map((b) => (b.textContent || '').replace(/\s+/g, ' ').trim()).filter(Boolean);
    return {
      uiChildCount: ui?.children?.length ?? 0,
      uiText: (ui?.innerText || '').slice(0, 500),
      hasStash: !!stash,
      hasResult: !!result,
      buttons: buttons.slice(0, 40),
    };
  });
}

function clickBtn(page, re) {
  return page.evaluate((pattern) => {
    const rx = new RegExp(pattern, 'i');
    const b = [...document.querySelectorAll('button')].find((x) => rx.test(x.textContent || ''));
    if (!b) return { ok: false, buttons: [...document.querySelectorAll('button')].map((x) => x.textContent.trim()).slice(0, 40) };
    b.click();
    return { ok: true, label: b.textContent.trim() };
  }, re);
}

const browser = await chromium.launch({ headless: true });
const host = await bootPage(browser, 'Host');
const guest = await bootPage(browser, 'Guest');

console.log('--- host room ---');
await clickBtn(host.page, '^Host Room$');
await host.page.waitForSelector('.party-code-val', { timeout: 45000 });
const code = (await host.page.locator('.party-code-val').innerText()).trim();
console.log('code', code);

console.log('--- guest join ---');
await clickBtn(guest.page, '^Join Room$');
await guest.page.locator('input.field').fill(code);
await clickBtn(guest.page, '^Join$');
await guest.page.waitForSelector('.party-code-val', { timeout: 45000 });
await host.page.waitForTimeout(1000);

await host.page.screenshot({ path: path.join(OUT, '01-host-lobby.png') });
await guest.page.screenshot({ path: path.join(OUT, '01-guest-lobby.png') });

// Direct repro of the return path without needing a full raid:
// simulate end-of-raid result UI while net stays connected, then click Back to party.
// This matches production: endRaidToParty → showResult → returnToParty → showStash(while connected).
console.log('--- simulate MP result → Back to party (host) ---');
const hostSim = await host.page.evaluate(async () => {
  const errors = [];
  const origOnError = window.onerror;
  window.onerror = (msg, src, line, col, err) => {
    errors.push(String(err?.stack || msg));
    return false;
  };
  try {
    // Import via same-origin module graph already loaded — use performance.getEntries / vite
    // Instead: drive through DOM by synthesizing the result screen the same way app does.
    // Grab live modules from Vite's import map by re-importing absolute URLs that Vite served.
    const scripts = [...document.querySelectorAll('script[type=module]')];
    // Use the app flow: close stash visually then show result, keeping PeerJS room.
    // We reach into the page by dispatching through buttons after injecting result via eval of bundled code.
    // Practical approach: call the same functions by locating them on the existing stash closure via a custom event.
    const ui = document.getElementById('ui');
    // Clear current UI and build a fake result panel with Back to party that calls the real path.
    // Real path is app.returnToParty — expose by clicking a button we create that imports.
    const modUrls = performance.getEntriesByType('resource')
      .map((r) => r.name)
      .filter((u) => /\/src\/(app|ui\/result|net\/net)\.js/.test(u));
    const appUrl = modUrls.find((u) => u.includes('/src/app.js'));
    const resultUrl = modUrls.find((u) => u.includes('/src/ui/result.js'));
    const netUrl = modUrls.find((u) => u.includes('/src/net/net.js'));
    if (!appUrl || !resultUrl || !netUrl) {
      return { ok: false, reason: 'module urls missing', modUrls, scripts: scripts.map((s) => s.src) };
    }
    const [{ app }, { showResult }, netMod] = await Promise.all([
      import(appUrl),
      import(resultUrl),
      import(netUrl),
    ]);
    const liveNet = netMod.net;
    if (!liveNet?.connected) return { ok: false, reason: 'net not connected' };
    // Mimic finishRaid → endRaidToParty
    showResult({
      outcome: 'extracted',
      biome: { name: 'Collapsing Mines', id: 'mines' },
      kills: 0,
      credits: 10,
      xp: 5,
      levelsGained: 0,
      keptItems: [],
      lostItems: [],
      time: 12,
      extractType: 'debug',
      cause: null,
      loreFound: 0,
      multiplayer: true,
    });
    return { ok: true, connected: liveNet.connected, hasReturn: !!app.returnToParty, errors };
  } catch (e) {
    return { ok: false, reason: String(e?.stack || e), errors };
  } finally {
    window.onerror = origOnError;
  }
});
console.log('hostSim', hostSim);
await host.page.waitForTimeout(500);
console.log('host result UI', await uiSnapshot(host.page));
await host.page.screenshot({ path: path.join(OUT, '03-host-result.png') });

const hostClick = await clickBtn(host.page, 'Back to party');
console.log('hostClick', hostClick);
await host.page.waitForTimeout(800);
const hostAfter = await uiSnapshot(host.page);
console.log('host after return', hostAfter);
console.log('host errors', host.errors);
await host.page.screenshot({ path: path.join(OUT, '04-host-after-return.png') });

console.log('--- simulate MP result → Back to party (guest) ---');
const guestSim = await guest.page.evaluate(async () => {
  try {
    const modUrls = performance.getEntriesByType('resource')
      .map((r) => r.name)
      .filter((u) => /\/src\/(app|ui\/result|net\/net)\.js/.test(u));
    const appUrl = modUrls.find((u) => u.includes('/src/app.js'));
    const resultUrl = modUrls.find((u) => u.includes('/src/ui/result.js'));
    const netUrl = modUrls.find((u) => u.includes('/src/net/net.js'));
    const [{ showResult }, netMod] = await Promise.all([
      import(resultUrl),
      import(netUrl),
    ]);
    void appUrl;
    if (!netMod.net?.connected) return { ok: false, reason: 'net not connected' };
    showResult({
      outcome: 'died',
      biome: { name: 'Collapsing Mines', id: 'mines' },
      kills: 0,
      credits: 0,
      xp: 2,
      levelsGained: 0,
      keptItems: [],
      lostItems: [],
      time: 12,
      extractType: null,
      cause: 'debug',
      loreFound: 0,
      multiplayer: true,
    });
    return { ok: true, connected: true };
  } catch (e) {
    return { ok: false, reason: String(e?.stack || e) };
  }
});
console.log('guestSim', guestSim);
await guest.page.waitForTimeout(500);
await guest.page.screenshot({ path: path.join(OUT, '03-guest-result.png') });
const guestClick = await clickBtn(guest.page, 'Back to party');
console.log('guestClick', guestClick);
await guest.page.waitForTimeout(800);
const guestAfter = await uiSnapshot(guest.page);
console.log('guest after return', guestAfter);
console.log('guest errors', guest.errors);
await guest.page.screenshot({ path: path.join(OUT, '04-guest-after-return.png') });

const hostBroken = hostClick.ok && !hostAfter.hasStash;
const guestBroken = guestClick.ok && !guestAfter.hasStash;
const errHit = [...host.errors, ...guest.errors].some((e) => /firstChild|Cannot read properties of undefined/i.test(e));

console.log(JSON.stringify({
  hostBroken,
  guestBroken,
  errHit,
  hostHasStash: hostAfter.hasStash,
  guestHasStash: guestAfter.hasStash,
  hostErrors: host.errors,
  guestErrors: guest.errors,
}, null, 2));

await browser.close();
process.exit(hostBroken || guestBroken || errHit ? 1 : 0);
