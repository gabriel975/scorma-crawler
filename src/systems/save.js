// @ts-check
import { SAVE_KEY } from '../config.js';
import { RULES } from '../data/rules.js';
import { SKILL_TREE_VER, migrateSkillTree } from '../data/attributes.js';
import { CROWBAR_ID, ITEMS } from '../data/items.js';
import * as ItemAPI from '../data/items.js';
import { resolveDeployMapId } from '../data/biomes.js';
import { EQUIP_SLOTS, QUICK_SLOTS, SAFE_SLOTS, ARMOR_SLOTS, isQuickUseItem } from './inventory.js';
import { SHIELD_REFUND, SHIELD_BP_MAP, normalizeArmorInstance } from '../data/armor.js';
import { makeItem } from '../data/items.js';
import { sanitizeCosmetics, DEFAULT_COSMETICS } from '../data/cosmetics.js';
import { migrateCosmeticOwnership } from './cosmeticsShop.js';
import { ensureHideout } from './hideout.js';

export const SAVE_VERSION = 6;

/** Remap pre–Phase 5 biome ids for selectedMap / raidTiers / bestScores. */
const BIOME_MIGRATE_V6 = {
  mines: 'foundry',
  roots: 'conservatory',
  tombs: 'catacombs',
};

const LEGACY_STORY_QUEST_RE = /^(mines|roots|tombs)_\d+$/;
const LEGACY_LORE_RE = /^l\d\d$/;

const SCRAP_BY_SLOT = {
  helmet: 'armor_scrap_helmet',
  vest: 'armor_scrap_vest',
  boots: 'armor_scrap_boots',
};

const REMOVED_IDS = new Set([
  'tool_lockpick', 'tool_lockpick_2', 'tool_torch', 'tool_torch_2', 'tool_rope',
  'chest_locked', 'toolmod_reinforced',
]);

const FALLBACK_ALIASES = {
  key_vault: 'key_boss',
  gun_pistol_0: 'gun_scrap_smg',
  gun_pistol_1: 'gun_service_pistol',
  gun_rifle_0: 'gun_rusty_carbine',
  gun_shotgun_0: 'gun_repulsor',
  kit_basic: 'kit_basic',
};

function aliases() {
  return { ...FALLBACK_ALIASES, ...(ItemAPI.ITEM_ID_ALIASES || {}) };
}

function emptyLoadout() {
  const loadout = { bag: [] };
  for (const s of EQUIP_SLOTS) loadout[s] = null;
  return loadout;
}

/** Drop loaner Free Kit items from hub save (they are only issued in-raid). */
function stripLoanersFromSaveData(data) {
  if (!data) return;
  if (Array.isArray(data.stash)) data.stash = data.stash.filter((i) => i && !i.loaner);
  const lo = data.loadout;
  if (!lo || typeof lo !== 'object') return;
  for (const s of EQUIP_SLOTS) {
    if (lo[s]?.loaner) lo[s] = null;
  }
  if (Array.isArray(lo.bag)) lo.bag = lo.bag.map((i) => (i?.loaner ? null : i));
}

function defaults() {
  return {
    version: SAVE_VERSION,
    name: 'Crawler',
    nameSet: false,
    raidTiers: {},   // Phase 7: highest raid tier index cleared per biome
    bestScores: {},  // Phase 7: best raid score per `${biome}:${tier}`
    bestDeepDepth: {}, // deepest deep-dive floor banked per biome
    credits: RULES.economy.startingCredits,
    xp: 0,
    level: 1,
    attrPoints: 0,
    attrNodes: ['core'],
    skillTreeVer: SKILL_TREE_VER,
    abilityLoadout: [null, null, null],
    keystoneToggles: {},
    stash: [],
    /** Trader Stash Expansion purchases (0 = base 100 slots). */
    stashUpgrades: 0,
    /** Named armor loadout presets (Stash Class Presets bar). */
    loadoutPresets: [],
    loadout: emptyLoadout(),
    freeKit: false,
    freeLoadout: false,
    /** One-shot: clear accidental Free Kit flags from older Ready Up auto-select (v3.5.2). */
    freeKitHubResetV352: true,
    stashOrder: 'auto',
    lore: [],
    /** Recipe ids permanently unlocked via Blueprint Learn (deduped on migrate). */
    unlockedBlueprints: [],
    stats: { raids: 0, extractions: 0, deaths: 0, kills: 0, bossKills: 0, creditsEarned: 0 },
    settings: {
      sound: true, shake: true, lowFx: false, graphics: 'auto',
      volumeMaster: 1, volumeSfx: 1, volumeMusic: 1,
    },
    /** Equipped cosmetics (visual only — never affect hitboxes). */
    cosmetics: { ...DEFAULT_COSMETICS },
    /** Owned cosmetic ids (starter + purchases). */
    cosmeticOwned: [],
    /** Style Tokens — quest currency for cosmetics shop. */
    styleTokens: 0,
    /** Quest ids that already awarded their one-time Style Token bonus on claim. */
    questStyleTokenPaid: [],
    /** Last lobby map selection (DEPLOY_MAPS id). Restored on raid → lobby. */
    selectedMap: 'foundry',
    selectedTier: 'standard',
    selectedMutators: [],
    traderDay: -1,
    traderStock: null,
    questProgress: {},
    questClaimed: [],
    dailyDay: -1,
    dailyContracts: [],
    /** Upgradeable hideout — wing doors, workbench tier, trophies, decorations. */
    hideout: null,
  };
}

function remapId(id) {
  if (!id) return id;
  const map = aliases();
  if (map[id]) return map[id];
  return id;
}

function isRemoved(id) {
  if (!id) return true;
  if (REMOVED_IDS.has(id)) return true;
  if (id.startsWith('tool_lockpick') || id.startsWith('tool_torch')) return true;
  if (id.startsWith('melee_') && id !== CROWBAR_ID) return true;
  return false;
}

/** Sanitize one item instance. Returns null if the item should be dropped. */
export function sanitizeItem(raw) {
  if (!raw || typeof raw !== 'object' || !raw.id) return null;
  let id = remapId(raw.id);
  if (isRemoved(id) || id === CROWBAR_ID) return null;
  if (id === 'key_vault') id = 'key_boss';
  const def = ITEMS[id];
  if (!def) return null;
  const item = { ...raw, id, qty: Math.max(1, raw.qty | 0) };
  if (id === 'kit_basic') item.id = 'kit_basic';
  if (def.type === 'key') {
    if (id === 'key_boss' && !item.map) item.map = raw.map || 'foundry';
    if (id === 'key_master') item.uses = Math.max(0, item.uses != null ? item.uses : 3);
  }
  if (def.type === 'gun') {
    item.mods = Array.isArray(item.mods) ? item.mods.map((m) => (m && ITEMS[remapId(m)] ? remapId(m) : null)) : [];
    if (item.modsR) item.modsR = item.modsR.map((m) => (m && ITEMS[remapId(m)] ? remapId(m) : null));
  }
  if (def.type === 'magic') {
    const slots = def.runeSlots != null ? def.runeSlots : 2;
    const runes = Array.isArray(item.runes) ? item.runes : [];
    item.runes = Array.from({ length: slots }, (_, i) => {
      const r = runes[i];
      const rid = r ? remapId(r) : null;
      return rid && ITEMS[rid] ? rid : null;
    });
  }
  if (def.type === 'drone') {
    const modN = def.moduleSlots || (id === 'drone_legendary' ? 2 : 1);
    const attN = def.attachSlots || (id === 'drone_legendary' ? 2 : 1);
    item.modules = Array.from({ length: modN }, (_, i) => {
      const m = item.modules?.[i];
      return m && ITEMS[m] ? m : null;
    });
    item.attachments = Array.from({ length: attN }, (_, i) => {
      const a = item.attachments?.[i];
      return a && ITEMS[a] ? a : null;
    });
    item.moduleAtts = Array.from({ length: modN }, (_, i) => {
      const pair = item.moduleAtts?.[i] || [null, null];
      return [pair[0] && ITEMS[pair[0]] ? pair[0] : null, pair[1] && ITEMS[pair[1]] ? pair[1] : null];
    });
    if (item.hp == null) item.hp = def.hp || (id === 'drone_legendary' ? 140 : 90);
  }
  if (def.type === 'tool' && def.charges && item.charges == null) item.charges = def.charges;
  if (def.type === 'armor') {
    normalizeArmorInstance(item, def);
    item.sockets = item.sockets.map((gid) => (gid && ITEMS[gid]?.type === 'gem' ? gid : null));
  }
  if (def.type === 'drone' && item.shieldFill != null) delete item.shieldFill;
  return item;
}

function sanitizeList(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const raw of list) {
    const it = sanitizeItem(raw);
    if (it) out.push(it);
  }
  return out;
}

function sanitizeLoadout(raw) {
  const out = emptyLoadout();
  if (!raw || typeof raw !== 'object') return out;
  for (const s of EQUIP_SLOTS) out[s] = sanitizeItem(raw[s]);
  out.bag = Array.isArray(raw.bag) ? raw.bag.map((i) => sanitizeItem(i)) : [];
  return stripCrowbars(out);
}

/** Convert v1 loadout (primary/secondary/melee/tool1/tool2/safe) → current slots. */
export function migrateLoadout(raw) {
  if (!raw || typeof raw !== 'object') return emptyLoadout();
  const hasNew = raw.weapon1 !== undefined || raw.weapon2 !== undefined || raw.weapon3 !== undefined
    || raw.quick1 !== undefined || raw.safe1 !== undefined;
  const hasOld = raw.primary !== undefined || raw.secondary !== undefined || raw.melee !== undefined
    || raw.tool1 !== undefined || raw.tool2 !== undefined || raw.safe !== undefined;
  if (hasNew && !hasOld) {
    return sanitizeLoadout(raw);
  }

  const out = emptyLoadout();
  out.bag = Array.isArray(raw.bag) ? raw.bag.map((i) => (i ? { ...i } : null)) : [];
  const stashExtra = [];

  const placeOrStash = (item, preferSlots) => {
    if (!item) return;
    if (item.id === CROWBAR_ID) return;
    for (const s of preferSlots) {
      if (!out[s]) { out[s] = { ...item }; return; }
    }
    stashExtra.push({ ...item });
  };

  out.kit = raw.kit ? { ...raw.kit } : null;
  for (const s of ARMOR_SLOTS) {
    if (raw[s]) out[s] = { ...raw[s] };
  }

  placeOrStash(raw.primary, ['weapon1', 'weapon2', 'weapon3']);
  placeOrStash(raw.secondary, ['weapon1', 'weapon2', 'weapon3'].filter((s) => !out[s]));
  if (raw.melee && raw.melee.id !== CROWBAR_ID) stashExtra.push({ ...raw.melee });

  const quickPrefer = [...QUICK_SLOTS];
  for (const key of ['tool1', 'tool2']) {
    const it = raw[key];
    if (!it) continue;
    if (isQuickUseItem(it)) placeOrStash(it, quickPrefer.filter((s) => !out[s]));
    else stashExtra.push({ ...it });
  }

  if (raw.safe) {
    if (raw.safe.id === CROWBAR_ID) { /* drop */ }
    else placeOrStash(raw.safe, [...SAFE_SLOTS]);
  }

  for (const s of EQUIP_SLOTS) {
    if (raw[s] && !out[s]) out[s] = { ...raw[s] };
  }

  const sanitized = sanitizeLoadout(out);
  sanitized._stashExtra = sanitizeList(stashExtra);
  return sanitized;
}

function stripCrowbars(loadout) {
  for (const s of EQUIP_SLOTS) {
    if (loadout[s]?.id === CROWBAR_ID) loadout[s] = null;
  }
  if (Array.isArray(loadout.bag)) {
    loadout.bag = loadout.bag.map((i) => (i?.id === CROWBAR_ID ? null : i));
  }
  return loadout;
}

function migrateItemsInSave(data) {
  data.stash = sanitizeList(data.stash);
  data.loadout = sanitizeLoadout(data.loadout || {});
}

function refundTableValue(id, qty = 1) {
  const unit = SHIELD_REFUND[id];
  if (unit == null) return 0;
  return unit * Math.max(1, qty | 0);
}

function isLegacyShieldOrCell(id) {
  return !!(id && Object.prototype.hasOwnProperty.call(SHIELD_REFUND, id));
}

function scanRefundItem(item, creditsOut) {
  if (!item || !item.id) return { keep: item, credits: 0 };
  if (!isLegacyShieldOrCell(item.id)) return { keep: item, credits: 0 };
  creditsOut.value += refundTableValue(item.id, item.qty || 1);
  return { keep: null, credits: refundTableValue(item.id, item.qty || 1) };
}

function stockHasLegacyGear(stock) {
  if (!Array.isArray(stock)) return false;
  return stock.some((row) => {
    const id = row?.id;
    if (!id) return false;
    if (isLegacyShieldOrCell(id)) return true;
    if (String(id).startsWith('shield_')) return true;
    return false;
  });
}

function migrateBlueprintUnlocks(list) {
  const out = [];
  const seen = new Set();
  for (const raw of list || []) {
    if (typeof raw !== 'string' || !raw) continue;
    const recipeId = raw.startsWith('bp_') ? raw.slice(3) : raw;
    const mapped = SHIELD_BP_MAP[recipeId];
    const ids = mapped || [recipeId];
    for (const id of ids) {
      if (seen.has(id)) continue;
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

function grantScrapIfEmpty(loadout) {
  if (!loadout || typeof loadout !== 'object') return;
  for (const slot of ARMOR_SLOTS) {
    if (loadout[slot]) continue;
    try {
      loadout[slot] = makeItem(SCRAP_BY_SLOT[slot], 1);
    } catch (_) { /* item missing */ }
  }
}

function migrateArmorSave(data) {
  const bag = { value: 0 };
  const lo = data.loadout && typeof data.loadout === 'object' ? data.loadout : {};

  if (lo.shield) {
    scanRefundItem(lo.shield, bag);
    lo.shield = null;
  }

  for (const s of [...EQUIP_SLOTS, 'shield']) {
    if (!lo[s]) continue;
    const r = scanRefundItem(lo[s], bag);
    lo[s] = r.keep;
  }
  if (Array.isArray(lo.bag)) {
    lo.bag = lo.bag.map((it) => scanRefundItem(it, bag).keep);
  }

  if (Array.isArray(data.stash)) {
    data.stash = data.stash.map((it) => scanRefundItem(it, bag).keep).filter(Boolean);
  } else {
    data.stash = [];
  }

  grantScrapIfEmpty(lo);
  data.loadout = lo;

  data.unlockedBlueprints = migrateBlueprintUnlocks(data.unlockedBlueprints);

  if (stockHasLegacyGear(data.traderStock)) {
    data.traderStock = null;
    data.traderDay = -1;
  }

  if (bag.value) data.credits = (Number(data.credits) || 0) + bag.value;
}

export function migrateSave(data) {
  const ver = Number(data.version) || 1;
  if (data.freeLoadout == null && data.freeKit != null) data.freeLoadout = !!data.freeKit;
  if (data.freeKit == null && data.freeLoadout != null) data.freeKit = !!data.freeLoadout;

  if (ver < 2) {
    const migrated = migrateLoadout(data.loadout || {});
    const extra = migrated._stashExtra || [];
    delete migrated._stashExtra;
    data.loadout = migrated;
    if (!Array.isArray(data.stash)) data.stash = [];
    data.stash = data.stash.filter((i) => i && i.id !== CROWBAR_ID);
    for (const it of extra) {
      if (it?.id === CROWBAR_ID) continue;
      data.stash.push(it);
    }
  } else {
    data.loadout = { ...emptyLoadout(), ...(data.loadout || {}) };
    data.loadout = stripCrowbars(data.loadout);
    if (Array.isArray(data.stash)) data.stash = data.stash.filter((i) => i && i.id !== CROWBAR_ID);
  }

  // v4 → v5: refund shields/cells, grant Scrap armor, remap Blueprints.
  // Must run before sanitize so removed shield/cell ids still refund.
  if (ver < 5) {
    migrateArmorSave(data);
  }

  if (ver < 3) {
    migrateItemsInSave(data);
  } else {
    migrateItemsInSave(data);
  }

  // Phase 4: unlockedBlueprints — legacy saves migrate to [] without touching gear/credits/XP.
  if (!Array.isArray(data.unlockedBlueprints)) {
    data.unlockedBlueprints = [];
  } else {
    data.unlockedBlueprints = [...new Set(
      data.unlockedBlueprints.filter((id) => typeof id === 'string' && id.length > 0),
    )];
  }

  // Phase 7: raidTiers & bestScores — additive, default to {} for legacy saves.
  if (!data.raidTiers || typeof data.raidTiers !== 'object' || Array.isArray(data.raidTiers)) {
    data.raidTiers = {};
  }
  if (!data.bestScores || typeof data.bestScores !== 'object' || Array.isArray(data.bestScores)) {
    data.bestScores = {};
  }
  if (!data.bestDeepDepth || typeof data.bestDeepDepth !== 'object' || Array.isArray(data.bestDeepDepth)) {
    data.bestDeepDepth = {};
  }

  // Stash Expansion upgrades — legacy saves default to 0 (base 100 slots).
  {
    const n = Math.floor(Number(data.stashUpgrades) || 0);
    data.stashUpgrades = Number.isFinite(n) && n > 0 ? Math.min(10, n) : 0;
  }

  // Class loadout presets — additive; legacy saves get [].
  if (!Array.isArray(data.loadoutPresets)) data.loadoutPresets = [];

  // Phase 5 PR4 — world reset: remap biomes, purge legacy story quests + lore.
  // Preserves stash, loadout, armor, gems, blueprints, skills, credits, level, XP,
  // stash upgrades, loadout presets, and daily contracts.
  if (ver < 6) {
    migrateWorldResetV6(data);
  }

  data.selectedMap = resolveDeployMapId(data.selectedMap);
  if (typeof data.selectedTier !== 'string') data.selectedTier = 'standard';
  if (!Array.isArray(data.selectedMutators)) data.selectedMutators = [];

  // Cosmetics + lowFx + graphics — additive merge into SAVE_VERSION 6 (no version bump).
  data.cosmetics = sanitizeCosmetics(data.cosmetics);
  if (!Array.isArray(data.cosmeticOwned)) data.cosmeticOwned = [];
  if (typeof data.styleTokens !== 'number' || !Number.isFinite(data.styleTokens)) {
    data.styleTokens = 0;
  } else {
    data.styleTokens = Math.max(0, Math.floor(data.styleTokens));
  }
  if (!Array.isArray(data.questStyleTokenPaid)) data.questStyleTokenPaid = [];
  migrateCosmeticOwnership(data);
  if (!data.settings || typeof data.settings !== 'object') data.settings = { ...defaults().settings };
  else data.settings = { ...defaults().settings, ...data.settings };
  data.settings.lowFx = !!data.settings.lowFx;
  for (const key of ['volumeMaster', 'volumeSfx', 'volumeMusic']) {
    const n = Number(data.settings[key]);
    data.settings[key] = Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 1;
  }
  {
    const g = typeof data.settings.graphics === 'string' ? data.settings.graphics.trim().toLowerCase() : '';
    data.settings.graphics = (g === 'performance' || g === 'perf' || g === 'low') ? 'performance' : 'auto';
  }

  // v3.5.2: one-shot clear of Free Kit hub flags from older Ready Up auto-select.
  // Keeps stash/loadout/credits intact; player can still manually choose Free Kit afterward.
  if (!data.freeKitHubResetV352) {
    data.freeKit = false;
    data.freeLoadout = false;
    data.freeKitHubResetV352 = true;
  }

  ensureHideout(data);

  data.version = SAVE_VERSION;
  return data;
}

/** SAVE_VERSION 5 → 6: biome remap + story/lore reset. */
export function migrateWorldResetV6(data) {
  if (!data || typeof data !== 'object') return data;

  // selectedMap
  const sm = data.selectedMap;
  if (sm === 'training') {
    data.selectedMap = 'training';
  } else if (BIOME_MIGRATE_V6[sm]) {
    data.selectedMap = BIOME_MIGRATE_V6[sm];
  } else if (sm === 'foundry' || sm === 'conservatory' || sm === 'catacombs' || sm === 'observatory') {
    // already canonical
  } else {
    data.selectedMap = 'foundry';
  }

  // raidTiers — remap biome keys; observatory starts at Standard (absent = 0)
  const oldTiers = data.raidTiers && typeof data.raidTiers === 'object' ? data.raidTiers : {};
  const nextTiers = {};
  for (const [k, v] of Object.entries(oldTiers)) {
    const nk = BIOME_MIGRATE_V6[k] || k;
    if (nk === 'observatory') continue; // start Standard
    const prev = nextTiers[nk];
    nextTiers[nk] = prev == null ? v : Math.max(prev | 0, v | 0);
  }
  data.raidTiers = nextTiers;

  // bestScores — keys are `${biome}:${tier}` or similar biome-prefixed
  const oldScores = data.bestScores && typeof data.bestScores === 'object' ? data.bestScores : {};
  const nextScores = {};
  for (const [k, v] of Object.entries(oldScores)) {
    let nk = k;
    for (const [from, to] of Object.entries(BIOME_MIGRATE_V6)) {
      if (k === from || k.startsWith(`${from}:`) || k.startsWith(`${from}_`)) {
        nk = k.replace(from, to);
        break;
      }
    }
    const prev = nextScores[nk];
    nextScores[nk] = prev == null ? v : Math.max(Number(prev) || 0, Number(v) || 0);
  }
  data.bestScores = nextScores;

  // questProgress / questClaimed — drop legacy mines_N / roots_N / tombs_N; keep dailies
  if (!data.questProgress || typeof data.questProgress !== 'object') data.questProgress = {};
  else {
    const qp = {};
    for (const [id, val] of Object.entries(data.questProgress)) {
      if (LEGACY_STORY_QUEST_RE.test(id)) continue;
      qp[id] = val;
    }
    data.questProgress = qp;
  }
  if (!Array.isArray(data.questClaimed)) data.questClaimed = [];
  else {
    data.questClaimed = data.questClaimed.filter((id) => typeof id === 'string' && !LEGACY_STORY_QUEST_RE.test(id));
  }

  // lore — purge legacy l01–l24; new pages start undiscovered
  if (!Array.isArray(data.lore)) data.lore = [];
  else {
    data.lore = data.lore.filter((id) => typeof id === 'string' && !LEGACY_LORE_RE.test(id));
  }

  return data;
}

class Save {
  constructor() {
    this.data = defaults();
    this.load();
  }

  load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        this.data = { ...defaults(), ...parsed };
        // Legacy saves lack freeKitHubResetV352 — force false so migrateSave can clear once.
        if (!Object.prototype.hasOwnProperty.call(parsed, 'freeKitHubResetV352')) {
          this.data.freeKitHubResetV352 = false;
        }
        this.data.stats = { ...defaults().stats, ...(parsed.stats || {}) };
        this.data.settings = { ...defaults().settings, ...(parsed.settings || {}) };
        delete this.data.codex;
        if (!Array.isArray(this.data.attrNodes) || !this.data.attrNodes.includes('core')) this.data.attrNodes = ['core'];
        const refunded = migrateSkillTree(this.data);
        if (!Array.isArray(this.data.abilityLoadout) || this.data.abilityLoadout.length < 3) {
          this.data.abilityLoadout = [null, null, null];
        }
        this.data.abilityLoadout = this.data.abilityLoadout.slice(0, 3).map((id) => (typeof id === 'string' ? id : null));
        if (!this.data.keystoneToggles || typeof this.data.keystoneToggles !== 'object') this.data.keystoneToggles = {};
        if (refunded) {
          this.data.abilityLoadout = [null, null, null];
          this.data.keystoneToggles = {};
        }
        migrateSave(this.data);
        this.data.loadout = { ...emptyLoadout(), ...(this.data.loadout || {}) };
        const freeOn = !!(this.data.freeLoadout || this.data.freeKit);
        this.data.freeLoadout = freeOn;
        this.data.freeKit = freeOn;
        // Free Kit is issued at raid load-in only — never keep loaners in the hub save.
        stripLoanersFromSaveData(this.data);
      }
    } catch (e) {
      console.warn('Save load failed, starting fresh', e);
      this.data = defaults();
    }
  }

  commit() {
    try {
      this.data.version = SAVE_VERSION;
      this.data.freeKit = !!this.data.freeLoadout;
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.data));
      return true;
    } catch (e) {
      console.warn('Save failed', e);
      return false;
    }
  }

  reset() {
    this.data = defaults();
    this.commit();
  }
}

export const save = new Save();
