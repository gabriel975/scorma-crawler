// @ts-check
import { ITEMS } from '../data/items.js';

export const KEY_FOR_DOOR = {
  vault: 'key_boss',
  armory: 'key_armory',
  arcane: 'key_arcane',
  supply: 'key_supply',
};

export function doorLabel(kind, biomeName) {
  if (kind === 'armory') return 'Armory';
  if (kind === 'arcane') return 'Arcane Shrine';
  if (kind === 'supply') return 'Supply Locker';
  return `${biomeName || 'Boss'} Vault`;
}

function isMaster(item) {
  return item?.id === 'key_master' && (item.uses == null || item.uses > 0);
}

/**
 * Find a key that opens this door/hatch. Master key works on any lock.
 * @param {any} inv
 * @param {{ id?: string, map?: any, hatch?: boolean }} [opts]
 */
export function findKey(inv, { id, map = null, hatch = false } = {}) {
  const items = inv.allItems();
  if (hatch) {
    const hatchKey = items.find((i) => i.id === 'key_hatch');
    if (hatchKey) return hatchKey;
  } else if (id === 'key_boss') {
    const boss = items.find((i) => (i.id === 'key_boss' || i.id === 'key_vault') && (!map || i.map === map));
    if (boss) return boss;
  } else if (id) {
    const k = items.find((i) => i.id === id);
    if (k) return k;
  }
  return items.find(isMaster) || null;
}

/** Consume one use of a key. Master keys decrement uses; others are removed. */
export function spendKey(inv, item) {
  if (!item) return false;
  if (item.id === 'key_master') {
    const uses = (item.uses != null ? item.uses : 3) - 1;
    item.uses = uses;
    if (uses <= 0) inv.removeUid(item.uid, 1);
    return true;
  }
  inv.removeUid(item.uid, 1);
  return true;
}

export function keyName(item) {
  const d = item && ITEMS[item.id];
  return d?.name || item?.id || 'key';
}
