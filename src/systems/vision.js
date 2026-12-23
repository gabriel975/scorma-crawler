// @ts-check
import { TILE } from '../config.js';

// Cone-of-vision raycasting against the tile grid. Produces a polygon for the visible area,
// marks explored tiles, and answers line-of-sight queries.
export class Vision {
  constructor(w, h, blocks) {
    this.w = w;
    this.h = h;
    this.blocks = blocks; // (tx, ty) => boolean, true if the tile blocks sight
    this.explored = new Uint8Array(w * h);
    this.cone = [];
    this.halo = [];
    this.visTiles = new Set();
  }

  // DDA raycast. Returns the world-space end point; marks explored tiles along the way.
  ray(x0, y0, angle, maxDist, mark) {
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    let tx = Math.floor(x0 / TILE);
    let ty = Math.floor(y0 / TILE);
    const stepX = dx > 0 ? 1 : -1;
    const stepY = dy > 0 ? 1 : -1;
    const tDeltaX = dx !== 0 ? Math.abs(TILE / dx) : Infinity;
    const tDeltaY = dy !== 0 ? Math.abs(TILE / dy) : Infinity;
    let tMaxX = dx !== 0 ? ((dx > 0 ? (tx + 1) * TILE - x0 : x0 - tx * TILE) / Math.abs(dx)) : Infinity;
    let tMaxY = dy !== 0 ? ((dy > 0 ? (ty + 1) * TILE - y0 : y0 - ty * TILE) / Math.abs(dy)) : Infinity;
    let t = 0;
    if (mark) this.markTile(tx, ty);
    for (let i = 0; i < 64; i++) {
      if (tMaxX < tMaxY) {
        t = tMaxX;
        tMaxX += tDeltaX;
        tx += stepX;
      } else {
        t = tMaxY;
        tMaxY += tDeltaY;
        ty += stepY;
      }
      if (t > maxDist) {
        t = maxDist;
        break;
      }
      if (tx < 0 || ty < 0 || tx >= this.w || ty >= this.h) break;
      if (mark) this.markTile(tx, ty);
      if (this.blocks(tx, ty)) {
        t = Math.min(maxDist, t + 2); // step slightly into the wall so the face is lit
        break;
      }
    }
    return [x0 + dx * t, y0 + dy * t];
  }

  markTile(tx, ty) {
    const i = ty * this.w + tx;
    this.explored[i] = 1;
    this.visTiles.add(i);
  }

  // Builds the cone polygon and the halo polygon. fov in radians, range/halo in px.
  compute(x, y, aim, fov, range, halo) {
    this.visTiles.clear();
    this.x = x;
    this.y = y;
    this.aim = aim;
    this.fov = fov;
    this.range = range;
    this.haloR = halo;
    const cone = [[x, y]];
    const rays = 56;
    for (let i = 0; i <= rays; i++) {
      const a = aim - fov / 2 + (fov * i) / rays;
      cone.push(this.ray(x, y, a, range, true));
    }
    this.cone = cone;
    const h = [];
    const hr = 28;
    for (let i = 0; i < hr; i++) {
      const a = (i / hr) * Math.PI * 2;
      h.push(this.ray(x, y, a, halo, true));
    }
    this.halo = h;
  }

  los(x0, y0, x1, y1) {
    const dist = Math.hypot(x1 - x0, y1 - y0);
    if (dist < 1) return true;
    const a = Math.atan2(y1 - y0, x1 - x0);
    const [ex, ey] = this.ray(x0, y0, a, dist, false);
    return Math.hypot(x1 - ex, y1 - ey) < 3;
  }

  // Is a world point visible from the current observer (inside cone or halo, with LOS)?
  canSee(px, py, extraRadius = 0) {
    const dx = px - this.x;
    const dy = py - this.y;
    const d = Math.hypot(dx, dy);
    if (d <= this.haloR + extraRadius) return this.los(this.x, this.y, px, py);
    if (d > this.range + extraRadius) return false;
    let da = Math.atan2(dy, dx) - this.aim;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    if (Math.abs(da) > this.fov / 2 + extraRadius / Math.max(1, d)) return false;
    return this.los(this.x, this.y, px, py);
  }

  isExplored(tx, ty) {
    return this.explored[ty * this.w + tx] === 1;
  }
}
