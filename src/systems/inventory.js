import { ITEMS, itemDef, itemWeight, makeItem } from '../data/items.js';

export const EQUIP_SLOTS = ['primary', 'secondary', 'melee', 'kit', 'shield', 'tool1', 'tool2', 'safe'];
export const SLOT_NAMES = { primary: 'Primary', secondary: 'Secondary', melee: 'Melee Tool', kit: 'Kit', shield: 'Shield', tool1: 'Tool 1', tool2: 'Tool 2', safe: 'Safe Pocket' };

export function slotAccepts(slot, item) {
  const d = itemDef(item);
  if (!d) return false;
  switch (slot) {
    case 'primary':
    case 'secondary':
      return d.type === 'gun' || d.type === 'magic';
    case 'melee':
      return d.type === 'melee';
    case 'kit':
      return d.type === 'kit';
    case 'shield':
      return d.type === 'shield';
    case 'tool1':
    case 'tool2':
      return d.type === 'tool';
    case 'safe':
      return d.weight * item.qty <= 1.0 && !['gun', 'magic', 'kit', 'shield', 'melee'].includes(d.type);
    default:
      return false;
  }
}

// Inventory used both for the loadout (stash screen) and during a raid.
export class Inventory {
  constructor(data = {}, bonus = {}) {
    this.eq = {};
    for (const s of EQUIP_SLOTS) this.eq[s] = data[s] ? { ...data[s] } : null;
    this.bag = (data.bag || []).map((i) => ({ ...i }));
    this.bonus = bonus; // { slots, weight } from attributes
  }

  serialize() {
    const out = { bag: this.bag.map((i) => ({ ...i })) };
    for (const s of EQUIP_SLOTS) out[s] = this.eq[s] ? { ...this.eq[s] } : null;
    return out;
  }

  kitDef() {
    return this.eq.kit ? ITEMS[this.eq.kit.id] : ITEMS.kit_basic;
  }

  slots() {
    return this.kitDef().slots + (this.bonus.slots || 0);
  }

  weightCap() {
    return this.kitDef().weightCap + (this.bonus.weight || 0);
  }

  totalWeight() {
    let w = 0;
    for (const s of EQUIP_SLOTS) if (this.eq[s]) w += itemWeight(this.eq[s]);
    for (const i of this.bag) w += itemWeight(i);
    return w;
  }

  overweight() {
    return Math.max(0, this.totalWeight() - this.weightCap());
  }

  allItems() {
    const out = [];
    for (const s of EQUIP_SLOTS) if (this.eq[s]) out.push(this.eq[s]);
    return out.concat(this.bag);
  }

  /** True if primary, secondary, or melee holds a gun / magic / melee weapon. Bag items do not count. */
  hasEquippedWeapon() {
    for (const s of ['primary', 'secondary', 'melee']) {
      const it = this.eq[s];
      if (!it) continue;
      const t = ITEMS[it.id]?.type;
      if (t === 'gun' || t === 'magic' || t === 'melee') return true;
    }
    return false;
  }

  find(uid) {
    for (const s of EQUIP_SLOTS) if (this.eq[s]?.uid === uid) return { item: this.eq[s], where: s };
    const i = this.bag.findIndex((b) => b.uid === uid);
    if (i >= 0) return { item: this.bag[i], where: 'bag', index: i };
    return null;
  }

  countOf(id) {
    let n = 0;
    for (const i of this.bag) if (i.id === id) n += i.qty;
    if (this.eq.safe?.id === id) n += this.eq.safe.qty;
    return n;
  }

  // Adds an item, merging into stacks. Returns the number of units that did NOT fit.
  add(item) {
    const d = itemDef(item);
    if (!d) return item.qty;
    let left = item.qty;
    const max = d.stack || 1;
    if (max > 1) {
      for (const b of this.bag) {
        if (b.id !== item.id || b.qty >= max) continue;
        if (d.type === 'key' && b.map !== item.map) continue;
        const take = Math.min(max - b.qty, left);
        b.qty += take;
        left -= take;
        if (!left) return 0;
      }
    }
    while (left > 0 && this.bag.length < this.slots()) {
      const take = Math.min(max, left);
      const copy = { ...item, qty: take };
      if (left !== item.qty || this.bag.some((b) => b.uid === copy.uid)) copy.uid = makeItem(item.id).uid;
      this.bag.push(copy);
      left -= take;
    }
    return left;
  }

  canFit(item) {
    const d = itemDef(item);
    const max = d.stack || 1;
    if (this.bag.length < this.slots()) return true;
    if (max > 1) {
      let room = 0;
      for (const b of this.bag) if (b.id === item.id && (d.type !== 'key' || b.map === item.map)) room += max - b.qty;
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
        this.bag.splice(f.index, 1);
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

  // Consume `qty` of item id from the bag (and safe pocket). Returns true if enough existed.
  consume(id, qty = 1) {
    if (this.countOf(id) < qty) return false;
    let left = qty;
    for (let i = this.bag.length - 1; i >= 0 && left > 0; i--) {
      const b = this.bag[i];
      if (b.id !== id) continue;
      const take = Math.min(b.qty, left);
      b.qty -= take;
      left -= take;
      if (b.qty <= 0) this.bag.splice(i, 1);
    }
    if (left > 0 && this.eq.safe?.id === id) {
      const take = Math.min(this.eq.safe.qty, left);
      this.eq.safe.qty -= take;
      left -= take;
      if (this.eq.safe.qty <= 0) this.eq.safe = null;
    }
    return true;
  }

  ammoCount(ammoType) {
    let n = 0;
    for (const i of this.bag) if (ITEMS[i.id]?.type === 'ammo' && ITEMS[i.id].ammoType === ammoType) n += i.qty;
    return n;
  }

  takeAmmo(ammoType, qty) {
    let left = qty;
    for (let i = this.bag.length - 1; i >= 0 && left > 0; i--) {
      const b = this.bag[i];
      const d = ITEMS[b.id];
      if (d?.type !== 'ammo' || d.ammoType !== ammoType) continue;
      const take = Math.min(b.qty, left);
      b.qty -= take;
      left -= take;
      if (b.qty <= 0) this.bag.splice(i, 1);
    }
    return qty - left;
  }

  // Equip from bag into a slot; swaps the previous occupant back into the bag.
  equip(uid, slot) {
    const f = this.find(uid);
    if (!f || !slotAccepts(slot, f.item)) return false;
    if (f.where === slot) return true;
    const item = f.item;
    if (f.where === 'bag') this.bag.splice(f.index, 1);
    else this.eq[f.where] = null;
    const prev = this.eq[slot];
    this.eq[slot] = item;
    if (prev) {
      if (f.where !== 'bag' && slotAccepts(f.where, prev)) this.eq[f.where] = prev;
      else this.bag.push(prev);
    }
    return true;
  }

  unequip(slot) {
    const it = this.eq[slot];
    if (!it) return false;
    this.eq[slot] = null;
    this.bag.push(it);
    return true;
  }

  consumables() {
    return this.bag.filter((i) => ITEMS[i.id]?.type === 'consumable' || (ITEMS[i.id]?.type === 'tool' && ITEMS[i.id].toolType === 'trap'));
  }

  hasTool(toolType) {
    for (const s of ['tool1', 'tool2']) if (this.eq[s] && ITEMS[this.eq[s].id].toolType === toolType) return this.eq[s];
    return null;
  }
}
