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
assert.strictEqual(craftCategoryForRecipe(RECIPES.find((r) => r.id === 'r_trap'), ITEMS.tool_trap), 'Tools');
assert.strictEqual(craftCategoryForRecipe(RECIPES.find((r) => r.id === 'r_shield1'), ITEMS.shield_1), 'Shields');
assert.strictEqual(craftCategoryForRecipe(RECIPES.find((r) => r.id === 'r_pistol2'), ITEMS.gun_pistol_2), 'Weapons');

for (const r of RECIPES) {
  const cat = craftCategoryForRecipe(r, ITEMS[r.out.id]);
  assert.ok(CRAFT_CATS.includes(cat), `${r.id} → ${cat}`);
}

console.log('test-categories: ok');
