import './stub-location.mjs';
import assert from 'node:assert/strict';
import {
  ensureDailyContracts,
  getActiveStoryQuest,
  getTrackClaimedCount,
  recordRaidQuestEvents,
  claimQuestReward,
  countClaimableQuests,
} from '../src/systems/questTracker.js';
import { STORY_TRACKS } from '../src/data/questChains.js';

const d = { xp: 0, level: 1, credits: 0, stash: [] };

assert.deepEqual(STORY_TRACKS, ['foundry', 'conservatory', 'catacombs', 'observatory']);

// 1. Daily contracts rotate deterministically per day
const day1 = ensureDailyContracts(d, 20000);
assert.equal(day1.length, 3);
const day1Again = ensureDailyContracts(d, 20000);
assert.deepEqual(day1Again.map((c) => c.id), day1.map((c) => c.id));

const day2 = ensureDailyContracts(d, 20001);
assert.equal(day2.length, 3);

// 2. Training Ground awards 0 progress
recordRaidQuestEvents(d, { biome: 'foundry', training: true, extracted: true, kills: 20, containersOpened: 10 }, 20001);
assert.equal(d.questProgress.foundry_1 || 0, 0);

// 3. Death still counts combat/kills on Foundry #1
recordRaidQuestEvents(d, { biome: 'foundry', training: false, extracted: false, kills: 5 }, 20001);
assert.equal(d.questProgress.foundry_1, 5);
assert.ok(countClaimableQuests(d) >= 1);

// 4. Claim grants XP, credits, items, and prevents double-claim
const res1 = claimQuestReward(d, 'foundry_1');
assert.equal(res1.ok, true);
assert.equal(d.credits, 120);
assert.equal(getTrackClaimedCount(d, 'foundry'), 1);
assert.equal(getActiveStoryQuest(d, 'foundry').id, 'foundry_2');
assert.equal(claimQuestReward(d, 'foundry_1').ok, false);

// 5. Observatory track exists
assert.equal(getActiveStoryQuest(d, 'observatory').id, 'observatory_1');

// 6. Badge count hides when nothing is claimable (pin day so contracts don't rotate)
assert.equal(countClaimableQuests(d, 20001), 0, 'badge count 0 after claim');

// Force a daily contract ready → badge shows
ensureDailyContracts(d, 20001);
const daily = d.dailyContracts[0];
daily.claimed = false;
daily.progress = daily.target;
assert.ok(countClaimableQuests(d, 20001) >= 1, 'badge count when daily ready');
daily.claimed = true;
assert.equal(countClaimableQuests(d, 20001), 0, 'badge clears after daily claimed');

console.log('test-quest-system: ALL CHECKS PASSED');
