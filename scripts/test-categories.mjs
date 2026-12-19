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
assert.ok(LORE.some((l) => l.id === 'l13' && l.title === 'Depot Tally Sheet' && l.map === 'mines'));
assert.ok(LORE.some((l) => l.id === 'l24' && l.title === 'Lich\'s Margin Note' && l.map === 'tombs'));

assert.strictEqual(itemCategory(ITEMS.ammo_light), 'ammo');
assert.strictEqual(itemCategory(ITEMS.c_bandage), 'consumables');
assert.strictEqual(itemCategory(ITEMS.c_frag), 'throwables');
assert.strictEqual(itemCategory(ITEMS.c_smoke), 'throwables');
assert.strictEqual(itemCategory(ITEMS.c_heartbloom), 'consumables');
const gun = ITEMS.gun_scrap_smg || ITEMS.gun_pistol_0;
const shield = ITEMS.shield_core_0 || ITEMS.shield_0;
if (ITEMS.tool_lockpick) assert.strictEqual(itemCategory(ITEMS.tool_lockpick), 'tools');
assert.strictEqual(itemCategory(ITEMS.tool_trap), 'tools');
assert.strictEqual(itemCategory(ITEMS.melee_crowbar), 'tools');
assert.strictEqual(itemCategory(gun), 'weapons');
assert.strictEqual(itemCategory(shield), 'shields');
assert.strictEqual(itemCategory(ITEMS.kit_basic), 'kits');
assert.strictEqual(itemCategory(ITEMS.mat_scrap), 'materials');
if (ITEMS.drone_epic) assert.strictEqual(itemCategory(ITEMS.drone_epic), 'drones');

assert.ok(matchesStashFilter(gun, 'weapons'));
assert.ok(matchesStashFilter(ITEMS.melee_crowbar, 'weapons'));
if (ITEMS.tool_torch) {
  assert.ok(matchesStashFilter(ITEMS.tool_torch, 'quickUse'));
  assert.ok(!matchesStashFilter(ITEMS.tool_torch, 'weapons'));
}
assert.ok(matchesStashFilter(ITEMS.c_frag, 'quickUse'));
assert.ok(matchesStashFilter(ITEMS.c_bandage, 'quickUse'));
if (ITEMS.drone_epic) assert.ok(matchesStashFilter(ITEMS.drone_epic, 'quickUse'));
assert.ok(matchesStashFilter(ITEMS.mat_scrap, 'materials'));

assert.strictEqual(traderSection(ITEMS.c_smoke), 'throwables');
assert.strictEqual(traderSection(ITEMS.melee_crowbar), 'tools');
const someMod = ITEMS.mod_suppressor || Object.values(ITEMS).find((d) => d.type === 'mod');
if (someMod) assert.strictEqual(traderSection(someMod), 'weapons');

assert.ok(!RECIPES.some((r) => r.cat === 'Gear'));
assert.strictEqual(craftCategoryForRecipe(RECIPES.find((r) => r.id === 'r_trap'), ITEMS.tool_trap), 'Other');
{
  const hatch = RECIPES.find((r) => r.id === 'r_hatch');
  assert.ok(hatch, 'Hatch Key recipe exists');
  assert.strictEqual(hatch.out.id, 'key_hatch');
  assert.strictEqual(hatch.out.qty, 1);
  assert.deepStrictEqual(hatch.in, { mat_circuit: 6, mat_crystal: 2, mat_scrap: 4 });
  const hatchCat = craftCategoryForRecipe(hatch, ITEMS.key_hatch);
  assert.ok(hatchCat === 'Tools' || hatchCat === 'Keys', `hatch craft cat ${hatchCat}`);
}
assert.strictEqual(craftCategoryForRecipe(RECIPES.find((r) => r.id === 'r_frag'), ITEMS.c_frag), 'Throwables');
assert.strictEqual(craftCategoryForRecipe(RECIPES.find((r) => r.id === 'r_flare'), ITEMS.c_flare), 'Throwables');
assert.ok(RECIPES.some((r) => r.id === 'r_smoke' && r.out.id === 'c_smoke'));
assert.strictEqual(craftCategoryForRecipe(RECIPES.find((r) => r.id === 'r_smoke'), ITEMS.c_smoke), 'Throwables');
{
  const sh = RECIPES.find((r) => r.id === 'r_shield1') || RECIPES.find((r) => ITEMS[r.out?.id]?.type === 'shield');
  if (sh) assert.strictEqual(craftCategoryForRecipe(sh, ITEMS[sh.out.id]), 'Shields');
  const gunR = RECIPES.find((r) => r.id === 'r_pistol2') || RECIPES.find((r) => ITEMS[r.out?.id]?.type === 'gun');
  if (gunR) {
    const cat = craftCategoryForRecipe(gunR, ITEMS[gunR.out.id]);
    assert.ok(cat === 'Weapons' || cat === 'Guns', `gun craft cat ${cat}`);
  }
}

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
