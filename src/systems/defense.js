// @ts-check
/**
 * DEF → damage reduction, durability wear, Stash repair costs.
 */
import {
  ARMOR_SLOTS, ARMOR_SETS, REPAIR_COSTS, isArmorBroken, normalizeArmorInstance, pieceById, gemStats,
} from '../data/armor.js';
import { ITEMS, itemDef } from '../data/items.js';

/** Hard cap so Legendary Titan + Topaz + skills stay tanky without trivializing bosses. */
export const MAX_DAMAGE_REDUCTION = 0.65;

/** Blend of pre-DR vs post-DR for durability wear (higher → tanks pay less on mitigated hits). */
export const WEAR_TAKEN_BLEND = 0.6;

/** DR = min(cap, DEF / (DEF + 100)) */
export function damageReduction(def) {
  const d = Math.max(0, Number(def) || 0);
  return Math.min(MAX_DAMAGE_REDUCTION, d / (d + 100));
}

/** effectiveDEF = DEF × (1 − ap), ap clamped 0–1 */
export function effectiveDef(def, ap = 0) {
  const a = Math.max(0, Math.min(1, Number(ap) || 0));
  return Math.max(0, Number(def) || 0) * (1 - a);
}

/** damage taken after armor DR */
export function applyArmorDr(incoming, def, ap = 0) {
  const eff = effectiveDef(def, ap);
  const dr = damageReduction(eff);
  return Math.max(0, (Number(incoming) || 0) * (1 - dr));
}

/**
 * Durability wear per hit.
 * Blends raw incoming with post-DR taken so high-DR tanks don't pay full Alloy tax on mitigated hits.
 * @param {number} incomingBeforeDr
 * @param {number} [takenAfterDr] defaults to incoming (legacy)
 */
export function wearForHit(incomingBeforeDr, takenAfterDr = null) {
  const raw = Math.max(0, Number(incomingBeforeDr) || 0);
  const taken = takenAfterDr == null ? raw : Math.max(0, Number(takenAfterDr) || 0);
  const blend = Math.max(0, Math.min(1, WEAR_TAKEN_BLEND));
  const blended = raw * (1 - blend) + taken * blend;
  return Math.max(0.5, blended * 0.08);
}

/**
 * Split wear across unbroken worn pieces: Vest 50%, Helmet 25%, Boots 25%.
 * Missing/broken shares redistribute among remaining pieces.
 */
export function splitWear(totalWear, pieces) {
  const shares = { vest: 0.5, helmet: 0.25, boots: 0.25 };
  const active = ARMOR_SLOTS.filter((s) => {
    const p = pieces[s];
    return p && !p.broken;
  });
  const out = { helmet: 0, vest: 0, boots: 0 };
  if (!active.length) return out;
  let weightSum = 0;
  for (const s of active) weightSum += shares[s];
  for (const s of active) {
    out[s] = totalWear * (shares[s] / weightSum);
  }
  return out;
}

/**
 * Apply durability wear to equipped armor instances on an inventory.
 * @param {any} inv
 * @param {number} incomingBeforeDr
 * @param {number} [wearMul]
 * @param {number} [takenAfterDr] post-DR HP damage for wear blending
 * @returns {{ broken: string[], wear: object }} slots that just hit 0
 */
export function applyArmorWear(inv, incomingBeforeDr, wearMul = 1, takenAfterDr = null) {
  const total = wearForHit(incomingBeforeDr, takenAfterDr) * Math.max(0, wearMul);
  const state = {};
  for (const slot of ARMOR_SLOTS) {
    const item = inv?.eq?.[slot];
    const def = itemDef(item);
    if (!item || !def || def.type !== 'armor') {
      state[slot] = { broken: true };
      continue;
    }
    normalizeArmorInstance(item, def);
    state[slot] = { broken: isArmorBroken(item, def), item, def };
  }
  const split = splitWear(total, state);
  const newlyBroken = [];
  for (const slot of ARMOR_SLOTS) {
    const w = split[slot];
    if (!w || !state[slot].item) continue;
    const item = state[slot].item;
    const wasBroken = state[slot].broken;
    item.durability = Math.max(0, (item.durability ?? state[slot].def.durabilityMax) - w);
    if (!wasBroken && item.durability <= 0) newlyBroken.push(slot);
  }
  return { broken: newlyBroken, wear: split };
}

/** repair units = ceil(fullUnits × missingDur%), min 1 when damaged; Field Repair reduces units. */
export function repairUnitsNeeded(item, def, repairCostMul = 1) {
  if (!item || !def || def.type !== 'armor') return 0;
  const max = def.durabilityMax || 1;
  const cur = item.durability != null ? item.durability : max;
  if (cur >= max) return 0;
  const missing = (max - cur) / max;
  const base = REPAIR_COSTS[def.tier]?.units ?? 3;
  const raw = Math.ceil(base * missing * Math.max(0.05, repairCostMul));
  return Math.max(1, raw);
}

export function repairCostFor(item, def, repairCostMul = 1) {
  if (!item || !def || def.type !== 'armor') return null;
  const units = repairUnitsNeeded(item, def, repairCostMul);
  if (units <= 0) return null;
  const mat = REPAIR_COSTS[def.tier]?.mat || 'mat_scrap';
  return { mat, units };
}

export function bloodrageBonus(missingHpPct) {
  return Math.min(20, Math.floor((Number(missingHpPct) || 0) / 4)) / 100;
}

/**
 * Aggregate DEF + role stats from worn armor, gems, and active 3-piece set.
 * broken pieces and their gems contribute nothing.
 */
export function computeArmorTotals(equipped, opts = {}) {
  const skillDef = opts.skillDef || 0;
  const tempDef = opts.tempDef || 0;
  const missingHpPct = opts.missingHpPct || 0;

  let pieceDef = 0;
  let gemDef = 0;
  const totals = {
    def: 0,
    hp: 0,
    weaponDamage: 0,
    spellDamage: 0,
    mana: 0,
    manaRegen: 0,
    cooldownReduction: 0,
    critChance: 0,
    critDamage: 0,
    moveSpeed: 0,
    staminaRegen: 0,
    dodgeCost: 0,
    noise: 0,
    attackSpeed: 0,
    lifesteal: 0,
    healingPower: 0,
    reviveSpeed: 0,
    revivedHp: 0,
    knockbackResist: 0,
    fireRate: 0,
    droneDamage: 0,
    droneHp: 0,
    droneCd: 0,
    lootSpeed: 0,
  };

  const addStats = (src) => {
    if (!src) return;
    for (const [k, v] of Object.entries(src)) {
      if (k === 'def') gemDef += v;
      else if (totals[k] != null) totals[k] += v;
    }
  };

  const worn = [];
  const active = [];
  for (const slot of ARMOR_SLOTS) {
    const item = equipped?.[slot];
    const def = item ? (ITEMS[item.id] || pieceById(item.id)) : null;
    if (!item || !def || (def.type && def.type !== 'armor' && !def.set)) continue;
    const piece = pieceById(item.id) || def;
    worn.push({ slot, item, piece });
    if (isArmorBroken(item, { ...piece, type: 'armor', durabilityMax: piece.durabilityMax })) continue;
    active.push({ slot, item, piece });
    pieceDef += piece.def || 0;
    addStats(piece.stats);
    const sockets = Array.isArray(item.sockets) ? item.sockets : [];
    for (const gid of sockets) {
      if (!gid) continue;
      addStats(gemStats(gid));
    }
  }

  let setId = null;
  let setBonus = null;
  let setDef = 0;
  let setPct = 0;
  if (active.length === 3) {
    const sid = active[0].piece.set;
    if (active.every((a) => a.piece.set === sid)) {
      setId = sid;
      setBonus = ARMOR_SETS[sid];
      if (setBonus) {
        setDef = setBonus.bonusDef || 0;
        setPct = setBonus.bonusDefPct || 0;
        addStats(setBonus.bonus);
      }
    }
  }

  let bloodrage = 0;
  if (setId === 'bloodforged') {
    bloodrage = bloodrageBonus(missingHpPct);
    totals.weaponDamage += bloodrage;
  }

  const armorDef = pieceDef + gemDef;
  const totalDef = (armorDef + setDef) * (1 + setPct) + skillDef + tempDef;
  totals.def = totalDef;

  return {
    totals,
    pieceDef,
    gemDef,
    setDef,
    setPct,
    setId,
    setBonus,
    hook: setBonus?.hook || null,
    bloodrage,
    worn,
    active,
    dr: damageReduction(totalDef),
  };
}
