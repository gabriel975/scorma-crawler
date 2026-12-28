// @ts-check
/**
 * Deterministic rounded wall shapes for rooms-mode raids.
 * Collision occupancy matches the rendered silhouette.
 */
import { TILE } from '../config.js';

export const WALL_SAMPLE = 2;
export const WALL_MAX_RADIUS = 16;
export const WALL_NOISE_AMP = 2;
export const WALL_CHUNK_MAX = 1024;

const T = { FLOOR: 0, WALL: 1, WATER: 2, CRACK: 3, VAULT_DOOR: 4, VAULT_FLOOR: 5, RUBBLE: 6, PAD: 7 };

function isSolidTile(t) {
  return t === T.WALL || t === T.CRACK || t === T.VAULT_DOOR;
}

function isDoorTile(t) {
  return t === T.CRACK || t === T.VAULT_DOOR;
}

function hash2(seed, x, y) {
  let n = (seed | 0) ^ Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function smoothNoise(seed, x, y) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const n00 = hash2(seed, x0, y0);
  const n10 = hash2(seed, x0 + 1, y0);
  const n01 = hash2(seed, x0, y0 + 1);
  const n11 = hash2(seed, x0 + 1, y0 + 1);
  const a = n00 + (n10 - n00) * sx;
  const b = n01 + (n11 - n01) * sx;
  return a + (b - a) * sy;
}

function tileAt(grid, W, H, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= W || ty >= H) return T.WALL;
  return grid[ty * W + tx];
}

function runLength(grid, W, H, tx, ty, dx, dy) {
  let n = 0;
  let x = tx;
  let y = ty;
  while (isSolidTile(tileAt(grid, W, H, x, y)) && !isDoorTile(tileAt(grid, W, H, x, y))) {
    n++;
    x += dx;
    y += dy;
    if (n > 24) break;
  }
  return n;
}

/**
 * @param {object} opts
 * @param {Uint8Array|number[]} opts.grid
 * @param {number} opts.W
 * @param {number} opts.H
 * @param {number} opts.seed
 * @param {Array<[number, number]>} [opts.keepOpen]
 */
export function buildWallShape(opts) {
  const { grid, W, H, seed } = opts;
  const sample = WALL_SAMPLE;
  const sw = Math.ceil((W * TILE) / sample);
  const sh = Math.ceil((H * TILE) / sample);
  const occ = new Uint8Array(sw * sh);
  const locked = new Uint8Array(sw * sh); // 1 = force solid square, 2 = force open

  const sidx = (sx, sy) => sy * sw + sx;
  const inS = (sx, sy) => sx >= 0 && sy >= 0 && sx < sw && sy < sh;

  for (let ty = 0; ty < H; ty++) {
    for (let tx = 0; tx < W; tx++) {
      const t = tileAt(grid, W, H, tx, ty);
      const solid = isSolidTile(t);
      const door = isDoorTile(t);
      const x0 = Math.floor((tx * TILE) / sample);
      const y0 = Math.floor((ty * TILE) / sample);
      const x1 = Math.floor(((tx + 1) * TILE - 1) / sample);
      const y1 = Math.floor(((ty + 1) * TILE - 1) / sample);
      for (let sy = y0; sy <= y1; sy++) {
        for (let sx = x0; sx <= x1; sx++) {
          if (!inS(sx, sy)) continue;
          if (solid) occ[sidx(sx, sy)] = 1;
          if (door) locked[sidx(sx, sy)] = 1;
        }
      }
    }
  }

  for (const [tx, ty] of opts.keepOpen || []) {
    // Closed vault doors, cracks, and walls stay solid even if a caller lists them.
    if (isSolidTile(tileAt(grid, W, H, tx, ty))) continue;
    const x0 = Math.floor((tx * TILE) / sample);
    const y0 = Math.floor((ty * TILE) / sample);
    const x1 = Math.floor(((tx + 1) * TILE - 1) / sample);
    const y1 = Math.floor(((ty + 1) * TILE - 1) / sample);
    for (let sy = y0; sy <= y1; sy++) {
      for (let sx = x0; sx <= x1; sx++) {
        if (!inS(sx, sy)) continue;
        locked[sidx(sx, sy)] = 2;
        occ[sidx(sx, sy)] = 0;
      }
    }
  }

  const next = occ.slice();
  const stampQuarter = (cx, cy, rPx, dx, dy, fill) => {
    const r = Math.max(sample, rPx);
    const steps = Math.ceil(r / sample) + 1;
    for (let iy = 0; iy <= steps; iy++) {
      for (let ix = 0; ix <= steps; ix++) {
        const px = cx + dx * ix * sample;
        const py = cy + dy * iy * sample;
        const dist = Math.hypot(px - cx, py - cy);
        const sx = Math.floor(px / sample);
        const sy = Math.floor(py / sample);
        if (!inS(sx, sy) || locked[sidx(sx, sy)]) continue;
        if (fill) {
          if (dist <= r) next[sidx(sx, sy)] = 1;
        } else if (dist < r) {
          next[sidx(sx, sy)] = 0;
        }
      }
    }
  };

  for (let ty = 0; ty < H; ty++) {
    for (let tx = 0; tx < W; tx++) {
      if (!isSolidTile(tileAt(grid, W, H, tx, ty)) || isDoorTile(tileAt(grid, W, H, tx, ty))) continue;
      const n = !isSolidTile(tileAt(grid, W, H, tx, ty - 1));
      const s = !isSolidTile(tileAt(grid, W, H, tx, ty + 1));
      const w = !isSolidTile(tileAt(grid, W, H, tx - 1, ty));
      const e = !isSolidTile(tileAt(grid, W, H, tx + 1, ty));
      const corners = [
        { openA: n, openB: w, dx: 1, dy: 1, cx: tx * TILE, cy: ty * TILE, runA: runLength(grid, W, H, tx, ty, 1, 0) + runLength(grid, W, H, tx, ty, -1, 0) - 1, runB: runLength(grid, W, H, tx, ty, 0, 1) + runLength(grid, W, H, tx, ty, 0, -1) - 1 },
        { openA: n, openB: e, dx: -1, dy: 1, cx: (tx + 1) * TILE, cy: ty * TILE, runA: runLength(grid, W, H, tx, ty, 1, 0) + runLength(grid, W, H, tx, ty, -1, 0) - 1, runB: runLength(grid, W, H, tx, ty, 0, 1) + runLength(grid, W, H, tx, ty, 0, -1) - 1 },
        { openA: s, openB: w, dx: 1, dy: -1, cx: tx * TILE, cy: (ty + 1) * TILE, runA: runLength(grid, W, H, tx, ty, 1, 0) + runLength(grid, W, H, tx, ty, -1, 0) - 1, runB: runLength(grid, W, H, tx, ty, 0, 1) + runLength(grid, W, H, tx, ty, 0, -1) - 1 },
        { openA: s, openB: e, dx: -1, dy: -1, cx: (tx + 1) * TILE, cy: (ty + 1) * TILE, runA: runLength(grid, W, H, tx, ty, 1, 0) + runLength(grid, W, H, tx, ty, -1, 0) - 1, runB: runLength(grid, W, H, tx, ty, 0, 1) + runLength(grid, W, H, tx, ty, 0, -1) - 1 },
      ];
      for (const c of corners) {
        if (!(c.openA && c.openB)) continue;
        const span = Math.max(1, Math.min(c.runA, c.runB));
        const radius = Math.min(WALL_MAX_RADIUS, Math.max(4, Math.floor((span * TILE) / 2)));
        stampQuarter(c.cx, c.cy, radius, c.dx, c.dy, false);
      }
    }
  }

  // Concave floor corners: round by filling a smaller quarter so rooms feel natural.
  for (let ty = 0; ty < H; ty++) {
    for (let tx = 0; tx < W; tx++) {
      if (isSolidTile(tileAt(grid, W, H, tx, ty))) continue;
      const n = isSolidTile(tileAt(grid, W, H, tx, ty - 1));
      const s = isSolidTile(tileAt(grid, W, H, tx, ty + 1));
      const w = isSolidTile(tileAt(grid, W, H, tx - 1, ty));
      const e = isSolidTile(tileAt(grid, W, H, tx + 1, ty));
      const fills = [
        n && w && { cx: tx * TILE, cy: ty * TILE, dx: 1, dy: 1 },
        n && e && { cx: (tx + 1) * TILE, cy: ty * TILE, dx: -1, dy: 1 },
        s && w && { cx: tx * TILE, cy: (ty + 1) * TILE, dx: 1, dy: -1 },
        s && e && { cx: (tx + 1) * TILE, cy: (ty + 1) * TILE, dx: -1, dy: -1 },
      ];
      for (const f of fills) {
        if (!f) continue;
        stampQuarter(f.cx, f.cy, Math.min(10, WALL_MAX_RADIUS), f.dx, f.dy, true);
      }
    }
  }

  occ.set(next);

  // Smooth edge noise, up to ~2 px, never closing locked openings.
  const noisy = occ.slice();
  const noiseSeed = (seed | 0) ^ 0x9e3779b9;
  for (let sy = 1; sy < sh - 1; sy++) {
    for (let sx = 1; sx < sw - 1; sx++) {
      const i = sidx(sx, sy);
      if (locked[i]) continue;
      const here = occ[i];
      let edge = false;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (occ[sidx(sx + dx, sy + dy)] !== here) {
          edge = true;
          break;
        }
      }
      if (!edge) continue;
      const n = smoothNoise(noiseSeed, sx / 6, sy / 6) * 2 - 1; // -1..1
      const shift = n * WALL_NOISE_AMP;
      if (here && shift < -0.6) noisy[i] = 0;
      else if (!here && shift > 0.6) {
        // Only grow into floor next to a wall, never into locked openings.
        let nearWall = false;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
          if (occ[sidx(sx + dx, sy + dy)]) {
            nearWall = true;
            break;
          }
        }
        if (nearWall) noisy[i] = 1;
      }
    }
  }
  occ.set(noisy);

  // Keep original walkable tile centers passable for a player-sized circle.
  for (let ty = 0; ty < H; ty++) {
    for (let tx = 0; tx < W; tx++) {
      if (isSolidTile(tileAt(grid, W, H, tx, ty))) continue;
      const cx = tx * TILE + TILE / 2;
      const cy = ty * TILE + TILE / 2;
      if (!circleHitsOcc(occ, sw, sh, sample, cx, cy, 5)) continue;
      const rad = 6;
      const x0 = Math.floor((cx - rad) / sample);
      const y0 = Math.floor((cy - rad) / sample);
      const x1 = Math.floor((cx + rad) / sample);
      const y1 = Math.floor((cy + rad) / sample);
      for (let sy = y0; sy <= y1; sy++) {
        for (let sx = x0; sx <= x1; sx++) {
          if (!inS(sx, sy) || locked[sidx(sx, sy)] === 1) continue;
          const px = sx * sample + sample / 2;
          const py = sy * sample + sample / 2;
          if (Math.hypot(px - cx, py - cy) <= rad) occ[sidx(sx, sy)] = 0;
        }
      }
    }
  }

  return {
    sample,
    sw,
    sh,
    occ,
    W,
    H,
    seed: seed | 0,
    occupied(x, y) {
      if (x < 0 || y < 0 || x >= W * TILE || y >= H * TILE) return true;
      const sx = Math.floor(x / sample);
      const sy = Math.floor(y / sample);
      if (!inS(sx, sy)) return true;
      return occ[sidx(sx, sy)] === 1;
    },
    circleHits(x, y, r) {
      return circleHitsOcc(occ, sw, sh, sample, x, y, r);
    },
  };
}

function circleHitsOcc(occ, sw, sh, sample, x, y, r) {
  const r2 = r * r;
  const x0 = Math.floor((x - r) / sample);
  const y0 = Math.floor((y - r) / sample);
  const x1 = Math.floor((x + r) / sample);
  const y1 = Math.floor((y + r) / sample);
  for (let sy = y0; sy <= y1; sy++) {
    for (let sx = x0; sx <= x1; sx++) {
      if (sx < 0 || sy < 0 || sx >= sw || sy >= sh) {
        const px = sx * sample + sample / 2;
        const py = sy * sample + sample / 2;
        if ((px - x) ** 2 + (py - y) ** 2 <= r2) return true;
        continue;
      }
      if (!occ[sy * sw + sx]) continue;
      const px = sx * sample + sample / 2;
      const py = sy * sample + sample / 2;
      const dx = px - x;
      const dy = py - y;
      if (dx * dx + dy * dy <= r2) return true;
    }
  }
  return false;
}

/** @returns {boolean} */
function pathHitsWall(shape, x0, y0, x1, y1, r) {
  const dist = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.max(1, Math.ceil(dist / 2));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (shape.circleHits(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, r)) return true;
  }
  return false;
}

/**
 * Slide a circle out of walls using the previous position.
 * @returns {{ x: number, y: number }}
 */
export function resolveCircleMove(shape, x, y, r, prevX, prevY) {
  if (!shape) return { x, y };
  if (!shape.circleHits(x, y, r) && !pathHitsWall(shape, prevX, prevY, x, y, r)) return { x, y };
  if (!shape.circleHits(x, prevY, r) && !pathHitsWall(shape, prevX, prevY, x, prevY, r)) return { x, y: prevY };
  if (!shape.circleHits(prevX, y, r) && !pathHitsWall(shape, prevX, prevY, prevX, y, r)) return { x: prevX, y };
  if (!shape.circleHits(prevX, prevY, r)) return { x: prevX, y: prevY };
  // Last resort: search a small ring for a free spot.
  for (let rad = 1; rad <= 10; rad++) {
    for (let a = 0; a < 12; a++) {
      const ang = (a / 12) * Math.PI * 2;
      const nx = prevX + Math.cos(ang) * rad;
      const ny = prevY + Math.sin(ang) * rad;
      if (!shape.circleHits(nx, ny, r)) return { x: nx, y: ny };
    }
  }
  return { x: prevX, y: prevY };
}

/**
 * Flood-fill walkable tile centers with a player radius. Used by tests.
 * @param {ReturnType<typeof buildWallShape>} shape
 * @param {Uint8Array|number[]} grid
 * @param {number} W
 * @param {number} H
 * @param {number} sx
 * @param {number} sy
 */
export function floodPassableCenters(shape, grid, W, H, sx, sy) {
  const seen = new Uint8Array(W * H);
  const stack = [[sx, sy]];
  const walk = (tx, ty) => {
    if (tx < 0 || ty < 0 || tx >= W || ty >= H) return false;
    if (isSolidTile(grid[ty * W + tx])) return false;
    return !shape.circleHits(tx * TILE + 8, ty * TILE + 8, 5);
  };
  if (!walk(sx, sy)) return seen;
  seen[sy * W + sx] = 1;
  while (stack.length) {
    const [x, y] = stack.pop();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const i = ny * W + nx;
      if (seen[i] || !walk(nx, ny)) continue;
      seen[i] = 1;
      stack.push([nx, ny]);
    }
  }
  return seen;
}

export function chunkRects(worldW, worldH, maxSize = WALL_CHUNK_MAX) {
  const out = [];
  for (let y = 0; y < worldH; y += maxSize) {
    for (let x = 0; x < worldW; x += maxSize) {
      out.push({
        x,
        y,
        w: Math.min(maxSize, worldW - x),
        h: Math.min(maxSize, worldH - y),
      });
    }
  }
  return out;
}
