// @ts-check
/**
 * Pure raid-event logic (Node-testable, no Phaser).
 */
import { T } from '../gen/cave.js';
import { Rng, hashString } from './rng.js';
import { RULES } from '../data/rules.js';
import { ITEMS } from '../data/items.js';
import {
  RAID_EVENT_CHANCE, EVENT_TYPES, EVENT_DURATION_SEC, EVENT_WARN_BEFORE_END_SEC,
  EVENT_START_MIN_SEC, EVENT_START_MAX_SEC, SUPPLY_RARE_POOL, SUPPLY_MEDKIT_ID,
  SUPPLY_AMMO_BY_TYPE, SUPPLY_MANA_FALLBACK, MERCHANT_OFFER_GROUPS, MERCHANT_PRICE_MUL,
} from '../data/raidEvents.js';

const NEIGH8 = [
  [1, 0], [-1, 0], [0, 1], [0, -1],
  [1, 1], [1, -1], [-1, 1], [-1, -1],
];

const FLOOR_TILES = new Set([T.FLOOR, T.PAD, T.RUBBLE, T.VAULT_FLOOR]);

export function raidEventSeedLabel({ seed, training, deepBaseSeed, deepDepth, floorSeed }) {
  if (training) return null;
  const base = deepBaseSeed != null ? deepBaseSeed : seed;
  const depth = deepDepth || 1;
  const floor = floorSeed != null ? floorSeed : seed;
  return `${base >>> 0}|d${depth}|f${floor >>> 0}|raid-events`;
}

export function createRaidEventRng(seedLabel) {
  return new Rng(hashString(seedLabel || 'no-event'));
}

export function rollEventPresence(rng, chance = RAID_EVENT_CHANCE) {
  return rng.chance(chance);
}

export function rollEventType(rng) {
  return rng.pick(EVENT_TYPES);
}

export function rollEventTiming(rng) {
  const startSec = rng.int(EVENT_START_MIN_SEC, EVENT_START_MAX_SEC);
  const endSec = startSec + EVENT_DURATION_SEC;
  const warnSec = endSec - EVENT_WARN_BEFORE_END_SEC;
  return { startSec, endSec, warnSec, durationSec: EVENT_DURATION_SEC };
}

/** @param {{ rng: Rng, hasEvent?: boolean, type?: string, timing?: object }} opts */
export function rollRaidEventPlan({ rng, hasEvent: forcedHas, type: forcedType, timing: forcedTiming }) {
  const hasEvent = forcedHas != null ? forcedHas : rollEventPresence(rng);
  if (!hasEvent) {
    return { hasEvent: false, type: null, timing: null };
  }
  const type = forcedType || rollEventType(rng);
  const timing = forcedTiming || rollEventTiming(rng);
  return { hasEvent: true, type, timing };
}

export function formatEventAnnouncement(type, roomName) {
  const place = roomName ? ` · ${roomName}` : '';
  if (type === 'supply_drop') {
    return `Supply drop landed${place}. Opening it attracts enemies.`;
  }
  if (type === 'traveling_merchant') {
    return `A traveling merchant is here${place}. Swap loot for Rare items.`;
  }
  return '';
}

export function formatEventHudShort(type, remainingSec) {
  const name = type === 'supply_drop' ? 'Supply drop' : 'Traveling merchant';
  const m = Math.floor(Math.max(0, remainingSec) / 60);
  const s = Math.floor(Math.max(0, remainingSec) % 60);
  return `${name} · ${m}:${String(s).padStart(2, '0')}`;
}

export function miasmaLevelAtTime(timeSec, hazardStart) {
  if (timeSec < hazardStart) return 0;
  return 1 + Math.floor((timeSec - hazardStart) / (RULES.hazard.levelInterval || 25));
}

export function miasmaRadiusTiles(level) {
  return Math.max(0, level) * 3;
}

export function tileUnsafeFromMiasma(miasmaDist, w, level) {
  const unsafe = new Set();
  if (!miasmaDist || level <= 0) return unsafe;
  const r = miasmaRadiusTiles(level);
  for (let i = 0; i < miasmaDist.length; i++) {
    const d = miasmaDist[i];
    if (d >= 0 && d <= r) {
      const x = i % w;
      const y = Math.floor(i / w);
      unsafe.add(`${x},${y}`);
    }
  }
  return unsafe;
}

function isWalkableFloor(grid, w, h, x, y) {
  if (x < 0 || y < 0 || x >= w || y >= h) return false;
  return FLOOR_TILES.has(grid[y * w + x]);
}

function chebDist(ax, ay, bx, by) {
  return Math.max(Math.abs(ax - bx), Math.abs(ay - by));
}

function roomAt(placedRooms, x, y) {
  for (const room of placedRooms || []) {
    if (x >= room.x && x < room.x + room.w && y >= room.y && y < room.y + room.h) return room;
  }
  return null;
}

function isBossRoom(room) {
  if (!room) return false;
  const t = room.type || room.roomType;
  return t === 'boss' || t === 'boss_arena' || t === 'archon_arena';
}

function isExcludedRoom(room) {
  if (!room) return true;
  const t = room.type || room.roomType;
  if (isBossRoom(room)) return true;
  if (t === 'vault' || t === 'armory' || t === 'arcane_shrine' || t === 'supply') return true;
  if (t === 'breach' || t === 'collapsed_shaft' || t === 'offering_altar') return true;
  if (room.jammed || room.hasJammedDoor) return true;
  return false;
}

function doorwayProximity(doorTiles, x, y, minTiles = 2) {
  for (let dy = -minTiles; dy <= minTiles; dy++) {
    for (let dx = -minTiles; dx <= minTiles; dx++) {
      if (doorTiles?.has(`${x + dx},${y + dy}`)) return true;
    }
  }
  return false;
}

function clearance9(grid, w, h, x, y, occupied) {
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx;
      const ny = y + dy;
      if (!isWalkableFloor(grid, w, h, nx, ny)) return false;
      if (occupied?.has(`${nx},${ny}`)) return false;
    }
  }
  return true;
}

/**
 * BFS reachability from player start tiles (cardinal moves, optional blocked cells).
 * @param {object} ctx
 */
export function floodReachable(ctx) {
  const { grid, w, h, starts, blockCells } = ctx;
  const seen = new Uint8Array(w * h);
  const stack = [];
  for (const [sx, sy] of starts || []) {
    const i = sy * w + sx;
    if (seen[i]) continue;
    if (blockCells?.has(`${sx},${sy}`)) continue;
    if (!isWalkableFloor(grid, w, h, sx, sy)) continue;
    seen[i] = 1;
    stack.push([sx, sy]);
  }
  while (stack.length) {
    const [x, y] = stack.pop();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const i = ny * w + nx;
      if (seen[i]) continue;
      if (blockCells?.has(`${nx},${ny}`)) continue;
      const t = grid[i];
      if (t === T.WATER || t === T.WALL || t === T.VAULT_DOOR || t === T.CRACK) continue;
      if (!isWalkableFloor(grid, w, h, nx, ny) && t !== T.VAULT_FLOOR) continue;
      seen[i] = 1;
      stack.push([nx, ny]);
    }
  }
  return seen;
}

/**
 * @param {object} ctx
 * @param {Rng} rng
 */
export function findEventPlacement(ctx, rng) {
  const {
    grid, w, h, placedRooms, roomMask, doorTiles, occupied, traps, extracts,
    miasmaUnsafe, reachable, playerTiles, hallwayMask, hazardWater,
  } = ctx;
  const candidates = [];
  const hasRooms = (placedRooms?.length || 0) > 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (reachable && !reachable[i]) continue;
      if (!isWalkableFloor(grid, w, h, x, y)) continue;
      if (hazardWater?.has(`${x},${y}`)) continue;
      if (miasmaUnsafe?.has(`${x},${y}`)) continue;
      if (traps?.has(`${x},${y}`)) continue;
      if (occupied?.has(`${x},${y}`)) continue;
      if (!clearance9(grid, w, h, x, y, occupied)) continue;
      if (doorwayProximity(doorTiles, x, y, 2)) continue;
      if (hallwayMask && hallwayMask[i]) continue;

      let room = null;
      if (hasRooms) {
        room = roomAt(placedRooms, x, y);
        if (!room || isExcludedRoom(room)) continue;
        if (roomMask && !roomMask[i]) continue;
      }

      let minPlayer = Infinity;
      for (const [px, py] of playerTiles || []) {
        minPlayer = Math.min(minPlayer, chebDist(x, y, px, py));
      }
      if (minPlayer < 4) continue;

      let minExtract = Infinity;
      for (const [ex, ey] of extracts || []) {
        minExtract = Math.min(minExtract, chebDist(x, y, ex, ey));
      }
      if (minExtract < 6) continue;

      let score = 0;
      if (minPlayer >= 12 && minPlayer <= 40) score += 100;
      else if (minPlayer >= 6 && minPlayer <= 60) score += 40;
      else continue;

      const roomName = room?.landmarkName || null;
      candidates.push({ x, y, score, roomName });
    }
  }
  if (!candidates.length) return null;
  candidates.sort((a, b) => b.score - a.score || a.x - b.x);
  const top = candidates.filter((c) => c.score === candidates[0].score);
  return rng.pick(top);
}

export function pickMerchantOffers(rng, makeItem) {
  const offers = [];
  let oid = 0;
  for (const [group, ids] of Object.entries(MERCHANT_OFFER_GROUPS)) {
    const id = rng.pick(ids);
    const itemId = id === 'mat_prec_parts_stack' ? 'mat_prec_parts' : id;
    const qty = id === 'mat_prec_parts_stack' ? 4 : 1;
    const reward = makeItem(itemId, qty);
    offers.push({
      offerId: `o${oid++}`,
      group,
      itemId,
      qty,
      reward,
    });
  }
  return offers;
}

export function merchantOfferPrice(item, itemValue) {
  const base = itemValue(item);
  return Math.ceil((base * MERCHANT_PRICE_MUL) / 50) * 50;
}

export function rollSupplyRareId(rng) {
  const pick = rng.pick(SUPPLY_RARE_POOL);
  if (pick === 'mat_alloy_stack') return { id: 'mat_alloy', qty: 3 };
  return { id: pick, qty: 1 };
}

export function resolveSupplyAmmo(firstGunAmmoType) {
  const spec = SUPPLY_AMMO_BY_TYPE[firstGunAmmoType];
  if (spec) return { id: spec.id, qty: spec.qty };
  return { id: SUPPLY_MANA_FALLBACK, qty: 1 };
}

export function buildSupplyBundle({ rng, famine, firstGunAmmoType, makeItem }) {
  const rare = rollSupplyRareId(rng);
  const items = [makeItem(rare.id, rare.qty)];
  if (!famine || rng.chance(0.5)) items.push(makeItem(SUPPLY_MEDKIT_ID, 1));
  const ammo = resolveSupplyAmmo(firstGunAmmoType);
  items.push(makeItem(ammo.id, ammo.qty));
  return items;
}

/** Explicit ids from raid-event spec — each must exist in ITEMS (see test). */
export const FORBIDDEN_PAYMENT_ITEM_IDS = [
  'melee_crowbar',
  'quest_heart_seed',
  'lore_page',
];

const FORBIDDEN_PAYMENT_TYPES = new Set(['blueprint', 'lore', 'drone', 'key', 'credits']);

export function isForbiddenPaymentDef(d) {
  if (!d) return true;
  if (FORBIDDEN_PAYMENT_ITEM_IDS.includes(d.id)) return true;
  if (FORBIDDEN_PAYMENT_TYPES.has(d.type)) return true;
  return false;
}

export function isPaymentItemAllowed(item, inv, { itemDef, ITEMS }) {
  if (!item) return { ok: false, reason: 'Missing item' };
  const d = itemDef(item);
  if (!d) return { ok: false, reason: 'Unknown item' };
  if (inv.isSafeItem?.(item)) return { ok: false, reason: 'Safe Pocket items cannot be sold here' };
  if (item.loaner) return { ok: false, reason: 'Loaner gear cannot be traded' };
  if (isForbiddenPaymentDef(d)) return { ok: false, reason: 'That item cannot be traded' };
  const tierOrder = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'special'];
  const ti = tierOrder.indexOf(d.tier || 'common');
  if (ti >= tierOrder.indexOf('rare')) return { ok: false, reason: 'Rare+ items cannot be payment' };
  if (d.type === 'weapon' || d.type === 'magic' || d.type === 'armor') {
    const eq = inv.find?.(item.uid);
    if (eq && eq.where !== 'bag') return { ok: false, reason: 'Unequip items before trading' };
  }
  if (item.mods?.some?.(Boolean) || item.runes?.some?.(Boolean) || item.gems?.some?.(Boolean)) {
    return { ok: false, reason: 'Remove attached mods/runes/gems first' };
  }
  if (item.stored?.length) return { ok: false, reason: 'Empty stored contents first' };
  return { ok: true };
}

export function paymentValue(selected, itemValue) {
  let v = 0;
  for (const { item, qty } of selected) {
    if (!item) continue;
    const q = qty != null ? qty : item.qty;
    v += itemValue({ id: item.id, qty: q });
  }
  return v;
}

export function validateHostPaymentRows(rows, offer, itemValue, itemDef) {
  if (!offer?.reward) return { ok: false, reason: 'Invalid offer' };
  const price = merchantOfferPrice(offer.reward, itemValue);
  let paid = 0;
  const tierOrder = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'special'];
  for (const row of rows || []) {
    const d = ITEMS[row.id];
    if (!d) return { ok: false, reason: 'Unknown payment item' };
    if (tierOrder.indexOf(d.tier || 'common') >= tierOrder.indexOf('rare')) {
      return { ok: false, reason: 'Rare+ items cannot be payment' };
    }
    if (isForbiddenPaymentDef(d)) return { ok: false, reason: 'Forbidden item' };
    paid += itemValue({ id: row.id, qty: row.qty || 1 });
  }
  if (paid < price) return { ok: false, reason: 'Not enough value selected' };
  return { ok: true, price, paid };
}

export function validateMerchantTrade({
  offer, selected, inv, itemValue, itemDef, makeItem,
}) {
  if (!offer?.reward) return { ok: false, reason: 'Invalid offer' };
  const price = merchantOfferPrice(offer.reward, itemValue);
  let paid = 0;
  for (const row of selected) {
    const chk = isPaymentItemAllowed(row.item, inv, { itemDef, ITEMS });
    if (!chk.ok) return { ok: false, reason: chk.reason };
    paid += itemValue({ id: row.item.id, qty: row.qty || row.item.qty });
  }
  if (paid < price) return { ok: false, reason: 'Not enough value selected' };
  const rewardCopy = makeItem(offer.itemId, offer.qty);
  if (!inv.canFitLoot?.(rewardCopy) && !inv.canFit?.(rewardCopy)) {
    return { ok: false, reason: 'Reward will not fit in your bag' };
  }
  return { ok: true, price, paid };
}

/** Economy safety — payment must be >= 1.2× reward; max sell 156% still loses vs trader 1.5× buy. */
export function assertRaidEventEconomy({ ITEMS, makeItem, itemValue, itemDef, offers }) {
  const failures = [];
  for (const offer of offers || []) {
    const reward = makeItem(offer.itemId, offer.qty);
    const rewardVal = itemValue(reward);
    const price = merchantOfferPrice(reward, itemValue);
    if (price < rewardVal * MERCHANT_PRICE_MUL - 0.01) {
      failures.push(`${offer.itemId}: price ${price} < ${rewardVal * MERCHANT_PRICE_MUL}`);
    }
  }
  return failures;
}

export function playerJoinKey(roster, playerId, solo) {
  if (solo) return 0;
  const r = roster?.find((x) => x.id === playerId);
  return r?.joinSeq ?? 0;
}