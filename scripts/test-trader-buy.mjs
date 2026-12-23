/**
 * Unit tests for trader multi-buy: totals, credit deduction, stash stacking, guards.
 * Run: node scripts/test-trader-buy.mjs
 */
import './stub-location.mjs';
import assert from 'node:assert/strict';
import { ITEMS, makeItem, traderBuyPrice } from '../src/data/items.js';
import {
  packUnitPrice,
  totalCost,
  maxAffordablePacks,
  maxStockPacks,
  maxBuyQty,
  clampBuyQty,
  canBuy,
  insertIntoStash,
  countInStash,
  executeTraderBuy,
} from '../src/systems/traderBuy.js';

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

check('packUnitPrice matches traderBuyPrice for pack size', () => {
  const def = ITEMS.ammo_light;
  assert.equal(packUnitPrice(def, 40), traderBuyPrice(def, 40));
  assert.equal(packUnitPrice(def, 1), traderBuyPrice(def, 1));
});

check('totalCost is unitPrice * packs', () => {
  assert.equal(totalCost(150, 3), 450);
  assert.equal(totalCost(150, 1), 150);
  assert.equal(totalCost(150, 0), 0);
});

check('maxAffordablePacks floors credits / price', () => {
  assert.equal(maxAffordablePacks(450, 150), 3);
  assert.equal(maxAffordablePacks(449, 150), 2);
  assert.equal(maxAffordablePacks(0, 150), 0);
  assert.equal(maxAffordablePacks(100, 150), 0);
});

check('maxStockPacks respects infinite vs left', () => {
  assert.equal(maxStockPacks({ infinite: true, left: 0 }), Number.POSITIVE_INFINITY);
  assert.equal(maxStockPacks({ infinite: false, left: 2 }), 2);
  assert.equal(maxStockPacks({ infinite: false, left: 0 }), 0);
});

check('clampBuyQty min 1 and caps by affordability/stock', () => {
  const stock = { id: 'ammo_light', qty: 40, infinite: true };
  const unit = packUnitPrice(ITEMS.ammo_light, 40);
  assert.equal(clampBuyQty(0, { credits: 99999, unitPrice: unit, stock }), 1);
  assert.equal(clampBuyQty(5, { credits: unit * 3, unitPrice: unit, stock }), 3);
  assert.equal(clampBuyQty(9, {
    credits: 99999,
    unitPrice: unit,
    stock: { id: 'gun_scrap_smg', qty: 1, infinite: false, left: 1 },
  }), 1);
});

check('canBuy rejects unaffordable and oversold qty', () => {
  const stock = { id: 'c_bandage', qty: 1, infinite: true };
  const unit = packUnitPrice(ITEMS.c_bandage, 1);
  assert.equal(canBuy(unit - 1, unit, 1, stock).ok, false);
  assert.equal(canBuy(unit - 1, unit, 1, stock).reason, 'credits');
  assert.equal(canBuy(unit * 5, unit, 2, { id: 'gun_scrap_smg', qty: 1, infinite: false, left: 1 }).ok, false);
  assert.equal(canBuy(unit * 5, unit, 1, stock).ok, true);
});

check('insertIntoStash stacks into existing then creates new stacks', () => {
  const stash = [makeItem('ammo_light', 100)];
  const max = ITEMS.ammo_light.stack;
  assert.equal(max, 120);
  insertIntoStash(stash, 'ammo_light', 40); // 20 into existing, 20 new
  assert.equal(stash[0].qty, 120);
  assert.equal(stash.length, 2);
  assert.equal(stash[1].id, 'ammo_light');
  assert.equal(stash[1].qty, 20);
  assert.equal(countInStash(stash, 'ammo_light'), 140);
});

check('insertIntoStash creates separate entries for non-stackable', () => {
  const stash = [];
  insertIntoStash(stash, 'gun_scrap_smg', 3);
  assert.equal(stash.length, 3);
  assert.ok(stash.every((it) => it.id === 'gun_scrap_smg' && it.qty === 1));
  assert.equal(new Set(stash.map((it) => it.uid)).size, 3);
});

check('executeTraderBuy deducts exact credits and delivers stackable packs', () => {
  const data = { credits: 10000, stash: [] };
  const stock = { id: 'ammo_light', qty: 40, infinite: true };
  const unit = packUnitPrice(ITEMS.ammo_light, 40);
  const packs = 2;
  const before = data.credits;
  const res = executeTraderBuy(data, stock, packs);
  assert.equal(res.ok, true);
  assert.equal(res.cost, unit * packs);
  assert.equal(res.deliveredUnits, 80);
  assert.equal(data.credits, before - unit * packs);
  assert.equal(countInStash(data.stash, 'ammo_light'), 80);
});

check('executeTraderBuy stacks onto existing stash stacks', () => {
  const data = { credits: 50000, stash: [makeItem('mat_scrap', 38)] };
  const stock = { id: 'mat_scrap', qty: 5, infinite: true };
  const unit = packUnitPrice(ITEMS.mat_scrap, 5);
  const res = executeTraderBuy(data, stock, 1);
  assert.equal(res.ok, true);
  assert.equal(data.credits, 50000 - unit);
  // 38 + 5 = 43, but stack max is 40 → 40 + 3
  assert.equal(data.stash[0].qty, 40);
  assert.equal(data.stash[1].qty, 3);
  assert.equal(countInStash(data.stash, 'mat_scrap'), 43);
});

check('executeTraderBuy for non-stackable adds distinct items', () => {
  const data = { credits: 999999, stash: [] };
  // Guns are non-stackable (stack defaults to 1).
  const gunStock = { id: 'gun_service_pistol', qty: 1, infinite: true };
  const unit = packUnitPrice(ITEMS.gun_service_pistol, 1);
  const res = executeTraderBuy(data, gunStock, 2);
  assert.equal(res.ok, true);
  assert.equal(data.credits, 999999 - unit * 2);
  assert.equal(data.stash.length, 2);
  assert.ok(data.stash.every((it) => it.id === 'gun_service_pistol' && it.qty === 1));
});

check('executeTraderBuy never charges when unaffordable', () => {
  const data = { credits: 10, stash: [] };
  const stock = { id: 'ammo_light', qty: 40, infinite: true };
  const unit = packUnitPrice(ITEMS.ammo_light, 40);
  assert.ok(unit > 10);
  const res = executeTraderBuy(data, stock, 1);
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'credits');
  assert.equal(data.credits, 10);
  assert.equal(data.stash.length, 0);
});

check('executeTraderBuy never charges when stock insufficient', () => {
  const data = { credits: 999999, stash: [] };
  const stock = { id: 'gun_rusty_carbine', qty: 1, infinite: false, left: 1 };
  const unit = packUnitPrice(ITEMS.gun_rusty_carbine, 1);
  const res = executeTraderBuy(data, stock, 2);
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'stock');
  assert.equal(data.credits, 999999);
  assert.equal(data.stash.length, 0);
  assert.equal(stock.left, 1);
});

check('executeTraderBuy decrements limited stock on success', () => {
  const data = { credits: 999999, stash: [] };
  const stock = { id: 'armor_scrap_vest', qty: 1, infinite: false, left: 1 };
  const res = executeTraderBuy(data, stock, 1);
  assert.equal(res.ok, true);
  assert.equal(stock.left, 0);
  assert.equal(countInStash(data.stash, 'armor_scrap_vest'), 1);
});

check('maxBuyQty is 0 when broke or sold out', () => {
  const unit = packUnitPrice(ITEMS.ammo_light, 40);
  assert.equal(maxBuyQty({
    credits: 0,
    unitPrice: unit,
    stock: { id: 'ammo_light', qty: 40, infinite: true },
  }), 0);
  assert.equal(maxBuyQty({
    credits: 99999,
    unitPrice: unit,
    stock: { id: 'gun_scrap_smg', qty: 1, infinite: false, left: 0 },
  }), 0);
});

if (failures.length) {
  console.error(`\ntest-trader-buy: ${failures.length} failure(s)`);
  process.exit(1);
}
console.log('test-trader-buy: ok');
