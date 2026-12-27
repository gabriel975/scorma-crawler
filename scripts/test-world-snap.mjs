import './stub-location.mjs';
import assert from 'assert';
import { buildWorldSnapshot, applyWorldSnapshot } from '../src/systems/worldSnap.js';

const fakeScene = {
  seed: 123,
  biome: { id: 'mines' },
  time_: 42.5,
  hazardLevel: 1,
  hazardText: 'dark',
  objectiveText: 'Ore Line',
  generatorOn: false,
  altarUsed: false,
  hatchOpenUntil: 0,
  quest: { id: 'mines_ore', switches: [{ id: 'sw0', on: false, x: 1, y: 2 }] },
  enemies: new Map([
    ['e1', { id: 'e1', type: 'drone', x: 80, y: 96, hp: 40, shield: 0, state: 'idle', facing: 0, dead: false }],
  ]),
  containers: new Map([
    ['c1', { opened: true, vinesCut: false, sealed: false, kind: 'ammo', wx: 10, wy: 20 }],
  ]),
  pickups: new Map(),
  doors: new Map(),
  breaches: new Map([['b1', { progress: 0.4, broken: false }]]),
  extractPoints: [{
    id: 'ex0', type: 'hatch', x: 1, y: 2, active: false, used: false, timer: 0, startT: 0,
    sprite: { tint: null, setTint(v) { this.tint = v; }, clearTint() { this.tint = null; } },
  }],
  me: { dead: false, downed: false, extracted: false, x: 16, y: 16, hp: 100 },
  myId: 'me',
  remote: new Map(),
  boss: null,
  refreshQuestSprites() {},
  markOpened() {},
  breachRoom() {},
  addEnemy() {},
  spawnPickup() {},
};

const snap = buildWorldSnapshot(fakeScene);
assert.ok(snap);
assert.strictEqual(snap.seed, 123);
assert.strictEqual(snap.enemies.length, 1);
assert.strictEqual(snap.containers[0].opened, true);
assert.ok(snap.quest);

const other = {
  ...fakeScene,
  time_: 0,
  containers: new Map([['c1', { opened: false, vinesCut: false, sealed: false, kind: 'ammo', wx: 10, wy: 20 }]]),
  breaches: new Map([['b1', { progress: 0, broken: false }]]),
  markOpened(id) { this.containers.get(id).opened = true; },
};
applyWorldSnapshot(other, snap);
assert.strictEqual(other.time_, 42.5);
assert.ok(other.containers.get('c1').opened);
assert.strictEqual(other.breaches.get('b1').progress, 0.4);

// Extracts must never stay permanently spent across host-migration snaps.
const spentScene = {
  ...fakeScene,
  extractPoints: [{
    id: 'wp0', type: 'waypoint', x: 8, y: 8, active: false, used: true, timer: 0, startT: 0,
    sprite: { tint: 0x444444, setTint(v) { this.tint = v; }, clearTint() { this.tint = null; } },
  }],
};
const spentSnap = {
  ...buildWorldSnapshot(spentScene),
  extracts: [{ id: 'wp0', type: 'waypoint', active: false, used: true, timer: 0, startT: 0 }],
};
applyWorldSnapshot(spentScene, spentSnap);
assert.strictEqual(spentScene.extractPoints[0].used, false, 'waypoint must be reusable after snap');
assert.strictEqual(spentScene.extractPoints[0].sprite.tint, null, 'spent tint cleared on reusable reset');

// Phase 5 PR3 — cover / shortcuts / traps / hazard state round-trip
{
  const broken = new Set();
  const opened = new Set();
  const trapCool = new Map();
  let hazApplied = null;
  const interactive = {
    ...fakeScene,
    getCoverSnap() {
      return [
        { id: 'cv0', hp: 0, broken: true, kind: 'foundry_crate' },
        { id: 'cv1', hp: 22, broken: false, kind: 'foundry_crate' },
      ];
    },
    getExplosiveSnap() {
      return [{ id: 'xp0', kind: 'slag_drum', exploded: true }];
    },
    getShortcutSnap() {
      return [{ id: 'sc0', open: true, kind: 'power_switch' }];
    },
    getTrapSnap() {
      return [{ id: 'bt0', kind: 'steam_vent', armed: true, coolingUntil: 12, telegraphUntil: 0, triggered: true }];
    },
    getHazardSnap() {
      return { id: 'slag_surge', stage: 2, active: true, nextPulseAt: 330, pulseUntil: 0, telegraphUntil: 0, rings: 0, clearedUntil: 0, miasmaThick: false };
    },
    applyCoverSnapshot(list) {
      for (const c of list) if (c.broken) broken.add(c.id);
    },
    applyExplosiveSnapshot() {},
    applyShortcutSnapshot(list) {
      for (const s of list) if (s.open) opened.add(s.id);
    },
    applyTrapSnapshot(list) {
      for (const t of list) trapCool.set(t.id, t.coolingUntil);
    },
    applyHazardSnapshot(s) { hazApplied = s; },
  };
  const isnap = buildWorldSnapshot(interactive);
  assert.ok(isnap.cover.some((c) => c.id === 'cv0' && c.broken));
  assert.ok(isnap.shortcuts.some((s) => s.id === 'sc0' && s.open));
  assert.ok(isnap.biomeTraps.some((t) => t.id === 'bt0' && t.coolingUntil === 12));
  assert.strictEqual(isnap.hazardState.id, 'slag_surge');
  assert.strictEqual(isnap.hazardState.stage, 2);

  const otherI = {
    ...interactive,
    applyCoverSnapshot: interactive.applyCoverSnapshot,
    applyShortcutSnapshot: interactive.applyShortcutSnapshot,
    applyTrapSnapshot: interactive.applyTrapSnapshot,
    applyHazardSnapshot: interactive.applyHazardSnapshot,
  };
  applyWorldSnapshot(otherI, isnap);
  assert.ok(broken.has('cv0'));
  assert.ok(opened.has('sc0'));
  assert.strictEqual(trapCool.get('bt0'), 12);
  assert.strictEqual(hazApplied?.id, 'slag_surge');
  assert.strictEqual(hazApplied?.active, true);
}

{
  const deepScene = {
    ...fakeScene,
    cfg: { deepDiveCarry: { me: { inv: [], credits: 42 } } },
    deepDive: { active: true, depth: 2, chainRewardMul: 1.25, baseSeed: 9, accKills: 3, accCredits: 100 },
  };
  const dsnap = buildWorldSnapshot(deepScene);
  assert.strictEqual(dsnap.deepDive?.depth, 2);
  assert.ok(dsnap.deepDiveCarry?.me);
  const applyTarget = {
    ...fakeScene,
    cfg: { deepDiveCarry: {} },
    deepDive: null,
  };
  applyWorldSnapshot(applyTarget, dsnap);
  assert.strictEqual(applyTarget.deepDive?.depth, 2);
  assert.strictEqual(applyTarget.cfg.deepDive?.depth, 2);
  assert.strictEqual(applyTarget.cfg.deepDiveCarry?.me?.credits, 42);
}

{
  const fourMut = ['armored', 'blackout', 'swarm', 'hunted'];
  const deepScene = {
    ...fakeScene,
    biome: { id: 'foundry' },
    training: false,
    mods: { tier: 'nightmare', mutators: fourMut, reward: 2.0, hp: 2, dmg: 1.5 },
    cfg: { tier: 'nightmare', mutators: fourMut, deepDive: { active: true, depth: 3 } },
    deepDive: { active: true, depth: 3, chainRewardMul: 1.44, baseSeed: 9, accKills: 0, accCredits: 0 },
    isAuthority: true,
  };
  const dsnap = buildWorldSnapshot(deepScene);
  assert.strictEqual(dsnap.mutators.length, 4);
  assert.strictEqual(dsnap.deepDive?.depth, 3);
  const newHost = {
    ...fakeScene,
    biome: { id: 'foundry' },
    training: false,
    mods: { tier: 'nightmare', mutators: fourMut.slice(0, 2), reward: 1.8 },
    cfg: { tier: 'nightmare', mutators: fourMut.slice(0, 2) },
    deepDive: null,
    isAuthority: true,
  };
  applyWorldSnapshot(newHost, dsnap);
  assert.strictEqual(newHost.mods.mutators.length, 4);
  assert.strictEqual(newHost.cfg.mutators.length, 4);
  assert.strictEqual(newHost.deepDive?.depth, 3);
}

console.log('test-world-snap ok');
