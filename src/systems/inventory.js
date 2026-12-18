import { ITEMS, itemDef, itemWeight, makeItem, CROWBAR_ID, NAKED_BAG_SLOTS } from '../data/items.js';

export const WEAPON_SLOTS = ['weapon1', 'weapon2', 'weapon3'];
export const QUICK_SLOTS = [
  'quick1', 'quick2', 'quick3', 'quick4', 'quick5', 'quick6', 'quick7', 'quick8', 'quick9',
];
export const SAFE_SLOTS = ['safe1', 'safe2'];
export const EQUIP_SLOTS = [...WEAPON_SLOTS, 'kit', 'shield', ...QUICK_SLOTS, ...SAFE_SLOTS];

export const SLOT_NAMES = {
  weapon1: 'Weapon 1',
  weapon2: 'Weapon 2',
  weapon3: 'Weapon 3',
  kit: 'Kit',
  shield: 'Shield',
  quick1: 'Quick 1',
  quick2: 'Quick 2',
  quick3: 'Quick 3',
  quick4: 'Quick 4',
  quick5: 'Quick 5',
  quick6: 'Quick 6',
  quick7: 'Quick 7',
  quick8: 'Quick 8',
  quick9: 'Quick 9',
  safe1: 'Safe 1',
  safe2: 'Safe 2',
};

/** Stable virtual crowbar — always available, never in loadout/stash. */
export function crowbarItem() {
  return { id: CROWBAR_ID, uid: '__crowbar__', qty: 1 };
}

export function isQuickUseItem(item) {
  const d = itemDef(item);
  return !!(d && (d.type === 'consumable' || d.type === 'tool'));
}

export function isWeaponItem(item) {
  const d = itemDef(item);
  return !!(d && (d.type === 'gun' || d.type === 'magic'));
}

export function isQuickSlot(slot) {
  return QUICK_SLOTS.includes(slot);
}

export function isSafeSlot(slot) {
  return SAFE_SLOTS.includes(slot);
}

export function isWeaponSlot(slot) {
  return WEAPON_SLOTS.includes(slot);
}

export function slotAccepts(slot, item) {
  const d = itemDef(item);
  if (!d) return false;
  if (d.id === CROWBAR_ID) return false; // crowbar is fixed gear, never equipped
  if (isWeaponSlot(slot)) return d.type === 'gun' || d.type === 'magic';
  if (slot === 'kit') return d.type === 'kit';
  if (slot === 'shield') return d.type === 'shield';
  if (isQuickSlot(slot)) return isQuickUseItem(item);
  if (isSafeSlot(slot)) return true; // any item
  return false;
}

function cloneItem(i) {
  return i ? { ...i } : null;
}

function kitQuickBase(kit) {
  // Pockets: 3. Worn…Mythic: 4…8. Heavy adds +1 via quickUseBonus (cap 9).
  if (!kit || kit.kitType === 'basic' || kit.id === 'kit_basic') return 3;
  const tierIdx = Math.max(0, Math.min(4, Number(kit.kitTierIndex) || 0));
  return 4 + tierIdx;
}

function kitSafeBase(kit) {
  // Equipped Pockets / Free Kit kit_basic: 0. Real kits: Worn–Fine 1, Master–Mythic 2.
  // (Naked runs with no kit equipped are handled in Inventory.safeSlotCount — 1 slot.)
  if (!kit || kit.kitType === 'basic' || kit.id === 'kit_basic') return 0;
  const tierIdx = Math.max(0, Math.min(4, Number(kit.kitTierIndex) || 0));
  return tierIdx >= 3 ? 2 : 1;
}

// Inventory used both for the loadout (stash screen) and during a raid.
// Bag uses a fixed slot array (null = empty) so drag-reorder keeps empty gaps.
export class Inventory {
  constructor(data = {}, bonus = {}) {
    this.eq = {};
    for (const s of EQUIP_SLOTS) this.eq[s] = data[s] ? { ...data[s] } : null;
    this.bonus = bonus; // { slots, weight } from attributes
    // Accept legacy packed bags (no nulls) and expand to fixed slots.
    const raw = (data.bag || []).map((i) => (i ? { ...i } : null));
    this.bag = raw;
    this.ensureBagSlots();
    this.trimInactiveSlots();
  }

  kitDef() {
    return this.eq.kit ? ITEMS[this.eq.kit.id] : ITEMS.kit_basic;
  }

  /** Quick-use slots granted by current kit (3–9). */
  quickSlotCount() {
    const kit = this.kitDef();
    const base = kit.quickUse != null ? kit.quickUse : kitQuickBase(kit);
    const bonus = kit.quickUseBonus != null ? kit.quickUseBonus : 0;
    return Math.max(0, Math.min(QUICK_SLOTS.length, base + bonus));
  }

  /** True if any loadout item is Free Kit loaner gear. */
  hasLoaner() {
    return this.allItems().some((i) => i?.loaner);
  }

  /**
   * Safe-pocket slots (0–2).
   * - Free Kit / any loaner gear: 0 (tradeoff for starter gear)
   * - No kit equipped (naked run): 1
   * - Equipped real kits: Worn/Sturdy/Fine = 1, Master/Mythic = 2
   * - Equipped Pockets (kit_basic): 0
   */
  safeSlotCount() {
    if (this.hasLoaner()) return 0;
    if (!this.eq.kit) return 1;
    const kit = ITEMS[this.eq.kit.id] || this.kitDef();
    if (kit.id === 'kit_basic' || kit.kitType === 'basic') return 0;
    if (kit.safeSlots != null) return Math.max(0, Math.min(SAFE_SLOTS.length, kit.safeSlots));
    return kitSafeBase(kit);
  }

  activeQuickSlots() {
    return QUICK_SLOTS.slice(0, this.quickSlotCount());
  }

  activeSafeSlots() {
    return SAFE_SLOTS.slice(0, this.safeSlotCount());
  }

  /** Slots shown in loadout UI (hides unused quick/safe). */
  visibleEquipSlots() {
    return [...WEAPON_SLOTS, 'kit', 'shield', ...this.activeQuickSlots(), ...this.activeSafeSlots()];
  }

  /** Move items from inactive quick/safe slots into bag; returns overflow items that did not fit. */
  trimInactiveSlots() {
    const overflow = [];
    const keepQuick = new Set(this.activeQuickSlots());
    const keepSafe = new Set(this.activeSafeSlots());
    for (const s of QUICK_SLOTS) {
      if (keepQuick.has(s) || !this.eq[s]) continue;
      const it = this.eq[s];
      this.eq[s] = null;
      if (this.add(it) > 0) overflow.push(it);
    }
    for (const s of SAFE_SLOTS) {
      if (keepSafe.has(s) || !this.eq[s]) continue;
      const it = this.eq[s];
      this.eq[s] = null;
      if (this.add(it) > 0) overflow.push(it);
    }
    return overflow;
  }

  ensureBagSlots() {
    const n = this.slots();
    const sparse = this.bag.some((x) => x == null);
    if (!sparse) {
      // Legacy packed bag: items occupy the leading slots.
      const items = this.bag.filter(Boolean);
      this.bag = Array.from({ length: n }, (_, i) => (i < items.length ? cloneItem(items[i]) : null));
      return;
    }
    const next = Array.from({ length: n }, (_, i) => (i < this.bag.length ? cloneItem(this.bag[i]) : null));
    if (this.bag.length > n) {
      for (let i = n; i < this.bag.length; i++) {
        if (!this.bag[i]) continue;
        const free = next.findIndex((x) => !x);
        if (free < 0) break;
        next[free] = cloneItem(this.bag[i]);
      }
    }
    this.bag = next;
  }

  bagCount() {
    return this.bag.filter(Boolean).length;
  }

  firstFreeBagSlot() {
    return this.bag.findIndex((x) => !x);
  }

  serialize() {
    // Persist slot order including empty slots (nulls trimmed only at the end for compactness).
    const bag = this.bag.map((i) => (i ? { ...i } : null));
    while (bag.length && bag[bag.length - 1] == null) bag.pop();
    const out = { bag };
    for (const s of EQUIP_SLOTS) out[s] = this.eq[s] ? { ...this.eq[s] } : null;
    return out;
  }

  /**
   * In-raid / loadout bag capacity.
   * - No kit equipped (naked): NAKED_BAG_SLOTS (10)
   * - Free Kit / kit_basic: 8
   * - Real kits: kit def slots (12+ by tier; Heavy adds more)
   * Skill-tree `slots` bonuses stack on top via this.bonus.slots.
   */
  slots() {
    const base = this.eq.kit ? this.kitDef().slots : NAKED_BAG_SLOTS;
    return base + (this.bonus.slots || 0);
  }

  weightCap() {
    return this.kitDef().weightCap + (this.bonus.weight || 0);
  }

  totalWeight() {
    let w = 0;
    for (const s of EQUIP_SLOTS) if (this.eq[s]) w += itemWeight(this.eq[s]);
    for (const i of this.bag) if (i) w += itemWeight(i);
    return w;
  }

  overweight() {
    return Math.max(0, this.totalWeight() - this.weightCap());
  }

  allItems() {
    const out = [];
    for (const s of EQUIP_SLOTS) if (this.eq[s]) out.push(this.eq[s]);
    for (const i of this.bag) if (i) out.push(i);
    return out;
  }

  safeItems() {
    return this.activeSafeSlots().map((s) => this.eq[s]).filter(Boolean);
  }

  isSafeItem(item) {
    if (!item) return false;
    return this.activeSafeSlots().some((s) => this.eq[s]?.uid === item.uid);
  }

  /** True if any weapon slot holds a gun/magic. Crowbar does not count. */
  hasEquippedWeapon() {
    for (const s of WEAPON_SLOTS) {
      const it = this.eq[s];
      if (!it) continue;
      const t = ITEMS[it.id]?.type;
      if (t === 'gun' || t === 'magic') return true;
    }
    return false;
  }

  find(uid) {
    for (const s of EQUIP_SLOTS) if (this.eq[s]?.uid === uid) return { item: this.eq[s], where: s };
    const i = this.bag.findIndex((b) => b && b.uid === uid);
    if (i >= 0) return { item: this.bag[i], where: 'bag', index: i };
    return null;
  }

  countOf(id) {
    let n = 0;
    for (const i of this.bag) if (i?.id === id) n += i.qty;
    for (const s of this.activeQuickSlots()) if (this.eq[s]?.id === id) n += this.eq[s].qty;
    for (const s of this.activeSafeSlots()) if (this.eq[s]?.id === id) n += this.eq[s].qty;
    return n;
  }

  // Adds an item, merging into stacks. Returns the number of units that did NOT fit.
  add(item) {
    this.ensureBagSlots();
    const d = itemDef(item);
    if (!d) return item.qty;
    let left = item.qty;
    const max = d.stack || 1;
    if (max > 1) {
      for (const b of this.bag) {
        if (!b || b.id !== item.id || b.qty >= max) continue;
        if (d.type === 'key' && b.map !== item.map) continue;
        const take = Math.min(max - b.qty, left);
        b.qty += take;
        left -= take;
        if (!left) return 0;
      }
    }
    while (left > 0) {
      const free = this.firstFreeBagSlot();
      if (free < 0) break;
      const take = Math.min(max, left);
      const copy = { ...item, qty: take };
      if (left !== item.qty || this.bag.some((b) => b && b.uid === copy.uid)) copy.uid = makeItem(item.id).uid;
      this.bag[free] = copy;
      left -= take;
    }
    return left;
  }

  canFit(item) {
    this.ensureBagSlots();
    const d = itemDef(item);
    const max = d.stack || 1;
    if (this.firstFreeBagSlot() >= 0) return true;
    if (max > 1) {
      let room = 0;
      for (const b of this.bag) if (b && b.id === item.id && (d.type !== 'key' || b.map === item.map)) room += max - b.qty;
      return room >= item.qty;
    }
    return false;
  }

  removeUid(uid, qty = Infinity) {
    const f = this.find(uid);
    if (!f) return null;
    if (f.where === 'bag') {
      const it = f.item;
      if (qty >= it.qty) {
        this.bag[f.index] = null;
        return it;
      }
      it.qty -= qty;
      return { ...it, qty, uid: makeItem(it.id).uid };
    }
    const it = this.eq[f.where];
    if (qty >= it.qty) {
      this.eq[f.where] = null;
      return it;
    }
    it.qty -= qty;
    return { ...it, qty, uid: makeItem(it.id).uid };
  }

  /** Move or swap bag slots. Empty target = move; occupied = swap. */
  moveBag(fromIndex, toIndex) {
    this.ensureBagSlots();
    const n = this.slots();
    if (fromIndex < 0 || toIndex < 0 || fromIndex >= n || toIndex >= n) return false;
    if (fromIndex === toIndex) return true;
    if (!this.bag[fromIndex]) return false;
    const tmp = this.bag[toIndex];
    this.bag[toIndex] = this.bag[fromIndex];
    this.bag[fromIndex] = tmp;
    return true;
  }

  // Consume `qty` of item id from bag, then quick-use, then safe. Returns true if enough existed.
  consume(id, qty = 1) {
    if (this.countOf(id) < qty) return false;
    let left = qty;
    for (let i = this.bag.length - 1; i >= 0 && left > 0; i--) {
      const b = this.bag[i];
      if (!b || b.id !== id) continue;
      const take = Math.min(b.qty, left);
      b.qty -= take;
      left -= take;
      if (b.qty <= 0) this.bag[i] = null;
    }
    for (const s of [...this.activeQuickSlots()].reverse()) {
      if (left <= 0) break;
      const it = this.eq[s];
      if (!it || it.id !== id) continue;
      const take = Math.min(it.qty, left);
      it.qty -= take;
      left -= take;
      if (it.qty <= 0) this.eq[s] = null;
    }
    for (const s of [...this.activeSafeSlots()].reverse()) {
      if (left <= 0) break;
      const it = this.eq[s];
      if (!it || it.id !== id) continue;
      const take = Math.min(it.qty, left);
      it.qty -= take;
      left -= take;
      if (it.qty <= 0) this.eq[s] = null;
    }
    return true;
  }

  ammoCount(ammoType) {
    let n = 0;
    for (const i of this.bag) if (i && ITEMS[i.id]?.type === 'ammo' && ITEMS[i.id].ammoType === ammoType) n += i.qty;
    return n;
  }

  takeAmmo(ammoType, qty) {
    let left = qty;
    for (let i = this.bag.length - 1; i >= 0 && left > 0; i--) {
      const b = this.bag[i];
      const d = b && ITEMS[b.id];
      if (d?.type !== 'ammo' || d.ammoType !== ammoType) continue;
      const take = Math.min(b.qty, left);
      b.qty -= take;
      left -= take;
      if (b.qty <= 0) this.bag[i] = null;
    }
    return qty - left;
  }

  // Equip from bag into a slot; swaps the previous occupant back into the bag.
  equip(uid, slot) {
    this.ensureBagSlots();
    if (isQuickSlot(slot) && !this.activeQuickSlots().includes(slot)) return false;
    if (isSafeSlot(slot) && !this.activeSafeSlots().includes(slot)) return false;
    const f = this.find(uid);
    if (!f || !slotAccepts(slot, f.item)) return false;
    if (f.where === slot) return true;
    const item = f.item;
    if (f.where === 'bag') this.bag[f.index] = null;
    else this.eq[f.where] = null;
    const prev = this.eq[slot];
    this.eq[slot] = item;
    if (prev) {
      if (f.where !== 'bag' && slotAccepts(f.where, prev)) this.eq[f.where] = prev;
      else {
        const free = this.firstFreeBagSlot();
        if (free >= 0) this.bag[free] = prev;
        else this.bag.push(prev); // should not happen if slots checked
      }
    }
    return true;
  }

  unequip(slot) {
    this.ensureBagSlots();
    const it = this.eq[slot];
    if (!it) return false;
    const free = this.firstFreeBagSlot();
    if (free < 0) return false;
    this.eq[slot] = null;
    this.bag[free] = it;
    return true;
  }

  /**
   * Active quick-use slots for the Q wheel / HUD — one entry per slot.
   * Empty slots are `null` (shown empty); bag/safe items are never included.
   */
  consumables() {
    return this.activeQuickSlots().map((s) => this.eq[s] || null);
  }

  hasTool(toolType) {
    for (const s of this.activeQuickSlots()) {
      const it = this.eq[s];
      if (it && ITEMS[it.id]?.toolType === toolType) return it;
    }
    return null;
  }
}
