/**
 * Random raid events — Node coverage for src/systems/raidEvents.js + data.
 * Run: node scripts/test-raid-events.mjs
 */
import './stub-location.mjs';
import assert from 'node:assert/strict';
import { T, generateLevel } from '../src/gen/cave.js';
import { BIOMES } from '../src/data/biomes.js';
import { generateTrainingLevel } from '../src/gen/training.js';
import { applyEconomyFromRecipes, makeItem, itemValue, itemDef, ITEMS } from '../src/data/items.js';
import { RECIPES } from '../src/data/recipes.js';
import { Rng } from '../src/systems/rng.js';
import {
  RAID_EVENT_CHANCE, EVENT_DURATION_SEC, EVENT_WARN_BEFORE_END_SEC,
  EVENT_START_MIN_SEC, EVENT_START_MAX_SEC, EVENT_TYPES, MERCHANT_OFFER_GROUPS,
  MERCHANT_PRICE_MUL,
} from '../src/data/raidEvents.js';
import {
  raidEventSeedLabel, createRaidEventRng, rollEventPresence, rollEventType,
  rollEventTiming, rollRaidEventPlan, findEventPlacement, floodReachable,
  pickMerchantOffers, merchantOfferPrice, assertRaidEventEconomy,
  isPaymentItemAllowed, paymentValue, FORBIDDEN_PAYMENT_ITEM_IDS,
} from '../src/systems/raidEvents.js';
import { Inventory } from '../src/systems/inventory.js';
import { applyRaidEventTx, paymentRowsValue, autoFillPayment } from '../src/systems/raidEventInventory.js';

applyEconomyFromRecipes(RECIPES);

let passed = 0;
function ok(cond, msg) {
  assert.ok(cond, msg);
  passed += 1;
  console.log('  ✓', msg);
}

function planForSeed(seed, opts = {}) {
  const label = raidEventSeedLabel({
    seed,
    training: !!opts.training,
    deepBaseSeed: opts.deepBaseSeed,
    deepDepth: opts.deepDepth ?? 1,
    floorSeed: opts.floorSeed ?? seed,
  });
  if (!label) {
    return { label: null, plan: { hasEvent: false, type: null, timing: null } };
  }
  const rng = createRaidEventRng(label);
  return { label, plan: rollRaidEventPlan({ rng }) };
}

console.log('Constants');
ok(RAID_EVENT_CHANCE === 0.5, 'default event chance 50%');
ok(EVENT_DURATION_SEC === 150, 'event duration 150s');
ok(EVENT_WARN_BEFORE_END_SEC === 30, 'warn 30s before end');
ok(EVENT_START_MIN_SEC === 150 && EVENT_START_MAX_SEC === 240, 'start window 150–240s');

console.log('10k seed frequency, type balance, determinism, max-one plan');
{
  let hits = 0;
  const typeCounts = { supply_drop: 0, traveling_merchant: 0 };
  for (let seed = 1; seed <= 10000; seed++) {
    const { label, plan } = planForSeed(seed);
    assert.ok(label);
    const plan2 = rollRaidEventPlan({ rng: createRaidEventRng(label) });
    assert.deepEqual(plan, plan2, `deterministic seed ${seed}`);
    if (plan.hasEvent) {
      hits += 1;
      typeCounts[plan.type] += 1;
      assert.ok(plan.timing);
      assert.equal(plan.type === 'supply_drop' || plan.type === 'traveling_merchant', true);
    }
  }
  const rate = hits / 10000;
  ok(rate >= 0.47 && rate <= 0.53, `event rate ${(rate * 100).toFixed(2)}% in 47–53%`);
  const total = typeCounts.supply_drop + typeCounts.traveling_merchant;
  const shareSupply = typeCounts.supply_drop / total;
  ok(shareSupply >= 0.45 && shareSupply <= 0.55, `supply_drop share ${(shareSupply * 100).toFixed(1)}%`);
  ok(Math.abs(typeCounts.supply_drop - typeCounts.traveling_merchant) < 600, 'event types roughly equal');
}

console.log('Timing rolls');
for (let i = 0; i < 200; i++) {
  const t = rollEventTiming(createRaidEventRng(`timing-${i}`));
  assert.ok(t.startSec >= EVENT_START_MIN_SEC && t.startSec <= EVENT_START_MAX_SEC);
  assert.equal(t.durationSec, EVENT_DURATION_SEC);
  assert.equal(t.endSec, t.startSec + EVENT_DURATION_SEC);
  assert.equal(t.warnSec, t.endSec - EVENT_WARN_BEFORE_END_SEC);
}
ok('200 timing samples in range', 'timing window + duration + warn');

console.log('Training ground never rolls events');
{
  ok(raidEventSeedLabel({ seed: 99, training: true }) === null, 'training label null');
  let trainingEvents = 0;
  for (let seed = 0; seed < 2000; seed++) {
    const { label, plan } = planForSeed(seed, { training: true });
    assert.equal(label, null);
    if (plan.hasEvent) trainingEvents += 1;
  }
  ok(trainingEvents === 0, 'no training events in 2000 seeds');
  ok(!generateTrainingLevel({ seed: 1 }).placedRooms?.length, 'training map has no placedRooms');
}

console.log('Merchant economy');
{
  for (let i = 0; i < 40; i++) {
    const offers = pickMerchantOffers(createRaidEventRng(`econ-${i}`), makeItem);
    const fails = assertRaidEventEconomy({ ITEMS, makeItem, itemValue, itemDef, offers });
    assert.equal(fails.length, 0, fails.join('; '));
    for (const o of offers) {
      const price = merchantOfferPrice(o.reward, itemValue);
      assert.ok(Number.isFinite(price) && price > 0 && price % 50 === 0, `price rounded ${o.itemId}`);
    }
  }
  ok('40 merchant offer rolls pass assertRaidEventEconomy', 'merchant economy safe');
  const inv = new Inventory({ kit: makeItem('kit_basic'), bag: [makeItem('mat_scrap', 3)] });
  ok(!isPaymentItemAllowed(makeItem('magic_jolt'), inv, { itemDef, ITEMS }).ok, 'rare cannot pay');
}

const BIOME_IDS = ['foundry', 'conservatory', 'catacombs', 'observatory'];
const FLOOR_TILES = new Set([T.FLOOR, T.PAD, T.RUBBLE, T.VAULT_FLOOR]);

function roomMaskFromLevel(level) {
  if (level.roomMask) return level.roomMask;
  const { w, h } = level;
  const mask = new Uint8Array(w * h);
  for (const room of level.placedRooms || []) {
    for (let y = room.y; y < room.y + room.h; y++) {
      for (let x = room.x; x < room.x + room.w; x++) mask[y * w + x] = 1;
    }
  }
  return mask;
}

function doorTilesFromLevel(level) {
  if (level.doorTiles) return level.doorTiles;
  const set = new Set();
  for (const room of level.placedRooms || []) {
    for (const d of room.doors || []) set.add(`${d.x},${d.y}`);
  }
  return set;
}

function buildPlacementCtx(level, playerTiles) {
  const { w, h, grid } = level;
  const roomMask = roomMaskFromLevel(level);
  const occupied = new Set();
  for (const c of level.containers || []) occupied.add(`${c.x},${c.y}`);
  for (const p of level.props || []) occupied.add(`${p.x},${p.y}`);
  for (const s of level.spawns || []) occupied.add(`${s[0]},${s[1]}`);
  const reachable = floodReachable({ grid, w, h, starts: [...playerTiles] });
  return {
    grid, w, h,
    placedRooms: level.placedRooms || [],
    roomMask,
    doorTiles: doorTilesFromLevel(level),
    occupied,
    traps: new Set(),
    extracts: (level.extracts || []).map((e) => [e.x, e.y]),
    miasmaUnsafe: new Set(),
    reachable,
    playerTiles,
    hallwayMask: level.hallwayMask || null,
    hazardWater: new Set(),
  };
}

function cheb(ax, ay, bx, by) {
  return Math.max(Math.abs(ax - bx), Math.abs(ay - by));
}

console.log('Placement on generated biomes');
{
  let placed = 0;
  let eventRolls = 0;
  for (const biomeId of BIOME_IDS) {
    for (let seed = 1; seed <= 40; seed++) {
      const lvl = generateLevel({ seed, biome: BIOMES[biomeId], hasBoss: true, players: 1 });
      const [sx, sy] = lvl.spawns[0];
      const ctx = buildPlacementCtx(lvl, [[sx, sy]]);
      const { plan } = planForSeed(seed);
      if (!plan.hasEvent) continue;
      eventRolls += 1;
      const spot = findEventPlacement(ctx, new Rng(seed ^ 0xc0ffee));
      if (!spot) continue;
      placed += 1;
      assert.ok(FLOOR_TILES.has(lvl.grid[spot.y * lvl.w + spot.x]));
      assert.ok(ctx.reachable[spot.y * lvl.w + spot.x]);
      assert.ok(cheb(spot.x, spot.y, sx, sy) >= 4);
      for (const [ex, ey] of ctx.extracts) assert.ok(cheb(spot.x, spot.y, ex, ey) >= 6);
    }
  }
  ok(placed > eventRolls * 0.15, `placement ok ${placed}/${eventRolls} event rolls`);
}

console.log('Low-level rolls');
{
  ok(rollEventPresence(createRaidEventRng('always'), 1), 'chance 1');
  ok(EVENT_TYPES.includes(rollEventType(createRaidEventRng('type'))), 'valid type pick');
}

console.log('Forbidden payment ids exist in ITEMS');
for (const id of FORBIDDEN_PAYMENT_ITEM_IDS) {
  ok(!!ITEMS[id], `forbidden id ${id} exists in item data`);
}

console.log('Payment value does not double-count stack qty');
{
  const scrap = { id: 'mat_scrap', qty: 2 };
  const v = itemValue(scrap);
  const paid = paymentValue([{ item: scrap, qty: 2 }], itemValue);
  ok(Math.abs(paid - v) < 0.01, `stack payment ${paid} === itemValue ${v}`);
  ok(paymentRowsValue([{ id: 'mat_scrap', qty: 2 }]) === v, 'paymentRowsValue matches');
}

console.log('Atomic raid-event inventory apply');
{
  const inv = new Inventory({
    weapon1: { uid: 'w1', id: 'gun_scrap_smg', qty: 1 },
    weapon2: { uid: 'w2', id: 'gun_scrap_smg', qty: 1 },
    weapon3: { uid: 'w3', id: 'gun_scrap_smg', qty: 1 },
    bag: Array.from({ length: 10 }, (_, i) => ({ uid: `b${i}`, id: 'c_bandage', qty: 1 })),
    kit: { uid: 'k', id: 'kit_basic', qty: 1 },
  });
  const fp0 = JSON.stringify(inv.serialize());
  const fail = applyRaidEventTx(inv, {
    rewards: [{ id: 'gun_scrap_smg', qty: 1 }],
  });
  ok(!fail.ok && fail.reason === 'bag_full', 'full bag rejects bundle');
  ok(JSON.stringify(inv.serialize()) === fp0, 'inventory unchanged after failed apply');
  const okTx = applyRaidEventTx(inv, { rewards: [{ id: 'c_bandage', qty: 1 }] });
  ok(okTx.ok, 'single item fits');
}

console.log('Auto-fill covers merchant price');
{
  const inv = new Inventory({
    bag: [
      { uid: 'a', id: 'mat_scrap', qty: 50 },
      { uid: 'b', id: 'lore_page', qty: 1 },
    ],
    kit: { uid: 'k', id: 'kit_basic', qty: 1 },
  });
  const allow = (item, bagInv) => isPaymentItemAllowed(item, bagInv, { itemDef, ITEMS });
  ok(!allow({ uid: 'b', id: 'lore_page', qty: 1 }, inv).ok, 'lore_page forbidden');
  const price = 3300;
  const rows = autoFillPayment(inv, price, allow);
  ok(paymentRowsValue(rows) >= price, `auto-fill ${paymentRowsValue(rows)} >= ${price}`);
}

console.log(`\ntest-raid-events: ${passed} checks passed`);