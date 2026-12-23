/**
 * Static guard: every ITEMS entry must resolve to real icon + held sprite art.
 * Fails if any icon key is missing from ICONS, or any gun/magic/melee held key
 * is missing from HELD (the bake path that prevents Phaser __MISSING).
 *
 * Run: node scripts/test-item-textures.mjs
 */
import './stub-location.mjs';
import assert from 'node:assert/strict';
import { ITEMS } from '../src/data/items.js';
import '../src/data/recipes.js'; // registers Blueprint items before icon audit
import { HELD, ICONS } from '../src/gen/sprites.js';
import { heldTextureFor } from '../src/entities/Avatar.js';

const heldKeys = new Set(Object.keys(HELD).map((k) => `held_${k}`));
const iconKeys = new Set(Object.keys(ICONS));

const missingHeld = [];
const missingIcons = [];
const heldByItem = [];

for (const [id, d] of Object.entries(ITEMS)) {
  assert.ok(d.icon, `${id} has no icon field`);
  if (!iconKeys.has(d.icon)) missingIcons.push(`${id} -> ${d.icon}`);

  const held = heldTextureFor({ id }, ITEMS);
  if (held) {
    heldByItem.push({ id, held, type: d.type });
    // Consumables/tools/throwables reuse baked ICONS as the in-hand sprite (`icon_*`).
    // Guns/magic/melee use dedicated HELD sprites (`held_*`).
    if (held.startsWith('icon_')) {
      const iconId = held.slice('icon_'.length);
      if (!iconKeys.has(iconId)) missingIcons.push(`${id} held -> ${held}`);
    } else if (!heldKeys.has(held)) {
      missingHeld.push(`${id} -> ${held}`);
    }
  } else if (d.type === 'gun' || d.type === 'magic' || d.type === 'melee') {
    missingHeld.push(`${id} -> (heldTextureFor returned null)`);
  }
}

console.log(`ITEMS: ${Object.keys(ITEMS).length}`);
console.log(`ICONS: ${iconKeys.size}`);
console.log(`HELD:  ${heldKeys.size}`);
console.log(`held-bearing items: ${heldByItem.length}`);

if (missingIcons.length || missingHeld.length) {
  if (missingIcons.length) {
    console.error('\nMissing ICONS:');
    for (const m of missingIcons) console.error('  ', m);
  }
  if (missingHeld.length) {
    console.error('\nMissing HELD:');
    for (const m of missingHeld) console.error('  ', m);
  }
  process.exit(1);
}

// Distinct gun types must not all collapse to the same held key.
const gunHeld = new Map();
for (const d of Object.values(ITEMS)) {
  if (d.type !== 'gun') continue;
  gunHeld.set(d.gunType, `held_${d.gunType}`);
}
assert.ok(gunHeld.size >= 10, `expected many gunTypes, got ${gunHeld.size}`);
for (const [gt, key] of gunHeld) {
  assert.ok(heldKeys.has(key), `gunType ${gt} missing ${key}`);
}

// Magic elements must have held wands.
const magicHeld = new Set();
for (const d of Object.values(ITEMS)) {
  if (d.type !== 'magic') continue;
  const key = heldTextureFor({ id: d.id }, ITEMS);
  magicHeld.add(key);
  assert.ok(heldKeys.has(key), `magic ${d.id} missing ${key}`);
}
assert.ok(magicHeld.size >= 5, `expected multiple magic held keys, got ${[...magicHeld]}`);

console.log('test-item-textures: PASS');
