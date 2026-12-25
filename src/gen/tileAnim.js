// @ts-check
import { TILE } from '../config.js';
import { TILE_ANIM_FPS } from '../scenes/raid/constants.js';
import {
  WATER_FRAMES, MIASMA_FRAMES, SLAG_FRAMES, LAVA_FRAMES, VOID_FRAMES, ANIM_FRAME_SETS,
} from './tileIndices.js';

/**
 * Lightweight frame-cycling for ground-layer liquid tiles.
 * Swaps pre-baked tileset indices only — never re-bakes textures.
 * Updates tiles in/near the camera viewport for school-laptop 60fps.
 */
export class TileAnimator {
  /**
   * @param {any} scene — RaidScene (mixin `this`)
   * @param {any} groundLayer — Phaser TilemapLayer
   * @param {{ fps?: number, padTiles?: number }} [opts]
   */
  constructor(scene, groundLayer, opts = {}) {
    this.scene = scene;
    this.ground = groundLayer;
    /** @type {Map<number, { x: number, y: number, frames: number[], frame: number }>} */
    this.cells = new Map();
    this.fps = opts.fps ?? TILE_ANIM_FPS;
    this.padTiles = opts.padTiles ?? 2;
    this.accum = 0;
    this.globalFrame = 0;
    this.destroyed = false;
  }

  /**
   * @param {number} x
   * @param {number} y
   * @param {number[]|string} framesOrKind
   */
  register(x, y, framesOrKind = WATER_FRAMES) {
    if (this.destroyed) return;
    const frames = typeof framesOrKind === 'string'
      ? (ANIM_FRAME_SETS[framesOrKind] || WATER_FRAMES)
      : framesOrKind;
    if (!frames?.length) return;
    const key = y * 65536 + x;
    this.cells.set(key, { x, y, frames, frame: 0 });
  }

  /**
   * @param {number} x
   * @param {number} y
   */
  unregister(x, y) {
    this.cells.delete(y * 65536 + x);
  }

  clear() {
    this.cells.clear();
  }

  /**
   * Scan ground layer for water / miasma base tiles and register them.
   * @param {number} w
   * @param {number} h
   */
  scanFromGround(w, h) {
    const water0 = WATER_FRAMES[0];
    const miasma0 = MIASMA_FRAMES[0];
    const slag0 = SLAG_FRAMES[0];
    const lava0 = LAVA_FRAMES[0];
    const void0 = VOID_FRAMES[0];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const t = this.ground.getTileAt(x, y);
        if (!t) continue;
        if (t.index === water0 || WATER_FRAMES.includes(t.index)) this.register(x, y, WATER_FRAMES);
        else if (t.index === miasma0 || MIASMA_FRAMES.includes(t.index)) this.register(x, y, MIASMA_FRAMES);
        else if (t.index === slag0 || SLAG_FRAMES.includes(t.index)) this.register(x, y, 'slag');
        else if (t.index === lava0 || LAVA_FRAMES.includes(t.index)) this.register(x, y, 'lava');
        else if (t.index === void0 || VOID_FRAMES.includes(t.index)) this.register(x, y, 'void');
      }
    }
  }

  /**
   * @param {number} _time
   * @param {number} delta ms
   */
  update(_time, delta) {
    if (this.destroyed || !this.cells.size || !this.ground?.scene) return;
    this.accum += delta;
    const frameMs = 1000 / this.fps;
    if (this.accum < frameMs) return;
    const steps = Math.min(3, Math.floor(this.accum / frameMs));
    this.accum -= steps * frameMs;
    this.globalFrame = (this.globalFrame + steps) % 1024;

    const cam = this.scene.cameras?.main;
    if (!cam) return;
    const view = cam.worldView;
    const x0 = Math.floor(view.x / TILE) - this.padTiles;
    const y0 = Math.floor(view.y / TILE) - this.padTiles;
    const x1 = Math.ceil((view.x + view.width) / TILE) + this.padTiles;
    const y1 = Math.ceil((view.y + view.height) / TILE) + this.padTiles;

    for (const cell of this.cells.values()) {
      if (cell.x < x0 || cell.y < y0 || cell.x > x1 || cell.y > y1) continue;
      const idx = this.globalFrame % cell.frames.length;
      if (idx === cell.frame) continue;
      cell.frame = idx;
      this.ground.putTileAt(cell.frames[idx], cell.x, cell.y, false);
    }
  }

  destroy() {
    this.destroyed = true;
    this.cells.clear();
    this.ground = null;
    this.scene = null;
  }
}
