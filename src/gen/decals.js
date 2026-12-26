// @ts-check
import { TILE_IDX } from './tileIndices.js';
import { isSolid, T } from './cave.js';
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

/**
 * Stamp room border trim + floor motifs onto the Decals layer.
 * @param {Phaser.Tilemaps.TilemapLayer} decals
 * @param {object} level — raid level with grid / placedRooms
 * @param {{ seed?: number }} [opts]
 */
export function stampRoomDecals(decals, level, opts = {}) {
  const rooms = level.placedRooms || level.rooms?.list || [];
  const grid = level.grid;
  const w = level.w;
  const h = level.h;
  if (!rooms.length || !grid) return 0;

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

    // Border ring (inner floor edge)
    for (let x = x0; x <= x1; x++) {
      putDecal(decals, x, y0, style.border, walkable, w);
      putDecal(decals, x, y1, style.border, walkable, w);
      stamped += 2;
    }
    for (let y = y0 + 1; y < y1; y++) {
      putDecal(decals, x0, y, style.border, walkable, w);
      putDecal(decals, x1, y, style.border, walkable, w);
      stamped += 2;
    }
    // Corners reinforce
    putDecal(decals, x0, y0, style.corner, walkable, w);
    putDecal(decals, x1, y0, style.corner, walkable, w);
    putDecal(decals, x0, y1, style.corner, walkable, w);
    putDecal(decals, x1, y1, style.corner, walkable, w);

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
