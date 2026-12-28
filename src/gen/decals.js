// @ts-check
import { TILE_IDX } from './tileIndices.js';
import { isSolid, T } from './cave.js';
import { doorwayTileIndexForSlot } from './doorwayDecalArt.js';
import { DEPTH_DECALS } from '../scenes/raid/constants.js';
import { WORLD_ART_SCALE } from '../config.js';

/**
 * Room-type → floor motif / border trim style for the Decals layer.
 * Keep lightweight: static tiles, camera-culled by Phaser tilemap.
 */
const STYLE = {
  spawn: { border: TILE_IDX.DECAL_BORDER, corner: TILE_IDX.DECAL_CORNER, motif: TILE_IDX.DECAL_MOTIF_A, fillEvery: 0 },
  vault: { border: TILE_IDX.DECAL_GOLD, corner: TILE_IDX.DECAL_GOLD, motif: TILE_IDX.DECAL_GOLD, fillEvery: 4 },
  armory: { border: TILE_IDX.DECAL_HAZARD, corner: TILE_IDX.DECAL_HAZARD, motif: TILE_IDX.DECAL_HAZARD, fillEvery: 3 },
  overgrown_armory: { border: TILE_IDX.DECAL_HAZARD, corner: TILE_IDX.DECAL_ORGANIC, motif: TILE_IDX.DECAL_HAZARD, fillEvery: 3 },
  arcane_shrine: { border: TILE_IDX.DECAL_RUNE, corner: TILE_IDX.DECAL_RUNE, motif: TILE_IDX.DECAL_RUNE, fillEvery: 3 },
  reliquary: { border: TILE_IDX.DECAL_RUNE, corner: TILE_IDX.DECAL_GOLD, motif: TILE_IDX.DECAL_RUNE, fillEvery: 3 },
  crypt_candles: { border: TILE_IDX.DECAL_RUNE, corner: TILE_IDX.DECAL_RUNE, motif: TILE_IDX.DECAL_MOTIF_B, fillEvery: 4 },
  offering_altar: { border: TILE_IDX.DECAL_RUNE, corner: TILE_IDX.DECAL_RUNE, motif: TILE_IDX.DECAL_RING, fillEvery: 0 },
  glowshroom_grotto: { border: TILE_IDX.DECAL_ORGANIC, corner: TILE_IDX.DECAL_ORGANIC, motif: TILE_IDX.DECAL_ORGANIC, fillEvery: 3 },
  nest_chamber: { border: TILE_IDX.DECAL_ORGANIC, corner: TILE_IDX.DECAL_ORGANIC, motif: TILE_IDX.DECAL_ORGANIC, fillEvery: 4 },
  heart_tree: { border: TILE_IDX.DECAL_ORGANIC, corner: TILE_IDX.DECAL_ORGANIC, motif: TILE_IDX.DECAL_RING, fillEvery: 0 },
  boss: { border: TILE_IDX.DECAL_GOLD, corner: TILE_IDX.DECAL_GOLD, motif: TILE_IDX.DECAL_RING, fillEvery: 0, ring: true },
  supply_locker: { border: TILE_IDX.DECAL_GRATE, corner: TILE_IDX.DECAL_GRATE, motif: TILE_IDX.DECAL_GRATE, fillEvery: 2 },
  ammo_depot: { border: TILE_IDX.DECAL_GRATE, corner: TILE_IDX.DECAL_GRATE, motif: TILE_IDX.DECAL_GRATE, fillEvery: 2 },
  foreman_office: { border: TILE_IDX.DECAL_GRATE, corner: TILE_IDX.DECAL_BORDER, motif: TILE_IDX.DECAL_MOTIF_A, fillEvery: 4 },
  breach: { border: TILE_IDX.DECAL_HAZARD, corner: TILE_IDX.DECAL_HAZARD, motif: TILE_IDX.DECAL_HAZARD, fillEvery: 3 },
  waypoint: { border: TILE_IDX.DECAL_BORDER, corner: TILE_IDX.DECAL_CORNER, motif: TILE_IDX.DECAL_MOTIF_A, fillEvery: 0 },
  hatch: { border: TILE_IDX.DECAL_BORDER, corner: TILE_IDX.DECAL_CORNER, motif: TILE_IDX.DECAL_MOTIF_B, fillEvery: 0 },
  landmark: { border: TILE_IDX.DECAL_GOLD, corner: TILE_IDX.DECAL_CORNER, motif: TILE_IDX.DECAL_RING, fillEvery: 4 },
  normal: { border: TILE_IDX.DECAL_BORDER, corner: TILE_IDX.DECAL_CORNER, motif: TILE_IDX.DECAL_MOTIF_A, fillEvery: 0 },
};

/**
 * Resolve decal style for a placed room.
 * @param {string} type
 */
export function decalStyleForRoom(type) {
  if (!type) return STYLE.normal;
  if (STYLE[type]) return STYLE[type];
  // Keyed / landmark fallbacks
  if (/armory|forge|boiler/i.test(type)) return STYLE.armory;
  if (/shrine|reliquary|crypt|altar/i.test(type)) return STYLE.arcane_shrine;
  if (/grotto|nest|root|overgrown|spore|planter|irrigation|atrium|blight/i.test(type)) return STYLE.glowshroom_grotto;
  if (/vault|gantry|conveyor|boiler|loading|automaton|slag/i.test(type)) return STYLE.armory;
  if (/orrery|star|archive|lens|arrival|archon/i.test(type)) return STYLE.arcane_shrine;
  if (/ossuary|pilgrim|throne|lava|cult|runic/i.test(type)) return STYLE.reliquary;
  if (/vault/i.test(type)) return STYLE.vault;
  if (/boss|arena/i.test(type)) return STYLE.boss;
  if (/landmark/i.test(type)) return STYLE.landmark;
  return STYLE.normal;
}

/**
 * @param {Phaser.Tilemaps.TilemapLayer} layer
 * @param {number} x
 * @param {number} y
 * @param {number} idx
 * @param {Uint8Array|null} walkable
 * @param {number} w
 */
function putDecal(layer, x, y, idx, walkable, w) {
  if (walkable && !walkable[y * w + x]) return;
  layer.putTileAt(idx, x, y, false);
}

/** Doorway decal tile indices (shared across biomes). */
export const DOORWAY_DECAL_INDICES = [
  TILE_IDX.DECAL_DOORWAY_H0,
  TILE_IDX.DECAL_DOORWAY_H1,
  TILE_IDX.DECAL_DOORWAY_H_MID,
  TILE_IDX.DECAL_DOORWAY_V0,
  TILE_IDX.DECAL_DOORWAY_V1,
  TILE_IDX.DECAL_DOORWAY_V_MID,
  TILE_IDX.DECAL_DOORWAY_SINGLE,
];

/**
 * @param {number} wx
 * @param {number} wy
 * @param {string} dir
 * @param {{ x: number, y: number, w: number, h: number }} room
 * @returns {[number, number][]}
 */
export function doorwaySpanTiles(wx, wy, dir, room) {
  /** @type {[number, number][]} */
  const tiles = [[wx | 0, wy | 0]];
  const along = (dir === 'n' || dir === 's')
    ? [[1, 0], [-1, 0]]
  : [[0, 1], [0, -1]];
  const x0 = room.x | 0;
  const y0 = room.y | 0;
  const x1 = x0 + (room.w | 0) - 1;
  const y1 = y0 + (room.h | 0) - 1;
  for (const [dx, dy] of along) {
    const nx = wx + dx;
    const ny = wy + dy;
    if (nx >= x0 && nx <= x1 && ny >= y0 && ny <= y1) {
      tiles.push([nx, ny]);
      break;
    }
  }
  return tiles;
}

/**
 * @param {object} level
 * @returns {Set<number>}
 */
function openDoorwayTileKeys(level) {
  const w = level.w;
  const keys = new Set();
  for (const { tiles } of collectOpenDoorwaySpans(level)) {
    for (const [tx, ty] of tiles) keys.add(ty * w + tx);
  }
  return keys;
}

/**
 * @param {object} level
 * @returns {{ tiles: [number, number][], dir: string }[]}
 */
/**
 * @param {[number, number][]} tiles
 * @param {boolean} horizontal
 */
function spanRowColKeys(tiles, horizontal) {
  if (horizontal) return [...new Set(tiles.map((t) => t[1]))].sort((a, b) => a - b).join(',');
  return [...new Set(tiles.map((t) => t[0]))].sort((a, b) => a - b).join(',');
}

/**
 * Adjacent door records on the same room wall (non-overlapping spans).
 * @param {{ tiles: Map<string, [number, number]>, horizontal: boolean, roomId: string }} a
 * @param {{ tiles: Map<string, [number, number]>, horizontal: boolean, roomId: string }} b
 */
function adjacentDoorwaySpans(a, b) {
  if (a.horizontal !== b.horizontal) return false;
  if (a.roomId !== b.roomId) return false;
  const tilesA = [...a.tiles.values()];
  const tilesB = [...b.tiles.values()];
  if (spanRowColKeys(tilesA, a.horizontal) !== spanRowColKeys(tilesB, b.horizontal)) return false;
  if (a.horizontal) {
    const maxA = Math.max(...tilesA.map((t) => t[0]));
    const minA = Math.min(...tilesA.map((t) => t[0]));
    const maxB = Math.max(...tilesB.map((t) => t[0]));
    const minB = Math.min(...tilesB.map((t) => t[0]));
    return maxA + 1 >= minB && maxB + 1 >= minA;
  }
  const maxA = Math.max(...tilesA.map((t) => t[1]));
  const minA = Math.min(...tilesA.map((t) => t[1]));
  const maxB = Math.max(...tilesB.map((t) => t[1]));
  const minB = Math.min(...tilesB.map((t) => t[1]));
  return maxA + 1 >= minB && maxB + 1 >= minA;
}

/**
 * Merge doorway tile sets that overlap or sit collinear on the same room wall.
 * @param {{ tiles: [number, number][], dir: string, roomId?: string }[]} raw
 * @returns {{ tiles: [number, number][], horizontal: boolean }[]}
 */
export function mergeDoorwaySpans(raw) {
  /** @type {{ tiles: Map<string, [number, number]>, horizontal: boolean, roomId: string }[]} */
  const groups = [];
  const keyOf = ([x, y]) => `${x},${y}`;
  for (const span of raw) {
    const horizontal = span.dir === 'n' || span.dir === 's';
    const roomId = span.roomId || '';
    let group = null;
    for (const g of groups) {
      if (span.tiles.some((t) => g.tiles.has(keyOf(t)))) {
        group = g;
        break;
      }
    }
    if (!group) {
      group = { tiles: new Map(), horizontal, roomId };
      groups.push(group);
    }
    for (const t of span.tiles) group.tiles.set(keyOf(t), t);
    group.horizontal = horizontal;
    if (!group.roomId) group.roomId = roomId;
  }

  let changed = true;
  while (changed) {
    changed = false;
    outer: for (let i = 0; i < groups.length; i++) {
      for (let j = i + 1; j < groups.length; j++) {
        if (!adjacentDoorwaySpans(groups[i], groups[j])) continue;
        for (const [k, v] of groups[j].tiles) groups[i].tiles.set(k, v);
        groups.splice(j, 1);
        changed = true;
        break outer;
      }
    }
  }

  return groups.map((g) => {
    const tiles = [...g.tiles.values()];
    const horizontal = g.horizontal;
    tiles.sort((a, b) => (horizontal ? a[0] - b[0] : a[1] - b[1]));
    return { tiles, horizontal };
  });
}

/** @param {object} level @returns {{ tiles: [number, number][], dir: string, roomId: string }[]} */
export function collectOpenDoorwaySpansRaw(level) {
  const grid = level.grid;
  const w = level.w;
  const rooms = level.placedRooms || [];
  const seen = new Set();
  const raw = [];
  if (!grid || !rooms.length) return [];
  for (const room of rooms) {
    for (const d of room.doors || []) {
      const dir = d.dir || 'n';
      const tiles = doorwaySpanTiles(d.x, d.y, dir, room);
      const key = tiles.map(([tx, ty]) => `${tx},${ty}`).sort().join('|');
      if (seen.has(key)) continue;
      if (!tiles.every(([tx, ty]) => grid[ty * w + tx] === T.FLOOR)) continue;
      seen.add(key);
      raw.push({ tiles, dir, roomId: room.id || `${room.x},${room.y}` });
    }
  }
  return raw;
}

export function collectOpenDoorwaySpans(level) {
  return mergeDoorwaySpans(collectOpenDoorwaySpansRaw(level));
}

/**
 * @param {Phaser.Tilemaps.TilemapLayer} decals
 * @param {object} level
 * @param {Uint8Array} walkable
 * @param {number} w
 */
function stampOpenDoorwayDecals(decals, level, walkable, w) {
  const stampedTiles = new Set();
  for (const { tiles, horizontal } of collectOpenDoorwaySpans(level)) {
    for (let i = 0; i < tiles.length; i++) {
      const [tx, ty] = tiles[i];
      const key = ty * w + tx;
      if (stampedTiles.has(key)) continue;
      stampedTiles.add(key);
      const idx = doorwayTileIndexForSlot(i, tiles.length, horizontal);
      putDecal(decals, tx, ty, idx, walkable, w);
    }
  }
}

/**
 * Stamp room border trim + floor motifs onto the Decals layer.
 * @param {Phaser.Tilemaps.TilemapLayer} decals
 * @param {object} level — raid level with grid / placedRooms
 * @param {{ seed?: number }} [opts]
 */
export function stampRoomDecals(decals, level, opts = {}) {
  if (level.genMode && level.genMode !== 'rooms') return 0;
  const rooms = level.placedRooms || level.rooms?.list || [];
  const grid = level.grid;
  const w = level.w;
  const h = level.h;
  if (!rooms.length || !grid) return 0;

  const openDoorTiles = openDoorwayTileKeys(level);

  /** Floor-ish tiles that can show decals. */
  const walkable = new Uint8Array(w * h);
  for (let i = 0; i < grid.length; i++) {
    const t = grid[i];
    walkable[i] = (!isSolid(t) && t !== T.WATER) ? 1 : 0;
  }

  let stamped = 0;
  for (const room of rooms) {
    const type = room.roomType || room.type || 'normal';
    const style = decalStyleForRoom(type);
    const x0 = room.x | 0;
    const y0 = room.y | 0;
    const rw = room.w | 0;
    const rh = room.h | 0;
    if (rw < 3 || rh < 3) continue;
    const x1 = x0 + rw - 1;
    const y1 = y0 + rh - 1;

    const skipBorder = (x, y) => openDoorTiles.has(y * w + x);

    // Border ring (inner floor edge) — open doorways get a unified marker later.
    for (let x = x0; x <= x1; x++) {
      if (!skipBorder(x, y0)) putDecal(decals, x, y0, style.border, walkable, w);
      if (!skipBorder(x, y1)) putDecal(decals, x, y1, style.border, walkable, w);
      stamped += 2;
    }
    for (let y = y0 + 1; y < y1; y++) {
      if (!skipBorder(x0, y)) putDecal(decals, x0, y, style.border, walkable, w);
      if (!skipBorder(x1, y)) putDecal(decals, x1, y, style.border, walkable, w);
      stamped += 2;
    }
    // Corners reinforce
    if (!skipBorder(x0, y0)) putDecal(decals, x0, y0, style.corner, walkable, w);
    if (!skipBorder(x1, y0)) putDecal(decals, x1, y0, style.corner, walkable, w);
    if (!skipBorder(x0, y1)) putDecal(decals, x0, y1, style.corner, walkable, w);
    if (!skipBorder(x1, y1)) putDecal(decals, x1, y1, style.corner, walkable, w);

    // Sparse interior motifs
    if (style.fillEvery > 0) {
      for (let y = y0 + 2; y <= y1 - 2; y++) {
        for (let x = x0 + 2; x <= x1 - 2; x++) {
          if (((x + y * 3) % style.fillEvery) !== 0) continue;
          putDecal(decals, x, y, style.motif, walkable, w);
          stamped++;
        }
      }
    }

    // Boss / ceremonial ring around room center
    if (style.ring) {
      const cx = x0 + Math.floor(rw / 2);
      const cy = y0 + Math.floor(rh / 2);
      const rad = Math.max(2, Math.min(rw, rh) / 2 - 1);
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const dx = x - cx;
          const dy = y - cy;
          const d = Math.sqrt(dx * dx + dy * dy);
          if (Math.abs(d - rad) < 0.85) {
            putDecal(decals, x, y, TILE_IDX.DECAL_RING, walkable, w);
            stamped++;
          }
        }
      }
      putDecal(decals, cx, cy, TILE_IDX.DECAL_GOLD, walkable, w);
    } else if (type === 'spawn' || type === 'waypoint' || type === 'hatch') {
      const cx = x0 + Math.floor(rw / 2);
      const cy = y0 + Math.floor(rh / 2);
      putDecal(decals, cx, cy, style.motif, walkable, w);
      stamped++;
    }
  }

  stampOpenDoorwayDecals(decals, level, walkable, w);

  // Silence unused opts lint while allowing future seed-based variation.
  void opts;
  void h;
  return stamped;
}

/**
 * Create the Decals tilemap layer and stamp room motifs.
 * @param {any} _scene — RaidScene (unused; layer is created via map)
 * @param {any} map — Phaser Tilemap
 * @param {any} tiles — Phaser Tileset
 * @param {object} level
 */
export function buildDecalsLayer(_scene, map, tiles, level) {
  const decals = map.createBlankLayer('decals', tiles).setDepth(DEPTH_DECALS).setScale(WORLD_ART_SCALE);
  stampRoomDecals(decals, level);
  return decals;
}
