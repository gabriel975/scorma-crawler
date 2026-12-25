// @ts-check
// Persistent Story Quest Chains (4 biome tracks × 5 = 20) + Rotating Daily Contracts pool.
// Phase 5 PR4 world reset — Foundry / Conservatory / Catacombs / Observatory.

export const STORY_TRACKS = ['foundry', 'conservatory', 'catacombs', 'observatory'];

export const STORY_QUESTS = [
  // ---- FOUNDRY (5) ----
  {
    id: 'foundry_1', track: 'foundry', order: 1, title: 'Clear the Pour Floor',
    desc: 'Defeat 5 enemies in the Sunken Foundry.',
    metric: 'biomeKills', biome: 'foundry', target: 5, requireExtract: false,
    rewards: { xp: 120, credits: 120, items: [{ id: 'c_bandage', qty: 2 }] },
  },
  {
    id: 'foundry_2', track: 'foundry', order: 2, title: 'Salvage the Dock',
    desc: 'Open 3 containers in the Sunken Foundry.',
    metric: 'containersOpened', biome: 'foundry', target: 3, requireExtract: false,
    rewards: { xp: 160, credits: 180, items: [{ id: 'ammo_light', qty: 36 }] },
  },
  {
    id: 'foundry_3', track: 'foundry', order: 3, title: 'Restart the Furnace Line',
    desc: 'Complete the Furnace Line quest in the Sunken Foundry.',
    metric: 'biomeQuestCompleted', biome: 'foundry', target: 1, requireExtract: false,
    rewards: { xp: 240, credits: 260, items: [{ id: 'c_flare', qty: 2 }] },
  },
  {
    id: 'foundry_4', track: 'foundry', order: 4, title: 'Ride the Lift Out',
    desc: 'Successfully extract from the Sunken Foundry.',
    metric: 'biomeExtracts', biome: 'foundry', target: 1, requireExtract: true,
    rewards: { xp: 280, credits: 320, items: [{ id: 'c_medkit', qty: 1 }] },
  },
  {
    id: 'foundry_5', track: 'foundry', order: 5, title: 'Fall of the Colossus',
    desc: 'Defeat the Drill Colossus in the Sunken Foundry.',
    metric: 'bossKill', biome: 'foundry', bossType: 'drill_colossus', target: 1, requireExtract: false,
    rewards: { xp: 500, credits: 650, items: [{ id: 'mat_scrap', qty: 8 }] },
  },

  // ---- CONSERVATORY (5) ----
  {
    id: 'conservatory_1', track: 'conservatory', order: 1, title: 'Cut Back the Blight',
    desc: 'Defeat 5 enemies in the Overgrown Conservatory.',
    metric: 'biomeKills', biome: 'conservatory', target: 5, requireExtract: false,
    rewards: { xp: 140, credits: 140, items: [{ id: 'c_bandage', qty: 2 }] },
  },
  {
    id: 'conservatory_2', track: 'conservatory', order: 2, title: 'Seed Vault Run',
    desc: 'Open 3 containers in the Overgrown Conservatory.',
    metric: 'containersOpened', biome: 'conservatory', target: 3, requireExtract: false,
    rewards: { xp: 180, credits: 200, items: [{ id: 'c_flare', qty: 2 }] },
  },
  {
    id: 'conservatory_3', track: 'conservatory', order: 3, title: 'Purge the Nursery',
    desc: 'Complete Feed the Heart in the Overgrown Conservatory.',
    metric: 'biomeQuestCompleted', biome: 'conservatory', target: 1, requireExtract: false,
    rewards: { xp: 260, credits: 280, items: [{ id: 'ammo_light', qty: 48 }] },
  },
  {
    id: 'conservatory_4', track: 'conservatory', order: 4, title: 'Out Through the Glass',
    desc: 'Successfully extract from the Overgrown Conservatory.',
    metric: 'biomeExtracts', biome: 'conservatory', target: 1, requireExtract: true,
    rewards: { xp: 320, credits: 360, items: [{ id: 'c_medkit', qty: 1 }] },
  },
  {
    id: 'conservatory_5', track: 'conservatory', order: 5, title: 'Burn the Blight Heart',
    desc: 'Defeat the Rootmother in the Overgrown Conservatory.',
    metric: 'bossKill', biome: 'conservatory', bossType: 'rootmother', target: 1, requireExtract: false,
    rewards: { xp: 560, credits: 750, items: [{ id: 'mat_scrap', qty: 10 }] },
  },

  // ---- CATACOMBS (5) ----
  {
    id: 'catacombs_1', track: 'catacombs', order: 1, title: 'Silence the Pilgrims',
    desc: 'Defeat 6 enemies in the Obsidian Catacombs.',
    metric: 'biomeKills', biome: 'catacombs', target: 6, requireExtract: false,
    rewards: { xp: 180, credits: 180, items: [{ id: 'c_bandage', qty: 3 }] },
  },
  {
    id: 'catacombs_2', track: 'catacombs', order: 2, title: 'Rob the Ossuary',
    desc: 'Open 4 containers in the Obsidian Catacombs.',
    metric: 'containersOpened', biome: 'catacombs', target: 4, requireExtract: false,
    rewards: { xp: 220, credits: 260, items: [{ id: 'c_flare', qty: 2 }] },
  },
  {
    id: 'catacombs_3', track: 'catacombs', order: 3, title: 'Align the Runes',
    desc: 'Complete Light the Seals in the Obsidian Catacombs.',
    metric: 'biomeQuestCompleted', biome: 'catacombs', target: 1, requireExtract: false,
    rewards: { xp: 300, credits: 340, items: [{ id: 'c_medkit', qty: 1 }] },
  },
  {
    id: 'catacombs_4', track: 'catacombs', order: 4, title: 'Climb the Stair',
    desc: 'Successfully extract from the Obsidian Catacombs.',
    metric: 'biomeExtracts', biome: 'catacombs', target: 1, requireExtract: true,
    rewards: { xp: 360, credits: 420, items: [{ id: 'ammo_light', qty: 60 }] },
  },
  {
    id: 'catacombs_5', track: 'catacombs', order: 5, title: 'Shatter the Obsidian Crown',
    desc: 'Defeat the Tomb Lich in the Obsidian Catacombs.',
    metric: 'bossKill', biome: 'catacombs', bossType: 'tomb_lich', target: 1, requireExtract: false,
    rewards: { xp: 650, credits: 900, items: [{ id: 'mat_scrap', qty: 12 }] },
  },

  // ---- OBSERVATORY (5) ----
  {
    id: 'observatory_1', track: 'observatory', order: 1, title: 'Chart the Gallery',
    desc: 'Defeat 8 enemies in the Shattered Observatory.',
    metric: 'biomeKills', biome: 'observatory', target: 8, requireExtract: false,
    rewards: { xp: 220, credits: 240, items: [{ id: 'c_bandage', qty: 3 }] },
  },
  {
    id: 'observatory_2', track: 'observatory', order: 2, title: 'Raid the Archive',
    desc: 'Open 4 containers in the Shattered Observatory.',
    metric: 'containersOpened', biome: 'observatory', target: 4, requireExtract: false,
    rewards: { xp: 280, credits: 320, items: [{ id: 'c_flare', qty: 3 }] },
  },
  {
    id: 'observatory_3', track: 'observatory', order: 3, title: 'Align the Orrery',
    desc: 'Complete Align the Orrery in the Shattered Observatory.',
    metric: 'biomeQuestCompleted', biome: 'observatory', target: 1, requireExtract: false,
    rewards: { xp: 360, credits: 420, items: [{ id: 'c_medkit', qty: 1 }] },
  },
  {
    id: 'observatory_4', track: 'observatory', order: 4, title: 'Return from the Rift',
    desc: 'Successfully extract from the Shattered Observatory.',
    metric: 'biomeExtracts', biome: 'observatory', target: 1, requireExtract: true,
    rewards: { xp: 420, credits: 520, items: [{ id: 'ammo_heavy', qty: 24 }] },
  },
  {
    id: 'observatory_5', track: 'observatory', order: 5, title: 'Break the Archon',
    desc: 'Defeat Aethelgard, the Shattered Archon.',
    metric: 'bossKill', biome: 'observatory', bossType: 'aethelgard', target: 1, requireExtract: false,
    rewards: { xp: 900, credits: 1200, items: [{ id: 'mat_void', qty: 4 }] },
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
