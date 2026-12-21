// 3D Phase Step E — Node unit tests (no WebGL required) for pooled lighting,
// modifier-aware environment fog, draw-call budget, and low-quality advisory flag.

import assert from 'node:assert/strict';
import {
  MAX_POOLED_LIGHTS_STANDARD,
  MAX_POOLED_LIGHTS_LOW,
  getLightPoolCap,
  selectClosestSources,
  computeEnvironmentFog,
  ThreeLightingRig,
} from '../src/render/threeLighting.js';
import { DRAW_CALL_BUDGET, createPerfMonitor } from '../src/render/threePerf.js';

function hexToRgb(hex) {
  const n = parseInt(String(hex).replace('#', ''), 16);
  return { r: (n >> 16) & 0xff, g: (n >> 8) & 0xff, b: n & 0xff };
}

// 1. Light pool caps
assert.equal(MAX_POOLED_LIGHTS_STANDARD, 6);
assert.equal(MAX_POOLED_LIGHTS_LOW, 0);
assert.equal(getLightPoolCap('standard'), 6);
assert.equal(getLightPoolCap('low'), 0);
assert.equal(getLightPoolCap({ mode: 'low' }), 0);

// 2. Closest-source selection
const manySources = Array.from({ length: 10 }, (_, i) => ({
  id: `s${i}`,
  x: (10 - i) * 2,
  y: 1,
  z: 0,
  color: 0xffb86c,
  intensity: 1.5,
  flicker: i % 2 === 0,
}));
const closest = selectClosestSources({ x: 0, y: 1, z: 0 }, manySources, 6);
assert.equal(closest.length, 6);
assert.deepEqual(closest.map((s) => s.id), ['s9', 's8', 's7', 's6', 's5', 's4']);
assert.equal(selectClosestSources({ x: 0, y: 1, z: 0 }, manySources, 0).length, 0);

// 3. ThreeLightingRig pooling in standard vs low
const added = [];
const removed = [];
const fakeScene = {
  add(obj) { added.push(obj); },
  remove(obj) { removed.push(obj); },
};
const rig = new ThreeLightingRig(fakeScene, { quality: 'standard' });
assert.equal(rig.pool.length, 6, 'standard rig should pre-allocate 6 pooled PointLights');
assert.equal(added.length, 6);

const activeStd = rig.update({
  cameraPos: { x: 0, y: 1, z: 0 },
  sources: manySources,
  quality: 'standard',
  time: 1.25,
});
assert.equal(activeStd, 6, 'standard quality should activate up to 6 lights');
assert.equal(rig.pool[0].position.x, 2, 'closest source (x=2) should bind to slot 0');
assert.equal(rig.pool.filter((l) => l.visible).length, 6);

const activeLow = rig.update({
  cameraPos: { x: 0, y: 1, z: 0 },
  sources: manySources,
  quality: 'low',
  time: 1.5,
});
assert.equal(activeLow, 0, 'low quality should activate 0 pooled lights');
assert.equal(rig.pool.filter((l) => l.visible).length, 0);
assert.equal(rig.pool.every((l) => l.intensity === 0), true);

rig.dispose();
assert.equal(removed.length, 6);
assert.equal(rig.pool.length, 0);
assert.equal(rig.disposed, true);

// 4. Environment fog: Blackout, Toxic Air, Miasma
const minesBiome = { palette: { bg: '#202226', accent: '#c08a3a' } };
const baseFog = computeEnvironmentFog({ biome: minesBiome, quality: 'standard' });
const blackoutFog = computeEnvironmentFog({
  biome: minesBiome,
  quality: 'standard',
  mods: { visionMul: 0.6 },
});
assert.ok(blackoutFog.far < baseFog.far, 'Blackout (visionMul: 0.6) must shorten fog far distance');
assert.ok(
  hexToRgb(blackoutFog.color).r < hexToRgb(baseFog.color).r,
  'Blackout should darken fog color',
);

const toxicFog = computeEnvironmentFog({
  biome: minesBiome,
  quality: 'standard',
  mods: [{ id: 'toxic_air', name: 'Toxic Air' }],
});
const baseRgb = hexToRgb(baseFog.color);
const toxicRgb = hexToRgb(toxicFog.color);
assert.ok(
  (toxicRgb.g - toxicRgb.r) > (baseRgb.g - baseRgb.r),
  'Toxic Air should shift fog toward green',
);

const miasmaFog = computeEnvironmentFog({
  biome: minesBiome,
  quality: 'standard',
  inMiasma: true,
});
assert.ok(miasmaFog.far < baseFog.far, 'Miasma should pull fog closer');
const miasmaRgb = hexToRgb(miasmaFog.color);
assert.ok(
  miasmaRgb.b > baseRgb.b && miasmaRgb.r > baseRgb.r,
  'Miasma should tint fog with purple/biome haze',
);

// 5. Perf monitor & draw-call budget
assert.equal(DRAW_CALL_BUDGET, 150);
const perf = createPerfMonitor({ windowSize: 10 });
assert.equal(perf.overBudget(150), false);
assert.equal(perf.overBudget(151), true);
assert.equal(perf.shouldSuggestLow(), false, 'no suggestion before full window');

for (let i = 0; i < 9; i++) perf.recordFrame(50); // 20 FPS
assert.equal(perf.shouldSuggestLow(), false, 'still below windowSize samples');
perf.recordFrame(50); // 10th sample at 20 FPS
assert.ok(perf.getAvgFps() < 30);
assert.equal(perf.shouldSuggestLow(), true, 'suggest low after sustained < 30 FPS window');

assert.equal(perf.shouldSuggestLow(60), false, 'explicit healthy FPS override -> false');
assert.equal(perf.shouldSuggestLow(20), true, 'explicit low FPS override -> true');

perf.reset();
for (let i = 0; i < 10; i++) perf.recordFrame(16.67); // ~60 FPS
assert.equal(perf.shouldSuggestLow(), false, 'healthy FPS should never suggest low');

console.log('test-3d-lighting: PASS');
