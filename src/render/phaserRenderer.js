// 3D Phase Step A — Phaser adapter satisfying the Renderer seam contract.
// Keeps 100% parity with existing 2D visuals while RaidScene transitions through `this.renderer`.

import { DEFAULT_QUALITY, createQualityConfig } from './renderer.js';

export class PhaserRaidRenderer {
  constructor(scene, { quality = DEFAULT_QUALITY } = {}) {
    this.id = 'phaser';
    this.scene = scene;
    this.quality = createQualityConfig(quality);
    this.ready = false;
    this.disposed = false;
  }

  init() {
    this.ready = true;
    this.disposed = false;
  }

  buildWorld() {
    // Existing RaidScene.buildMap / buildProps handle Phaser tilemap & prop creation.
  }

  syncEntities() {
    // Existing Phaser sprites update directly inside entity ticks during Step A.
  }

  spawnFx(kind, x, y, opts = {}) {
    const fx = this.scene?.fx;
    if (!fx || typeof fx[kind] !== 'function') return;
    fx[kind](x, y, opts);
  }

  updateCamera() {
    // Phaser camera follow / shake are managed by RaidScene.cameras.main during Step A.
  }

  setQuality(mode) {
    this.quality = createQualityConfig(mode);
    return this.quality;
  }

  dispose() {
    this.ready = false;
    this.disposed = true;
  }
}
