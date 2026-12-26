// @ts-check
/**
 * Pack / unpack visual appearance for lobby roster + portraits.
 * Older clients omitting these fields get armorless base + default cosmetics.
 */
import { sanitizeCosmetics, DEFAULT_COSMETICS } from '../data/cosmetics.js';
import { isArmorBroken, pieceById } from '../data/armor.js';
import { save } from '../systems/save.js';

/**
 * @typedef {object} Appearance
 * @property {object} cos
 * @property {string|null} ih
 * @property {string|null} iv
 * @property {string|null} ib
 * @property {number} dh
 * @property {number} dv
 * @property {number} db
 */

/**
 * @param {object} eq loadout / equip map
 * @param {object} [cosmetics]
 * @returns {Appearance}
 */
export function appearanceFromLoadout(eq = {}, cosmetics = null) {
  const slot = (s) => {
    const it = eq?.[s];
    if (!it?.id) return { id: null, dur: 0 };
    const def = pieceById(it.id);
    const dur = it.durability != null ? Number(it.durability) : (def?.durabilityMax ?? 0);
    return { id: it.id, dur: Math.round(dur) };
  };
  const h = slot('helmet');
  const v = slot('vest');
  const b = slot('boots');
  return {
    cos: sanitizeCosmetics(cosmetics || DEFAULT_COSMETICS),
    ih: h.id, iv: v.id, ib: b.id,
    dh: h.dur, dv: v.dur, db: b.dur,
  };
}

/**
 * @param {any} [data] save.data-like; defaults to live save
 * @returns {Appearance}
 */
export function appearanceFromSave(data = save.data) {
  return appearanceFromLoadout(data?.loadout || data?.eq || {}, data?.cosmetics);
}

/** Merge appearance fields onto a roster entry (mutates). */
export function applyAppearanceToRosterEntry(entry, app) {
  if (!entry || !app) return entry;
  entry.cos = sanitizeCosmetics(app.cos || DEFAULT_COSMETICS);
  entry.ih = app.ih || null;
  entry.iv = app.iv || null;
  entry.ib = app.ib || null;
  entry.dh = app.dh ?? 0;
  entry.dv = app.dv ?? 0;
  entry.db = app.db ?? 0;
  return entry;
}

/** Compact payload for hello / appearance messages. */
export function appearancePayload(app = appearanceFromSave()) {
  return {
    cos: app.cos,
    ih: app.ih, iv: app.iv, ib: app.ib,
    dh: app.dh, dv: app.dv, db: app.db,
  };
}

/** Portrait opts for drawPlayerPortrait / drawLookPortrait. */
export function portraitOptsFromAppearance(app) {
  const cos = sanitizeCosmetics(app?.cos || DEFAULT_COSMETICS);
  const setOf = (id) => (id ? (pieceById(id)?.set || null) : null);
  const broken = (id, dur) => {
    if (!id) return false;
    const def = pieceById(id);
    if (!def) return false;
    return isArmorBroken({ id, durability: dur ?? 0 }, { ...def, type: 'armor' });
  };
  return {
    ...cos,
    helmetSet: setOf(app?.ih),
    vestSet: setOf(app?.iv),
    bootsSet: setOf(app?.ib),
    helmetDmg: broken(app?.ih, app?.dh),
    vestDmg: broken(app?.iv, app?.dv),
    bootsDmg: broken(app?.ib, app?.db),
    hideHelmet: !!(cos.hat && cos.hat !== 'hat_none'),
  };
}
