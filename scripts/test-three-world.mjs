import './stub-location.mjs';
import assert from 'assert';
import { T, generateLevel } from '../src/gen/cave.js';
import { generateTrainingLevel } from '../src/gen/training.js';
import { BIOMES } from '../src/data/biomes.js';
import { assertRendererContract, createQualityConfig } from '../src/render/renderer.js';
import {
  WALL_HEIGHT,
  CEILING_HEIGHT,
  resolveBiomeColors,
  buildWorldInstances,
  computeFogRange,
} from '../src/render/threeWorld.js';
import { ThreeRaidRenderer } from '../src/render/threeRenderer.js';

// 1. Biome palette resolution (all 4 biomes + Training Ground)
for (const id of ['mines', 'roots', 'tombs', 'training']) {
  const c = resolveBiomeColors(BIOMES[id]);
  assert.ok(/^#[0-9a-f]{6}$/i.test(c.bg), `${id} bg color`);
  assert.ok(/^#[0-9a-f]{6}$/i.test(c.floor), `${id} floor color`);
  assert.ok(/^#[0-9a-f]{6}$/i.test(c.wall), `${id} wall color`);
  assert.ok(/^#[0-9a-f]{6}$/i.test(c.ceiling), `${id} ceiling color`);
}
assert.notStrictEqual(resolveBiomeColors(BIOMES.mines).wall, resolveBiomeColors(BIOMES.roots).wall);
assert.notStrictEqual(resolveBiomeColors(BIOMES.mines).floor, resolveBiomeColors(BIOMES.tombs).floor);

// 2. Pure grid -> instanced transforms (culls interior solid walls)
const miniGrid = new Uint8Array([
  T.WALL, T.WALL, T.WALL, T.WALL,
  T.WALL, T.WALL, T.FLOOR, T.WALL,
  T.WALL, T.FLOOR, T.FLOOR, T.WALL,
  T.WALL, T.WALL, T.WALL, T.WALL,
]);
const mini = buildWorldInstances({ w: 4, h: 4, grid: miniGrid });
assert.strictEqual(mini.floors.length, 3, '3 walkable tiles => 3 floor instances');
assert.strictEqual(mini.ceilings.length, 3, '3 walkable tiles => 3 ceiling instances');
// Interior corner (0,0) touches only walls so must be culled.
assert.ok(!mini.walls.some((w) => w.tx === 0 && w.ty === 0), 'interior corner wall culled');
assert.ok(mini.walls.some((w) => w.tx === 1 && w.ty === 1 && w.y === WALL_HEIGHT / 2), 'adjacent wall emitted');
assert.strictEqual(mini.ceilings[0].y, CEILING_HEIGHT);

// 3. Fog range scaling for standard / low / Blackout
const stdFog = computeFogRange(createQualityConfig('standard'), 1);
const lowFog = computeFogRange(createQualityConfig('low'), 1);
const blackoutFog = computeFogRange(createQualityConfig('standard'), 0.6);
assert.ok(lowFog.far < stdFog.far, 'low quality shortens fog distance');
assert.ok(blackoutFog.far < stdFog.far, 'Blackout shortens fog distance');
assert.ok(stdFog.near > 0 && stdFog.near < stdFog.far);

// 4. ThreeRaidRenderer contract & headless buildWorld on real Mines + Training maps
const tr = new ThreeRaidRenderer();
assertRendererContract(tr);
assert.strictEqual(tr.id, 'three');
assert.strictEqual(tr.quality.mode, 'standard');
tr.init();
assert.strictEqual(tr.ready, true);
assert.ok(tr.hemiLight && tr.headlamp, 'standard quality enables hemisphere + headlamp lights');

const minesLevel = generateLevel({ seed: 4242, biome: BIOMES.mines, hasBoss: false, players: 1 });
tr.buildWorld(minesLevel, BIOMES.mines);
assert.ok(tr.instanceCounts.floors > 0);
assert.strictEqual(tr.instanceCounts.floors, tr.instanceCounts.ceilings);
assert.ok(tr.instanceCounts.walls > 0);
assert.strictEqual(tr.worldGroup.children.length, 3, 'exactly 3 instanced meshes (floors, walls, ceilings)');
assert.ok(tr.scene.fog, 'biome fog configured');

tr.updateCamera({ x: 32, y: 48, yaw: 0.5, pitch: -0.1, dtMs: 16.6 });
assert.strictEqual(tr.camera.position.x, 2);
assert.strictEqual(tr.camera.position.z, 3);
assert.ok(tr.perf.getAvgFps() > 0, 'perf monitor recorded frame');

// Step F integration: weapon viewmodel, entities, telegraphs, lights, modifier fog, FX
const vm = tr.setWeaponViewmodel('gun', { tier: 3 });
assert.ok(vm && tr.camera.children.includes(vm), 'viewmodel attached to camera');
tr.syncEntities({
  enemies: [{ id: 'e1', x: 64, y: 64, isElite: true }],
  telegraphs: [{ id: 't1', shape: 'circle', x: 64, y: 64, radius: 32, progress: 0.5 }],
  lights: [{ x: 32, y: 48, color: 0xffaa44, intensity: 1.5, distance: 8 }],
}, { dt: 0.016, time: 1.0, mods: { visionMul: 0.6, toxicAir: true }, inMiasma: false });
assert.strictEqual(tr.telegraphGroup.children.length, 1, 'telegraph mesh added');
tr.spawnFx('explosion', 64, 64, { count: 8 });

// Training Ground world builds cleanly
const trainingLevel = generateTrainingLevel();
tr.buildWorld(trainingLevel, BIOMES.training);
assert.ok(tr.instanceCounts.floors > 0);
assert.strictEqual(tr.instanceCounts.floors, tr.instanceCounts.ceilings);
assert.ok(tr.instanceCounts.walls > 0);

// Low-quality 3D mode drops dynamic lights, disables head-bob, shortens fog
tr.setQuality('low');
assert.strictEqual(tr.quality.mode, 'low');
assert.strictEqual(tr.controls.headBob, false);
assert.strictEqual(tr.hemiLight, null);
assert.strictEqual(tr.headlamp, null);
assert.strictEqual(tr.scene.fog.far, lowFog.far);

tr.dispose();
assert.strictEqual(tr.ready, false);
assert.strictEqual(tr.disposed, true);
assert.strictEqual(tr.scene, null);
assert.strictEqual(tr.viewmodel, null);

console.log('test-three-world ok');
