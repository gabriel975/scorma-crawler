// @ts-check
/**
 * Class loadout presets + Equip Best [Class] for Stash armor slots.
 * Displaced gear always returns to stash (capacity-safe); nothing is deleted.
 */
import { ARMOR_SLOTS, ARMOR_CLASSES, ARMOR_SETS, pieceById, isArmorBroken } from '../data/armor.js';
import { itemDef } from '../data/items.js';
import { TIER_INDEX } from '../config.js';
import {
  canDepositToStash,
  depositToStash,
  getStashMaxSlots,
  STASH_BASE_SLOTS,
} from './stashCapacity.js';

export const LOADOUT_PRESET_SLOTS = 6;

/** Quick-equip class ids shown in the Class Presets bar. */
export const EQUIP_BEST_CLASSES = [
  'tank', 'berserker', 'mage', 'healer', 'assassin', 'ranger', 'engineer',
];

export function classLabel(cls) {
  return ARMOR_CLASSES[cls]?.name || cls || '';
}

/**
 * Normalize save.loadoutPresets to a fixed-length array of slots.
 * @param {object} data save.data
 */
export function ensureLoadoutPresets(data) {
  if (!data || typeof data !== 'object') return [];
  const raw = Array.isArray(data.loadoutPresets) ? data.loadoutPresets : [];
  const out = [];
  for (let i = 0; i < LOADOUT_PRESET_SLOTS; i++) {
    const slot = raw[i];
    if (slot && typeof slot === 'object') {
      out.push({
        name: typeof slot.name === 'string' && slot.name.trim()
          ? slot.name.trim().slice(0, 24)
          : `Preset ${i + 1}`,
        armor: {
          helmet: slot.armor?.helmet || null,
          vest: slot.armor?.vest || null,
          boots: slot.armor?.boots || null,
        },
      });
    } else {
      out.push({ name: `Preset ${i + 1}`, armor: { helmet: null, vest: null, boots: null } });
    }
  }
  data.loadoutPresets = out;
  return out;
}

function armorRef(item) {
  if (!item || !item.id) return null;
  return { id: item.id, uid: item.uid || null };
}

/**
 * Snapshot currently equipped armor into a preset slot.
 * @returns {{ ok: boolean, preset?: object, error?: string }}
 */
export function saveLoadoutPreset(data, inv, index, name) {
  ensureLoadoutPresets(data);
  if (index < 0 || index >= LOADOUT_PRESET_SLOTS) return { ok: false, error: 'Invalid slot' };
  const eq = inv?.eq || data.loadout || {};
  const preset = {
    name: (name && String(name).trim().slice(0, 24))
      || data.loadoutPresets[index].name
      || `Preset ${index + 1}`,
    armor: {
      helmet: armorRef(eq.helmet),
      vest: armorRef(eq.vest),
      boots: armorRef(eq.boots),
    },
  };
  data.loadoutPresets[index] = preset;
  return { ok: true, preset };
}

/** Clear a named preset slot back to empty defaults. */
export function clearLoadoutPreset(data, index) {
  ensureLoadoutPresets(data);
  if (index < 0 || index >= LOADOUT_PRESET_SLOTS) return { ok: false, error: 'Invalid slot' };
  data.loadoutPresets[index] = {
    name: `Preset ${index + 1}`,
    armor: { helmet: null, vest: null, boots: null },
  };
  return { ok: true, preset: data.loadoutPresets[index] };
}

/**
 * Collect owned armor pieces from equipped + bag + stash.
 * @returns {object[]}
 */
export function collectOwnedArmor(data, inv) {
  const out = [];
  const seen = new Set();
  const push = (it) => {
    if (!it || !it.uid || seen.has(it.uid)) return;
    const d = itemDef(it);
    if (!d || d.type !== 'armor') return;
    seen.add(it.uid);
    out.push(it);
  };
  for (const slot of ARMOR_SLOTS) push(inv?.eq?.[slot]);
  for (const it of inv?.bag || []) push(it);
  for (const it of data?.stash || []) push(it);
  return out;
}

/** Resolve armor class id for a piece. */
export function armorClassOf(itemOrId) {
  const id = typeof itemOrId === 'string' ? itemOrId : itemOrId?.id;
  const d = itemDef(typeof itemOrId === 'string' ? { id } : itemOrId);
  if (d?.armorClass) return d.armorClass;
  const piece = pieceById(id);
  if (!piece) return null;
  return ARMOR_SETS[piece.set]?.cls || null;
}

function pieceScore(item) {
  const d = itemDef(item) || pieceById(item?.id);
  if (!d) return -Infinity;
  const tier = TIER_INDEX[d.tier || d.rarity] ?? 0;
  const def = d.def || 0;
  const broken = isArmorBroken(item, { ...d, type: 'armor', durabilityMax: d.durabilityMax }) ? -1000 : 0;
  const durMax = d.durabilityMax || 1;
  const dur = item.durability != null ? Number(item.durability) : durMax;
  const durRatio = Math.max(0, Math.min(1, dur / durMax));
  return broken + tier * 1000 + def * 10 + durRatio;
}

/**
 * Pick best owned helmet/vest/boots matching an armor class.
 * @returns {{ helmet: object|null, vest: object|null, boots: object|null, count: number }}
 */
export function pickBestArmorForClass(data, inv, classId) {
  const matching = collectOwnedArmor(data, inv).filter((it) => armorClassOf(it) === classId);
  const best = { helmet: null, vest: null, boots: null };
  for (const slot of ARMOR_SLOTS) {
    let top = null;
    let topScore = -Infinity;
    for (const it of matching) {
      const piece = pieceById(it.id);
      const d = itemDef(it);
      if ((d?.slot || piece?.slot) !== slot) continue;
      const s = pieceScore(it);
      if (s > topScore) {
        topScore = s;
        top = it;
      }
    }
    best[slot] = top;
  }
  const count = ARMOR_SLOTS.filter((s) => best[s]).length;
  return { ...best, count };
}

/**
 * Which Equip Best classes the player currently owns at least one piece for.
 * @returns {string[]}
 */
export function ownedEquipBestClasses(data, inv) {
  const owned = new Set(collectOwnedArmor(data, inv).map((it) => armorClassOf(it)).filter(Boolean));
  return EQUIP_BEST_CLASSES.filter((c) => owned.has(c));
}

/**
 * Find an owned armor instance by uid (preferred) or id.
 * @returns {{ item: object, where: 'equip'|'bag'|'stash', slot?: string, index?: number }|null}
 */
export function findOwnedArmor(data, inv, ref) {
  if (!ref?.id && !ref?.uid) return null;
  const match = (it) => {
    if (!it) return false;
    if (ref.uid && it.uid === ref.uid) return true;
    if (!ref.uid && it.id === ref.id) return true;
    return false;
  };
  for (const slot of ARMOR_SLOTS) {
    if (match(inv?.eq?.[slot])) return { item: inv.eq[slot], where: 'equip', slot };
  }
  if (Array.isArray(inv?.bag)) {
    for (let i = 0; i < inv.bag.length; i++) {
      if (match(inv.bag[i])) return { item: inv.bag[i], where: 'bag', index: i };
    }
  }
  if (Array.isArray(data?.stash)) {
    for (let i = 0; i < data.stash.length; i++) {
      if (match(data.stash[i])) return { item: data.stash[i], where: 'stash', index: i };
    }
  }
  // Fallback: first owned piece with matching id when uid is stale.
  if (ref.uid && ref.id) {
    return findOwnedArmor(data, inv, { id: ref.id, uid: null });
  }
  return null;
}

function takeFromWhere(data, inv, loc) {
  if (!loc) return null;
  if (loc.where === 'equip') {
    const it = inv.eq[loc.slot];
    inv.eq[loc.slot] = null;
    return it;
  }
  if (loc.where === 'bag') {
    const it = inv.bag[loc.index];
    inv.bag[loc.index] = null;
    return it;
  }
  if (loc.where === 'stash') {
    const it = data.stash[loc.index];
    data.stash.splice(loc.index, 1);
    return it;
  }
  return null;
}

/**
 * Probe whether we can equip a set of armor pieces without losing displaced gear.
 * Targets may already be equipped (no-ops).
 * @param {object} targets { helmet?, vest?, boots? } item instances or null
 */
export function canEquipArmorSet(data, inv, targets, maxSlots = STASH_BASE_SLOTS) {
  const cap = maxSlots ?? getStashMaxSlots(data);
  const probeStash = (data.stash || []).map((i) => (i ? { ...i } : i));
  // Simulate: unequip all slots that will change, deposit displaced, then remove targets from stash/bag.
  for (const slot of ARMOR_SLOTS) {
    const next = targets?.[slot] || null;
    const cur = inv?.eq?.[slot] || null;
    if (!next) continue;
    if (cur && cur.uid === next.uid) continue;
    if (cur) {
      if (!canDepositToStash(probeStash, cur, cap)) {
        return { ok: false, reason: 'stash_full', slot };
      }
      depositToStash(probeStash, { ...cur }, { force: false, maxSlots: cap });
    }
    // If next lives in stash, consume one from probe.
    const idx = probeStash.findIndex((i) => i && i.uid === next.uid);
    if (idx >= 0) probeStash.splice(idx, 1);
  }
  return { ok: true };
}

/**
 * Equip a concrete {helmet,vest,boots} set of owned item instances.
 * Safely returns displaced pieces to stash. Does not persist — caller commits.
 * @returns {{ ok: boolean, reason?: string, equipped: object, names: string[] }}
 */
/**
 * @param {object} data
 * @param {object} inv
 * @param {object} targets
 * @param {{ maxSlots?: number }} [opts]
 */
export function equipArmorSet(data, inv, targets, opts = {}) {
  const maxSlots = opts?.maxSlots;
  const cap = maxSlots ?? getStashMaxSlots(data);
  const check = canEquipArmorSet(data, inv, targets, cap);
  if (!check.ok) return { ok: false, reason: check.reason || 'stash_full', equipped: {}, names: [] };

  const equipped = { helmet: null, vest: null, boots: null };
  const names = [];

  for (const slot of ARMOR_SLOTS) {
    const next = targets?.[slot] || null;
    if (!next) continue;
    const cur = inv.eq[slot];
    if (cur && cur.uid === next.uid) {
      equipped[slot] = cur;
      names.push(itemDef(cur)?.name || cur.id);
      continue;
    }

    // Locate live instance (indices may shift as we mutate).
    const loc = findOwnedArmor(data, inv, { id: next.id, uid: next.uid });
    if (!loc) continue;

    if (cur) {
      const dep = depositToStash(data.stash, cur, { force: false, maxSlots: cap });
      if (!dep.ok) return { ok: false, reason: 'stash_full', equipped, names };
      inv.eq[slot] = null;
    }

    // Re-find after possible stash mutation from deposit.
    const loc2 = findOwnedArmor(data, inv, { id: next.id, uid: next.uid });
    if (!loc2) continue;
    if (loc2.where === 'equip' && loc2.slot === slot) {
      equipped[slot] = inv.eq[slot];
      names.push(itemDef(inv.eq[slot])?.name || inv.eq[slot].id);
      continue;
    }
    const taken = takeFromWhere(data, inv, loc2);
    if (!taken) continue;
    inv.eq[slot] = taken;
    equipped[slot] = taken;
    names.push(itemDef(taken)?.name || taken.id);
  }

  return { ok: true, equipped, names };
}

/**
 * Equip Best matching pieces for a class.
 */
export function equipBestForClass(data, inv, classId, opts = {}) {
  const best = pickBestArmorForClass(data, inv, classId);
  if (!best.count) return { ok: false, reason: 'none', equipped: {}, names: [], best };
  const res = equipArmorSet(data, inv, best, opts);
  return { ...res, best, classId };
}

/**
 * Apply a saved preset (by index) using currently owned matching pieces.
 */
export function applyLoadoutPreset(data, inv, index, opts = {}) {
  ensureLoadoutPresets(data);
  if (index < 0 || index >= LOADOUT_PRESET_SLOTS) return { ok: false, reason: 'invalid' };
  const preset = data.loadoutPresets[index];
  const targets = { helmet: null, vest: null, boots: null };
  let found = 0;
  for (const slot of ARMOR_SLOTS) {
    const ref = preset.armor?.[slot];
    if (!ref) continue;
    const loc = findOwnedArmor(data, inv, ref);
    if (loc) {
      targets[slot] = loc.item;
      found += 1;
    }
  }
  if (!found) return { ok: false, reason: 'missing', preset, equipped: {}, names: [] };
  const res = equipArmorSet(data, inv, targets, opts);
  return { ...res, preset, found };
}

/**
 * Concise toast summary for an equip result.
 */
export function summarizeEquipResult(res, label) {
  if (!res?.ok) {
    if (res?.reason === 'stash_full') return 'Stash full — free a slot before swapping armor';
    if (res?.reason === 'none' || res?.reason === 'missing') return `No ${label || 'armor'} pieces to equip`;
    return 'Cannot equip loadout';
  }
  const n = res.names?.length || 0;
  if (!n) return `No ${label || 'armor'} pieces to equip`;
  const list = res.names.slice(0, 3).join(', ');
  const more = n > 3 ? ` +${n - 3}` : '';
  return `Equipped ${label ? `${label}: ` : ''}${list}${more}`;
}
