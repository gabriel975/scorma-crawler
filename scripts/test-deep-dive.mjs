import './stub-location.mjs';
import assert from 'node:assert/strict';
import {
  isDeepDiveUnlocked, buildDeepDiveRaidSetup, deepChainRewardMul, deepDiveExtractionMul,
  deepDiveMutatorsForDepth, MAX_DEEP_DEPTH, canDescendFurther,
} from '../src/data/deepDive.js';
import { migrateSave } from '../src/systems/save.js';
import { RaidDeepDive } from '../src/scenes/raid/RaidDeepDive.js';

assert.equal(isDeepDiveUnlocked({}, 'foundry'), false);
assert.equal(isDeepDiveUnlocked({ foundry: 2 }, 'foundry'), true);
assert.equal(isDeepDiveUnlocked({ foundry: 1 }, 'foundry'), false);

const built = buildDeepDiveRaidSetup({ biomeId: 'foundry', depth: 3, seed: 42, raidTiers: { foundry: 2 } });
assert.equal(built.depth, 3);
assert.ok(built.mods.hp > 1.5);
assert.equal(deepDiveMutatorsForDepth([], 3, 99).length, 2);
assert.ok(built.mods.mutators.length >= 3, `depth 3 should have 3+ mutators, got ${built.mods.mutators.length}`);

const d2 = deepDiveExtractionMul(built.mods, 2);
const d5 = deepDiveExtractionMul(built.mods, 5);
assert.ok(d5 > d2, `reward should grow with depth: ${d2} vs ${d5}`);

assert.ok(deepChainRewardMul(1) === 1);
assert.ok(deepChainRewardMul(5) <= 2.5);

assert.equal(canDescendFurther(MAX_DEEP_DEPTH), false);

{
  const hostCtx = {
    myId: 'host',
    me: {
      dead: false,
      credits: 10,
      kills: 0,
      xp: 0,
      hp: 100,
      inv: { serialize: () => ({ bag: [], eq: {} }) },
    },
    remote: new Map([
      ['alive', { dead: false, hp: 50, name: 'Alive' }],
      ['dead', { dead: true, hp: 0, name: 'Dead' }],
    ]),
    isAuthority: true,
  };
  const carry = RaidDeepDive.serializeDeepCarry.call(Object.assign(Object.create(RaidDeepDive), hostCtx));
  assert.equal(Object.keys(carry).length, 1);
  assert.ok(carry.host);
  assert.equal(carry.host.credits, 10);
  assert.ok(!carry.alive && !carry.dead);
}

const save = migrateSave({ version: 6, bestDeepDepth: { foundry: 2 } });
assert.equal(save.bestDeepDepth.foundry, 2);

console.log('test-deep-dive: ALL CHECKS PASSED');