// @ts-check
// Pure progression & reward engine for Persistent Story Quests + Daily Contracts.
// Zero DOM dependencies so Node tests can verify every rule directly.

import { STORY_QUESTS, STORY_QUEST_BY_ID, DAILY_POOL, DAILY_BY_ID, utcDayIndex } from '../data/questChains.js';
import { makeItem } from '../data/items.js';
import { xpForLevel } from '../data/attributes.js';
import { depositToStash, getStashMaxSlots } from './stashCapacity.js';

function ensureSaveFields(saveData) {
  if (!saveData.questProgress || typeof saveData.questProgress !== 'object') saveData.questProgress = {};
  if (!Array.isArray(saveData.questClaimed)) saveData.questClaimed = [];
  if (typeof saveData.dailyDay !== 'number') saveData.dailyDay = -1;
  if (!Array.isArray(saveData.dailyContracts)) saveData.dailyContracts = [];
}

/** Deterministically roll 3 daily contracts when the UTC day changes. */
export function ensureDailyContracts(saveData, day = utcDayIndex()) {
  if (!saveData) return [];
  ensureSaveFields(saveData);
  if (saveData.dailyDay === day && saveData.dailyContracts.length === 3) {
    return saveData.dailyContracts;
  }
  const pool = [...DAILY_POOL];
  const picked = [];
  let seed = (day * 2654435761) >>> 0;
  while (picked.length < 3 && pool.length) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const idx = seed % pool.length;
    const def = pool.splice(idx, 1)[0];
    picked.push({ id: def.id, progress: 0, target: def.target, claimed: false });
  }
  saveData.dailyDay = day;
  saveData.dailyContracts = picked;
  return picked;
}

/** Return the current active (first unclaimed) story quest for a biome track, or null if all 5 are claimed. */
export function getActiveStoryQuest(saveData, track) {
  if (!saveData) return null;
  ensureSaveFields(saveData);
  const claimed = new Set(saveData.questClaimed);
  const list = STORY_QUESTS.filter((q) => q.track === track).sort((a, b) => a.order - b.order);
  return list.find((q) => !claimed.has(q.id)) || null;
}

/** Return how many story quests are claimed on a track (0..5). */
export function getTrackClaimedCount(saveData, track) {
  if (!saveData) return 0;
  ensureSaveFields(saveData);
  const claimed = new Set(saveData.questClaimed);
  return STORY_QUESTS.filter((q) => q.track === track && claimed.has(q.id)).length;
}

function metricDelta(def, summary) {
  if (!def || !summary) return 0;
  if (def.requireExtract && !summary.extracted) return 0;
  if (def.biome && summary.biome !== def.biome) return 0;

  switch (def.metric) {
    case 'kills':
    case 'biomeKills':
      return Math.max(0, summary.kills | 0);
    case 'eliteKills':
      return Math.max(0, summary.eliteKills | 0);
    case 'containersOpened':
      return Math.max(0, summary.containersOpened | 0);
    case 'biomeQuestCompleted':
      return summary.biomeQuestCompleted ? 1 : 0;
    case 'extracts':
    case 'biomeExtracts':
      return summary.extracted ? 1 : 0;
    case 'bossKill':
      if (!summary.bossKilled) return 0;
      if (def.bossType && summary.bossType && summary.bossType !== def.bossType) return 0;
      return 1;
    default:
      return 0;
  }
}

/**
 * Record a completed raid's summary into active story quests and daily contracts.
 * Training Ground raids always award 0 progress.
 */
export function recordRaidQuestEvents(saveData, summary = {}, day = utcDayIndex()) {
  if (!saveData || summary.training) return;
  ensureSaveFields(saveData);
  ensureDailyContracts(saveData, day);

  // Story quests (only active quest per track advances)
  for (const track of ['foundry', 'conservatory', 'catacombs', 'observatory']) {
    const q = getActiveStoryQuest(saveData, track);
    if (!q) continue;
    const d = metricDelta(q, summary);
    if (d <= 0) continue;
    const cur = saveData.questProgress[q.id] || 0;
    saveData.questProgress[q.id] = Math.min(q.target, cur + d);
  }

  // Daily contracts
  for (const entry of saveData.dailyContracts) {
    if (!entry || entry.claimed) continue;
    const def = DAILY_BY_ID[entry.id];
    if (!def) continue;
    const d = metricDelta(def, summary);
    if (d <= 0) continue;
    entry.progress = Math.min(entry.target, (entry.progress || 0) + d);
  }
}

/** One-time Style Token bonus when a quest reward is claimed. */
export function styleTokensForQuest(questId, def) {
  if (!questId || !def) return 0;
  if (def.track) {
    const order = def.order || 1;
    return Math.min(40, 12 + order * 6);
  }
  return 8;
}

function styleTokenPaidKey(questId, saveData, def) {
  if (def?.track) return questId;
  return `${questId}:d${saveData.dailyDay ?? 0}`;
}

function grantStyleTokensOnce(saveData, questId, amount, def) {
  if (!(amount > 0) || !questId) return 0;
  if (!Array.isArray(saveData.questStyleTokenPaid)) saveData.questStyleTokenPaid = [];
  const paidKey = styleTokenPaidKey(questId, saveData, def);
  if (saveData.questStyleTokenPaid.includes(paidKey)) return 0;
  saveData.questStyleTokenPaid.push(paidKey);
  saveData.styleTokens = Math.max(0, Math.floor(saveData.styleTokens || 0)) + amount;
  return amount;
}

function grantXp(saveData, amount) {
  if (!(amount > 0)) return;
  saveData.xp = (saveData.xp || 0) + Math.round(amount);
  saveData.level = saveData.level || 1;
  while (saveData.xp >= xpForLevel(saveData.level)) {
    saveData.xp -= xpForLevel(saveData.level);
    saveData.level += 1;
    saveData.statPoints = (saveData.statPoints || 0) + 1;
  }
}

/**
 * Claim a completed story quest or daily contract reward.
 * Returns { ok, rewards, reason }.
 */
export function claimQuestReward(saveData, questId) {
  if (!saveData || !questId) return { ok: false, reason: 'invalid' };
  ensureSaveFields(saveData);

  // Check story quest first
  const sq = STORY_QUEST_BY_ID[questId];
  if (sq) {
    if (saveData.questClaimed.includes(questId)) return { ok: false, reason: 'already_claimed' };
    const prog = saveData.questProgress[questId] || 0;
    if (prog < sq.target) return { ok: false, reason: 'incomplete' };
    saveData.questClaimed.push(questId);
    /** @type {any} */
    const r = sq.rewards || {};
    grantXp(saveData, r.xp || 0);
    const st = grantStyleTokensOnce(saveData, questId, styleTokensForQuest(questId, sq), sq);
    if (r.credits) saveData.credits = (saveData.credits || 0) + r.credits;
    if (Array.isArray(r.items)) {
      if (!Array.isArray(saveData.stash)) saveData.stash = [];
      const maxSlots = getStashMaxSlots(saveData);
      for (const it of r.items) {
        // Forced return — never delete quest rewards even if over capacity.
        depositToStash(saveData.stash, makeItem(it.id, it.qty || 1), { force: true, maxSlots });
      }
    }
    return { ok: true, rewards: r, title: sq.title, styleTokens: st };
  }

  // Check daily contract
  const entry = saveData.dailyContracts.find((c) => c.id === questId);
  const def = entry ? DAILY_BY_ID[entry.id] : null;
  if (entry && def) {
    if (entry.claimed) return { ok: false, reason: 'already_claimed' };
    if ((entry.progress || 0) < entry.target) return { ok: false, reason: 'incomplete' };
    entry.claimed = true;
    /** @type {any} */
    const r = def.rewards || {};
    grantXp(saveData, r.xp || 0);
    if (r.credits) saveData.credits = (saveData.credits || 0) + r.credits;
    const styleTokens = grantStyleTokensOnce(saveData, questId, styleTokensForQuest(questId, def), def);
    return { ok: true, rewards: r, title: def.title, styleTokens };
  }

  return { ok: false, reason: 'not_found' };
}

/** Total number of completed, unclaimed quests (story + daily) for UI badge. */
export function countClaimableQuests(saveData, day = utcDayIndex()) {
  if (!saveData) return 0;
  ensureSaveFields(saveData);
  ensureDailyContracts(saveData, day);
  let n = 0;
  for (const track of ['foundry', 'conservatory', 'catacombs', 'observatory']) {
    const q = getActiveStoryQuest(saveData, track);
    if (q && (saveData.questProgress[q.id] || 0) >= q.target) n++;
  }
  for (const c of saveData.dailyContracts) {
    if (c && !c.claimed && (c.progress || 0) >= c.target) n++;
  }
  return n;
}
