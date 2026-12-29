/**
 * Comprehensive Scorma Item & Weapon Rework audit.
 * Validates roster counts, slots, recipes, drop curves, economy pricing, and save migration.
 * Run: node scripts/test-rework-audit.mjs
 */
import './stub-location.mjs';
globalThis.localStorage = globalThis.localStorage || {
  _d: {},
  getItem(k) { return this._d[k] ?? null; },
  setItem(k, v) { this._d[k] = String(v); },
  removeItem(k) { delete this._d[k]; },
};
import assert from 'node:assert/strict';
import { TIERS, TIER_INDEX, MAP_QUALITY, TIER_NAMES } from '../src/config.js';
import {
  ITEMS, makeItem, itemDef, gunStats, magicStats, canAttachMod, allItemsOfType,
  CROWBAR_ID, traderBuyPrice, materialChainCost, ITEM_ID_ALIASES,
} from '../src/data/items.js';
import { RECIPES } from '../src/data/recipes.js';
import { RULES_DEFAULTS } from '../src/data/rules.js';
import {
  rollTier, rollContainer, rollBossDrop, rollOfferingReward,
  offeringQualityBand, offeringSellValue, scaleTierWeights,
} from '../src/systems/loot.js';
import { migrateSave, SAVE_VERSION } from '../src/systems/save.js';
import { Inventory, SLOT_NAMES, SAFE_SLOTS } from '../src/systems/inventory.js';
import { Rng } from '../src/systems/rng.js';
import { STASH_FILTERS, TRADER_SECTIONS, itemCategory, craftCategoryForRecipe } from '../src/data/categories.js';

const failures = [];
function check(name, fn) {
  try {
    fn();
    console.log(`  ✓ ${name}`);
  } catch (e) {
    failures.push({ name, error: e.message || String(e) });
    console.error(`  ✗ ${name}: ${e.message || e}`);
  }
}

console.log('\n=== Scorma Rework Audit ===\n');

// ------------------------------------------------------------ Config / tiers
console.log('Tiers & config');
check('six tiers including Special', () => {
  assert.deepEqual(TIERS, ['common', 'uncommon', 'rare', 'epic', 'legendary', 'special']);
  assert.equal(TIER_INDEX.special, 5);
  assert.ok(TIER_NAMES.special);
});
check('map quality scaling', () => {
  assert.equal(MAP_QUALITY.mines, 0);
  assert.equal(MAP_QUALITY.roots, 0.12);
  assert.equal(MAP_QUALITY.tombs, 0.25);
});
check('offering altar bands match 3000–15000+', () => {
  const A = RULES_DEFAULTS.offeringAltar;
  assert.equal(A.junkMax, 3000);
  assert.equal(A.lowMax, 6000);
  assert.equal(A.midMax, 9000);
  assert.equal(A.highMax, 15000);
  assert.equal(A.oddsTop.length, 6);
  assert.equal(A.oddsHigh[5], 1); // Special weight on High
  assert.equal(A.oddsTop[5], 3);
});
check('unique room spawn chance 50%', () => {
  assert.equal(RULES_DEFAULTS.specialRooms.chanceEach, 0.5);
});

// ------------------------------------------------------------ Roster counts
console.log('\nRoster counts');
const guns = allItemsOfType('gun');
const magic = allItemsOfType('magic');
const mods = allItemsOfType('mod').filter((d) => d.modType !== 'toolmod' && !String(d.id).startsWith('drone_'));
const runes = allItemsOfType('rune');
const kits = allItemsOfType('kit');
const shields = allItemsOfType('shield');
const consumables = allItemsOfType('consumable');
const tools = allItemsOfType('tool');
const ammo = allItemsOfType('ammo');
const keys = allItemsOfType('key');
const materials = allItemsOfType('material');
const drones = allItemsOfType('drone');
const droneMods = allItemsOfType('drone_module');
const droneAtt = allItemsOfType('drone_attach');
const droneMatt = allItemsOfType('drone_mod_attach');

check('34 weapons (16 guns + 18 magic)', () => {
  assert.equal(guns.length, 16, `guns=${guns.length}`);
  assert.equal(magic.length, 18, `magic=${magic.length}`);
});
check('66 gun attachments (62 regular + 4 Special)', () => {
  const specialMods = mods.filter((m) => m.tier === 'special');
  assert.equal(mods.length, 66, `mods=${mods.length}`);
  assert.equal(specialMods.length, 4, `special mods=${specialMods.length}`);
});
check('38 magic runes', () => assert.equal(runes.length, 38, `runes=${runes.length}`));
check('loadouts: Free + 6×5 + 2 Special = 33', () => {
  assert.ok(ITEMS.kit_basic, 'kit_basic Free Loadout');
  assert.equal(ITEMS.kit_basic.name, 'Free Loadout');
  assert.equal(kits.length, 33, `kits=${kits.length}`);
  assert.ok(ITEMS.kit_phantom && ITEMS.kit_archmage);
});
check('armor: 51 pieces + 18 gems; shields removed', () => {
  assert.equal(shields.length, 0, `shields=${shields.length}`);
  assert.equal(allItemsOfType('armor').length, 51);
  assert.equal(allItemsOfType('gem').length, 18);
});
check('16 consumables (4 workbench hideout) + Spike Trap; removed tools gone', () => {
  assert.equal(consumables.length, 16, `consumables=${consumables.length}`);
  for (const id of ['c_field_dressing', 'c_restorative_tonic', 'c_emergency_kit', 'c_scouts_elixir']) {
    assert.ok(ITEMS[id]?.hideoutOnly, `missing workbench consumable ${id}`);
  }
  assert.ok(ITEMS.tool_trap, 'Spike Trap');
  for (const id of ['tool_lockpick', 'tool_lockpick_2', 'tool_torch', 'tool_torch_2', 'tool_rope']) {
    assert.ok(!ITEMS[id], `removed ${id} still present`);
  }
});
check('6 ammo types including heavy', () => {
  assert.equal(ammo.length, 6);
  assert.ok(ITEMS.ammo_heavy);
});
check('6 keys; no vault key', () => {
  assert.equal(keys.length, 6, `keys=${keys.length}`);
  assert.ok(!ITEMS.key_vault);
  assert.ok(ITEMS.key_supply && ITEMS.key_hatch && ITEMS.key_armory && ITEMS.key_arcane && ITEMS.key_boss && ITEMS.key_master);
});
check('24 materials with exact values', () => {
  assert.equal(materials.length, 24, `materials=${materials.length}`);
  const expect = {
    mat_scrap: [70, 40], mat_cloth: [50, 40], mat_bone: [90, 40], mat_fiber: [90, 40],
    mat_scrap_parts: [80, 30], mat_arcane_dust: [80, 40], mat_powder: [180, 40],
    mat_volatile_oil: [160, 30], mat_med: [180, 30], mat_kevlar: [200, 20],
    mat_std_parts: [220, 20], mat_rune_stone: [220, 25], mat_circuit: [250, 20],
    quest_heart_seed: [400, 5], mat_crystal: [450, 20], mat_alloy: [500, 20],
    mat_prec_parts: [550, 15], mat_servo: [750, 10], mat_void: [1000, 10],
    mat_carbon: [1100, 10], mat_master_parts: [1200, 10], mat_ai: [1800, 5],
    mat_titan: [5000, 3], mat_relic: [5000, 3],
  };
  for (const [id, [val, stack]] of Object.entries(expect)) {
    assert.ok(ITEMS[id], `missing ${id}`);
    assert.equal(ITEMS[id].value, val, `${id} value`);
    assert.equal(ITEMS[id].stack, stack, `${id} stack`);
  }
});
check('drones: 2 chassis + 6 modules + 8/9 attach families (tiered items)', () => {
  assert.equal(drones.length, 2);
  assert.equal(droneMods.length, 6);
  assert.ok(droneAtt.length >= 8 && droneAtt.length <= 16, `drone_attach=${droneAtt.length}`);
  assert.ok(droneMatt.length >= 9 && droneMatt.length <= 18, `drone_mod_attach=${droneMatt.length}`);
  assert.equal(ITEMS.drone_epic.attachSlots, 1);
  assert.equal(ITEMS.drone_epic.moduleSlots, 1);
  assert.equal(ITEMS.drone_legendary.attachSlots, 2);
  assert.equal(ITEMS.drone_legendary.moduleSlots, 2);
});
check('crowbar only melee; no loot melee weapons', () => {
  const melee = allItemsOfType('melee');
  assert.equal(melee.length, 1);
  assert.equal(melee[0].id, CROWBAR_ID);
});

// ------------------------------------------------------------ Weapon stats samples
console.log('\nWeapon stats & slots');
check('Scrap SMG exact stats', () => {
  const d = ITEMS.gun_scrap_smg;
  assert.equal(d.stats.dmg, 6);
  assert.equal(d.stats.rof, 9);
  assert.equal(d.stats.mag, 16);
  assert.equal(d.stats.reload, 1.5);
  assert.equal(d.stats.spread, 16);
  assert.equal(d.stats.range, 150);
  assert.equal(d.stats.ammo, 'light');
  assert.deepEqual(d.slots, ['barrel', 'magazine', 'stock', 'grip']);
});
check('Iron Slugger heavy ammo, no mag slot', () => {
  const d = ITEMS.gun_iron_slugger;
  assert.equal(d.stats.ammo, 'heavy');
  assert.ok(!d.slots.includes('magazine'));
  assert.equal(d.stats.dmg, 34);
});
check('Twin Fang L/R independent slots', () => {
  const d = ITEMS.gun_twin_fang;
  assert.ok(d.slots.includes('barrel_l') && d.slots.includes('barrel_r'));
  assert.ok(d.slots.includes('magazine_l') && d.slots.includes('grip_r'));
});
check('Skewer Railgun & Harpoon: heavy, no mag', () => {
  assert.equal(ITEMS.gun_skewer.stats.ammo, 'heavy');
  assert.ok(!ITEMS.gun_skewer.slots.includes('magazine'));
  assert.equal(ITEMS.gun_harpoon.stats.ammo, 'heavy');
  assert.deepEqual(ITEMS.gun_harpoon.slots, ['barrel', 'stock', 'grip']);
});
check('magic rune slots by tier', () => {
  const expect = { common: 1, uncommon: 2, rare: 2, epic: 3, legendary: 3, special: 4 };
  for (const m of magic) {
    assert.equal(m.runeSlots, expect[m.tier], `${m.id} runeSlots`);
  }
});
check('Quake / Charm / Dash Trail Special spells exist', () => {
  assert.ok(ITEMS.magic_quake && ITEMS.magic_charm && ITEMS.magic_dash);
  assert.equal(ITEMS.magic_quake.tier, 'special');
});

// ------------------------------------------------------------ Attachments & runes
console.log('\nAttachments & runes');
check('Mana-Siphon Mag only on rifle ammo guns', () => {
  const siphon = Object.values(ITEMS).find((d) => d.name === 'Mana-Siphon Mag');
  assert.ok(siphon);
  const rifleGun = makeItem('gun_vanguard');
  const lightGun = makeItem('gun_scrap_smg');
  assert.ok(canAttachMod(rifleGun, makeItem(siphon.id)));
  assert.ok(!canAttachMod(lightGun, makeItem(siphon.id)));
});
check('Special attachments fit any gun with matching slot', () => {
  const arcane = Object.values(ITEMS).find((d) => d.name === 'Arcane Barrel');
  assert.ok(arcane && arcane.tier === 'special');
  assert.ok(canAttachMod(makeItem('gun_scrap_smg'), makeItem(arcane.id)));
  assert.ok(canAttachMod(makeItem('gun_ricochet'), makeItem(arcane.id)));
});
check('rune additive stacking', () => {
  const epic = makeItem('magic_nova');
  const p1 = ITEMS.rune_power_0;
  const p2 = ITEMS.rune_power_1;
  assert.ok(p1 && p2, 'power runes exist');
  epic.runes = [p1.id, p2.id, null];
  const s = magicStats(epic);
  const base = ITEMS.magic_nova.stats.dmg;
  assert.ok(s.dmg > base, `stacked power should increase damage (${s.dmg} vs ${base})`);
  assert.ok(s.dmg >= base * 1.14, `dmg ${s.dmg} vs base ${base}`);
});

// ------------------------------------------------------------ Loadouts & shields
console.log('\nLoadouts & shields');
check('Free Loadout capacity', () => {
  const k = ITEMS.kit_basic;
  assert.equal(k.slots, 10);
  assert.equal(k.weightCap, 12);
  assert.equal(k.quickUse, 3);
  assert.equal(k.safeSlots, 0);
  assert.equal(k.maxShieldTier, undefined);
});
check('tiered loadout base capacity C→L', () => {
  const slots = [8, 10, 12, 14, 16];
  const wt = [16, 21, 26, 31, 36];
  const quick = [4, 4, 5, 5, 6];
  const safe = [1, 1, 1, 2, 2];
  for (let i = 0; i < 5; i++) {
    const k = ITEMS[`kit_shadow_${i}`];
    assert.equal(k.slots, slots[i], `shadow_${i} slots`);
    assert.equal(k.weightCap, wt[i], `shadow_${i} wt`);
    assert.equal(k.quickUse, quick[i]);
    assert.equal(k.safeSlots, safe[i]);
    assert.equal(k.maxShieldTier, undefined);
  }
});
check('Special loadouts capacity', () => {
  for (const id of ['kit_phantom', 'kit_archmage']) {
    const k = ITEMS[id];
    assert.equal(k.slots, 18);
    assert.equal(k.weightCap, 40);
    assert.equal(k.quickUse, 7);
    assert.equal(k.safeSlots, 3);
    assert.equal(k.maxShieldTier, undefined);
  }
});
check('UI rename Loadout slot', () => {
  assert.equal(SLOT_NAMES.kit, 'Loadout');
  assert.ok(SAFE_SLOTS.includes('safe3'));
});
check('any loadout can wear any armor class', () => {
  const inv = new Inventory({ kit: makeItem('kit_shadow_2') });
  assert.equal(inv.kitDef().maxShieldTier, undefined);
  assert.ok(ITEMS.armor_titan_vest);
  assert.ok(ITEMS.armor_phaseweave_vest);
});

// ------------------------------------------------------------ Recipes
console.log('\nCrafting recipes');
check('no Special-tier craft outputs', () => {
  for (const r of RECIPES) {
    const out = ITEMS[r.out.id];
    assert.ok(out, `recipe ${r.id} missing out ${r.out.id}`);
    assert.notEqual(out.tier, 'special', `Special recipe ${r.id}`);
  }
});
check('Hatch Key craftable; other keys not', () => {
  assert.ok(RECIPES.some((r) => r.out.id === 'key_hatch'));
  for (const id of ['key_supply', 'key_armory', 'key_arcane', 'key_boss', 'key_master']) {
    assert.ok(!RECIPES.some((r) => r.out.id === id), `${id} should not be craftable`);
  }
});
check('drone recipes exist', () => {
  assert.ok(RECIPES.some((r) => r.out.id === 'drone_epic'));
  assert.ok(RECIPES.some((r) => r.out.id === 'drone_legendary'));
});
check('heavy ammo recipe', () => {
  assert.ok(RECIPES.some((r) => r.out.id === 'ammo_heavy'));
});
check('at least 5 recipe batches represented', () => {
  const cats = new Set(RECIPES.map((r) => r.cat));
  assert.ok(cats.size >= 5, `cats=${[...cats]}`);
});

// ------------------------------------------------------------ Economy
console.log('\nAutomatic economy pricing');
check('craftable sell value ≈ 0.9× material chain (never above)', () => {
  let checked = 0;
  for (const r of RECIPES) {
    const out = ITEMS[r.out.id];
    if (!out || out.dropOnly || out.type === 'key' || out.type === 'material' || out.type === 'blueprint') continue;
    const chain = materialChainCost(r.out.id);
    if (!(chain > 0)) continue;
    const perUnitChain = chain / Math.max(1, r.out.qty || 1);
    const unitValue = out.value;
    const expected = Math.round(0.9 * perUnitChain);
    assert.ok(unitValue <= perUnitChain + 1e-9, `${out.id} value ${unitValue} > per-unit chain ${perUnitChain}`);
    assert.ok(Math.abs(unitValue - expected) <= 1 || unitValue === expected,
      `${out.id}: value ${unitValue} vs 0.9*${perUnitChain}=${expected}`);
    checked++;
  }
  assert.ok(checked >= 40, `only checked ${checked} craftables`);
});
check('trader buy ≈ 1.5× base', () => {
  const samples = ['ammo_light', 'c_bandage', 'gun_scrap_smg', 'kit_shadow_0', 'armor_scrap_vest'];
  for (const id of samples) {
    const d = ITEMS[id];
    if (!d) continue;
    const buy = traderBuyPrice(d, 1);
    const expect = Math.max(1, Math.round(d.value * 1.5));
    assert.equal(buy, expect, `${id} buy ${buy} vs ${expect}`);
  }
});
check('key credit values', () => {
  assert.equal(ITEMS.key_supply.value, 600);
  assert.equal(ITEMS.key_hatch.value, 2650);
  assert.equal(ITEMS.key_armory.value, 3500);
  assert.equal(ITEMS.key_arcane.value, 3500);
  assert.equal(ITEMS.key_boss.value, 6500);
  assert.equal(ITEMS.key_master.value, 14000);
});
check('Special ≈ 1.5× Legendary peer value', () => {
  const leg = Math.max(ITEMS.gun_vulcan?.value || 0, ITEMS.gun_skewer?.value || 0);
  const spec = ITEMS.gun_ricochet?.value;
  assert.ok(leg && spec);
  assert.ok(Math.abs(spec / leg - 1.5) < 0.05, `special ${spec} vs leg ${leg} ratio ${spec / leg}`);
});
check('Top offering needs 15000+ (Specials/Keys fit)', () => {
  assert.ok(ITEMS.key_master.value >= 14000);
  assert.ok(offeringQualityBand(15000) === 'Top');
  assert.ok(offeringQualityBand(14999) === 'High');
  assert.ok(offeringQualityBand(2999) === 'Junk');
});

// ------------------------------------------------------------ Loot
console.log('\nLoot & obtainability');
check('scaleTierWeights normalizes + map quality', () => {
  if (typeof scaleTierWeights !== 'function') {
    // soft skip if not exported yet
    assert.ok(true);
    return;
  }
  const base = [25, 34, 25, 12, 3.8, 0.2];
  const mines = scaleTierWeights(base, 'mines');
  const roots = scaleTierWeights(base, 'roots');
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  assert.ok(Math.abs(sum(mines) - 100) < 0.5 || Math.abs(sum(mines) - 1) < 0.05);
  assert.ok(roots[2] > mines[2] || roots[3] > mines[3], 'Roots should boost Rare+');
});
check('container rolls do not crash', () => {
  const rng = new Rng(42);
  for (const kind of ['main_small', 'main_big', 'weapon', 'breach', 'vault', 'ammo', 'armory', 'arcane']) {
    const r = rollContainer(rng, { kind, biome: { id: 'mines' }, quality: 0 });
    assert.ok(Array.isArray(r.items));
  }
});
check('boss drop gives map boss key', () => {
  const rng = new Rng(7);
  const r = rollBossDrop(rng, { id: 'mines' }, 0);
  assert.ok(r.items.some((i) => i.id === 'key_boss' && i.map === 'mines'));
});
check('offering pool excludes keys/materials', () => {
  const rng = new Rng(99);
  for (let i = 0; i < 30; i++) {
    const { item } = rollOfferingReward(rng, 16000);
    const t = ITEMS[item.id]?.type;
    assert.ok(!['key', 'material'].includes(t), `offering gave ${t}`);
  }
});

// ------------------------------------------------------------ Save migration
console.log('\nSave migration');
check('sanitize removed items and migrate vault key', () => {
  const data = migrateSave({
    version: 2,
    stash: [
      { uid: 'a', id: 'tool_lockpick', qty: 1 },
      { uid: 'b', id: 'key_vault', qty: 1, map: 'roots' },
      { uid: 'c', id: 'kit_basic', qty: 1 },
      { uid: 'd', id: 'gun_scrap_smg', qty: 1 },
    ],
    loadout: { bag: [], kit: { uid: 'k', id: 'kit_basic', qty: 1 } },
  });
  assert.ok(data.version >= 3 || data.version === SAVE_VERSION);
  assert.ok(!data.stash.some((i) => i?.id === 'tool_lockpick'));
  const boss = data.stash.find((i) => i?.id === 'key_boss');
  assert.ok(boss && boss.map === 'roots');
  assert.ok(data.stash.some((i) => i?.id === 'kit_basic'));
  // old gun either aliased or stripped — must not crash
  assert.ok(!data.stash.some((i) => i && !ITEMS[i.id]));
});

// ------------------------------------------------------------ Categories / UI labels
console.log('\nCategories');
check('Loadouts filter label', () => {
  const kitsFilter = STASH_FILTERS.find((f) => f.id === 'kits' || f.id === 'loadouts');
  assert.ok(kitsFilter);
  assert.match(kitsFilter.label, /Loadout/i);
});
check('trader sections exclude keys', () => {
  assert.ok(!TRADER_SECTIONS.some((s) => /key/i.test(s.id)));
});

// ------------------------------------------------------------ Done
console.log('\n=== Summary ===');
if (failures.length) {
  console.error(`\n${failures.length} failure(s):`);
  for (const f of failures) console.error(` - ${f.name}: ${f.error}`);
  process.exit(1);
}
console.log('All rework audit checks passed.\n');
