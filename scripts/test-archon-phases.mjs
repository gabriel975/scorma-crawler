/**
 * Phase 5 PR4 — Aethelgard multi-stage boss logic (no Phaser).
 */
import './stub-location.mjs';
import assert from 'node:assert/strict';
import {
  ARCHON_BOSS_ID,
  ARCHON_PHASE_THRESHOLDS,
  ARCHON_TRANSITION_INVULN,
  ARCHON_CONDUIT_COUNT,
  ARCHON_CONDUIT_HP,
  ARCHON_SHIELD_MUL,
  ARCHON_SAFE_RING_START,
  ARCHON_SAFE_RING_MIN,
  ARCHON_SAFE_RING_SHRINK_SEC,
  archonNextPhase,
  beginArchonTransition,
  createArchonArenaState,
  archonBodyDamageMul,
  onArchonConduitBroken,
  tickArchonArena,
  buildArchonGuaranteedDrops,
} from '../src/scenes/raid/RaidBossArena.js';
import { BOSSES, damageMultiplier } from '../src/data/enemies.js';
import { BIOMES } from '../src/data/biomes.js';
import { rollBossDrop } from '../src/systems/loot.js';
import { Rng } from '../src/systems/rng.js';
import { ITEMS } from '../src/data/items.js';
import { TIER_INDEX } from '../src/config.js';

console.log('test-archon-phases…');

// Boss data
const archon = BOSSES.aethelgard;
assert.ok(archon, 'aethelgard boss exists');
assert.equal(archon.hp, 2000);
assert.equal(archon.def, 100);
assert.equal(archon.dmg, 38);
assert.equal(archon.size, 52);
assert.equal(archon.xp, 1200);
assert.equal(archon.family, 'machines');
assert.equal(BIOMES.observatory.boss, ARCHON_BOSS_ID);
assert.equal(damageMultiplier('aethelgard', 'lightning', false), 1.7);
assert.equal(damageMultiplier('aethelgard', 'fire', false), 0.5);

// Thresholds — advance at most one phase
assert.equal(archonNextPhase(1.0, 1), 1);
assert.equal(archonNextPhase(ARCHON_PHASE_THRESHOLDS.phase2, 1), 2);
assert.equal(archonNextPhase(0.50, 1), 2);
assert.equal(archonNextPhase(0.10, 1), 2, 'burst from phase 1 cannot skip to 3');
assert.equal(archonNextPhase(ARCHON_PHASE_THRESHOLDS.phase3, 2), 3);
assert.equal(archonNextPhase(0.0, 2), 3);
assert.equal(archonNextPhase(0.0, 3), 3);

// Transition invulnerability — burst cannot skip phase
const state = createArchonArenaState({ cx: 40, cy: 40 });
assert.equal(archonBodyDamageMul(state), 1);
beginArchonTransition(state, 2);
assert.equal(state.phase, 2);
assert.equal(state.transitioning, true);
assert.ok(state.invulnT >= ARCHON_TRANSITION_INVULN - 0.01);
assert.equal(archonBodyDamageMul(state), 0, 'invulnerable during transition');

// Simulate a huge burst during transition — still mul 0
assert.equal(archonBodyDamageMul(state), 0);

// Tick through transition window
let left = ARCHON_TRANSITION_INVULN + 0.05;
while (left > 0) {
  const step = Math.min(0.2, left);
  tickArchonArena(state, step);
  left -= step;
}
assert.equal(state.transitioning, false);
assert.equal(state.invulnT, 0);

// Phase 2 shield ×0.1 until all 3 conduits break
assert.equal(state.shieldActive, true);
assert.equal(state.conduits.length, ARCHON_CONDUIT_COUNT);
assert.equal(state.conduitsAlive, 3);
assert.ok(state.conduits.every((c) => c.hp === ARCHON_CONDUIT_HP));
assert.equal(archonBodyDamageMul(state), ARCHON_SHIELD_MUL);

onArchonConduitBroken(state);
assert.equal(state.conduitsAlive, 2);
assert.ok(state.shieldBreakT > 0, 'breaking one conduit drops shield briefly');
assert.equal(archonBodyDamageMul(state), 1, 'full damage during shield-break window');
tickArchonArena(state, 3.1);
assert.equal(archonBodyDamageMul(state), ARCHON_SHIELD_MUL, 'shield returns after brief window');

onArchonConduitBroken(state);
onArchonConduitBroken(state);
assert.equal(state.conduitsAlive, 0);
assert.equal(state.shieldActive, false);
assert.equal(archonBodyDamageMul(state), 1, 'full damage when all conduits down');

// Phase 3 safe-ring shrink 9×9 → 7×7
beginArchonTransition(state, 3);
assert.equal(state.safeRingRadius, ARCHON_SAFE_RING_START);
assert.equal(state.safeRingShrinkT, ARCHON_SAFE_RING_SHRINK_SEC);
tickArchonArena(state, ARCHON_TRANSITION_INVULN + 0.05);

tickArchonArena(state, ARCHON_SAFE_RING_SHRINK_SEC + 0.05);
assert.equal(state.safeRingRadius, 8);
tickArchonArena(state, ARCHON_SAFE_RING_SHRINK_SEC + 0.05);
assert.equal(state.safeRingRadius, ARCHON_SAFE_RING_MIN);
tickArchonArena(state, ARCHON_SAFE_RING_SHRINK_SEC + 0.05);
assert.equal(state.safeRingRadius, ARCHON_SAFE_RING_MIN, 'does not shrink below 7×7');

// Guaranteed endgame drops (pure helper + loot.js path)
const rng = new Rng(42);
const pure = buildArchonGuaranteedDrops(rng, {
  safeMake: (id, qty = 1, extra = {}) => ({ id, qty, ...extra }),
  gearLegendary: () => ({ id: 'gun_legendary_stub', qty: 1 }),
  perfectGem: () => ({ id: 'gem_ruby_perfect', qty: 1 }),
  legendaryBlueprint: () => ({ id: 'bp_legendary_stub', qty: 1 }),
  biomeId: 'observatory',
});
assert.ok(pure.items.some((i) => i.id === 'key_boss'));
assert.ok(pure.credits >= 600 && pure.credits <= 900);

const drop = rollBossDrop(new Rng(99), BIOMES.observatory, 0, {
  unlockedBlueprints: [],
  bossType: 'aethelgard',
});
assert.ok(drop.items.some((i) => i.id === 'key_boss' || i.id === 'key_vault'), 'boss key');
assert.ok(drop.items.some((i) => {
  const def = ITEMS[i.id];
  return def && (TIER_INDEX[def.tier] ?? 0) >= (TIER_INDEX.legendary ?? 4) && def.type !== 'blueprint' && def.type !== 'key' && def.type !== 'material' && def.type !== 'gem';
}), 'guaranteed legendary gear');
assert.ok(drop.items.some((i) => /_perfect$/.test(i.id)), 'guaranteed perfect gem');
assert.ok(drop.items.some((i) => ITEMS[i.id]?.type === 'blueprint' && ITEMS[i.id]?.tier === 'legendary'), 'legendary BP');
assert.ok(drop.credits >= 600 && drop.credits <= 900, `credits 600–900 (got ${drop.credits})`);

console.log('test-archon-phases: ALL CHECKS PASSED');
