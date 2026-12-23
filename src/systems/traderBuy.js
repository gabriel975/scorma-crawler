// @ts-check
/**
 * Pure trader multi-buy helpers: pricing, clamps, stash insertion, and purchase.
 * Hub stash has no hard slot cap; "capacity" here means stack-fill rules when inserting.
 */
import { ITEMS, makeItem, traderBuyPrice } from '../data/items.js';

/** Credit cost of one trader pack (stock.qty units). */
export function packUnitPrice(def, packQty = 1) {
  return traderBuyPrice(def, Math.max(1, packQty || 1));
}

export function totalCost(unitPrice, packs) {
  return Math.max(0, Math.round(unitPrice) * Math.max(0, Math.floor(packs)));
}

/** How many packs the player can afford at unitPrice. */
export function maxAffordablePacks(credits, unitPrice) {
  const price = Math.max(0, Math.round(unitPrice));
  if (price <= 0) return Number.POSITIVE_INFINITY;
  return Math.max(0, Math.floor((credits || 0) / price));
}

/** Remaining packs available from a stock row (Infinity when infinite). */
export function maxStockPacks(stock) {
  if (!stock) return 0;
  if (stock.infinite) return Number.POSITIVE_INFINITY;
  return Math.max(0, stock.left | 0);
}

/**
 * Hard ceiling for the qty stepper: affordability ∩ stock.
 * Returns 0 when nothing can be bought (Purchase should stay disabled).
 */
export function maxBuyQty({ credits, unitPrice, stock }) {
  const aff = maxAffordablePacks(credits, unitPrice);
  const stockMax = maxStockPacks(stock);
  const m = Math.min(aff, stockMax);
  return Number.isFinite(m) ? Math.max(0, m) : Math.max(0, aff);
}

/** Clamp displayed qty to [1, max] (or 1 when max is 0 so the panel still shows a qty). */
export function clampBuyQty(qty, limits) {
  const max = maxBuyQty(limits);
  const q = Math.floor(Number(qty));
  const n = Number.isFinite(q) ? q : 1;
  if (max <= 0) return 1;
  return Math.min(Math.max(1, n), max);
}

export function canAfford(credits, unitPrice, packs) {
  return (credits || 0) >= totalCost(unitPrice, packs);
}

/**
 * Guard a purchase before mutating state.
 * @returns {{ ok: true } | { ok: false, reason: string }}
 */
export function canBuy(credits, unitPrice, packs, stock) {
  const p = Math.floor(Number(packs));
  if (!Number.isFinite(p) || p < 1) return { ok: false, reason: 'qty' };
  if (!stock || !ITEMS[stock.id]) return { ok: false, reason: 'unknown' };
  if (!stock.infinite && (stock.left | 0) < p) return { ok: false, reason: 'stock' };
  if (!canAfford(credits, unitPrice, p)) return { ok: false, reason: 'credits' };
  return { ok: true };
}

/**
 * Insert `units` of itemId into stash, filling existing stacks then creating new ones.
 * Mutates `stash`. Returns the number of units delivered (always `units` when def exists).
 */
export function insertIntoStash(stash, itemId, units) {
  const def = ITEMS[itemId];
  if (!def || !stash || units <= 0) return 0;
  const max = Math.max(1, def.stack || 1);
  let left = Math.floor(units);
  if (max > 1) {
    for (const it of stash) {
      if (!it || it.id !== itemId || it.qty >= max) continue;
      if (def.type === 'key' && it.map !== undefined) continue;
      const take = Math.min(max - it.qty, left);
      it.qty += take;
      left -= take;
      if (!left) return units;
    }
  }
  while (left > 0) {
    const take = Math.min(max, left);
    stash.push(makeItem(itemId, take));
    left -= take;
  }
  return units;
}

/**
 * Count units of an item id currently in stash (for tests / verification).
 */
export function countInStash(stash, itemId) {
  let n = 0;
  for (const it of stash || []) if (it?.id === itemId) n += it.qty;
  return n;
}

/**
 * Atomically buy `packs` of a stock row into `data.stash`, deducting credits.
 * Never charges unless the full delivery succeeds (stash insert is infallible here).
 * Mutates `data` and `stock`.
 * @returns {{ ok: true, cost: number, deliveredUnits: number, packs: number, unitPrice: number }
 *         | { ok: false, reason: string }}
 */
export function executeTraderBuy(data, stock, packs) {
  const def = ITEMS[stock?.id];
  if (!def || !data) return { ok: false, reason: 'unknown' };
  const packQty = Math.max(1, stock.qty || 1);
  const unitPrice = packUnitPrice(def, packQty);
  const p = Math.floor(Number(packs));
  const check = canBuy(data.credits, unitPrice, p, stock);
  if (!check.ok) return /** @type {{ ok: false, reason: string }} */ (check);

  const cost = totalCost(unitPrice, p);
  const deliveredUnits = packQty * p;
  if (!Array.isArray(data.stash)) data.stash = [];

  // Deduct + deliver together; insert cannot partially fail for hub stash.
  data.credits = (data.credits || 0) - cost;
  if (!stock.infinite) stock.left = (stock.left | 0) - p;
  insertIntoStash(data.stash, stock.id, deliveredUnits);
  return { ok: true, cost, deliveredUnits, packs: p, unitPrice };
}
