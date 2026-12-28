// @ts-check
/**
 * Rooms-mode prop clearance: keep props out of hallways, doorways, and the
 * tiles immediately beside doorways. Hallway loot containers are unaffected.
 */

const T = { FLOOR: 0, WALL: 1, WATER: 2, CRACK: 3, VAULT_DOOR: 4, VAULT_FLOOR: 5, RUBBLE: 6, PAD: 7 };

const NEIGH8 = [
  [1, 0], [-1, 0], [0, 1], [0, -1],
  [1, 1], [1, -1], [-1, 1], [-1, -1],
];

/**
 * @param {Uint8Array|number[]} grid
 * @param {number} W
 * @param {number} H
 * @param {Uint8Array} roomMask
 * @param {Set<string>} doorTiles
 */
export function buildPropForbidden(grid, W, H, roomMask, doorTiles) {
  const forbidden = new Set(doorTiles);
  for (const key of doorTiles) {
    const [x, y] = key.split(',').map(Number);
    for (const [dx, dy] of NEIGH8) {
      forbidden.add(`${x + dx},${y + dy}`);
    }
  }
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (!roomMask[y * W + x]) forbidden.add(`${x},${y}`);
    }
  }
  return forbidden;
}

function walkable(grid, W, H, x, y) {
  if (x < 0 || y < 0 || x >= W || y >= H) return false;
  const t = grid[y * W + x];
  return t === T.FLOOR || t === T.PAD || t === T.RUBBLE || t === T.VAULT_FLOOR;
}

/**
 * True when a prop may occupy this tile.
 * @param {number} x
 * @param {number} y
 * @param {Set<string>} forbidden
 * @param {Uint8Array} roomMask
 * @param {number} W
 */
export function propSpotAllowed(x, y, forbidden, roomMask, W) {
  if (!roomMask[y * W + x]) return false;
  return !forbidden.has(`${x},${y}`);
}

/**
 * Relocate or drop props that sit in hallways / doorways / beside doorways.
 * @param {Array<{x:number,y:number,kind?:string}>} props
 * @param {object} ctx
 */
export function clearPropsFromPassages(props, ctx) {
  const { grid, W, H, roomMask, doorTiles, occupied } = ctx;
  const forbidden = ctx.forbidden || buildPropForbidden(grid, W, H, roomMask, doorTiles);
  const taken = occupied || new Set(props.map((p) => `${p.x},${p.y}`));
  const out = [];
  for (const prop of props) {
    const key = `${prop.x},${prop.y}`;
    if (propSpotAllowed(prop.x, prop.y, forbidden, roomMask, W) && walkable(grid, W, H, prop.x, prop.y)) {
      out.push(prop);
      taken.add(key);
      continue;
    }
    taken.delete(key);
    const moved = findNearbyRoomSpot(prop.x, prop.y, {
      grid, W, H, roomMask, forbidden, taken,
    });
    if (moved) {
      out.push({ ...prop, x: moved[0], y: moved[1] });
      taken.add(`${moved[0]},${moved[1]}`);
    }
  }
  return out;
}

function findNearbyRoomSpot(x, y, ctx) {
  const { grid, W, H, roomMask, forbidden, taken } = ctx;
  for (let r = 1; r <= 8; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (!walkable(grid, W, H, nx, ny)) continue;
        if (!propSpotAllowed(nx, ny, forbidden, roomMask, W)) continue;
        if (taken.has(`${nx},${ny}`)) continue;
        return [nx, ny];
      }
    }
  }
  return null;
}

/**
 * Relocate cover / explosive biome props with the same passage rules.
 * @param {Array<{x:number,y:number}>} list
 */
export function clearInteractivesFromPassages(list, ctx) {
  return clearPropsFromPassages(list, ctx);
}
