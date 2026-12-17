import { SAVE_KEY } from '../config.js';
import { RULES } from '../data/rules.js';
import { SKILL_TREE_VER, migrateSkillTree } from '../data/attributes.js';
import { CROWBAR_ID } from '../data/items.js';
import { EQUIP_SLOTS, QUICK_SLOTS, SAFE_SLOTS, isQuickUseItem } from './inventory.js';

export const SAVE_VERSION = 2;

function emptyLoadout() {
  const loadout = { bag: [] };
  for (const s of EQUIP_SLOTS) loadout[s] = null;
  return loadout;
}

function defaults() {
  return {
    version: SAVE_VERSION,
    name: 'Crawler',
    credits: RULES.economy.startingCredits,
    xp: 0,
    level: 1,
    attrPoints: 0,
    attrNodes: ['core'],
    skillTreeVer: SKILL_TREE_VER,
    // Everything you own that is not currently equipped.
    stash: [],
    // What you take into the next raid.
    loadout: emptyLoadout(),
    freeKit: false,
    stashOrder: 'auto', // 'auto' | 'custom' (custom activates on stash drag-reorder)
    lore: [], // lore ids found
    stats: { raids: 0, extractions: 0, deaths: 0, kills: 0, bossKills: 0, creditsEarned: 0 },
    settings: { sound: true, shake: true },
    traderDay: -1,
    traderStock: null,
  };
}

/** Convert v1 loadout (primary/secondary/melee/tool1/tool2/safe) → v2. */
export function migrateLoadout(raw) {
  if (!raw || typeof raw !== 'object') return emptyLoadout();
  // Already v2 if any new weapon slot key is present (or no legacy keys).
  const hasNew = raw.weapon1 !== undefined || raw.weapon2 !== undefined || raw.weapon3 !== undefined
    || raw.quick1 !== undefined || raw.safe1 !== undefined;
  const hasOld = raw.primary !== undefined || raw.secondary !== undefined || raw.melee !== undefined
    || raw.tool1 !== undefined || raw.tool2 !== undefined || raw.safe !== undefined;
  if (hasNew && !hasOld) {
    const out = emptyLoadout();
    for (const s of EQUIP_SLOTS) out[s] = raw[s] ? { ...raw[s] } : null;
    out.bag = Array.isArray(raw.bag) ? raw.bag.map((i) => (i ? { ...i } : null)) : [];
    return stripCrowbars(out);
  }

  const out = emptyLoadout();
  out.bag = Array.isArray(raw.bag) ? raw.bag.map((i) => (i ? { ...i } : null)) : [];
  const stashExtra = [];

  const placeOrStash = (item, preferSlots) => {
    if (!item) return;
    if (item.id === CROWBAR_ID) return; // crowbar is fixed gear
    for (const s of preferSlots) {
      if (!out[s]) { out[s] = { ...item }; return; }
    }
    stashExtra.push({ ...item });
  };

  out.kit = raw.kit ? { ...raw.kit } : null;
  out.shield = raw.shield ? { ...raw.shield } : null;

  placeOrStash(raw.primary, ['weapon1', 'weapon2', 'weapon3']);
  placeOrStash(raw.secondary, ['weapon1', 'weapon2', 'weapon3'].filter((s) => !out[s]));
  // Old melee → stash (except crowbar discarded)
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

  // Also migrate if save already partially used new keys
  for (const s of EQUIP_SLOTS) {
    if (raw[s] && !out[s]) out[s] = { ...raw[s] };
  }

  out._stashExtra = stashExtra; // consumed by migrateSave
  return stripCrowbars(out);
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

export function migrateSave(data) {
  const ver = Number(data.version) || 1;
  if (ver < 2) {
    const migrated = migrateLoadout(data.loadout || {});
    const extra = migrated._stashExtra || [];
    delete migrated._stashExtra;
    data.loadout = migrated;
    if (!Array.isArray(data.stash)) data.stash = [];
    // Drop crowbars from stash; keep other migrated overflow
    data.stash = data.stash.filter((i) => i && i.id !== CROWBAR_ID);
    for (const it of extra) {
      if (it?.id === CROWBAR_ID) continue;
      data.stash.push(it);
    }
    data.version = SAVE_VERSION;
  } else {
    // Ensure all new slots exist
    data.loadout = { ...emptyLoadout(), ...(data.loadout || {}) };
    data.loadout = stripCrowbars(data.loadout);
    if (Array.isArray(data.stash)) data.stash = data.stash.filter((i) => i && i.id !== CROWBAR_ID);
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
        this.data.stats = { ...defaults().stats, ...(parsed.stats || {}) };
        this.data.settings = { ...defaults().settings, ...(parsed.settings || {}) };
        delete this.data.codex; // Codex removed — drop legacy field
        if (!Array.isArray(this.data.attrNodes) || !this.data.attrNodes.includes('core')) this.data.attrNodes = ['core'];
        migrateSkillTree(this.data);
        migrateSave(this.data);
        // Fill any missing loadout keys after migration
        this.data.loadout = { ...emptyLoadout(), ...(this.data.loadout || {}) };
      }
    } catch (e) {
      console.warn('Save load failed, starting fresh', e);
      this.data = defaults();
    }
  }

  commit() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.data));
    } catch (e) {
      console.warn('Save failed', e);
    }
  }

  reset() {
    this.data = defaults();
    this.commit();
  }
}

export const save = new Save();
