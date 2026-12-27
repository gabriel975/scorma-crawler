/**
 * Armor System UI helpers — DEF/DR labels, slot cards, durability.
 * Combat owns computeArmorTotals; this module only reads and formats.
 */
import { ITEMS, itemDef } from '../data/items.js';
import {
  ARMOR_SLOTS, ARMOR_SETS, isArmorBroken, normalizeArmorInstance, pieceById, socketsForRarity,
} from '../data/armor.js';
import { computeArmorTotals, damageReduction } from '../systems/defense.js';

export { ARMOR_SLOTS };

/** Helmet / vest / boots from an equipment map. */
export function armorSlotsFrom(eq) {
  const src = eq && typeof eq === 'object' ? eq : {};
  return {
    helmet: src.helmet || null,
    vest: src.vest || null,
    boots: src.boots || null,
  };
}

/** Ensure armor keys exist on an equipment object (does not invent pieces). */
export function ensureArmorEquipSlots(eq) {
  if (!eq || typeof eq !== 'object') return eq;
  for (const slot of ARMOR_SLOTS) {
    if (eq[slot] === undefined) eq[slot] = null;
  }
  return eq;
}

/**
 * Numeric DEF for an entity. Enemy.def is the catalog object — never treat that as a number.
 * Player uses stats.def; live enemies use defense; remotes/drones use a numeric def.
 */
export function entityDefNumber(entity) {
  if (!entity) return 0;
  if (entity.stats && typeof entity.stats.def === 'number') return Math.max(0, entity.stats.def);
  if (typeof entity.defense === 'number') return Math.max(0, entity.defense);
  if (typeof entity.def === 'number') return Math.max(0, entity.def);
  return 0;
}

/** `DEF N · X% DR` */
export function formatDefDr(def) {
  const d = Math.max(0, Number(def) || 0);
  const dr = damageReduction(d);
  return `DEF ${Math.round(d)} · ${Math.round(dr * 100)}% DR`;
}

export function armorDurabilityMax(item, def = null) {
  const d = def || itemDef(item) || pieceById(item?.id);
  return Math.max(1, d?.durabilityMax || 1);
}

export function armorDurabilityValue(item, def = null) {
  if (!item) return 0;
  const max = armorDurabilityMax(item, def);
  const cur = item.durability != null ? Number(item.durability) : max;
  return Math.max(0, Math.min(max, cur));
}

export function armorDurabilityRatio(item, def = null) {
  if (!item) return 0;
  const max = armorDurabilityMax(item, def);
  return armorDurabilityValue(item, def) / max;
}

export function armorPieceBroken(item) {
  if (!item) return false;
  const def = itemDef(item);
  if (!def || def.type !== 'armor') {
    const piece = pieceById(item.id);
    if (!piece) return false;
    return isArmorBroken(item, { ...piece, type: 'armor', durabilityMax: piece.durabilityMax });
  }
  return isArmorBroken(item, def);
}

export function formatArmorDurability(item) {
  if (!item) return '—';
  const def = itemDef(item);
  const cur = Math.round(armorDurabilityValue(item, def));
  const max = Math.round(armorDurabilityMax(item, def));
  return armorPieceBroken(item) ? `Broken 0/${max}` : `${cur}/${max}`;
}

/**
 * Equipped helmet/vest/boots that are broken (0) or low (< lowRatio).
 * Used for Lobby / pre-raid Ready warnings — does not block deploy.
 * @returns {{ broken: {slot,name,ratio}[], low: {slot,name,ratio}[], hasWarning: boolean }}
 */
export function equippedArmorDurabilityWarnings(playerOrInv, { lowRatio = 0.2 } = {}) {
  const eq = armorSlotsFrom(resolveEq(playerOrInv));
  ensureArmorEquipSlots(eq);
  const broken = [];
  const low = [];
  for (const slot of ARMOR_SLOTS) {
    const item = eq[slot];
    if (!item) continue;
    const def = itemDef(item);
    if (!def || def.type !== 'armor') continue;
    normalizeArmorInstance(item, def);
    const ratio = armorDurabilityRatio(item, def);
    const name = def.name || slot;
    if (ratio <= 0 || isArmorBroken(item, def)) broken.push({ slot, name, ratio: 0 });
    else if (ratio < lowRatio) low.push({ slot, name, ratio });
  }
  return { broken, low, hasWarning: broken.length + low.length > 0 };
}

/** Short human label for Ready-button warning text. */
export function formatArmorDurabilityWarning(warn) {
  if (!warn?.hasWarning) return '';
  const parts = [];
  if (warn.broken.length) {
    parts.push(`Broken: ${warn.broken.map((p) => p.name).join(', ')}`);
  }
  if (warn.low.length) {
    parts.push(`Low: ${warn.low.map((p) => `${p.name} (${Math.round(p.ratio * 100)}%)`).join(', ')}`);
  }
  return parts.join(' · ');
}

function pieceCard(slot, item) {
  if (item) {
    const def = itemDef(item);
    if (def?.type === 'armor') normalizeArmorInstance(item, def);
  }
  const def = item ? itemDef(item) : null;
  const broken = armorPieceBroken(item);
  const sockets = Array.isArray(item?.sockets) ? item.sockets : [];
  const nSock = def ? socketsForRarity(def.tier) : 0;
  return {
    slot,
    item,
    def,
    name: def?.name || '',
    className: def ? (def.armorClass || '') : '',
    setId: def?.set || null,
    broken,
    empty: !item,
    ratio: item ? armorDurabilityRatio(item, def) : 0,
    durability: item ? armorDurabilityValue(item, def) : 0,
    durabilityMax: def ? armorDurabilityMax(item, def) : 0,
    sockets: Array.from({ length: nSock }, (_, i) => sockets[i] || null),
    icon: def?.icon || (slot === 'helmet' ? 'a_helmet' : slot === 'boots' ? 'a_boots' : 'a_vest'),
  };
}

function resolveEq(playerOrInv) {
  if (!playerOrInv) return {};
  if (playerOrInv.eq) return playerOrInv.eq;
  if (playerOrInv.inv?.eq) return playerOrInv.inv.eq;
  return {};
}

/**
 * HUD snapshot for the local player or an inventory.
 * Uses player.stats.def when present; otherwise computeArmorTotals.
 */
export function readArmorHud(playerOrInv) {
  const eq = armorSlotsFrom(resolveEq(playerOrInv));
  ensureArmorEquipSlots(eq);
  const stats = playerOrInv?.stats;
  let def = 0;
  let dr = 0;
  let setId = null;
  const totals = computeArmorTotals(eq);
  if (stats && typeof stats.def === 'number') {
    def = stats.def;
    dr = typeof stats.dr === 'number' ? stats.dr : damageReduction(def);
    setId = stats.armorSetId || totals.setId || null;
  } else {
    def = totals.totals.def;
    dr = totals.dr;
    setId = totals.setId;
  }
  const setName = setId && ARMOR_SETS[setId] ? ARMOR_SETS[setId].name : '';
  const pieces = ARMOR_SLOTS.map((slot) => pieceCard(slot, eq[slot]));
  return {
    def,
    dr,
    setId,
    setName,
    pieces,
    label: formatDefDr(def),
    brokenCount: pieces.filter((p) => p.broken).length,
  };
}

/** Squad mate DEF + armor condition from netState (def/dr/dh/dv/db/set) or live player. */
export function readMateArmor(mate) {
  if (!mate) return { def: 0, dr: 0, label: formatDefDr(0), condition: 'no armor', setName: '' };
  const def = entityDefNumber(mate);
  const dr = typeof mate.dr === 'number' ? mate.dr : (mate.stats?.dr ?? damageReduction(def));
  const setId = mate.set || mate.stats?.armorSetId || null;
  const setName = setId && ARMOR_SETS[setId] ? ARMOR_SETS[setId].name : '';
  let condition = 'no armor';
  if (mate.inv?.eq) {
    const hud = readArmorHud(mate);
    const worn = hud.pieces.filter((p) => !p.empty);
    if (!worn.length) condition = 'no armor';
    else if (worn.every((p) => p.broken)) condition = 'armor broken';
    else if (worn.some((p) => p.broken)) condition = 'damaged';
    else condition = 'ok';
  } else {
    const slots = [
      { id: mate.ih, dur: mate.dh },
      { id: mate.iv, dur: mate.dv },
      { id: mate.ib, dur: mate.db },
    ];
    const worn = slots.filter((s) => s.id);
    if (!worn.length) condition = 'no armor';
    else if (worn.every((s) => (Number(s.dur) || 0) <= 0)) condition = 'armor broken';
    else if (worn.some((s) => (Number(s.dur) || 0) <= 0)) condition = 'damaged';
    else condition = 'ok';
  }
  return {
    def,
    dr,
    label: formatDefDr(def),
    condition,
    setName,
  };
}

export function armorClassLabel(itemOrDef) {
  const d = itemOrDef?.type ? itemOrDef : itemDef(itemOrDef);
  if (!d || d.type !== 'armor') return '';
  const cls = d.armorClass;
  if (!cls) return d.set && ARMOR_SETS[d.set] ? ARMOR_SETS[d.set].name : '';
  return cls;
}

export function itemIsArmor(item) {
  const d = itemDef(item) || ITEMS[item?.id];
  return !!(d && d.type === 'armor');
}
