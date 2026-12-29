/**
 * Roster-count audit for the Item & Weapon Rework.
 *
 * Asserts exact locked counts from the spec once items.js lands:
 *   16 guns, 18 magic, 66 gun attachments, 38 runes, 33 loadouts,
 *   12 shields, 16 consumables (incl. 4 hideout workbench), Spike Trap, 6 ammo, 6 keys, 24 materials,
 *   2 drones + 6 modules + 8 chassis attachments + 9 module attachments,
 *   crowbar-only melee, removed tools gone.
 *
 * Run: node scripts/test-rework-roster.mjs
 */
import './stub-location.mjs';
import assert from 'node:assert/strict';

const itemsMod = await import('../src/data/items.js');
const {
  ITEMS, allItemsOfType, CROWBAR_ID,
} = itemsMod;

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

function ofType(type) {
  if (typeof allItemsOfType === 'function') return allItemsOfType(type);
  return Object.values(ITEMS || {}).filter((d) => d.type === type);
}

function waitingOnRework() {
  const reasons = [];
  if (!ITEMS || typeof ITEMS !== 'object') reasons.push('ITEMS missing');
  if (!ITEMS?.gun_scrap_smg) reasons.push('rework gun ids (gun_scrap_smg) not present');
  if (!ITEMS?.mat_alloy) reasons.push('rework materials not present');
  if (!ITEMS?.ammo_heavy) reasons.push('ammo_heavy missing');
  return reasons;
}

const pending = waitingOnRework();
if (pending.length) {
  console.error('\n=== Rework roster test: waiting on items.js ===');
  for (const r of pending) console.error(`  - ${r}`);
  console.error('Coordinator items.js has not landed yet.\n');
  process.exit(1);
}

const guns = ofType('gun');
const magic = ofType('magic');
const mods = ofType('mod').filter((d) => d.modType !== 'toolmod' && !String(d.id).startsWith('drone_'));
const runes = ofType('rune');
const kits = ofType('kit');
const shields = ofType('shield');
const consumables = ofType('consumable');
const tools = ofType('tool');
const ammo = ofType('ammo');
const keys = ofType('key');
const materials = ofType('material');
const drones = ofType('drone');
const droneMods = ofType('drone_module');
const droneAtt = ofType('drone_attach');
const droneMatt = ofType('drone_mod_attach');
const melee = ofType('melee');

console.log('\n=== Rework roster ===\n');
console.log('Counts:', {
  guns: guns.length,
  magic: magic.length,
  mods: mods.length,
  runes: runes.length,
  loadouts: kits.length,
  shields: shields.length,
  consumables: consumables.length,
  tools: tools.length,
  ammo: ammo.length,
  keys: keys.length,
  materials: materials.length,
  drones: drones.length,
  droneModules: droneMods.length,
  droneAttach: droneAtt.length,
  droneModAttach: droneMatt.length,
  melee: melee.length,
});

check('34 weapons: 16 guns + 18 magic', () => {
  assert.equal(guns.length, 16, `guns=${guns.length}`);
  assert.equal(magic.length, 18, `magic=${magic.length}`);
});

check('guns by tier: 3/3/3/3/2/2', () => {
  const by = { common: 0, uncommon: 0, rare: 0, epic: 0, legendary: 0, special: 0 };
  for (const g of guns) by[g.tier] = (by[g.tier] || 0) + 1;
  assert.deepEqual(by, { common: 3, uncommon: 3, rare: 3, epic: 3, legendary: 2, special: 2 });
});

check('magic by tier: 3 per tier including Special', () => {
  const by = { common: 0, uncommon: 0, rare: 0, epic: 0, legendary: 0, special: 0 };
  for (const m of magic) by[m.tier] = (by[m.tier] || 0) + 1;
  assert.deepEqual(by, { common: 3, uncommon: 3, rare: 3, epic: 3, legendary: 3, special: 3 });
});

check('66 gun attachments (62 regular + 4 Special)', () => {
  const specialMods = mods.filter((m) => m.tier === 'special');
  assert.equal(mods.length, 66, `mods=${mods.length} ids=${mods.map((m) => m.id).join(',')}`);
  assert.equal(specialMods.length, 4, `special mods=${specialMods.length}`);
  const names = specialMods.map((m) => m.name).sort();
  assert.deepEqual(names, ['Arcane Barrel', 'Mana-Siphon Mag', 'Phase Stock', 'Runic Grip']);
});

check('38 magic runes (24 core + 4 chase + 10 tradeoff)', () => {
  assert.equal(runes.length, 38, `runes=${runes.length}`);
});

check('loadouts: Free + 6 archetypes × 5 + 2 Special = 33', () => {
  assert.ok(ITEMS.kit_basic, 'kit_basic Free Loadout');
  assert.equal(ITEMS.kit_basic.name, 'Free Loadout');
  assert.equal(kits.length, 33, `loadouts=${kits.length}`);
  for (const arch of ['shadow', 'heavy', 'arcane', 'scout', 'medic', 'gunner']) {
    for (let i = 0; i < 5; i++) {
      assert.ok(ITEMS[`kit_${arch}_${i}`], `missing kit_${arch}_${i}`);
    }
  }
  assert.ok(ITEMS.kit_phantom, 'Phantom Loadout');
  assert.ok(ITEMS.kit_archmage, 'Archmage Loadout');
  assert.equal(ITEMS.kit_phantom.tier, 'special');
  assert.equal(ITEMS.kit_archmage.tier, 'special');
});

check('armor: 51 pieces + 18 gems; shields removed', () => {
  assert.equal(shields.length, 0, `shields=${shields.length}`);
  assert.equal(ofType('armor').length, 51, `armor=${ofType('armor').length}`);
  assert.equal(ofType('gem').length, 18, `gems=${ofType('gem').length}`);
  assert.ok(!ITEMS.c_cell_s && !ITEMS.c_cell_l, 'shield cells removed');
});

check('16 consumables (4 workbench hideout) + Spike Trap; removed tools gone', () => {
  assert.equal(consumables.length, 16, `consumables=${consumables.length}`);
  for (const id of ['c_field_dressing', 'c_restorative_tonic', 'c_emergency_kit', 'c_scouts_elixir']) {
    assert.ok(ITEMS[id]?.hideoutOnly, `missing workbench consumable ${id}`);
  }
  assert.ok(ITEMS.tool_trap, 'Spike Trap');
  assert.equal(ITEMS.tool_trap.charges, 3);
  for (const id of ['tool_lockpick', 'tool_lockpick_2', 'tool_torch', 'tool_torch_2', 'tool_rope']) {
    assert.ok(!ITEMS[id], `removed ${id} still present`);
  }
});

check('6 ammo types including Heavy Ammo', () => {
  assert.equal(ammo.length, 6, `ammo=${ammo.length}`);
  for (const id of ['ammo_light', 'ammo_shell', 'ammo_rifle', 'ammo_heavy', 'ammo_fuel', 'ammo_grenade']) {
    assert.ok(ITEMS[id], `missing ${id}`);
  }
  assert.equal(ITEMS.ammo_heavy.tier, 'uncommon');
  assert.equal(ITEMS.ammo_light.stack, 120);
  assert.equal(ITEMS.ammo_shell.stack, 40);
  assert.equal(ITEMS.ammo_rifle.stack, 90);
  assert.equal(ITEMS.ammo_heavy.stack, 30);
  assert.equal(ITEMS.ammo_fuel.stack, 200);
  assert.equal(ITEMS.ammo_grenade.stack, 12);
});

check('6 keys; Vault Key removed', () => {
  assert.equal(keys.length, 6, `keys=${keys.length}`);
  assert.ok(!ITEMS.key_vault, 'key_vault should be gone');
  for (const id of ['key_supply', 'key_hatch', 'key_armory', 'key_arcane', 'key_boss', 'key_master']) {
    assert.ok(ITEMS[id], `missing ${id}`);
  }
  assert.equal(ITEMS.key_supply.stack, 3);
  assert.equal(ITEMS.key_hatch.stack, 3);
  assert.equal(ITEMS.key_armory.stack, 1);
  assert.equal(ITEMS.key_arcane.stack, 1);
  assert.equal(ITEMS.key_boss.stack, 1);
  assert.equal(ITEMS.key_master.stack, 1);
  assert.equal(ITEMS.key_master.uses ?? ITEMS.key_master.charges, 3);
});

check('24 materials with exact stack sizes and credit values', () => {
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
    assert.equal(ITEMS[id].type, 'material', `${id} type`);
  }
});

function droneFamilyKey(d) {
  const name = String(d.name || d.id).replace(/\s+II$/i, '').replace(/_(\d+)$/, '');
  // Armor pass renamed Capacitor Bank II → Servo Matrix; still one Bulwark family.
  return name === 'Servo Matrix' ? 'Reinforced Chassis' : name;
}

check('drones: 2 chassis + 6 modules + 8 attach families + 9 mod-attach families', () => {
  assert.equal(drones.length, 2, `drones=${drones.length}`);
  assert.equal(droneMods.length, 6, `drone modules=${droneMods.length}`);
  const attFamilies = new Set(droneAtt.map(droneFamilyKey));
  const mattFamilies = new Set(droneMatt.map(droneFamilyKey));
  assert.equal(attFamilies.size, 8, `drone attach families=${attFamilies.size} items=${droneAtt.length} (${[...attFamilies]})`);
  assert.equal(mattFamilies.size, 9, `drone mod-attach families=${mattFamilies.size} items=${droneMatt.length} (${[...mattFamilies]})`);
  assert.ok(droneAtt.length >= 8, `drone attach items=${droneAtt.length}`);
  assert.ok(droneMatt.length >= 9, `drone mod-attach items=${droneMatt.length}`);
  const epic = drones.find((d) => d.tier === 'epic') || ITEMS.drone_epic;
  const leg = drones.find((d) => d.tier === 'legendary') || ITEMS.drone_legendary;
  assert.ok(epic && leg, 'Epic and Legendary drones');
  assert.equal(epic.moduleSlots, 1, 'Epic Drone module slots');
  assert.equal(epic.attachSlots, 1, 'Epic Drone attachment slots');
  assert.equal(leg.moduleSlots, 2, 'Legendary Drone module slots');
  assert.equal(leg.attachSlots, 2, 'Legendary Drone attachment slots');
});

check('crowbar is the only melee item', () => {
  assert.equal(melee.length, 1, `melee=${melee.length}`);
  assert.equal(melee[0].id, CROWBAR_ID || 'melee_crowbar');
  for (const id of ['melee_pickaxe', 'melee_machete', 'melee_hammer', 'melee_voidblade']) {
    assert.ok(!ITEMS[id], `loot melee ${id} should be gone`);
  }
});

check('named roster weapons exist', () => {
  const gunIds = [
    'gun_scrap_smg', 'gun_rusty_carbine', 'gun_iron_slugger',
    'gun_service_pistol', 'gun_repulsor', 'gun_trench_smg',
    'gun_twin_fang', 'gun_tri_shot', 'gun_vanguard',
    'gun_inferno', 'gun_riot', 'gun_thumper',
    'gun_vulcan', 'gun_skewer',
    'gun_ricochet', 'gun_harpoon',
  ];
  const magicIds = [
    'magic_firebolt', 'magic_gust', 'magic_bog',
    'magic_fireball', 'magic_arc_bolt', 'magic_aegis',
    'magic_mire', 'magic_jolt', 'magic_shatter',
    'magic_siphon', 'magic_seeker', 'magic_nova',
    'magic_chain', 'magic_chrono', 'magic_veil',
    'magic_quake', 'magic_charm', 'magic_dash',
  ];
  // Accept either the canonical id or a same-named item if the coordinator
  // chose a slightly different slug, as long as counts already matched.
  const missingGuns = gunIds.filter((id) => !ITEMS[id]);
  const missingMagic = magicIds.filter((id) => !ITEMS[id]);
  if (missingGuns.length || missingMagic.length) {
    const gunNames = new Set(guns.map((g) => g.name));
    const magicNames = new Set(magic.map((m) => m.name));
    const needGuns = [
      'Scrap SMG', 'Rusty Carbine', 'Iron Slugger', 'Service Pistol', 'Repulsor Shotgun',
      'Trench SMG', 'Twin Fang Pistols', 'Tri-Shot Rifle', 'Vanguard Rifle', 'Inferno Torch',
      'Riot Sweeper', 'Thumper Launcher', 'Vulcan Minigun', 'Skewer Railgun',
      'Ricochet Rifle', 'Harpoon Grapple',
    ];
    const needMagic = [
      'Firebolt', 'Gust Wand', 'Bog Hex', 'Fireball', 'Arc Bolt', 'Aegis Wall',
      'Mire Cloud', 'Jolt Spark', 'Shatter Ward', 'Siphon Tome', 'Seeker Staff',
      'Nova Pulse', 'Chain Lightning', 'Chrono Field', 'Veil of Shadows',
      'Quake', 'Charm', 'Dash Trail',
    ];
    for (const n of needGuns) assert.ok(gunNames.has(n), `missing gun named ${n}`);
    for (const n of needMagic) assert.ok(magicNames.has(n), `missing spell named ${n}`);
  }
});

check('heavy guns use heavy ammo; Twin Fang has L/R slots', () => {
  const byName = Object.fromEntries([...guns].map((g) => [g.name, g]));
  assert.equal(byName['Iron Slugger']?.stats?.ammo, 'heavy');
  assert.equal(byName['Skewer Railgun']?.stats?.ammo, 'heavy');
  assert.equal(byName['Harpoon Grapple']?.stats?.ammo, 'heavy');
  assert.ok(!byName['Iron Slugger'].slots.includes('magazine'));
  assert.ok(!byName['Skewer Railgun'].slots.includes('magazine'));
  assert.deepEqual(byName['Harpoon Grapple'].slots, ['barrel', 'stock', 'grip']);
  const twin = byName['Twin Fang Pistols'];
  assert.ok(twin, 'Twin Fang Pistols');
  for (const slot of ['barrel_l', 'magazine_l', 'grip_l', 'barrel_r', 'magazine_r', 'grip_r']) {
    assert.ok(twin.slots.includes(slot), `Twin Fang missing ${slot}`);
  }
});

check('magic runeSlots by tier C1 U2 R2 E3 L3 S4', () => {
  const expect = { common: 1, uncommon: 2, rare: 2, epic: 3, legendary: 3, special: 4 };
  for (const m of magic) {
    assert.equal(m.runeSlots, expect[m.tier], `${m.id} runeSlots`);
  }
});

console.log('\n=== Summary ===');
if (failures.length) {
  console.error(`\n${failures.length} failure(s):`);
  for (const f of failures) console.error(` - ${f.name}: ${f.error}`);
  process.exit(1);
}
console.log('All rework roster checks passed.\n');
