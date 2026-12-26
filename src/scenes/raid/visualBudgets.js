// @ts-check
/**
 * Pure budget helpers for the Phase 5 / v3.1 visual engine (no Phaser dependency).
 */
import {
  MAX_AMBIENT_PARTICLES,
  MAX_GLOW_SPRITES,
  MAX_COMBAT_PARTICLES,
  MAX_TRAIL_SEGMENTS,
  MAX_AFTERIMAGES,
} from './constants.js';

export {
  MAX_AMBIENT_PARTICLES,
  MAX_GLOW_SPRITES,
  MAX_COMBAT_PARTICLES,
  MAX_TRAIL_SEGMENTS,
  MAX_AFTERIMAGES,
};

/**
 * Pure budget counter — unit-tested without Phaser.
 */
export class ParticleBudget {
  /**
   * @param {number} max
   */
  constructor(max = MAX_AMBIENT_PARTICLES) {
    this.max = max;
    this.active = 0;
  }

  /** @returns {boolean} */
  trySpawn() {
    if (this.active >= this.max) return false;
    this.active += 1;
    return true;
  }

  release() {
    this.active = Math.max(0, this.active - 1);
  }

  reset() {
    this.active = 0;
  }
}

/**
 * Cap a candidate list to the glow sprite budget.
 * @template T
 * @param {T[]|null|undefined} candidates
 * @param {number} [max]
 * @returns {T[]}
 */
export function allocateGlowSlots(candidates, max = MAX_GLOW_SPRITES) {
  if (!candidates?.length) return [];
  if (candidates.length <= max) return candidates.slice();
  return candidates.slice(0, max);
}

/**
 * Clamp requested particle count to remaining combat budget.
 * @param {number} requested
 * @param {number} active
 * @param {number} [max]
 */
export function clampCombatSpawn(requested, active, max = MAX_COMBAT_PARTICLES) {
  const room = Math.max(0, max - active);
  return Math.max(0, Math.min(requested | 0, room));
}

/**
 * Whether another trail segment may spawn.
 * @param {number} active
 * @param {number} [max]
 */
export function canSpawnTrail(active, max = MAX_TRAIL_SEGMENTS) {
  return active < max;
}

/**
 * Whether another afterimage may spawn.
 * @param {number} active
 * @param {number} [max]
 */
export function canSpawnAfterimage(active, max = MAX_AFTERIMAGES) {
  return active < max;
}
