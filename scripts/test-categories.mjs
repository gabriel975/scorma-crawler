import './stub-location.mjs';
import assert from 'assert';
import { ITEMS } from '../src/data/items.js';
import { RECIPES } from '../src/data/recipes.js';
import { LORE } from '../src/data/lore.js';
import {
  itemCategory, matchesStashFilter, traderSection, craftCategoryForRecipe, CRAFT_CATS,
} from '../src/data/categories.js';

assert.strictEqual(LORE.length, 24, 'journal has 24 lore pages');
assert.ok(LORE.every((l) => l.id && l.title && l.map && l.text), 'lore pages have required fields');
assert.strictEqual(new Set(LORE.map((l) => l.id)).size, 24, 'lore ids unique');

assert.strictEqual(itemCategory(ITEMS.ammo_light), 'ammo');
assert.strictEqual(itemCategory(ITEMS.c_bandage), 'consumables');
assert.strictEqual(itemCategory(ITEMS.c_frag), 'throwables');
assert.strictEqual(itemCategory(ITEMS.c_smoke), 'throwables');
assert.strictEqual(itemCategory(ITEMS.c_heartbloom), 'consumables');
assert.strictEqual(itemCategory(ITEMS.tool_trap), 'tools');
assert.strictEqual(itemCategory(ITEMS.melee_crowbar), 'tools');
assert.strictEqual(itemCategory(ITEMS.gun_scrap_smg), 'weapons');
assert.strictEqual(itemCategory(ITEMS.armor_scrap_vest), 'armor');
assert.strictEqual(itemCategory(ITEMS.gem_ruby_flawed), 'gems');
assert.strictEqual(itemCategory(ITEMS.kit_basic), 'kits');
assert.strictEqual(itemCategory(ITEMS.mat_scrap), 'materials');
assert.ok(!ITEMS.tool_lockpick, 'lockpicks removed');

assert.ok(matchesStashFilter(ITEMS.gun_scrap_smg, 'weapons'));
assert.ok(matchesStashFilter(ITEMS.tool_trap, 'quickUse'));
assert.ok(matchesStashFilter(ITEMS.c_frag, 'quickUse'));
assert.ok(matchesStashFilter(ITEMS.c_bandage, 'quickUse'));
assert.ok(matchesStashFilter(ITEMS.mat_scrap, 'materials'));
assert.ok(matchesStashFilter(ITEMS.kit_basic, 'kits'));

assert.strictEqual(traderSection(ITEMS.c_smoke), 'quickUse');
assert.strictEqual(traderSection(ITEMS.key_hatch), null, 'keys never on trader');
assert.strictEqual(traderSection(ITEMS.drone_epic), null, 'drones never on trader');

assert.ok(CRAFT_CATS.includes('Loadouts') || CRAFT_CATS.includes('Kits'));
assert.ok(RECIPES.length > 50, `expected many recipes, got ${RECIPES.length}`);
assert.ok(RECIPES.every((r) => ITEMS[r.out.id]), 'every recipe output exists');
assert.ok(!RECIPES.some((r) => ITEMS[r.out.id]?.tier === 'special'), 'no Special recipes');

const rBandage = RECIPES.find((r) => r.out.id === 'c_bandage');
assert.ok(rBandage);
assert.strictEqual(craftCategoryForRecipe(rBandage, ITEMS.c_bandage), 'Quick Use');

console.log('test-categories: ok');
