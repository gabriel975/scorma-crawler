// @ts-check
import {
  COSMETICS, COSMETIC_SLOTS, COSMETIC_PRICES, DEFAULT_COSMETICS, getCosmetic, sanitizeCosmetics,
} from '../data/cosmetics.js';

function ensureFields(data) {
  if (!data || typeof data !== 'object') return;
  if (!Array.isArray(data.cosmeticOwned)) data.cosmeticOwned = [];
  if (typeof data.styleTokens !== 'number' || !Number.isFinite(data.styleTokens)) {
    data.styleTokens = Math.max(0, Math.floor(data.styleTokens || 0));
  } else {
    data.styleTokens = Math.max(0, Math.floor(data.styleTokens));
  }
}

/** Starter-tier + equipped non-none cosmetics are always owned. */
export function migrateCosmeticOwnership(data) {
  ensureFields(data);
  const owned = new Set(data.cosmeticOwned.filter((id) => typeof id === 'string' && COSMETICS[id]));
  for (const def of Object.values(COSMETICS)) {
    if (def.none || def.tier === 'starter') owned.add(def.id);
  }
  const eq = sanitizeCosmetics(data.cosmetics);
  for (const slot of COSMETIC_SLOTS) {
    const id = eq[slot];
    const def = COSMETICS[id];
    if (def && !def.none) owned.add(id);
  }
  data.cosmeticOwned = [...owned];
  return data;
}

export function ownsCosmetic(data, id) {
  if (!id || !COSMETICS[id]) return false;
  const def = COSMETICS[id];
  if (def.none || def.tier === 'starter') return true;
  ensureFields(data);
  return data.cosmeticOwned.includes(id);
}

export function cosmeticPrice(id) {
  const def = COSMETICS[id];
  if (!def || def.none || def.tier === 'starter') return 0;
  return COSMETIC_PRICES[id] ?? (def.tier === 'preview' ? 50 : 30);
}

/**
 * @returns {{ ok: boolean, reason?: string }}
 */
export function purchaseCosmetic(data, id) {
  if (!data || !id) return { ok: false, reason: 'invalid' };
  const def = COSMETICS[id];
  if (!def || def.none) return { ok: false, reason: 'invalid' };
  ensureFields(data);
  migrateCosmeticOwnership(data);
  if (ownsCosmetic(data, id)) return { ok: false, reason: 'owned' };
  const price = cosmeticPrice(id);
  if (data.styleTokens < price) return { ok: false, reason: 'funds' };
  data.styleTokens -= price;
  if (!data.cosmeticOwned.includes(id)) data.cosmeticOwned.push(id);
  return { ok: true };
}

/** Equip only if owned (or none). */
export function canEquipCosmetic(data, id, slot) {
  const def = getCosmetic(id, slot);
  if (def.none) return true;
  return ownsCosmetic(data, def.id);
}

export function equipCosmeticSlot(data, slot, id) {
  if (!COSMETIC_SLOTS.includes(slot)) return false;
  const def = getCosmetic(id, slot);
  if (!canEquipCosmetic(data, def.id, slot)) return false;
  data.cosmetics = sanitizeCosmetics({ ...data.cosmetics, [slot]: def.id });
  return true;
}