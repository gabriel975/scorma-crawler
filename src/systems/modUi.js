import { ITEMS, itemDef, canAttachMod as baseCanAttach } from '../data/items.js';

export function gunSlotList(def) {
  if (!def) return [];
  if (def.gunType === 'dual_pistol' || def.id === 'gun_twin_fang') {
    const one = def.slotsL || def.slots || ['barrel', 'magazine', 'grip'];
    const right = def.slotsR || one;
    return [
      ...one.map((s) => ({ side: 'L', slot: s, label: `L ${s}` })),
      ...right.map((s) => ({ side: 'R', slot: s, label: `R ${s}` })),
    ];
  }
  return (def.slots || []).map((s) => ({ side: null, slot: s, label: s }));
}

export function magicRuneSlots(def) {
  const n = def?.runeSlots != null ? def.runeSlots : 2;
  return Array.from({ length: Math.max(0, n) }, () => 'rune');
}

export function weaponAttachSlots(item) {
  const d = itemDef(item);
  if (!d) return [];
  if (d.type === 'gun') return gunSlotList(d);
  if (d.type === 'magic') return magicRuneSlots(d).map((s, i) => ({ side: null, slot: s, label: `Rune ${i + 1}` }));
  if (d.type === 'drone') {
    const mods = d.moduleSlots || (d.id === 'drone_legendary' ? 2 : 1);
    const atts = d.attachSlots || (d.id === 'drone_legendary' ? 2 : 1);
    const out = [];
    for (let i = 0; i < atts; i++) out.push({ side: null, slot: 'drone_att', label: `Att ${i + 1}`, drone: 'att', index: i });
    for (let i = 0; i < mods; i++) out.push({ side: null, slot: 'drone_mod', label: `Mod ${i + 1}`, drone: 'mod', index: i });
    return out;
  }
  if (d.type === 'tool') return [{ side: null, slot: 'toolmod', label: 'tool' }];
  return [];
}

function ammoFits(weaponDef, modDef) {
  if (!modDef) return false;
  const need = modDef.ammoTypes || modDef.ammoType || modDef.ammo || modDef.fitsAmmo;
  if (!need) return true;
  const have = weaponDef?.stats?.ammo || weaponDef?.ammo;
  if (!have) return true;
  if (Array.isArray(need)) return need.includes(have);
  return need === have;
}

export function canAttachMod(weapon, modItem, slotMeta = null) {
  const wd = itemDef(weapon);
  const md = itemDef(modItem);
  if (!wd || !md) return false;
  if (wd.type === 'gun' && md.type === 'mod') {
    if (typeof baseCanAttach === 'function') {
      try {
        if (!baseCanAttach(weapon, modItem) && !(wd.slots || []).includes(md.modType) && wd.gunType !== 'dual_pistol') return false;
      } catch (_) { /* items API may be mid-merge */ }
    }
    if (slotMeta?.slot && md.modType && slotMeta.slot !== md.modType && slotMeta.slot !== 'rune') return false;
    if (!ammoFits(wd, md)) return false;
    return true;
  }
  if (wd.type === 'magic' && md.type === 'rune') return true;
  if (wd.type === 'drone') {
    if (md.type === 'drone_mod' || md.id?.startsWith('drone_mod_')) return !slotMeta || slotMeta.drone === 'mod' || slotMeta.slot === 'drone_mod';
    if (md.type === 'drone_att' || md.id?.startsWith('drone_att_')) return !slotMeta || slotMeta.drone === 'att' || slotMeta.slot === 'drone_att';
    if (md.type === 'drone_matt' || md.id?.startsWith('drone_matt_')) return true;
  }
  if (wd.type === 'tool' && md.type === 'mod' && md.modType === 'toolmod') return true;
  if (typeof baseCanAttach === 'function') {
    try { return baseCanAttach(weapon, modItem); } catch (_) { return false; }
  }
  return false;
}

export function attachedAt(weapon, slotIndex) {
  const d = itemDef(weapon);
  if (!d) return null;
  if (d.type === 'gun') {
    const slots = gunSlotList(d);
    const meta = slots[slotIndex];
    if (meta?.side === 'R') return weapon.modsR?.[slotIndex - (slots.length / 2)] || null;
    if (d.gunType === 'dual_pistol' || d.id === 'gun_twin_fang') return weapon.mods?.[slotIndex] || null;
    return weapon.mods?.[slotIndex] || null;
  }
  if (d.type === 'magic') return weapon.runes?.[slotIndex] || null;
  if (d.type === 'drone') {
    const slots = weaponAttachSlots(weapon);
    const meta = slots[slotIndex];
    if (meta?.drone === 'att') return weapon.attachments?.[meta.index] || null;
    if (meta?.drone === 'mod') return weapon.modules?.[meta.index] || null;
  }
  return weapon.toolMod || null;
}

export function setAttached(weapon, slotIndex, modId) {
  const d = itemDef(weapon);
  if (!d) return;
  if (d.type === 'gun') {
    const slots = gunSlotList(d);
    const meta = slots[slotIndex];
    if (d.gunType === 'dual_pistol' || d.id === 'gun_twin_fang') {
      const half = Math.ceil(slots.length / 2);
      if (slotIndex >= half) {
        weapon.modsR = weapon.modsR || Array(half).fill(null);
        weapon.modsR[slotIndex - half] = modId;
      } else {
        weapon.mods = weapon.mods || Array(half).fill(null);
        weapon.mods[slotIndex] = modId;
      }
      return;
    }
    weapon.mods = weapon.mods || [];
    weapon.mods[slotIndex] = modId;
    return;
  }
  if (d.type === 'magic') {
    const n = magicRuneSlots(d).length;
    weapon.runes = weapon.runes || Array(n).fill(null);
    weapon.runes[slotIndex] = modId;
    return;
  }
  if (d.type === 'drone') {
    const slots = weaponAttachSlots(weapon);
    const meta = slots[slotIndex];
    if (meta?.drone === 'att') {
      weapon.attachments = weapon.attachments || [];
      weapon.attachments[meta.index] = modId;
    } else if (meta?.drone === 'mod') {
      weapon.modules = weapon.modules || [];
      weapon.modules[meta.index] = modId;
    }
    return;
  }
  weapon.toolMod = modId;
}

export function ensureWeaponArrays(item) {
  const d = itemDef(item);
  if (!d || !item) return item;
  if (d.type === 'gun') {
    const slots = gunSlotList(d);
    if (d.gunType === 'dual_pistol' || d.id === 'gun_twin_fang') {
      const half = Math.ceil(slots.length / 2);
      item.mods = Array.from({ length: half }, (_, i) => item.mods?.[i] || null);
      item.modsR = Array.from({ length: half }, (_, i) => item.modsR?.[i] || null);
    } else {
      item.mods = Array.from({ length: (d.slots || []).length }, (_, i) => item.mods?.[i] || null);
    }
  }
  if (d.type === 'magic') {
    const n = magicRuneSlots(d).length;
    item.runes = Array.from({ length: n }, (_, i) => item.runes?.[i] || null);
  }
  if (d.type === 'drone') {
    const mods = d.moduleSlots || (d.id === 'drone_legendary' ? 2 : 1);
    const atts = d.attachSlots || (d.id === 'drone_legendary' ? 2 : 1);
    item.modules = Array.from({ length: mods }, (_, i) => item.modules?.[i] || null);
    item.attachments = Array.from({ length: atts }, (_, i) => item.attachments?.[i] || null);
    item.moduleAtts = Array.from({ length: mods }, (_, i) => item.moduleAtts?.[i] || [null, null]);
    if (item.hp == null) item.hp = d.hp || (d.id === 'drone_legendary' ? 140 : 90);
    item.collector = item.collector || [];
  }
  return item;
}

void ITEMS;
