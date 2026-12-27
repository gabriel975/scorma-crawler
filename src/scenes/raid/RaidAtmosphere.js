// @ts-check
import Phaser from 'phaser';
import { GAME_WIDTH, RENDER_SCALE, WORLD_ART_SCALE } from '../../config.js';
import {
  layoutScreenSpaceFog,
  LIGHT_MASK_SCALE,
  LIGHT_MASK_WIDTH,
  LIGHT_MASK_HEIGHT,
} from '../../systems/renderQuality.js';
import {
  DEPTH_FOG_TINT,
  DEPTH_AMBIENT_PARTICLES,
  DEPTH_GLOW,
  MAX_AMBIENT_PARTICLES,
  MAX_GLOW_SPRITES,
} from './constants.js';
import { ParticleBudget, allocateGlowSlots } from './visualBudgets.js';
import { isLiveGameObject } from '../../systems/animJuice.js';

export { ParticleBudget, allocateGlowSlots } from './visualBudgets.js';

/**
 * Biome haze tint + budgeted ambient particles (dust / spores / ash).
 * Lifecycle: construct after map build; call update each frame; destroy on raid shutdown.
 */
export class RaidAtmosphere {
  /**
   * @param {any} scene — RaidScene (mixin `this`)
   * @param {object} biome
   * @param {{ maxParticles?: number }} [opts]
   */
  constructor(scene, biome, opts = {}) {
    this.scene = scene;
    this.biome = biome;
    this.maxParticles = opts.maxParticles ?? MAX_AMBIENT_PARTICLES;
    this.budget = new ParticleBudget(this.maxParticles);
    this.destroyed = false;
    /** @type {Phaser.GameObjects.Image[]} */
    this.particles = [];
    /** @type {Phaser.GameObjects.Image[]} */
    this.pool = [];

    const tint = hazeColor(biome);
    // Match darkRT: fixed LIGHT_MASK size + inverse scale under live cam zoom.
    const rs = scene._renderScale
      || (scene.scale?.width ? scene.scale.width / GAME_WIDTH : RENDER_SCALE);
    this.haze = scene.add.rectangle(
      LIGHT_MASK_WIDTH / 2,
      LIGHT_MASK_HEIGHT / 2,
      LIGHT_MASK_WIDTH,
      LIGHT_MASK_HEIGHT,
      tint.color,
      tint.alpha,
    )
      .setOrigin(0.5, 0.5)
      .setScale(1 / LIGHT_MASK_SCALE)
      .setScrollFactor(0)
      .setDepth(DEPTH_FOG_TINT);
    // scene.atmosphere is assigned after construct — bind haze for fog layout now.
    scene.atmosphere = this;
    layoutScreenSpaceFog(scene, rs);

    const style = particleStyle(biome);
    this.style = style;
    // Seed a modest ambient field (well under the hard cap).
    const seed = Math.min(48, this.maxParticles);
    for (let i = 0; i < seed; i++) this.spawnParticle(true);
  }

  /** @returns {number} */
  get particleCount() {
    return this.budget.active;
  }

  /**
   * @param {boolean} [scatter]
   */
  spawnParticle(scatter = false) {
    if (this.destroyed || !this.budget.trySpawn()) return null;
    const scene = this.scene;
    if (!scene?.sys) return null;
    const cam = scene.cameras.main;
    const view = cam.worldView;
    // Discard Images destroyed when a prior raid scene stopped.
    let img = null;
    while (this.pool.length) {
      const cand = this.pool.pop();
      if (isLiveGameObject(cand)) {
        img = cand;
        break;
      }
    }
    if (!img) {
      img = scene.add.image(0, 0, 'px').setDepth(DEPTH_AMBIENT_PARTICLES);
    } else {
      img.setActive(true).setVisible(true);
    }
    const margin = 24;
    const x = scatter
      ? view.x + Math.random() * (view.width + margin * 2) - margin
      : view.x + view.width + Math.random() * 40;
    const y = view.y + Math.random() * view.height;
    img.setPosition(x, y);
    const tint = this.style.sparkChance && Math.random() < this.style.sparkChance
      ? this.style.sparkColor
      : this.style.color;
    img.setTint(tint);
    img.setAlpha(this.style.alphaMin + Math.random() * (this.style.alphaMax - this.style.alphaMin));
    img.setScale((this.style.scaleMin + Math.random() * (this.style.scaleMax - this.style.scaleMin)) * WORLD_ART_SCALE);
    img.setDepth(DEPTH_AMBIENT_PARTICLES);
    /** @type {any} */
    const p = img;
    p._vx = this.style.vxMin + Math.random() * (this.style.vxMax - this.style.vxMin);
    p._vy = this.style.vyMin + Math.random() * (this.style.vyMax - this.style.vyMin);
    p._life = this.style.lifeMin + Math.random() * (this.style.lifeMax - this.style.lifeMin);
    p._age = scatter ? Math.random() * p._life * 0.5 : 0;
    this.particles.push(img);
    return img;
  }

  /**
   * Recycle one particle back to the pool.
   * @param {Phaser.GameObjects.Image} img
   * @param {number} index
   */
  recycle(img, index) {
    this.particles.splice(index, 1);
    this.budget.release();
    img.setActive(false).setVisible(false);
    this.pool.push(img);
  }

  /**
   * @param {number} dt seconds
   */
  update(dt) {
    if (this.destroyed || !this.scene || dt <= 0) return;
    const cam = this.scene.cameras.main;
    const view = cam.worldView;
    const pad = 48;
    const left = view.x - pad;
    const right = view.x + view.width + pad;
    const top = view.y - pad;
    const bottom = view.y + view.height + pad;

    // Maintain density without exceeding the hard cap.
    const target = Math.min(this.maxParticles, 64);
    if (this.particles.length < target && Math.random() < 0.35) {
      this.spawnParticle(false);
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const img = this.particles[i];
      /** @type {any} */
      const p = img;
      p._age += dt;
      img.x += p._vx * dt;
      img.y += p._vy * dt;
      // Soft fade near end of life
      const lifeT = p._age / p._life;
      if (lifeT > 0.7) {
        img.setAlpha(Math.max(0, this.style.alphaMax * (1 - (lifeT - 0.7) / 0.3)));
      }
      const off =
        p._age >= p._life
        || img.x < left || img.x > right || img.y < top || img.y > bottom;
      if (off) this.recycle(img, i);
    }
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.haze?.destroy();
    this.haze = null;
    for (const img of this.particles) img.destroy();
    for (const img of this.pool) img.destroy();
    this.particles.length = 0;
    this.pool.length = 0;
    this.budget.reset();
    this.scene = null;
  }
}

/**
 * Soft flickering additive glow sprites for lamps / extracts (capped).
 * @param {any} scene — RaidScene (mixin `this`)
 * @param {{ x: number, y: number, color?: number, scale?: number }[]} sources
 * @param {number} [max]
 */
export function buildGlowSprites(scene, sources, max = MAX_GLOW_SPRITES) {
  const picked = allocateGlowSlots(sources, max);
  /** @type {Phaser.GameObjects.Image[]} */
  const sprites = [];
  for (const s of picked) {
    const img = scene.add.image(s.x, s.y, 'glow_soft')
      .setDepth(DEPTH_GLOW)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0.12)
      .setScale(s.scale ?? 1);
    if (s.color != null) img.setTint(s.color);
    sprites.push(img);
  }
  return sprites;
}

/**
 * Flicker glow sprites in place (no spawn/despawn).
 * @param {Phaser.GameObjects.Image[]} sprites
 * @param {number} time seconds
 */
export function updateGlowSprites(sprites, time) {
  if (!sprites?.length) return;
  for (let i = 0; i < sprites.length; i++) {
    const s = sprites[i];
    if (!s?.active) continue;
    const pulse = 0.10 + 0.04 * Math.sin(time * 4.2 + i * 1.7) + 0.02 * Math.sin(time * 9.1 + i);
    s.setAlpha(pulse);
  }
}

/**
 * @param {object} biome
 */
function hazeColor(biome) {
  const id = biome?.id || 'foundry';
  if (id === 'conservatory' || id === 'roots') return { color: 0x1a2a18, alpha: 0.28 };
  if (id === 'catacombs' || id === 'tombs') return { color: 0x1a1020, alpha: 0.28 };
  if (id === 'observatory') return { color: 0x0a0c18, alpha: 0.3 };
  if (id === 'training') return { color: 0x14100e, alpha: 0.18 };
  // foundry / mines
  return { color: 0x1a100c, alpha: 0.24 };
}

/**
 * @param {object} biome
 */
function particleStyle(biome) {
  const id = biome?.id || 'foundry';
  if (id === 'conservatory' || id === 'roots') {
    // Drifting spores
    return {
      color: 0xb6e35a,
      alphaMin: 0.15, alphaMax: 0.4,
      scaleMin: 1.2, scaleMax: 2.4,
      vxMin: -6, vxMax: 6, vyMin: -10, vyMax: -2,
      lifeMin: 4, lifeMax: 9,
    };
  }
  if (id === 'catacombs' || id === 'tombs') {
    // Drifting ash + rune glow sparks
    return {
      color: 0xa090b0,
      sparkColor: 0xc04ad4,
      sparkChance: 0.18,
      alphaMin: 0.12, alphaMax: 0.35,
      scaleMin: 1, scaleMax: 2,
      vxMin: -8, vxMax: 4, vyMin: 4, vyMax: 14,
      lifeMin: 3, lifeMax: 7,
    };
  }
  if (id === 'observatory') {
    // Twinkling star motes
    return {
      color: 0xd8b25a,
      sparkColor: 0x6a3cff,
      sparkChance: 0.35,
      alphaMin: 0.15, alphaMax: 0.5,
      scaleMin: 0.8, scaleMax: 1.8,
      vxMin: -3, vxMax: 3, vyMin: -4, vyMax: 4,
      lifeMin: 4, lifeMax: 10,
    };
  }
  // foundry / mines / training — embers
  return {
    color: 0x9a9aa0,
    sparkColor: 0xff7a2a,
    sparkChance: 0.22,
    alphaMin: 0.1, alphaMax: 0.32,
    scaleMin: 1, scaleMax: 2.2,
    vxMin: -4, vxMax: 10, vyMin: -8, vyMax: 2,
    lifeMin: 3.5, lifeMax: 8,
  };
}
