import './stub-location.mjs';
import assert from 'assert';
import { Inventory, QUICK_SLOTS } from '../src/systems/inventory.js';
import { makeItem, ITEMS } from '../src/data/items.js';

assert.strictEqual(QUICK_SLOTS.length, 9, 'up to 9 quick-use slot ids');

const bagOnly = makeItem('c_bandage', 3);
const quick = makeItem('c_bandage', 2);
const bagGrenade = makeItem('c_frag', 1);

const inv = new Inventory({
  kit: makeItem('kit_basic', 1),
  quick1: quick,
  bag: [bagOnly, bagGrenade],
});

assert.strictEqual(inv.quickSlotCount(), 3, 'Pockets base is 3 quick-use slots');
assert.strictEqual(ITEMS.kit_basic.quickUse, 3);

const wheel = inv.consumables();
assert.strictEqual(wheel.length, inv.quickSlotCount(), 'wheel lists every active quick slot');
assert.strictEqual(wheel[0]?.uid, quick.uid, 'first slot is the equipped bandage');
assert.ok(wheel.every((it, i) => i === 0 || it === null), 'empty quick slots are null, not bag items');
assert.ok(!wheel.some((it) => it && it.uid === bagGrenade.uid), 'bag grenade must not appear on wheel');
assert.ok(!wheel.some((it) => it && it.uid === bagOnly.uid), 'bag bandage must not appear on wheel');

// Using the equipped stack must not drain the bag stack of the same id.
const beforeBag = inv.bag.find((b) => b && b.uid === bagOnly.uid).qty;
inv.removeUid(quick.uid, 1);
assert.strictEqual(inv.eq.quick1.qty, 1, 'quick slot decremented');
assert.strictEqual(
  inv.bag.find((b) => b && b.uid === bagOnly.uid).qty,
  beforeBag,
  'bag bandage untouched when consuming quick-slot uid',
);

// Keys 4–9 path: empty slot → no item
assert.strictEqual(inv.eq.quick2, null);

const reworkKits = !!(ITEMS.gun_scrap_smg || ITEMS.kit_scout_4?.quickUse === 6);
if (reworkKits) {
  assert.strictEqual(new Inventory({ kit: makeItem('kit_scout_0', 1) }).quickSlotCount(), 4, 'Common = 4');
  assert.strictEqual(new Inventory({ kit: makeItem('kit_scout_1', 1) }).quickSlotCount(), 4, 'Uncommon = 4');
  assert.strictEqual(new Inventory({ kit: makeItem('kit_scout_2', 1) }).quickSlotCount(), 5, 'Rare = 5');
  assert.strictEqual(new Inventory({ kit: makeItem('kit_scout_3', 1) }).quickSlotCount(), 5, 'Epic = 5');
  assert.strictEqual(new Inventory({ kit: makeItem('kit_scout_4', 1) }).quickSlotCount(), 6, 'Legendary = 6');
  assert.strictEqual(new Inventory({ kit: makeItem('kit_heavy_4', 1) }).quickSlotCount(), 7, 'Legendary Heavy = 7');
} else {
  assert.strictEqual(new Inventory({ kit: makeItem('kit_scout_0', 1) }).quickSlotCount(), 4, 'Worn = 4');
  assert.strictEqual(new Inventory({ kit: makeItem('kit_scout_1', 1) }).quickSlotCount(), 5, 'Sturdy = 5');
  assert.strictEqual(new Inventory({ kit: makeItem('kit_scout_2', 1) }).quickSlotCount(), 6, 'Fine = 6');
  assert.strictEqual(new Inventory({ kit: makeItem('kit_scout_3', 1) }).quickSlotCount(), 7, 'Master = 7');
  assert.strictEqual(new Inventory({ kit: makeItem('kit_scout_4', 1) }).quickSlotCount(), 8, 'Mythic = 8');
  assert.strictEqual(new Inventory({ kit: makeItem('kit_heavy_4', 1) }).quickSlotCount(), 9, 'Mythic Heavy = 9');
}

// Safe pocket items must not appear either (scout worn has safe + multiple quick)
const withSafe = new Inventory({
  kit: makeItem('kit_scout_0', 1),
  quick1: makeItem('c_bandage', 1),
  safe1: makeItem('c_frag', 1),
  bag: [makeItem('c_antidote', 1)],
});
const w2 = withSafe.consumables();
assert.ok(withSafe.safeSlotCount() >= 1, 'scout kit has safe pocket');
assert.ok(w2.length >= 2, 'scout kit has multiple quick slots');
assert.ok(!w2.some((it) => it && it.id === 'c_frag'), 'safe pocket excluded from wheel');
assert.ok(!w2.some((it) => it && it.id === 'c_antidote'), 'bag excluded from wheel');
assert.ok(w2.some((it) => it && it.id === 'c_bandage'), 'equipped quick-use included');
assert.ok(w2.includes(null), 'empty quick slots preserved for HUD/wheel');

console.log('test-quick-use ok');
