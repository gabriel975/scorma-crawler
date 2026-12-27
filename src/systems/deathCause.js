// @ts-check
/**
 * Turn raw damage `source` ids into readable death-screen labels.
 * Sources stay as machine ids on the wire / in combat; formatting happens at death UI.
 */
import { enemyDef } from '../data/enemies.js';

/** @type {Record<string, string>} */
const SOURCE_LABELS = {
  enemy: 'Enemy',
  rival: 'Rival',
  explosion: 'Explosion',
  prop: 'Explosive prop',
  volatile: 'Volatile blast',
  miasma: 'Miasma',
  toxic_air: 'Toxic air',
  'collapsed shaft': 'Collapsed shaft',
  'cave-in': 'Cave-in',
  hazard: 'Hazard',
  slag_surge: 'Slag Surge',
  spore_bloom: 'Spore Bloom',
  magma_tremors: 'Magma Tremors',
  astral_rift: 'Astral Rift',
  archon_fissure: 'Archon fissure',
  steam_vent: 'Steam vent',
  spore_trip: 'Spore trip',
  flame_glyph: 'Flame glyph',
  void_pulse: 'Void pulse',
  burn: 'Burn',
  poison: 'Poison',
  'bled out': 'Bled out',
  'lost to the dark': 'Lost to the dark',
  'squad wiped': 'Squad wiped',
  'abandoned the raid': 'Abandoned the raid',
  'raid ended': 'Raid ended',
  died: 'Died',
  left: 'Left',
};

/**
 * Title-case a snake/kebab/space id when no better label exists.
 * @param {string} raw
 * @returns {string}
 */
export function humanizeId(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  return s
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Resolve a single damage source to a player-facing label.
 * @param {unknown} source
 * @returns {string}
 */
export function deathCauseLabel(source) {
  if (source == null) return '';
  const raw = String(source).trim();
  if (!raw) return '';
  if (SOURCE_LABELS[raw]) return SOURCE_LABELS[raw];
  const def = enemyDef(raw);
  if (def?.name) return def.name;
  // Already a display phrase / player name (spaces, capitals, punctuation).
  if (/[A-Z]/.test(raw) || /\s/.test(raw) || raw.includes(',')) return raw;
  return humanizeId(raw);
}

/**
 * Format the death-screen cause line.
 * @param {unknown} source - raw combat source (enemy type, trap kind, player name, …)
 * @param {{ bledOut?: boolean, downedBy?: unknown }} [opts]
 * @returns {string}
 */
export function formatDeathCause(source, opts = {}) {
  const bledOut = !!opts.bledOut;
  const downerRaw = bledOut
    ? (opts.downedBy != null && String(opts.downedBy).trim() !== '' ? opts.downedBy : source)
    : source;
  // Direct "bled out" with no downer recorded.
  if (bledOut) {
    const downer = deathCauseLabel(downerRaw);
    if (!downer || /^bled out$/i.test(String(downerRaw).trim())) return 'Bled out';
    return `Bled out (${downer})`;
  }
  if (source == null || String(source).trim() === '') return '';
  if (/^bled out$/i.test(String(source).trim())) {
    const downer = deathCauseLabel(opts.downedBy);
    return downer ? `Bled out (${downer})` : 'Bled out';
  }
  return deathCauseLabel(source);
}
