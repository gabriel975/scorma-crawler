import './stub-location.mjs';
import assert from 'assert';
import { ENEMIES, BOSSES, BIOME_ELITES, damageMultiplier } from '../src/data/enemies.js';
import { ITEMS } from '../src/data/items.js';
import { BIOMES } from '../src/data/biomes.js';
import { rollEnemyDrop } from '../src/systems/loot.js';
import { Rng } from '../src/systems/rng.js';
import { resetPathBudget, canSpendPathBudget } from '../src/systems/pathfind.js';
import { SquadCoordinator, updateSquads, getSquadRole } from '../src/systems/squadAI.js';
import { buildWorldSnapshot, applyWorldSnapshot } from '../src/systems/worldSnap.js';
import { generateRoomsLevel } from '../src/gen/rooms.js';
import { resolveGen } from '../src/data/genParams.js';
import { xpForLevel } from '../src/data/attributes.js';
import { RECIPES, recipeRequiresBlueprint } from '../src/data/recipes.js';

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

// 1. Bespoke biome elites, BIOME_ELITES, and shield definitions
for (const id of ['foreman_mech', 'sporeweaver', 'dread_knight', 'rift_sentinel']) {
  const def = ENEMIES[id];
  assert.ok(def, `Missing bespoke elite definition: ${id}`);
  assert.strictEqual(def.elite, true, `${id} must have elite: true`);
  assert.ok(def.hp > 0 && def.xp > 0 && def.dmg > 0, `${id} must have positive stats`);
}
assert.deepStrictEqual(BIOME_ELITES.foundry, ['foreman_mech']);
assert.deepStrictEqual(BIOME_ELITES.conservatory, ['sporeweaver']);
assert.deepStrictEqual(BIOME_ELITES.catacombs, ['dread_knight']);
assert.deepStrictEqual(BIOME_ELITES.observatory, ['rift_sentinel']);
// Legacy aliases
assert.deepStrictEqual(BIOME_ELITES.mines, ['foreman_mech']);
assert.deepStrictEqual(BIOME_ELITES.roots, ['sporeweaver']);
assert.deepStrictEqual(BIOME_ELITES.tombs, ['dread_knight']);

// DEF definitions on armored ENEMIES & BOSSES
for (const [id, minDef] of [
  ['turret', 40],
  ['golem', 60],
  ['cult_gunner', 20],
  ['cult_caster', 25],
  ['foreman_mech', 75],
  ['dread_knight', 70],
]) {
  assert.ok(ENEMIES[id]?.def >= minDef, `${id} should define def >= ${minDef}`);
}
assert.strictEqual(ENEMIES.sporeweaver.def, 0, 'sporeweaver has 0 def');
assert.ok(BOSSES.drill_colossus.def >= 120, 'drill_colossus defines def');
assert.ok(BOSSES.tomb_lich.def >= 90, 'tomb_lich defines def');

// 2. Core 3 bosses = 600 XP; Aethelgard (PR4) = 1200 XP
const bossIds = Object.keys(BOSSES);
assert.strictEqual(bossIds.length, 4, 'Expected 4 bosses (3 biome + aethelgard)');
for (const id of ['drill_colossus', 'rootmother', 'tomb_lich']) {
  assert.strictEqual(BOSSES[id].xp, 600, `Boss ${id} must grant exactly 600 XP`);
}
assert.ok(BOSSES.aethelgard, 'aethelgard endgame boss exists');
assert.strictEqual(BOSSES.aethelgard.xp, 1200, 'Aethelgard grants 1200 XP');
assert.strictEqual(BOSSES.aethelgard.hp, 2000);
assert.ok(ENEMIES.rift_sentinel?.elite, 'Rift Sentinel elite exists');
assert.ok((BIOME_ELITES.observatory || []).includes('rift_sentinel'), 'observatory elites include rift_sentinel');
assert.strictEqual(damageMultiplier('rootmother', 'fire', false), 2, 'rootmother must take 2x fire damage');
assert.strictEqual(damageMultiplier('rootmother', 'ice', false), 1.5, 'rootmother keeps beast ice weakness');
assert.strictEqual(damageMultiplier('aethelgard', 'lightning', false), 1.7);

// 3. Elite loot drops: guaranteed Uncommon+, Epic BP drops in raid, 0 BP in Training Ground
const TIER_IDX = { common: 0, uncommon: 1, rare: 2, epic: 3, legendary: 4 };
const REWARD_TYPES = new Set(['gun', 'magic', 'mod', 'rune', 'kit', 'armor', 'gem', 'material']);

let raidEpicBpCount = 0;
const raidRng = new Rng(1337);
for (let i = 0; i < 600; i++) {
  const drop = rollEnemyDrop(raidRng, 'foreman_mech', {
    biome: BIOMES.mines,
    isElite: true,
    unlockedBlueprints: [],
    isTraining: false,
  });
  const hasUncommonPlus = drop.items.some((it) => {
    const def = ITEMS[it.id];
    return def && REWARD_TYPES.has(def.type) && (TIER_IDX[def.tier] ?? 0) >= 1;
  });
  assert.ok(hasUncommonPlus, `Elite drop #${i} must guarantee at least 1 Uncommon+ gear/material`);
  if (drop.items.some((it) => ITEMS[it.id]?.type === 'blueprint' && ITEMS[it.id]?.tier === 'epic')) {
    raidEpicBpCount++;
  }
}
assert.ok(raidEpicBpCount > 0, `Expected Epic Blueprint drops from elites in raid (got ${raidEpicBpCount}/600)`);

let trainingBpCount = 0;
const trainRng = new Rng(4242);
for (let i = 0; i < 500; i++) {
  const drop = rollEnemyDrop(trainRng, 'dread_knight', {
    biome: BIOMES.tombs,
    isElite: true,
    unlockedBlueprints: [],
    isTraining: true,
  });
  if (drop.items.some((it) => ITEMS[it.id]?.type === 'blueprint')) {
    trainingBpCount++;
  }
}
assert.strictEqual(trainingBpCount, 0, 'Training Ground must yield 0 Blueprint drops from elites');

// 4. Per-frame A* path budget cap
resetPathBudget(3);
assert.strictEqual(canSpendPathBudget(), true, 'budget call 1');
assert.strictEqual(canSpendPathBudget(), true, 'budget call 2');
assert.strictEqual(canSpendPathBudget(), true, 'budget call 3');
assert.strictEqual(canSpendPathBudget(), false, 'budget call 4 must be capped');
assert.strictEqual(canSpendPathBudget(), false, 'budget call 5 must remain capped');
resetPathBudget(0);
assert.strictEqual(canSpendPathBudget(), false, 'budget 0 allows no calls');
resetPathBudget(3);
assert.strictEqual(canSpendPathBudget(), true, 'budget resets cleanly');

// 5. SquadCoordinator / updateSquads role assignment & 1-shot 150px cross-type callout
const target = { x: 100, y: 100, dead: false };
const mkEnemy = (id, x, y, def, state = 'chase', tgt = target) => {
  const e = {
    id, x, y, def, state, target: tgt, dead: false, isBoss: false,
    squadAlerted: false, squadRole: null, alertCount: 0,
    alertTo(t) { this.target = t; this.state = 'chase'; this.alertCount++; },
  };
  return e;
};

const m1 = mkEnemy('m1', 120, 100, ENEMIES.zombie);
const m2 = mkEnemy('m2', 140, 100, ENEMIES.zombie);
const m3 = mkEnemy('m3', 160, 100, ENEMIES.hound);
const m4 = mkEnemy('m4', 180, 100, ENEMIES.crawler);
const r1 = mkEnemy('r1', 150, 120, ENEMIES.cult_gunner);
const idleNear = mkEnemy('idleNear', 210, 100, ENEMIES.skeleton_archer, 'idle', null); // 90px from m1, <=150px
const idleFar = mkEnemy('idleFar', 500, 500, ENEMIES.skeleton_archer, 'idle', null);   // >150px

const squadScene = {
  isAuthority: true,
  enemies: new Map([m1, m2, m3, m4, r1, idleNear, idleFar].map((e) => [e.id, e])),
};

const coord = new SquadCoordinator();
coord.update(0.1, squadScene); // below 0.22s cadence — no-op
assert.strictEqual(getSquadRole(m1), null, 'Should not tick before 0.22s');

updateSquads(0.25, squadScene);
assert.strictEqual(getSquadRole(m1), 'frontline', 'Closest melee should be frontline');
assert.strictEqual(getSquadRole(m2), 'frontline', 'Second closest melee should be frontline');
assert.strictEqual(getSquadRole(m3), 'flank_l', 'Third melee should be flank_l');
assert.strictEqual(getSquadRole(m4), 'flank_r', 'Fourth melee should be flank_r');
assert.strictEqual(getSquadRole(r1), 'support', 'Ranged/cover unit should be support');

// 1-shot 150px cross-type callout
assert.strictEqual(idleNear.state, 'chase', 'Nearby idle enemy within 150px must be called out');
assert.strictEqual(idleNear.target, target, 'Called-out enemy must share target');
assert.strictEqual(idleNear.alertCount, 1, 'Callout must fire once');
assert.strictEqual(idleFar.state, 'idle', 'Far idle enemy (>150px) must not be called out');

// Second tick: move idleFar close — already-alerted members must NOT re-trigger 1-shot callout
idleFar.x = 130;
idleFar.y = 100;
updateSquads(0.25, squadScene);
assert.strictEqual(idleFar.state, 'idle', '1-shot callout must not re-fire from already squadAlerted enemies');

// 6. worldSnap round-trip preserving isElite, bossPhase, coreExposed
const snapEnemies = new Map([
  ['e_elite', {
    id: 'e_elite', type: 'foreman_mech', x: 160, y: 240, hp: 210, shield: 45,
    state: 'attack', facing: 1.25, dead: false, isElite: true, bossPhase: 0, coreExposed: false,
  }],
  ['boss', {
    id: 'boss', type: 'drill_colossus', x: 400, y: 400, hp: 500, shield: 80,
    state: 'chase', facing: 0.5, dead: false, isElite: false, bossPhase: 2, coreExposed: true,
  }],
]);
const srcScene = {
  seed: 999,
  biome: { id: 'mines' },
  time_: 120,
  hazardLevel: 0,
  hazardText: '',
  objectiveText: '',
  generatorOn: false,
  altarUsed: false,
  hatchOpenUntil: 0,
  quest: null,
  enemies: snapEnemies,
  containers: new Map(),
  pickups: new Map(),
  doors: new Map(),
  breaches: new Map(),
  extractPoints: [],
  me: { dead: false, downed: false, extracted: false, x: 32, y: 32, hp: 100 },
  myId: 'host',
  remote: new Map(),
  boss: snapEnemies.get('boss'),
};

const snap = buildWorldSnapshot(srcScene);
const eliteSnap = snap.enemies.find((e) => e.id === 'e_elite');
const bossSnap = snap.enemies.find((e) => e.id === 'boss');
assert.strictEqual(eliteSnap.isElite, true);
assert.strictEqual(bossSnap.bossPhase, 2);
assert.strictEqual(bossSnap.coreExposed, true);
assert.strictEqual(snap.boss.bossPhase, 2);
assert.strictEqual(snap.boss.coreExposed, true);

const appliedFlags = {};
const dstScene = {
  ...srcScene,
  enemies: new Map(),
  addEnemy(spec) {
    this.enemies.set(spec.id, {
      id: spec.id,
      type: spec.type,
      x: spec.x * 16,
      y: spec.y * 16,
      hp: 0,
      shield: 0,
      isElite: !!spec.isElite,
      bossPhase: 0,
      coreExposed: false,
      applyNetFlags(f) { appliedFlags[spec.id] = f; },
      netApply() {},
    });
  },
};
applyWorldSnapshot(dstScene, snap);
assert.strictEqual(dstScene.enemies.get('e_elite').isElite, true, 'isElite preserved on applyWorldSnapshot');
assert.strictEqual(dstScene.enemies.get('boss').bossPhase, 2, 'bossPhase preserved on applyWorldSnapshot');
assert.strictEqual(dstScene.enemies.get('boss').coreExposed, true, 'coreExposed preserved on applyWorldSnapshot');
assert.strictEqual((appliedFlags.e_elite & 2) !== 0, true, 'netFlags elite bit set');
assert.strictEqual((appliedFlags.boss >> 2) & 3, 2, 'netFlags bossPhase bits set');
assert.strictEqual((appliedFlags.boss & 16) !== 0, true, 'netFlags coreExposed bit set');

// 7. Room generation spawning 1-2 bespoke elites + veterans across mines, roots, and tombs
for (const biomeId of ['foundry', 'conservatory', 'catacombs', 'observatory']) {
  const biome = BIOMES[biomeId];
  const bespokeSet = new Set(BIOME_ELITES[biomeId]);
  let totalVeterans = 0;
  for (let s = 1; s <= 10; s++) {
    const lvl = generateRoomsLevel({ seed: 1000 * s + biomeId.length, biome, hasBoss: true, players: 1, G: resolveGen({}) });
    const bespoke = lvl.enemies.filter((e) => bespokeSet.has(e.type));
    assert.ok(
      bespoke.length >= 1 && bespoke.length <= 2,
      `${biomeId} seed ${s}: expected 1-2 bespoke elites, got ${bespoke.length}`,
    );
    assert.ok(bespoke.every((e) => e.elite === true), `${biomeId}: bespoke elites must have elite: true`);
    const veterans = lvl.enemies.filter((e) => e.elite && !bespokeSet.has(e.type) && !e.boss);
    totalVeterans += veterans.length;
  }
  assert.ok(totalVeterans > 0, `${biomeId}: expected Veteran promotions across 10 seeds, got 0`);
}

// 8. Game-design invariants sanity check
assert.strictEqual(xpForLevel(1), Math.round(85 * Math.pow(1, 1.18)), 'XP curve lvl 1');
assert.strictEqual(xpForLevel(10), Math.round(85 * Math.pow(10, 1.18)), 'XP curve lvl 10');
assert.strictEqual(RECIPES.length, 301, 'Total recipes must remain 301 after armor/gem + hideout workbench recipes');
assert.strictEqual(RECIPES.filter((r) => recipeRequiresBlueprint(r)).length, 115, 'BP-gated recipes must remain 115');
assert.strictEqual(SAVE_VERSION, 6, 'Save version must be 6');
const migrated = migrateSave({ version: 3, credits: 500, stash: [], xp: 100, level: 2 });
assert.strictEqual(migrated.version, SAVE_VERSION, 'v3 save migrates to current SAVE_VERSION');
assert.strictEqual(migrated.credits, 500, 'migrated save preserves credits');
assert.ok(Array.isArray(migrated.unlockedBlueprints), 'migrated save initializes unlockedBlueprints');

console.log('test-phase6-ai ok');
