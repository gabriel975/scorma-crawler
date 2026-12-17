import { SAVE_KEY } from '../config.js';
import { RULES } from '../data/rules.js';
import { SKILL_TREE_VER, migrateSkillTree } from '../data/attributes.js';

function defaults() {
  return {
    version: 1,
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
    loadout: {
      primary: null,
      secondary: null,
      melee: null,
      kit: null,
      shield: null,
      tool1: null,
      tool2: null,
      safe: null,
      bag: [],
    },
    freeKit: false,
    stashOrder: 'auto', // 'auto' | 'custom' (custom activates on stash drag-reorder)
    lore: [], // lore ids found
    stats: { raids: 0, extractions: 0, deaths: 0, kills: 0, bossKills: 0, creditsEarned: 0 },
    settings: { sound: true, shake: true },
    traderDay: -1,
    traderStock: null,
  };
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
        this.data.loadout = { ...defaults().loadout, ...(parsed.loadout || {}) };
        this.data.stats = { ...defaults().stats, ...(parsed.stats || {}) };
        this.data.settings = { ...defaults().settings, ...(parsed.settings || {}) };
        delete this.data.codex; // Codex removed — drop legacy field
        if (!Array.isArray(this.data.attrNodes) || !this.data.attrNodes.includes('core')) this.data.attrNodes = ['core'];
        migrateSkillTree(this.data);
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
