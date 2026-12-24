/**
 * Gameplay contract tests for the skill tree rework:
 * 79 stats applied, Medic heal speed, Heart Seed drops, abilities, keystone toggles, migration.
 */
import './stub-location.mjs';
import { readStashSource } from './stash-src.mjs';

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => { store.set(k, String(v)); },
  removeItem: (k) => { store.delete(k); },
};

const assert = (await import('assert')).default;
const fs = await import('fs');
const path = await import('path');
const { fileURLToPath } = await import('url');
const {
  NODES, STAT_INFO, ACTIVES, allNodeIds, migrateSkillTree, SKILL_TREE_VER,
} = await import('../src/data/attributes.js');
const { computeStats } = await import('../src/systems/stats.js');
const { ITEMS } = await import('../src/data/items.js');
const { Inventory } = await import('../src/systems/inventory.js');
const { rollContainer } = await import('../src/systems/loot.js');
const { Rng } = await import('../src/systems/rng.js');
const { BIOMES } = await import('../src/data/biomes.js');
const { generateLevel } = await import('../src/gen/cave.js');
const { save } = await import('../src/systems/save.js');
const {
  abilityIdForSlot, tryActivate, ACTIVES: ABILITY_ACTIVES,
} = await import('../src/systems/abilities.js');
const {
  keystoneDamageMul, keystoneOnKill, keystoneTick, isKeystoneEnabled,
} = await import('../src/systems/keystones.js');
const { DEFAULT_BINDS } = await import('../src/systems/keybinds.js');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function nodesForStat(stat) {
  return allNodeIds().filter((id) => NODES[id].stat === stat);
}

const base = computeStats({ attrNodes: ['core'] }, null);
assert.ok(!('toolSpeed' in base) && !('lockpick' in base));
assert.ok(!ITEMS.tool_lockpick);

const fieldFor = {
  dmg: 'dmgMul', reload: 'reloadMul', spread: 'spreadMul', crit: 'crit', critDmg: 'critMul',
  melee: 'meleeMul', meleeSpeed: 'meleeSpeedMul', fireRate: 'fireRateMul', recoil: 'recoilMul',
  magSize: 'magBonus', gunNoise: 'gunNoiseMul', armorPierce: 'armorPierceBonus', gunRange: 'gunRangeMul',
  projSpeed: 'projSpeedMul', knockback: 'knockbackMul', chargeTime: 'chargeTimeMul', breach: 'breachMul',
  breachNoise: 'breachNoiseMul', mana: 'mana', manaRegen: 'manaRegen', cast: 'castMul', spell: 'spellMul',
  cooldown: 'cooldownMul', magicNoise: 'magicNoiseMul', spellCost: 'spellCostMul', spellRange: 'spellRangeMul',
  spellDuration: 'spellDurationMul', spellAoe: 'spellAoeMul', castMove: 'castMoveSpeed', hp: 'hp',
  def: 'def', armorDurability: 'armorDurability', armorWear: 'armorWear',
  fortifiedDef: 'fortifiedDef', breakShock: 'breakShock', phaseStep: 'phaseStep',
  repairCost: 'repairCost', healRecv: 'healRecvMul', healUse: 'healUseSpeed', bleedOut: 'bleedOutBonus',
  reviveSpeed: 'reviveSpeedMul', reviveHp: 'reviveHpBonus', hazardDmg: 'hazardDmgMul', speed: 'speed',
  stamina: 'stamina', staminaRegen: 'staminaRegen', staminaDelay: 'staminaDelayBonus',
  sprintDrain: 'sprintDrainMul', dodgeCost: 'dodgeCost', dodgeDist: 'dodgeDist', dodgeInvuln: 'dodgeInvulnBonus',
  sprintNoise: 'sprintNoiseMul', walkNoise: 'walkNoiseMul', dodgeNoise: 'dodgeNoiseMul',
  overweight: 'overweightMul', weight: 'weight', slots: 'slots', ammoWeight: 'ammoWeight', luck: 'luck',
  credits: 'creditsMul', materials: 'materialsMul', containerTime: 'containerTimeMul', vision: 'visionMul',
  light: 'lightMul', xp: 'xpMul', extractTimer: 'extractTimerMul', hatchTime: 'hatchTimeBonus',
  extractNoise: 'extractNoiseMul', sellPrice: 'sellPriceBonus', offering: 'offeringMul', droneHp: 'droneHpMul',
  droneRepair: 'droneRepairMul', droneSpeed: 'droneSpeedMul', droneCd: 'droneCdMul', droneRange: 'droneRangeMul',
  turretDmg: 'turretDmgMul', turretAmmo: 'turretAmmoMul', droneEff: 'droneEffMul', collectorSlots: 'collectorSlotsBonus',
};

assert.strictEqual(Object.keys(STAT_INFO).length, 79);
assert.strictEqual(Object.keys(fieldFor).length, 79);
for (const stat of Object.keys(STAT_INFO)) {
  const ids = nodesForStat(stat);
  assert.ok(ids.length > 0, `${stat} has no nodes`);
  const st = computeStats({ attrNodes: ['core', ...ids] }, null);
  const field = fieldFor[stat];
  assert.ok(field in st, `computeStats missing ${field} for ${stat}`);
  assert.notStrictEqual(st[field], base[field], `${stat} did not change ${field}`);
}

// Medic Loadout heal-use speed stacks with the tree and stays above the 0.25 floor.
const medicInv = new Inventory({ kit: { uid: 'k', id: 'kit_medic_4', qty: 1 }, bag: [] });
const medic = computeStats({ attrNodes: ['core'] }, medicInv);
assert.ok(Math.abs(medic.healUseSpeed - 0.75) < 1e-9, `legendary medic healUseSpeed ${medic.healUseSpeed}`);
const medicTree = computeStats({
  attrNodes: ['core', ...nodesForStat('healUse')],
}, medicInv);
assert.ok(medicTree.healUseSpeed < medic.healUseSpeed);
assert.ok(medicTree.healUseSpeed >= 0.25);
const playerSrc = fs.readFileSync(path.join(root, 'src/entities/Player.js'), 'utf8');
assert.ok(playerSrc.includes('u.useTime * (this.stats.healUseSpeed || 1)'), 'Player applies healUseSpeed');
assert.ok(!playerSrc.includes('void this.stats.healUseSpeed'), 'healUseSpeed is no longer discarded');

// XP nodes raise kill XP multiplier.
const xp = computeStats({ attrNodes: ['core', ...nodesForStat('xp')] }, null);
assert.ok(Math.abs(xp.xpMul - 1.2) < 1e-9);
const { readRaidSources } = await import('./readRaidSources.mjs');
const raidSrc = readRaidSources(root);
assert.ok(raidSrc.includes('me.xp += Math.round(xp * me.stats.xpMul)'));

// Heart Seed is no longer quest-gated and drops in Overgrown Roots.
assert.ok(ITEMS.quest_heart_seed);
assert.ok(!ITEMS.quest_heart_seed.questGated);
assert.ok(raidSrc.includes("this.biome?.id === 'roots'"));
assert.ok(raidSrc.includes("quest_heart_seed"));
let rootsSeeds = 0;
let minesSeeds = 0;
for (let i = 0; i < 800; i++) {
  const roots = rollContainer(new Rng(1000 + i), { kind: 'main_big', biome: BIOMES.roots, quality: 1 });
  const mines = rollContainer(new Rng(1000 + i), { kind: 'main_big', biome: BIOMES.mines, quality: 1 });
  if (roots.items.some((it) => it.id === 'quest_heart_seed')) rootsSeeds++;
  if (mines.items.some((it) => it.id === 'quest_heart_seed')) minesSeeds++;
}
assert.ok(rootsSeeds > 0, 'Heart Seed never appeared in Overgrown Roots containers');
assert.strictEqual(minesSeeds, 0, 'Heart Seed should stay a Roots drop');

const rootsLevel = generateLevel({ seed: 42, biome: BIOMES.roots, hasBoss: false, players: 1 });
assert.ok((rootsLevel.enemies || []).some((e) => e.nest), 'roots nests must be flagged for Heart Seed drops');

// Abilities and slots.
assert.strictEqual(Object.keys(ACTIVES).length, 10);
assert.strictEqual(ACTIVES.combat_active_breach_charge.cooldown, 60);
assert.strictEqual(ACTIVES.arcane_active_phase_blink.mana, 15);
assert.strictEqual(ACTIVES.arcane_active_gravity_well.mana, 20);
assert.strictEqual(DEFAULT_BINDS.ability1, 'Z');
assert.strictEqual(DEFAULT_BINDS.ability2, 'X');
assert.strictEqual(DEFAULT_BINDS.ability3, 'C');
assert.strictEqual(Object.keys(ABILITY_ACTIVES).length, 10);

save.data.attrNodes = ['core', 'combat_active_point_blank_blast'];
save.data.abilityLoadout = ['combat_active_point_blank_blast', null, null];
assert.strictEqual(abilityIdForSlot(0), 'combat_active_point_blank_blast');
save.data.abilityLoadout = [null, null, null];
assert.strictEqual(abilityIdForSlot(0), null, 'unequipped slot stays empty');
save.data.attrNodes = ['core'];
save.data.abilityLoadout = ['combat_active_point_blank_blast', null, null];
assert.strictEqual(abilityIdForSlot(0), null, 'locked ability cannot fire');
save.data.abilityLoadout = [null, 'combat_active_point_blank_blast', null];
save.data.attrNodes = ['core', 'combat_active_point_blank_blast'];
assert.strictEqual(abilityIdForSlot(1), null, 'slot 2 stays locked without Slot II');

// Keystone toggles gate effects.
save.data.attrNodes = ['core', 'combat_keystone_executioner', 'surv_keystone_second_wind'];
save.data.keystoneToggles = { combat_keystone_executioner: true, surv_keystone_second_wind: true };
const foe = { hp: 10, maxHp: 100 };
const hunter = { stats: { hp: 100 }, hp: 20, dead: false, downed: false, keystoneState: {}, abilityBuffs: {}, scene: { hud: {}, fx: {} }, heal() {} };
assert.ok(Math.abs(keystoneDamageMul(hunter, foe) - 1.08) < 1e-9);
save.data.keystoneToggles.combat_keystone_executioner = false;
assert.strictEqual(keystoneDamageMul(hunter, foe), 1);
assert.strictEqual(isKeystoneEnabled(save.data, 'combat_keystone_executioner'), false);

save.data.keystoneToggles.surv_keystone_second_wind = false;
hunter.hp = 10;
keystoneTick(hunter, 0.016);
assert.ok(!hunter.keystoneState.secondWindUsed, 'toggled-off Second Wind must not fire');
save.data.keystoneToggles.surv_keystone_second_wind = true;
keystoneTick(hunter, 0.016);
assert.ok(hunter.keystoneState.secondWindUsed, 'Second Wind fires when toggled on');

// Adrenaline Reload respects the toggle and magazine refill.
save.data.attrNodes = ['core', 'combat_keystone_adrenaline_reload'];
save.data.keystoneToggles = { combat_keystone_adrenaline_reload: false };
const gun = { id: 'gun_scrap_smg', mag: 4, _magCap: 20 };
const gunner = {
  weapon: () => gun,
  inv: { takeAmmo: () => 3 },
  keystoneState: {},
  abilityBuffs: {},
  scene: { training: true, hud: {} },
};
keystoneOnKill(gunner, { type: 'drone' });
assert.strictEqual(gun.mag, 4, 'toggled-off Adrenaline Reload must not refill');
save.data.keystoneToggles.combat_keystone_adrenaline_reload = true;
keystoneOnKill(gunner, { type: 'drone' });
assert.ok(gun.mag > 4, 'Adrenaline Reload refills the magazine');

// Old 4-branch saves refund and do not crash.
const legacy = {
  attrPoints: 2,
  attrNodes: ['core', 'agility_1', 'tactics_1', 'arcana_1', 'scavenger_1'],
  skillTreeVer: 2,
  abilityLoadout: ['combat_active_point_blank_blast', null, null],
  keystoneToggles: { combat_keystone_executioner: false },
};
assert.strictEqual(migrateSkillTree(legacy), true);
assert.deepStrictEqual(legacy.attrNodes, ['core']);
assert.strictEqual(legacy.attrPoints, 6);
assert.strictEqual(legacy.skillTreeVer, SKILL_TREE_VER);

// Source wiring for every gameplay stat field.
const wiredSrc = [
  'src/entities/Player.js',
  'src/entities/Drone.js',
  'src/systems/inventory.js',
  'src/systems/keystones.js',
  'src/systems/abilities.js',
].map((f) => fs.readFileSync(path.join(root, f), 'utf8')).join('\n')
  + '\n' + readStashSource(root) + '\n' + raidSrc;
for (const field of Object.values(fieldFor)) {
  const needle = field === 'mana' || field === 'hp' || field === 'speed' || field === 'stamina' || field === 'weight' || field === 'slots' || field === 'luck' || field === 'crit'
    ? field
    : field;
  assert.ok(wiredSrc.includes(needle), `gameplay source never reads ${field}`);
}

void tryActivate;
console.log('test-skill-tree-gameplay: ok', rootsSeeds, 'roots heart-seed containers');
