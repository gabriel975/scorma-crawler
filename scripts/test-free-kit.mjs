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
  shieldFitsLoadout,
} from '../src/systems/inventory.js';

const stashSrc = fs.readFileSync('src/ui/stash.js', 'utf8');
const raidSrc = fs.readFileSync('src/scenes/RaidScene.js', 'utf8');
const css = fs.readFileSync('src/ui/style.css', 'utf8');

assert.ok(ITEMS.shield_core_0, 'Common core shield exists');
assert.equal(ITEMS.shield_core_0.tier, 'common');
assert.equal(ITEMS.shield_core_0.capacity, 20);
assert.equal(ITEMS.shield_core_0.shieldTier, 1);
assert.equal(ITEMS.kit_basic.maxShieldTier, 1, 'Free Loadout allows Common shield');
assert.ok(shieldFitsLoadout(makeItem('shield_core_0'), ITEMS.kit_basic));

const inv = new Inventory({ bag: [] });
equipFreeLoadoutLoaners(inv);
assert.equal(inv.eq.weapon1?.id, 'gun_scrap_smg');
assert.equal(inv.eq.kit?.id, 'kit_basic');
assert.equal(inv.eq.shield?.id, 'shield_core_0', 'Free Kit equips Common shield');
assert.equal(inv.eq.shield?.charge, ITEMS.shield_core_0.capacity, 'shield starts at full charge');
assert.ok(!inv.eq.shield?.loaner, 'shield is not loaner gear');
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
