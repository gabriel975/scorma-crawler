// @ts-check
// Persistent Story Quest Chains (3 biome tracks × 5 = 15) + Rotating Daily Contracts pool.
// Pure data module — zero DOM dependencies.

export const STORY_TRACKS = ['mines', 'roots', 'tombs'];

export const STORY_QUESTS = [
  // ---- MINES (5) ----
  {
    id: 'mines_1', track: 'mines', order: 1, title: 'Clear the Shaft',
    desc: 'Defeat 5 enemies in the Collapsing Mines.',
    metric: 'biomeKills', biome: 'mines', target: 5, requireExtract: false,
    rewards: { xp: 120, credits: 120, items: [{ id: 'c_bandage', qty: 2 }] },
  },
  {
    id: 'mines_2', track: 'mines', order: 2, title: 'Salvage Run',
    desc: 'Open 3 containers in the Collapsing Mines.',
    metric: 'containersOpened', biome: 'mines', target: 3, requireExtract: false,
    rewards: { xp: 160, credits: 180, items: [{ id: 'ammo_light', qty: 36 }] },
  },
  {
    id: 'mines_3', track: 'mines', order: 3, title: 'Power Back On',
    desc: 'Complete the Ore Line quest in the Collapsing Mines.',
    metric: 'biomeQuestCompleted', biome: 'mines', target: 1, requireExtract: false,
    rewards: { xp: 240, credits: 260, items: [{ id: 'c_flare', qty: 2 }] },
  },
  {
    id: 'mines_4', track: 'mines', order: 4, title: 'Bring It Home',
    desc: 'Successfully extract from the Collapsing Mines.',
    metric: 'biomeExtracts', biome: 'mines', target: 1, requireExtract: true,
    rewards: { xp: 280, credits: 320, items: [{ id: 'c_medkit', qty: 1 }] },
  },
  {
    id: 'mines_5', track: 'mines', order: 5, title: 'Fall of the Colossus',
    desc: 'Defeat the Drill Colossus in the Collapsing Mines.',
    metric: 'bossKill', biome: 'mines', bossType: 'drill_colossus', target: 1, requireExtract: false,
    rewards: { xp: 500, credits: 650, items: [{ id: 'mat_scrap', qty: 8 }] },
  },

  // ---- ROOTS (5) ----
  {
    id: 'roots_1', track: 'roots', order: 1, title: 'Trim the Undergrowth',
    desc: 'Defeat 5 enemies in the Overgrown Roots.',
    metric: 'biomeKills', biome: 'roots', target: 5, requireExtract: false,
    rewards: { xp: 140, credits: 140, items: [{ id: 'c_bandage', qty: 2 }] },
  },
  {
    id: 'roots_2', track: 'roots', order: 2, title: 'Deep Scavenger',
    desc: 'Open 3 containers in the Overgrown Roots.',
    metric: 'containersOpened', biome: 'roots', target: 3, requireExtract: false,
    rewards: { xp: 180, credits: 200, items: [{ id: 'c_flare', qty: 2 }] },
  },
  {
    id: 'roots_3', track: 'roots', order: 3, title: 'Wake the Grove',
    desc: 'Complete Feed the Heart in the Overgrown Roots.',
    metric: 'biomeQuestCompleted', biome: 'roots', target: 1, requireExtract: false,
    rewards: { xp: 260, credits: 280, items: [{ id: 'ammo_light', qty: 48 }] },
  },
  {
    id: 'roots_4', track: 'roots', order: 4, title: 'Escape the Canopy',
    desc: 'Successfully extract from the Overgrown Roots.',
    metric: 'biomeExtracts', biome: 'roots', target: 1, requireExtract: true,
    rewards: { xp: 320, credits: 360, items: [{ id: 'c_medkit', qty: 1 }] },
  },
  {
    id: 'roots_5', track: 'roots', order: 5, title: 'Sever the Root',
    desc: 'Defeat the Rootmother in the Overgrown Roots.',
    metric: 'bossKill', biome: 'roots', bossType: 'rootmother', target: 1, requireExtract: false,
    rewards: { xp: 560, credits: 750, items: [{ id: 'mat_scrap', qty: 10 }] },
  },

  // ---- TOMBS (5) ----
  {
    id: 'tombs_1', track: 'tombs', order: 1, title: 'Restless Dead',
    desc: 'Defeat 6 enemies in the Sunken Tombs.',
    metric: 'biomeKills', biome: 'tombs', target: 6, requireExtract: false,
    rewards: { xp: 180, credits: 180, items: [{ id: 'c_bandage', qty: 3 }] },
  },
  {
    id: 'tombs_2', track: 'tombs', order: 2, title: 'Tomb Raider',
    desc: 'Open 4 containers in the Sunken Tombs.',
    metric: 'containersOpened', biome: 'tombs', target: 4, requireExtract: false,
    rewards: { xp: 220, credits: 260, items: [{ id: 'c_flare', qty: 2 }] },
  },
  {
    id: 'tombs_3', track: 'tombs', order: 3, title: 'Break the Seals',
    desc: 'Complete Light the Seals in the Sunken Tombs.',
    metric: 'biomeQuestCompleted', biome: 'tombs', target: 1, requireExtract: false,
    rewards: { xp: 300, credits: 340, items: [{ id: 'c_medkit', qty: 1 }] },
  },
  {
    id: 'tombs_4', track: 'tombs', order: 4, title: 'Out of the Crypt',
    desc: 'Successfully extract from the Sunken Tombs.',
    metric: 'biomeExtracts', biome: 'tombs', target: 1, requireExtract: true,
    rewards: { xp: 360, credits: 420, items: [{ id: 'ammo_light', qty: 60 }] },
  },
  {
    id: 'tombs_5', track: 'tombs', order: 5, title: 'Crown of Ash',
    desc: 'Defeat the Tomb Lich in the Sunken Tombs.',
    metric: 'bossKill', biome: 'tombs', bossType: 'tomb_lich', target: 1, requireExtract: false,
    rewards: { xp: 650, credits: 900, items: [{ id: 'mat_scrap', qty: 12 }] },
  },
];

export const STORY_QUEST_BY_ID = Object.fromEntries(STORY_QUESTS.map((q) => [q.id, q]));

export const DAILY_POOL = [
  {
    id: 'daily_kills_6', title: 'Exterminator', desc: 'Defeat 6 enemies in any raid.',
    metric: 'kills', target: 6, requireExtract: false,
    rewards: { xp: 110, credits: 140 },
  },
  {
    id: 'daily_kills_12', title: 'Heavy Sweep', desc: 'Defeat 12 enemies in any raid.',
    metric: 'kills', target: 12, requireExtract: false,
    rewards: { xp: 180, credits: 220 },
  },
  {
    id: 'daily_loot_4', title: 'Scavenger', desc: 'Open 4 containers in any raid.',
    metric: 'containersOpened', target: 4, requireExtract: false,
    rewards: { xp: 100, credits: 130 },
  },
  {
    id: 'daily_extract_1', title: 'Safe Return', desc: 'Extract safely from any raid.',
    metric: 'extracts', target: 1, requireExtract: true,
    rewards: { xp: 160, credits: 200 },
  },
  {
    id: 'daily_elite_1', title: 'Big Game', desc: 'Defeat 1 elite enemy.',
    metric: 'eliteKills', target: 1, requireExtract: false,
    rewards: { xp: 170, credits: 210 },
  },
  {
    id: 'daily_quest_1', title: 'Field Work', desc: 'Complete any biome quest in a raid.',
    metric: 'biomeQuestCompleted', target: 1, requireExtract: false,
    rewards: { xp: 200, credits: 250 },
  },
];

export const DAILY_BY_ID = Object.fromEntries(DAILY_POOL.map((d) => [d.id, d]));

export function utcDayIndex(nowMs = Date.now()) {
  return Math.floor(nowMs / 86400000);
}
