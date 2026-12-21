// 3D Phase Step B — Pure dungeon grid → 3D instanced world layout & biome palette helpers.
// Zero WebGL/DOM dependency so Node unit tests can verify geometry counts and coordinates.

import { T, isSolid } from '../gen/cave.js';

export const WALL_HEIGHT = 2.4;
export const CEILING_HEIGHT = WALL_HEIGHT;
export const TILE_3D = 1;

/** Resolve normalized hex color strings for a biome palette (including Training Ground). */
export function resolveBiomeColors(biome) {
  const p = biome?.palette || {};
  const floorList = Array.isArray(p.floor) && p.floor.length ? p.floor : ['#4a4c50'];
  return {
    bg: p.bg || '#101214',
    floor: floorList[0],
    floorAlt: floorList[1] || floorList[0],
    wall: p.wall || '#6e7074',
    ceiling: p.wallTop || '#2a2c30',
    water: p.water || '#1a2830',
    accent: p.accent || '#c08a3a',
  };
}

/**
 * Extract floor, wall, and ceiling instance lists from a 2D level grid (`{ w, h, grid }`).
 * Only emits wall instances adjacent to at least one walkable tile to minimize overdraw & instances.
 */
export function buildWorldInstances(level) {
  const w = level?.w | 0;
  const h = level?.h | 0;
  const grid = level?.grid;
  const floors = [];
  const walls = [];
  const ceilings = [];
  if (w <= 0 || h <= 0 || !grid) {
    return { floors, walls, ceilings, width: w, height: h };
  }

  const at = (tx, ty) => {
    if (tx < 0 || ty < 0 || tx >= w || ty >= h) return T.WALL;
    return grid[ty * w + tx];
  };
  const touchesWalkable = (tx, ty) => (
    !isSolid(at(tx + 1, ty))
    || !isSolid(at(tx - 1, ty))
    || !isSolid(at(tx, ty + 1))
    || !isSolid(at(tx, ty - 1))
  );

  for (let ty = 0; ty < h; ty++) {
    for (let tx = 0; tx < w; tx++) {
      const tile = grid[ty * w + tx];
      const cx = tx + 0.5;
      const cz = ty + 0.5;
      if (isSolid(tile)) {
        if (touchesWalkable(tx, ty)) {
          walls.push({ tx, ty, x: cx, y: WALL_HEIGHT / 2, z: cz, tile });
        }
      } else {
        floors.push({ tx, ty, x: cx, y: 0, z: cz, tile });
        ceilings.push({ tx, ty, x: cx, y: CEILING_HEIGHT, z: cz, tile });
      }
    }
  }
  return { floors, walls, ceilings, width: w, height: h };
}

/** Compute fog near/far distances in 3D tile units for a quality config. */
export function computeFogRange(qualityConfig, visionMul = 1) {
  const drawDist = qualityConfig?.drawDistanceTiles ?? 24;
  const scale = (qualityConfig?.fogScale ?? 1) * Math.max(0.3, Number(visionMul) || 1);
  const far = Math.max(6, drawDist * scale);
  const near = Math.max(1, far * 0.25);
  return { near, far };
}

/** Per-biome ceiling heights (in 3D tiles) for stronger spatial identity. */
export function getCeilingHeightForBiome(biome) {
  const id = biome?.id || '';
  if (id === 'tombs') return 3.2;
  if (id === 'roots') return 2.9;
  if (id === 'mines') return 2.4;
  return WALL_HEIGHT;
}

/**
 * Build a lightweight elevation heightmap (`{ w, h, heights }`) for multi-height 3D rooms.
 * Elevated platforms/balconies are gently raised on open room centers without blocking doorways.
 */
export function buildElevationMap(level) {
  const w = level?.w | 0;
  const h = level?.h | 0;
  const grid = level?.grid;
  const heights = new Float32Array(Math.max(0, w * h));
  if (w <= 0 || h <= 0 || !grid) return { w, h, heights };

  const isOpen = (tx, ty) => {
    if (tx < 0 || ty < 0 || tx >= w || ty >= h) return false;
    return !isSolid(grid[ty * w + tx]);
  };

  for (let ty = 2; ty < h - 2; ty++) {
    for (let tx = 2; tx < w - 2; tx++) {
      if (!isOpen(tx, ty)) continue;
      // Only raise interior tiles far from immediate walls/doorways.
      const clearRing = isOpen(tx - 1, ty) && isOpen(tx + 1, ty) && isOpen(tx, ty - 1) && isOpen(tx, ty + 1);
      if (!clearRing) continue;
      heights[ty * w + tx] = 0;
    }
  }
  return { w, h, heights };
}
