// @ts-check
/**
 * Phase 5 PR2 — 24 handcrafted landmark templates (6 per biome).
 * Each has biome, wing (outer|inner|sanctum), and landmarkName tags.
 * Clean doorways + open centers (no tiny dead-end stubs).
 */

const RT = { FLOOR: 0, WALL: 1, WATER: 2, EMPTY: 255 };

function rectRoom(w, h) {
  const grid = new Array(w * h).fill(RT.WALL);
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) grid[y * w + x] = RT.FLOOR;
  return grid;
}

function carveFloor(grid, w, x0, y0, x1, y1) {
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      if (x < 0 || y < 0 || x >= w) continue;
      grid[y * w + x] = RT.FLOOR;
    }
  return grid;
}

function carveWall(grid, w, x0, y0, x1, y1) {
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      if (x < 0 || y < 0 || x >= w) continue;
      grid[y * w + x] = RT.WALL;
    }
  return grid;
}

function carveWater(grid, w, x0, y0, x1, y1) {
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      if (x < 0 || y < 0 || x >= w) continue;
      grid[y * w + x] = RT.WATER;
    }
  return grid;
}

function spots(extra = {}) {
  return {
    containers: [],
    quest: [],
    props: [],
    weaponEligible: false,
    spawns: [],
    ...extra,
  };
}

const FOUNDRY = { foundry: 1, conservatory: 0, catacombs: 0, observatory: 0, mines: 1, roots: 0, tombs: 0 };
const CONSERVATORY = { foundry: 0, conservatory: 1, catacombs: 0, observatory: 0, mines: 0, roots: 1, tombs: 0 };
const CATACOMBS = { foundry: 0, conservatory: 0, catacombs: 1, observatory: 0, mines: 0, roots: 0, tombs: 1 };
const OBSERVATORY = { foundry: 0, conservatory: 0, catacombs: 0, observatory: 1, mines: 0, roots: 0, tombs: 0 };

function crossDoors(w, h) {
  const mx = Math.floor(w / 2);
  const my = Math.floor(h / 2);
  return [
    { x: mx, y: 0, dir: 'n' },
    { x: mx, y: h - 1, dir: 's' },
    { x: 0, y: my, dir: 'w' },
    { x: w - 1, y: my, dir: 'e' },
  ];
}

function weightsFor(biome) {
  if (biome === 'foundry') return FOUNDRY;
  if (biome === 'conservatory') return CONSERVATORY;
  if (biome === 'catacombs') return CATACOMBS;
  return OBSERVATORY;
}

/**
 * @param {object} opts
 */
function landmark(opts) {
  const {
    id, name, biome, wing, w = 11, h = 11, grid, doors, containers, props, quest, weaponEligible = false,
  } = opts;
  const g = grid || rectRoom(w, h);
  return {
    id,
    name,
    roomType: 'landmark',
    landmarkName: name,
    biome,
    wing,
    w, h,
    grid: g,
    doors: doors || crossDoors(w, h),
    spots: spots({
      containers: containers || [
        { x: 2, y: 2, kind: 'crate' },
        { x: w - 3, y: h - 3, kind: 'chest' },
      ],
      props: props || [{ x: 2, y: h - 3 }, { x: w - 3, y: 2 }],
      quest: quest || [{ x: Math.floor(w / 2), y: Math.floor(h / 2), tag: 'landmark' }],
      weaponEligible,
    }),
    biomeWeights: weightsFor(biome),
    countMin: 0,
    countMax: 1,
    allowRotate: true,
    allowFlip: true,
    tags: [biome, 'landmark', wing],
  };
}

// ---- Foundry ----
function foundryLoadingDock() {
  const w = 13, h = 9;
  const g = rectRoom(w, h);
  carveWall(g, w, 2, 2, 3, 3);
  carveWall(g, w, 9, 2, 10, 3);
  carveWall(g, w, 2, 5, 3, 6);
  carveWall(g, w, 9, 5, 10, 6);
  return landmark({
    id: 'lm_loading_dock', name: 'Loading Dock', biome: 'foundry', wing: 'outer',
    w, h, grid: g, weaponEligible: true,
    containers: [
      { x: 4, y: 2, kind: 'crate' }, { x: 6, y: 2, kind: 'crate' }, { x: 8, y: 2, kind: 'crate' },
      { x: 6, y: 6, kind: 'chest' },
    ],
  });
}

function foundryBoilerRoom() {
  const w = 11, h = 11;
  const g = rectRoom(w, h);
  carveWall(g, w, 4, 2, 6, 4);
  carveWater(g, w, 4, 5, 6, 5);
  return landmark({
    id: 'lm_boiler_room', name: 'Boiler Room', biome: 'foundry', wing: 'outer',
    w, h, grid: g,
    containers: [{ x: 2, y: 8, kind: 'crate' }, { x: 8, y: 8, kind: 'chest' }],
  });
}

function foundryConveyor() {
  const w = 13, h = 11;
  const g = rectRoom(w, h);
  for (const [x, y] of [[3, 3], [9, 3], [3, 7], [9, 7]]) carveWall(g, w, x, y, x, y);
  return landmark({
    id: 'lm_conveyor_junction', name: 'Conveyor Junction', biome: 'foundry', wing: 'inner',
    w, h, grid: g, weaponEligible: true,
  });
}

function foundrySlagPour() {
  const w = 12, h = 12;
  const g = rectRoom(w, h);
  carveWater(g, w, 3, 3, 8, 8);
  carveFloor(g, w, 2, 2, 9, 2);
  carveFloor(g, w, 2, 9, 9, 9);
  carveFloor(g, w, 2, 2, 2, 9);
  carveFloor(g, w, 9, 2, 9, 9);
  return landmark({
    id: 'lm_slag_pour', name: 'Slag Pour Floor', biome: 'foundry', wing: 'inner',
    w, h, grid: g,
  });
}

function foundryAutomatonBay() {
  const w = 11, h = 10;
  const g = rectRoom(w, h);
  carveWall(g, w, 2, 2, 2, 3);
  carveWall(g, w, 8, 2, 8, 3);
  carveWall(g, w, 2, 6, 2, 7);
  carveWall(g, w, 8, 6, 8, 7);
  return landmark({
    id: 'lm_automaton_bay', name: 'Automaton Bay', biome: 'foundry', wing: 'inner',
    w, h, grid: g, weaponEligible: true,
  });
}

function foundryGantry() {
  const w = 13, h = 11;
  const g = rectRoom(w, h);
  carveWall(g, w, 2, 2, 10, 2);
  carveWall(g, w, 2, 8, 10, 8);
  carveFloor(g, w, 6, 2, 6, 2);
  carveFloor(g, w, 6, 8, 6, 8);
  return landmark({
    id: 'lm_foreman_gantry', name: "Foreman's Gantry", biome: 'foundry', wing: 'sanctum',
    w, h, grid: g,
    containers: [{ x: 3, y: 5, kind: 'chest' }, { x: 9, y: 5, kind: 'crate' }],
  });
}

// ---- Conservatory ----
function consAtrium() {
  const w = 13, h = 11;
  const g = rectRoom(w, h);
  carveWater(g, w, 5, 4, 7, 6);
  return landmark({
    id: 'lm_shattered_atrium', name: 'Shattered Atrium', biome: 'conservatory', wing: 'outer',
    w, h, grid: g,
  });
}

function consSeedVault() {
  const w = 10, h = 10;
  const g = rectRoom(w, h);
  carveWall(g, w, 3, 3, 3, 3);
  carveWall(g, w, 6, 3, 6, 3);
  carveWall(g, w, 3, 6, 3, 6);
  carveWall(g, w, 6, 6, 6, 6);
  return landmark({
    id: 'lm_seed_vault', name: 'Seed Vault', biome: 'conservatory', wing: 'outer',
    w, h, grid: g, weaponEligible: true,
    containers: [
      { x: 2, y: 2, kind: 'crate' }, { x: 7, y: 2, kind: 'crate' },
      { x: 4, y: 5, kind: 'chest' },
    ],
  });
}

function consPlanter() {
  const w = 12, h = 11;
  const g = rectRoom(w, h);
  carveWater(g, w, 2, 2, 4, 3);
  carveWater(g, w, 7, 2, 9, 3);
  carveWater(g, w, 2, 7, 4, 8);
  carveWater(g, w, 7, 7, 9, 8);
  return landmark({
    id: 'lm_planter_lab', name: 'Overgrown Planter Lab', biome: 'conservatory', wing: 'inner',
    w, h, grid: g,
  });
}

function consSporeNursery() {
  const w = 11, h = 11;
  const g = rectRoom(w, h);
  carveWater(g, w, 4, 4, 6, 6);
  return landmark({
    id: 'lm_spore_nursery', name: 'Spore Nursery', biome: 'conservatory', wing: 'inner',
    w, h, grid: g,
  });
}

function consIrrigation() {
  const w = 14, h = 9;
  const g = rectRoom(w, h);
  carveWater(g, w, 2, 4, 11, 4);
  return landmark({
    id: 'lm_irrigation_hall', name: 'Irrigation Hall', biome: 'conservatory', wing: 'inner',
    w, h, grid: g, weaponEligible: true,
  });
}

function consBlightDome() {
  const w = 13, h = 13;
  const g = rectRoom(w, h);
  carveWater(g, w, 5, 5, 7, 7);
  carveWall(g, w, 3, 3, 3, 3);
  carveWall(g, w, 9, 3, 9, 3);
  carveWall(g, w, 3, 9, 3, 9);
  carveWall(g, w, 9, 9, 9, 9);
  return landmark({
    id: 'lm_blight_heart_dome', name: 'Blight Heart Dome', biome: 'conservatory', wing: 'sanctum',
    w, h, grid: g,
  });
}

// ---- Catacombs ----
function catPilgrim() {
  const w = 9, h = 14;
  const g = rectRoom(w, h);
  carveWall(g, w, 2, 3, 3, 3);
  carveWall(g, w, 5, 6, 6, 6);
  carveWall(g, w, 2, 9, 3, 9);
  return landmark({
    id: 'lm_pilgrim_stair', name: 'Pilgrim Stair', biome: 'catacombs', wing: 'outer',
    w, h, grid: g,
  });
}

function catOssuary() {
  const w = 11, h = 10;
  const g = rectRoom(w, h);
  carveWall(g, w, 2, 2, 2, 7);
  carveWall(g, w, 8, 2, 8, 7);
  return landmark({
    id: 'lm_ossuary', name: 'Ossuary', biome: 'catacombs', wing: 'outer',
    w, h, grid: g,
  });
}

function catReliquary() {
  const w = 11, h = 11;
  const g = rectRoom(w, h);
  carveWall(g, w, 5, 3, 5, 3);
  carveWall(g, w, 4, 5, 6, 5);
  carveWall(g, w, 5, 7, 5, 7);
  return landmark({
    id: 'lm_runic_reliquary', name: 'Runic Reliquary', biome: 'catacombs', wing: 'inner',
    w, h, grid: g, weaponEligible: true,
    containers: [{ x: 5, y: 4, kind: 'chest' }, { x: 2, y: 8, kind: 'crate' }],
  });
}

function catLavaBridge() {
  const w = 13, h = 9;
  const g = rectRoom(w, h);
  carveWater(g, w, 2, 2, 10, 2);
  carveWater(g, w, 2, 6, 10, 6);
  carveFloor(g, w, 2, 3, 10, 5);
  return landmark({
    id: 'lm_lava_bridge', name: 'Lava Fissure Bridge', biome: 'catacombs', wing: 'inner',
    w, h, grid: g,
  });
}

function catCultSanctum() {
  const w = 12, h = 11;
  const g = rectRoom(w, h);
  carveWall(g, w, 3, 3, 3, 3);
  carveWall(g, w, 8, 3, 8, 3);
  carveWall(g, w, 5, 5, 6, 6);
  return landmark({
    id: 'lm_cult_sanctum', name: 'Cult Sanctum', biome: 'catacombs', wing: 'inner',
    w, h, grid: g,
  });
}

function catThrone() {
  const w = 13, h = 13;
  const g = rectRoom(w, h);
  carveWall(g, w, 5, 3, 7, 4);
  carveWall(g, w, 6, 5, 6, 5);
  return landmark({
    id: 'lm_obsidian_throne', name: 'Obsidian Throne', biome: 'catacombs', wing: 'sanctum',
    w, h, grid: g,
    containers: [{ x: 3, y: 10, kind: 'chest' }, { x: 9, y: 10, kind: 'crate' }],
  });
}

// ---- Observatory ----
function obsArrival() {
  const w = 13, h = 9;
  const g = rectRoom(w, h);
  carveWall(g, w, 3, 2, 3, 2);
  carveWall(g, w, 9, 2, 9, 2);
  return landmark({
    id: 'lm_arrival_gallery', name: 'Arrival Gallery', biome: 'observatory', wing: 'outer',
    w, h, grid: g, weaponEligible: true,
  });
}

function obsLens() {
  const w = 11, h = 10;
  const g = rectRoom(w, h);
  // Lens frame as corner pillars — keep cross sightlines open through center.
  carveWall(g, w, 3, 2, 3, 2);
  carveWall(g, w, 7, 2, 7, 2);
  carveWall(g, w, 3, 7, 3, 7);
  carveWall(g, w, 7, 7, 7, 7);
  return landmark({
    id: 'lm_lens_workshop', name: 'Lens Workshop', biome: 'observatory', wing: 'outer',
    w, h, grid: g,
  });
}

function obsOrrery() {
  const w = 13, h = 13;
  const g = rectRoom(w, h);
  carveWall(g, w, 4, 4, 8, 4);
  carveWall(g, w, 4, 8, 8, 8);
  carveWall(g, w, 4, 4, 4, 8);
  carveWall(g, w, 8, 4, 8, 8);
  carveFloor(g, w, 6, 4, 6, 4);
  carveFloor(g, w, 6, 8, 6, 8);
  carveFloor(g, w, 4, 6, 4, 6);
  carveFloor(g, w, 8, 6, 8, 6);
  return landmark({
    id: 'lm_orrery_chamber', name: 'Orrery Chamber', biome: 'observatory', wing: 'inner',
    w, h, grid: g,
  });
}

function obsStarMap() {
  const w = 14, h = 10;
  const g = rectRoom(w, h);
  for (const [x, y] of [[3, 3], [6, 2], [10, 3], [4, 6], [9, 7]]) carveWall(g, w, x, y, x, y);
  return landmark({
    id: 'lm_star_map_hall', name: 'Star-Map Hall', biome: 'observatory', wing: 'inner',
    w, h, grid: g, weaponEligible: true,
  });
}

function obsArchive() {
  const w = 12, h = 11;
  const g = rectRoom(w, h);
  carveWall(g, w, 2, 2, 2, 8);
  carveWall(g, w, 9, 2, 9, 8);
  carveFloor(g, w, 2, 5, 2, 5);
  carveFloor(g, w, 9, 5, 9, 5);
  return landmark({
    id: 'lm_fractured_archive', name: 'Fractured Archive', biome: 'observatory', wing: 'inner',
    w, h, grid: g,
    containers: [
      { x: 4, y: 2, kind: 'crate' }, { x: 7, y: 2, kind: 'crate' },
      { x: 5, y: 8, kind: 'chest' },
    ],
  });
}

function obsArchonSanctum() {
  const w = 13, h = 13;
  const g = rectRoom(w, h);
  carveWall(g, w, 3, 3, 3, 3);
  carveWall(g, w, 9, 3, 9, 3);
  carveWall(g, w, 3, 9, 3, 9);
  carveWall(g, w, 9, 9, 9, 9);
  carveWater(g, w, 5, 5, 7, 7);
  carveFloor(g, w, 6, 6, 6, 6);
  return landmark({
    id: 'lm_archon_sanctum', name: 'Archon Sanctum', biome: 'observatory', wing: 'sanctum',
    w, h, grid: g,
  });
}

export const LANDMARK_TEMPLATES_RAW = [
  foundryLoadingDock(),
  foundryBoilerRoom(),
  foundryConveyor(),
  foundrySlagPour(),
  foundryAutomatonBay(),
  foundryGantry(),
  consAtrium(),
  consSeedVault(),
  consPlanter(),
  consSporeNursery(),
  consIrrigation(),
  consBlightDome(),
  catPilgrim(),
  catOssuary(),
  catReliquary(),
  catLavaBridge(),
  catCultSanctum(),
  catThrone(),
  obsArrival(),
  obsLens(),
  obsOrrery(),
  obsStarMap(),
  obsArchive(),
  obsArchonSanctum(),
];

/** Landmark defs for a biome (canonical id). */
export function landmarksForBiome(biomeId) {
  return LANDMARK_TEMPLATES_RAW.filter((t) => t.biome === biomeId || (t.biomeWeights?.[biomeId] ?? 0) > 0);
}
