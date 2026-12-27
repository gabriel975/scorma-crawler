// @ts-check
import {
  MUTATORS, normalizeRaidSetup, resolveRaidMods, tierIndex, finalRewardMul, MAX_DEEP_TOTAL_REWARD_MUL,
} from './raidModifiers.js';
import { hashString } from '../systems/rng.js';
import { sumDisplayedItemValues } from '../systems/quickTransfer.js';

export const MAX_DEEP_DEPTH = 5;
export const MAX_DEEP_MUTATORS = 4;
export const MAX_DEEP_CHAIN_REWARD_MUL = 2.5;
export const DEPTH_STAT_STEP = 0.12;

/** Nightmare must be cleared on this biome (raidTiers[biome] >= nightmare index). */
export function isDeepDiveUnlocked(raidTiers, biomeId) {
  if (!biomeId || biomeId === 'training') return false;
  const cleared = raidTiers && Number.isInteger(raidTiers[biomeId]) ? raidTiers[biomeId] : -1;
  return cleared >= tierIndex('nightmare');
}

export function deepChainRewardMul(depth) {
  const d = Math.max(1, depth | 0);
  return Math.min(MAX_DEEP_CHAIN_REWARD_MUL, 1 + (d - 1) * 0.22);
}

/** Payout multiplier shown on HUD / used at extract (matches finishRaid deep-dive path). */
export function deepDiveExtractionMul(mods, depth, score = 0) {
  const base = mods?.active ? finalRewardMul(mods, score) : 1;
  const chain = deepChainRewardMul(depth);
  return Math.min(MAX_DEEP_TOTAL_REWARD_MUL, base * chain);
}

export function deepDepthStatMul(depth) {
  const d = Math.max(1, depth | 0);
  return 1 + (d - 1) * DEPTH_STAT_STEP;
}

/** Pick extra mutators for depth > 1 (deterministic). */
export function deepDiveMutatorsForDepth(baseMutators, depth, seed) {
  const list = [...new Set(Array.isArray(baseMutators) ? baseMutators : [])];
  const target = Math.min(MAX_DEEP_MUTATORS, list.length + Math.max(0, (depth | 0) - 1));
  let s = (hashString(`${seed}:${depth}:mut`) >>> 0) || 1;
  const pool = MUTATORS.map((m) => m.id).filter((id) => !list.includes(id));
  while (list.length < target && pool.length) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const pick = pool.splice(s % pool.length, 1)[0];
    list.push(pick);
  }
  return list;
}

export function buildDeepDiveRaidSetup({ biomeId, depth, seed, raidTiers, mutators: prevMutators = [] }) {
  const d = Math.min(MAX_DEEP_DEPTH, Math.max(1, depth | 0));
  const deepOpts = {
    deepDive: true,
    authoritativeMutators: true,
    mutatorsMax: MAX_DEEP_MUTATORS,
  };
  const base = normalizeRaidSetup({
    tier: 'nightmare',
    mutators: prevMutators,
    seed,
    training: false,
    raidTiers,
    biomeId,
    ...deepOpts,
  });
  const mutators = deepDiveMutatorsForDepth(base.mutators, d, seed);
  const setup = {
    tier: 'nightmare', mutators, seed, training: false, raidTiers, biomeId, ...deepOpts,
  };
  const mods = resolveRaidMods(setup);
  const statMul = deepDepthStatMul(d);
  return {
    setup,
    mods: {
      ...mods,
      hp: mods.hp * statMul,
      dmg: mods.dmg * statMul,
    },
    depth: d,
    chainRewardMul: deepChainRewardMul(d),
  };
}

/**
 * Estimated haul value in credits (bag + worn gear + pocket credits).
 * @param {import('../systems/inventory.js').Inventory} inv
 * @param {number} credits
 */
export function estimateDeepHaul(inv, credits = 0) {
  let items = 0;
  if (inv) {
    for (const it of inv.allItems()) {
      if (!it || it.loaner) continue;
      items += sumDisplayedItemValues([it]);
    }
  }
  return Math.round(items + Math.max(0, credits | 0));
}

export function canDescendFurther(depth) {
  return (depth | 0) < MAX_DEEP_DEPTH;
}