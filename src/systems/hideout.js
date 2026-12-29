// @ts-check
import { save } from './save.js';
import {
  HIDEOUT_UPGRADES,
  HIDEOUT_DECORATIONS,
  BOSS_TROPHY_IDS,
  BOSS_STORY_QUEST,
  hideoutSlotKeys,
  workbenchLevelFromHideout,
} from '../data/hideout.js';

const DECOR_BY_ID = Object.fromEntries(HIDEOUT_DECORATIONS.map((d) => [d.id, d]));
const UPGRADE_BY_ID = Object.fromEntries(HIDEOUT_UPGRADES.map((u) => [u.id, u]));

export function defaultHideout() {
  return {
    revision: 0,
    upgrades: {
      wing_left: false,
      wing_right: false,
      bench_2: false,
      bench_3: false,
      trophy_wall: false,
    },
    trophies: Object.fromEntries(BOSS_TROPHY_IDS.map((id) => [id, 0])),
    decorOwned: [],
    decorPlaced: {},
    /** Dedupe boss-defeat awards across net / host migration. */
    bossDefeatSeen: [],
  };
}

/** @param {object} data save root */
export function ensureHideout(data) {
  if (!data || typeof data !== 'object') return defaultHideout();
  let created = false;
  if (!data.hideout || typeof data.hideout !== 'object') {
    data.hideout = defaultHideout();
    created = true;
  }
  const h = data.hideout;
  if (typeof h.revision !== 'number' || !Number.isFinite(h.revision)) h.revision = 0;
  else h.revision = Math.max(0, Math.floor(h.revision));
  if (!h.upgrades || typeof h.upgrades !== 'object') h.upgrades = { ...defaultHideout().upgrades };
  for (const u of HIDEOUT_UPGRADES) {
    if (typeof h.upgrades[u.id] !== 'boolean') h.upgrades[u.id] = false;
  }
  if (!h.trophies || typeof h.trophies !== 'object') {
    h.trophies = Object.fromEntries(BOSS_TROPHY_IDS.map((id) => [id, 0]));
  }
  for (const id of BOSS_TROPHY_IDS) {
    const n = h.trophies[id];
    h.trophies[id] = typeof n === 'number' && n >= 0 ? Math.floor(n) : 0;
  }
  if (!Array.isArray(h.decorOwned)) h.decorOwned = [];
  h.decorOwned = [...new Set(h.decorOwned.filter((id) => DECOR_BY_ID[id]))];
  if (!h.decorPlaced || typeof h.decorPlaced !== 'object') h.decorPlaced = {};
  for (const k of Object.keys(h.decorPlaced)) {
    const v = h.decorPlaced[k];
    if (!v || !DECOR_BY_ID[v]) delete h.decorPlaced[k];
  }
  if (!Array.isArray(h.bossDefeatSeen)) h.bossDefeatSeen = [];
  h.bossDefeatSeen = h.bossDefeatSeen.slice(-64).map((x) => String(x)).filter(Boolean);

  if (created) seedTrophiesFromStory(data);
  return h;
}

/** One-time seed: story boss quest claimed → trophy count 1. */
function seedTrophiesFromStory(data) {
  const claimed = new Set(Array.isArray(data.questClaimed) ? data.questClaimed : []);
  const h = data.hideout;
  for (const bossId of BOSS_TROPHY_IDS) {
    const qid = BOSS_STORY_QUEST[bossId];
    if (!qid) continue;
    if (claimed.has(qid) && (h.trophies[bossId] || 0) < 1) h.trophies[bossId] = 1;
  }
}

export function getHideout(data = save.data) {
  return ensureHideout(data);
}

export function getWorkbenchLevel(data = save.data) {
  return workbenchLevelFromHideout(getHideout(data));
}

/** Public multiplayer snapshot (never credits, tokens, or stash). */
export function hideoutPublicSnapshot(data = save.data) {
  const h = getHideout(data);
  return {
    revision: h.revision,
    upgrades: { ...h.upgrades },
    trophies: { ...h.trophies },
    decorPlaced: { ...h.decorPlaced },
    trophyWallUp: !!h.upgrades.trophy_wall,
  };
}

/** @param {object} snap */
export function applyHideoutPublicSnapshot(snap) {
  if (!snap || typeof snap !== 'object') return;
  const h = getHideout(save.data);
  if (typeof snap.revision === 'number') h.revision = Math.max(h.revision, snap.revision | 0);
  if (snap.upgrades && typeof snap.upgrades === 'object') {
    for (const u of HIDEOUT_UPGRADES) {
      if (typeof snap.upgrades[u.id] === 'boolean') h.upgrades[u.id] = snap.upgrades[u.id];
    }
  }
  if (snap.trophies && typeof snap.trophies === 'object') {
    for (const id of BOSS_TROPHY_IDS) {
      if (typeof snap.trophies[id] === 'number') h.trophies[id] = Math.max(0, snap.trophies[id] | 0);
    }
  }
  if (snap.decorPlaced && typeof snap.decorPlaced === 'object') {
    h.decorPlaced = {};
    for (const [k, v] of Object.entries(snap.decorPlaced)) {
      if (v && DECOR_BY_ID[v]) h.decorPlaced[k] = v;
    }
  }
}

function countInStash(stash, id) {
  let n = 0;
  for (const it of stash || []) {
    if (it?.id === id) n += it.qty || 1;
  }
  return n;
}

export function upgradeState(id, data = save.data) {
  const def = UPGRADE_BY_ID[id];
  if (!def) return { ok: false, reason: 'unknown' };
  const h = getHideout(data);
  if (h.upgrades[id]) return { ok: false, reason: 'owned' };
  for (const req of def.requires || []) {
    if (!h.upgrades[req]) return { ok: false, reason: 'requires', need: req };
  }
  const credits = data.credits | 0;
  if (credits < def.credits) return { ok: false, reason: 'credits' };
  for (const [mid, need] of Object.entries(def.mats)) {
    if (countInStash(data.stash, mid) < need) return { ok: false, reason: 'materials', id: mid };
  }
  return { ok: true, def };
}

export function purchaseHideoutUpgrade(id) {
  const data = save.data;
  const st = upgradeState(id, data);
  if (!st.ok) return st;
  const { def } = st;
  const before = JSON.stringify(data.hideout);
  data.credits -= def.credits;
  for (const [mid, need] of Object.entries(def.mats)) {
    let left = need;
    data.stash = data.stash.filter((it) => {
      if (!it || left <= 0 || it.id !== mid) return true;
      const take = Math.min(left, it.qty || 1);
      it.qty = (it.qty || 1) - take;
      left -= take;
      return it.qty > 0;
    });
  }
  const h = getHideout(data);
  h.upgrades[id] = true;
  h.revision++;
  if (!save.commit()) {
    Object.assign(data, JSON.parse(JSON.stringify({ hideout: JSON.parse(before) })));
    return { ok: false, reason: 'save' };
  }
  return { ok: true, revision: h.revision };
}

export function ownsDecoration(decorId, data = save.data) {
  const h = getHideout(data);
  return h.decorOwned.includes(decorId);
}

export function purchaseDecoration(decorId) {
  const def = DECOR_BY_ID[decorId];
  if (!def) return { ok: false, reason: 'unknown' };
  const data = save.data;
  const h = getHideout(data);
  if (h.decorOwned.includes(decorId)) return { ok: false, reason: 'owned' };
  const tokens = Math.max(0, data.styleTokens | 0);
  if (tokens < def.cost) return { ok: false, reason: 'tokens' };
  data.styleTokens = tokens - def.cost;
  h.decorOwned.push(decorId);
  h.revision++;
  if (!save.commit()) {
    data.styleTokens = tokens;
    h.decorOwned = h.decorOwned.filter((x) => x !== decorId);
    return { ok: false, reason: 'save' };
  }
  return { ok: true };
}

export function placeDecoration(slotKey, decorId, data = save.data) {
  const def = decorId ? DECOR_BY_ID[decorId] : null;
  const h = getHideout(data);
  const slots = hideoutSlotKeys(h);
  if (!slots.includes(slotKey)) return { ok: false, reason: 'slot' };
  if (decorId && !h.decorOwned.includes(decorId)) return { ok: false, reason: 'not_owned' };
  if (def && def.kind !== slotKind(slotKey)) return { ok: false, reason: 'kind' };
  const prev = h.decorPlaced[slotKey] || null;
  if (decorId) h.decorPlaced[slotKey] = decorId;
  else delete h.decorPlaced[slotKey];
  h.revision++;
  if (!save.commit()) {
    if (prev) h.decorPlaced[slotKey] = prev;
    else delete h.decorPlaced[slotKey];
    return { ok: false, reason: 'save' };
  }
  return { ok: true };
}

function slotKind(slotKey) {
  return slotKey.includes('_w') ? 'wall' : 'floor';
}

/**
 * Record a boss defeat for hideout trophies (local save).
 * @param {string} bossType
 * @param {{ eventId?: string, training?: boolean, extracted?: boolean, dead?: boolean }} [opts]
 */
export function recordHideoutBossDefeat(bossType, opts = {}) {
  if (opts.training) return { ok: false, reason: 'training' };
  if (opts.dead || opts.extracted) return { ok: false, reason: 'inactive' };
  const normalized = bossType === 'observatory_archon' ? 'aethelgard' : bossType;
  if (BOSS_TROPHY_IDS.indexOf(/** @type {typeof BOSS_TROPHY_IDS[number]} */ (normalized)) < 0) {
    return { ok: false, reason: 'type' };
  }
  const data = save.data;
  const h = getHideout(data);
  const eid = opts.eventId ? String(opts.eventId) : null;
  if (eid && h.bossDefeatSeen.includes(eid)) return { ok: false, reason: 'dup' };
  h.trophies[normalized] = (h.trophies[normalized] || 0) + 1;
  if (eid) {
    h.bossDefeatSeen.push(eid);
    if (h.bossDefeatSeen.length > 64) h.bossDefeatSeen = h.bossDefeatSeen.slice(-64);
  }
  h.revision++;
  save.commit();
  return { ok: true, boss: normalized, count: h.trophies[normalized] };
}

export { HIDEOUT_DECORATIONS, HIDEOUT_UPGRADES, hideoutSlotKeys };