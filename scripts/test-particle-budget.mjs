/**
 * Verify ambient particle + glow sprite hard caps (Phase 5 visual engine).
 *
 * Run: node scripts/test-particle-budget.mjs
 */
import assert from 'node:assert/strict';
import {
  MAX_AMBIENT_PARTICLES,
  MAX_GLOW_SPRITES,
  MAX_COMBAT_PARTICLES,
  MAX_TRAIL_SEGMENTS,
  MAX_AFTERIMAGES,
  DEPTH_GROUND,
  DEPTH_DECALS,
  DEPTH_SHADOWS,
  DEPTH_GLOW,
  DEPTH_FOG_TINT,
  DEPTH_AMBIENT_PARTICLES,
  DEPTH_FOG,
  TILE_ANIM_FPS,
} from '../src/scenes/raid/constants.js';
import { ParticleBudget, allocateGlowSlots } from '../src/scenes/raid/visualBudgets.js';

assert.equal(MAX_AMBIENT_PARTICLES, 120);
assert.equal(MAX_GLOW_SPRITES, 40);
assert.equal(TILE_ANIM_FPS, 6);
assert.equal(MAX_COMBAT_PARTICLES, 160);
assert.equal(MAX_TRAIL_SEGMENTS, 48);
assert.equal(MAX_AFTERIMAGES, 24);

// Depth ordering: ground < decals < shadows < glow < fog tint < particles < fog
assert.ok(DEPTH_GROUND < DEPTH_DECALS);
assert.ok(DEPTH_DECALS < DEPTH_SHADOWS);
assert.ok(DEPTH_SHADOWS < DEPTH_GLOW);
assert.ok(DEPTH_GLOW < DEPTH_FOG_TINT);
assert.ok(DEPTH_FOG_TINT < DEPTH_AMBIENT_PARTICLES);
assert.ok(DEPTH_AMBIENT_PARTICLES < DEPTH_FOG);
assert.equal(DEPTH_GROUND, 0);
assert.equal(DEPTH_FOG, 5000);

const budget = new ParticleBudget(MAX_AMBIENT_PARTICLES);
let spawned = 0;
for (let i = 0; i < MAX_AMBIENT_PARTICLES + 50; i++) {
  if (budget.trySpawn()) spawned += 1;
}
assert.equal(spawned, MAX_AMBIENT_PARTICLES, 'trySpawn must hard-cap at MAX_AMBIENT_PARTICLES');
assert.equal(budget.active, MAX_AMBIENT_PARTICLES);

// Release / respawn stays at cap
for (let i = 0; i < 10; i++) budget.release();
assert.equal(budget.active, MAX_AMBIENT_PARTICLES - 10);
for (let i = 0; i < 20; i++) budget.trySpawn();
assert.equal(budget.active, MAX_AMBIENT_PARTICLES);

budget.reset();
assert.equal(budget.active, 0);
assert.equal(budget.trySpawn(), true);
assert.equal(budget.active, 1);

// Glow allocation
const many = Array.from({ length: 100 }, (_, i) => ({ id: i }));
const capped = allocateGlowSlots(many, MAX_GLOW_SPRITES);
assert.equal(capped.length, MAX_GLOW_SPRITES);
assert.equal(capped[0].id, 0);
assert.equal(capped[MAX_GLOW_SPRITES - 1].id, MAX_GLOW_SPRITES - 1);

const few = [{ id: 1 }, { id: 2 }];
assert.equal(allocateGlowSlots(few).length, 2);
assert.deepEqual(allocateGlowSlots([]), []);
assert.deepEqual(allocateGlowSlots(null), []);

// Smaller custom budget still respected
const tiny = new ParticleBudget(5);
for (let i = 0; i < 20; i++) tiny.trySpawn();
assert.equal(tiny.active, 5);

console.log(`MAX_AMBIENT_PARTICLES=${MAX_AMBIENT_PARTICLES} MAX_GLOW_SPRITES=${MAX_GLOW_SPRITES}`);
console.log('test-particle-budget: PASS');
