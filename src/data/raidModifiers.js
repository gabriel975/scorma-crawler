// @ts-check
// Phase 7 — Endgame & Raid Modifiers: tiers, mutators, scoring. Pure data + helpers (no Phaser).
// Tier/mutator multipliers apply on TOP of base raid rewards; XP curve, container XP and
// Blueprint gating are untouched. Training Ground never uses any of this.

export const TIERS = [
  { id: 'standard', name: 'Standard', hp: 1.0, dmg: 1.0, eliteMul: 1.0, bossAdd: 0, bossForced: false, reward: 1.0, bpMul: 1.0, mutatorsMax: 2, forcedMutators: 0, desc: 'The normal raid. Up to 2 mutators.' },
  { id: 'hardened', name: 'Hardened', hp: 1.25, dmg: 1.15, eliteMul: 1.5, bossAdd: 0.15, bossForced: false, reward: 1.25, bpMul: 1.0, mutatorsMax: 2, forcedMutators: 0, desc: 'Tougher enemies, more elites & bosses. Up to 2 mutators.' },
  { id: 'nightmare', name: 'Nightmare', hp: 1.6, dmg: 1.3, eliteMul: 2.5, bossAdd: 0, bossForced: true, reward: 1.6, bpMul: 1.15, mutatorsMax: 2, forcedMutators: 1, desc: 'Brutal. Boss guaranteed, 1 random mutator forced, slightly better Blueprint odds.' },
];

export const MUTATORS = [
  { id: 'blackout', name: 'Blackout', bonus: 0.10, desc: 'Vision range and light halo reduced 40%.' },
  { id: 'swarm', name: 'Swarm', bonus: 0.08, desc: '+40% pack sizes, enemies have 20% less HP.' },
  { id: 'glass', name: 'Glass Cannons', bonus: 0.10, desc: 'All damage ×1.5 — yours and theirs.' },
  { id: 'armored', name: 'Armored', bonus: 0.10, desc: 'Enemies have +35% HP, slightly better drop quality.' },
  { id: 'hunted', name: 'Hunted', bonus: 0.12, desc: 'The spawn director starts at 0:30.' },
  { id: 'toxic_air', name: 'Toxic Air', bonus: 0.12, desc: 'Slow DoT while standing outside light sources.' },
  { id: 'famine', name: 'Famine', bonus: 0.08, desc: '50% fewer healing drops.' },
  { id: 'volatile', name: 'Volatile', bonus: 0.12, desc: 'Non-boss enemies explode on death, hurting nearby crawlers.' },
];

export const BASE_BOSS_CHANCE = {
  foundry: 0.30, conservatory: 0.35, catacombs: 0.40, observatory: 0.50,
  mines: 0.30, roots: 0.35, tombs: 0.40,
};
export const MAX_TOTAL_REWARD_MUL = 2.0;
/** Deep dives stack more mutators and can pay above normal raid caps. */
export const MAX_DEEP_TOTAL_REWARD_MUL = 3.5;
export const MAX_SCORE_BONUS = 0.5;

export const baseBossChance = (biomeId) => BASE_BOSS_CHANCE[biomeId] ?? 0.30;
export const tierIndex = (id) => Math.max(0, TIERS.findIndex((t) => t.id === id));
export const tierById = (id) => TIERS.find((t) => t.id === id) || TIERS[0];
export const mutatorById = (id) => MUTATORS.find((m) => m.id === id) || null;

/** Highest tier index the player may enter on this biome: clear a tier to unlock the next. */
export function maxUnlockedTier(raidTiers, biomeId) {
  const cleared = raidTiers && Number.isInteger(raidTiers[biomeId]) ? raidTiers[biomeId] : -1;
  return Math.min(TIERS.length - 1, Math.max(-1, cleared) + 1);
}

export function isTierUnlocked(raidTiers, biomeId, tierId) {
  return tierIndex(tierId) <= maxUnlockedTier(raidTiers, biomeId);
}

/** Whether optional mutators are unlocked on this biome+tier (must have cleared this tier on this map). */
export function areMutatorsUnlocked(raidTiers, biomeId, tierId) {
  if (!biomeId || biomeId === 'training') return false;
  const cleared = raidTiers && Number.isInteger(raidTiers[biomeId]) ? raidTiers[biomeId] : -1;
  return tierIndex(tierId) <= cleared;
}

/** Clamp a requested tier id to what is unlocked on this biome (Training is always standard). */
export function clampTierForBiome(raidTiers, biomeId, tierId) {
  if (!biomeId || biomeId === 'training') return 'standard';
  const maxIdx = maxUnlockedTier(raidTiers, biomeId);
  const idx = tierIndex(tierId);
  return TIERS[Math.min(idx, maxIdx)].id;
}

/**
 * Sanitize a (tier, mutators) selection: unknown ids dropped, duplicates removed, capped by the tier.
 * When `raidTiers` and `biomeId` are supplied, optional mutators are cleared unless that tier is cleared on that biome.
 * Nightmare tops up to its forced mutator count deterministically from `seed`.
 */
export function normalizeRaidSetup({
  tier = 'standard', mutators = [], seed = 0, training = false, raidTiers = null, biomeId = null,
  authoritativeMutators = false, mutatorsMax = null,
} = {}) {
  if (training) return { tier: 'standard', mutators: [] };
  const t = tierById(tier);
  let list = [...new Set((Array.isArray(mutators) ? mutators : []).filter((id) => mutatorById(id)))];
  if (raidTiers && biomeId && !areMutatorsUnlocked(raidTiers, biomeId, t.id) && !authoritativeMutators) {
    list = [];
  }
  const cap = mutatorsMax ?? t.mutatorsMax;
  list = list.slice(0, cap);
  if (t.forcedMutators > 0 && list.length < t.forcedMutators) {
    const pool = MUTATORS.filter((m) => !list.includes(m.id));
    let s = (Number(seed) >>> 0) || 1;
    while (list.length < t.forcedMutators && pool.length) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      list.push(pool.splice(s % pool.length, 1)[0].id);
    }
  }
  return { tier: t.id, mutators: list };
}

/** Resolve a setup into flat multipliers consumed by RaidScene / results. */
export function resolveRaidMods(setup) {
  const { tier, mutators } = normalizeRaidSetup(setup || {});
  const deepDive = !!(setup && setup.deepDive);
  const t = tierById(tier);
  const has = (id) => mutators.includes(id);
  let hp = t.hp;
  let dmg = t.dmg;
  if (has('swarm')) hp *= 0.8;
  if (has('armored')) hp *= 1.35;
  if (has('glass')) dmg *= 1.5;
  const mutBonus = mutators.reduce((n, id) => n + (mutatorById(id)?.bonus || 0), 0);
  return {
    tier,
    mutators,
    hp,
    dmg,
    eliteMul: t.eliteMul,
    playerDmg: has('glass') ? 1.5 : 1,
    packMul: has('swarm') ? 1.4 : 1,
    visionMul: has('blackout') ? 0.6 : 1,
    lootLuckBonus: has('armored') ? 0.08 : 0,
    huntedStart: has('hunted') ? 30 : null,
    toxicAir: has('toxic_air'),
    famine: has('famine'),
    volatile: has('volatile'),
    bossAdd: t.bossAdd,
    bossForced: t.bossForced,
    bpMul: t.bpMul,
    reward: Math.min(deepDive ? MAX_DEEP_TOTAL_REWARD_MUL : MAX_TOTAL_REWARD_MUL, t.reward + mutBonus),
    active: tier !== 'standard' || mutators.length > 0,
  };
}

/** Short label for HUD / lobby pills / result screen. */
export function formatRaidModsLabel(mods) {
  if (!mods) return 'Standard';
  const t = tierById(mods.tier);
  const mutNames = (mods.mutators || []).map((id) => mutatorById(id)?.name).filter(Boolean);
  const reward = typeof mods.reward === 'number' ? mods.reward : 1;
  const base = mutNames.length ? `${t.name} · ${mutNames.join(', ')}` : t.name;
  return reward > 1 ? `${base} (${reward.toFixed(2).replace(/\.?0+$/, '')}×)` : base;
}

/** Boss roll given the base chance for the biome. */
export function bossChanceWithTier(base, mods) {
  if (mods?.bossForced) return 1;
  return Math.min(0.95, base + (mods?.bossAdd || 0));
}

export const SCORE_WEIGHTS = { kill: 10, elite: 40, boss: 500, extract: 300, credit: 0.25, minute: 5, minuteCap: 20 };

export function computeScore({ kills = 0, eliteKills = 0, bossKilled = false, extracted = false, credits = 0, time = 0 } = {}) {
  const W = SCORE_WEIGHTS;
  const mins = Math.min(W.minuteCap, Math.floor(time / 60));
  return Math.round(
    kills * W.kill + eliteKills * W.elite + (bossKilled ? W.boss : 0)
    + (extracted ? W.extract : 0) + credits * W.credit + mins * W.minute,
  );
}

export const RANKS = [
  { rank: 'S', min: 2500 }, { rank: 'A', min: 1600 }, { rank: 'B', min: 900 }, { rank: 'C', min: 400 }, { rank: 'D', min: 0 },
];
export const rankFor = (score) => (RANKS.find((r) => score >= r.min) || RANKS[RANKS.length - 1]).rank;

/** Extra reward from score: up to +50% at S-rank scores (3000+). */
export function scoreBonus(score) {
  return Math.min(MAX_SCORE_BONUS, Math.max(0, score) / 3000 * MAX_SCORE_BONUS);
}

/** Final multiplier on extraction credits/XP: tier+mutators × (1 + scoreBonus), hard-capped. */
export function finalRewardMul(mods, score) {
  const base = mods?.reward ?? 1;
  return Math.min(MAX_TOTAL_REWARD_MUL, base * (1 + scoreBonus(score)));
}
