/**
 * Phase 5 PR4 — SAVE_VERSION 5 → 6 world reset migration.
 */
import './stub-location.mjs';
import assert from 'node:assert/strict';

if (typeof globalThis.localStorage === 'undefined') {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
}

const { SAVE_VERSION, migrateSave } = await import('../src/systems/save.js');
const { STORY_TRACKS, STORY_QUESTS } = await import('../src/data/questChains.js');
const { LORE } = await import('../src/data/lore.js');

console.log('test-world-reset-migration…');
assert.equal(SAVE_VERSION, 6);

const fixture = {
  version: 5,
  name: 'Crawler',
  nameSet: true,
  credits: 4242,
  xp: 777,
  level: 12,
  attrPoints: 3,
  attrNodes: ['core', 'combat_weapon_damage_1'],
  skillTreeVer: 3,
  abilityLoadout: ['act_dash', null, null],
  keystoneToggles: { ks_example: true },
  stash: [
    { uid: 's1', id: 'gun_scrap_smg', qty: 1 },
    { uid: 's2', id: 'armor_scrap_vest', qty: 1, sockets: [null, null] },
    { uid: 's3', id: 'gem_ruby_fine', qty: 2 },
  ],
  stashUpgrades: 2,
  loadoutPresets: [{ name: 'Gunner', slots: {} }],
  loadout: {
    bag: [{ uid: 'b1', id: 'c_bandage', qty: 3 }],
    weapon1: { uid: 'w1', id: 'gun_scrap_smg', qty: 1 },
    weapon2: null, weapon3: null,
    kit: null,
    helmet: { uid: 'h1', id: 'armor_scrap_helmet', qty: 1, sockets: [null] },
    vest: { uid: 'v1', id: 'armor_scrap_vest', qty: 1, sockets: ['gem_ruby_flawed', null] },
    boots: null,
    quick1: null, quick2: null, quick3: null, quick4: null, quick5: null,
    quick6: null, quick7: null, quick8: null, quick9: null,
    safe1: { uid: 'sf1', id: 'key_boss', qty: 1, map: 'mines' },
    safe2: null, safe3: null,
  },
  unlockedBlueprints: ['r_gun_smg', 'r_gem_ruby_fine'],
  lore: Array.from({ length: 24 }, (_, i) => `l${String(i + 1).padStart(2, '0')}`),
  questProgress: {
    mines_1: 5,
    roots_2: 2,
    tombs_3: 1,
    daily_kept: 1,
  },
  questClaimed: ['mines_1', 'roots_1'],
  dailyDay: 20001,
  dailyContracts: [
    { id: 'daily_kills_6', progress: 3, target: 6, claimed: false },
  ],
  selectedMap: 'tombs',
  selectedTier: 'hardened',
  selectedMutators: [],
  raidTiers: { mines: 2, roots: 1, tombs: 1 },
  bestScores: {
    'mines:standard': 1200,
    'roots:hardened': 800,
    'tombs:nightmare': 500,
  },
  stats: { raids: 40, extractions: 20, deaths: 20, kills: 400, bossKills: 5, creditsEarned: 9000 },
  settings: { sound: true, shake: true },
};

const data = JSON.parse(JSON.stringify(fixture));
migrateSave(data);

assert.equal(data.version, 6);
assert.equal(data.credits, 4242, 'credits preserved');
assert.equal(data.xp, 777, 'xp preserved');
assert.equal(data.level, 12, 'level preserved');
assert.equal(data.attrPoints, 3);
assert.deepEqual(data.attrNodes, ['core', 'combat_weapon_damage_1']);
assert.deepEqual(data.abilityLoadout, ['act_dash', null, null]);
assert.equal(data.stashUpgrades, 2);
assert.equal(data.loadoutPresets.length, 1);
assert.ok(data.stash.some((i) => i.id === 'gun_scrap_smg'));
assert.ok(data.stash.some((i) => i.id === 'gem_ruby_fine'));
assert.ok(data.loadout.vest, 'vest armor preserved');
assert.ok(Array.isArray(data.loadout.vest.sockets), 'vest sockets preserved');
assert.ok(data.stash.some((i) => i.id === 'gem_ruby_fine') || data.loadout.vest.sockets?.some((g) => g && g.includes('gem_')), 'gem progression preserved');
assert.deepEqual(data.unlockedBlueprints.sort(), ['r_gem_ruby_fine', 'r_gun_smg']);

assert.equal(data.selectedMap, 'catacombs', 'tombs → catacombs');
assert.deepEqual(data.raidTiers, { foundry: 2, conservatory: 1, catacombs: 1 });
assert.equal(data.raidTiers.observatory, undefined, 'observatory starts Standard');
assert.equal(data.bestScores['foundry:standard'], 1200);
assert.equal(data.bestScores['conservatory:hardened'], 800);
assert.equal(data.bestScores['catacombs:nightmare'], 500);

assert.equal(data.questProgress.mines_1, undefined);
assert.equal(data.questProgress.roots_2, undefined);
assert.equal(data.questProgress.tombs_3, undefined);
assert.equal(data.questProgress.daily_kept, 1, 'non-legacy progress kept');
assert.ok(!data.questClaimed.includes('mines_1'));
assert.ok(!data.questClaimed.includes('roots_1'));
assert.equal(data.dailyContracts[0].id, 'daily_kills_6', 'daily contracts preserved');
assert.equal(data.dailyContracts[0].progress, 3);

assert.ok(data.lore.every((id) => !/^l\d\d$/.test(id)), 'legacy lore purged');
assert.equal(data.lore.length, 0, 'new pages start undiscovered');

// New world content present
assert.deepEqual(STORY_TRACKS, ['foundry', 'conservatory', 'catacombs', 'observatory']);
assert.equal(STORY_QUESTS.length, 20);
assert.equal(LORE.length, 24);
assert.ok(LORE.every((l) => /^(f|c|k|o)\d\d$/.test(l.id)));
assert.ok(!LORE.some((l) => /^l\d\d$/.test(l.id)));

// Idempotent on already-v6
const again = JSON.parse(JSON.stringify(data));
migrateSave(again);
assert.equal(again.version, 6);
assert.equal(again.credits, 4242);
assert.equal(again.selectedMap, 'catacombs');

console.log('test-world-reset-migration: ALL CHECKS PASSED');
