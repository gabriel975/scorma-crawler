// @ts-check
/**
 * Shift-click quick-transfer routing for lobby Stash/Loadout and in-raid inventory.
 * Pure helpers so unit tests can cover routing without DOM/Phaser.
 */
import { ITEMS, itemDef, itemValue, canAttachMod } from '../data/items.js';
import {
  WEAPON_SLOTS,
  isWeaponItem,
  isQuickUseItem,
  slotAccepts,
  armorSlotFor,
} from './inventory.js';
import { findAttachSlot, attachModInRaid } from './raidMods.js';
import { canAttachMod as modUiCanAttach } from './modUi.js';
import {
  STASH_BASE_SLOTS,
  depositToStash,
  canDepositToStash,
} from './stashCapacity.js';

/** Sum of itemValue across currently displayed items (qty + attachment value). */
export function sumDisplayedItemValues(items) {
  let total = 0;
  for (const it of items || []) {
    if (!it) continue;
    total += itemValue(it) || 0;
  }
  return total;
}

/**
 * Push an item into a stash array, stacking into existing stacks up to def.stack.
 * Default force=true so bag-shrink / extract paths never delete items.
 * Pass force=false (+ maxSlots) for voluntary deposits that must respect the cap.
 * @returns {{ ok: boolean, reason?: string, overflow?: boolean }}
 */
export function addToStash(stash, item, {
  force = true,
  maxSlots = STASH_BASE_SLOTS,
} = {}) {
  if (!item || !stash) return { ok: false, reason: 'missing' };
  return depositToStash(stash, item, { force, maxSlots });
}

function isAttachItem(item) {
  const t = itemDef(item)?.type;
  return t === 'mod' || t === 'rune' || t === 'drone_attach' || t === 'drone_module' || t === 'drone_mod_attach';
}

/**
 * Decide where a stash item should go in the lobby loadout.
 * Returns { type: 'equip'|'stack-quick'|'bag', slot? }.
 */
export function routeStashToLoadout(inv, item) {
  if (!inv || !item) return { type: 'bag' };
  const d = itemDef(item);
  if (!d) return { type: 'bag' };

  if (isWeaponItem(item)) {
    for (const slot of WEAPON_SLOTS) {
      if (!inv.eq[slot] && slotAccepts(slot, item, inv.kitDef())) return { type: 'equip', slot };
    }
    return { type: 'bag' };
  }

  if (d.type === 'kit') {
    if (!inv.eq.kit && slotAccepts('kit', item, inv.kitDef())) return { type: 'equip', slot: 'kit' };
    return { type: 'bag' };
  }

  if (d.type === 'armor') {
    const slot = armorSlotFor(item);
    if (slot && !inv.eq[slot] && slotAccepts(slot, item, inv.kitDef())) {
      return { type: 'equip', slot };
    }
    return { type: 'bag' };
  }

  if (isQuickUseItem(item)) {
    const max = d.stack || 1;
    if (max > 1 && d.type !== 'drone') {
      for (const slot of inv.activeQuickSlots()) {
        const cur = inv.eq[slot];
        if (!cur || cur.id !== item.id || cur.qty >= max) continue;
        if (d.type === 'key' && cur.map !== item.map) continue;
        return { type: 'stack-quick', slot };
      }
    }
    for (const slot of inv.activeQuickSlots()) {
      if (inv.eq[slot]) continue;
      if (!slotAccepts(slot, item, inv.kitDef())) continue;
      if (d.type === 'drone' && inv.equippedDrone()) continue;
      return { type: 'equip', slot };
    }
    return { type: 'bag' };
  }

  return { type: 'bag' };
}

/**
 * Apply stash → loadout transfer. Mutates stash + inv.
 * Returns { ok, reason? }.
 */
export function transferStashToLoadout(stash, inv, item) {
  if (!stash || !inv || !item) return { ok: false, reason: 'missing' };
  const idx = stash.findIndex((i) => i && i.uid === item.uid);
  if (idx < 0) return { ok: false, reason: 'not_found' };
  const route = routeStashToLoadout(inv, item);

  if (route.type === 'stack-quick') {
    const cur = inv.eq[route.slot];
    const max = itemDef(item).stack || 1;
    const room = max - cur.qty;
    const take = Math.min(room, item.qty);
    cur.qty += take;
    item.qty -= take;
    if (item.qty <= 0) stash.splice(idx, 1);
    return { ok: true, dest: route.slot };
  }

  if (route.type === 'equip') {
    stash.splice(idx, 1);
    inv.eq[route.slot] = item;
    for (const ov of inv.ensureBagSlots()) addToStash(stash, ov);
    for (const ov of inv.trimInactiveSlots()) addToStash(stash, ov);
    return { ok: true, dest: route.slot };
  }

  // bag
  if (!inv.canFit(item)) return { ok: false, reason: 'full' };
  stash.splice(idx, 1);
  const left = inv.add(item);
  if (left > 0) addToStash(stash, { ...item, qty: left });
  return { ok: true, dest: 'bag' };
}

/**
 * Loadout/bag/equip → stash (voluntary — respects stash slot cap).
 * @param {object[]} stash
 * @param {import('./inventory.js').Inventory} inv
 * @param {string} uid
 * @param {{ maxSlots?: number }} [opts]
 */
export function transferLoadoutToStash(stash, inv, uid, { maxSlots = STASH_BASE_SLOTS } = {}) {
  if (!stash || !inv || !uid) return { ok: false, reason: 'missing' };
  const found = inv.find(uid);
  if (!found) return { ok: false, reason: 'not_found' };
  if (!canDepositToStash(stash, found.item, maxSlots)) {
    return { ok: false, reason: 'stash_full' };
  }
  const it = inv.removeUid(uid);
  if (!it) return { ok: false, reason: 'not_found' };
  const res = addToStash(stash, it, { force: false, maxSlots });
  if (!res.ok) {
    // Restore into inventory if deposit somehow failed after remove.
    inv.add(it);
    return { ok: false, reason: 'stash_full' };
  }
  // Bag/quick shrink overflow is forced (never delete).
  for (const ov of inv.ensureBagSlots()) addToStash(stash, ov, { force: true, maxSlots });
  for (const ov of inv.trimInactiveSlots()) addToStash(stash, ov, { force: true, maxSlots });
  return { ok: true, item: it };
}

/**
 * Raid bag → preferred equip / attach target.
 * Returns a plan; caller applies attach via attachModInRaid when needed.
 */
export function routeRaidBagItem(inv, item, { activeSlot = null, preferAttach = true } = {}) {
  if (!inv || !item) return { type: 'none' };
  const d = itemDef(item);
  if (!d) return { type: 'none' };

  if (preferAttach && isAttachItem(item)) {
    const order = [];
    if (activeSlot && inv.eq[activeSlot] && WEAPON_SLOTS.includes(activeSlot)) {
      order.push(inv.eq[activeSlot]);
    }
    for (const slot of WEAPON_SLOTS) {
      const w = inv.eq[slot];
      if (w && !order.includes(w)) order.push(w);
    }
    // Also allow attaching onto equipped drone in quick slots.
    for (const slot of inv.activeQuickSlots()) {
      const w = inv.eq[slot];
      if (w && ITEMS[w.id]?.type === 'drone' && !order.includes(w)) order.push(w);
    }
    for (const weapon of order) {
      if (!modUiCanAttach(weapon, item) && !canAttachMod(weapon, item)) continue;
      const idx = findAttachSlot(weapon, item, { preferEmpty: true });
      if (idx >= 0) return { type: 'attach', weapon, slotIndex: idx };
    }
  }

  if (d.type === 'armor') {
    const slot = armorSlotFor(item);
    if (slot && !inv.eq[slot] && slotAccepts(slot, item, inv.kitDef())) {
      return { type: 'equip', slot };
    }
    return { type: 'none' };
  }

  if (isWeaponItem(item)) {
    for (const slot of WEAPON_SLOTS) {
      if (!inv.eq[slot] && slotAccepts(slot, item, inv.kitDef())) return { type: 'equip', slot };
    }
    return { type: 'none' };
  }

  if (isQuickUseItem(item)) {
    const max = d.stack || 1;
    if (max > 1 && d.type !== 'drone') {
      for (const slot of inv.activeQuickSlots()) {
        const cur = inv.eq[slot];
        if (!cur || cur.id !== item.id || cur.qty >= max) continue;
        return { type: 'stack-quick', slot };
      }
    }
    for (const slot of inv.activeQuickSlots()) {
      if (inv.eq[slot]) continue;
      if (!slotAccepts(slot, item, inv.kitDef())) continue;
      if (d.type === 'drone' && inv.equippedDrone()) continue;
      return { type: 'equip', slot };
    }
    return { type: 'none' };
  }

  return { type: 'none' };
}

/**
 * Apply raid bag → equip/attach. Mutates inv.
 * Returns { ok, dest?, overflow?, reason? }.
 */
export function transferRaidBagToEquip(inv, item, opts = {}) {
  if (!inv || !item) return { ok: false, reason: 'missing' };
  const found = inv.find(item.uid);
  if (!found || found.where !== 'bag') return { ok: false, reason: 'not_in_bag' };
  const route = routeRaidBagItem(inv, item, opts);

  if (route.type === 'attach') {
    const result = attachModInRaid(inv, route.weapon, route.slotIndex, item);
    if (!result.ok) return { ok: false, reason: result.reason || 'attach_failed' };
    return { ok: true, dest: 'attach', overflow: result.overflow || null };
  }

  if (route.type === 'stack-quick') {
    const cur = inv.eq[route.slot];
    const max = itemDef(item).stack || 1;
    const room = max - cur.qty;
    const take = Math.min(room, item.qty);
    cur.qty += take;
    if (take >= item.qty) inv.bag[found.index] = null;
    else item.qty -= take;
    return { ok: true, dest: route.slot };
  }

  if (route.type === 'equip') {
    if (!inv.equip(item.uid, route.slot)) return { ok: false, reason: 'equip_failed' };
    return { ok: true, dest: route.slot };
  }

  return { ok: false, reason: 'no_dest' };
}

/** Equipped / weapon / quick-use → bag. */
export function transferRaidEquipToBag(inv, uid) {
  if (!inv || !uid) return { ok: false, reason: 'missing' };
  const f = inv.find(uid);
  if (!f || f.where === 'bag' || f.where === 'kit') return { ok: false, reason: 'bad_source' };
  if (inv.firstFreeBagSlot() < 0) {
    // Allow if stackable into existing bag stack.
    const d = itemDef(f.item);
    const max = d?.stack || 1;
    if (max <= 1) return { ok: false, reason: 'full' };
    let room = 0;
    for (const b of inv.bag) {
      if (b && b.id === f.item.id && b.qty < max) room += max - b.qty;
    }
    if (room < f.item.qty) return { ok: false, reason: 'full' };
    const it = inv.removeUid(uid);
    if (!it) return { ok: false, reason: 'not_found' };
    inv.add(it);
    return { ok: true, dest: 'bag' };
  }
  if (!inv.unequip(f.where)) return { ok: false, reason: 'unequip_failed' };
  return { ok: true, dest: 'bag' };
}

/**
 * Loot container / corpse panel → inventory via direct pickup routing (addLoot).
 * Mutates lootList + inv. Returns { ok, left?, reason? }.
 */
export function transferLootToInventory(inv, lootList, uid) {
  if (!inv || !lootList || !uid) return { ok: false, reason: 'missing' };
  const idx = lootList.findIndex((i) => i && i.uid === uid);
  if (idx < 0) return { ok: false, reason: 'not_found' };
  const item = lootList[idx];
  if (!inv.canFitLoot(item)) return { ok: false, reason: 'full' };
  const left = inv.addLoot(item);
  if (left <= 0) {
    lootList.splice(idx, 1);
    return { ok: true, left: 0 };
  }
  item.qty = left;
  return { ok: true, left };
}
