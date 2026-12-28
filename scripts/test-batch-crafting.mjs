/**
 * Batch crafting simulation checks.
 */
import './stub-location.mjs';
import assert from 'assert';
import { RECIPES } from '../src/data/recipes.js';
import {
  simulateBatchCraft, executeBatchCraft, maxCraftBatch, recipeCraftUnlocked,
} from '../src/systems/crafting.js';
import { save } from '../src/systems/save.js';
import { getWorkbenchLevel, ensureHideout } from '../src/systems/hideout.js';

const bandage = RECIPES.find((r) => r.id === 'r_bandage');
assert.ok(bandage);

const data = {
  unlockedBlueprints: [],
  stash: [{ id: 'mat_cloth', qty: 30 }],
};
save.data = data;
ensureHideout(save.data);
save.data.hideout.upgrades.bench_2 = true;

const d = save.data;
assert.ok(recipeCraftUnlocked(bandage, d));
assert.equal(getWorkbenchLevel(d), 2);

const max = maxCraftBatch(bandage, d, 100);
assert.ok(max >= 5, 'lv2 workbench cap is 5 per craft');

const sim = simulateBatchCraft(bandage, d, 3, 100);
assert.ok(sim.ok);
const res = executeBatchCraft(bandage, d, 3, 100);
assert.ok(res.ok);

const wbRecipe = RECIPES.find((r) => r.id === 'r_field_dressing');
assert.ok(wbRecipe.workbenchMin === 2);
assert.equal(recipeCraftUnlocked(wbRecipe, d), true);

d.hideout.upgrades.bench_2 = false;
assert.equal(recipeCraftUnlocked(wbRecipe, d), false);

console.log('test-batch-crafting: ok');