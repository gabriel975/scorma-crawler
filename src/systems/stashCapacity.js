// @ts-check
/**
 * Stash slot capacity + stack-cap normalization + Trader stash expansions.
 * Voluntary deposits respect current max slots; forced returns may overflow.
 */
import { ITEMS, itemDef, makeItem } from '../data/items.js';

/** Base stash grid slots before any Trader expansions. */
export const STASH_BASE_SLOTS = 100;

/** Slots gained per Trader stash upgrade. */
export const STASH_UPGRADE_STEP = 25;

/** Max number of purchasable expansions (350 slots total). */
export const STASH_UPGRADE_MAX = 10;

/**
 * Credits for the first expansion (level 0 → 1). Steep late-midgame sink —
 * above Legendary material trader buy (~7,500 for Titan Core / Arcane Relic).
 * Each subsequent level doubles: 10k → 20k → 40k → …
 */
export const STASH_UPGRADE_BASE_COST = 10000;

/** Warn (amber) threshold as fraction of current max slots. */
export const STASH_WARN_RATIO = 0.85;

/** @deprecated Use getStashMaxSlots(data) — kept as the default base for callers without save data. */
export const STASH_MAX_SLOTS = STASH_BASE_SLOTS;

function newUid(id) {
  try { return makeItem(id).uid; } catch (_) {
    return `s_${Math.random().toString(36).slice(2, 10)}`;
  }
}

function isMergeableStack(item, def = itemDef(item)) {
  if (!item || !def) return false;
  if ((def.stack || 1) <= 1) return false;
  if (item.loaner) return false;
  if (item.mods?.some(Boolean) || item.runes?.some(Boolean) || item.atts?.some(Boolean)) return false;
  if (item.sockets?.some(Boolean)) return false;
  return true;
}

function stackKey(item, def) {
  if (def?.type === 'key') return `${item.id}::${item.map || ''}`;
  return item.id;
}

/** Clamp saved upgrade count into [0, STASH_UPGRADE_MAX]. */
export function clampStashUpgrades(n) {
  const v = Math.floor(Number(n) || 0);
  if (!Number.isFinite(v) || v < 0) return 0;
  return Math.min(STASH_UPGRADE_MAX, v);
}

/**
 * Current stash slot ceiling from save data (or a raw upgrade count).
 * `getStashMaxSlots(d) = STASH_BASE_SLOTS + (d.stashUpgrades || 0) * STASH_UPGRADE_STEP`
 * @param {number|{ stashUpgrades?: number }|null|undefined} [dataOrUpgrades]
 */
export function getStashMaxSlots(dataOrUpgrades = 0) {
  const upgrades = typeof dataOrUpgrades === 'number'
    ? dataOrUpgrades
    : (dataOrUpgrades && typeof dataOrUpgrades === 'object'
      ? (dataOrUpgrades.stashUpgrades ?? 0)
      : 0);
  return STASH_BASE_SLOTS + clampStashUpgrades(upgrades) * STASH_UPGRADE_STEP;
}

/** Absolute maximum slots after all upgrades. */
export function stashAbsoluteMaxSlots() {
  return STASH_BASE_SLOTS + STASH_UPGRADE_MAX * STASH_UPGRADE_STEP;
}

/**
 * Credit cost to buy the next expansion when the player already owns `level` upgrades.
 * Level 0 → BASE, level 1 → BASE*2, …
 */
export function stashUpgradeCost(level) {
  const lv = Math.max(0, Math.floor(Number(level) || 0));
  return Math.round(STASH_UPGRADE_BASE_COST * (2 ** lv));
}

/** Snapshot for Trader UI / tests. */
export function stashUpgradeInfo(data) {
  const level = clampStashUpgrades(data?.stashUpgrades);
  const maxed = level >= STASH_UPGRADE_MAX;
  const current = getStashMaxSlots(level);
  const next = maxed ? current : current + STASH_UPGRADE_STEP;
  const cost = maxed ? 0 : stashUpgradeCost(level);
  return {
    level,
    maxLevel: STASH_UPGRADE_MAX,
    maxed,
    currentSlots: current,
    nextSlots: next,
    step: STASH_UPGRADE_STEP,
    cost,
  };
}

/**
 * Guard before buying an expansion.
 * @returns {{ ok: true, cost: number, nextSlots: number } | { ok: false, reason: 'maxed'|'credits'|'missing' }}
 */
export function canBuyStashUpgrade(data) {
  if (!data) return { ok: false, reason: 'missing' };
  const info = stashUpgradeInfo(data);
  if (info.maxed) return { ok: false, reason: 'maxed' };
  if ((data.credits || 0) < info.cost) return { ok: false, reason: 'credits' };
  return { ok: true, cost: info.cost, nextSlots: info.nextSlots };
}

/**
 * Deduct credits and increment stashUpgrades. Mutates `data`.
 * @returns {{ ok: true, cost: number, level: number, slots: number }
 *         | { ok: false, reason: string }}
 */
export function buyStashUpgrade(data) {
  const check = canBuyStashUpgrade(data);
  if (!check.ok) return /** @type {{ ok: false, reason: string }} */ (check);
  const cost = check.cost;
  data.credits = (data.credits || 0) - cost;
  data.stashUpgrades = clampStashUpgrades((data.stashUpgrades || 0) + 1);
  return {
    ok: true,
    cost,
    level: data.stashUpgrades,
    slots: getStashMaxSlots(data),
  };
}

export function stashSlotCount(stash) {
  return (stash || []).filter(Boolean).length;
}

/**
 * @param {object[]} stash
 * @param {number} [maxSlots]
 */
export function stashCapacityState(stash, maxSlots = STASH_BASE_SLOTS) {
  const used = stashSlotCount(stash);
  const max = Math.max(1, maxSlots | 0);
  const ratio = used / max;
  return {
    used,
    max,
    overflow: used > max,
    full: used >= max,
    warn: ratio >= STASH_WARN_RATIO && used <= max,
    label: `${used} / ${max}`,
  };
}

/**
 * Normalize stash stacks: merge into stacks up to def.stack, and split any
 * oversized qty into additional stacks with fresh uids. Never loses items.
 */
export function normalizeStashStacks(stash) {
  if (!Array.isArray(stash)) return stash;

  /** @type {Map<string, { key: string, def: any, total: number, proto: object, firstIndex: number }>} */
  const poolMap = new Map();
  /** @type {(object|null)[]} */
  const placeholders = [];

  stash.forEach((it, index) => {
    if (!it) {
      placeholders.push(null);
      return;
    }
    const def = ITEMS[it.id];
    const max = Math.max(1, def?.stack || 1);
    if (!isMergeableStack(it, def)) {
      if (max <= 1 && (it.qty || 1) > 1) {
        let left = it.qty || 1;
        let first = true;
        while (left > 0) {
          if (first) {
            placeholders.push({ ...it, qty: 1 });
            first = false;
          } else {
            placeholders.push({ ...it, qty: 1, uid: newUid(it.id) });
          }
          left -= 1;
        }
      } else {
        placeholders.push(it);
      }
      return;
    }

    const key = stackKey(it, def);
    let pool = poolMap.get(key);
    if (!pool) {
      pool = {
        key, def, total: 0, proto: { ...it }, firstIndex: index,
      };
      poolMap.set(key, pool);
      placeholders.push({ __pool: key });
    } else {
      placeholders.push({ __poolSkip: key });
    }
    pool.total += Math.max(1, it.qty || 1);
    if (pool.firstIndex === index) pool.proto = { ...it };
  });

  const out = [];
  const emitted = new Set();
  for (const slot of placeholders) {
    if (!slot) continue;
    if (slot.__poolSkip) continue;
    if (slot.__pool) {
      if (emitted.has(slot.__pool)) continue;
      emitted.add(slot.__pool);
      const pool = poolMap.get(slot.__pool);
      const max = Math.max(1, pool.def.stack || 1);
      let left = pool.total;
      let first = true;
      while (left > 0) {
        const take = Math.min(max, left);
        if (first) {
          out.push({ ...pool.proto, qty: take, uid: pool.proto.uid || newUid(pool.proto.id) });
          first = false;
        } else {
          out.push({ ...pool.proto, qty: take, uid: newUid(pool.proto.id) });
        }
        left -= take;
      }
      continue;
    }
    out.push(slot);
  }

  stash.length = 0;
  for (const it of out) stash.push(it);
  return stash;
}

/**
 * How many *new* stash slots would be required to deposit `item`
 * after filling existing partial stacks (respecting def.stack).
 */
export function slotsNeededToDeposit(stash, item) {
  if (!item) return 0;
  const def = itemDef(item);
  if (!def) return 1;
  const max = Math.max(1, def.stack || 1);
  let left = Math.max(1, item.qty || 1);
  if (isMergeableStack(item, def)) {
    for (const s of stash || []) {
      if (!s || s.id !== item.id || (s.qty || 1) >= max) continue;
      if (def.type === 'key' && s.map !== item.map) continue;
      if (!isMergeableStack(s, def)) continue;
      const room = max - (s.qty || 1);
      const take = Math.min(room, left);
      left -= take;
      if (!left) return 0;
    }
  }
  return Math.ceil(left / max);
}

/** True if depositing item stays at or under maxSlots. */
export function canDepositToStash(stash, item, maxSlots = STASH_BASE_SLOTS) {
  const used = stashSlotCount(stash);
  const need = slotsNeededToDeposit(stash, item);
  return used + need <= maxSlots;
}

/**
 * Deposit into stash.
 * force=true: always accept (raid extract / quest / bag overflow) — may exceed cap.
 * force=false: block when a new slot would push past maxSlots.
 * Always respects def.stack.
 * @returns {{ ok: boolean, reason?: string, overflow?: boolean, addedSlots?: number }}
 */
export function depositToStash(stash, item, { force = false, maxSlots = STASH_BASE_SLOTS } = {}) {
  if (!item || !stash) return { ok: false, reason: 'missing' };
  const before = stashSlotCount(stash);
  if (!force && !canDepositToStash(stash, item, maxSlots)) {
    return { ok: false, reason: 'full', overflow: before > maxSlots };
  }

  const def = itemDef(item);
  const max = Math.max(1, def?.stack || 1);
  let left = Math.max(1, item.qty || 1);
  const proto = { ...item };

  if (isMergeableStack(item, def)) {
    for (const s of stash) {
      if (left <= 0) break;
      if (!s || s.id !== item.id || (s.qty || 1) >= max) continue;
      if (def?.type === 'key' && s.map !== item.map) continue;
      if (!isMergeableStack(s, def)) continue;
      const take = Math.min(max - (s.qty || 1), left);
      s.qty = (s.qty || 1) + take;
      left -= take;
    }
  }

  let first = true;
  while (left > 0) {
    const take = Math.min(max, left);
    if (first) {
      stash.push({ ...proto, qty: take, uid: proto.uid || newUid(proto.id) });
      first = false;
    } else {
      stash.push({ ...proto, qty: take, uid: newUid(proto.id) });
    }
    left -= take;
  }

  normalizeStashStacks(stash);
  const after = stashSlotCount(stash);
  return {
    ok: true,
    overflow: after > maxSlots,
    addedSlots: Math.max(0, after - before),
  };
}

void ITEMS;
