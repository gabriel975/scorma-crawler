// @ts-check
/**
 * Pure budget helpers for the Phase 5 visual engine (no Phaser dependency).
 */
import { MAX_AMBIENT_PARTICLES, MAX_GLOW_SPRITES } from './constants.js';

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
