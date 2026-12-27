import './stub-location.mjs';
import assert from 'node:assert/strict';
import { migrateSave } from '../src/systems/save.js';
import {
  ownsCosmetic, purchaseCosmetic, equipCosmeticSlot, cosmeticPrice,
} from '../src/systems/cosmeticsShop.js';
import { claimQuestReward, styleTokensForQuest } from '../src/systems/questTracker.js';
import { STORY_QUEST_BY_ID, DAILY_BY_ID } from '../src/data/questChains.js';
import { ensureDailyContracts } from '../src/systems/questTracker.js';
import { COSMETICS } from '../src/data/cosmetics.js';
import { PLAYER_HITBOX_RADIUS } from '../src/config.js';

const d = migrateSave({
  version: 6,
  cosmetics: {
    outfit: 'outfit_void',
    hat: 'hat_archon_crown',
    aura: 'aura_none',
    weaponSkin: 'weaponSkin_none',
  },
});

assert.ok(ownsCosmetic(d, 'outfit_void'), 'equipped preview cosmetic grandfathered');
assert.ok(ownsCosmetic(d, 'hat_scout'), 'starter hat free');
assert.equal(cosmeticPrice('outfit_none'), 0);

d.styleTokens = 100;
const buy = purchaseCosmetic(d, 'weaponSkin_gold');
assert.equal(buy.ok, true);
assert.ok(ownsCosmetic(d, 'weaponSkin_gold'));
assert.equal(d.styleTokens, 100 - cosmeticPrice('weaponSkin_gold'));

assert.equal(purchaseCosmetic(d, 'weaponSkin_gold').ok, false);
d.styleTokens = 10;
assert.equal(purchaseCosmetic(d, 'aura_rift_wide').reason, 'funds');

equipCosmeticSlot(d, 'hat', 'hat_archon_crown');
assert.equal(d.cosmetics.hat, 'hat_archon_crown');

d.questProgress = { foundry_1: 5 };
const claim = claimQuestReward(d, 'foundry_1');
assert.equal(claim.ok, true);
assert.ok(claim.styleTokens > 0);
assert.equal(claimQuestReward(d, 'foundry_1').ok, false);
const once = d.questStyleTokenPaid.filter((id) => id === 'foundry_1').length;
assert.equal(once, 1);

assert.ok(styleTokensForQuest('foundry_5', STORY_QUEST_BY_ID.foundry_5) <= 40);

// hitbox metadata unchanged
assert.equal(PLAYER_HITBOX_RADIUS, 5);

for (const id of Object.keys(COSMETICS)) {
  const def = COSMETICS[id];
  assert.ok(def.slot, `cosmetic ${id} has slot`);
}

// Daily contracts pay Style Tokens once per UTC day, not once globally.
const dailySave = migrateSave({ version: 6, dailyDay: 100, dailyContracts: [] });
ensureDailyContracts(dailySave, 100);
const dailyId = dailySave.dailyContracts[0]?.id;
const dailyDef = DAILY_BY_ID[dailyId];
assert.ok(dailyDef, 'daily contract exists');
dailySave.dailyContracts[0].progress = dailySave.dailyContracts[0].target;
const d1 = claimQuestReward(dailySave, dailyId);
assert.ok(d1.ok && d1.styleTokens > 0, 'daily pays tokens first claim');
const before = dailySave.styleTokens;
ensureDailyContracts(dailySave, 101);
const nextDaily = dailySave.dailyContracts[0];
assert.ok(nextDaily, 'new day contracts');
nextDaily.progress = nextDaily.target;
const d2 = claimQuestReward(dailySave, nextDaily.id);
assert.ok(d2.ok && d2.styleTokens > 0, 'daily pays tokens again on new UTC day');
assert.ok(dailySave.styleTokens > before, 'token total increased');
const payKey = `${nextDaily.id}:d101`;
assert.ok(dailySave.questStyleTokenPaid.includes(payKey));

console.log('test-cosmetics: ALL CHECKS PASSED');