// @ts-check
import { ITEMS, itemDef, makeItem, gunStats, canAttachMod as baseCanAttach } from '../data/items.js';
import {
  attachedAt, setAttached, ensureWeaponArrays, canAttachMod, weaponAttachSlots,
} from './modUi.js';

/** Clamp live magazine ammo after attachment changes mag capacity. */
export function syncWeaponMag(weapon) {
  if (!weapon || ITEMS[weapon.id]?.type !== 'gun') return;
  ensureWeaponArrays(weapon);
  const cap = Math.max(0, Math.round(gunStats(weapon).mag || 0));
  if (weapon.mag == null) weapon.mag = cap;
  else weapon.mag = Math.min(Math.max(0, weapon.mag), cap);
}

/**
 * Put an attachment item into the bag; if it does not fit, return the overflow copy
 * so the caller can drop it on the ground (never silently destroy it).
 */
export function stashOrOverflow(inv, item) {
  if (!item) return null;
  const left = inv.add(item);
  if (left <= 0) return null;
  return { ...item, qty: left };
}

/**
 * Attach (or swap) a mod/rune/drone part onto a weapon during a raid.
 * `modItem` must currently live in the inventory (bag or equip).
 * Returns { ok, overflow: item|null, reason? }.
 */
export function attachModInRaid(inv, weapon, slotIndex, modItem, slotMeta = null) {
  if (!inv || !weapon || !modItem) return { ok: false, overflow: null, reason: 'missing' };
  ensureWeaponArrays(weapon);
  const meta = slotMeta || weaponAttachSlots(weapon)[slotIndex] || null;
  if (!canAttachMod(weapon, modItem, meta) && !baseCanAttach(weapon, modItem)) {
    return { ok: false, overflow: null, reason: 'incompatible' };
  }
  const wd = itemDef(weapon);
  const md = itemDef(modItem);
  if (wd?.type === 'gun' && md?.modType && meta?.slot) {
    const want = String(meta.slot).replace(/_l$|_r$/i, '');
    if (md.modType !== want && md.modType !== meta.slot) {
      return { ok: false, overflow: null, reason: 'wrong_slot' };
    }
  }

  const found = inv.find(modItem.uid);
  if (!found) return { ok: false, overflow: null, reason: 'not_found' };

  const prevId = attachedAt(weapon, slotIndex);
  // Remove one from inventory first so bag space frees up for the swapped-out part.
  const taken = inv.removeUid(modItem.uid, 1);
  if (!taken) return { ok: false, overflow: null, reason: 'not_found' };

  setAttached(weapon, slotIndex, taken.id);
  syncWeaponMag(weapon);

  let overflow = null;
  if (prevId) {
    overflow = stashOrOverflow(inv, makeItem(prevId));
  }
  return { ok: true, overflow, prevId: prevId || null };
}

/**
 * Detach a mod from a weapon mid-raid into the bag, or overflow for drop.
 * Returns { ok, overflow: item|null, detachedId? }.
 */
export function detachModInRaid(inv, weapon, slotIndex, slotMeta = null) {
  if (!inv || !weapon) return { ok: false, overflow: null };
  ensureWeaponArrays(weapon);
  const mid = attachedAt(weapon, slotIndex);
  if (!mid) return { ok: false, overflow: null, reason: 'empty' };

  // Drone module chips return with the module (stash parity).
  const chips = [];
  if (ITEMS[weapon.id]?.type === 'drone' && slotMeta?.drone === 'mod') {
    const pair = weapon.moduleAtts?.[slotMeta.index] || [];
    for (const cid of pair) if (cid) chips.push(cid);
    if (weapon.moduleAtts?.[slotMeta.index]) weapon.moduleAtts[slotMeta.index] = [null, null];
  }

  setAttached(weapon, slotIndex, null);
  syncWeaponMag(weapon);

  let overflow = stashOrOverflow(inv, makeItem(mid));
  for (const cid of chips) {
    const chipOverflow = stashOrOverflow(inv, makeItem(cid));
    // Prefer returning the first overflow; caller drops one at a time if needed.
    if (chipOverflow && !overflow) overflow = chipOverflow;
    else if (chipOverflow) {
      // Bag still full — merge into a multi-drop list via qty on a synthetic bag of overflows.
      overflow._extra = overflow._extra || [];
      overflow._extra.push(chipOverflow);
    }
  }
  return { ok: true, overflow, detachedId: mid };
}

/** Find the first compatible attach slot index on a weapon for a mod item (prefers empty). */
export function findAttachSlot(weapon, modItem, { preferEmpty = true } = {}) {
  ensureWeaponArrays(weapon);
  const slots = weaponAttachSlots(weapon);
  const md = itemDef(modItem);
  let occupied = -1;
  for (let i = 0; i < slots.length; i++) {
    const meta = slots[i];
    if (!canAttachMod(weapon, modItem, meta) && !baseCanAttach(weapon, modItem)) continue;
    if (md?.type === 'mod' && meta?.slot) {
      const want = String(meta.slot).replace(/_l$|_r$/i, '');
      if (md.modType && md.modType !== want && md.modType !== meta.slot) continue;
    }
    if (!attachedAt(weapon, i)) return i;
    if (preferEmpty && occupied < 0) occupied = i;
    else if (!preferEmpty && occupied < 0) occupied = i;
  }
  return occupied;
}
