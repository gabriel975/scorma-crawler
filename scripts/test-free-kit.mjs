/**
 * Free Kit / Free Loadout: deferred hub selection + raid-time loaner issue (incl. Common shield).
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

import { readRaidSources } from './readRaidSources.mjs';
import { readStashSource } from './stash-src.mjs';

const stashSrc = readStashSource();
const raidSrc = readRaidSources();
const css = fs.readFileSync('src/ui/style.css', 'utf8');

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
assert.ok(stashSrc.includes('Free Kit Selected'), 'overlay title');
assert.ok(stashSrc.includes('Gear is issued when you load into the raid'), 'overlay subtitle');
assert.ok(stashSrc.includes('clearFreeKit'), 'can toggle off Free Kit');
assert.ok(stashSrc.includes('stripLoanerItems'), 'strips leftover loaners in hub');
assert.ok(!/Empty run: 1 Safe Pocket/.test(stashSrc), 'empty-run safe pocket notice removed');
assert.ok(css.includes('.free-kit-overlay'), 'overlay CSS present');

// Raid issues loaners at load-in.
assert.ok(raidSrc.includes('equipFreeLoadoutLoaners'), 'raid issues Free Kit at load-in');
assert.ok(raidSrc.includes('usedFreeLoadout'), 'raid tracks Free Kit run');

console.log('test-free-kit: ok');
