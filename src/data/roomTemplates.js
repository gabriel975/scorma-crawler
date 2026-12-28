// @ts-check
import { LANDMARK_TEMPLATES_RAW } from './landmarks.js';
/**
 * Hand-authored ROOM TEMPLATE library for the rooms-default dungeon generator.
 *
 * PRESET_TO_ROOM_TYPE — how editor preset rooms map into this stamp pipeline:
 *   1. If a preset already has a `roomType` field, use it as-is.
 *   2. Else infer from name keywords (case-insensitive):
 *        spawn / entrance          → spawn
 *        waypoint / extract / lift → waypoint
 *        hatch                     → hatch
 *        vault / locked            → vault
 *        breach / break-in         → breach
 *        boss / arena              → boss
 *        ammo / depot              → ammo_depot
 *        collapsed / shaft         → collapsed_shaft
 *        foreman / office          → foreman_office
 *        nest                      → nest_chamber
 *        glow / grotto / mushroom  → glowshroom_grotto
 *        armory / armoury          → overgrown_armory (Roots only; else weapon-eligible normal)
 *        heart / tree              → heart_tree
 *        crypt / candle            → crypt_candles
 *        offering / altar          → offering_altar
 *        reliquary / relic         → reliquary
 *        power / switch / gen      → power_switch
 *        seal / plate              → seal_plate
 *        plaque / order            → plaque
 *        (no match)                → normal
 *   3. Editor presets merge into the same stamp pipeline as ROOM_TEMPLATES
 *      (normalize → biome filter → rotate/flip variants → place).
 */

export const RT = { FLOOR: 0, WALL: 1, WATER: 2, EMPTY: 255 };

// Canonical biomes + legacy aliases (mines/roots/tombs) for pickTemplate until PR4.
const ALL_BIOMES = {
  foundry: 1, conservatory: 1, catacombs: 1, observatory: 1,
  mines: 1, roots: 1, tombs: 1,
};
const MINES = {
  foundry: 1, conservatory: 0, catacombs: 0, observatory: 0,
  mines: 1, roots: 0, tombs: 0,
};
const ROOTS = {
  foundry: 0, conservatory: 1, catacombs: 0, observatory: 0,
  mines: 0, roots: 1, tombs: 0,
};
const TOMBS = {
  foundry: 0, conservatory: 0, catacombs: 1, observatory: 0,
  mines: 0, roots: 0, tombs: 1,
};
const OBSERVATORY = {
  foundry: 0, conservatory: 0, catacombs: 0, observatory: 1,
  mines: 0, roots: 0, tombs: 0,
};

// ---------------------------------------------------------------------------
// Grid builders
// ---------------------------------------------------------------------------

/** Flat WALL-filled rect; interior carved to FLOOR. */
export function rectRoom(w, h) {
  const grid = new Array(w * h).fill(RT.WALL);
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) grid[y * w + x] = RT.FLOOR;
  return grid;
}

/** Carve a floor rectangle (inclusive bounds) inside an existing flat grid. */
export function carveFloor(grid, w, x0, y0, x1, y1) {
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      if (x < 0 || y < 0 || x >= w) continue;
      grid[y * w + x] = RT.FLOOR;
    }
  return grid;
}

/** Paint WALL on a rectangle (inclusive). */
export function carveWall(grid, w, x0, y0, x1, y1) {
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      if (x < 0 || y < 0 || x >= w) continue;
      grid[y * w + x] = RT.WALL;
    }
  return grid;
}

/** Paint WATER on a rectangle (inclusive). */
export function carveWater(grid, w, x0, y0, x1, y1) {
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      if (x < 0 || y < 0 || x >= w) continue;
      grid[y * w + x] = RT.WATER;
    }
  return grid;
}

/**
 * Mark cells outside the solid footprint as EMPTY (for irregular rooms).
 * `inside(x,y)` returns true for cells that belong to the room (wall or floor).
 */
export function maskEmpty(grid, w, h, inside) {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!inside(x, y)) grid[y * w + x] = RT.EMPTY;
    }
  return grid;
}

/**
 * Ensure continuous outer walls on the solid footprint; door cells stay FLOOR.
 * Call after shaping an irregular room so every perimeter solid edge is WALL
 * except the listed doorway tiles.
 */
export function sealPerimeter(grid, w, h, doors = []) {
  const doorSet = new Set(doors.map((d) => `${d.x},${d.y}`));
  const solid = (x, y) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return false;
    const t = grid[y * w + x];
    return t !== RT.EMPTY;
  };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!solid(x, y)) continue;
      if (doorSet.has(`${x},${y}`)) {
        grid[y * w + x] = RT.FLOOR;
        continue;
      }
      const edge =
        !solid(x - 1, y) || !solid(x + 1, y) || !solid(x, y - 1) || !solid(x, y + 1);
      if (edge) grid[y * w + x] = RT.WALL;
    }
  return grid;
}

/** Place a doorway on the perimeter: tile becomes FLOOR and a door record is returned. */
export function addDoor(grid, w, x, y, dir) {
  grid[y * w + x] = RT.FLOOR;
  return { x, y, dir };
}

/**
 * L-shaped footprint inside a bounding box.
 * `thick` is arm width in tiles including walls (min 4).
 * Orientation: missing corner is bottom-right by default; rotate via allowRotate.
 */
export function lShapeRoom(bw, bh, thick = 5) {
  const t = Math.max(4, Math.min(thick, Math.min(bw, bh) - 1));
  const grid = new Array(bw * bh).fill(RT.EMPTY);
  // Vertical arm (left)
  for (let y = 0; y < bh; y++)
    for (let x = 0; x < t; x++) grid[y * bw + x] = RT.WALL;
  // Horizontal arm (top)
  for (let y = 0; y < t; y++)
    for (let x = 0; x < bw; x++) grid[y * bw + x] = RT.WALL;
  carveFloor(grid, bw, 1, 1, t - 2, bh - 2);
  carveFloor(grid, bw, 1, 1, bw - 2, t - 2);
  return grid;
}

/**
 * T-shaped footprint: crossbar across the top, stem down the center.
 */
export function tShapeRoom(bw, bh, barH = 5, stemW = 5) {
  const bar = Math.max(4, Math.min(barH, bh - 2));
  const stem = Math.max(4, Math.min(stemW, bw - 2));
  const sx = Math.floor((bw - stem) / 2);
  const grid = new Array(bw * bh).fill(RT.EMPTY);
  for (let y = 0; y < bar; y++)
    for (let x = 0; x < bw; x++) grid[y * bw + x] = RT.WALL;
  for (let y = 0; y < bh; y++)
    for (let x = sx; x < sx + stem; x++) grid[y * bw + x] = RT.WALL;
  carveFloor(grid, bw, 1, 1, bw - 2, bar - 2);
  carveFloor(grid, bw, sx + 1, 1, sx + stem - 2, bh - 2);
  return grid;
}

function emptySpots(extra = {}) {
  return {
    containers: [],
    quest: [],
    props: [],
    weaponEligible: false,
    spawns: [],
    ...extra,
  };
}

// ---------------------------------------------------------------------------
// Templates
// ---------------------------------------------------------------------------

const TEMPLATES_RAW = [
  // ===== normal rectangles =====
  // Note: intentionally no ≤5×5 / closet fillers — those read as dead-end 3×3 alcoves in raids.
  {
    id: 'normal_7x5',
    name: 'Side Hall',
    roomType: 'normal',
    w: 7, h: 5,
    grid: rectRoom(7, 5),
    doors: [
      { x: 3, y: 0, dir: 'n' },
      { x: 3, y: 4, dir: 's' },
      { x: 0, y: 2, dir: 'w' },
      { x: 6, y: 2, dir: 'e' },
    ],
    spots: emptySpots({
      containers: [{ x: 2, y: 2 }, { x: 4, y: 2 }],
      props: [{ x: 1, y: 1 }, { x: 5, y: 3 }],
      weaponEligible: true,
    }),
    biomeWeights: ALL_BIOMES,
    countMin: 0, countMax: 3,
    allowRotate: true, allowFlip: true,
    tags: ['filler'],
  },
  {
    id: 'normal_7x7',
    name: 'Square Room',
    roomType: 'normal',
    w: 7, h: 7,
    grid: rectRoom(7, 7),
    doors: [
      { x: 3, y: 0, dir: 'n' },
      { x: 3, y: 6, dir: 's' },
      { x: 0, y: 3, dir: 'w' },
      { x: 6, y: 3, dir: 'e' },
    ],
    spots: emptySpots({
      containers: [{ x: 2, y: 2 }, { x: 4, y: 4 }],
      props: [{ x: 1, y: 3 }, { x: 5, y: 3 }, { x: 3, y: 1 }],
      weaponEligible: true,
    }),
    biomeWeights: ALL_BIOMES,
    countMin: 0, countMax: 3,
    allowRotate: true, allowFlip: true,
    tags: ['filler'],
  },
  {
    id: 'normal_9x7',
    name: 'Wide Chamber',
    roomType: 'normal',
    w: 9, h: 7,
    grid: (() => {
      const g = rectRoom(9, 7);
      // central pillar
      g[3 * 9 + 4] = RT.WALL;
      return g;
    })(),
    doors: [
      { x: 4, y: 0, dir: 'n' },
      { x: 4, y: 6, dir: 's' },
      { x: 0, y: 3, dir: 'w' },
      { x: 8, y: 3, dir: 'e' },
    ],
    spots: emptySpots({
      containers: [{ x: 2, y: 2 }, { x: 6, y: 4 }],
      props: [{ x: 1, y: 1 }, { x: 7, y: 1 }, { x: 1, y: 5 }, { x: 7, y: 5 }],
      weaponEligible: true,
    }),
    biomeWeights: ALL_BIOMES,
    countMin: 0, countMax: 2,
    allowRotate: true, allowFlip: true,
    tags: ['filler'],
  },
  {
    id: 'normal_11x9',
    name: 'Grand Hall',
    roomType: 'normal',
    w: 11, h: 9,
    grid: (() => {
      const g = rectRoom(11, 9);
      // twin pillars
      g[3 * 11 + 3] = RT.WALL;
      g[3 * 11 + 7] = RT.WALL;
      g[5 * 11 + 3] = RT.WALL;
      g[5 * 11 + 7] = RT.WALL;
      return g;
    })(),
    doors: [
      { x: 5, y: 0, dir: 'n' },
      { x: 5, y: 8, dir: 's' },
      { x: 0, y: 4, dir: 'w' },
      { x: 10, y: 4, dir: 'e' },
    ],
    spots: emptySpots({
      containers: [{ x: 2, y: 2 }, { x: 8, y: 2 }, { x: 5, y: 6, kind: 'chest' }],
      props: [{ x: 1, y: 4 }, { x: 9, y: 4 }, { x: 5, y: 2 }],
      weaponEligible: true,
    }),
    biomeWeights: ALL_BIOMES,
    countMin: 0, countMax: 2,
    allowRotate: true, allowFlip: true,
    tags: ['filler', 'large'],
  },

  {
    id: 'normal_13x11',
    name: 'Great Gallery',
    roomType: 'normal',
    w: 13, h: 11,
    grid: (() => {
      const g = rectRoom(13, 11);
      g[4 * 13 + 4] = RT.WALL;
      g[4 * 13 + 8] = RT.WALL;
      g[6 * 13 + 4] = RT.WALL;
      g[6 * 13 + 8] = RT.WALL;
      return g;
    })(),
    doors: [
      { x: 6, y: 0, dir: 'n' },
      { x: 6, y: 10, dir: 's' },
      { x: 0, y: 5, dir: 'w' },
      { x: 12, y: 5, dir: 'e' },
    ],
    spots: emptySpots({
      containers: [{ x: 2, y: 2 }, { x: 10, y: 2 }, { x: 6, y: 8 }],
      props: [{ x: 1, y: 5 }, { x: 11, y: 5 }],
      weaponEligible: true,
    }),
    biomeWeights: ALL_BIOMES,
    countMin: 0, countMax: 2,
    allowRotate: true, allowFlip: true,
    tags: ['filler', 'large'],
  },
  {
    id: 'normal_16x12',
    name: 'Cathedral Hall',
    roomType: 'normal',
    w: 16, h: 12,
    grid: (() => {
      const g = rectRoom(16, 12);
      for (const [x, y] of [[4, 3], [4, 8], [11, 3], [11, 8], [8, 5]]) g[y * 16 + x] = RT.WALL;
      return g;
    })(),
    doors: [
      { x: 8, y: 0, dir: 'n' },
      { x: 8, y: 11, dir: 's' },
      { x: 0, y: 6, dir: 'w' },
      { x: 15, y: 6, dir: 'e' },
    ],
    spots: emptySpots({
      containers: [{ x: 2, y: 2 }, { x: 13, y: 2 }, { x: 2, y: 9 }, { x: 13, y: 9 }],
      props: [{ x: 8, y: 2 }, { x: 8, y: 9 }],
      weaponEligible: true,
    }),
    biomeWeights: ALL_BIOMES,
    countMin: 0, countMax: 1,
    allowRotate: true, allowFlip: false,
    tags: ['filler', 'large', 'hall'],
  },
  // ===== irregular normals =====
  {
    id: 'normal_l_bend',
    name: 'L Bend',
    roomType: 'normal',
    w: 9, h: 9,
    grid: (() => {
      const g = lShapeRoom(9, 9, 5);
      const doors = [
        { x: 2, y: 0, dir: 'n' },
        { x: 0, y: 6, dir: 'w' },
        { x: 8, y: 2, dir: 'e' },
      ];
      sealPerimeter(g, 9, 9, doors);
      return g;
    })(),
    doors: [
      { x: 2, y: 0, dir: 'n' },
      { x: 0, y: 6, dir: 'w' },
      { x: 8, y: 2, dir: 'e' },
    ],
    spots: emptySpots({
      containers: [{ x: 2, y: 2 }, { x: 6, y: 2 }],
      props: [{ x: 1, y: 7 }, { x: 2, y: 4 }],
      weaponEligible: false,
    }),
    biomeWeights: ALL_BIOMES,
    countMin: 0, countMax: 2,
    allowRotate: true, allowFlip: true,
    tags: ['irregular', 'L'],
  },
  {
    id: 'normal_t_junction',
    name: 'T Junction',
    roomType: 'normal',
    w: 11, h: 9,
    grid: (() => {
      const g = tShapeRoom(11, 9, 5, 5);
      const doors = [
        { x: 5, y: 0, dir: 'n' },
        { x: 0, y: 2, dir: 'w' },
        { x: 10, y: 2, dir: 'e' },
        { x: 5, y: 8, dir: 's' },
      ];
      sealPerimeter(g, 11, 9, doors);
      return g;
    })(),
    doors: [
      { x: 5, y: 0, dir: 'n' },
      { x: 0, y: 2, dir: 'w' },
      { x: 10, y: 2, dir: 'e' },
      { x: 5, y: 8, dir: 's' },
    ],
    spots: emptySpots({
      containers: [{ x: 2, y: 2 }, { x: 8, y: 2 }],
      props: [{ x: 5, y: 4 }, { x: 5, y: 6 }],
      weaponEligible: false,
    }),
    biomeWeights: ALL_BIOMES,
    countMin: 0, countMax: 2,
    allowRotate: true, allowFlip: true,
    tags: ['irregular', 'T'],
  },

  // ===== spawn / extract =====
  {
    id: 'spawn_edge_9x7',
    name: 'Edge Spawn',
    roomType: 'spawn',
    w: 9, h: 7,
    grid: rectRoom(9, 7),
    doors: [
      { x: 8, y: 3, dir: 'e' },
      { x: 4, y: 6, dir: 's' },
    ],
    spots: emptySpots({
      containers: [{ x: 1, y: 1, kind: 'crate' }],
      props: [{ x: 1, y: 5 }, { x: 7, y: 1 }],
      spawns: [
        { x: 3, y: 3 },
        { x: 4, y: 3 },
        { x: 5, y: 3 },
        { x: 4, y: 2 },
      ],
      weaponEligible: false,
    }),
    biomeWeights: ALL_BIOMES,
    countMin: 1, countMax: 1,
    allowRotate: true, allowFlip: false,
    tags: ['spawn', 'edge'],
  },
  {
    id: 'waypoint_extract',
    name: 'Waypoint Chamber',
    roomType: 'waypoint',
    w: 9, h: 9,
    grid: (() => {
      const g = rectRoom(9, 9);
      // open pad center
      carveFloor(g, 9, 3, 3, 5, 5);
      return g;
    })(),
    doors: [
      { x: 4, y: 0, dir: 'n' },
      { x: 4, y: 8, dir: 's' },
      { x: 0, y: 4, dir: 'w' },
      { x: 8, y: 4, dir: 'e' },
    ],
    spots: emptySpots({
      quest: [{ x: 4, y: 4, tag: 'waypoint' }],
      props: [{ x: 2, y: 2 }, { x: 6, y: 2 }, { x: 2, y: 6 }, { x: 6, y: 6 }],
      weaponEligible: false,
    }),
    biomeWeights: ALL_BIOMES,
    countMin: 1, countMax: 1,
    allowRotate: true, allowFlip: true,
    tags: ['extract', 'waypoint'],
  },
  {
    id: 'hatch_room',
    name: 'Hatch Shaft',
    roomType: 'hatch',
    w: 7, h: 7,
    grid: rectRoom(7, 7),
    doors: [
      { x: 3, y: 0, dir: 'n' },
      { x: 3, y: 6, dir: 's' },
      { x: 0, y: 3, dir: 'w' },
      { x: 6, y: 3, dir: 'e' },
    ],
    spots: emptySpots({
      quest: [{ x: 3, y: 3, tag: 'hatch' }],
      props: [{ x: 1, y: 1 }, { x: 5, y: 5 }],
      containers: [{ x: 5, y: 1, kind: 'crate' }],
      weaponEligible: false,
    }),
    biomeWeights: ALL_BIOMES,
    countMin: 0, countMax: 1,
    allowRotate: true, allowFlip: true,
    tags: ['extract', 'hatch'],
  },

  // ===== vault / breach / boss =====
  {
    id: 'vault_sealed',
    name: 'Sealed Vault',
    roomType: 'vault',
    w: 9, h: 7,
    grid: (() => {
      const g = rectRoom(9, 7);
      // inner vault floor feel — keep as FLOOR; gen stamps vault tiles later
      return g;
    })(),
    doors: [
      { x: 4, y: 0, dir: 'n' }, // single approach door (vault door stamped by gen)
    ],
    spots: emptySpots({
      containers: [
        { x: 2, y: 3, kind: 'chest' },
        { x: 4, y: 3, kind: 'chest' },
        { x: 6, y: 3, kind: 'chest' },
      ],
      props: [{ x: 1, y: 1 }, { x: 7, y: 1 }],
      weaponEligible: true,
    }),
    biomeWeights: ALL_BIOMES,
    countMin: 0, countMax: 2,
    allowRotate: true, allowFlip: true,
    tags: ['vault', 'loot'],
  },
  {
    id: 'keyed_armory',
    name: 'Armory',
    roomType: 'armory',
    w: 9, h: 7,
    grid: rectRoom(9, 7),
    doors: [
      { x: 4, y: 0, dir: 'n' }, // single approach door (keyed door stamped by gen)
    ],
    spots: emptySpots({
      containers: [
        { x: 2, y: 3, kind: 'chest' },
        { x: 4, y: 3, kind: 'weapon' },
        { x: 6, y: 3, kind: 'chest' },
      ],
      props: [{ x: 1, y: 1 }, { x: 7, y: 1 }],
      weaponEligible: true,
    }),
    biomeWeights: ALL_BIOMES,
    countMin: 0, countMax: 1,
    allowRotate: true, allowFlip: true,
    tags: ['armory', 'loot', 'keyed'],
  },
  {
    id: 'keyed_arcane_shrine',
    name: 'Arcane Shrine',
    roomType: 'arcane_shrine',
    w: 9, h: 7,
    grid: rectRoom(9, 7),
    doors: [
      { x: 4, y: 0, dir: 'n' },
    ],
    spots: emptySpots({
      containers: [
        { x: 3, y: 3, kind: 'chest' },
        { x: 5, y: 3, kind: 'chest' },
        { x: 4, y: 4, kind: 'chest' },
      ],
      props: [{ x: 1, y: 5 }, { x: 7, y: 5 }],
      weaponEligible: false,
    }),
    biomeWeights: ALL_BIOMES,
    countMin: 0, countMax: 1,
    allowRotate: true, allowFlip: true,
    tags: ['arcane', 'loot', 'keyed'],
  },
  {
    id: 'keyed_supply_locker',
    name: 'Supply Locker',
    roomType: 'supply_locker',
    w: 7, h: 6,
    grid: rectRoom(7, 6),
    doors: [
      { x: 3, y: 0, dir: 'n' },
    ],
    spots: emptySpots({
      containers: [
        { x: 2, y: 3, kind: 'chest' },
        { x: 4, y: 3, kind: 'ammo' },
        { x: 3, y: 4, kind: 'crate' },
      ],
      props: [{ x: 1, y: 1 }, { x: 5, y: 1 }],
      weaponEligible: false,
    }),
    biomeWeights: ALL_BIOMES,
    countMin: 0, countMax: 1,
    allowRotate: true, allowFlip: true,
    tags: ['supply', 'loot', 'keyed'],
  },
  {
    id: 'breach_cache',
    name: 'Breach Cache',
    roomType: 'breach',
    w: 7, h: 6,
    grid: rectRoom(7, 6),
    doors: [
      { x: 3, y: 0, dir: 'n' },
      { x: 0, y: 3, dir: 'w' },
    ],
    spots: emptySpots({
      containers: [
        { x: 2, y: 2, kind: 'crate' },
        { x: 4, y: 3, kind: 'chest' },
      ],
      props: [{ x: 1, y: 4 }, { x: 5, y: 1 }],
      weaponEligible: false,
    }),
    biomeWeights: ALL_BIOMES,
    countMin: 0, countMax: 2,
    allowRotate: true, allowFlip: true,
    tags: ['breach'],
  },
  {
    id: 'boss_arena',
    name: 'Boss Arena',
    roomType: 'boss',
    w: 11, h: 11,
    grid: (() => {
      const g = rectRoom(11, 11);
      // corner cover pillars
      g[2 * 11 + 2] = RT.WALL;
      g[2 * 11 + 8] = RT.WALL;
      g[8 * 11 + 2] = RT.WALL;
      g[8 * 11 + 8] = RT.WALL;
      return g;
    })(),
    doors: [
      { x: 5, y: 0, dir: 'n' },
      { x: 5, y: 10, dir: 's' },
      { x: 0, y: 5, dir: 'w' },
      { x: 10, y: 5, dir: 'e' },
    ],
    spots: emptySpots({
      quest: [{ x: 5, y: 5, tag: 'boss' }],
      props: [{ x: 3, y: 3 }, { x: 7, y: 3 }, { x: 3, y: 7 }, { x: 7, y: 7 }],
      containers: [{ x: 5, y: 8, kind: 'chest' }],
      weaponEligible: false,
    }),
    // Standard arena for foundry/conservatory/catacombs — observatory uses boss_observatory_19.
    biomeWeights: {
      foundry: 1, conservatory: 1, catacombs: 1, observatory: 0,
      mines: 1, roots: 1, tombs: 1,
    },
    countMin: 0, countMax: 1,
    allowRotate: true, allowFlip: true,
    tags: ['boss', 'arena'],
  },
  // Observatory Archon arena — 19×19 playable sanctum (PR2 base; PR4 upgrades encounter).
  {
    id: 'boss_observatory_19',
    name: 'Archon Arena',
    roomType: 'boss',
    w: 19, h: 19,
    grid: (() => {
      const g = rectRoom(19, 19);
      // corner cover pillars — center clear for boss fight
      g[3 * 19 + 3] = RT.WALL;
      g[3 * 19 + 15] = RT.WALL;
      g[15 * 19 + 3] = RT.WALL;
      g[15 * 19 + 15] = RT.WALL;
      g[6 * 19 + 6] = RT.WALL;
      g[6 * 19 + 12] = RT.WALL;
      g[12 * 19 + 6] = RT.WALL;
      g[12 * 19 + 12] = RT.WALL;
      return g;
    })(),
    doors: [
      { x: 9, y: 0, dir: 'n' },
      { x: 9, y: 18, dir: 's' },
      { x: 0, y: 9, dir: 'w' },
      { x: 18, y: 9, dir: 'e' },
    ],
    spots: emptySpots({
      quest: [{ x: 9, y: 9, tag: 'boss' }],
      props: [{ x: 4, y: 4 }, { x: 14, y: 4 }, { x: 4, y: 14 }, { x: 14, y: 14 }],
      containers: [{ x: 9, y: 15, kind: 'chest' }],
      weaponEligible: false,
    }),
    biomeWeights: OBSERVATORY,
    countMin: 0, countMax: 1,
    allowRotate: true, allowFlip: false,
    tags: ['boss', 'arena', 'observatory'],
  },

  // ===== mines / foundry specials =====
  {
    id: 'ammo_depot',
    name: 'Ammo Depot',
    roomType: 'ammo_depot',
    w: 9, h: 7,
    grid: rectRoom(9, 7),
    doors: [
      { x: 4, y: 0, dir: 'n' },
      { x: 4, y: 6, dir: 's' },
      { x: 0, y: 3, dir: 'w' },
      { x: 8, y: 3, dir: 'e' },
    ],
    spots: emptySpots({
      containers: [
        { x: 2, y: 2, kind: 'crate' },
        { x: 4, y: 2, kind: 'crate' },
        { x: 6, y: 2, kind: 'crate' },
        { x: 3, y: 4, kind: 'chest' },
      ],
      props: [{ x: 1, y: 5 }, { x: 7, y: 5 }],
      weaponEligible: true,
    }),
    biomeWeights: MINES,
    countMin: 0, countMax: 1,
    allowRotate: true, allowFlip: true,
    tags: ['mines', 'special', 'loot'],
  },
  {
    id: 'collapsed_shaft',
    name: 'Collapsed Shaft',
    roomType: 'collapsed_shaft',
    w: 8, h: 9,
    grid: (() => {
      const g = rectRoom(8, 9);
      // rubble / blocked center band
      g[4 * 8 + 3] = RT.WALL;
      g[4 * 8 + 4] = RT.WALL;
      g[5 * 8 + 3] = RT.WALL;
      return g;
    })(),
    doors: [
      { x: 3, y: 0, dir: 'n' },
      { x: 4, y: 8, dir: 's' },
      { x: 0, y: 2, dir: 'w' },
    ],
    spots: emptySpots({
      containers: [{ x: 2, y: 2, kind: 'crate' }, { x: 5, y: 6, kind: 'crate' }],
      props: [{ x: 1, y: 7 }, { x: 6, y: 1 }, { x: 6, y: 7 }],
      quest: [{ x: 2, y: 6, tag: 'rubble' }],
      weaponEligible: false,
    }),
    biomeWeights: MINES,
    countMin: 0, countMax: 1,
    allowRotate: true, allowFlip: true,
    tags: ['mines', 'special', 'hazard'],
  },
  {
    id: 'foreman_office',
    name: 'Foreman Office',
    roomType: 'foreman_office',
    w: 9, h: 7,
    grid: (() => {
      const g = rectRoom(9, 7);
      // desk block
      g[3 * 9 + 4] = RT.WALL;
      g[3 * 9 + 5] = RT.WALL;
      return g;
    })(),
    doors: [
      { x: 4, y: 0, dir: 'n' },
      { x: 0, y: 3, dir: 'w' },
      { x: 8, y: 3, dir: 'e' },
    ],
    spots: emptySpots({
      containers: [{ x: 2, y: 2, kind: 'chest' }, { x: 6, y: 5, kind: 'crate' }],
      props: [
        { x: 1, y: 1, kind: 'bookshelf' },
        { x: 7, y: 1, kind: 'bookshelf' },
        { x: 3, y: 2, kind: 'desk' },
        { x: 6, y: 2, kind: 'desk' },
        { x: 4, y: 2, kind: 'papers' },
        { x: 5, y: 2, kind: 'office_lamp' },
        { x: 4, y: 4, kind: 'chair' },
        { x: 1, y: 5, kind: 'files' },
        { x: 7, y: 5, kind: 'files' },
      ],
      lights: [{ x: 3, y: 0 }, { x: 4, y: 0 }, { x: 5, y: 0 }],
      quest: [{ x: 4, y: 4, tag: 'desk' }],
      weaponEligible: true,
    }),
    biomeWeights: MINES,
    countMin: 0, countMax: 1,
    allowRotate: true, allowFlip: true,
    tags: ['mines', 'special'],
  },

  // ===== roots specials =====
  {
    id: 'nest_chamber',
    name: 'Nest Chamber',
    roomType: 'nest_chamber',
    w: 9, h: 9,
    grid: (() => {
      const g = rectRoom(9, 9);
      carveWater(g, 9, 3, 3, 5, 5);
      // walkable ring around pool
      g[4 * 9 + 4] = RT.WATER;
      return g;
    })(),
    doors: [
      { x: 4, y: 0, dir: 'n' },
      { x: 4, y: 8, dir: 's' },
      { x: 0, y: 4, dir: 'w' },
      { x: 8, y: 4, dir: 'e' },
    ],
    spots: emptySpots({
      containers: [{ x: 1, y: 1, kind: 'crate' }, { x: 7, y: 7, kind: 'crate' }],
      props: [{ x: 2, y: 2 }, { x: 6, y: 2 }, { x: 2, y: 6 }, { x: 6, y: 6 }],
      quest: [{ x: 1, y: 4, tag: 'nest' }],
      weaponEligible: false,
    }),
    biomeWeights: ROOTS,
    countMin: 0, countMax: 1,
    allowRotate: true, allowFlip: true,
    tags: ['roots', 'special', 'nest'],
  },
  {
    id: 'glowshroom_grotto',
    name: 'Glowshroom Grotto',
    roomType: 'glowshroom_grotto',
    w: 10, h: 8,
    grid: (() => {
      const g = rectRoom(10, 8);
      carveWater(g, 10, 2, 5, 3, 6);
      carveWater(g, 10, 7, 2, 8, 3);
      return g;
    })(),
    doors: [
      { x: 5, y: 0, dir: 'n' },
      { x: 5, y: 7, dir: 's' },
      { x: 0, y: 3, dir: 'w' },
      { x: 9, y: 4, dir: 'e' },
    ],
    spots: emptySpots({
      containers: [{ x: 4, y: 3, kind: 'chest' }],
      props: [
        { x: 1, y: 1 }, { x: 2, y: 2 }, { x: 6, y: 1 },
        { x: 8, y: 5 }, { x: 1, y: 6 },
      ],
      quest: [{ x: 5, y: 4, tag: 'glow' }],
      weaponEligible: false,
    }),
    biomeWeights: ROOTS,
    countMin: 0, countMax: 1,
    allowRotate: true, allowFlip: true,
    tags: ['roots', 'special', 'scenic'],
  },
  {
    id: 'overgrown_armory',
    name: 'Overgrown Armory',
    roomType: 'overgrown_armory',
    w: 9, h: 7,
    grid: rectRoom(9, 7),
    doors: [
      { x: 4, y: 0, dir: 'n' },
      { x: 4, y: 6, dir: 's' },
      { x: 0, y: 3, dir: 'w' },
      { x: 8, y: 3, dir: 'e' },
    ],
    spots: emptySpots({
      containers: [
        { x: 2, y: 2, kind: 'chest' },
        { x: 6, y: 2, kind: 'chest' },
        { x: 4, y: 4, kind: 'crate' },
      ],
      props: [{ x: 1, y: 5 }, { x: 7, y: 5 }, { x: 1, y: 1 }],
      weaponEligible: true,
    }),
    biomeWeights: ROOTS,
    countMin: 0, countMax: 1,
    allowRotate: true, allowFlip: true,
    tags: ['roots', 'special', 'armory', 'weapons'],
  },
  {
    id: 'heart_tree',
    name: 'Heart Tree',
    roomType: 'heart_tree',
    w: 11, h: 11,
    grid: (() => {
      const g = rectRoom(11, 11);
      // trunk / root mass in center
      carveWall(g, 11, 4, 4, 6, 6);
      g[5 * 11 + 5] = RT.WALL;
      // moist pools near roots
      carveWater(g, 11, 2, 7, 3, 8);
      carveWater(g, 11, 7, 2, 8, 3);
      return g;
    })(),
    doors: [
      { x: 5, y: 0, dir: 'n' },
      { x: 5, y: 10, dir: 's' },
      { x: 0, y: 5, dir: 'w' },
      { x: 10, y: 5, dir: 'e' },
    ],
    spots: emptySpots({
      quest: [{ x: 3, y: 5, tag: 'heart' }],
      containers: [{ x: 8, y: 8, kind: 'chest' }],
      props: [{ x: 1, y: 1 }, { x: 9, y: 1 }, { x: 1, y: 9 }, { x: 2, y: 3 }],
      weaponEligible: false,
    }),
    biomeWeights: ROOTS,
    countMin: 0, countMax: 1,
    allowRotate: true, allowFlip: true,
    tags: ['roots', 'special', 'landmark'],
  },

  // ===== tombs specials =====
  {
    id: 'crypt_candles',
    name: 'Crypt of Candles',
    roomType: 'crypt_candles',
    w: 9, h: 8,
    grid: rectRoom(9, 8),
    doors: [
      { x: 4, y: 0, dir: 'n' },
      { x: 4, y: 7, dir: 's' },
      { x: 0, y: 4, dir: 'w' },
      { x: 8, y: 4, dir: 'e' },
    ],
    spots: emptySpots({
      containers: [{ x: 2, y: 2, kind: 'chest' }, { x: 6, y: 5, kind: 'crate' }],
      props: [
        { x: 1, y: 1 }, { x: 3, y: 1 }, { x: 5, y: 1 }, { x: 7, y: 1 },
        { x: 1, y: 6 }, { x: 7, y: 6 },
      ],
      quest: [{ x: 4, y: 3, tag: 'candles' }],
      weaponEligible: false,
    }),
    biomeWeights: TOMBS,
    countMin: 0, countMax: 1,
    allowRotate: true, allowFlip: true,
    tags: ['tombs', 'special'],
  },
  {
    id: 'offering_altar',
    name: 'Offering Altar',
    roomType: 'offering_altar',
    w: 9, h: 9,
    grid: (() => {
      const g = rectRoom(9, 9);
      // altar plinth
      carveWall(g, 9, 3, 3, 5, 4);
      return g;
    })(),
    doors: [
      { x: 4, y: 0, dir: 'n' },
      { x: 4, y: 8, dir: 's' },
      { x: 0, y: 4, dir: 'w' },
      { x: 8, y: 4, dir: 'e' },
    ],
    spots: emptySpots({
      quest: [{ x: 4, y: 5, tag: 'altar' }],
      containers: [{ x: 1, y: 7, kind: 'chest' }],
      props: [{ x: 2, y: 2 }, { x: 6, y: 2 }, { x: 2, y: 7 }, { x: 6, y: 7 }],
      weaponEligible: false,
    }),
    biomeWeights: TOMBS,
    countMin: 0, countMax: 1,
    allowRotate: true, allowFlip: true,
    tags: ['tombs', 'special', 'ritual'],
  },
  {
    id: 'reliquary',
    name: 'Reliquary',
    roomType: 'reliquary',
    w: 8, h: 7,
    grid: rectRoom(8, 7),
    doors: [
      { x: 3, y: 0, dir: 'n' },
      { x: 0, y: 3, dir: 'w' },
      { x: 7, y: 3, dir: 'e' },
    ],
    spots: emptySpots({
      containers: [
        { x: 2, y: 2, kind: 'chest' },
        { x: 5, y: 2, kind: 'chest' },
        { x: 3, y: 4, kind: 'chest' },
      ],
      props: [{ x: 1, y: 5 }, { x: 6, y: 5 }],
      quest: [{ x: 4, y: 3, tag: 'relic' }],
      weaponEligible: true,
    }),
    biomeWeights: TOMBS,
    countMin: 0, countMax: 1,
    allowRotate: true, allowFlip: true,
    tags: ['tombs', 'special', 'loot'],
  },

  // ===== quest helpers =====
  {
    id: 'power_switch',
    name: 'Power Switch Room',
    roomType: 'power_switch',
    w: 7, h: 7,
    grid: (() => {
      const g = rectRoom(7, 7);
      // switch pedestal
      g[3 * 7 + 3] = RT.WALL;
      return g;
    })(),
    doors: [
      { x: 3, y: 0, dir: 'n' },
      { x: 3, y: 6, dir: 's' },
      { x: 0, y: 3, dir: 'w' },
      { x: 6, y: 3, dir: 'e' },
    ],
    spots: emptySpots({
      quest: [{ x: 3, y: 2, tag: 'power_switch' }],
      props: [{ x: 1, y: 1 }, { x: 5, y: 5 }],
      containers: [{ x: 5, y: 1, kind: 'crate' }],
      weaponEligible: false,
    }),
    biomeWeights: MINES,
    countMin: 0, countMax: 1,
    allowRotate: true, allowFlip: true,
    tags: ['mines', 'quest'],
  },
  {
    id: 'seal_plate',
    name: 'Seal Plate Chamber',
    roomType: 'seal_plate',
    w: 8, h: 8,
    grid: (() => {
      const g = rectRoom(8, 8);
      // plate floor area kept open
      return g;
    })(),
    doors: [
      { x: 3, y: 0, dir: 'n' },
      { x: 4, y: 7, dir: 's' },
      { x: 0, y: 4, dir: 'w' },
      { x: 7, y: 3, dir: 'e' },
    ],
    spots: emptySpots({
      quest: [{ x: 3, y: 3, tag: 'seal_plate' }, { x: 4, y: 4, tag: 'seal_plate' }],
      props: [{ x: 1, y: 1 }, { x: 6, y: 1 }, { x: 1, y: 6 }, { x: 6, y: 6 }],
      weaponEligible: false,
    }),
    biomeWeights: TOMBS,
    countMin: 0, countMax: 1,
    allowRotate: true, allowFlip: true,
    tags: ['tombs', 'quest'],
  },
  {
    id: 'plaque_order',
    name: 'Order Plaque Hall',
    roomType: 'plaque',
    w: 9, h: 6,
    grid: rectRoom(9, 6),
    doors: [
      { x: 0, y: 2, dir: 'w' },
      { x: 8, y: 3, dir: 'e' },
      { x: 4, y: 0, dir: 'n' },
    ],
    spots: emptySpots({
      quest: [{ x: 4, y: 2, tag: 'plaque' }],
      props: [{ x: 2, y: 1 }, { x: 6, y: 1 }, { x: 2, y: 4 }, { x: 6, y: 4 }],
      containers: [{ x: 7, y: 4, kind: 'crate' }],
      weaponEligible: false,
    }),
    biomeWeights: TOMBS,
    countMin: 0, countMax: 1,
    allowRotate: true, allowFlip: true,
    tags: ['tombs', 'quest', 'plaque'],
  },

  // ===== Observatory quest helpers (Phase 5 PR4) =====
  {
    id: 'orrery_dial',
    name: 'Orrery Dial Chamber',
    roomType: 'orrery_dial',
    w: 8, h: 8,
    grid: rectRoom(8, 8),
    doors: [
      { x: 3, y: 0, dir: 'n' },
      { x: 4, y: 7, dir: 's' },
      { x: 0, y: 4, dir: 'w' },
      { x: 7, y: 3, dir: 'e' },
    ],
    spots: emptySpots({
      quest: [{ x: 3, y: 3, tag: 'orrery_dial' }, { x: 4, y: 4, tag: 'orrery_dial' }],
      props: [{ x: 1, y: 1 }, { x: 6, y: 1 }, { x: 1, y: 6 }, { x: 6, y: 6 }],
      weaponEligible: false,
    }),
    biomeWeights: OBSERVATORY,
    countMin: 0, countMax: 1,
    allowRotate: true, allowFlip: true,
    tags: ['observatory', 'quest'],
  },
  {
    id: 'star_chart',
    name: 'Star Chart Hall',
    roomType: 'star_chart',
    w: 9, h: 6,
    grid: rectRoom(9, 6),
    doors: [
      { x: 0, y: 2, dir: 'w' },
      { x: 8, y: 3, dir: 'e' },
      { x: 4, y: 0, dir: 'n' },
    ],
    spots: emptySpots({
      quest: [{ x: 4, y: 2, tag: 'star_chart' }],
      props: [{ x: 2, y: 1 }, { x: 6, y: 1 }, { x: 2, y: 4 }, { x: 6, y: 4 }],
      containers: [{ x: 7, y: 4, kind: 'crate' }],
      weaponEligible: false,
    }),
    biomeWeights: OBSERVATORY,
    countMin: 0, countMax: 1,
    allowRotate: true, allowFlip: true,
    tags: ['observatory', 'quest', 'star_chart'],
  },
  {
    id: 'fractured_archive',
    name: 'Fractured Archive',
    roomType: 'fractured_archive',
    w: 10, h: 9,
    grid: rectRoom(10, 9),
    doors: [
      { x: 4, y: 0, dir: 'n' },
      { x: 5, y: 8, dir: 's' },
      { x: 0, y: 4, dir: 'w' },
      { x: 9, y: 4, dir: 'e' },
    ],
    spots: emptySpots({
      quest: [{ x: 5, y: 4, tag: 'archive_vault' }],
      containers: [{ x: 2, y: 2, kind: 'chest' }, { x: 7, y: 6, kind: 'crate' }],
      props: [{ x: 1, y: 1 }, { x: 8, y: 1 }, { x: 1, y: 7 }, { x: 8, y: 7 }],
      weaponEligible: true,
    }),
    biomeWeights: OBSERVATORY,
    countMin: 0, countMax: 1,
    allowRotate: true, allowFlip: true,
    tags: ['observatory', 'special', 'loot'],
  },
];

// Apply door FLOOR tiles onto every template grid at build time.
for (const t of TEMPLATES_RAW) {
  for (const d of t.doors || []) {
    if (d.x >= 0 && d.y >= 0 && d.x < t.w && d.y < t.h) {
      const i = d.y * t.w + d.x;
      if (t.grid[i] !== RT.EMPTY) t.grid[i] = RT.FLOOR;
    }
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Normalize a template (or editor preset) into the stamp-pipeline shape.
 * Fills defaults; coerces grid to a flat number[]; ensures spots object.
 */
export function normalizeTemplate(t) {
  if (!t) return null;
  const w = t.w | 0;
  const h = t.h | 0;
  let grid = t.grid;
  if (Array.isArray(grid) && grid.length && Array.isArray(grid[0])) {
    // 2D → flat
    const flat = [];
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) flat.push(grid[y][x]);
    grid = flat;
  } else if (grid instanceof Uint8Array) {
    grid = Array.from(grid);
  } else if (!Array.isArray(grid)) {
    grid = rectRoom(Math.max(3, w), Math.max(3, h));
  } else {
    grid = grid.slice();
  }

  const doors = (t.doors || []).map((d) => ({
    x: d.x | 0,
    y: d.y | 0,
    dir: d.dir || 'n',
  }));

  // Ensure door tiles are FLOOR on the perimeter.
  for (const d of doors) {
    if (d.x >= 0 && d.y >= 0 && d.x < w && d.y < h && grid[d.y * w + d.x] !== RT.EMPTY) {
      grid[d.y * w + d.x] = RT.FLOOR;
    }
  }

  const spotsIn = t.spots || {};
  const spots = {
    containers: (spotsIn.containers || t.containers || []).map((c) =>
      Array.isArray(c) ? { x: c[0], y: c[1] } : { ...c, x: c.x | 0, y: c.y | 0 },
    ),
    quest: (spotsIn.quest || []).map((q) =>
      Array.isArray(q) ? { x: q[0], y: q[1] } : { ...q, x: q.x | 0, y: q.y | 0 },
    ),
    props: (spotsIn.props || t.props || []).map((p) =>
      Array.isArray(p) ? { x: p[0], y: p[1] } : { ...p, x: p.x | 0, y: p.y | 0 },
    ),
    spawns: (spotsIn.spawns || t.spawns || []).map((s) =>
      Array.isArray(s) ? { x: s[0], y: s[1] } : { x: s.x | 0, y: s.y | 0 },
    ),
    lights: (spotsIn.lights || []).map((p) =>
      Array.isArray(p) ? { x: p[0], y: p[1] } : { x: p.x | 0, y: p.y | 0 },
    ),
    weaponEligible: !!(spotsIn.weaponEligible ?? t.weaponEligible),
  };

  const exits = (t.exits || []).map((e) => ({
    x: (e.x ?? e[0]) | 0,
    y: (e.y ?? e[1]) | 0,
    type: e.type || 'exit_small',
  }));

  return {
    id: t.id || t.name || 'unnamed',
    name: t.name || t.id || 'unnamed',
    roomType: t.roomType || 'normal',
    w, h, grid, doors, spots,
    exits,
    // Preserve editor top-level marker lists (also mirrored into spots above).
    containers: (t.containers || []).map((c) => (
      Array.isArray(c) ? { x: c[0] | 0, y: c[1] | 0 } : { ...c, x: c.x | 0, y: c.y | 0 }
    )),
    props: (t.props || []).map((p) => (
      Array.isArray(p) ? { x: p[0] | 0, y: p[1] | 0 } : { ...p, x: p.x | 0, y: p.y | 0 }
    )),
    enemies: (t.enemies || []).map((e) => (
      Array.isArray(e) ? { x: e[0] | 0, y: e[1] | 0 } : { ...e, x: e.x | 0, y: e.y | 0 }
    )),
    spawns: (t.spawns || []).map((s) => (
      Array.isArray(s) ? [s[0] | 0, s[1] | 0] : [s.x | 0, s.y | 0]
    )),
    biomeWeights: {
      foundry: t.biomeWeights?.foundry ?? t.biomeWeights?.mines ?? 1,
      conservatory: t.biomeWeights?.conservatory ?? t.biomeWeights?.roots ?? 1,
      catacombs: t.biomeWeights?.catacombs ?? t.biomeWeights?.tombs ?? 1,
      observatory: t.biomeWeights?.observatory ?? 0,
      // Legacy aliases until PR4 save migration.
      mines: t.biomeWeights?.mines ?? t.biomeWeights?.foundry ?? 1,
      roots: t.biomeWeights?.roots ?? t.biomeWeights?.conservatory ?? 1,
      tombs: t.biomeWeights?.tombs ?? t.biomeWeights?.catacombs ?? 1,
    },
    countMin: t.countMin ?? 0,
    countMax: t.countMax ?? 1,
    allowRotate: t.allowRotate !== false,
    allowFlip: t.allowFlip !== false,
    tags: Array.isArray(t.tags) ? t.tags.slice() : [],
    wing: t.wing || null,
    landmarkName: t.landmarkName || null,
    biome: t.biome || null,
  };
}

export const ROOM_TEMPLATES = [...TEMPLATES_RAW, ...LANDMARK_TEMPLATES_RAW].map((t) => normalizeTemplate(t));

/** Templates with positive weight for the given biome id. */
export function templatesForBiome(biomeId) {
  return ROOM_TEMPLATES.filter((t) => (t.biomeWeights?.[biomeId] ?? 0) > 0);
}

/** Templates matching a roomType string. */
export function templatesOfType(type) {
  return ROOM_TEMPLATES.filter((t) => t.roomType === type);
}
