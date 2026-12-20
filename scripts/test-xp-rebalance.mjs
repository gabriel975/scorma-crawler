/**
 * XP rebalance: flattened curve, boosted kill/extract XP, container loot XP.
 * Run: node scripts/test-xp-rebalance.mjs
 */
import './stub-location.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { RULES_DEFAULTS, RULES, containerLootXp, takeContainerLootXp, resetRulesLive, applyRulesOverrides } from '../src/data/rules.js';
import { xpForLevel } from '../src/data/attributes.js';
import { ENEMIES, BOSSES } from '../src/data/enemies.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const failures = [];

function check(name, fn) {
  try {
    fn();
    console.log(`  ✓ ${name}`);
  } catch (e) {
    failures.push({ name, error: e.message || String(e) });
    console.error(`  ✗ ${name}: ${e.message || e}`);
  }
}

resetRulesLive();

console.log('\n=== XP curve ===');
check('defaults use flattened curveBase/curveExponent', () => {
  assert.equal(RULES_DEFAULTS.xp.curveBase, 85);
  assert.equal(RULES_DEFAULTS.xp.curveExponent, 1.18);
  assert.equal(RULES.xp.curveBase, 85);
  assert.equal(RULES.xp.curveExponent, 1.18);
});

check('xpForLevel sample milestones', () => {
  // Matches RULES.xp curveBase 85 / curveExponent 1.18 (user brief ≈2916 at L20).
  assert.equal(xpForLevel(1), 85);
  assert.equal(xpForLevel(5), 568);
  assert.equal(xpForLevel(10), 1287);
  assert.equal(xpForLevel(20), 2915);
});

check('xpForLevel follows RULES overrides', () => {
  applyRulesOverrides({ xp: { curveBase: 100, curveExponent: 1 } });
  assert.equal(xpForLevel(3), 300);
  resetRulesLive();
  assert.equal(xpForLevel(1), 85);
});

console.log('\n=== Enemy / raid XP ===');
check('enemy kill XP boosted', () => {
  assert.equal(ENEMIES.swarm.xp, 8);
  assert.equal(ENEMIES.drone.xp, 12);
  assert.equal(ENEMIES.zombie.xp, 14);
  assert.equal(ENEMIES.crawler.xp, 15);
  assert.equal(ENEMIES.skeleton_archer.xp, 18);
  assert.equal(ENEMIES.cult_gunner.xp, 22);
  assert.equal(ENEMIES.hound.xp, 24);
  assert.equal(ENEMIES.turret.xp, 26);
  assert.equal(ENEMIES.cult_caster.xp, 30);
  assert.equal(ENEMIES.wraith.xp, 34);
  assert.equal(ENEMIES.golem.xp, 65);
  assert.equal(ENEMIES.target_dummy.xp, 0);
});

check('boss XP is 600', () => {
  assert.equal(BOSSES.drill_colossus.xp, 600);
  assert.equal(BOSSES.rootmother.xp, 600);
  assert.equal(BOSSES.tomb_lich.xp, 600);
});

check('raid extract/death XP defaults', () => {
  assert.equal(RULES_DEFAULTS.xp.extractFlat, 75);
  assert.equal(RULES_DEFAULTS.xp.extractPerSecond, 0.2);
  assert.equal(RULES_DEFAULTS.xp.deathFlat, 20);
  assert.equal(RULES.xp.extractFlat, 75);
  assert.equal(RULES.xp.extractPerSecond, 0.2);
  assert.equal(RULES.xp.deathFlat, 20);
});

console.log('\n=== Container loot XP ===');
const KIND_XP = {
  ammo: 4,
  main_small: 6,
  crate: 6,
  main_big: 14,
  chest: 14,
  chest_locked: 14,
  supply: 14,
  weapon: 18,
  armory: 18,
  breach: 22,
  vault: 35,
  arcane: 35,
};

check('RULES_DEFAULTS expose per-tier loot XP', () => {
  assert.equal(RULES_DEFAULTS.xp.lootAmmo, 4);
  assert.equal(RULES_DEFAULTS.xp.lootSmall, 6);
  assert.equal(RULES_DEFAULTS.xp.lootBig, 14);
  assert.equal(RULES_DEFAULTS.xp.lootWeapon, 18);
  assert.equal(RULES_DEFAULTS.xp.lootBreach, 22);
  assert.equal(RULES_DEFAULTS.xp.lootVault, 35);
});

check('containerLootXp maps every container kind', () => {
  for (const [kind, xp] of Object.entries(KIND_XP)) {
    assert.equal(containerLootXp(kind), xp, kind);
  }
  assert.equal(containerLootXp('unknown_kind'), 0);
});

check('containerLootXp respects RULES overrides', () => {
  applyRulesOverrides({ xp: { lootVault: 99 } });
  assert.equal(containerLootXp('vault'), 99);
  resetRulesLive();
  assert.equal(containerLootXp('vault'), 35);
});

check('xpMul scaling on loot XP', () => {
  const base = containerLootXp('breach');
  assert.equal(base, 22);
  assert.equal(Math.round(base * 1.2), 26);
  assert.equal(Math.round(base * 1), 22);
});

check('takeContainerLootXp awards once, then 0 on re-open', () => {
  const c = { kind: 'vault', xpAwarded: false };
  assert.equal(takeContainerLootXp(c, { training: false }), 35);
  assert.equal(c.xpAwarded, true);
  assert.equal(takeContainerLootXp(c, { training: false }), 0);
  assert.equal(takeContainerLootXp(c, { training: false }), 0);
});

check('takeContainerLootXp returns 0 in Training Ground', () => {
  const c = { kind: 'vault', xpAwarded: false };
  assert.equal(takeContainerLootXp(c, { training: true }), 0);
  assert.equal(c.xpAwarded, true);
  // Flag still blocks a later non-training call (same raid object).
  assert.equal(takeContainerLootXp(c, { training: false }), 0);
});

check('takeContainerLootXp covers all kinds once', () => {
  for (const [kind, xp] of Object.entries(KIND_XP)) {
    const c = { kind, xpAwarded: false };
    assert.equal(takeContainerLootXp(c, { training: false }), xp, kind);
    assert.equal(takeContainerLootXp(c, { training: false }), 0, `${kind} second open`);
  }
});

console.log('\n=== Lore / quests award 0 XP ===');
check('no quest/lore XP keys in RULES.xp', () => {
  assert.equal(RULES.xp.questFlat, undefined);
  assert.equal(RULES.xp.questXp, undefined);
  assert.equal(RULES.xp.loreFlat, undefined);
  assert.equal(RULES.xp.loreXp, undefined);
  assert.ok(!('quest' in RULES.xp));
  assert.ok(!('lore' in RULES.xp));
});

check('quests.js never references xp awards', () => {
  const src = fs.readFileSync(path.join(root, 'src/systems/quests.js'), 'utf8');
  assert.ok(!/\bxp\b/i.test(src), 'quests.js should not mention xp');
});

check('unlockLore does not mutate xp', () => {
  const src = fs.readFileSync(path.join(root, 'src/scenes/RaidScene.js'), 'utf8');
  const fn = src.match(/unlockLore\s*\([^)]*\)\s*\{[\s\S]*?\n  \}/);
  assert.ok(fn, 'unlockLore function present');
  assert.ok(!/\.xp\s*[+]=|\.xp\s*=/.test(fn[0]), 'unlockLore must not assign xp');
});

check('RaidScene awards loot XP via takeContainerLootXp + creditLootXp', () => {
  const src = fs.readFileSync(path.join(root, 'src/scenes/RaidScene.js'), 'utf8');
  assert.ok(src.includes('takeContainerLootXp'));
  assert.ok(src.includes('creditLootXp'));
  assert.ok(src.includes("t: 'lootXp'"));
  assert.ok(/xpAwarded:\s*false/.test(src));
});

if (failures.length) {
  console.error(`\n${failures.length} failure(s)`);
  process.exit(1);
}
console.log('\nAll XP rebalance checks passed.\n');
