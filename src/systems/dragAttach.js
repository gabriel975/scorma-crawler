// @ts-check
/**
 * Drag-to-attach: drop a mod/rune/drone part/gem onto a compatible host item
 * instead of swapping slots. Reuses modUi / raidMods / sockets validation.
 */
import { ITEMS, itemDef, makeItem, canAttachMod as baseCanAttach } from '../data/items.js';
import { socketsForRarity, normalizeArmorInstance } from '../data/armor.js';
import {
  attachedAt, setAttached, ensureWeaponArrays, canAttachMod as modUiCanAttach,
  weaponAttachSlots,
} from './modUi.js';
import { findAttachSlot, attachModInRaid, syncWeaponMag } from './raidMods.js';
import { isGemItem, socketGem } from './sockets.js';
import { addToStash } from './quickTransfer.js';
import {
  STASH_BASE_SLOTS,
  canDepositToStash,
  getStashMaxSlots,
} from './stashCapacity.js';

/** Items that can be dragged onto a host to attach/socket. */
export function isAttachDragItem(item) {
  const t = itemDef(item)?.type;
  return t === 'mod' || t === 'rune'
    || t === 'drone_attach' || t === 'drone_module' || t === 'drone_mod_attach'
    || t === 'gem';
}

/** Host types that accept attachments (not gems — those use armor sockets). */
export function isAttachHostItem(item) {
  const t = itemDef(item)?.type;
  return t === 'gun' || t === 'magic' || t === 'drone' || t === 'drone_module' || t === 'tool';
}

/**
 * Collect attached upgrade ids on an item (mods, runes, drone parts, gems).
 * @returns {string[]}
 */
export function listAttachedIds(item) {
  if (!item) return [];
  const d = itemDef(item);
  if (!d) return [];
  const out = [];
  const push = (id) => { if (id && typeof id === 'string') out.push(id); };
  if (d.type === 'gun') {
    for (const id of item.mods || []) push(id);
    for (const id of item.modsR || []) push(id);
  } else if (d.type === 'magic') {
    for (const id of item.runes || []) push(id);
  } else if (d.type === 'drone') {
    for (const id of item.attachments || []) push(id);
    for (const id of item.modules || []) push(id);
    for (const pair of item.moduleAtts || []) {
      for (const id of pair || []) push(id);
    }
  } else if (d.type === 'drone_module') {
    for (const id of item.modAttachments || []) push(id);
  } else if (d.type === 'tool') {
    push(item.toolMod);
  } else if (d.type === 'armor') {
    for (const id of item.sockets || []) push(id);
  }
  return out;
}

/** First empty gem socket, or first occupied if full (for swap). -1 if no sockets. */
export function findGemSocket(armor, { preferEmpty = true } = {}) {
  const def = itemDef(armor);
  if (!def || def.type !== 'armor') return -1;
  normalizeArmorInstance(armor, def);
  const n = socketsForRarity(def.tier || def.rarity || 'common');
  if (n <= 0) return -1;
  let occupied = -1;
  for (let i = 0; i < n; i++) {
    if (!armor.sockets[i]) return i;
    if (preferEmpty && occupied < 0) occupied = i;
    else if (!preferEmpty && occupied < 0) occupied = i;
  }
  return occupied;
}

/**
 * True if dropping `dragItem` onto `hostItem` should attach (not swap).
 * Gems are Stash-only (`allowGems`).
 */
export function canDragAttachOnto(dragItem, hostItem, { allowGems = true } = {}) {
  if (!dragItem || !hostItem || dragItem.uid === hostItem.uid) return false;
  if (isGemItem(dragItem)) {
    if (!allowGems) return false;
    return findGemSocket(hostItem) >= 0;
  }
  if (!isAttachDragItem(dragItem) || !isAttachHostItem(hostItem)) return false;
  if (!modUiCanAttach(hostItem, dragItem) && !baseCanAttach(hostItem, dragItem)) return false;
  return findAttachSlot(hostItem, dragItem, { preferEmpty: true }) >= 0;
}

/** Remove one unit of uid from a stash-like array. Returns the taken item or null. */
export function takeOneFromList(list, uid) {
  if (!list || !uid) return null;
  const idx = list.findIndex((i) => i && i.uid === uid);
  if (idx < 0) return null;
  const it = list[idx];
  if ((it.qty || 1) <= 1) {
    list.splice(idx, 1);
    return it;
  }
  it.qty -= 1;
  return { ...it, qty: 1, uid: makeItem(it.id).uid };
}

/**
 * Attach a mod/rune/drone part from a stash list onto a weapon (lobby Stash).
 * Returns previous attachment id to the stash (stacked). Mirrors attachModInRaid.
 * When swapping, the displaced attachment is a voluntary stash return — blocked if full.
 * @param {object[]} stashList
 * @param {object} weapon
 * @param {number} slotIndex
 * @param {object} modItem
 * @param {object|null} [slotMeta]
 * @param {{ maxSlots?: number }} [opts]
 */
export function attachModInStash(stashList, weapon, slotIndex, modItem, slotMeta = null, {
  maxSlots = STASH_BASE_SLOTS,
} = {}) {
  if (!stashList || !weapon || !modItem) return { ok: false, reason: 'missing' };
  ensureWeaponArrays(weapon);
  const meta = slotMeta || weaponAttachSlots(weapon)[slotIndex] || null;
  if (!modUiCanAttach(weapon, modItem, meta) && !baseCanAttach(weapon, modItem)) {
    return { ok: false, reason: 'incompatible' };
  }
  const wd = itemDef(weapon);
  const md = itemDef(modItem);
  if (wd?.type === 'gun' && md?.modType && meta?.slot) {
    const want = String(meta.slot).replace(/_l$|_r$/i, '');
    if (md.modType !== want && md.modType !== meta.slot) {
      return { ok: false, reason: 'wrong_slot' };
    }
  }

  const prevId = attachedAt(weapon, slotIndex);
  if (prevId) {
    // After consuming the incoming mod from stash, can the displaced one deposit?
    const probe = stashList.map((i) => (i ? { ...i } : i));
    takeOneFromList(probe, modItem.uid);
    if (!canDepositToStash(probe, makeItem(prevId), maxSlots)) {
      return { ok: false, reason: 'stash_full' };
    }
  }

  const taken = takeOneFromList(stashList, modItem.uid);
  if (!taken) return { ok: false, reason: 'not_found' };

  // Preserve module chips when installing a module that already carries them
  if (wd?.type === 'drone' && meta?.drone === 'mod' && Array.isArray(taken.modAttachments)) {
    weapon.moduleAtts = weapon.moduleAtts || [];
    weapon.moduleAtts[meta.index] = [...(taken.modAttachments || [null, null])];
  }
  setAttached(weapon, slotIndex, taken.id);
  syncWeaponMag(weapon);

  if (prevId) addToStash(stashList, makeItem(prevId), { force: false, maxSlots });
  return { ok: true, prevId: prevId || null };
}

/**
 * Try to attach dragItem onto hostItem.
 * @param {{
 *   dragItem?: object,
 *   hostItem?: object,
 *   context?: 'stash'|'raid',
 *   stash?: object[]|null,
 *   inv?: import('./inventory.js').Inventory|null,
 *   from?: string,
 *   maxSlots?: number,
 *   saveData?: object|null,
 * }} [opts]
 * @returns {{ ok: boolean, attached?: boolean, fallback?: boolean, reason?: string, overflow?: any, prevId?: string|null }}
 */
export function tryDragAttach({
  dragItem, hostItem, context, stash = null, inv = null, from = 'stash',
  maxSlots = STASH_BASE_SLOTS, saveData = null,
} = {}) {
  if (!dragItem || !hostItem || dragItem.uid === hostItem.uid) {
    return { ok: false, fallback: true, reason: 'same_or_missing' };
  }

  const cap = saveData ? getStashMaxSlots(saveData) : maxSlots;
  const allowGems = context === 'stash';
  if (!canDragAttachOnto(dragItem, hostItem, { allowGems })) {
    return { ok: false, fallback: true, reason: 'incompatible' };
  }

  // --- Gemstones (Stash only) ---
  if (isGemItem(dragItem)) {
    if (!allowGems || !stash) return { ok: false, fallback: true, reason: 'gems_stash_only' };
    const sock = findGemSocket(hostItem);
    if (sock < 0) return { ok: false, fallback: true, reason: 'no_socket' };
    // socketGem consumes from stash by id; ensure drag item is in stash (or move it there first)
    if (from !== 'stash') {
      // Moving into stash is voluntary when gem comes from loadout.
      if (inv) {
        const taken = inv.removeUid(dragItem.uid, 1);
        if (!taken) return { ok: false, fallback: true, reason: 'not_found' };
        const put = addToStash(stash, taken, { force: false, maxSlots: cap });
        if (!put.ok) {
          inv.add(taken);
          return { ok: false, fallback: true, reason: 'stash_full' };
        }
      } else {
        return { ok: false, fallback: true, reason: 'not_found' };
      }
    }
    const live = stash.find((i) => i && i.id === dragItem.id && (i.qty || 1) > 0);
    if (!live) return { ok: false, fallback: true, reason: 'not_found' };
    const res = socketGem(hostItem, sock, live, stash, { maxSlots: cap });
    if (!res.ok) {
      return {
        ok: false,
        fallback: true,
        reason: res.error === 'Stash full' ? 'stash_full' : (res.error || 'socket_fail'),
      };
    }
    return { ok: true, attached: true, prevId: res.removed || null };
  }

  // --- Weapon / drone / tool attachments ---
  const slotIndex = findAttachSlot(hostItem, dragItem, { preferEmpty: true });
  if (slotIndex < 0) return { ok: false, fallback: true, reason: 'no_slot' };
  const meta = weaponAttachSlots(hostItem)[slotIndex] || null;

  // Prefer inventory path when the drag item lives in the loadout/raid bag.
  const inInv = inv && inv.find(dragItem.uid);
  if (inInv && (context === 'raid' || from === 'bag' || from === 'equip' || (from && from !== 'stash'))) {
    const res = attachModInRaid(inv, hostItem, slotIndex, dragItem, meta);
    if (!res.ok) return { ok: false, fallback: true, reason: res.reason || 'attach_fail' };
    return {
      ok: true, attached: true, overflow: res.overflow || null, prevId: res.prevId || null,
    };
  }

  if (stash && (from === 'stash' || stash.some((i) => i && i.uid === dragItem.uid))) {
    const res = attachModInStash(stash, hostItem, slotIndex, dragItem, meta, { maxSlots: cap });
    if (!res.ok) {
      return {
        ok: false,
        fallback: res.reason !== 'stash_full',
        reason: res.reason || 'attach_fail',
      };
    }
    return { ok: true, attached: true, prevId: res.prevId || null };
  }

  return { ok: false, fallback: true, reason: 'not_found' };
}

/** Active HTML5 drag payload for compatible-target highlighting. */
let activeDrag = null;

export function setActiveDragItem(item) {
  activeDrag = item || null;
}

export function clearActiveDragItem() {
  activeDrag = null;
}

export function getActiveDragItem() {
  return activeDrag;
}

/**
 * Whether the current drag should highlight `hostItem` as an attach drop target.
 * @param {object|null} hostItem
 * @param {{ allowGems?: boolean }} [opts]
 */
export function shouldHighlightAttachTarget(hostItem, opts = {}) {
  if (!activeDrag || !hostItem) return false;
  return canDragAttachOnto(activeDrag, hostItem, opts);
}

void ITEMS;
