/**
 * Unit tests: stash slot cap, stack normalization, voluntary vs forced deposit,
 * and Trader Stash Expansion upgrades (steep exponential pricing).
 * Run: node scripts/test-stash-capacity.mjs
 */
import './stub-location.mjs';
import assert from 'node:assert/strict';
import { makeItem, ITEMS } from '../src/data/items.js';
import {
  STASH_BASE_SLOTS,
  STASH_UPGRADE_STEP,
  STASH_UPGRADE_MAX,
  STASH_UPGRADE_BASE_COST,
  getStashMaxSlots,
  stashUpgradeCost,
  stashUpgradeInfo,
  canBuyStashUpgrade,
  buyStashUpgrade,
  stashCapacityState,
  normalizeStashStacks,
  slotsNeededToDeposit,
  canDepositToStash,
  depositToStash,
  stashAbsoluteMaxSlots,
} from '../src/systems/stashCapacity.js';
import { insertIntoStash, executeTraderBuy } from '../src/systems/traderBuy.js';
import { addToStash, transferLoadoutToStash } from '../src/systems/quickTransfer.js';
import { Inventory } from '../src/systems/inventory.js';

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

console.log('Stash capacity constants & getStashMaxSlots');
check('base is 100, step 25, max 10 upgrades → 350', () => {
  assert.equal(STASH_BASE_SLOTS, 100);
  assert.equal(STASH_UPGRADE_STEP, 25);
  assert.equal(STASH_UPGRADE_MAX, 10);
  assert.equal(getStashMaxSlots(0), 100);
  assert.equal(getStashMaxSlots(1), 125);
  assert.equal(getStashMaxSlots({ stashUpgrades: 2 }), 150);
  assert.equal(getStashMaxSlots(99), stashAbsoluteMaxSlots());
  assert.equal(stashAbsoluteMaxSlots(), 350);
});

check('legacy saves without stashUpgrades default to base 100', () => {
  assert.equal(getStashMaxSlots({}), 100);
  assert.equal(getStashMaxSlots({ stashUpgrades: null }), 100);
});

console.log('Exponential stash upgrade pricing (steep)');
check('base cost is 10000 (above Legendary mat trader buy ~7500)', () => {
  assert.equal(STASH_UPGRADE_BASE_COST, 10000);
  assert.equal(stashUpgradeCost(0), 10000);
  assert.equal(stashUpgradeCost(1), 20000);
  assert.equal(stashUpgradeCost(2), 40000);
  assert.equal(stashUpgradeCost(3), 80000);
  assert.equal(stashUpgradeCost(4), 160000);
});

check('buyStashUpgrade deducts credits, increments level, rejects poor/maxed', () => {
  const data = { credits: 10000, stashUpgrades: 0, stash: [] };
  const info = stashUpgradeInfo(data);
  assert.equal(info.currentSlots, 100);
  assert.equal(info.nextSlots, 125);
  assert.equal(info.cost, 10000);
  assert.equal(canBuyStashUpgrade({ credits: 9999, stashUpgrades: 0 }).ok, false);
  assert.equal(canBuyStashUpgrade({ credits: 9999, stashUpgrades: 0 }).reason, 'credits');

  const ok = buyStashUpgrade(data);
  assert.equal(ok.ok, true);
  assert.equal(data.credits, 0);
  assert.equal(data.stashUpgrades, 1);
  assert.equal(ok.slots, 125);

  data.stashUpgrades = STASH_UPGRADE_MAX;
  data.credits = 1e12;
  const maxed = buyStashUpgrade(data);
  assert.equal(maxed.ok, false);
  assert.equal(maxed.reason, 'maxed');
  assert.equal(stashUpgradeInfo(data).maxed, true);
});

console.log('Stack normalize respects def.stack');
check('normalizeStashStacks splits oversized and merges under max', () => {
  const max = ITEMS.ammo_light.stack;
  assert.ok(max > 1);
  const stash = [
    makeItem('ammo_light', max + 40),
    makeItem('ammo_light', 10),
    makeItem('mat_scrap', 1),
  ];
  normalizeStashStacks(stash);
  const lights = stash.filter((i) => i.id === 'ammo_light');
  const total = lights.reduce((n, i) => n + (i.qty || 1), 0);
  assert.equal(total, max + 50);
  assert.ok(lights.every((i) => (i.qty || 1) <= max));
  assert.ok(lights.length >= 2);
  assert.equal(stash.filter((i) => i.id === 'mat_scrap').length, 1);
});

console.log('Voluntary deposit vs forced overflow');
/** Fill N stash slots with non-stackable lore pages (stack:1). */
function fillSlots(n) {
  return Array.from({ length: n }, () => makeItem('lore_page', 1));
}

check('blocks new slot at capacity; allows partial-stack merge at 100/100', () => {
  const stash = fillSlots(STASH_BASE_SLOTS - 1);
  stash.push(makeItem('ammo_light', 10));
  assert.equal(stash.length, STASH_BASE_SLOTS);
  assert.equal(canDepositToStash(stash, makeItem('lore_page', 1), STASH_BASE_SLOTS), false);

  const merge = depositToStash(stash, makeItem('ammo_light', 5), {
    force: false, maxSlots: STASH_BASE_SLOTS,
  });
  assert.equal(merge.ok, true);
  assert.equal(stash.length, STASH_BASE_SLOTS);
  const light = stash.find((i) => i.id === 'ammo_light');
  assert.equal(light.qty, 15);

  const blocked = depositToStash(stash, makeItem('lore_page', 1), {
    force: false, maxSlots: STASH_BASE_SLOTS,
  });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.reason, 'full');
});

check('forced deposit preserves items past cap (overflow)', () => {
  const stash = fillSlots(STASH_BASE_SLOTS);
  const res = depositToStash(stash, makeItem('lore_page', 1), {
    force: true, maxSlots: STASH_BASE_SLOTS,
  });
  assert.equal(res.ok, true);
  assert.equal(res.overflow, true);
  assert.equal(stash.length, STASH_BASE_SLOTS + 1);
  const state = stashCapacityState(stash, STASH_BASE_SLOTS);
  assert.equal(state.overflow, true);
  assert.equal(state.label, `${STASH_BASE_SLOTS + 1} / ${STASH_BASE_SLOTS}`);
  // Voluntary still blocked while overflowing
  assert.equal(canDepositToStash(stash, makeItem('lore_page', 1), STASH_BASE_SLOTS), false);
});

check('addToStash force=false respects upgraded max slots', () => {
  const max = getStashMaxSlots(1); // 125
  const stash = fillSlots(max);
  const fail = addToStash(stash, makeItem('lore_page', 1), { force: false, maxSlots: max });
  assert.equal(fail.ok, false);
  const ok = addToStash(stash, makeItem('lore_page', 1), { force: true, maxSlots: max });
  assert.equal(ok.ok, true);
  assert.equal(stash.length, max + 1);
});

check('transferLoadoutToStash blocks when stash full', () => {
  const stash = fillSlots(STASH_BASE_SLOTS);
  const gun = makeItem('gun_service_pistol');
  const inv = new Inventory({ kit: makeItem('kit_basic'), weapon1: gun, bag: [] });
  const res = transferLoadoutToStash(stash, inv, gun.uid, { maxSlots: STASH_BASE_SLOTS });
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'stash_full');
  assert.ok(inv.eq.weapon1, 'item stays in loadout');
});

check('trader buy refuses when stash full; stacks still buyable', () => {
  const stash = fillSlots(STASH_BASE_SLOTS - 1);
  stash.push(makeItem('ammo_light', 10));
  const data = {
    credits: 999999,
    stash,
    stashUpgrades: 0,
  };
  const stock = { id: 'ammo_light', qty: 40, infinite: true, left: 99 };
  // Merge into existing partial stack — should succeed at 100/100
  const mergeBuy = executeTraderBuy(data, stock, 1);
  assert.equal(mergeBuy.ok, true, 'merge buy ok');
  assert.equal(stash.length, STASH_BASE_SLOTS);

  // New non-stackable item — blocked
  const gunStock = { id: 'gun_scrap_smg', qty: 1, infinite: true, left: 99 };
  const blocked = executeTraderBuy(data, gunStock, 1);
  assert.equal(blocked.ok, false);
  assert.equal(blocked.reason, 'stash_full');
});

check('insertIntoStash force=false returns 0 when blocked', () => {
  const stash = fillSlots(STASH_BASE_SLOTS);
  assert.equal(insertIntoStash(stash, 'lore_page', 1, { force: false, maxSlots: STASH_BASE_SLOTS }), 0);
  assert.equal(stash.length, STASH_BASE_SLOTS);
});

check('slotsNeededToDeposit accounts for partial stack room', () => {
  const max = ITEMS.ammo_light.stack;
  const stash = [makeItem('ammo_light', max - 5)];
  assert.equal(slotsNeededToDeposit(stash, makeItem('ammo_light', 5)), 0);
  assert.equal(slotsNeededToDeposit(stash, makeItem('ammo_light', 6)), 1);
});

if (failures.length) {
  console.error(`\n${failures.length} failure(s)`);
  process.exit(1);
}
console.log('\nAll stash capacity tests passed.');
