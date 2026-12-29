// @ts-check
import { ITEMS, makeItem, allItemsOfType, canAttachMod } from '../data/items.js';
import { TIERS, TIER_INDEX } from '../config.js';
import { enemyDef } from '../data/enemies.js';
import { RULES } from '../data/rules.js';
import {
  LOOT_SETS_BY_RARITY, GEM_TYPES, GEM_TIERS, ARMOR_SLOTS, gemId,
} from '../data/armor.js';
import { ensureWeaponArrays, setAttached } from './modUi.js';
import { findAttachSlot } from './raidMods.js';
// Ensure recipe → Blueprint item registration runs before loot rolls.
import '../data/recipes.js';

const TIER_CURVES = {
  small: [55, 30, 12, 2.8, 0.2, 0],
  big: [25, 34, 25, 12, 3.8, 0.2],
  weapon: [25, 34, 25, 12, 3.8, 0.2],
  breach: [25, 34, 25, 12, 3.8, 0.2],
  unique: [0, 15, 40, 32, 12, 1],
  vault: [0, 5, 25, 42, 24, 4],
  boss: [0, 0, 20, 45, 30, 5],
};

const MAP_QUALITY = {
  foundry: 0, conservatory: 0.12, catacombs: 0.25, observatory: 0.4,
  mines: 0, roots: 0.12, tombs: 0.25,
};

const byType = {};
function pool(type) {
  if (!byType[type]) {
    try { byType[type] = allItemsOfType(type); } catch (_) { byType[type] = []; }
  }
  return byType[type] || [];
}

function itemExists(id) {
  return !!(id && ITEMS[id]);
}

function safeMake(id, qty = 1, extra = {}) {
  if (!itemExists(id)) return null;
  try {
    return makeItem(id, qty, extra);
  } catch (_) {
    return null;
  }
}

function lootTiers() {
  return TIERS.includes('special') ? TIERS : [...TIERS, 'special'];
}

function applyMapQuality(weights, biome) {
  const q = MAP_QUALITY[biome?.id] ?? (biome?.lootBonus || 0);
  const scaled = weights.map((w, i) => (i >= 2 ? w * (1 + q) : w));
  const sum = scaled.reduce((a, b) => a + b, 0) || 1;
  return scaled.map((w) => (w * 100) / sum);
}

/** Normalize Rare+ weights by map quality to sum 100. Exported for audits. */
export function scaleTierWeights(weights, biomeId) {
  return applyMapQuality(weights, { id: biomeId });
}

export function rollTierCurve(rng, curve, biome, luck = 0) {
  const tiers = lootTiers();
  let weights = (curve || TIER_CURVES.big).slice(0, tiers.length);
  while (weights.length < tiers.length) weights.push(0);
  weights = applyMapQuality(weights, biome);
  if (luck) {
    const bump = luck * (RULES.loot?.luckQualityMul ?? 2);
    weights = weights.map((w, i) => (i >= 2 ? w * (1 + bump * 0.08) : w));
    const sum = weights.reduce((a, b) => a + b, 0) || 1;
    weights = weights.map((w) => (w * 100) / sum);
  }
  return rng.weighted(tiers.map((t, i) => ({ v: t, w: Math.max(0, weights[i] || 0) })));
}

export function rollTier(rng, quality = 0, luck = 0) {
  const q = quality + luck * (RULES.loot?.luckQualityMul ?? 2);
  const w = [
    Math.max(2, 50 - q * 14),
    Math.max(4, 28 - q * 4),
    14 + q * 8,
    5 + q * 6,
    1.5 + q * 3,
    0.2 + q,
  ];
  const tiers = lootTiers();
  return rng.weighted(tiers.map((t, k) => ({ v: t, w: w[k] || 0 })));
}

function pickOfTier(rng, type, tier, filter = (_d) => true) {
  const list = pool(type);
  let cands = list.filter((d) => d.tier === tier && filter(d));
  let ti = TIER_INDEX[tier] ?? lootTiers().indexOf(tier);
  const tiers = lootTiers();
  while (!cands.length && ti > 0) {
    ti--;
    cands = list.filter((d) => d.tier === tiers[ti] && filter(d));
  }
  while (!cands.length && ti < tiers.length - 1) {
    ti++;
    cands = list.filter((d) => d.tier === tiers[ti] && filter(d));
  }
  return cands.length ? rng.pick(cands) : null;
}

function gearFilter(d) {
  if (!d) return false;
  if (d.id === 'kit_basic' || d.id === 'melee_crowbar') return false;
  if (d.type === 'melee' || d.type === 'key' || d.type === 'drone' || d.type === 'blueprint') return false;
  if (d.dropOnly && d.tier !== 'special') return false;
  if (d.hideoutOnly) return false;
  return true;
}

function blueprintPool(tier) {
  return Object.values(ITEMS).filter((d) => d.type === 'blueprint' && d.tier === tier);
}

/** Raid-only Blueprint drops. Training Ground has no containers / enemy loot. Trader never stocks these. */
let bpChanceMul = 1;
/** Phase 7: Nightmare tier slightly raises Blueprint odds (set per raid, reset on shutdown). */
export function setBlueprintChanceMul(n) { bpChanceMul = n > 0 ? n : 1; }

function maybeBlueprint(rng, items, chance, tier, unlockedBlueprints = null) {
  chance = Math.min(0.95, chance * bpChanceMul);
  if (!chance || !rng.chance(chance)) return;
  const pool = blueprintPool(tier);
  if (!pool.length) return;
  let picked;
  if (unlockedBlueprints && (unlockedBlueprints.size > 0 || unlockedBlueprints.length > 0)) {
    const learned = unlockedBlueprints instanceof Set ? unlockedBlueprints : new Set(unlockedBlueprints);
    picked = rng.weighted(pool.map((d) => ({ v: d, w: learned.has(d.recipeId) ? 1 : 2 })));
  } else {
    picked = rng.pick(pool);
  }
  const it = safeMake(picked.id);
  if (it) items.push(it);
}

/**
 * Chance-roll a compatible attachment onto freshly looted weapons.
 * Uses canAttachMod (ammoTypes array + slot rules) and places the mod at the
 * matching slot index — never blindly into mods[0].
 * Exported for unit tests.
 */
export function attachMods(rng, item, d) {
  if (!item || !d) return item;
  if (d.type === 'gun' && rng.chance(0.22 + (TIER_INDEX[d.tier] || 0) * 0.08)) {
    const mods = pool('mod').filter((m) => canAttachMod(item, { id: m.id }));
    if (mods.length) {
      const picked = rng.pick(mods);
      ensureWeaponArrays(item);
      const idx = findAttachSlot(item, { id: picked.id }, { preferEmpty: true });
      if (idx >= 0) setAttached(item, idx, picked.id);
    }
  }
  if (d.type === 'magic' && rng.chance(0.28)) {
    const runes = pool('rune');
    if (runes.length) {
      ensureWeaponArrays(item);
      const picked = rng.pick(runes);
      const idx = findAttachSlot(item, { id: picked.id }, { preferEmpty: true });
      if (idx >= 0) setAttached(item, idx, picked.id);
    }
  }
  return item;
}

/**
 * @param {any} rng
 * @param {{ curve?: any, biome?: any, luck?: number }} [opts]
 */
function armorLootItem(rng, { curve, biome, luck = 0 } = {}) {
  let tier = rollTierCurve(rng, curve, biome, luck);
  if (tier === 'special') {
    const sets = LOOT_SETS_BY_RARITY.special || ['phaseweave'];
    const setId = rng.pick(sets);
    const slot = rng.pick(ARMOR_SLOTS);
    return safeMake(`armor_${setId}_${slot}`);
  }
  const sets = LOOT_SETS_BY_RARITY[tier] || LOOT_SETS_BY_RARITY.common || ['scrap'];
  const setId = rng.pick(sets);
  const slot = rng.pick(ARMOR_SLOTS);
  const id = `armor_${setId}_${slot}`;
  if (itemExists(id)) return safeMake(id);
  return safeMake('armor_scrap_vest');
}

function maybeGem(rng, items, chance, quality = 0) {
  if (!rng.chance(chance)) return;
  const types = Object.keys(GEM_TYPES);
  if (!types.length) return;
  const type = rng.pick(types);
  let tier = 'flawed';
  if (quality >= 3 && rng.chance(0.28)) tier = 'perfect';
  else if (quality >= 2 && rng.chance(0.45)) tier = 'fine';
  if (!GEM_TIERS[tier]) tier = 'flawed';
  const it = safeMake(gemId(type, tier));
  if (it) items.push(it);
}

/**
 * @param {any} rng
 * @param {{ curve?: any, biome?: any, luck?: number, focus?: string }} [opts]
 */
function gearItem(rng, { curve, biome, luck = 0, focus = 'gear' } = {}) {
  const tier = rollTierCurve(rng, curve, biome, luck);
  let kind;
  if (focus === 'weapon') kind = rng.weighted({ gun: 70, mod: 30 });
  else if (focus === 'armory') kind = rng.weighted({ gun: 40, mod: 25, kit: 18, armor: 17 });
  else if (focus === 'arcane') kind = rng.weighted({ magic: 55, rune: 45 });
  else kind = rng.weighted({ gun: 18, magic: 17, mod: 20, rune: 15, kit: 15, armor: 15 });
  if (kind === 'armor') return armorLootItem(rng, { curve, biome, luck });
  let d = pickOfTier(rng, kind, tier, gearFilter);
  if (!d && focus === 'arcane') d = pickOfTier(rng, 'consumable', tier, (x) => x.id === 'c_mana' || x.id === 'c_mana_flask' || x.use?.mana);
  if (!d) d = pickOfTier(rng, focus === 'arcane' ? 'magic' : 'gun', tier, gearFilter);
  if (!d) return ammoItem(rng);
  const item = safeMake(d.id);
  return attachMods(rng, item, d);
}

function ammoItem(rng, mul = 1) {
  const weights = { ammo_light: 28, ammo_rifle: 24, ammo_shell: 16, ammo_heavy: 10, ammo_fuel: 12, ammo_grenade: 6 };
  const live = Object.fromEntries(Object.entries(weights).filter(([id]) => itemExists(id)));
  const a = Object.keys(live).length ? rng.weighted(live) : 'ammo_light';
  // Healthy stack sizes: light/rifle 10–22, shells/heavy/fuel 4–10 (fuel stays larger via base).
  const base = { ammo_light: 16, ammo_rifle: 14, ammo_shell: 7, ammo_heavy: 6, ammo_fuel: 28, ammo_grenade: 2 }[a] || 12;
  return safeMake(a, Math.max(1, Math.round(base * rng.float(0.7, 1.4) * mul))) || safeMake('ammo_light', 12);
}

/** Secondary ammo drop favoring common/matching types with healthy stacks. */
function secondaryAmmoDrop(rng, type, luck = 0) {
  const d = enemyDef(type);
  const family = d?.family || '';
  const atk = d?.atk || '';
  let weights = { ammo_light: 28, ammo_rifle: 22, ammo_shell: 14, ammo_heavy: 8, ammo_fuel: 10, ammo_grenade: 4 };
  if (family === 'machines' || atk === 'turret') {
    weights = { ammo_light: 18, ammo_rifle: 26, ammo_shell: 10, ammo_heavy: 16, ammo_fuel: 14, ammo_grenade: 6 };
  } else if (family === 'cultists' || atk === 'ranged') {
    weights = { ammo_light: 24, ammo_rifle: 30, ammo_shell: 12, ammo_heavy: 8, ammo_fuel: 8, ammo_grenade: 6 };
  }
  const live = Object.fromEntries(Object.entries(weights).filter(([id]) => itemExists(id)));
  const a = Object.keys(live).length ? rng.weighted(live) : 'ammo_light';
  const qty = {
    ammo_light: rng.int(10, 22),
    ammo_rifle: rng.int(10, 22),
    ammo_shell: rng.int(4, 10),
    ammo_heavy: rng.int(4, 10),
    ammo_fuel: rng.int(12, 28),
    ammo_grenade: rng.int(1, 3),
  }[a] || rng.int(8, 16);
  const luckMul = 1 + Math.min(0.35, luck * 0.2);
  return safeMake(a, Math.max(1, Math.round(qty * luckMul))) || safeMake('ammo_light', 12);
}

const MAT_COMMON = ['mat_scrap', 'mat_cloth', 'mat_bone', 'mat_fiber', 'mat_scrap_parts', 'mat_arcane_dust'];
const MAT_UNCOMMON = ['mat_powder', 'mat_volatile_oil', 'mat_med', 'mat_kevlar', 'mat_std_parts', 'mat_rune_stone', 'mat_circuit'];
const MAT_RARE = ['quest_heart_seed', 'mat_crystal', 'mat_alloy', 'mat_prec_parts', 'mat_servo'];
const MAT_EPIC = ['mat_void', 'mat_carbon', 'mat_master_parts', 'mat_ai'];
const MAT_LEGENDARY = ['mat_titan', 'mat_relic'];

function materialItem(rng, biome, quality = 0, mul = 1) {
  const bias = {
    foundry: { mat_scrap: 18, mat_circuit: 10, mat_scrap_parts: 12, mat_volatile_oil: 8 },
    conservatory: { mat_fiber: 18, mat_bone: 10, mat_kevlar: 6, quest_heart_seed: quality >= 1 ? 4 : 2 },
    catacombs: { mat_bone: 16, mat_arcane_dust: 12, mat_rune_stone: 8, mat_crystal: 6 },
    observatory: { mat_alloy: 14, mat_circuit: 12, mat_void: 8, mat_crystal: 8 },
    mines: { mat_scrap: 18, mat_circuit: 10, mat_scrap_parts: 12, mat_volatile_oil: 8 },
    roots: { mat_fiber: 18, mat_bone: 10, mat_kevlar: 6, quest_heart_seed: quality >= 1 ? 4 : 2 },
    tombs: { mat_bone: 16, mat_arcane_dust: 12, mat_rune_stone: 8, mat_crystal: 6 },
  }[biome?.id] || {};
  const w = {
    mat_scrap: 16, mat_cloth: 16, mat_bone: 12, mat_fiber: 12, mat_scrap_parts: 10, mat_arcane_dust: 10,
    mat_powder: 8, mat_volatile_oil: 6, mat_med: 6, mat_kevlar: 5, mat_std_parts: 5, mat_rune_stone: 5, mat_circuit: 5,
    ...bias,
  };
  if (quality >= 1) Object.assign(w, { mat_crystal: 4, mat_alloy: 4, mat_prec_parts: 3, mat_servo: 2 });
  if (quality >= 2) Object.assign(w, { mat_void: 2, mat_carbon: 2, mat_master_parts: 2, mat_ai: 1 });
  if (quality >= 3) Object.assign(w, { mat_titan: 0.4, mat_relic: 0.4 });
  const live = Object.fromEntries(Object.entries(w).filter(([id]) => itemExists(id)));
  const id = Object.keys(live).length ? rng.weighted(live) : (itemExists('mat_scrap') ? 'mat_scrap' : null);
  if (!id) return ammoItem(rng);
  return safeMake(id, Math.max(1, Math.round(rng.int(1, 3) * mul)));
}

let healDropMul = 1;
/** Phase 7: Famine mutator reduces healing drop weights (set per raid, reset on shutdown). */
export function setHealDropMul(n) { healDropMul = n >= 0 ? n : 1; }

function consumableItem(rng, quality) {
  // Bandage/medkit weights tuned so enemy HP heals land ~6–8%/kill at the buffed consumable roll.
  const w = {
    c_bandage: 40, c_flare: 10, c_mana: 10, c_stim: 7, c_frag: 7, c_antidote: 7,
    c_medkit: 18 + quality * 4, c_smoke: 3, c_heartbloom: quality >= 2 ? 2 : 0,
    c_stun: 2, c_incendiary: quality >= 1 ? 2 : 0, c_mana_flask: quality >= 1 ? 2 : 0,
  };
  if (healDropMul < 1) {
    w.c_bandage *= healDropMul;
    w.c_medkit *= healDropMul;
    w.c_heartbloom *= healDropMul;
  }
  const live = Object.fromEntries(Object.entries(w).filter(([id, wt]) => wt > 0 && itemExists(id)));
  const id = Object.keys(live).length ? rng.weighted(live) : (itemExists('c_bandage') ? 'c_bandage' : null);
  if (!id) return ammoItem(rng);
  return safeMake(id, rng.int(1, 2));
}

function maybeKey(rng, items, chance, id, extra) {
  if (!itemExists(id) || !rng.chance(chance)) return;
  const it = safeMake(id, 1, extra);
  if (it) items.push(it);
}

function maybeDrone(rng, items) {
  if (rng.chance(0.0015) && itemExists('drone_legendary')) {
    const it = safeMake('drone_legendary');
    if (it) items.push(it);
    return;
  }
  if (rng.chance(0.005) && itemExists('drone_epic')) {
    const it = safeMake('drone_epic');
    if (it) items.push(it);
  }
}

function maybeDroneParts(rng, items, chance) {
  if (!rng.chance(chance)) return;
  const types = ['drone_mod', 'drone_att', 'drone_matt'];
  const cands = types.flatMap((t) => pool(t)).concat(
    Object.values(ITEMS).filter((d) => d.id?.startsWith('drone_mod_') || d.id?.startsWith('drone_att_') || d.id?.startsWith('drone_matt_')),
  );
  const uniq = [];
  const seen = new Set();
  for (const d of cands) {
    if (!d || seen.has(d.id)) continue;
    seen.add(d.id);
    uniq.push(d);
  }
  if (!uniq.length) return;
  const it = safeMake(rng.pick(uniq).id);
  if (it) items.push(it);
}

function filler(rng, biome, quality) {
  const r = rng.next();
  if (r < 0.38) return ammoItem(rng, 1 + quality * 0.2);
  if (r < 0.72) return materialItem(rng, biome, quality);
  return consumableItem(rng, quality);
}

function normalizeKind(kind) {
  if (kind === 'crate') return 'main_small';
  if (kind === 'chest') return 'main_big';
  if (kind === 'chest_locked') return 'main_big';
  if (kind === 'armory' || kind === 'arcane_shrine' || kind === 'arcane') return kind === 'armory' ? 'armory' : 'arcane';
  if (kind === 'supply' || kind === 'supply_locker') return 'supply';
  return kind;
}

export function rollContainer(rng, { kind, biome, quality = 0, luck = 0, lootBonus = 0, unlockedBlueprints = null }) {
  const q = quality + lootBonus;
  const items = [];
  let credits = 0;
  /** @type {any} */
  const C = RULES.containers || {};
  const k = normalizeKind(kind);
  const push = (it) => { if (it) items.push(it); };

  if (k === 'ammo') {
    const n = rng.int(2, 4);
    for (let i = 0; i < n; i++) push(ammoItem(rng, 1.1));
    credits = rng.chance(0.25) ? rng.int(5, 20) : 0;
  } else if (k === 'main_small') {
    if (rng.chance(0.05)) push(gearItem(rng, { curve: TIER_CURVES.small, biome, luck }));
    else {
      const n = rng.int(C.mainSmallMin ?? 1, C.mainSmallMax ?? 2);
      for (let i = 0; i < n; i++) push(filler(rng, biome, q));
    }
    credits = rng.chance(0.45) ? rng.int(10, 40) : 0;
    maybeKey(rng, items, 0.02, 'key_supply');
    maybeKey(rng, items, 0.0025, 'key_hatch');
    maybeBlueprint(rng, items, 0.01, 'epic', unlockedBlueprints);
  } else if (k === 'main_big') {
    const n = rng.int(C.mainBigMin ?? 2, C.mainBigMax ?? 4);
    for (let i = 0; i < n; i++) {
      if (rng.chance(0.20)) push(gearItem(rng, { curve: TIER_CURVES.big, biome, luck }));
      else push(filler(rng, biome, q));
    }
    credits = rng.int(25, 90) + Math.round(q * 30);
    if (rng.chance(0.15) && itemExists('lore_page')) push(safeMake('lore_page'));
    maybeKey(rng, items, 0.03, 'key_supply');
    maybeKey(rng, items, 0.005, 'key_hatch');
    maybeKey(rng, items, 0.012, 'key_armory');
    maybeKey(rng, items, 0.012, 'key_arcane');
    maybeDroneParts(rng, items, 0.02);
    maybeBlueprint(rng, items, 0.05, 'epic', unlockedBlueprints);
    maybeGem(rng, items, 0.08, q);
  } else if (k === 'breach') {
    let geared = false;
    const n = rng.int(2, 3);
    for (let i = 0; i < n; i++) {
      if (!geared && rng.chance(0.75)) {
        push(gearItem(rng, { curve: TIER_CURVES.breach, biome, luck }));
        geared = true;
      } else push(filler(rng, biome, q));
    }
    credits = rng.int(30, 110) + Math.round(q * 40);
    if (rng.chance(0.2) && itemExists('lore_page')) push(safeMake('lore_page'));
    maybeKey(rng, items, 0.0075, 'key_hatch');
    maybeKey(rng, items, 0.025, 'key_armory');
    maybeKey(rng, items, 0.025, 'key_arcane');
    maybeDroneParts(rng, items, 0.06);
    if (rng.chance(0.001) && itemExists('mat_titan')) push(safeMake('mat_titan'));
    maybeBlueprint(rng, items, 0.06, 'epic', unlockedBlueprints);
    maybeBlueprint(rng, items, 0.03, 'legendary', unlockedBlueprints);
    maybeGem(rng, items, 0.18, 2);
  } else if (k === 'vault') {
    push(gearItem(rng, { curve: TIER_CURVES.vault, biome, luck }));
    const extra = rng.int(2, 3);
    for (let i = 0; i < extra; i++) {
      if (rng.chance(0.20)) push(gearItem(rng, { curve: TIER_CURVES.vault, biome, luck }));
      else push(materialItem(rng, biome, 3, 1.8));
    }
    credits = rng.int(60, 160) + Math.round(q * 50);
    if (rng.chance(0.35) && itemExists('lore_page')) push(safeMake('lore_page'));
    maybeKey(rng, items, 0.003, 'key_master', { uses: 3 });
    maybeDrone(rng, items);
    maybeDroneParts(rng, items, 0.15);
    if (rng.chance(0.08) && itemExists('mat_titan')) push(safeMake('mat_titan'));
    if (rng.chance(0.08) && itemExists('mat_relic')) push(safeMake('mat_relic'));
    maybeBlueprint(rng, items, 0.14, 'epic', unlockedBlueprints);
    maybeBlueprint(rng, items, 0.15, 'legendary', unlockedBlueprints);
    maybeGem(rng, items, 0.40, 3);
    if (rng.chance(0.12)) {
      const pw = safeMake(`armor_phaseweave_${rng.pick(ARMOR_SLOTS)}`);
      if (pw) items.push(pw);
    }
  } else if (k === 'weapon') {
    push(gearItem(rng, { curve: TIER_CURVES.weapon, biome, luck, focus: 'weapon' }));
    if (rng.chance(0.5)) push(gearItem(rng, { curve: TIER_CURVES.weapon, biome, luck, focus: 'weapon' }));
    push(ammoItem(rng, 1.3));
    credits = rng.chance(0.4) ? rng.int(20, 70) : 0;
    maybeBlueprint(rng, items, 0.07, 'epic', unlockedBlueprints);
  } else if (k === 'armory') {
    const n = rng.int(2, 4);
    for (let i = 0; i < n; i++) push(gearItem(rng, { curve: TIER_CURVES.unique, biome, luck, focus: 'armory' }));
    credits = rng.int(40, 120);
    maybeDrone(rng, items);
    maybeDroneParts(rng, items, 0.06);
    if (rng.chance(0.001) && itemExists('mat_titan')) push(safeMake('mat_titan'));
    maybeBlueprint(rng, items, 0.08, 'epic', unlockedBlueprints);
    maybeBlueprint(rng, items, 0.05, 'legendary', unlockedBlueprints);
  } else if (k === 'arcane') {
    const n = rng.int(2, 4);
    for (let i = 0; i < n; i++) {
      if (rng.chance(0.7)) push(gearItem(rng, { curve: TIER_CURVES.unique, biome, luck, focus: 'arcane' }));
      else push(consumableItem(rng, 1) || safeMake('c_mana', 1));
    }
    credits = rng.int(40, 120);
    maybeDrone(rng, items);
    maybeDroneParts(rng, items, 0.06);
    if (rng.chance(0.001) && itemExists('mat_relic')) push(safeMake('mat_relic'));
    maybeBlueprint(rng, items, 0.08, 'epic', unlockedBlueprints);
    maybeBlueprint(rng, items, 0.05, 'legendary', unlockedBlueprints);
  } else if (k === 'supply') {
    const n = rng.int(2, 4);
    for (let i = 0; i < n; i++) {
      const r = rng.next();
      if (r < 0.4) push(consumableItem(rng, q));
      else if (r < 0.75) push(ammoItem(rng, 1.2));
      else push(materialItem(rng, biome, 1, 1.3));
    }
    credits = rng.int(15, 50);
    maybeBlueprint(rng, items, 0.04, 'epic', unlockedBlueprints);
  } else {
    const n = rng.int(1, 2);
    for (let i = 0; i < n; i++) push(filler(rng, biome, q));
    credits = rng.chance(0.4) ? rng.int(10, 40) : 0;
  }

  return { items: items.filter(Boolean), credits };
}

function isElite(type) {
  const d = enemyDef(type);
  if (!d) return false;
  if (d.elite) return true;
  return type === 'golem' || type === 'wraith' || type === 'turret' || type === 'cult_caster';
}

const ELITE_GEAR_CURVE = [0, 55, 32, 11, 2, 0];
const ELITE_REWARD_TYPES = new Set(['gun', 'magic', 'mod', 'rune', 'kit', 'armor', 'gem', 'material']);

function eliteUncommonPlusDrop(rng, biome, luck, materialsMul) {
  if (rng.chance(0.5)) {
    const g = gearItem(rng, { curve: ELITE_GEAR_CURVE, biome, luck });
    if (g && (TIER_INDEX[ITEMS[g.id]?.tier] ?? 0) >= 1) return g;
  }
  const matPool = [...MAT_UNCOMMON, ...MAT_RARE].filter(
    (id) => itemExists(id) && ITEMS[id].type === 'material' && (TIER_INDEX[ITEMS[id].tier] ?? 0) >= 1,
  );
  if (matPool.length) {
    return safeMake(rng.pick(matPool), Math.max(1, Math.round(rng.int(1, 2) * materialsMul)));
  }
  return gearItem(rng, { curve: ELITE_GEAR_CURVE, biome, luck });
}

/**
 * @param {any} rng
 * @param {string} type
 * @param {{ luck?: number, biome?: any, materialsMul?: number, isElite?: boolean, unlockedBlueprints?: any, isTraining?: boolean }} [opts]
 */
export function rollEnemyDrop(rng, type, {
  luck = 0,
  biome,
  materialsMul = 1,
  isElite: eliteOpt = false,
  unlockedBlueprints = null,
  isTraining = false,
} = {}) {
  const d = enemyDef(type);
  const out = { items: [], credits: 0 };
  if (!d) return out;
  const elite = !!(eliteOpt || d.elite || isElite(type));
  if (rng.chance(0.4)) out.credits = Math.round(d.xp * rng.float(0.8, 2.2));
  if (rng.chance(0.5 + luck * 0.5)) {
    const id = rng.pick(d.drops || ['mat_bone']);
    const mapped = ITEMS[id] ? id : (id === 'mat_crystal' && ITEMS.mat_crystal ? 'mat_crystal' : null);
    if (mapped && ITEMS[mapped]) {
      out.items.push(safeMake(mapped, ITEMS[mapped].type === 'ammo' ? rng.int(6, 14) : Math.max(1, Math.round(rng.int(1, 2) * materialsMul))));
    } else {
      const mat = materialItem(rng, biome, 0, materialsMul);
      if (mat) out.items.push(mat);
    }
  }
  // Buffed heal drop: ~15%+ base → ~6–8% HP heals/kill after bandage/medkit weights.
  if (rng.chance(0.15 + luck * 0.15)) {
    const c = consumableItem(rng, 0);
    if (c) out.items.push(c);
  }
  // Dedicated secondary ammo roll (~35% + luck), matching family/atk when possible.
  if (rng.chance(0.35 + luck * 0.15)) {
    const ammo = secondaryAmmoDrop(rng, type, luck);
    if (ammo) out.items.push(ammo);
  }
  if (rng.chance(0.02 + luck * 0.05)) {
    const g = gearItem(rng, { curve: TIER_CURVES.small, biome, luck });
    if (g) out.items.push(g);
  }
  maybeKey(rng, out.items, 0.01, 'key_supply');
  maybeKey(rng, out.items, 0.0025, 'key_hatch');
  if (elite) {
    const hasUncommonPlus = out.items.some((it) => {
      const def = it && ITEMS[it.id];
      return !!(def && ELITE_REWARD_TYPES.has(def.type) && (TIER_INDEX[def.tier] ?? 0) >= 1);
    });
    if (!hasUncommonPlus) {
      const bonus = eliteUncommonPlusDrop(rng, biome, luck, materialsMul);
      if (bonus) out.items.push(bonus);
    }
    maybeKey(rng, out.items, 0.04, 'key_armory');
    maybeKey(rng, out.items, 0.04, 'key_arcane');
    if (!isTraining) {
      maybeBlueprint(rng, out.items, 0.04, 'epic', unlockedBlueprints);
    }
  }
  out.items = out.items.filter(Boolean);
  return out;
}

export function rollBossDrop(rng, biome, luck = 0, { unlockedBlueprints = null, bossType = null } = {}) {
  const biomeId = biome?.id || 'foundry';
  const isArchon = bossType === 'aethelgard' || bossType === 'observatory_archon' || biomeId === 'observatory';

  // Phase 5 PR4 — Aethelgard guaranteed endgame package.
  if (isArchon) {
    const items = [];
    const key = safeMake('key_boss', 1, { map: biomeId }) || safeMake('key_vault', 1, { map: biomeId });
    if (key) items.push(key);
    // 1 guaranteed Legendary gear piece (force legendary tier).
    let legendaryGear = null;
    for (let attempt = 0; attempt < 12 && !legendaryGear; attempt++) {
      const kind = rng.weighted({ gun: 25, magic: 25, armor: 25, kit: 15, mod: 10 });
      if (kind === 'armor') {
        legendaryGear = armorLootItem(rng, { curve: [0, 0, 0, 0, 100, 0], biome, luck });
      } else {
        const d = pickOfTier(rng, kind, 'legendary', gearFilter);
        if (d) {
          legendaryGear = safeMake(d.id, 1);
          if (legendaryGear) attachMods(rng, legendaryGear, d);
        }
      }
      if (legendaryGear && ITEMS[legendaryGear.id]?.tier !== 'legendary') legendaryGear = null;
    }
    if (!legendaryGear) {
      legendaryGear = gearItem(rng, { curve: [0, 0, 0, 0, 100, 0], biome, luck });
    }
    if (legendaryGear) items.push(legendaryGear);
    // 1 guaranteed Perfect gem.
    {
      const types = Object.keys(GEM_TYPES);
      if (types.length) {
        const gem = safeMake(gemId(rng.pick(types), 'perfect'));
        if (gem) items.push(gem);
      }
    }
    // 1 Blueprint roll at Legendary odds (always attempt legendary BP).
    maybeBlueprint(rng, items, 1, 'legendary', unlockedBlueprints);
    const m1 = materialItem(rng, biome, 3, 3);
    if (m1) items.push(m1);
    if (itemExists('mat_void')) items.push(safeMake('mat_void', rng.int(2, 3)));
    // Guaranteed useful ammo stacks on Archon kills.
    {
      const a1 = ammoItem(rng, 1.8);
      if (a1) items.push(a1);
      const a2 = ammoItem(rng, 1.5);
      if (a2) items.push(a2);
    }
    return { items: items.filter(Boolean), credits: rng.int(600, 900) };
  }

  const items = [];
  const key = safeMake('key_boss', 1, { map: biomeId }) || safeMake('key_vault', 1, { map: biomeId });
  if (key) items.push(key);
  const g1 = gearItem(rng, { curve: TIER_CURVES.boss, biome, luck });
  const g2 = gearItem(rng, { curve: TIER_CURVES.boss, biome, luck });
  if (g1) items.push(g1);
  if (g2) items.push(g2);
  const m1 = materialItem(rng, biome, 3, 3);
  if (m1) items.push(m1);
  if (itemExists('mat_void')) items.push(safeMake('mat_void', rng.int(1, 2)));
  maybeKey(rng, items, 0.01, 'key_master', { uses: 3 });
  maybeDroneParts(rng, items, 0.20);
  maybeBlueprint(rng, items, 0.35, 'epic', unlockedBlueprints);
  maybeBlueprint(rng, items, 0.35, 'legendary', unlockedBlueprints);
  maybeGem(rng, items, 0.55, 3);
  // Guaranteed useful ammo stacks on boss kills.
  {
    const a1 = ammoItem(rng, 1.6);
    if (a1) items.push(a1);
    const a2 = ammoItem(rng, 1.4);
    if (a2) items.push(a2);
  }
  if (rng.chance(0.22)) {
    const pw = safeMake(`armor_phaseweave_${rng.pick(ARMOR_SLOTS)}`);
    if (pw) items.push(pw);
  }
  return { items: items.filter(Boolean), credits: rng.int(300, 600) };
}

export function offeringSellValue(item) {
  if (!item) return 0;
  const def = ITEMS[item.id];
  const unit = def?.value ?? 0;
  const qty = Math.max(1, item.qty | 0);
  return unit * qty;
}

export function offeringQualityBand(sellValue) {
  const A = (/** @type {any} */ (RULES)).offeringAltar || {};
  const v = Math.max(0, sellValue | 0);
  if (v < (A.junkMax ?? 3000)) return 'Junk';
  if (v < (A.lowMax ?? 6000)) return 'Low';
  if (v < (A.midMax ?? 9000)) return 'Mid';
  if (v < (A.highMax ?? 15000)) return 'High';
  return 'Top';
}

const OFFERING_ODDS_KEY = {
  Junk: 'oddsJunk',
  Low: 'oddsLow',
  Mid: 'oddsMid',
  High: 'oddsHigh',
  Top: 'oddsTop',
};

const OFFERING_GEAR_TYPES = ['gun', 'magic', 'mod', 'rune', 'kit', 'armor', 'gem'];

export function rollOfferingReward(rng, sellValue) {
  const band = offeringQualityBand(sellValue);
  const A = (/** @type {any} */ (RULES)).offeringAltar || {};
  const weights = A[OFFERING_ODDS_KEY[band]] || A.oddsJunk || [60, 30, 10, 0, 0, 0];
  if (band === 'Top' && rng.chance(0.005)) {
    const drone = safeMake('drone_legendary') || safeMake('drone_epic');
    if (drone) return { item: drone, band, tier: drone && ITEMS[drone.id]?.tier };
  }
  const tiers = lootTiers();
  const w = tiers.map((t, i) => ({ v: t, w: Math.max(0, Number(weights[i]) || 0) }));
  const tier = rng.weighted(w);
  let cands = [];
  for (const type of OFFERING_GEAR_TYPES) {
    cands = cands.concat(pool(type).filter((d) => d.tier === tier && d.id !== 'kit_basic' && gearFilter(d)));
  }
  let ti = tiers.indexOf(tier);
  while (!cands.length && ti > 0) {
    ti--;
    for (const type of OFFERING_GEAR_TYPES) {
      cands = cands.concat(pool(type).filter((d) => d.tier === tiers[ti] && d.id !== 'kit_basic' && gearFilter(d)));
    }
  }
  while (!cands.length && ti < tiers.length - 1) {
    ti++;
    for (const type of OFFERING_GEAR_TYPES) {
      cands = cands.concat(pool(type).filter((d) => d.tier === tiers[ti] && d.id !== 'kit_basic' && gearFilter(d)));
    }
  }
  if (!cands.length) return { item: gearItem(rng, { curve: TIER_CURVES.big, biome: { id: 'tombs' } }), band, tier };
  const d = rng.pick(cands);
  if (d.type === 'armor') {
    const item = armorLootItem(rng, { curve: TIER_CURVES.big, biome: { id: 'tombs' } });
    return { item, band, tier: item && ITEMS[item.id]?.tier };
  }
  const item = safeMake(d.id, 1);
  attachMods(rng, item, d);
  return { item, band, tier };
}

export { MAT_COMMON, MAT_UNCOMMON, MAT_RARE, MAT_EPIC, MAT_LEGENDARY };
