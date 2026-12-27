/**
 * Free Kit / Free Loadout: deferred hub selection + raid-time loaner issue (incl. Common shield).
 * v3.5.2: hub inventory stays editable (no overlay/lock); Ready Up never auto-selects Free Kit.
 */
import './stub-location.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ITEMS, makeItem } from '../src/data/items.js';
import {
  Inventory,
  EQUIP_SLOTS,
  equipFreeLoadoutLoaners,
  isFreeLoadoutPending,
} from '../src/systems/inventory.js';
import { migrateSave } from '../src/systems/save.js';

import { readRaidSources } from './readRaidSources.mjs';
import { readStashSource } from './stash-src.mjs';

const stashSrc = readStashSource();
const raidSrc = readRaidSources();
const css = fs.readFileSync('src/ui/style.css', 'utf8');
const lobbySrc = fs.readFileSync('src/ui/stash/lobby.js', 'utf8');

assert.ok(ITEMS.armor_scrap_helmet, 'Scrap Helmet exists');
assert.ok(ITEMS.armor_scrap_vest, 'Scrap Vest exists');
assert.ok(ITEMS.armor_scrap_boots, 'Scrap Boots exists');
assert.equal(ITEMS.armor_scrap_vest.tier, 'common');
assert.equal(ITEMS.kit_basic.maxShieldTier, undefined, 'maxShieldTier removed from Free Loadout');

const inv = new Inventory({ bag: [] });
equipFreeLoadoutLoaners(inv);
assert.equal(inv.eq.weapon1?.id, 'gun_scrap_smg');
assert.equal(inv.eq.kit?.id, 'kit_basic');
assert.equal(inv.eq.helmet?.id, 'armor_scrap_helmet', 'Free Kit equips Scrap Helmet');
assert.equal(inv.eq.vest?.id, 'armor_scrap_vest', 'Free Kit equips Scrap Vest');
assert.equal(inv.eq.boots?.id, 'armor_scrap_boots', 'Free Kit equips Scrap Boots');
assert.equal(inv.eq.vest?.durability, ITEMS.armor_scrap_vest.durabilityMax, 'armor starts at full durability');
assert.ok(!inv.eq.vest?.loaner, 'armor is not loaner gear');
assert.equal(inv.eq.quick1?.id, 'c_bandage');
assert.ok(inv.bag.some((b) => b?.id === 'ammo_light' && b.qty === 36));
assert.equal(inv.eq.quick2?.id, 'c_flare', 'Free Kit flare starts in quick2');
assert.ok(!inv.hasLoaner(), 'Free Loadout items have no loaner tag');
for (const s of EQUIP_SLOTS) {
  if (inv.eq[s]) assert.ok(!inv.eq[s].loaner, `${s} not loaner`);
}

assert.ok(isFreeLoadoutPending({ freeLoadout: true }));
assert.ok(isFreeLoadoutPending({ freeKit: true }));
assert.ok(!isFreeLoadoutPending({ freeLoadout: false, freeKit: false }));

// Hub must not mint Free Kit items on select — only set flags.
assert.ok(stashSrc.includes("this.d.freeLoadout = true"), 'select sets freeLoadout flag');
assert.ok(stashSrc.includes('onPreRaidSelectFreeKit'), 'pre-raid Free Loadout selects without launching');
assert.ok(stashSrc.includes('clearFreeKit'), 'can toggle off Free Kit');
assert.ok(stashSrc.includes('stripLoanerItems'), 'strips leftover loaners in hub');
assert.ok(!/Empty run: 1 Safe Pocket/.test(stashSrc), 'empty-run safe pocket notice removed');

// v3.5.2: no overlay / lock UI
assert.ok(!css.includes('.free-kit-overlay'), 'overlay CSS removed');
assert.ok(!stashSrc.includes('Free Kit Selected'), 'no Free Kit Selected overlay copy');
assert.ok(stashSrc.includes('wrapFreeKitLock'), 'wrap helper retained as pass-through');
assert.ok(stashSrc.includes('Never auto-select Free Kit') || lobbySrc.includes('Never auto-select Free Kit'), 'Ready Up documents no auto Free Kit');

// Ready Up lobby handler must not call applyFreeKit
{
  const readyIdx = lobbySrc.indexOf("btn('Ready Up'");
  assert.ok(readyIdx >= 0, 'Ready Up button present');
  const slice = lobbySrc.slice(readyIdx, readyIdx + 350);
  assert.ok(!slice.includes('applyFreeKit'), 'lobby Ready Up does not auto-apply Free Kit');
}

// One-shot save reset clears Free Kit flags without touching items/credits
{
  const data = {
    version: 6,
    credits: 12345,
    freeKit: true,
    freeLoadout: true,
    stash: [{ uid: 'keep', id: 'mat_scrap', qty: 3 }],
    loadout: { kit: { uid: 'k1', id: 'kit_scout_0', qty: 1 }, bag: [] },
  };
  migrateSave(data);
  assert.equal(data.freeKit, false, 'migration clears freeKit');
  assert.equal(data.freeLoadout, false, 'migration clears freeLoadout');
  assert.equal(data.freeKitHubResetV352, true, 'migration sets one-shot flag');
  assert.equal(data.credits, 12345, 'credits preserved');
  assert.equal(data.stash[0].id, 'mat_scrap', 'stash preserved');
  assert.equal(data.loadout.kit.id, 'kit_scout_0', 'loadout preserved');
  // Second migrate must not clear a later manual Free Kit selection
  data.freeKit = true;
  data.freeLoadout = true;
  migrateSave(data);
  assert.equal(data.freeKit, true, 'second migrate keeps manual Free Kit');
  assert.equal(data.freeLoadout, true, 'second migrate keeps freeLoadout');
}

// Raid issues loaners at load-in.
assert.ok(raidSrc.includes('equipFreeLoadoutLoaners'), 'raid issues Free Kit at load-in');
assert.ok(raidSrc.includes('usedFreeLoadout'), 'raid tracks Free Kit run');

console.log('test-free-kit: ok');
