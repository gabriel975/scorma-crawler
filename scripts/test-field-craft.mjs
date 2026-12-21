import './stub-location.mjs';
import assert from 'assert';
import { ITEMS } from '../src/data/items.js';
import { RECIPES, FIELD_RECIPES } from '../src/data/recipes.js';

assert.ok(Array.isArray(FIELD_RECIPES) && FIELD_RECIPES.length >= 13, 'at least 13 field recipes');
const byOut = new Map();
for (const r of RECIPES) {
  if (!byOut.has(r.out.id)) byOut.set(r.out.id, r);
}

for (const fr of FIELD_RECIPES) {
  assert.ok(ITEMS[fr.out.id], `output item ${fr.out.id} exists`);
  for (const [id, q] of Object.entries(fr.in)) {
    assert.ok(ITEMS[id], `ingredient ${id} exists for ${fr.id}`);
    assert.ok(q > 0, `ingredient qty > 0 for ${fr.id}`);
  }
  const base = byOut.get(fr.out.id);
  if (base) {
    const baseCost = Object.values(base.in).reduce((a, b) => a + b, 0);
    const fieldCost = Object.values(fr.in).reduce((a, b) => a + b, 0);
    const worseYield = fr.out.qty < base.out.qty;
    const higherCost = fieldCost > baseCost;
    assert.ok(worseYield || higherCost, `${fr.id} must yield less or cost more than ${base.id}`);
  }
}

console.log(`test-field-craft: ok (${FIELD_RECIPES.length} recipes)`);
