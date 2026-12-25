/**
 * Phase 5 PR3 — biome hazard start times, trap telegraphs, damage ticks, spore clear.
 */
import assert from 'assert';
import {
  HAZARD_BY_BIOME,
  TRAP_BY_BIOME,
  MIN_TRAP_TELEGRAPH,
  hazardStartTime,
  hazardIsActive,
  sporeBloomRingCount,
  trapTelegraphOk,
  canOpenOneWayGate,
} from '../src/systems/mapInteractivity.js';
import { RULES } from '../src/data/rules.js';

// --- Start times match spec (raid elapsed seconds) ---
assert.strictEqual(HAZARD_BY_BIOME.foundry.startAt, 300); // 5:00
assert.strictEqual(HAZARD_BY_BIOME.conservatory.startAt, 270); // 4:30
assert.strictEqual(HAZARD_BY_BIOME.catacombs.startAt, 210); // 3:30
assert.strictEqual(HAZARD_BY_BIOME.observatory.startAt, 180); // 3:00

assert.strictEqual(hazardStartTime('foundry'), 300);
assert.strictEqual(hazardStartTime('mines'), 300, 'legacy mines → foundry');
assert.strictEqual(hazardIsActive('foundry', 299), false);
assert.strictEqual(hazardIsActive('foundry', 300), true);

// RULES mirror
assert.strictEqual(RULES.hazard.slagSurge.startAt, 300);
assert.strictEqual(RULES.hazard.sporeBloom.startAt, 270);
assert.strictEqual(RULES.hazard.magmaTremors.startAt, 210);
assert.strictEqual(RULES.hazard.astralRift.startAt, 180);
assert.strictEqual(RULES.hazard.startByBiome.foundry, 300);
assert.strictEqual(RULES.hazard.startByBiome.conservatory, 270);

// --- Trap telegraphs ≥ 0.8s ---
for (const [biome, def] of Object.entries(TRAP_BY_BIOME)) {
  assert.ok(trapTelegraphOk(def), `${biome} trap telegraph ${def.telegraph} < ${MIN_TRAP_TELEGRAPH}`);
  assert.ok(def.telegraph >= MIN_TRAP_TELEGRAPH);
}
assert.strictEqual(TRAP_BY_BIOME.foundry.telegraph, 1.2);
assert.strictEqual(TRAP_BY_BIOME.foundry.dmg, 18);
assert.strictEqual(TRAP_BY_BIOME.conservatory.telegraph, 0.8);
assert.strictEqual(TRAP_BY_BIOME.catacombs.telegraph, 1.0);
assert.strictEqual(TRAP_BY_BIOME.catacombs.dmg, 26);
assert.strictEqual(TRAP_BY_BIOME.catacombs.radius, 32);
assert.strictEqual(TRAP_BY_BIOME.observatory.telegraph, 1.2);
assert.strictEqual(TRAP_BY_BIOME.observatory.dmg, 18);

// --- Hazard telegraph windows ---
assert.strictEqual(HAZARD_BY_BIOME.foundry.telegraph, 2.5);
assert.strictEqual(HAZARD_BY_BIOME.catacombs.telegraph, 2);
assert.strictEqual(HAZARD_BY_BIOME.observatory.telegraph, 2);
assert.ok(HAZARD_BY_BIOME.foundry.telegraph >= MIN_TRAP_TELEGRAPH);
assert.ok(HAZARD_BY_BIOME.catacombs.telegraph >= MIN_TRAP_TELEGRAPH);

// --- Damage ticks ---
assert.strictEqual(HAZARD_BY_BIOME.foundry.dmg, 6);
assert.strictEqual(HAZARD_BY_BIOME.foundry.tick, 0.5);
assert.strictEqual(HAZARD_BY_BIOME.foundry.duration, 6);
assert.strictEqual(HAZARD_BY_BIOME.foundry.interval, 30);
assert.strictEqual(HAZARD_BY_BIOME.catacombs.dmg, 8);
assert.strictEqual(HAZARD_BY_BIOME.catacombs.tick, 0.5);
assert.strictEqual(HAZARD_BY_BIOME.catacombs.duration, 8);
assert.strictEqual(HAZARD_BY_BIOME.conservatory.dmgPerSec, 3);
assert.strictEqual(HAZARD_BY_BIOME.conservatory.moveSlow, 0.15);
assert.strictEqual(HAZARD_BY_BIOME.conservatory.visionMul, 0.7);
assert.strictEqual(HAZARD_BY_BIOME.observatory.pullPx, 40);
assert.strictEqual(HAZARD_BY_BIOME.observatory.ringDmg, 20);
assert.strictEqual(HAZARD_BY_BIOME.observatory.interval, 22);

// --- Spore Bloom ring growth + fire clear ---
assert.strictEqual(sporeBloomRingCount(269), 0);
assert.strictEqual(sporeBloomRingCount(270), 1);
assert.strictEqual(sporeBloomRingCount(294), 1);
assert.strictEqual(sporeBloomRingCount(295), 2);
assert.strictEqual(sporeBloomRingCount(320), 3);
assert.strictEqual(HAZARD_BY_BIOME.conservatory.fireClearSec, 10);
assert.strictEqual(RULES.hazard.sporeBloom.fireClearSec, 10);

// --- One-way gate Inner-only ---
assert.strictEqual(canOpenOneWayGate('outer', 'outer'), false);
assert.strictEqual(canOpenOneWayGate('inner', 'outer'), true);
assert.strictEqual(canOpenOneWayGate('sanctum', 'outer'), true);

console.log('test-biome-hazards ok');
