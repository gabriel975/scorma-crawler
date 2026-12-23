// @ts-check
/**
 * Stash-only gemstone socketing / unsocketing / swapping.
 */
import { socketsForRarity, normalizeArmorInstance } from '../data/armor.js';
import { ITEMS, itemDef, makeItem } from '../data/items.js';

export function isGemItem(itemOrId) {
  const id = typeof itemOrId === 'string' ? itemOrId : itemOrId?.id;
  const d = ITEMS[id];
  return !!(d && d.type === 'gem');
}

function ensureSockets(armor) {
  const def = itemDef(armor);
  if (!def || def.type !== 'armor') return null;
  normalizeArmorInstance(armor, def);
  return def;
}

/**
 * Socket a gem into armor at index. Consumes one gem from stash list (mutates).
 * Returns { ok, error?, removed? } — removed is null when socket was empty.
 */
export function socketGem(armor, socketIndex, gemItem, stashList) {
  const def = ensureSockets(armor);
  if (!def) return { ok: false, error: 'Not armor' };
  const n = socketsForRarity(def.tier);
  if (socketIndex < 0 || socketIndex >= n) return { ok: false, error: 'Invalid socket' };
  if (!isGemItem(gemItem)) return { ok: false, error: 'Not a gem' };

  const gemId = gemItem.id;
  // Find and consume one from stash
  const idx = stashList.findIndex((i) => i && i.id === gemId && (i.qty || 1) > 0);
  if (idx < 0) return { ok: false, error: 'Gem not in stash' };

  const removed = armor.sockets[socketIndex] || null;
  armor.sockets[socketIndex] = gemId;

  const stack = stashList[idx];
  if ((stack.qty || 1) <= 1) stashList.splice(idx, 1);
  else stack.qty -= 1;

  if (removed) {
    // Return previous gem to stash
    const existing = stashList.find((i) => i && i.id === removed);
    if (existing) existing.qty = (existing.qty || 1) + 1;
    else stashList.push(makeItem(removed, 1));
  }
  return { ok: true, removed };
}

/** Remove gem at index; returns it to stash. */
export function unsocketGem(armor, socketIndex, stashList) {
  const def = ensureSockets(armor);
  if (!def) return { ok: false, error: 'Not armor' };
  const n = socketsForRarity(def.tier);
  if (socketIndex < 0 || socketIndex >= n) return { ok: false, error: 'Invalid socket' };
  const gid = armor.sockets[socketIndex];
  if (!gid) return { ok: false, error: 'Empty socket' };
  armor.sockets[socketIndex] = null;
  const existing = stashList.find((i) => i && i.id === gid);
  if (existing) existing.qty = (existing.qty || 1) + 1;
  else stashList.push(makeItem(gid, 1));
  return { ok: true, gemId: gid };
}

/** Swap gems between two sockets on the same piece, or between two armor pieces. */
export function swapGem(armorA, indexA, armorB, indexB) {
  const defA = ensureSockets(armorA);
  const defB = ensureSockets(armorB);
  if (!defA || !defB) return { ok: false, error: 'Not armor' };
  if (indexA < 0 || indexA >= socketsForRarity(defA.tier)) return { ok: false, error: 'Invalid socket A' };
  if (indexB < 0 || indexB >= socketsForRarity(defB.tier)) return { ok: false, error: 'Invalid socket B' };
  const tmp = armorA.sockets[indexA];
  armorA.sockets[indexA] = armorB.sockets[indexB];
  armorB.sockets[indexB] = tmp;
  return { ok: true };
}
