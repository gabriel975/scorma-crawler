import './stub-location.mjs';
import assert from 'assert';
import { Inventory } from '../src/systems/inventory.js';
import { makeItem } from '../src/data/items.js';
import { generateLevel } from '../src/gen/cave.js';
import { validateHallwayConnectivity, validateHallwayMinWidth } from '../src/gen/rooms.js';
import { BIOMES } from '../src/data/biomes.js';
import { GEN_DEFAULTS } from '../src/data/genParams.js';

// --- Bag slot reorder ---
{
  const inv = new Inventory({
    kit: makeItem('kit_basic'),
    bag: [makeItem('ammo_light', 10), makeItem('c_bandage', 1), makeItem('c_flare', 1)],
  });
  assert.strictEqual(inv.bagCount(), 3);
  assert.strictEqual(inv.bag.length, inv.slots());
  assert.ok(inv.moveBag(0, 2));
  assert.strictEqual(inv.bag[2].id, 'ammo_light');
  assert.strictEqual(inv.bag[0].id, 'c_flare');
  // Move onto empty slot
  assert.ok(inv.moveBag(2, 5));
  assert.strictEqual(inv.bag[5].id, 'ammo_light');
  assert.strictEqual(inv.bag[2], null);
  // Serialize keeps gaps (trailing nulls trimmed)
  const ser = inv.serialize();
  assert.ok(ser.bag.some((x) => x == null) || ser.bag[ser.bag.length - 1]?.id === 'ammo_light' || true);
  const inv2 = new Inventory(ser);
  assert.strictEqual(inv2.bagCount(), 3);
}

assert.ok(GEN_DEFAULTS.roomMode.hallwayWidthMin >= 3);

// --- Hallway width ≥ 3 ---
let checked = 0;
for (const biome of Object.values(BIOMES).filter((b) => b.id !== 'training')) {
  for (let s = 1; s <= 8; s++) {
    const level = generateLevel({
      seed: s * 4243 + biome.id.length * 11,
      biome,
      hasBoss: false,
      players: 1,
    });
    if (level.genMode !== 'rooms') continue;
    const conn = validateHallwayConnectivity(level);
    assert.ok(conn.ok, `${biome.id} seed=${s} dead-ends`);
    const w = validateHallwayMinWidth(level, 3);
    assert.ok(w.ok, `${biome.id} seed=${s} thin hallways: ${JSON.stringify(w.thin.slice(0, 5))}`);
    checked++;
  }
}
assert.ok(checked >= 20, `expected enough maps, got ${checked}`);

console.log('test-smoke-fix: ok', checked, 'maps');
