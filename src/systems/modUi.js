// @ts-check
import { ITEMS, itemDef, canAttachMod as baseCanAttach } from '../data/items.js';

function slotBase(slot) {
  return String(slot || '').replace(/_l$|_r$/i, '');
}

export function gunSlotList(def) {
  if (!def) return [];
  if (def.gunType === 'dual_pistol' || def.id === 'gun_twin_fang') {
    if (def.slotsL || def.slotsR) {
      const one = def.slotsL || ['barrel', 'magazine', 'grip'];
      const right = def.slotsR || one;
      return [
        ...one.map((s) => ({ side: 'L', slot: slotBase(s), label: `L ${slotBase(s)}` })),
        ...right.map((s) => ({ side: 'R', slot: slotBase(s), label: `R ${slotBase(s)}` })),
      ];
    }
    const slots = def.slots || [];
    const left = slots.filter((s) => /_l$/i.test(s)).map((s) => slotBase(s));
    const right = slots.filter((s) => /_r$/i.test(s)).map((s) => slotBase(s));
    if (left.length || right.length) {
      return [
        ...left.map((s) => ({ side: 'L', slot: s, label: `L ${s}` })),
        ...right.map((s) => ({ side: 'R', slot: s, label: `R ${s}` })),
      ];
    }
    const one = ['barrel', 'magazine', 'grip'];
    return [
      ...one.map((s) => ({ side: 'L', slot: s, label: `L ${s}` })),
      ...one.map((s) => ({ side: 'R', slot: s, label: `R ${s}` })),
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
  if (d.type === 'drone_module') {
    const n = d.modAttachSlots || 2;
    return Array.from({ length: n }, (_, i) => ({
      side: null, slot: 'drone_matt', label: `Chip ${i + 1}`, drone: 'matt', index: i, fits: d.id,
    }));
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

function isDroneMod(md) {
  return md?.type === 'drone_module' || md?.type === 'drone_mod' || md?.id?.startsWith('drone_mod_');
}
function isDroneAtt(md) {
  return md?.type === 'drone_attach' || md?.type === 'drone_att' || md?.id?.startsWith('drone_att_');
}
function isDroneMatt(md) {
  return md?.type === 'drone_mod_attach' || md?.type === 'drone_matt' || md?.id?.startsWith('drone_matt_');
}

export function canAttachMod(weapon, modItem, slotMeta = null) {
  const wd = itemDef(weapon);
  const md = itemDef(modItem);
  if (!wd || !md) return false;
  if (wd.type === 'gun' && md.type === 'mod') {
    if (typeof baseCanAttach === 'function') {
      try {
        if (!baseCanAttach(weapon, modItem)) return false;
      } catch (_) { /* items API may be mid-merge */ }
    }
    if (slotMeta?.slot && md.modType && slotBase(slotMeta.slot) !== slotBase(md.modType) && slotMeta.slot !== 'rune') return false;
    if (!ammoFits(wd, md)) return false;
    return true;
  }
  if (wd.type === 'magic' && md.type === 'rune') return true;
  if (wd.type === 'drone') {
    if (isDroneMod(md)) return !slotMeta || slotMeta.drone === 'mod' || slotMeta.slot === 'drone_mod';
    if (isDroneAtt(md)) return !slotMeta || slotMeta.drone === 'att' || slotMeta.slot === 'drone_att';
  }
  if (wd.type === 'drone_module' && isDroneMatt(md)) {
    if (slotMeta && slotMeta.drone !== 'matt' && slotMeta.slot !== 'drone_matt') return false;
    return !md.fits || md.fits === 'any' || md.fits === wd.id;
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
    if (meta?.side === 'R') {
      const half = Math.ceil(slots.length / 2);
      return weapon.modsR?.[slotIndex - half] || null;
    }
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
  if (d.type === 'drone_module') {
    const slots = weaponAttachSlots(weapon);
    const meta = slots[slotIndex];
    return weapon.modAttachments?.[meta?.index ?? slotIndex] || null;
  }
  return weapon.toolMod || null;
}

export function setAttached(weapon, slotIndex, modId) {
  const d = itemDef(weapon);
  if (!d) return;
  if (d.type === 'gun') {
    const slots = gunSlotList(d);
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
      const prev = weapon.modules[meta.index];
      weapon.modules[meta.index] = modId;
      // Keep per-module chip slots aligned with module index
      weapon.moduleAtts = weapon.moduleAtts || [];
      if (!weapon.moduleAtts[meta.index]) weapon.moduleAtts[meta.index] = [null, null];
      if (!modId) weapon.moduleAtts[meta.index] = [null, null];
      void prev;
    }
    return;
  }
  if (d.type === 'drone_module') {
    const n = d.modAttachSlots || 2;
    weapon.modAttachments = weapon.modAttachments || Array(n).fill(null);
    weapon.modAttachments[slotIndex] = modId;
    return;
  }
  weapon.toolMod = modId;
}

/** Module-attachment slots for a module installed on a drone (index into modules[]). */
export function droneModuleMattSlots(droneItem, modIndex) {
  const mid = droneItem?.modules?.[modIndex];
  if (!mid) return [];
  const md = ITEMS[mid];
  const n = md?.modAttachSlots || 2;
  return Array.from({ length: n }, (_, i) => ({
    side: null, slot: 'drone_matt', label: `Chip ${i + 1}`, drone: 'matt', index: i, modIndex, fits: mid,
  }));
}

export function droneMattAt(droneItem, modIndex, chipIndex) {
  return droneItem?.moduleAtts?.[modIndex]?.[chipIndex] || null;
}

export function setDroneMatt(droneItem, modIndex, chipIndex, mattId) {
  ensureWeaponArrays(droneItem);
  if (!droneItem.moduleAtts[modIndex]) droneItem.moduleAtts[modIndex] = [null, null];
  droneItem.moduleAtts[modIndex][chipIndex] = mattId;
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
    item.moduleAtts = Array.from({ length: mods }, (_, i) => {
      const pair = item.moduleAtts?.[i];
      return Array.isArray(pair) ? [pair[0] || null, pair[1] || null] : [null, null];
    });
    const maxHp = droneMaxHp(item);
    if (item.hp == null) item.hp = maxHp;
    item.collector = item.collector || [];
    if (item.turretAmmo == null) item.turretAmmo = 0;
    if (item.medicFill == null) item.medicFill = 0;
    if (item.shieldFill != null) delete item.shieldFill;
  }
  if (d.type === 'drone_module') {
    const n = d.modAttachSlots || 2;
    item.modAttachments = Array.from({ length: n }, (_, i) => item.modAttachments?.[i] || null);
  }
  return item;
}

/** Max HP including Reinforced Hull, matching item defs (Epic 120 / Legendary 180). */
export function droneMaxHp(item) {
  const d = itemDef(item);
  if (!d) return 120;
  let base = d.maxHp || (item.id === 'drone_legendary' ? 180 : 120);
  let hull = 0;
  for (const id of item.attachments || []) {
    if (!id || !String(id).startsWith('drone_att_hull')) continue;
    const eff = ITEMS[id]?.eff?.hp;
    if (eff) hull = Math.max(hull, eff);
  }
  let chassis = 0;
  for (const pair of item.moduleAtts || []) {
    for (const id of pair || []) {
      if (!id || !String(id).startsWith('drone_matt_cap')) continue;
      const eff = ITEMS[id]?.eff?.hpMul;
      if (typeof eff === 'number') chassis += eff;
    }
  }
  return Math.round(base * (1 + hull) * (1 + chassis));
}

export function droneTurretAmmoCap(item) {
  let cap = 40;
  let bonus = 0;
  for (const pair of item.moduleAtts || []) {
    for (const id of pair || []) {
      if (!id || !String(id).includes('hopper')) continue;
      bonus = Math.max(bonus, ITEMS[id]?.eff?.ammoCap || 0);
    }
  }
  return Math.round(cap * (1 + bonus));
}

export function restoreDroneHpFull(item) {
  if (!item || ITEMS[item.id]?.type !== 'drone') return;
  ensureWeaponArrays(item);
  item.hp = droneMaxHp(item);
}

void ITEMS;
