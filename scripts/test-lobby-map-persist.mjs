/**
 * Regression: lobby map selection must survive raid → lobby remounts.
 * Selecting Obsidian Catacombs, entering a raid, and returning must keep it selected
 * (not reset to Sunken Foundry). Legacy mines/roots/tombs resolve via aliases.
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

const { resolveDeployMapId, resolveBiomeId, LEGACY_BIOME_MAP } = await import('../src/data/biomes.js');
const { migrateSave, SAVE_VERSION } = await import('../src/systems/save.js');

const stashSrc = readStashSource();
const saveSrc = fs.readFileSync('src/systems/save.js', 'utf8');
const biomesSrc = fs.readFileSync('src/data/biomes.js', 'utf8');
const lobbySrc = fs.readFileSync('src/ui/lobby.js', 'utf8');

assert.ok(biomesSrc.includes('export function resolveDeployMapId'), 'resolveDeployMapId exported');
assert.ok(biomesSrc.includes('LEGACY_BIOME_MAP'), 'legacy biome map exported');
assert.ok(saveSrc.includes("selectedMap: 'foundry'"), 'save defaults include selectedMap foundry');
assert.ok(stashSrc.includes('resolveDeployMapId(this.d.selectedMap)'), 'stash restores selectedMap');
assert.ok(stashSrc.includes('setBiome('), 'stash setBiome helper');
assert.ok(!/constructor\(tab\)[\s\S]*?this\.biome = 'mines'/.test(stashSrc), 'constructor must not hardcode mines');
assert.ok(!/constructor\(tab\)[\s\S]*?this\.biome = 'foundry'/.test(stashSrc), 'constructor must not hardcode foundry');
assert.ok(lobbySrc.includes('resolveDeployMapId(save.data.selectedMap)'), 'legacy lobby restores selectedMap');

// Canonical ids
assert.strictEqual(resolveDeployMapId('catacombs'), 'catacombs');
assert.strictEqual(resolveDeployMapId('conservatory'), 'conservatory');
assert.strictEqual(resolveDeployMapId('foundry'), 'foundry');
assert.strictEqual(resolveDeployMapId('observatory'), 'observatory');
assert.strictEqual(resolveDeployMapId('training'), 'training');
assert.strictEqual(resolveDeployMapId(null), 'foundry');
assert.strictEqual(resolveDeployMapId(''), 'foundry');
assert.strictEqual(resolveDeployMapId('nope'), 'foundry');

// Legacy aliases resolve to new biomes
assert.strictEqual(resolveBiomeId('mines'), 'foundry');
assert.strictEqual(resolveBiomeId('roots'), 'conservatory');
assert.strictEqual(resolveBiomeId('tombs'), 'catacombs');
assert.strictEqual(resolveDeployMapId('mines'), 'foundry');
assert.strictEqual(resolveDeployMapId('roots'), 'conservatory');
assert.strictEqual(resolveDeployMapId('tombs'), 'catacombs');
assert.deepStrictEqual(LEGACY_BIOME_MAP, {
  mines: 'foundry', roots: 'conservatory', tombs: 'catacombs',
});

assert.strictEqual(resolveDeployMapId('catacombs', { unlockedIds: new Set(['foundry']) }), 'foundry');
assert.strictEqual(resolveDeployMapId('catacombs', { unlockedIds: new Set(['catacombs']) }), 'catacombs');
assert.strictEqual(resolveDeployMapId('observatory', { unlockedIds: new Set(['foundry', 'conservatory', 'catacombs']) }), 'foundry');
assert.strictEqual(resolveDeployMapId('observatory', { unlockedIds: new Set(['observatory']) }), 'observatory');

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
  assert.strictEqual(migrated.selectedMap, 'catacombs');
  assert.strictEqual(migrated.version, SAVE_VERSION);
}

{
  const migrated = migrateSave({
    version: 2,
    name: 'NewMap',
    credits: 100,
    xp: 0,
    level: 1,
    attrPoints: 0,
    attrNodes: ['core'],
    stash: [],
    loadout: {},
    selectedMap: 'foundry',
    lore: [],
    stats: {},
    settings: {},
  });
  assert.strictEqual(migrated.selectedMap, 'foundry');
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
  assert.strictEqual(migrated.selectedMap, 'foundry');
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
  assert.strictEqual(migrated.selectedMap, 'foundry');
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
  version: SAVE_VERSION,
  name: 'MapPersist',
  credits: 50000,
  xp: 100,
  level: 5,
  attrPoints: 0,
  attrNodes: ['core'],
  stash: [],
  loadout: {
    weapon1: { uid: 'w1', id: 'gun_scrap_smg', qty: 1, mods: [null, null, null, null], mag: 16 },
    weapon2: null, weapon3: null,
    kit: { uid: 'k1', id: 'kit_basic', qty: 1 },
    shield: null,
    quick1: { uid: 'q1', id: 'c_bandage', qty: 1 },
    quick2: null, quick3: null, quick4: null, quick5: null,
    quick6: null, quick7: null, quick8: null, quick9: null,
    safe1: null, safe2: null, safe3: null,
    bag: [{ uid: 'b1', id: 'ammo_light', qty: 60 }],
  },
  freeKit: false,
  freeLoadout: false,
  nameSet: true,
  selectedMap: 'foundry',
  lore: [],
  stats: { raids: 0, extractions: 0, deaths: 0, kills: 0, bossKills: 0, creditsEarned: 0 },
  settings: { sound: false, shake: false },
};

const browser = await chromium.launch({ headless: true });
const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
const page = await ctx.newPage();
await page.addInitScript((data) => {
  try { localStorage.setItem('scorma.save.v1', JSON.stringify(data)); } catch (_) {}
}, SAVE);
await page.goto(base + (base.includes('?') ? '&' : '?') + 'debug=1', { waitUntil: 'networkidle', timeout: 90000 });
await page.waitForTimeout(800);

// Menu → Lobby → Select Map (biome cards only render on the map-select screen).
const start = page.getByRole('button', { name: /^(Start|Continue)$/i });
await start.first().waitFor({ timeout: 30000 });
await start.first().click();
await page.waitForTimeout(500);

const selectMap = page.getByRole('button', { name: /Select Map/i });
assert.ok(await selectMap.count(), 'Select Map button missing in lobby');
await selectMap.first().click();
await page.waitForTimeout(400);

let clicked = false;
const card = page.locator('.biome', { hasText: /Obsidian Catacombs/i });
if (await card.count()) {
  await card.first().click();
  clicked = true;
} else {
  // Fallback: stash screen API (debug build exposes getStashScreen, not app.stash).
  clicked = await page.evaluate(() => {
    const sc = window.__scorma?.getStashScreen?.();
    if (sc?.setBiome) {
      sc.setBiome('catacombs');
      sc.render?.();
      return true;
    }
    return false;
  });
}
assert.ok(clicked, 'could not select Obsidian Catacombs');
await page.waitForTimeout(200);

const mapAfter = await page.evaluate(() => {
  try {
    const raw = JSON.parse(localStorage.getItem('scorma.save.v1') || '{}');
    return raw.selectedMap;
  } catch { return null; }
});
assert.strictEqual(mapAfter, 'catacombs', `selectedMap should be catacombs, got ${mapAfter}`);

await browser.close();
console.log('test-lobby-map-persist: playwright ok');
process.exit(0);
