// @ts-check
import { ITEMS, itemDef, itemWeight, makeItem, CROWBAR_ID, NAKED_BAG_SLOTS } from '../data/items.js';
import { ARMOR_SLOTS as ARMOR_SLOT_IDS, normalizeArmorInstance } from '../data/armor.js';

export const WEAPON_SLOTS = ['weapon1', 'weapon2', 'weapon3'];
export const ARMOR_SLOTS = ARMOR_SLOT_IDS;
export const QUICK_SLOTS = [
  'quick1', 'quick2', 'quick3', 'quick4', 'quick5', 'quick6', 'quick7', 'quick8', 'quick9',
];
export const SAFE_SLOTS = ['safe1', 'safe2', 'safe3'];
export const EQUIP_SLOTS = [...WEAPON_SLOTS, 'kit', ...ARMOR_SLOTS, ...QUICK_SLOTS, ...SAFE_SLOTS];

export const SLOT_NAMES = {
  weapon1: 'Weapon 1',
  weapon2: 'Weapon 2',
  weapon3: 'Weapon 3',
  kit: 'Loadout',
  helmet: 'Helmet',
  vest: 'Vest',
  boots: 'Boots',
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
  safe3: 'Special',
};

const FREE_LOADOUT = {
  id: 'kit_basic',
  type: 'kit',
  kitType: 'basic',
  name: 'Free Loadout',
  slots: 10,
  weightCap: 12,
  quickUse: 3,
  quickUseBonus: 0,
  safeSlots: 0,
  bonus: {},
};

const SCRAP_ARMOR = {
  helmet: 'armor_scrap_helmet',
  vest: 'armor_scrap_vest',
  boots: 'armor_scrap_boots',
};

const TIER_QUICK = [4, 4, 5, 5, 6];
const TIER_SAFE = [1, 1, 1, 2, 2];
const TIER_SLOTS = [8, 10, 12, 14, 16];

/** Stable virtual crowbar — always available, never in loadout/stash. */
export function crowbarItem() {
  return { id: CROWBAR_ID, uid: '__crowbar__', qty: 1 };
}

export function isQuickUseItem(item) {
  const d = itemDef(item);
  return !!(d && (d.type === 'consumable' || d.type === 'tool' || d.type === 'drone'));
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

export function isArmorSlot(slot) {
  return ARMOR_SLOTS.includes(slot);
}

export function armorSlotFor(item) {
  const d = itemDef(item);
  if (!d || d.type !== 'armor') return null;
  return d.armorSlot || null;
}

/** Free Loadout gear issued at raid load-in (kept on extract, stackable, sellable). */
export function equipFreeLoadoutLoaners(inv) {
  for (const s of EQUIP_SLOTS) inv.eq[s] = null;
  inv.bag = [];
  inv.eq.weapon1 = makeItem('gun_scrap_smg', 1);
  inv.eq.kit = makeItem('kit_basic', 1);
  for (const slot of ARMOR_SLOTS) {
    inv.eq[slot] = makeItem(SCRAP_ARMOR[slot], 1);
  }
  inv.ensureBagSlots();
  inv.add(makeItem('ammo_light', 36));
  inv.eq.quick1 = makeItem('c_bandage', 2);
  inv.eq.quick2 = makeItem('c_flare', 1);
  return inv;
}

export function isFreeLoadoutPending(data) {
  return !!(data?.freeLoadout || data?.freeKit);
}

export function slotAccepts(slot, item, kit = null) {
  const d = itemDef(item);
  if (!d) return false;
  if (d.id === CROWBAR_ID) return false; // crowbar is fixed gear, never equipped
  if (isWeaponSlot(slot)) return d.type === 'gun' || d.type === 'magic';
  if (slot === 'kit') return d.type === 'kit';
  if (isArmorSlot(slot)) return d.type === 'armor' && d.armorSlot === slot;
  if (isQuickSlot(slot)) return isQuickUseItem(item);
  if (isSafeSlot(slot)) return true; // any item
  return false;
}

function cloneItem(i) {
  if (!i) return null;
  const copy = { ...i };
  if (Array.isArray(i.sockets)) copy.sockets = [...i.sockets];
  if (Array.isArray(i.mods)) copy.mods = [...i.mods];
  if (Array.isArray(i.modsR)) copy.modsR = [...i.modsR];
  if (Array.isArray(i.runes)) copy.runes = [...i.runes];
  return copy;
}

function isFreeLoadout(kit) {
  return !kit || kit.kitType === 'basic' || kit.id === 'kit_basic';
}

function kitQuickBase(kit) {
  if (isFreeLoadout(kit)) return kit?.quickUse != null ? kit.quickUse : 3;
  if (kit.quickUse != null) return kit.quickUse;
  if (kit.id === 'kit_phantom' || kit.id === 'kit_archmage' || kit.tier === 'special') return 7;
  const tierIdx = Math.max(0, Math.min(4, Number(kit.kitTierIndex) || 0));
  return TIER_QUICK[tierIdx];
}

function kitSafeBase(kit) {
  if (isFreeLoadout(kit)) return kit?.safeSlots != null ? kit.safeSlots : 0;
  if (kit.safeSlots != null) return kit.safeSlots;
  if (kit.id === 'kit_phantom' || kit.id === 'kit_archmage' || kit.tier === 'special') return 3;
  const tierIdx = Math.max(0, Math.min(4, Number(kit.kitTierIndex) || 0));
  return TIER_SAFE[tierIdx];
}

function kitSlotBase(kit) {
  if (!kit) return NAKED_BAG_SLOTS ?? 10;
  if (kit.slots != null) return kit.slots;
  if (isFreeLoadout(kit)) return 10;
  if (kit.id === 'kit_phantom' || kit.id === 'kit_archmage' || kit.tier === 'special') return 18;
  const tierIdx = Math.max(0, Math.min(4, Number(kit.kitTierIndex) || 0));
  return TIER_SLOTS[tierIdx];
}

function resolveKitDef(id) {
  if (id && ITEMS[id]) return ITEMS[id];
  if (ITEMS.kit_basic) return ITEMS.kit_basic;
  return FREE_LOADOUT;
}

// Inventory used both for the loadout (stash screen) and during a raid.
// Bag uses a fixed slot array (null = empty) so drag-reorder keeps empty gaps.
export class Inventory {
  constructor(data = {}, bonus = {}) {
    this._raidEventLock = 0;
    this.eq = {};
    for (const s of EQUIP_SLOTS) this.eq[s] = cloneItem(data[s]);
    this.bonus = bonus; // { slots, weight } from attributes
    const raw = (data.bag || []).map((i) => cloneItem(i));
    this.bag = raw;
    this.ensureBagSlots();
    this.trimInactiveSlots();
    this.normalizeWornArmor();
  }

  kitDef() {
    return this.eq.kit ? resolveKitDef(this.eq.kit.id) : resolveKitDef('kit_basic');
  }

  isRaidEventLocked() {
    return (this._raidEventLock || 0) > 0;
  }

  lockRaidEventTx() {
    this._raidEventLock = (this._raidEventLock || 0) + 1;
  }

  unlockRaidEventTx() {
    this._raidEventLock = Math.max(0, (this._raidEventLock || 0) - 1);
  }

  /** Replace bag/equip from serialize() output (raid-event atomic apply). */
  replaceState(data) {
    for (const s of EQUIP_SLOTS) this.eq[s] = cloneItem(data[s]);
    this.bag = (data.bag || []).map((i) => cloneItem(i));
    this.ensureBagSlots();
    this.trimInactiveSlots();
    this.normalizeWornArmor();
  }

  normalizeWornArmor() {
    for (const slot of ARMOR_SLOTS) {
      const it = this.eq[slot];
      const d = itemDef(it);
      if (it && d?.type === 'armor') normalizeArmorInstance(it, d);
    }
    for (const it of this.bag) {
      const d = itemDef(it);
      if (it && d?.type === 'armor') normalizeArmorInstance(it, d);
    }
  }

  /** Quick-use slots granted by current loadout (3–9). */
  quickSlotCount() {
    const kit = this.kitDef();
    const base = kitQuickBase(kit);
    const bonus = kit.quickUseBonus != null ? kit.quickUseBonus : 0;
    return Math.max(0, Math.min(QUICK_SLOTS.length, base + bonus));
  }

  /** True if any loadout item is Free Loadout loaner gear. */
  hasLoaner() {
    return this.allItems().some((i) => i?.loaner);
  }

  /**
   * Safe-pocket slots (0–3).
   * - Free Loadout / any loaner gear: 0
   * - No kit equipped (naked run): 1
   * - Equipped loadouts: Common–Rare 1, Epic–Legendary 2, Special 3
   */
  safeSlotCount() {
    if (this.hasLoaner()) return 0;
    if (!this.eq.kit) return 1;
    const kit = resolveKitDef(this.eq.kit.id);
    if (isFreeLoadout(kit)) return 0;
    return Math.max(0, Math.min(SAFE_SLOTS.length, kitSafeBase(kit)));
  }

  activeQuickSlots() {
    return QUICK_SLOTS.slice(0, this.quickSlotCount());
  }

  activeSafeSlots() {
    return SAFE_SLOTS.slice(0, this.safeSlotCount());
  }

  /** Slots shown in loadout UI (hides unused quick/safe). */
  visibleEquipSlots() {
    return [...WEAPON_SLOTS, 'kit', ...ARMOR_SLOTS, ...this.activeQuickSlots(), ...this.activeSafeSlots()];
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
    const overflow = [];
    const sparse = this.bag.some((x) => x == null);
    if (!sparse) {
      const items = this.bag.filter(Boolean);
      this.bag = Array.from({ length: n }, (_, i) => (i < items.length ? cloneItem(items[i]) : null));
      for (let i = n; i < items.length; i++) overflow.push(cloneItem(items[i]));
      return overflow;
    }
    const next = Array.from({ length: n }, (_, i) => (i < this.bag.length ? cloneItem(this.bag[i]) : null));
    if (this.bag.length > n) {
      for (let i = n; i < this.bag.length; i++) {
        if (!this.bag[i]) continue;
        const free = next.findIndex((x) => !x);
        if (free < 0) overflow.push(cloneItem(this.bag[i]));
        else next[free] = cloneItem(this.bag[i]);
      }
    }
    this.bag = next;
    return overflow;
  }

  bagCount() {
    return this.bag.filter(Boolean).length;
  }

  firstFreeBagSlot() {
    return this.bag.findIndex((x) => !x);
  }

  serialize() {
    const bag = this.bag.map((i) => cloneItem(i));
    while (bag.length && bag[bag.length - 1] == null) bag.pop();
    const out = { bag };
    for (const s of EQUIP_SLOTS) out[s] = cloneItem(this.eq[s]);
    return out;
  }

  /**
   * In-raid / loadout bag capacity.
   * - No kit equipped (naked): NAKED_BAG_SLOTS (10)
   * - Free Loadout / kit_basic: 6
   * - Tiered loadouts: 8/10/12/14/16 (+ Heavy extras)
   * Skill-tree `slots` bonuses stack on top via this.bonus.slots.
   */
  slots() {
    const base = this.eq.kit ? kitSlotBase(this.kitDef()) : (NAKED_BAG_SLOTS ?? 10);
    return base + (this.bonus.slots || 0);
  }

  weightCap() {
    const kit = this.kitDef();
    const cap = kit.weightCap != null ? kit.weightCap : 12;
    return cap + (this.bonus.weight || 0);
  }

  ammoWeightMul() {
    if (this.bonus?.ammoWeight != null) {
      const v = this.bonus.ammoWeight;
      return Math.max(0.2, v < 0 ? 1 + v : 1 - v);
    }
    const b = this.kitDef()?.bonus || {};
    const cut = b.ammoWeight != null ? b.ammoWeight : (b.ammoWeightCut != null ? b.ammoWeightCut : 0);
    if (cut < 0) return Math.max(0.2, 1 + cut);
    return Math.max(0.2, 1 - Math.max(0, cut));
  }

  itemCarryWeight(item) {
    if (!item) return 0;
    const d = itemDef(item);
    let w = itemWeight(item);
    if (d?.type === 'ammo') w *= this.ammoWeightMul();
    return w;
  }

  totalWeight() {
    let w = 0;
    for (const s of EQUIP_SLOTS) if (this.eq[s]) w += this.itemCarryWeight(this.eq[s]);
    for (const i of this.bag) if (i) w += this.itemCarryWeight(i);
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

  equippedDrone() {
    for (const s of this.activeQuickSlots()) {
      const it = this.eq[s];
      if (it && ITEMS[it.id]?.type === 'drone') return { item: it, slot: s };
    }
    return null;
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

  add(item) {
    if (this.isRaidEventLocked()) return item?.qty ?? 0;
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
      if (left !== item.qty || this.bag.some((b) => b && b.uid === copy.uid)) {
        try { copy.uid = makeItem(item.id).uid; } catch (_) { copy.uid = item.uid + '_' + Math.random().toString(36).slice(2, 6); }
      }
      this.bag[free] = copy;
      left -= take;
    }
    return left;
  }

  /**
   * Raid loot routing: weapons → first empty weapon slot; armor → empty matching
   * helmet/vest/boots slot; quick-use items → stack into matching quick slot, then
   * first empty quick slot; otherwise fall back to bag `add`.
   * Returns leftover quantity (0 = fully taken), same contract as `add`.
   */
  addLoot(item) {
    if (!item) return 0;
    this.ensureBagSlots();
    const d = itemDef(item);
    if (!d) return item.qty;
    let left = item.qty;

    if (isWeaponItem(item)) {
      for (const slot of WEAPON_SLOTS) {
        if (this.eq[slot]) continue;
        if (!slotAccepts(slot, item, this.kitDef())) continue;
        const take = Math.min(1, left);
        const copy = { ...item, qty: take };
        this.eq[slot] = copy;
        left -= take;
        return left;
      }
      return this.add({ ...item, qty: left });
    }

    if (d.type === 'armor') {
      const slot = d.armorSlot;
      if (slot && !this.eq[slot] && slotAccepts(slot, item, this.kitDef())) {
        const copy = cloneItem({ ...item, qty: Math.min(1, left) });
        normalizeArmorInstance(copy, d);
        this.eq[slot] = copy;
        return 0;
      }
      return this.add(item);
    }

    if (isQuickUseItem(item)) {
      const max = d.stack || 1;
      // 1) Stack into existing matching quick-use slots with room.
      if (max > 1) {
        for (const slot of this.activeQuickSlots()) {
          const cur = this.eq[slot];
          if (!cur || cur.id !== item.id || cur.qty >= max) continue;
          if (d.type === 'key' && cur.map !== item.map) continue;
          if (d.type === 'drone') continue; // drones never stack
          const take = Math.min(max - cur.qty, left);
          cur.qty += take;
          left -= take;
          if (!left) return 0;
        }
      }
      // 2) First empty quick-use slot (one drone max).
      for (const slot of this.activeQuickSlots()) {
        if (left <= 0) break;
        if (this.eq[slot]) continue;
        if (!slotAccepts(slot, item, this.kitDef())) continue;
        if (d.type === 'drone' && this.equippedDrone()) continue;
        const take = Math.min(max, left);
        const copy = { ...item, qty: take };
        if (left !== item.qty) {
          try { copy.uid = makeItem(item.id).uid; } catch (_) { copy.uid = item.uid + '_' + Math.random().toString(36).slice(2, 6); }
        }
        this.eq[slot] = copy;
        left -= take;
        if (!left) return 0;
        // Remaining qty continues to next empty quick / bag.
      }
      if (left <= 0) return 0;
      return this.add({ ...item, qty: left });
    }

    return this.add(item);
  }

  /** True if addLoot would accept the full stack (weapon/quick routing + bag). */
  canFitLoot(item) {
    if (!item) return false;
    this.ensureBagSlots();
    const d = itemDef(item);
    if (!d) return false;

    if (isWeaponItem(item)) {
      for (const slot of WEAPON_SLOTS) {
        if (!this.eq[slot] && slotAccepts(slot, item, this.kitDef())) return true;
      }
      return this.canFit(item);
    }

    if (d.type === 'armor') {
      const slot = d.armorSlot;
      if (slot && !this.eq[slot] && slotAccepts(slot, item, this.kitDef())) return true;
      return this.canFit(item);
    }

    if (isQuickUseItem(item)) {
      const max = d.stack || 1;
      let need = item.qty;
      if (max > 1) {
        for (const slot of this.activeQuickSlots()) {
          const cur = this.eq[slot];
          if (!cur || cur.id !== item.id) continue;
          if (d.type === 'drone') continue;
          need -= Math.max(0, max - cur.qty);
          if (need <= 0) return true;
        }
      }
      for (const slot of this.activeQuickSlots()) {
        if (this.eq[slot]) continue;
        if (!slotAccepts(slot, item, this.kitDef())) continue;
        if (d.type === 'drone' && this.equippedDrone()) continue;
        need -= max;
        if (need <= 0) return true;
      }
      if (need <= 0) return true;
      return this.canFit({ ...item, qty: need });
    }

    return this.canFit(item);
  }

  canFit(item) {
    this.ensureBagSlots();
    const d = itemDef(item);
    if (!d) return false;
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
    if (this.isRaidEventLocked()) return null;
    const f = this.find(uid);
    if (!f) return null;
    if (f.where === 'bag') {
      const it = f.item;
      if (qty >= it.qty) {
        this.bag[f.index] = null;
        return it;
      }
      it.qty -= qty;
      try {
        return { ...it, qty, uid: makeItem(it.id).uid };
      } catch (_) {
        return { ...it, qty, uid: it.uid + '_s' };
      }
    }
    const it = this.eq[f.where];
    if (qty >= it.qty) {
      this.eq[f.where] = null;
      return it;
    }
    it.qty -= qty;
    try {
      return { ...it, qty, uid: makeItem(it.id).uid };
    } catch (_) {
      return { ...it, qty, uid: it.uid + '_s' };
    }
  }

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

  equip(uid, slot) {
    this.ensureBagSlots();
    if (isQuickSlot(slot) && !this.activeQuickSlots().includes(slot)) return false;
    if (isSafeSlot(slot) && !this.activeSafeSlots().includes(slot)) return false;
    const f = this.find(uid);
    if (!f || !slotAccepts(slot, f.item, this.kitDef())) return false;
    if (f.where === slot) return true;
    if (isArmorSlot(slot) && !slotAccepts(slot, f.item, this.kitDef())) return false;
    if (isQuickSlot(slot) && ITEMS[f.item.id]?.type === 'drone') {
      const existing = this.equippedDrone();
      if (existing && existing.item.uid !== f.item.uid) return false;
    }
    const item = f.item;
    if (f.where === 'bag') this.bag[f.index] = null;
    else this.eq[f.where] = null;
    const prev = this.eq[slot];
    this.eq[slot] = item;
    if (prev) {
      if (f.where !== 'bag' && slotAccepts(f.where, prev, this.kitDef())) this.eq[f.where] = prev;
      else {
        const free = this.firstFreeBagSlot();
        if (free >= 0) this.bag[free] = prev;
        else this.bag.push(prev);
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
