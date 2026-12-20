/**
 * Static guard: every throwable item resolves to a real flight texture key
 * that matches its inventory/loot icon and exists in ICONS (baked as a
 * standalone Phaser texture in bakeAllTextures — never fallback/missing).
 *
 * Run: node scripts/test-throwable-textures.mjs
 */
import './stub-location.mjs';
import assert from 'node:assert/strict';
import { ITEMS, throwableDefs, throwFlightTexture } from '../src/data/items.js';
import { ICONS } from '../src/gen/sprites.js';

const iconKeys = new Set(Object.keys(ICONS));
const throwables = throwableDefs();

assert.ok(throwables.length >= 5, `expected ≥5 throwables, got ${throwables.length}`);

const seenKinds = new Set();
const bad = [];

for (const d of throwables) {
  const kind = d.use?.throw;
  assert.ok(kind, `${d.id} missing use.throw`);
  assert.ok(d.icon, `${d.id} missing icon`);
  assert.ok(iconKeys.has(d.icon), `${d.id} icon "${d.icon}" missing from ICONS`);

  const flight = throwFlightTexture(kind);
  if (!flight) {
    bad.push(`${d.id} kind=${kind} → (null flight key)`);
    continue;
  }
  if (flight !== d.icon) {
    bad.push(`${d.id} kind=${kind} → flight "${flight}" !== icon "${d.icon}"`);
  }
  if (!iconKeys.has(flight)) {
    bad.push(`${d.id} kind=${kind} → flight "${flight}" not in ICONS`);
  }
  // Reject known-bad legacy fallbacks that were never baked as standalone textures.
  if (flight === 'c_smoke' && kind !== 'smoke') {
    bad.push(`${d.id} kind=${kind} incorrectly mapped to c_smoke fallback`);
  }
  seenKinds.add(kind);
}

// Every throw kind must be uniquely owned by one catalog item.
assert.equal(seenKinds.size, throwables.length, 'duplicate use.throw kinds across throwable items');

// Spot-check the catalog kinds the bug report names.
for (const kind of ['frag', 'stun', 'flare', 'smoke', 'incendiary']) {
  const key = throwFlightTexture(kind);
  assert.ok(key, `throwFlightTexture('${kind}') returned null`);
  assert.ok(iconKeys.has(key), `throwFlightTexture('${kind}') → "${key}" missing from ICONS`);
  assert.notEqual(key, '__MISSING');
  assert.notEqual(key, 'grenade'); // must use item icon art, not the tiny projectile placeholder
}

console.log(`throwables: ${throwables.length}`);
console.log(`kinds: ${[...seenKinds].sort().join(', ')}`);
for (const d of throwables) {
  console.log(`  ${d.id} throw=${d.use.throw} → ${throwFlightTexture(d.use.throw)}`);
}

if (bad.length) {
  console.error('\nThrowable texture failures:');
  for (const m of bad) console.error('  ', m);
  process.exit(1);
}

// Sanity: ITEMS still has the five known throwables.
for (const id of ['c_frag', 'c_flare', 'c_smoke', 'c_stun', 'c_incendiary']) {
  assert.ok(ITEMS[id]?.use?.throw, `${id} should be a throwable in ITEMS`);
}

console.log('test-throwable-textures: PASS');
