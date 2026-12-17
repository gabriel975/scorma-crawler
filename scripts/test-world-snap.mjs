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

console.log('test-world-snap ok');
