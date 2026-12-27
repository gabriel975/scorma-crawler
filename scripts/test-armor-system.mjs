/**
 * Armor System Rework — unit tests for DEF/DR, sets, durability, gems, migration tables.
 */
import './stub-location.mjs';
import assert from 'node:assert/strict';
import {
  ARMOR_PIECES, ARMOR_SETS, GEM_TYPES, SHIELD_REFUND, SHIELD_BP_MAP,
  SOCKETS_BY_RARITY, LOOT_SETS_BY_RARITY, piecesOfSet, socketsForRarity,
  isArmorBroken, normalizeArmorInstance,
} from '../src/data/armor.js';
import {
  damageReduction, effectiveDef, applyArmorDr, wearForHit, splitWear,
  repairUnitsNeeded, computeArmorTotals, bloodrageBonus, MAX_DAMAGE_REDUCTION,
} from '../src/systems/defense.js';
import { socketGem, unsocketGem, swapGem } from '../src/systems/sockets.js';
import { ITEMS, makeItem, allItemsOfType } from '../src/data/items.js';
import { RECIPES } from '../src/data/recipes.js';

console.log('test-armor-system…');

// ---- Catalog integrity
assert.equal(ARMOR_PIECES.length, 51);
assert.equal(Object.keys(ARMOR_SETS).length, 17);
assert.equal(allItemsOfType('armor').length, 51);
assert.equal(allItemsOfType('gem').length, 18);
assert.equal(allItemsOfType('shield').length, 0);
assert.ok(!ITEMS.c_cell_s && !ITEMS.c_cell_l);

for (const setId of Object.keys(ARMOR_SETS)) {
  const pieces = piecesOfSet(setId);
  assert.equal(pieces.length, 3, `${setId} should have 3 pieces`);
  const slots = new Set(pieces.map((p) => p.slot));
  assert.deepEqual([...slots].sort(), ['boots', 'helmet', 'vest'], setId);
  assert.ok(pieces.every((p) => p.set === setId));
  const cls = ARMOR_SETS[setId].cls;
  assert.ok(cls, setId);
}

// ---- DR formula (+ hard cap)
assert.ok(Math.abs(damageReduction(0) - 0) < 1e-9);
assert.ok(Math.abs(damageReduction(100) - 0.5) < 1e-9);
assert.ok(Math.abs(damageReduction(50) - 50 / 150) < 1e-9);
// DEF 200 would be ~66.7% uncapped; hard-capped at 65%
assert.equal(damageReduction(200), MAX_DAMAGE_REDUCTION);
assert.equal(damageReduction(500), MAX_DAMAGE_REDUCTION);
assert.equal(effectiveDef(100, 0.25), 75);
assert.equal(effectiveDef(100, 2), 0);
assert.ok(Math.abs(applyArmorDr(100, 100, 0) - 50) < 1e-9);

// ---- Socket counts by rarity
assert.equal(SOCKETS_BY_RARITY.common, 0);
assert.equal(SOCKETS_BY_RARITY.uncommon, 0);
assert.equal(SOCKETS_BY_RARITY.rare, 1);
assert.equal(SOCKETS_BY_RARITY.epic, 2);
assert.equal(SOCKETS_BY_RARITY.legendary, 2);
assert.equal(SOCKETS_BY_RARITY.special, 2);
assert.equal(socketsForRarity('epic'), 2);

// ---- Instance normalize + broken
{
  const item = makeItem('armor_nightblade_vest');
  assert.equal(item.durability, 100);
  assert.deepEqual(item.sockets, [null, null]);
  item.durability = 0;
  assert.ok(isArmorBroken(item, ITEMS.armor_nightblade_vest));
  item.sockets = ['gem_onyx_fine'];
  normalizeArmorInstance(item, ITEMS.armor_nightblade_vest);
  assert.equal(item.sockets.length, 2);
  assert.equal(item.sockets[0], 'gem_onyx_fine');
  assert.equal(item.sockets[1], null);
}

// ---- Set bonus only with full unbroken set
{
  const eq = {
    helmet: makeItem('armor_scrap_helmet'),
    vest: makeItem('armor_scrap_vest'),
    boots: makeItem('armor_scrap_boots'),
  };
  let t = computeArmorTotals(eq);
  assert.equal(t.setId, 'scrap');
  assert.equal(t.setDef, 4);
  assert.equal(t.pieceDef, 5 + 8 + 4);
  assert.ok(Math.abs(t.totals.def - (17 + 4)) < 1e-6);

  eq.boots.durability = 0;
  t = computeArmorTotals(eq);
  assert.equal(t.setId, null);
  assert.equal(t.pieceDef, 5 + 8);
}

// ---- Mix-and-match: no set bonus
{
  const eq = {
    helmet: makeItem('armor_titan_helmet'),
    vest: makeItem('armor_archmage_vest'),
    boots: makeItem('armor_scrap_boots'),
  };
  const t = computeArmorTotals(eq);
  assert.equal(t.setId, null);
  assert.ok(t.pieceDef > 0);
}

// ---- Bloodrage cap
{
  const eq = {
    helmet: makeItem('armor_bloodforged_helmet'),
    vest: makeItem('armor_bloodforged_vest'),
    boots: makeItem('armor_bloodforged_boots'),
  };
  const t0 = computeArmorTotals(eq, { missingHpPct: 0 });
  assert.equal(t0.bloodrage, 0);
  const t50 = computeArmorTotals(eq, { missingHpPct: 50 });
  assert.equal(t50.bloodrage, 0.12); // floor(50/4)=12 → 12%
  const t100 = computeArmorTotals(eq, { missingHpPct: 100 });
  assert.equal(t100.bloodrage, 0.20); // capped
  assert.ok(t100.totals.lifesteal >= 0.05 + 0.03 + 0.04); // set + pieces
}

// ---- Titan % DEF + Topaz gem DEF scales
{
  const eq = {
    helmet: makeItem('armor_titan_helmet'),
    vest: makeItem('armor_titan_vest'),
    boots: makeItem('armor_titan_boots'),
  };
  eq.helmet.sockets = ['gem_topaz_perfect', 'gem_topaz_perfect'];
  eq.vest.sockets = ['gem_topaz_perfect', null];
  const t = computeArmorTotals(eq);
  assert.equal(t.setId, 'titan');
  assert.equal(t.setPct, 0.15);
  // pieceDef 26+42+20=88, gemDef 12*3=36, armorDef=124, *1.15
  assert.ok(Math.abs(t.totals.def - 124 * 1.15) < 0.01);
}

// ---- Broken piece disables gems
{
  const eq = {
    helmet: makeItem('armor_ravager_helmet'),
    vest: makeItem('armor_ravager_vest'),
    boots: makeItem('armor_ravager_boots'),
  };
  eq.vest.sockets = ['gem_ruby_perfect'];
  let t = computeArmorTotals(eq);
  assert.ok(t.totals.weaponDamage > 0.12);
  eq.vest.durability = 0;
  t = computeArmorTotals(eq);
  assert.equal(t.setId, null);
  // vest piece + gem disabled
  assert.ok(t.gemDef === 0 || t.totals.weaponDamage < 0.12 + 0.10);
}

// ---- Wear split
{
  assert.equal(wearForHit(20), 1.6);
  assert.equal(wearForHit(1), 0.5);
  // Post-DR blend: 20 raw / 10 taken → (20*0.4 + 10*0.6)*0.08 = 1.12
  assert.ok(Math.abs(wearForHit(20, 10) - 1.12) < 1e-9);
  const full = splitWear(1.6, { helmet: { broken: false }, vest: { broken: false }, boots: { broken: false } });
  assert.ok(Math.abs(full.vest - 0.8) < 1e-9);
  assert.ok(Math.abs(full.helmet - 0.4) < 1e-9);
  assert.ok(Math.abs(full.boots - 0.4) < 1e-9);
  const noVest = splitWear(1.6, { helmet: { broken: false }, vest: { broken: true }, boots: { broken: false } });
  assert.equal(noVest.vest, 0);
  assert.ok(Math.abs(noVest.helmet + noVest.boots - 1.6) < 1e-9);
}

// ---- Repair cost rounding
{
  const item = makeItem('armor_scrap_helmet'); // common, 40 max, 3 units full
  item.durability = 20; // 50% missing
  const units = repairUnitsNeeded(item, ITEMS.armor_scrap_helmet, 1);
  assert.equal(units, Math.ceil(3 * 0.5)); // 2
  item.durability = 39;
  assert.equal(repairUnitsNeeded(item, ITEMS.armor_scrap_helmet, 1), 1); // min 1
  item.durability = 40;
  assert.equal(repairUnitsNeeded(item, ITEMS.armor_scrap_helmet, 1), 0);
  // Field Repair −10% → mul 0.9
  item.durability = 0;
  assert.equal(repairUnitsNeeded(item, ITEMS.armor_scrap_helmet, 0.9), Math.ceil(3 * 1 * 0.9));
}

// ---- Gems socket / unsocket / swap
{
  const armor = makeItem('armor_nightblade_vest');
  const stash = [makeItem('gem_onyx_fine', 2), makeItem('gem_emerald_flawed', 1)];
  let r = socketGem(armor, 0, { id: 'gem_onyx_fine' }, stash);
  assert.ok(r.ok);
  assert.equal(armor.sockets[0], 'gem_onyx_fine');
  assert.equal(stash.find((i) => i.id === 'gem_onyx_fine').qty, 1);
  r = socketGem(armor, 1, { id: 'gem_emerald_flawed' }, stash);
  assert.ok(r.ok);
  assert.equal(armor.sockets[1], 'gem_emerald_flawed');
  r = unsocketGem(armor, 0, stash);
  assert.ok(r.ok);
  assert.equal(armor.sockets[0], null);
  assert.ok(stash.some((i) => i.id === 'gem_onyx_fine'));
  // swap
  armor.sockets[0] = 'gem_ruby_fine';
  const other = makeItem('armor_deadeye_vest');
  other.sockets = ['gem_topaz_fine', null];
  r = swapGem(armor, 1, other, 0);
  assert.ok(r.ok);
  assert.equal(armor.sockets[1], 'gem_topaz_fine');
  assert.equal(other.sockets[0], 'gem_emerald_flawed');
}

// ---- Gem upgrade recipes exist
for (const type of Object.keys(GEM_TYPES)) {
  assert.ok(RECIPES.some((r) => r.id === `r_gem_${type}_flawed`));
  assert.ok(RECIPES.some((r) => r.id === `r_gem_${type}_fine`));
  assert.ok(RECIPES.some((r) => r.id === `r_gem_${type}_perfect`));
  const fine = RECIPES.find((r) => r.id === `r_gem_${type}_fine`);
  assert.equal(fine.in[`gem_${type}_flawed`], 3);
  assert.equal(fine.in.mat_alloy, 1);
  assert.equal(fine.in.mat_rune_stone, 1);
  const perf = RECIPES.find((r) => r.id === `r_gem_${type}_perfect`);
  assert.equal(perf.in[`gem_${type}_fine`], 3);
  assert.equal(perf.in.mat_void, 1);
  assert.equal(perf.in.mat_circuit, 1);
}

// ---- Migration tables
assert.equal(Object.keys(SHIELD_REFUND).length, 14);
assert.ok(SHIELD_REFUND.shield_core_0 > 0);
assert.ok(SHIELD_REFUND.c_cell_l > 0);
assert.ok(SHIELD_BP_MAP.r_shield_core_3.every((id) => id.includes('juggernaut')));
assert.ok(SHIELD_BP_MAP.r_shield_aegis_1.every((id) => id.includes('archmage')));
assert.ok(SHIELD_BP_MAP.r_shield_regen_1.every((id) => id.includes('nightblade')));

// ---- Loot pools
assert.deepEqual(LOOT_SETS_BY_RARITY.common, ['scrap']);
assert.ok(LOOT_SETS_BY_RARITY.epic.includes('artificer'));
assert.deepEqual(LOOT_SETS_BY_RARITY.special, ['phaseweave']);

// ---- Healing Power / knockback on pieces
{
  const eq = {
    helmet: makeItem('armor_lifebinder_helmet'),
    vest: makeItem('armor_lifebinder_vest'),
    boots: makeItem('armor_lifebinder_boots'),
  };
  const t = computeArmorTotals(eq);
  assert.equal(t.setId, 'lifebinder');
  assert.equal(t.hook, 'mendingPulse');
  assert.ok(t.totals.healingPower >= 0.12 + 0.16);
  assert.ok(t.totals.reviveSpeed >= 0.15);
}

{
  const eq = {
    helmet: makeItem('armor_juggernaut_helmet'),
    vest: makeItem('armor_juggernaut_vest'),
    boots: makeItem('armor_juggernaut_boots'),
  };
  const t = computeArmorTotals(eq);
  assert.ok(t.totals.knockbackResist >= 0.15 + 0.25);
  assert.equal(t.setDef, 10);
}

{
  const eq = {
    helmet: makeItem('armor_artificer_helmet'),
    vest: makeItem('armor_artificer_vest'),
    boots: makeItem('armor_artificer_boots'),
  };
  const t = computeArmorTotals(eq);
  assert.equal(t.hook, 'droneOverclock');
  assert.ok(t.totals.droneDamage >= 0.16 + 0.20);
  assert.ok(t.totals.lootSpeed >= 0.12 + 0.15);
}

// ---- Squad HUD: readMateArmor (net slots, not empty durability)
{
  const { readMateArmor } = await import('../src/ui/armorUi.js');
  assert.equal(readMateArmor({ def: 0, dh: 0, dv: 0, db: 0, ih: null, iv: null, ib: null }).condition, 'no armor');
  assert.equal(readMateArmor({
    def: 12, dh: 50, dv: 0, db: 0, ih: 'armor_scrap_helmet', iv: null, ib: null,
  }).condition, 'ok');
  assert.equal(readMateArmor({
    def: 0, dh: 0, dv: 0, db: 0,
    ih: 'armor_scrap_helmet', iv: 'armor_scrap_vest', ib: 'armor_scrap_boots',
  }).condition, 'armor broken');
  assert.equal(readMateArmor({
    def: 8, dh: 12, dv: 0, db: 40,
    ih: 'armor_scrap_helmet', iv: 'armor_scrap_vest', ib: 'armor_scrap_boots',
  }).condition, 'damaged');
}

console.log('test-armor-system: ok');
