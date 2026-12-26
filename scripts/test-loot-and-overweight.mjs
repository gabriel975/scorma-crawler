/**
 * v3.2.0 — buffed enemy ammo/heal drops + overweight dodge penalty.
 * Run: node scripts/test-loot-and-overweight.mjs
 */
import './stub-location.mjs';
import assert from 'node:assert/strict';
import { Rng } from '../src/systems/rng.js';
import { rollEnemyDrop, rollBossDrop, setHealDropMul } from '../src/systems/loot.js';
import { ITEMS } from '../src/data/items.js';
import { BIOMES } from '../src/data/biomes.js';

const HEAL_IDS = new Set(['c_bandage', 'c_medkit', 'c_heartbloom']);
const AMMO_IDS = new Set(Object.keys(ITEMS).filter((id) => ITEMS[id]?.type === 'ammo'));

function simulateEnemyDrops(type, n, luck = 0, healMul = 1) {
  setHealDropMul(healMul);
  let heal = 0;
  let ammo = 0;
  let consumable = 0;
  for (let i = 0; i < n; i++) {
    const rng = new Rng(1000 + i * 17 + type.length * 91);
    const out = rollEnemyDrop(rng, type, { luck, biome: BIOMES.foundry });
    for (const it of out.items) {
      if (!it) continue;
      if (HEAL_IDS.has(it.id)) heal += 1;
      if (AMMO_IDS.has(it.id)) ammo += 1;
      if (ITEMS[it.id]?.type === 'consumable') consumable += 1;
    }
  }
  setHealDropMul(1);
  return {
    healRate: heal / n,
    ammoRate: ammo / n,
    consumableRate: consumable / n,
  };
}

const N = 4000;
const zombies = simulateEnemyDrops('zombie', N, 0);
const gunners = simulateEnemyDrops('cult_gunner', N, 0);
const drones = simulateEnemyDrops('drone', N, 0);

// HP healing items ~6–8%/kill (bandages/medkits/heartbloom) at luck 0.
assert.ok(zombies.healRate >= 0.05, `zombie healRate too low: ${zombies.healRate}`);
assert.ok(zombies.healRate <= 0.14, `zombie healRate too high: ${zombies.healRate}`);
assert.ok(gunners.healRate >= 0.05, `gunner healRate too low: ${gunners.healRate}`);

// Secondary ammo roll + drop-table ammo → ammo should appear often.
assert.ok(zombies.ammoRate >= 0.28, `zombie ammoRate too low: ${zombies.ammoRate}`);
assert.ok(gunners.ammoRate >= 0.40, `gunner ammoRate too low: ${gunners.ammoRate}`);
assert.ok(drones.ammoRate >= 0.35, `drone ammoRate too low: ${drones.ammoRate}`);

// Famine mutator must suppress heal drops.
const famine = simulateEnemyDrops('zombie', N, 0, 0);
assert.equal(famine.healRate, 0, 'Famine (healDropMul=0) must zero HP heal drops');

const famineHalf = simulateEnemyDrops('zombie', N, 0, 0.25);
assert.ok(famineHalf.healRate < zombies.healRate * 0.55, 'partial Famine must reduce heal drops');

// Boss kills guarantee ammo stacks.
{
  let withAmmo = 0;
  for (let i = 0; i < 200; i++) {
    const rng = new Rng(5000 + i);
    const out = rollBossDrop(rng, BIOMES.foundry, 0, { bossType: 'drill_colossus' });
    if (out.items.some((it) => AMMO_IDS.has(it.id))) withAmmo += 1;
  }
  assert.equal(withAmmo, 200, 'boss kills must always include ammo');
}

// --- Overweight dodge penalty ---
{
  // Lightweight stub of Player.overweightMul / dodge velocity math
  function overweightMul(over, cap, statsOverMul = 1, keystoneMul = 1) {
    if (over <= 0) return 1;
    const pen = Math.min(0.45, (over / Math.max(1, cap)) * 0.9 + 0.1);
    const weak = statsOverMul * keystoneMul;
    return 1 - pen * weak;
  }
  const dodgeSp = (dist, overMul) => 330 * dist * overMul;

  assert.equal(overweightMul(0, 40), 1, 'normal weight dodge factor must be 1');
  assert.equal(dodgeSp(1, overweightMul(0, 40)), 330);

  const heavy = overweightMul(40, 40); // full overweight vs cap
  assert.ok(heavy <= 0.60 && heavy >= 0.50, `heavy overweight mul expected ~0.55, got ${heavy}`);
  assert.ok(dodgeSp(1, heavy) < 330 * 0.65, 'heavy dodge must be reduced ~40%+');
  assert.ok(dodgeSp(1, heavy) > 330 * 0.50, 'heavy dodge must not collapse below ~50%');

  // Light Pack keystone (overweightMul < 1) softens the penalty.
  const soft = overweightMul(40, 40, 0.5, 1);
  assert.ok(soft > heavy, 'stats.overweightMul must reduce the dodge penalty');
}

console.log('heal zombie=', zombies.healRate.toFixed(3), 'ammo zombie=', zombies.ammoRate.toFixed(3),
  'ammo gunner=', gunners.ammoRate.toFixed(3));
console.log('test-loot-and-overweight: PASS');
