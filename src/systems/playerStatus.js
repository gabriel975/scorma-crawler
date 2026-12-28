// @ts-check
/**
 * Timed slow / poison on the local player (traps, hazards). Durations stack by max, not sum.
 */

/** @param {import('../entities/Player.js').Player | null | undefined} p */
export function tickPlayerStatus(p, dt) {
  if (!p || p.dead || p.extracted) {
    if (p) clearPlayerStatus(p);
    return;
  }
  if (p.slow > 0) {
    p.slow -= dt;
    if (p.slow <= 0) {
      p.slow = 0;
      p.slowMul = 1;
    }
  }
  if (p.poison > 0) {
    if (p.antidote > 0) {
      p.poison = 0;
      p.poisonTick = 0;
      p.poisonSource = '';
    } else {
      p.poison -= dt;
      p.poisonTick = (p.poisonTick || 0) + dt;
      if (p.poisonTick >= 0.5) {
        p.poisonTick = 0;
        p.takeDamage(2, {
          element: 'nature',
          source: p.poisonSource || 'poison',
          silent: true,
        });
      }
      if (p.poison <= 0) {
        p.poison = 0;
        p.poisonTick = 0;
        p.poisonSource = '';
      }
    }
  }
}

/** @param {import('../entities/Player.js').Player | null | undefined} p */
export function clearPlayerStatus(p) {
  if (!p) return;
  p.slow = 0;
  p.slowMul = 1;
  p.poison = 0;
  p.poisonTick = 0;
  p.poisonSource = '';
}

/**
 * Spore trip-pod and similar nature slows + poison.
 * @param {import('../entities/Player.js').Player} p
 * @param {{ slow?: number, slowDuration?: number, poison?: boolean }} def
 * @param {string} [source]
 */
export function applySporeTrapEffects(p, def, source = 'spore_trip') {
  if (!p || p.dead || p.extracted) return;
  const dur = def.slowDuration ?? 3;
  const frac = def.slow ?? 0;
  if (frac > 0) {
    p.slow = Math.max(p.slow || 0, dur);
    p.slowMul = Math.min(p.slowMul ?? 1, 1 - frac);
  }
  if (def.poison) {
    p.poison = Math.max(p.poison || 0, dur);
    p.poisonSource = source;
    p.poisonTick = 0;
  }
}

/**
 * Refresh slow while standing in spore bloom (duration refresh, not intensity stack).
 * @param {import('../entities/Player.js').Player} p
 * @param {number} moveSlow - fraction slowed (e.g. 0.15)
 * @param {number} [refreshSec]
 */
export function refreshSporeBloomSlow(p, moveSlow, refreshSec = 1.1) {
  if (!p || p.dead || p.extracted || moveSlow <= 0) return;
  p.slow = Math.max(p.slow || 0, refreshSec);
  p.slowMul = Math.min(p.slowMul ?? 1, 1 - moveSlow);
}