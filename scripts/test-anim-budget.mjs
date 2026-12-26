/**
 * Verify trail / afterimage / combat / ambient / glow pool caps.
 *
 * Run: node scripts/test-anim-budget.mjs
 */
import assert from 'node:assert/strict';
import {
  MAX_AMBIENT_PARTICLES,
  MAX_GLOW_SPRITES,
  MAX_COMBAT_PARTICLES,
  MAX_TRAIL_SEGMENTS,
  MAX_AFTERIMAGES,
} from '../src/scenes/raid/constants.js';
import {
  ParticleBudget,
  allocateGlowSlots,
  clampCombatSpawn,
  canSpawnTrail,
  canSpawnAfterimage,
} from '../src/scenes/raid/visualBudgets.js';

assert.equal(MAX_AMBIENT_PARTICLES, 120);
assert.equal(MAX_GLOW_SPRITES, 40);
assert.equal(MAX_COMBAT_PARTICLES, 160);
assert.equal(MAX_TRAIL_SEGMENTS, 48);
assert.equal(MAX_AFTERIMAGES, 24);

// Ambient budget hard cap
const ambient = new ParticleBudget(MAX_AMBIENT_PARTICLES);
let spawned = 0;
for (let i = 0; i < MAX_AMBIENT_PARTICLES + 80; i++) if (ambient.trySpawn()) spawned += 1;
assert.equal(spawned, MAX_AMBIENT_PARTICLES);

// Combat clamp — no unbounded growth
let active = 0;
for (let wave = 0; wave < 20; wave++) {
  const want = 40;
  const n = clampCombatSpawn(want, active, MAX_COMBAT_PARTICLES);
  active += n;
}
assert.equal(active, MAX_COMBAT_PARTICLES);
assert.equal(clampCombatSpawn(50, active, MAX_COMBAT_PARTICLES), 0);

// Trails / afterimages
let trails = 0;
for (let i = 0; i < 200; i++) {
  if (canSpawnTrail(trails)) trails += 1;
}
assert.equal(trails, MAX_TRAIL_SEGMENTS);

let ghosts = 0;
for (let i = 0; i < 200; i++) {
  if (canSpawnAfterimage(ghosts)) ghosts += 1;
}
assert.equal(ghosts, MAX_AFTERIMAGES);

// Glow
assert.equal(allocateGlowSlots(Array.from({ length: 100 }, (_, i) => i)).length, MAX_GLOW_SPRITES);

console.log(`combat=${MAX_COMBAT_PARTICLES} trails=${MAX_TRAIL_SEGMENTS} afterimages=${MAX_AFTERIMAGES} ambient=${MAX_AMBIENT_PARTICLES} glow=${MAX_GLOW_SPRITES}`);
console.log('test-anim-budget: PASS');
