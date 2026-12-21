import './stub-location.mjs';
import assert from 'assert';
import {
  TIERS, MUTATORS, BASE_BOSS_CHANCE, MAX_TOTAL_REWARD_MUL, MAX_SCORE_BONUS,
  baseBossChance, tierIndex, tierById, mutatorById,
  maxUnlockedTier, isTierUnlocked, areMutatorsUnlocked, clampTierForBiome,
  normalizeRaidSetup, resolveRaidMods, formatRaidModsLabel,
  bossChanceWithTier, computeScore, rankFor, scoreBonus, finalRewardMul,
} from '../src/data/raidModifiers.js';
import { buildWorldSnapshot, applyWorldSnapshot } from '../src/systems/worldSnap.js';
import { migrateSave } from '../src/systems/save.js';
import { generateLevel } from '../src/gen/cave.js';
import { BIOMES } from '../src/data/biomes.js';
import { ENEMIES } from '../src/data/enemies.js';
import { Rng } from '../src/systems/rng.js';
import { rollContainer, setBlueprintChanceMul, setHealDropMul } from '../src/systems/loot.js';

// 1. Tiers & mutators roster
assert.strictEqual(TIERS.length, 3, 'exactly 3 raid tiers');
assert.deepStrictEqual(TIERS.map((t) => t.id), ['standard', 'hardened', 'nightmare']);
assert.deepStrictEqual(TIERS.map((t) => t.eliteMul), [1.0, 1.5, 2.5]);
assert.strictEqual(tierById('nightmare').bpMul, 1.15, 'Nightmare boosts BP chance 1.15x');
assert.strictEqual(tierById('hardened').bpMul, 1.0, 'Hardened does not alter BP chance');
assert.strictEqual(tierById('standard').bpMul, 1.0, 'Standard does not alter BP chance');

assert.strictEqual(MUTATORS.length, 8, 'all 8 mutators defined');
const expectedMuts = ['blackout', 'swarm', 'glass', 'armored', 'hunted', 'toxic_air', 'famine', 'volatile'];
for (const id of expectedMuts) {
  assert.ok(mutatorById(id), `mutator ${id} exists`);
}

// 2. Boss chances
assert.strictEqual(BASE_BOSS_CHANCE.mines, 0.30);
assert.strictEqual(BASE_BOSS_CHANCE.roots, 0.35);
assert.strictEqual(BASE_BOSS_CHANCE.tombs, 0.40);
assert.strictEqual(baseBossChance('mines'), 0.30);
assert.strictEqual(baseBossChance('unknown'), 0.30);
assert.strictEqual(bossChanceWithTier(0.30, resolveRaidMods({ tier: 'standard' })), 0.30);
assert.ok(Math.abs(bossChanceWithTier(0.30, resolveRaidMods({ tier: 'hardened' })) - 0.45) < 1e-9);
assert.strictEqual(bossChanceWithTier(0.30, resolveRaidMods({ tier: 'nightmare', seed: 7 })), 1);

// 3. Normalization, caps, forced mutator determinism, Training stripping
assert.deepStrictEqual(
  normalizeRaidSetup({ tier: 'nightmare', mutators: ['blackout', 'glass'], seed: 42, training: true }),
  { tier: 'standard', mutators: [] },
  'Training strips tier and mutators',
);
assert.deepStrictEqual(
  normalizeRaidSetup({ tier: 'standard', mutators: ['blackout', 'glass', 'armored'], seed: 1 }),
  { tier: 'standard', mutators: ['blackout', 'glass'] },
  'Standard allows up to 2 mutators',
);
assert.deepStrictEqual(
  normalizeRaidSetup({ tier: 'standard', mutators: ['blackout', 'glass'], seed: 1, raidTiers: {}, biomeId: 'mines' }),
  { tier: 'standard', mutators: [] },
  'Locked Standard strips optional mutators when raidTiers+biomeId supplied',
);
assert.deepStrictEqual(
  normalizeRaidSetup({ tier: 'hardened', mutators: ['blackout', 'blackout', 'glass', 'armored', 'bogus'], seed: 1 }),
  { tier: 'hardened', mutators: ['blackout', 'glass'] },
  'Hardened dedupes, filters unknown, caps at 2',
);
const nm1 = normalizeRaidSetup({ tier: 'nightmare', mutators: [], seed: 12345 });
const nm2 = normalizeRaidSetup({ tier: 'nightmare', mutators: [], seed: 12345 });
assert.strictEqual(nm1.mutators.length, 1, 'Nightmare forces 1 random mutator');
assert.deepStrictEqual(nm1, nm2, 'Nightmare forced mutator is deterministic from seed');
assert.strictEqual(areMutatorsUnlocked({}, 'mines', 'standard'), false, 'Standard mutators locked before clearing Standard');
assert.strictEqual(areMutatorsUnlocked({ mines: 0 }, 'mines', 'standard'), true, 'Standard mutators unlocked after clearing Standard');
assert.strictEqual(areMutatorsUnlocked({ mines: 0 }, 'mines', 'hardened'), false, 'Hardened mutators locked when only Standard cleared');
assert.strictEqual(areMutatorsUnlocked({ mines: 0 }, 'roots', 'standard'), false, 'Mutator unlocks are per-biome');
assert.strictEqual(areMutatorsUnlocked({ mines: 2 }, 'training', 'standard'), false, 'Training never unlocks mutators');
assert.deepStrictEqual(
  normalizeRaidSetup({ tier: 'hardened', mutators: ['blackout', 'glass'], seed: 1, raidTiers: { mines: 0 }, biomeId: 'mines' }),
  { tier: 'hardened', mutators: [] },
  'Locked Hardened strips optional mutators when raidTiers+biomeId supplied',
);
assert.strictEqual(
  normalizeRaidSetup({ tier: 'nightmare', mutators: ['blackout', 'glass'], seed: 1, raidTiers: { mines: 1 }, biomeId: 'mines' }).mutators.length,
  1,
  'Locked Nightmare clears optional picks but still forces 1 random mutator',
);
assert.strictEqual(tierIndex('standard'), 0);
assert.strictEqual(tierIndex('hardened'), 1);
assert.strictEqual(tierIndex('nightmare'), 2);

// 4. Resolved multipliers & reward cap
const stdMods = resolveRaidMods({ tier: 'standard' });
assert.strictEqual(stdMods.active, false);
assert.strictEqual(stdMods.hp, 1.0);
assert.strictEqual(stdMods.dmg, 1.0);
assert.strictEqual(stdMods.playerDmg, 1);
assert.strictEqual(stdMods.packMul, 1);
assert.strictEqual(stdMods.visionMul, 1);
assert.strictEqual(stdMods.lootLuckBonus, 0);
assert.strictEqual(stdMods.huntedStart, null);
assert.strictEqual(stdMods.toxicAir, false);
assert.strictEqual(stdMods.famine, false);
assert.strictEqual(stdMods.volatile, false);

const hardSwarmGlass = resolveRaidMods({ tier: 'hardened', mutators: ['swarm', 'glass'], seed: 9 });
assert.strictEqual(hardSwarmGlass.active, true);
assert.ok(Math.abs(hardSwarmGlass.hp - 1.25 * 0.8) < 1e-9);
assert.ok(Math.abs(hardSwarmGlass.dmg - 1.15 * 1.5) < 1e-9);
assert.strictEqual(hardSwarmGlass.playerDmg, 1.5);
assert.strictEqual(hardSwarmGlass.packMul, 1.4);

const nmArmoredHunted = resolveRaidMods({ tier: 'nightmare', mutators: ['armored', 'hunted'], seed: 9 });
assert.ok(Math.abs(nmArmoredHunted.hp - 1.6 * 1.35) < 1e-9);
assert.strictEqual(nmArmoredHunted.lootLuckBonus, 0.08);
assert.strictEqual(nmArmoredHunted.huntedStart, 30);
assert.ok(Math.abs(nmArmoredHunted.reward - Math.min(MAX_TOTAL_REWARD_MUL, 1.6 + 0.10 + 0.12)) < 1e-9);

const flagsMods = resolveRaidMods({ tier: 'hardened', mutators: ['toxic_air', 'famine'], seed: 1 });
assert.strictEqual(flagsMods.toxicAir, true);
assert.strictEqual(flagsMods.famine, true);
const flagsMods2 = resolveRaidMods({ tier: 'hardened', mutators: ['blackout', 'volatile'], seed: 1 });
assert.strictEqual(flagsMods2.visionMul, 0.6);
assert.strictEqual(flagsMods2.volatile, true);

assert.ok(formatRaidModsLabel(stdMods).includes('Standard'));
assert.ok(formatRaidModsLabel(flagsMods).includes('Toxic Air'));
assert.ok(formatRaidModsLabel(flagsMods).includes('Famine'));

// 5. Scoring, ranks, reward cap
assert.strictEqual(computeScore({ kills: 10, eliteKills: 2, bossKilled: true, extracted: true, credits: 400, time: 600 }), 10 * 10 + 2 * 40 + 500 + 300 + 100 + 10 * 5);
assert.strictEqual(computeScore({ time: 3600 }), 20 * 5, 'time bonus capped at 20 minutes');
assert.strictEqual(rankFor(0), 'D');
assert.strictEqual(rankFor(400), 'C');
assert.strictEqual(rankFor(900), 'B');
assert.strictEqual(rankFor(1600), 'A');
assert.strictEqual(rankFor(2500), 'S');
assert.strictEqual(scoreBonus(0), 0);
assert.strictEqual(scoreBonus(1500), 0.25);
assert.strictEqual(scoreBonus(5000), MAX_SCORE_BONUS);
assert.strictEqual(finalRewardMul(nmArmoredHunted, 5000), MAX_TOTAL_REWARD_MUL, 'finalRewardMul hard-capped at 2.0x');
assert.ok(Math.abs(finalRewardMul(stdMods, 1500) - 1.25) < 1e-9);

// 6. Per-biome tier unlock progression
assert.strictEqual(maxUnlockedTier({}, 'mines'), 0);
assert.strictEqual(isTierUnlocked({}, 'mines', 'standard'), true);
assert.strictEqual(isTierUnlocked({}, 'mines', 'hardened'), false);
assert.strictEqual(clampTierForBiome({}, 'mines', 'nightmare'), 'standard');
assert.strictEqual(maxUnlockedTier({ mines: 0 }, 'mines'), 1);
assert.strictEqual(isTierUnlocked({ mines: 0 }, 'mines', 'hardened'), true);
assert.strictEqual(isTierUnlocked({ mines: 0 }, 'mines', 'nightmare'), false);
assert.strictEqual(isTierUnlocked({ mines: 0 }, 'roots', 'hardened'), false, 'unlocks are per biome');
assert.strictEqual(maxUnlockedTier({ mines: 1 }, 'mines'), 2);
assert.strictEqual(maxUnlockedTier({ mines: 9 }, 'mines'), 2);
assert.strictEqual(clampTierForBiome({ mines: 2 }, 'training', 'nightmare'), 'standard');

// 7. worldSnap round-trip for tier, mutators, eliteKills, bossKilled
const srcScene = {
  seed: 77,
  biome: { id: 'mines' },
  time_: 55,
  hazardLevel: 0,
  hazardText: '',
  objectiveText: '',
  generatorOn: false,
  altarUsed: false,
  hatchOpenUntil: 0,
  mods: resolveRaidMods({ tier: 'nightmare', mutators: ['blackout', 'volatile'], seed: 77 }),
  eliteKills: 3,
  bossKilled: true,
  isAuthority: true,
  quest: { id: 'mines_ore', switches: [] },
  enemies: new Map(),
  containers: new Map(),
  pickups: new Map(),
  doors: new Map(),
  breaches: new Map(),
  extractPoints: [],
  me: { dead: false, downed: false, extracted: false, x: 16, y: 16, hp: 100 },
  myId: 'me',
  remote: new Map(),
  boss: null,
};
const snap = buildWorldSnapshot(srcScene);
assert.strictEqual(snap.tier, 'nightmare');
assert.deepStrictEqual(snap.mutators, ['blackout', 'volatile']);
assert.strictEqual(snap.eliteKills, 3);
assert.strictEqual(snap.bossKilled, true);

const dstScene = { ...srcScene, mods: resolveRaidMods({ tier: 'standard' }), eliteKills: 0, bossKilled: false, isAuthority: true };
applyWorldSnapshot(dstScene, snap);
assert.strictEqual(dstScene.mods.tier, 'nightmare');
assert.deepStrictEqual(dstScene.mods.mutators, ['blackout', 'volatile']);
assert.strictEqual(dstScene.eliteKills, 3);
assert.strictEqual(dstScene.bossKilled, true);
// Reset global loot multipliers toggled by applyWorldSnapshot
setBlueprintChanceMul(1);
setHealDropMul(1);

// 8. Save migration backward compatibility
const legacy = migrateSave({ name: 'OldCrawler', credits: 1234, xp: 50, level: 3 });
assert.deepStrictEqual(legacy.raidTiers, {});
assert.deepStrictEqual(legacy.bestScores, {});
assert.strictEqual(legacy.credits, 1234);
const badTypes = migrateSave({ raidTiers: 'oops', bestScores: [1, 2] });
assert.deepStrictEqual(badTypes.raidTiers, {});
assert.deepStrictEqual(badTypes.bestScores, {});

// 9. generateLevel determinism at eliteMul=1 and increased elites at eliteMul=2.5
const gA = generateLevel({ seed: 2026, biome: BIOMES.mines, hasBoss: false, players: 1 });
const gB = generateLevel({ seed: 2026, biome: BIOMES.mines, hasBoss: false, players: 1, eliteMul: 1 });
const countElites = (lvl) => lvl.enemies.filter((e) => e.elite || ENEMIES[e.type]?.elite).length;
assert.strictEqual(gA.enemies.length, gB.enemies.length, 'eliteMul=1 preserves exact enemy count');
assert.strictEqual(countElites(gA), countElites(gB), 'eliteMul=1 preserves exact elite count');
assert.deepStrictEqual(
  gA.enemies.map((e) => `${e.id}:${e.type}:${e.elite ? 1 : 0}`),
  gB.enemies.map((e) => `${e.id}:${e.type}:${e.elite ? 1 : 0}`),
  'eliteMul=1 preserves deterministic RNG parity',
);

let stdEliteSum = 0;
let nmEliteSum = 0;
for (let s = 100; s < 108; s++) {
  stdEliteSum += countElites(generateLevel({ seed: s, biome: BIOMES.mines, hasBoss: false, players: 1, eliteMul: 1 }));
  nmEliteSum += countElites(generateLevel({ seed: s, biome: BIOMES.mines, hasBoss: false, players: 1, eliteMul: 2.5 }));
}
assert.ok(nmEliteSum > stdEliteSum, `eliteMul=2.5 (${nmEliteSum}) should spawn more elites than 1.0 (${stdEliteSum})`);

// 10. loot.js setBlueprintChanceMul & setHealDropMul (+ reset)
const countBps = (mul, trials = 400) => {
  setBlueprintChanceMul(mul);
  let bps = 0;
  for (let i = 0; i < trials; i++) {
    const out = rollContainer(new Rng(1000 + i), { kind: 'vault', biome: BIOMES.tombs, quality: 0.6 });
    bps += out.items.filter((it) => it.id.startsWith('bp_')).length;
  }
  return bps;
};
const bpReset = countBps(1);
const bpBoost = countBps(2.5);
setBlueprintChanceMul(1);
assert.ok(bpBoost > bpReset, `setBlueprintChanceMul(2.5) (${bpBoost}) should beat 1.0 (${bpReset})`);
assert.strictEqual(countBps(1), bpReset, 'setBlueprintChanceMul(1) resets cleanly');

const countHeals = (mul, trials = 500) => {
  setHealDropMul(mul);
  let heals = 0;
  for (let i = 0; i < trials; i++) {
    const out = rollContainer(new Rng(5000 + i), { kind: 'supply', biome: BIOMES.mines, quality: 0 });
    heals += out.items.filter((it) => it.id === 'c_bandage' || it.id === 'c_medkit' || it.id === 'c_heartbloom').length;
  }
  return heals;
};
const healNorm = countHeals(1);
const healFamine = countHeals(0.5);
setHealDropMul(1);
assert.ok(healFamine < healNorm, `setHealDropMul(0.5) (${healFamine}) should be lower than 1.0 (${healNorm})`);
assert.strictEqual(countHeals(1), healNorm, 'setHealDropMul(1) resets cleanly');

console.log('test-phase7-modifiers ok');
