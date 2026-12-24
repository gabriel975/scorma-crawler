// @ts-check
/**
 * Armor set-hook helpers — Mending Pulse ICD, boss lifesteal, sync invariants.
 * Pure functions so unit tests can cover co-op non-double-fire without Phaser.
 */

/** Caster internal cooldown between Mending Pulses (seconds). */
export const MENDING_PULSE_CD = 7;

/** Recipient ICD — blocks stacking pulses from multiple Lifebinders. */
export const MENDING_PULSE_RECV_CD = 7;

export const MENDING_PULSE_RADIUS = 160;
export const MENDING_PULSE_DURATION = 4;
export const MENDING_PULSE_HEAL_FRAC = 0.15;

/** Boss lifesteal effectiveness vs normal enemies. */
export const BOSS_LIFESTEAL_MUL = 0.4;

/** Soft per-hit lifesteal cap against bosses (HP). */
export const BOSS_LIFESTEAL_HIT_CAP = 8;

/**
 * Whether a Lifebinder caster may fire Mending Pulse.
 * @param {{ stats?: { armorHook?: string }, mendingPulseCd?: number }} caster
 */
export function canStartMendingPulse(caster) {
  if (!caster || caster.stats?.armorHook !== 'mendingPulse') return false;
  return (caster.mendingPulseCd || 0) <= 0;
}

/**
 * Start caster-side pulse bookkeeping. Returns false if ICD blocked.
 * Does not apply ally HoT — callers do that via applyMendingHotToTarget.
 * @param {any} caster
 * @returns {{ ok: boolean, total?: number, duration?: number, rate?: number }}
 */
export function startMendingPulseState(caster) {
  if (!canStartMendingPulse(caster)) return { ok: false };
  caster.mendingPulseCd = MENDING_PULSE_CD;
  const total = (caster.stats?.hp || 100) * MENDING_PULSE_HEAL_FRAC;
  caster.mendingHot = MENDING_PULSE_DURATION;
  caster.mendingHotRate = total / MENDING_PULSE_DURATION;
  // Caster also consumes recipient ICD so a second healer can't stack on them immediately.
  caster.mendingRecvCd = MENDING_PULSE_RECV_CD;
  return { ok: true, total, duration: MENDING_PULSE_DURATION, rate: caster.mendingHotRate };
}

/**
 * Apply (or refresh) Mending Pulse HoT on a target. Honors recipient ICD so
 * 2+ Lifebinders in co-op cannot stack full pulses on the same player.
 * @param {any} target
 * @param {number} sourceMaxHp
 * @param {{ force?: boolean, diminish?: boolean }} [opts]
 * @returns {{ applied: boolean, diminished: boolean, rate: number }}
 */
export function applyMendingHotToTarget(target, sourceMaxHp, opts = {}) {
  if (!target || target.dead || target.extracted) {
    return { applied: false, diminished: false, rate: 0 };
  }
  const fullRate = ((Number(sourceMaxHp) || 100) * MENDING_PULSE_HEAL_FRAC) / MENDING_PULSE_DURATION;
  const onIcd = (target.mendingRecvCd || 0) > 0 || (target.mendingHot || 0) > 0;
  if (onIcd && !opts.force) {
    // Diminishing refresh: keep remaining HoT, do not reset to a full second pulse.
    if (opts.diminish && (target.mendingHot || 0) > 0) {
      return { applied: false, diminished: true, rate: target.mendingHotRate || 0 };
    }
    return { applied: false, diminished: true, rate: 0 };
  }
  target.mendingHot = MENDING_PULSE_DURATION;
  target.mendingHotRate = fullRate;
  target.mendingRecvCd = MENDING_PULSE_RECV_CD;
  return { applied: true, diminished: false, rate: fullRate };
}

/**
 * Tick mending ICD / recv CD timers.
 * @param {any} p
 * @param {number} dt
 */
export function tickMendingTimers(p, dt) {
  if (!p || !(dt > 0)) return;
  if (p.mendingPulseCd > 0) p.mendingPulseCd = Math.max(0, p.mendingPulseCd - dt);
  if (p.mendingRecvCd > 0) p.mendingRecvCd = Math.max(0, p.mendingRecvCd - dt);
}

/**
 * Lifesteal heal amount after boss tuning.
 * @param {number} damageDealt
 * @param {number} lifestealFrac
 * @param {boolean} isBoss
 */
export function lifestealHealAmount(damageDealt, lifestealFrac, isBoss = false) {
  const ls = Math.max(0, Number(lifestealFrac) || 0);
  const dmg = Math.max(0, Number(damageDealt) || 0);
  if (ls <= 0 || dmg <= 0) return 0;
  let heal = dmg * ls;
  if (isBoss) {
    heal *= BOSS_LIFESTEAL_MUL;
    heal = Math.min(heal, BOSS_LIFESTEAL_HIT_CAP);
  }
  return heal;
}

/**
 * Shadow Strike: consume post-dodge crit window. Returns whether crit is forced.
 * Authoritative on the attacking client; crit flag is sent in hit net messages.
 * @param {any} attacker
 */
export function consumeShadowStrike(attacker) {
  if (!attacker || attacker.stats?.armorHook !== 'shadowStrike') return false;
  if ((attacker.shadowStrikeT || 0) <= 0) return false;
  attacker.shadowStrikeT = 0;
  return true;
}

/**
 * Arcane Echo: every 4th spell. Caller increments cast count once before checking.
 * @param {any} caster
 * @param {number} castCount after increment
 */
export function shouldArcaneEcho(caster, castCount) {
  if (!caster || caster.stats?.armorHook !== 'arcaneEcho') return false;
  return castCount > 0 && castCount % 4 === 0;
}

/**
 * Build a net payload for mending pulse (host/client broadcast).
 * Visuals + heal use the same event so FX cannot desync from HoT.
 * @param {any} source
 */
export function mendingPulseNetPayload(source) {
  return {
    t: 'mending',
    hp: source?.stats?.hp || 100,
    x: source?.x || 0,
    y: source?.y || 0,
    from: source?.id,
  };
}
