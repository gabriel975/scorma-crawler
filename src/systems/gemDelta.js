// @ts-check
/**
 * Gem socket before→after stat delta preview.
 * Uses live computeArmorTotals so set %DEF and equipped context are accurate.
 */
import { ARMOR_SLOTS, gemStats, normalizeArmorInstance, socketsForRarity } from '../data/armor.js';
import { ITEMS, itemDef } from '../data/items.js';
import { computeArmorTotals, damageReduction } from './defense.js';
import { isGemItem } from './sockets.js';

/** Human labels for armor/gem stats shown in the delta preview. */
export const GEM_DELTA_LABELS = {
  def: 'DEF',
  dr: 'DR',
  hp: 'Max HP',
  mana: 'Max Mana',
  manaRegen: 'Mana Regen',
  weaponDamage: 'Weapon DMG',
  spellDamage: 'Spell DMG',
  cooldownReduction: 'CDR',
  critChance: 'Crit',
  critDamage: 'Crit DMG',
  moveSpeed: 'Move Speed',
  staminaRegen: 'Stamina Regen',
  dodgeCost: 'Dodge Cost',
  noise: 'Noise',
  attackSpeed: 'Attack Speed',
  lifesteal: 'Lifesteal',
  healingPower: 'Healing',
  reviveSpeed: 'Revive Speed',
  revivedHp: 'Revived HP',
  knockbackResist: 'KB Resist',
  fireRate: 'Fire Rate',
  droneDamage: 'Drone DMG',
  droneHp: 'Drone HP',
  droneCd: 'Drone CD',
  lootSpeed: 'Loot Speed',
};

/** Fraction stats displayed as percent points (0.08 → 8%). */
const PCT_KEYS = new Set([
  'weaponDamage', 'spellDamage', 'cooldownReduction', 'critChance', 'critDamage',
  'moveSpeed', 'staminaRegen', 'dodgeCost', 'noise', 'attackSpeed', 'lifesteal',
  'healingPower', 'reviveSpeed', 'revivedHp', 'knockbackResist', 'fireRate',
  'droneDamage', 'droneHp', 'droneCd', 'lootSpeed', 'manaRegen',
]);

/**
 * Deep-clone equipped armor map for dry-run socketing (preserves sockets arrays).
 * @param {object|null|undefined} equipped
 */
export function cloneEquippedArmor(equipped) {
  const out = {};
  for (const slot of ARMOR_SLOTS) {
    const it = equipped?.[slot];
    if (!it) {
      out[slot] = null;
      continue;
    }
    out[slot] = {
      ...it,
      sockets: Array.isArray(it.sockets) ? it.sockets.slice() : [],
    };
  }
  return out;
}

/**
 * Find which equip slot (if any) holds this armor instance.
 * @param {object} equipped
 * @param {object} armor
 * @returns {string|null}
 */
export function findEquippedArmorSlot(equipped, armor) {
  if (!armor) return null;
  for (const slot of ARMOR_SLOTS) {
    const it = equipped?.[slot];
    if (!it) continue;
    if (armor.uid && it.uid === armor.uid) return slot;
    if (!armor.uid && it === armor) return slot;
  }
  return null;
}

/**
 * Apply a hypothetical gem id into a cloned armor at socketIndex.
 * @returns {{ ok: boolean, error?: string, armor?: object, replaced?: string|null }}
 */
export function simulateSocket(armor, socketIndex, gemId) {
  const def = itemDef(armor);
  if (!def || def.type !== 'armor') return { ok: false, error: 'Not armor' };
  if (!isGemItem(gemId) && !(typeof gemId === 'string' && gemStats(gemId))) {
    return { ok: false, error: 'Not a gem' };
  }
  const id = typeof gemId === 'string' ? gemId : gemId?.id;
  if (!id || !gemStats(id)) return { ok: false, error: 'Unknown gem' };
  const clone = {
    ...armor,
    sockets: Array.isArray(armor.sockets) ? armor.sockets.slice() : [],
  };
  normalizeArmorInstance(clone, def);
  const n = socketsForRarity(def.tier || def.rarity || 'common');
  if (socketIndex < 0 || socketIndex >= n) return { ok: false, error: 'Invalid socket' };
  const replaced = clone.sockets[socketIndex] || null;
  clone.sockets[socketIndex] = id;
  return { ok: true, armor: clone, replaced };
}

/**
 * @param {object|null|undefined} equipped
 * @param {object} [opts]
 * @returns {Record<string, number>}
 */
function snapshotTotals(equipped, opts = {}) {
  const result = computeArmorTotals(equipped || {}, opts);
  /** @type {Record<string, number>} */
  const totals = { ...(result.totals || {}) };
  totals.dr = result.dr != null ? result.dr : damageReduction(totals.def || 0);
  return totals;
}

/**
 * Build numeric before/after/delta map for relevant keys.
 * @param {object} before
 * @param {object} after
 * @returns {Record<string, { before: number, after: number, delta: number }>}
 */
export function diffArmorTotals(before, after) {
  const keys = new Set([...Object.keys(before || {}), ...Object.keys(after || {})]);
  /** @type {Record<string, { before: number, after: number, delta: number }>} */
  const deltas = {};
  for (const k of keys) {
    const b = Number(before?.[k]) || 0;
    const a = Number(after?.[k]) || 0;
    const d = a - b;
    if (Math.abs(d) < 1e-9) continue;
    deltas[k] = { before: b, after: a, delta: d };
  }
  return deltas;
}

/**
 * Format one delta entry for UI: `{ key, text, sign: 'up'|'down'|'flat', raw }`.
 * @param {string} key
 * @param {{ before: number, after: number, delta: number }} entry
 */
export function formatDeltaEntry(key, entry) {
  const label = GEM_DELTA_LABELS[key] || key;
  const d = entry.delta;
  const sign = d > 0 ? 'up' : d < 0 ? 'down' : 'flat';
  let text;
  if (key === 'dr') {
    const pct = d * 100;
    const abs = Math.abs(pct);
    const shown = abs >= 10 ? abs.toFixed(0) : abs.toFixed(1);
    text = `${d > 0 ? '+' : '−'}${shown}% ${label}`;
  } else if (PCT_KEYS.has(key)) {
    const pct = d * 100;
    const abs = Math.abs(pct);
    const shown = Number.isInteger(abs) || Math.abs(abs - Math.round(abs)) < 1e-6
      ? String(Math.round(abs))
      : abs.toFixed(1);
    text = `${d > 0 ? '+' : '−'}${shown}% ${label}`;
  } else {
    const abs = Math.abs(d);
    const shown = Number.isInteger(abs) || Math.abs(abs - Math.round(abs)) < 1e-6
      ? String(Math.round(abs))
      : abs.toFixed(1);
    text = `${d > 0 ? '+' : '−'}${shown} ${label}`;
  }
  return { key, text, sign, raw: entry };
}

/** Preferred display order for delta rows. */
const DELTA_ORDER = [
  'def', 'dr', 'hp', 'mana', 'weaponDamage', 'spellDamage', 'critChance', 'critDamage',
  'moveSpeed', 'lifesteal', 'healingPower', 'cooldownReduction', 'manaRegen',
  'staminaRegen', 'attackSpeed', 'fireRate', 'knockbackResist', 'dodgeCost', 'noise',
  'reviveSpeed', 'revivedHp', 'droneDamage', 'droneHp', 'droneCd', 'lootSpeed',
];

/**
 * @param {Record<string, {before:number,after:number,delta:number}>} deltas
 * @returns {{ key: string, text: string, sign: string, raw: object }[]}
 */
export function formatDeltaList(deltas) {
  const keys = Object.keys(deltas || {});
  keys.sort((a, b) => {
    const ia = DELTA_ORDER.indexOf(a);
    const ib = DELTA_ORDER.indexOf(b);
    if (ia < 0 && ib < 0) return a.localeCompare(b);
    if (ia < 0) return 1;
    if (ib < 0) return -1;
    return ia - ib;
  });
  return keys.map((k) => formatDeltaEntry(k, deltas[k]));
}

/**
 * Preview socketing `gemId` into `armor` at `socketIndex`.
 * When the piece is currently equipped, uses full live loadout totals (set bonuses included).
 * Otherwise compares a solo-piece loadout so piece DEF + gem stats still use real formulas.
 *
 * @param {object} [opts]
 * @param {object} [opts.armor]
 * @param {number} [opts.socketIndex]
 * @param {string|object} [opts.gemId] - gem id or gem item
 * @param {object} [opts.equipped] - current helmet/vest/boots map
 * @param {object} [opts.totalsOpts] - passed to computeArmorTotals (skillDef, etc.)
 * @returns {{
 *   ok: boolean,
 *   error?: string,
 *   replaced?: string|null,
 *   deltas: Record<string,{before:number,after:number,delta:number}>,
 *   lines: {key:string,text:string,sign:string,raw:object}[],
 *   before: Record<string, number>,
 *   after: Record<string, number>,
 *   equippedContext: boolean,
 * }}
 */
export function previewGemSocketDelta({
  armor = null, socketIndex = -1, gemId = null, equipped = null, totalsOpts = {},
} = {}) {
  const id = typeof gemId === 'string' ? gemId : gemId?.id;
  const sim = simulateSocket(armor, socketIndex, id);
  if (!sim.ok) {
    return {
      ok: false,
      error: sim.error,
      replaced: null,
      /** @type {Record<string, { before: number, after: number, delta: number }>} */
      deltas: {},
      lines: [],
      /** @type {Record<string, number>} */
      before: {},
      /** @type {Record<string, number>} */
      after: {},
      equippedContext: false,
    };
  }

  const slot = findEquippedArmorSlot(equipped, armor);
  let beforeEq;
  let afterEq;
  let equippedContext = false;

  if (slot) {
    equippedContext = true;
    beforeEq = cloneEquippedArmor(equipped);
    afterEq = cloneEquippedArmor(equipped);
    afterEq[slot] = sim.armor;
  } else {
    // Solo piece context — still runs through computeArmorTotals / DR formula.
    const def = itemDef(armor);
    const empty = { helmet: null, vest: null, boots: null };
    const pieceSlot = def?.slot && ARMOR_SLOTS.includes(def.slot) ? def.slot : 'vest';
    beforeEq = { ...empty, [pieceSlot]: { ...armor, sockets: Array.isArray(armor.sockets) ? armor.sockets.slice() : [] } };
    normalizeArmorInstance(beforeEq[pieceSlot], def);
    afterEq = { ...empty, [pieceSlot]: sim.armor };
  }

  const before = snapshotTotals(beforeEq, totalsOpts);
  const after = snapshotTotals(afterEq, totalsOpts);
  const deltas = diffArmorTotals(before, after);
  return {
    ok: true,
    replaced: sim.replaced,
    deltas,
    lines: formatDeltaList(deltas),
    before,
    after,
    equippedContext,
  };
}

/**
 * Convenience: first empty socket or first occupied (swap target), matching drag-attach.
 * @param {object} armor
 * @param {string|object} gemId
 * @param {object|null} [equipped]
 * @param {{ totalsOpts?: object }} [opts]
 */
export function previewGemOntoArmor(armor, gemId, equipped = null, opts = {}) {
  const def = itemDef(armor);
  if (!def || def.type !== 'armor') {
    return { ok: false, error: 'Not armor', lines: [], deltas: {} };
  }
  normalizeArmorInstance(armor, def);
  const n = socketsForRarity(def.tier || def.rarity || 'common');
  if (n <= 0) return { ok: false, error: 'No sockets', lines: [], deltas: {} };
  let socketIndex = -1;
  let occupied = -1;
  for (let i = 0; i < n; i++) {
    if (!armor.sockets[i]) { socketIndex = i; break; }
    if (occupied < 0) occupied = i;
  }
  if (socketIndex < 0) socketIndex = occupied;
  if (socketIndex < 0) return { ok: false, error: 'No sockets', lines: [], deltas: {} };
  return previewGemSocketDelta({
    armor, socketIndex, gemId, equipped, totalsOpts: opts?.totalsOpts,
  });
}

void ITEMS;
