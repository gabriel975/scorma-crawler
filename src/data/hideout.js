// @ts-check
/** Hideout upgrades, decorations, bosses, and layout constants (480×270 world). */

export const HIDEOUT_WIDTH = 480;
export const HIDEOUT_HEIGHT = 270;

export const BOSS_TROPHY_IDS = /** @type {const} */ ([
  'drill_colossus',
  'rootmother',
  'tomb_lich',
  'aethelgard',
]);

/** Story quest ids used to seed trophy counts on first hideout creation. */
export const BOSS_STORY_QUEST = {
  drill_colossus: 'foundry_5',
  rootmother: 'conservatory_5',
  tomb_lich: 'catacombs_5',
  aethelgard: 'observatory_5',
};

export function normalizeBossTrophyType(type) {
  if (!type) return null;
  if (type === 'observatory_archon') return 'aethelgard';
  if (BOSS_TROPHY_IDS.includes(type)) return type;
  return null;
}

/** @typedef {{ id: string, label: string, credits: number, mats: Record<string, number>, requires?: string[] }} HideoutUpgradeDef */

/** @type {HideoutUpgradeDef[]} */
export const HIDEOUT_UPGRADES = [
  {
    id: 'wing_left',
    label: 'Rest Room (left wing)',
    credits: 1000,
    mats: { mat_scrap: 12, mat_cloth: 8 },
    requires: [],
  },
  {
    id: 'wing_right',
    label: 'Workshop Annex (right wing)',
    credits: 2500,
    mats: { mat_alloy: 8, mat_kevlar: 6, mat_circuit: 4 },
    requires: ['wing_left'],
  },
  {
    id: 'bench_2',
    label: 'Workbench level 2',
    credits: 1500,
    mats: { mat_scrap: 10, mat_std_parts: 6, mat_circuit: 4 },
    requires: [],
  },
  {
    id: 'bench_3',
    label: 'Workbench level 3',
    credits: 4000,
    mats: { mat_alloy: 8, mat_servo: 4, mat_crystal: 4 },
    requires: ['bench_2'],
  },
  {
    id: 'trophy_wall',
    label: 'Trophy wall backing',
    credits: 1200,
    mats: { mat_bone: 8, mat_fiber: 6, mat_crystal: 2 },
    requires: [],
  },
];

/** Decoration catalog — Style Tokens only. */
export const HIDEOUT_DECORATIONS = [
  { id: 'banner_foundry', label: 'Foundry Banner', kind: 'wall', cost: 10 },
  { id: 'banner_conservatory', label: 'Conservatory Banner', kind: 'wall', cost: 10 },
  { id: 'banner_catacombs', label: 'Catacombs Banner', kind: 'wall', cost: 10 },
  { id: 'banner_observatory', label: 'Observatory Banner', kind: 'wall', cost: 10 },
  { id: 'framed_map', label: 'Framed Map', kind: 'wall', cost: 18 },
  { id: 'brass_clock', label: 'Brass Clock', kind: 'wall', cost: 20 },
  { id: 'potted_fern', label: 'Potted Fern', kind: 'floor', cost: 12 },
  { id: 'glow_shrooms', label: 'Glowing Mushrooms', kind: 'floor', cost: 15 },
  { id: 'candle_stand', label: 'Candle Stand', kind: 'floor', cost: 15 },
  { id: 'woven_rug', label: 'Woven Rug', kind: 'floor', cost: 12 },
];

/** Wall / floor slot keys (12 total when both wings open). */
export function hideoutSlotKeys(state) {
  const left = !!state?.upgrades?.wing_left;
  const right = !!state?.upgrades?.wing_right;
  const keys = [];
  keys.push('center_w0', 'center_w1', 'center_f0', 'center_f1');
  if (left) keys.push('left_w0', 'left_w1', 'left_f0', 'left_f1');
  if (right) keys.push('right_w0', 'right_w1', 'right_f0', 'right_f1');
  return keys;
}

export function workbenchLevelFromHideout(hideout) {
  if (hideout?.upgrades?.bench_3) return 3;
  if (hideout?.upgrades?.bench_2) return 2;
  return 1;
}

export function maxBatchCraftQty(workbenchLevel) {
  const lv = Math.max(1, workbenchLevel | 0);
  if (lv >= 3) return 10;
  if (lv >= 2) return 5;
  return 1;
}

const STATION_SPRITE = {
  workbench: { w: 48, h: 40, scale: 1.35 },
  stash: { w: 44, h: 40, scale: 1.35 },
  upgrade_board: { w: 44, h: 40, scale: 1.35 },
  trophy_wall: { w: 96, h: 44, scale: 1 },
};

/** Station interact zones in world space. */
export const HIDEOUT_STATIONS = [
  { id: 'workbench', label: 'Workbench', tab: 'crafting', x: 218, y: 168, r: 22 },
  { id: 'stash', label: 'Storage Shelf', tab: 'loadout', x: 168, y: 168, r: 20 },
  { id: 'upgrade_board', label: 'Upgrade Board', panel: 'hideout', sub: 'upgrades', x: 312, y: 168, r: 22 },
  { id: 'trophy_wall', label: 'Trophy Wall', panel: 'hideout', sub: 'trophies', x: 240, y: 118, r: 28 },
];

/** Tight axis-aligned bounds for pointer clicks (sprite visual + 4px pad). */
export function stationClickContains(station, x, y) {
  const spec = STATION_SPRITE[station.id];
  if (!spec) return false;
  const hw = (spec.w * spec.scale) / 2 + 4;
  const hh = (spec.h * spec.scale) / 2 + 4;
  return x >= station.x - hw && x <= station.x + hw
    && y >= station.y - hh && y <= station.y + hh;
}

/** Four spawn points in center room. */
export const HIDEOUT_SPAWNS = [
  { x: 228, y: 198 },
  { x: 252, y: 198 },
  { x: 228, y: 218 },
  { x: 252, y: 218 },
];