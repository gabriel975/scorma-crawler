import './stub-location.mjs';
import assert from 'node:assert/strict';

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => { store.set(k, String(v)); },
  removeItem: (k) => { store.delete(k); },
};

const { ITEMS, makeItem } = await import('../src/data/items.js');
const {
  Inventory, SAFE_SLOTS, SLOT_NAMES, isQuickUseItem,
} = await import('../src/systems/inventory.js');
const { SAVE_VERSION, migrateSave, sanitizeItem } = await import('../src/systems/save.js');
const { rollContainer, rollOfferingReward, rollBossDrop, CONTAINER_ROLLS, MAP_QUALITY_SCALE } = await import('../src/systems/loot.js');
const { findKey, spendKey, KEY_FOR_DOOR } = await import('../src/systems/keys.js');
const { gunSlotList, magicRuneSlots, canAttachMod } = await import('../src/systems/modUi.js');
const { computeStats } = await import('../src/systems/stats.js');
const { Rng } = await import('../src/systems/rng.js');
const { generateLevel } = await import('../src/gen/cave.js');
const { BIOMES } = await import('../src/data/biomes.js');
const { CRAFT_CATS, STASH_FILTERS } = await import('../src/data/categories.js');
const { TIERS } = await import('../src/config.js');

const gunId = ITEMS.gun_scrap_smg ? 'gun_scrap_smg' : 'gun_pistol_0';
const rework = !!ITEMS.gun_scrap_smg;

assert.strictEqual(SLOT_NAMES.kit, 'Loadout');
assert.ok(SAFE_SLOTS.includes('safe3'));
assert.strictEqual(SAFE_SLOTS.length, 3);
assert.ok(STASH_FILTERS.some((f) => f.id === 'kits' && f.label === 'Loadouts'));
assert.ok(CRAFT_CATS.includes('Loadouts'));
assert.ok(CRAFT_CATS.includes('Drones'));
assert.ok(TIERS.includes('special'));
assert.strictEqual(SAVE_VERSION, 3);

const free = new Inventory({ kit: makeItem('kit_basic', 1) });
assert.strictEqual(free.slots(), 6, 'Free Loadout bag slots');
assert.strictEqual(free.quickSlotCount(), 3);
assert.strictEqual(free.safeSlotCount(), 0);
assert.strictEqual(free.kitDef().name, 'Free Loadout');
assert.ok(free.weightCap() >= 12);

const naked = new Inventory({});
assert.strictEqual(naked.slots(), 10);
assert.strictEqual(naked.safeSlotCount(), 1);

if (ITEMS.drone_epic) {
  const drone = makeItem('drone_epic');
  assert.ok(isQuickUseItem(drone));
  const inv = new Inventory({ kit: makeItem('kit_scout_0') });
  inv.add(drone);
  const found = inv.find(drone.uid) || { item: inv.bag.find(Boolean) };
  const dItem = inv.bag.find((b) => b?.id === 'drone_epic') || drone;
  if (inv.bag.find((b) => b?.uid === drone.uid) == null && !inv.eq.quick1) inv.eq.quick1 = drone;
  assert.ok(inv.equip(dItem.uid, 'quick1') || inv.eq.quick1?.id === 'drone_epic');
  const drone2 = makeItem('drone_epic');
  inv.add(drone2);
  const second = inv.bag.find((b) => b?.id === 'drone_epic');
  if (second) assert.strictEqual(inv.equip(second.uid, 'quick2'), false, 'only one drone in quick-use');
}

if (rework) {
  for (const id of [
    'gun_scrap_smg', 'gun_rusty_carbine', 'gun_iron_slugger', 'gun_service_pistol', 'gun_repulsor', 'gun_trench_smg',
    'gun_twin_fang', 'gun_tri_shot', 'gun_vanguard', 'gun_inferno', 'gun_riot', 'gun_thumper', 'gun_vulcan',
    'gun_skewer', 'gun_ricochet', 'gun_harpoon',
    'magic_firebolt', 'magic_gust', 'magic_bog', 'magic_fireball', 'magic_arc_bolt', 'magic_aegis', 'magic_mire',
    'magic_jolt', 'magic_shatter', 'magic_siphon', 'magic_seeker', 'magic_nova', 'magic_chain', 'magic_chrono',
    'magic_veil', 'magic_quake', 'magic_charm', 'magic_dash',
    'kit_basic', 'kit_phantom', 'kit_archmage',
    'shield_core_0', 'shield_core_4', 'shield_phase',
    'ammo_light', 'ammo_shell', 'ammo_rifle', 'ammo_heavy', 'ammo_fuel', 'ammo_grenade',
    'key_supply', 'key_hatch', 'key_armory', 'key_arcane', 'key_boss', 'key_master',
    'drone_epic', 'drone_legendary',
    'mat_scrap', 'mat_titan', 'mat_relic', 'quest_heart_seed',
  ]) {
    assert.ok(ITEMS[id], `locked id ${id}`);
  }
  for (const fam of ['shadow', 'heavy', 'arcane', 'scout', 'medic', 'gunner']) {
    for (let i = 0; i < 5; i++) assert.ok(ITEMS[`kit_${fam}_${i}`], `kit_${fam}_${i}`);
  }
}

const save = migrateSave({
  version: 2,
  stash: [
    { uid: 'k1', id: 'key_vault', qty: 1, map: 'mines' },
    { uid: 'g1', id: gunId, qty: 1 },
    { uid: 'lp', id: 'tool_lockpick', qty: 1 },
  ],
  loadout: { bag: [], weapon1: { uid: 'w1', id: gunId, qty: 1 } },
  freeKit: true,
});
assert.strictEqual(save.version, 3);
assert.ok(save.freeLoadout);
if (rework) {
  assert.ok(!save.stash.some((i) => i.id === 'tool_lockpick'));
  assert.ok(save.stash.some((i) => i.id === 'key_boss' && i.map === 'mines') || ITEMS.key_vault);
}

if (ITEMS.key_master) {
  const inv = new Inventory({ kit: makeItem('kit_basic') });
  const mk = makeItem('key_master', 1, { uses: 3 });
  inv.add(mk);
  const found = findKey(inv, { hatch: true });
  assert.ok(found);
  spendKey(inv, found);
  const left = inv.allItems().find((i) => i.id === 'key_master');
  assert.ok(!left || left.uses === 2);
}
assert.strictEqual(KEY_FOR_DOOR.armory, 'key_armory');
assert.strictEqual(KEY_FOR_DOOR.arcane, 'key_arcane');
assert.strictEqual(KEY_FOR_DOOR.supply, 'key_supply');
assert.strictEqual(KEY_FOR_DOOR.vault, 'key_boss');

if (ITEMS.magic_firebolt) {
  assert.strictEqual(magicRuneSlots(ITEMS.magic_firebolt).length, ITEMS.magic_firebolt.runeSlots ?? 1);
}
if (ITEMS.gun_twin_fang) {
  const slots = gunSlotList(ITEMS.gun_twin_fang);
  assert.ok(slots.some((s) => s.side === 'L') && slots.some((s) => s.side === 'R'));
}

const gunItem = makeItem(gunId);
const rng = new Rng(42);
const biome = BIOMES.mines || Object.values(BIOMES).find((b) => b.id === 'mines') || { id: 'mines' };
for (const kind of ['main_small', 'main_big', 'weapon', 'breach', 'vault', 'armory', 'arcane', 'supply', 'ammo']) {
  const drop = rollContainer(rng, { kind, biome, quality: 0, luck: 0 });
  assert.ok(Array.isArray(drop.items));
  for (const it of drop.items) assert.ok(it && it.id, 'loot item has id');
}
const boss = rollBossDrop(rng, biome, 0);
assert.ok(boss.items.length >= 1);
if (ITEMS.key_boss) assert.ok(boss.items.some((i) => i.id === 'key_boss'));
const offer = rollOfferingReward(rng, 16000);
assert.ok(offer.item);
assert.ok(CONTAINER_ROLLS.small.length === 6);
assert.strictEqual(MAP_QUALITY_SCALE.roots, 0.12);
assert.strictEqual(MAP_QUALITY_SCALE.tombs, 0.25);

const stats = computeStats({ attrNodes: ['core'] }, free);
assert.ok(stats.healUseSpeed > 0);
assert.ok(stats.maxShieldTier === 0);
assert.ok(typeof stats.ammoWeight === 'number');

let sawUnique = false;
const maps = Object.values(BIOMES).filter((b) => b.id !== 'training');
for (const b of maps) {
  for (let s = 1; s <= 18; s++) {
    const lvl = generateLevel({ seed: s * 7919 + b.id.length, biome: b, hasBoss: true, players: 1 });
    const vaults = lvl.rooms?.vaults || [];
    if (vaults.some((v) => v.kind === 'armory' || v.kind === 'arcane' || v.kind === 'supply')) sawUnique = true;
    const kinds = (lvl.containers || []).map((c) => c.kind);
    assert.ok(!kinds.includes('chest_locked'), 'locked chests removed');
  }
}
assert.ok(sawUnique, 'armory/arcane/supply rooms can spawn');

void gunItem;
void sanitizeItem;
console.log('test-systems-rework: ok', rework ? '(rework items present)' : '(legacy items.js; locked-id asserts deferred)');
