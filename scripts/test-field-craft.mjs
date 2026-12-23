import './stub-location.mjs';
import assert from 'assert';
import { ITEMS, makeItem } from '../src/data/items.js';
import { RECIPES, FIELD_RECIPES } from '../src/data/recipes.js';
import { Inventory } from '../src/systems/inventory.js';

assert.ok(Array.isArray(FIELD_RECIPES) && FIELD_RECIPES.length >= 14, 'at least 14 field recipes');
const byOut = new Map();
for (const r of RECIPES) {
  if (!byOut.has(r.out.id)) byOut.set(r.out.id, r);
}

const hatch = FIELD_RECIPES.find((r) => r.id === 'fr_hatch');
assert.ok(hatch, 'Hatch Key field recipe fr_hatch exists');
assert.equal(hatch.out.id, 'key_hatch', 'Hatch Key field craft outputs key_hatch');
assert.equal(hatch.out.qty, 1, 'Hatch Key field craft yields 1');
assert.equal(hatch.cat, 'Keys', 'Hatch Key field craft is Keys category');
assert.ok(ITEMS.key_hatch, 'key_hatch item exists');

const stashHatch = RECIPES.find((r) => r.id === 'r_hatch') || byOut.get('key_hatch');
assert.ok(stashHatch, 'stash Hatch Key recipe r_hatch exists');
assert.deepEqual(hatch.in, stashHatch.in, 'fr_hatch ingredients match stash key_hatch recipe exactly');
assert.equal(hatch.out.qty, stashHatch.out.qty, 'fr_hatch yield matches stash key_hatch recipe');

for (const fr of FIELD_RECIPES) {
  assert.ok(ITEMS[fr.out.id], `output item ${fr.out.id} exists`);
  for (const [id, q] of Object.entries(fr.in)) {
    assert.ok(ITEMS[id], `ingredient ${id} exists for ${fr.id}`);
    assert.ok(q > 0, `ingredient qty > 0 for ${fr.id}`);
  }
  const base = byOut.get(fr.out.id);
  if (!base) continue;
  // Hatch Key is an intentional exception: same ingredients/qty as stash crafting.
  if (fr.id === 'fr_hatch') {
    assert.deepEqual(fr.in, base.in, `${fr.id} must match stash recipe ingredients`);
    assert.equal(fr.out.qty, base.out.qty, `${fr.id} must match stash recipe yield`);
    continue;
  }
  const baseCost = Object.values(base.in).reduce((a, b) => a + b, 0);
  const fieldCost = Object.values(fr.in).reduce((a, b) => a + b, 0);
  const worseYield = fr.out.qty < base.out.qty;
  const higherCost = fieldCost > baseCost;
  assert.ok(worseYield || higherCost, `${fr.id} must yield less or cost more than ${base.id}`);
}

/** Mirror raid Field Craft bag accounting (bag + safe pocket). */
function countInBag(inv, id) {
  let n = 0;
  for (const it of inv.bag) if (it && it.id === id) n += it.qty || 1;
  for (const s of inv.activeSafeSlots()) {
    const it = inv.eq[s];
    if (it && it.id === id) n += it.qty || 1;
  }
  return n;
}

function removeFromBag(inv, id, qty) {
  let left = qty;
  for (let i = inv.bag.length - 1; i >= 0 && left > 0; i--) {
    const it = inv.bag[i];
    if (!it || it.id !== id) continue;
    const take = Math.min(it.qty || 1, left);
    it.qty = (it.qty || 1) - take;
    left -= take;
    if (it.qty <= 0) inv.bag[i] = null;
  }
  for (const s of inv.activeSafeSlots()) {
    if (left <= 0) break;
    const it = inv.eq[s];
    if (!it || it.id !== id) continue;
    const take = Math.min(it.qty || 1, left);
    it.qty = (it.qty || 1) - take;
    left -= take;
    if (it.qty <= 0) inv.eq[s] = null;
  }
  return left;
}

console.log('Field craft Hatch Key consume + grant');
{
  const inv = new Inventory({
    kit: makeItem('kit_basic'),
    bag: [
      makeItem('mat_alloy', 2),
      makeItem('mat_circuit', 3),
      makeItem('mat_crystal', 2),
    ],
  });
  inv.ensureBagSlots();
  assert.ok(Object.entries(hatch.in).every(([id, q]) => countInBag(inv, id) >= q), 'have Hatch Key mats');
  for (const [id, q] of Object.entries(hatch.in)) {
    assert.equal(removeFromBag(inv, id, q), 0, `fully consumed ${id}`);
  }
  const crafted = makeItem(hatch.out.id, hatch.out.qty);
  assert.equal(inv.add(crafted), 0, 'Hatch Key fully added to bag');
  assert.ok(inv.allItems().some((i) => i.id === 'key_hatch'), 'bag contains Hatch Key');
  assert.equal(countInBag(inv, 'mat_alloy'), 0, 'alloy consumed');
  assert.equal(countInBag(inv, 'mat_circuit'), 0, 'circuit consumed');
  assert.equal(countInBag(inv, 'mat_crystal'), 0, 'crystal consumed');
}

console.log(`test-field-craft: ok (${FIELD_RECIPES.length} recipes)`);
