/**
 * Legacy v4 save migration → v5 armor system.
 */
import './stub-location.mjs';
import assert from 'node:assert/strict';
import { SAVE_VERSION, sanitizeItem, migrateSave } from '../src/systems/save.js';
import { SHIELD_REFUND, SHIELD_BP_MAP } from '../src/data/armor.js';
import { ITEMS, makeItem } from '../src/data/items.js';

console.log('test-armor-migration…');
assert.equal(SAVE_VERSION, 6);

const raw = {
  version: 4,
  name: 'Migrator',
  credits: 1000,
  xp: 10,
  level: 2,
  attrPoints: 0,
  attrNodes: ['core', 'surv_shield_capacity_1'],
  skillTreeVer: 3,
  abilityLoadout: [null, null, null],
  keystoneToggles: {},
  stash: [
    { uid: 's1', id: 'shield_core_1', qty: 1 },
    { uid: 'c1', id: 'c_cell_s', qty: 3 },
    { uid: 'g1', id: 'gun_scrap_smg', qty: 1 },
  ],
  loadout: {
    bag: [{ uid: 'b1', id: 'c_cell_l', qty: 1 }],
    weapon1: { uid: 'w1', id: 'gun_scrap_smg', qty: 1 },
    weapon2: null, weapon3: null,
    kit: { uid: 'k1', id: 'kit_basic', qty: 1 },
    shield: { uid: 'sh1', id: 'shield_core_0', qty: 1, charge: 20 },
    quick1: null, quick2: null, quick3: null, quick4: null, quick5: null,
    quick6: null, quick7: null, quick8: null, quick9: null,
    safe1: null, safe2: null, safe3: null,
  },
  unlockedBlueprints: ['r_shield_core_3', 'r_shield_aegis_1', 'r_gun_smg'],
  traderStock: [{ id: 'shield_core_0', qty: 1 }, { id: 'c_cell_s', qty: 2 }],
  freeKit: false,
  freeLoadout: false,
  stats: { raids: 1, extractions: 0, deaths: 0, kills: 0, bossKills: 0, creditsEarned: 0 },
  settings: { sound: false, shake: false },
};

const expectedRefund =
  SHIELD_REFUND.shield_core_1 +
  SHIELD_REFUND.c_cell_s * 3 +
  SHIELD_REFUND.c_cell_l +
  SHIELD_REFUND.shield_core_0;

const d = migrateSave({ ...raw, loadout: { ...raw.loadout, bag: [...raw.loadout.bag] }, stash: raw.stash.map((x) => ({ ...x })), unlockedBlueprints: [...raw.unlockedBlueprints] });

assert.equal(d.version, SAVE_VERSION);
assert.ok(!d.loadout.shield, 'shield slot removed');
assert.equal(d.loadout.helmet?.id, 'armor_scrap_helmet');
assert.equal(d.loadout.vest?.id, 'armor_scrap_vest');
assert.equal(d.loadout.boots?.id, 'armor_scrap_boots');
assert.ok(Array.isArray(d.loadout.helmet.sockets));
assert.equal(d.loadout.helmet.durability, ITEMS.armor_scrap_helmet.durabilityMax);

const all = [
  ...(d.stash || []),
  ...(d.loadout.bag || []).filter(Boolean),
];
for (const s of ['weapon1', 'weapon2', 'weapon3', 'kit', 'helmet', 'vest', 'boots',
  'quick1', 'quick2', 'quick3', 'quick4', 'quick5', 'quick6', 'quick7', 'quick8', 'quick9',
  'safe1', 'safe2', 'safe3']) {
  if (d.loadout[s]) all.push(d.loadout[s]);
}
for (const it of all) {
  assert.ok(!String(it.id || '').startsWith('shield_'), `leftover ${it.id}`);
  assert.ok(it.id !== 'c_cell_s' && it.id !== 'c_cell_l', `leftover cell ${it.id}`);
}

assert.equal(d.credits, 1000 + expectedRefund);

for (const id of SHIELD_BP_MAP.r_shield_core_3) {
  assert.ok(d.unlockedBlueprints.includes(id), `missing bp ${id}`);
}
for (const id of SHIELD_BP_MAP.r_shield_aegis_1) {
  assert.ok(d.unlockedBlueprints.includes(id), `missing bp ${id}`);
}
assert.ok(!d.unlockedBlueprints.includes('r_shield_core_3'));
assert.ok(d.unlockedBlueprints.includes('r_gun_smg'));
assert.ok(d.attrNodes.includes('surv_shield_capacity_1'));
assert.equal(d.traderStock, null);

const arm = makeItem('armor_nightblade_vest');
const clean = sanitizeItem({ ...arm, sockets: ['gem_onyx_fine'] });
assert.equal(clean.sockets.length, 2);
assert.equal(clean.sockets[0], 'gem_onyx_fine');

console.log('test-armor-migration: ok');
