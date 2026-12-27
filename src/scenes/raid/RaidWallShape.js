// @ts-check
/**
 * Rooms-mode rounded wall rendering + collision resolve.
 * Chunks stay ≤ 1024×1024 px. Caves / training keep square tile walls.
 */
import { TILE, PLAYER_HITBOX_RADIUS } from '../../config.js';
import {
  buildWallShape,
  resolveCircleMove,
  chunkRects,
  WALL_CHUNK_MAX,
} from '../../gen/wallShape.js';

function hexToRgb(hex) {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex || '');
  if (!m) return [40, 36, 34];
  return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
}

export const RaidWallShape = {
  roomsWallsEnabled() {
    return this.level?.genMode === 'rooms';
  },

  keepOpenTiles() {
    const out = [];
    const lvl = this.level;
    if (!lvl) return out;
    for (const room of lvl.placedRooms || []) {
      for (const d of room.doors || []) {
        out.push([d.x, d.y]);
      }
    }
    for (const sc of lvl.shortcuts || []) {
      if (!sc.open) continue;
      for (const tile of sc.tiles || []) out.push(tile);
    }
    return out;
  },

  rebuildWallShape() {
    if (!this.roomsWallsEnabled()) {
      this.wallShape = null;
      return;
    }
    const lvl = this.level;
    this.wallShape = buildWallShape({
      grid: lvl.grid,
      W: lvl.w,
      H: lvl.h,
      seed: (lvl.seed ?? this.seed ?? 1) | 0,
      keepOpen: this.keepOpenTiles(),
    });
    this._wallShapeDirty = false;
    this.paintWallChunks();
  },

  queueWallShapeRebuild() {
    if (!this.roomsWallsEnabled()) return;
    if (this._wallRebuildPending) {
      this._wallShapeDirty = true;
      return;
    }
    this._wallRebuildPending = true;
    this._wallShapeDirty = true;
    queueMicrotask(() => {
      this._wallRebuildPending = false;
      if (this._wallShapeDirty) this.rebuildWallShape();
    });
  },

  paintWallChunks() {
    this.destroyWallChunks();
    if (!this.wallShape || typeof document === 'undefined') return;
    const pal = this.biome?.palette || {};
    const top = hexToRgb(pal.wallTop || pal.wall || '#221f1e');
    const face = hexToRgb(pal.wall || '#5c5652');
    const edge = hexToRgb(pal.wallEdge || '#8a7f76');
    const shape = this.wallShape;
    const worldW = this.level.w * TILE;
    const worldH = this.level.h * TILE;
    this.wallChunks = [];
    this.wallChunkKeys = [];
    const rects = chunkRects(worldW, worldH, WALL_CHUNK_MAX);
    let n = 0;
    for (const rect of rects) {
      const canvas = document.createElement('canvas');
      canvas.width = rect.w;
      canvas.height = rect.h;
      const ctx = canvas.getContext('2d');
      const img = ctx.createImageData(rect.w, rect.h);
      const data = img.data;
      for (let py = 0; py < rect.h; py++) {
        for (let px = 0; px < rect.w; px++) {
          const wx = rect.x + px;
          const wy = rect.y + py;
          if (!shape.occupied(wx + 0.5, wy + 0.5)) continue;
          const o = (py * rect.w + px) * 4;
          const southOpen = !shape.occupied(wx + 0.5, wy + 3.5);
          const eastOpen = !shape.occupied(wx + 3.5, wy + 0.5);
          let rgb = top;
          if (southOpen) rgb = face;
          else if (eastOpen) rgb = edge;
          data[o] = rgb[0];
          data[o + 1] = rgb[1];
          data[o + 2] = rgb[2];
          data[o + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      const key = `wallchunk_${this.seed || 0}_${n++}`;
      if (this.textures.exists(key)) this.textures.remove(key);
      this.textures.addCanvas(key, canvas);
      const sprite = this.add.image(rect.x, rect.y, key).setOrigin(0, 0).setDepth(0.45);
      this.wallChunks.push(sprite);
      this.wallChunkKeys.push(key);
    }
  },

  destroyWallChunks() {
    for (const s of this.wallChunks || []) s.destroy?.();
    this.wallChunks = [];
    for (const key of this.wallChunkKeys || []) {
      if (this.textures?.exists?.(key)) this.textures.remove(key);
    }
    this.wallChunkKeys = [];
  },

  circleHitsWall(x, y, r) {
    if (this.wallShape?.circleHits(x, y, r)) return true;
    const tx = Math.floor(x / TILE);
    const ty = Math.floor(y / TILE);
    if (this.tempSolid?.has?.(ty * this.level.w + tx)) return true;
    return false;
  },

  hitsWallWorld(x, y) {
    if (this.wallShape) {
      if (this.wallShape.occupied(x, y)) return true;
      const tx = Math.floor(x / TILE);
      const ty = Math.floor(y / TILE);
      if (this.tempSolid?.has?.(ty * this.level.w + tx)) return true;
      if (this.coverBlocksProjAt?.(tx, ty)) return true;
      return false;
    }
    return this.solidAt(Math.floor(x / TILE), Math.floor(y / TILE));
  },

  resolveActorsAgainstWalls() {
    if (this._wallShapeDirty) this.rebuildWallShape();
    if (!this.wallShape) return;
    const resolveSprite = (sprite, r, fallbackPrev) => {
      if (!sprite?.body) return;
      const prevX = sprite._wallPrevX ?? fallbackPrev?.x ?? sprite.x;
      const prevY = sprite._wallPrevY ?? fallbackPrev?.y ?? sprite.y;
      const hit = resolveCircleMove(this.wallShape, sprite.x, sprite.y, r, prevX, prevY);
      if (hit.x !== sprite.x || hit.y !== sprite.y) {
        sprite.setPosition(hit.x, hit.y);
        sprite.body.reset?.(hit.x, hit.y);
      }
      sprite._wallPrevX = sprite.x;
      sprite._wallPrevY = sprite.y;
    };

    if (this.me?.sprite && !this.me.dead) {
      resolveSprite(this.me.sprite, PLAYER_HITBOX_RADIUS);
    }
    for (const e of this.enemies?.values?.() || []) {
      if (e.dead || !e.sprite) continue;
      const r = Math.max(4, (e.def?.size || 12) / 2 - 1);
      resolveSprite(e.sprite, r);
    }
    const drone = this.me?.drone;
    if (drone) {
      const prevX = drone._wallPrevX ?? drone.x;
      const prevY = drone._wallPrevY ?? drone.y;
      const hit = resolveCircleMove(this.wallShape, drone.x, drone.y, 4, prevX, prevY);
      drone.x = hit.x;
      drone.y = hit.y;
      drone._wallPrevX = drone.x;
      drone._wallPrevY = drone.y;
      drone.sprite?.setPosition?.(drone.x, drone.y);
    }
  },
};
