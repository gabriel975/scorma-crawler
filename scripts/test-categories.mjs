import './stub-location.mjs';
import assert from 'assert';
import { ITEMS } from '../src/data/items.js';
import { RECIPES } from '../src/data/recipes.js';
import {
  itemCategory, matchesStashFilter, traderSection, craftCategoryForRecipe, CRAFT_CATS,
} from '../src/data/categories.js';

assert.strictEqual(itemCategory(ITEMS.ammo_light), 'ammo');
assert.strictEqual(itemCategory(ITEMS.c_bandage), 'consumables');
assert.strictEqual(itemCategory(ITEMS.c_frag), 'throwables');
assert.strictEqual(itemCategory(ITEMS.c_smoke), 'throwables');
assert.strictEqual(itemCategory(ITEMS.c_heartbloom), 'consumables');
assert.strictEqual(itemCategory(ITEMS.tool_lockpick), 'tools');
assert.strictEqual(itemCategory(ITEMS.tool_trap), 'tools');
assert.strictEqual(itemCategory(ITEMS.melee_crowbar), 'tools');
assert.strictEqual(itemCategory(ITEMS.gun_pistol_0), 'weapons');
assert.strictEqual(itemCategory(ITEMS.shield_0), 'shields');
assert.strictEqual(itemCategory(ITEMS.kit_basic), 'kits');
assert.strictEqual(itemCategory(ITEMS.mat_scrap), 'materials');

assert.ok(matchesStashFilter(ITEMS.gun_pistol_0, 'weapons'));
assert.ok(matchesStashFilter(ITEMS.melee_crowbar, 'weapons'));
assert.ok(matchesStashFilter(ITEMS.tool_torch, 'quickUse'));
assert.ok(matchesStashFilter(ITEMS.c_frag, 'quickUse'));
assert.ok(matchesStashFilter(ITEMS.c_bandage, 'quickUse'));
assert.ok(!matchesStashFilter(ITEMS.tool_torch, 'weapons'));
assert.ok(matchesStashFilter(ITEMS.mat_scrap, 'materials'));

assert.strictEqual(traderSection(ITEMS.c_smoke), 'throwables');
assert.strictEqual(traderSection(ITEMS.melee_crowbar), 'tools');
assert.strictEqual(traderSection(ITEMS.mod_suppressor), 'weapons');

assert.ok(!RECIPES.some((r) => r.cat === 'Gear'));
assert.strictEqual(craftCategoryForRecipe(RECIPES.find((r) => r.id === 'r_trap'), ITEMS.tool_trap), 'Other');
assert.strictEqual(craftCategoryForRecipe(RECIPES.find((r) => r.id === 'r_frag'), ITEMS.c_frag), 'Throwables');
assert.strictEqual(craftCategoryForRecipe(RECIPES.find((r) => r.id === 'r_flare'), ITEMS.c_flare), 'Throwables');
assert.ok(RECIPES.some((r) => r.id === 'r_smoke' && r.out.id === 'c_smoke'));
assert.strictEqual(craftCategoryForRecipe(RECIPES.find((r) => r.id === 'r_smoke'), ITEMS.c_smoke), 'Throwables');
assert.strictEqual(craftCategoryForRecipe(RECIPES.find((r) => r.id === 'r_shield1'), ITEMS.shield_1), 'Shields');
assert.strictEqual(craftCategoryForRecipe(RECIPES.find((r) => r.id === 'r_pistol2'), ITEMS.gun_pistol_2), 'Weapons');

const byCat = Object.fromEntries(CRAFT_CATS.map((c) => [c, []]));
for (const r of RECIPES) {
  const cat = craftCategoryForRecipe(r, ITEMS[r.out.id]);
  assert.ok(CRAFT_CATS.includes(cat), `${r.id} → ${cat}`);
  byCat[cat].push(r.id);
}
assert.ok(byCat.Throwables.length >= 3, 'Throwables should list frag/flare/smoke');
assert.ok(byCat.Other.length >= 1, 'Other should list Spike Trap');
assert.ok(!byCat.Supplies.includes('r_frag') && !byCat.Supplies.includes('r_flare'));

console.log('test-categories: ok');
