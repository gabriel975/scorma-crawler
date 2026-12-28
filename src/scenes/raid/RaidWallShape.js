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
        const t = lvl.grid[d.y * lvl.w + d.x];
        // Only already-open doorway tiles. Closed vault doors and cracks stay solid.
        if (t === 1 || t === 3 || t === 4) continue;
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
    const dirty = this._wallDirtyTiles;
    this._wallDirtyTiles = null;
    if (dirty?.length && this.wallChunks?.length) this.paintWallChunks(dirty);
    else this.paintWallChunks();
    if (dirty?.length) this.refreshRoomWallShadows?.(dirty);
  },

  queueWallShapeRebuild(tx, ty) {
    if (!this.roomsWallsEnabled()) return;
    if (tx != null && ty != null) {
      this._wallDirtyTiles = this._wallDirtyTiles || [];
      this._wallDirtyTiles.push([tx, ty]);
    } else {
      this._wallDirtyFull = true;
    }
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

  dirtyWallRect(tiles) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const [tx, ty] of tiles || []) {
      minX = Math.min(minX, tx);
      minY = Math.min(minY, ty);
      maxX = Math.max(maxX, tx);
      maxY = Math.max(maxY, ty);
    }
    if (!Number.isFinite(minX)) return null;
    const pad = 3;
    const x = Math.max(0, (minX - pad) * TILE);
    const y = Math.max(0, (minY - pad) * TILE);
    const r = Math.min(this.level.w * TILE, (maxX + pad + 1) * TILE);
    const b = Math.min(this.level.h * TILE, (maxY + pad + 1) * TILE);
    return { x, y, w: r - x, h: b - y };
  },

  paintChunkRegion(ctx, rect, shape, colors, x0, y0, x1, y1) {
    const { top, face, edge } = colors;
    const px0 = Math.max(0, x0 - rect.x);
    const py0 = Math.max(0, y0 - rect.y);
    const px1 = Math.min(rect.w, x1 - rect.x);
    const py1 = Math.min(rect.h, y1 - rect.y);
    if (px1 <= px0 || py1 <= py0) return;
    const img = ctx.createImageData(px1 - px0, py1 - py0);
    const data = img.data;
    const rw = px1 - px0;
    for (let py = py0; py < py1; py++) {
      for (let px = px0; px < px1; px++) {
        const wx = rect.x + px;
        const wy = rect.y + py;
        const o = ((py - py0) * rw + (px - px0)) * 4;
        if (!shape.occupied(wx + 0.5, wy + 0.5)) {
          data[o + 3] = 0;
          continue;
        }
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
    ctx.putImageData(img, px0, py0);
  },

  paintWallChunks(dirtyTiles) {
    if (!this.wallShape || typeof document === 'undefined') return;
    const dirty = dirtyTiles?.length && !this._wallDirtyFull ? this.dirtyWallRect(dirtyTiles) : null;
    this._wallDirtyFull = false;
    const pal = this.biome?.palette || {};
    const colors = {
      top: hexToRgb(pal.wallTop || pal.wall || '#221f1e'),
      face: hexToRgb(pal.wall || '#5c5652'),
      edge: hexToRgb(pal.wallEdge || '#8a7f76'),
    };
    const shape = this.wallShape;
    const worldW = this.level.w * TILE;
    const worldH = this.level.h * TILE;
    const rects = chunkRects(worldW, worldH, WALL_CHUNK_MAX);

    if (dirty && this.wallChunks?.length === rects.length && this.wallChunkKeys?.length === rects.length) {
      for (let i = 0; i < rects.length; i++) {
        const rect = rects[i];
        if (rect.x >= dirty.x + dirty.w || rect.y >= dirty.y + dirty.h || rect.x + rect.w <= dirty.x || rect.y + rect.h <= dirty.y) continue;
        const key = this.wallChunkKeys[i];
        const tex = this.textures.get(key);
        const canvas = tex?.getSourceImage?.();
        const ctx = canvas?.getContext?.('2d');
        if (!ctx) continue;
        this.paintChunkRegion(ctx, rect, shape, colors, dirty.x, dirty.y, dirty.x + dirty.w, dirty.y + dirty.h);
        if (typeof tex.refresh === 'function') tex.refresh();
        else tex.update?.();
      }
      return;
    }

    this.destroyWallChunks();
    this.wallChunks = [];
    this.wallChunkKeys = [];
    let n = 0;
    for (const rect of rects) {
      const canvas = document.createElement('canvas');
      canvas.width = rect.w;
      canvas.height = rect.h;
      const ctx = canvas.getContext('2d');
      this.paintChunkRegion(ctx, rect, shape, colors, rect.x, rect.y, rect.x + rect.w, rect.y + rect.h);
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
