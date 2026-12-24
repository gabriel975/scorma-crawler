/**
 * Regression: lobby map selection must survive raid → lobby remounts.
 * Selecting Ancient Tombs, entering a raid, and returning must keep tombs selected
 * (not reset to Collapsing Mines).
 *
 * Static + unit checks always run. Optional Playwright runs when SCORMA_URL
 * (or local Vite) is reachable and Playwright Chromium is installed.
 */
import './stub-location.mjs';
import assert from 'assert';
import fs from 'fs';
import { readStashSource } from './stash-src.mjs';

// Node unit path: save.js touches localStorage on import.
if (typeof globalThis.localStorage === 'undefined') {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
    removeItem: (k) => { store.delete(k); },
    clear: () => store.clear(),
  };
}

const { resolveDeployMapId } = await import('../src/data/biomes.js');
const { migrateSave, SAVE_VERSION } = await import('../src/systems/save.js');

const stashSrc = readStashSource();
const saveSrc = fs.readFileSync('src/systems/save.js', 'utf8');
const biomesSrc = fs.readFileSync('src/data/biomes.js', 'utf8');
const lobbySrc = fs.readFileSync('src/ui/lobby.js', 'utf8');

assert.ok(biomesSrc.includes('export function resolveDeployMapId'), 'resolveDeployMapId exported');
assert.ok(saveSrc.includes("selectedMap: 'mines'"), 'save defaults include selectedMap');
assert.ok(stashSrc.includes('resolveDeployMapId(this.d.selectedMap)'), 'stash restores selectedMap');
assert.ok(stashSrc.includes('setBiome('), 'stash setBiome helper');
assert.ok(!/constructor\(tab\)[\s\S]*?this\.biome = 'mines'/.test(stashSrc), 'constructor must not hardcode mines');
assert.ok(lobbySrc.includes('resolveDeployMapId(save.data.selectedMap)'), 'legacy lobby restores selectedMap');

assert.strictEqual(resolveDeployMapId('tombs'), 'tombs');
assert.strictEqual(resolveDeployMapId('roots'), 'roots');
assert.strictEqual(resolveDeployMapId('training'), 'training');
assert.strictEqual(resolveDeployMapId('mines'), 'mines');
assert.strictEqual(resolveDeployMapId(null), 'mines');
assert.strictEqual(resolveDeployMapId(''), 'mines');
assert.strictEqual(resolveDeployMapId('nope'), 'mines');
assert.strictEqual(resolveDeployMapId('tombs', { unlockedIds: new Set(['mines']) }), 'mines');
assert.strictEqual(resolveDeployMapId('tombs', { unlockedIds: new Set(['tombs']) }), 'tombs');

{
  const migrated = migrateSave({
    version: 2,
    name: 'MapPersist',
    credits: 100,
    xp: 0,
    level: 1,
    attrPoints: 0,
    attrNodes: ['core'],
    stash: [],
    loadout: {},
    selectedMap: 'tombs',
    lore: [],
    stats: {},
    settings: {},
  });
  assert.strictEqual(migrated.selectedMap, 'tombs');
  assert.strictEqual(migrated.version, SAVE_VERSION);
}

{
  const migrated = migrateSave({
    version: 2,
    name: 'BadMap',
    credits: 100,
    xp: 0,
    level: 1,
    attrPoints: 0,
    attrNodes: ['core'],
    stash: [],
    loadout: {},
    selectedMap: 'not-a-map',
    lore: [],
    stats: {},
    settings: {},
  });
  assert.strictEqual(migrated.selectedMap, 'mines');
}

{
  const migrated = migrateSave({
    version: 2,
    name: 'NoMap',
    credits: 100,
    xp: 0,
    level: 1,
    attrPoints: 0,
    attrNodes: ['core'],
    stash: [],
    loadout: {},
    lore: [],
    stats: {},
    settings: {},
  });
  assert.strictEqual(migrated.selectedMap, 'mines');
}

console.log('test-lobby-map-persist: static/unit ok');

const base = process.env.SCORMA_URL || 'http://127.0.0.1:5173/scorma-crawler/';
let reachable = false;
try {
  const res = await fetch(base, { signal: AbortSignal.timeout(1500) });
  reachable = res.ok;
} catch (_) {
  reachable = false;
}
if (!reachable) {
  console.log('test-lobby-map-persist: skip playwright (dev server not reachable)');
  process.exit(0);
}

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch (_) {
  console.log('test-lobby-map-persist: skip playwright (not installed)');
  process.exit(0);
}

const SAVE = {
  version: 3,
  name: 'MapPersist',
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
  selectedMap: 'mines',
};

const browser = await chromium.launch({ headless: true });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await ctx.newPage();
const pageErrors = [];
const consoleErrors = [];
page.on('pageerror', (e) => pageErrors.push(String(e?.stack || e)));
page.on('console', (msg) => {
  if (msg.type() === 'error') consoleErrors.push(msg.text());
});

await page.goto(base, { waitUntil: 'networkidle' });
await page.evaluate((save) => {
  localStorage.setItem('scorma.save.v1', JSON.stringify(save));
}, SAVE);
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(400);
await page.getByRole('button', { name: 'Start' }).click();
await page.waitForSelector('.stash', { timeout: 15000 });

async function clickBtn(re, label) {
  const buttons = page.locator('button');
  const n = await buttons.count();
  for (let i = 0; i < n; i++) {
    const b = buttons.nth(i);
    if (!(await b.isVisible().catch(() => false))) continue;
    const text = ((await b.innerText().catch(() => '')) || '').replace(/\s+/g, ' ').trim();
    if (re.test(text)) {
      await b.click();
      await page.waitForTimeout(400);
      return text;
    }
  }
  throw new Error(`Missing button: ${label}`);
}

await clickBtn(/Select Map/i, 'Select Map');
await page.locator('.biome', { hasText: 'Ancient Tombs' }).click();
await page.waitForTimeout(400);

// Map select stays open so difficulty/modifiers can be set; Done returns to lobby.
const savedAfterSelect = await page.evaluate(() => {
  try { return JSON.parse(localStorage.getItem('scorma.save.v1') || '{}').selectedMap; }
  catch { return null; }
});
assert.strictEqual(savedAfterSelect, 'tombs', 'selectedMap persisted on select');

await clickBtn(/^Done$/i, 'map Done');
await page.waitForTimeout(300);

const mapBtnAfterSelect = await page.evaluate(() => {
  const b = [...document.querySelectorAll('button')].find((x) => /Select Map/i.test(x.textContent || ''));
  return (b?.textContent || '').replace(/\s+/g, ' ').trim();
});
assert.ok(/Ancient Tombs/i.test(mapBtnAfterSelect), `map button after select: ${mapBtnAfterSelect}`);

await clickBtn(/^Ready Up$/i, 'Ready Up');
// Pre-raid: Free Kit is auto-selected; Ready Up launches the raid.
const confirm = page.getByRole('button', { name: /Take it|Take Free Loadout|Deploy anyway/i });
if (await confirm.count()) {
  await confirm.first().click();
  await page.waitForTimeout(500);
}
await clickBtn(/^Ready Up$/i, 'Ready deploy');

let enteredRaid = false;
for (let i = 0; i < 40; i++) {
  await page.waitForTimeout(400);
  const info = await page.evaluate(() => {
    const canvases = [...document.querySelectorAll('canvas')];
    const big = canvases.some((c) => (c.offsetWidth || 0) >= 640);
    const body = document.body?.innerText || '';
    return { big, lobby: /Select Map|Ready Up/i.test(body) };
  });
  if (info.big && !info.lobby) {
    enteredRaid = true;
    break;
  }
}
assert.ok(enteredRaid, 'entered raid after selecting Ancient Tombs');

// Simulate post-raid summary → Back to lobby (same remount path as extract/death).
await page.evaluate(async () => {
  const urls = performance.getEntriesByType('resource').map((r) => r.name);
  const resultUrl = urls.find((u) => u.includes('/src/ui/result.js'));
  const domUrl = urls.find((u) => u.includes('/src/ui/dom.js'));
  const { closeAllUi } = await import(domUrl);
  const { showResult } = await import(resultUrl);
  closeAllUi();
  showResult({
    outcome: 'extracted',
    biome: { name: 'Ancient Tombs', id: 'tombs' },
    kills: 0, credits: 10, xp: 5, levelsGained: 0,
    keptItems: [], lostItems: [], time: 12,
    extractType: 'debug', cause: null, loreFound: 0, multiplayer: false,
  });
});
await page.waitForTimeout(300);
await clickBtn(/Back to lobby/i, 'Back to lobby');
await page.waitForSelector('.stash', { timeout: 15000 });
await page.waitForTimeout(400);

const mapBtnAfterReturn = await page.evaluate(() => {
  const b = [...document.querySelectorAll('button')].find((x) => /Select Map/i.test(x.textContent || ''));
  return (b?.textContent || '').replace(/\s+/g, ' ').trim();
});
assert.ok(/Ancient Tombs/i.test(mapBtnAfterReturn), `map after return to lobby: ${mapBtnAfterReturn}`);

const savedAfterReturn = await page.evaluate(() => {
  try { return JSON.parse(localStorage.getItem('scorma.save.v1') || '{}').selectedMap; }
  catch { return null; }
});
assert.strictEqual(savedAfterReturn, 'tombs', 'selectedMap still tombs after return');

const activeCard = await page.evaluate(() => {
  const btn = [...document.querySelectorAll('button')].find((x) => /Select Map/i.test(x.textContent || ''));
  btn?.click();
  return null;
});
await page.waitForTimeout(300);
const tombsActive = await page.evaluate(() => {
  const card = [...document.querySelectorAll('.biome')].find((el) => /Ancient Tombs/i.test(el.textContent || ''));
  return card ? card.classList.contains('active') : false;
});
assert.ok(tombsActive, 'Ancient Tombs card active in map select');
void activeCard;

assert.strictEqual(pageErrors.length, 0, 'page errors: ' + pageErrors.join('\n'));
assert.strictEqual(consoleErrors.length, 0, 'console errors: ' + consoleErrors.join('\n'));

await browser.close();
console.log('test-lobby-map-persist: playwright ok');
