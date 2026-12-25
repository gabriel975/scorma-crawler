/**
 * Verify every TILE_IDX entry and animated frame index maps inside baked
 * tileset bounds for every biome (Phase 5 visual engine).
 *
 * Run: node scripts/test-tile-indices.mjs
 */
import assert from 'node:assert/strict';
import {
  TILE_IDX,
  TILESET_COUNT,
  WATER_FRAMES,
  MIASMA_FRAMES,
  SLAG_FRAMES,
  LAVA_FRAMES,
  VOID_FRAMES,
  ANIM_FRAME_SETS,
} from '../src/gen/tileIndices.js';
import { BIOMES, BIOME_LIST } from '../src/data/biomes.js';
import { TILE_ANIM_FPS } from '../src/scenes/raid/constants.js';

assert.equal(TILESET_COUNT, 39, 'TILESET_COUNT should match baked sheet width');
assert.equal(TILE_ANIM_FPS, 6, 'tile anim should run at 6 fps');

// Legacy 0–15 compatibility
assert.equal(TILE_IDX.FLOOR, 0);
assert.equal(TILE_IDX.WALL, 4);
assert.equal(TILE_IDX.WALL_FACE, 5);
assert.equal(TILE_IDX.WATER, 10);
assert.equal(TILE_IDX.FOG, 14);
assert.equal(TILE_IDX.PAD, 15);

const allIdx = Object.entries(TILE_IDX);
assert.ok(allIdx.length >= 16, 'expected extended TILE_IDX');

for (const [name, idx] of allIdx) {
  assert.equal(typeof idx, 'number', `${name} must be a number`);
  assert.ok(Number.isInteger(idx), `${name} must be an integer`);
  assert.ok(idx >= 0, `${name}=${idx} must be >= 0`);
  assert.ok(idx < TILESET_COUNT, `${name}=${idx} must be < TILESET_COUNT (${TILESET_COUNT})`);
}

// Unique indices
const values = allIdx.map(([, v]) => v);
assert.equal(new Set(values).size, values.length, 'TILE_IDX values must be unique');

const sets = [
  ['water', WATER_FRAMES],
  ['miasma', MIASMA_FRAMES],
  ['slag', SLAG_FRAMES],
  ['lava', LAVA_FRAMES],
  ['void', VOID_FRAMES],
];
for (const [label, frames] of sets) {
  assert.ok(Array.isArray(frames) && frames.length >= 2, `${label} needs >=2 frames`);
  for (const f of frames) {
    assert.ok(f >= 0 && f < TILESET_COUNT, `${label} frame ${f} out of bounds`);
  }
  assert.deepEqual(ANIM_FRAME_SETS[label], frames, `ANIM_FRAME_SETS.${label} mismatch`);
}

// Water resting tile stays at legacy index 10
assert.equal(WATER_FRAMES[0], TILE_IDX.WATER);

const biomes = [...BIOME_LIST, BIOMES.training];
for (const b of biomes) {
  assert.ok(b?.id && b?.palette, `biome ${b?.id} missing palette`);
  assert.ok(b.palette.water, `${b.id} missing water color`);
  assert.ok(b.palette.miasma, `${b.id} missing miasma color`);
  assert.ok(b.palette.wallTop && b.palette.wall && b.palette.wallEdge, `${b.id} missing wall palette`);
}

console.log(`TILE_IDX entries: ${allIdx.length}`);
console.log(`TILESET_COUNT: ${TILESET_COUNT}`);
console.log(`biomes checked: ${biomes.map((b) => b.id).join(', ')}`);
console.log('test-tile-indices: PASS');
