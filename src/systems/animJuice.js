// @ts-check
/**
 * Procedural animation juice — springs, breathing, squash-and-stretch,
 * pooled afterimages, pooled projectile trails. Respects settings.lowFx
 * and prefers-reduced-motion.
 */
import { save } from './save.js';
import {
  MAX_TRAIL_SEGMENTS,
  MAX_AFTERIMAGES,
  MAX_COMBAT_PARTICLES,
} from '../scenes/raid/constants.js';
import { WORLD_ART_SCALE } from '../config.js';
import { applyArtScale } from '../gen/artScale.js';

export function lowFxEnabled() {
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) {
    return true;
  }
  return !!save.data?.settings?.lowFx;
}

/** Critically damped spring step toward target. */
export function springStep(current, target, vel, dt, stiffness = 180, damping = 22) {
  const accel = (target - current) * stiffness - vel * damping;
  const nextVel = vel + accel * dt;
  const next = current + nextVel * dt;
  return { value: next, vel: nextVel };
}

export function breathScale(t, amp = 0.015) {
  return 1 + Math.sin(t) * amp;
}

/**
 * Scene-owned juice pools for trails / afterimages / combat sparks.
 */
export class AnimJuice {
  /**
   * @param {any} scene
   */
  constructor(scene) {
    this.scene = scene;
    this.trails = [];
    this.trailPool = [];
    this.afterimages = [];
    this.afterimagePool = [];
    this.combatActive = 0;
  }

  get trailCount() { return this.trails.length; }
  get afterimageCount() { return this.afterimages.length; }

  /**
   * Spawn a fading afterimage ghost of a sprite.
   * @param {any} src
   * @param {number} [delayMs]
   */
  spawnAfterimage(src, delayMs = 0) {
    if (lowFxEnabled() || !src) return null;
    if (this.afterimages.length >= MAX_AFTERIMAGES) {
      const old = this.afterimages.shift();
      this._recycleAfterimage(old);
    }
    let img = this.afterimagePool.pop();
    if (!img) {
      img = this.scene.add.image(src.x, src.y, src.texture?.key || 'px4', src.frame?.name ?? 0);
      applyArtScale(img);
    } else {
      img.setTexture(src.texture?.key || 'px4', src.frame?.name ?? 0);
      img.setActive(true).setVisible(true);
    }
    img.setPosition(src.x, src.y);
    img.setFlipX(!!src.flipX);
    img.setFlipY(!!src.flipY);
    img.setRotation(src.rotation || 0);
    img.setAlpha(0.45);
    img.setDepth((src.depth || 10) - 0.1);
    img.setTint(0xa8c8ff);
    /** @type {any} */
    const p = img;
    p._age = -delayMs / 1000;
    p._life = 0.28;
    this.afterimages.push(img);
    return img;
  }

  _recycleAfterimage(img) {
    if (!img) return;
    img.setActive(false).setVisible(false);
    this.afterimagePool.push(img);
  }

  /**
   * Trail segment behind a projectile.
   * @param {number} x @param {number} y
   * @param {{ color?: number, scale?: number, life?: number, key?: string }} [opts]
   */
  spawnTrail(x, y, opts = {}) {
    if (lowFxEnabled()) return null;
    if (this.trails.length >= MAX_TRAIL_SEGMENTS) {
      const old = this.trails.shift();
      this._recycleTrail(old);
    }
    let img = this.trailPool.pop();
    const key = opts.key || 'px4';
    if (!img) {
      img = this.scene.add.image(x, y, key);
      applyArtScale(img, opts.scale ?? 0.8);
    } else {
      img.setTexture(key);
      img.setActive(true).setVisible(true);
      img.setScale(WORLD_ART_SCALE * (opts.scale ?? 0.8));
    }
    img.setPosition(x, y);
    img.setTint(opts.color ?? 0xffffff);
    img.setAlpha(0.7);
    img.setDepth(3005);
    /** @type {any} */
    const p = img;
    p._life = opts.life ?? 0.18;
    p._age = 0;
    this.trails.push(img);
    return img;
  }

  _recycleTrail(img) {
    if (!img) return;
    img.setActive(false).setVisible(false);
    this.trailPool.push(img);
  }

  /** @returns {boolean} whether a combat particle slot is available */
  tryCombatParticle() {
    const cap = lowFxEnabled() ? Math.floor(MAX_COMBAT_PARTICLES / 3) : MAX_COMBAT_PARTICLES;
    if (this.combatActive >= cap) return false;
    this.combatActive += 1;
    return true;
  }

  releaseCombatParticle() {
    this.combatActive = Math.max(0, this.combatActive - 1);
  }

  /**
   * @param {number} dt
   */
  update(dt) {
    for (let i = this.trails.length - 1; i >= 0; i--) {
      /** @type {any} */
      const t = this.trails[i];
      t._age += dt;
      const u = t._age / t._life;
      if (u >= 1) {
        this.trails.splice(i, 1);
        this._recycleTrail(t);
      } else {
        t.setAlpha(0.7 * (1 - u));
      }
    }
    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      /** @type {any} */
      const a = this.afterimages[i];
      a._age += dt;
      if (a._age < 0) continue;
      const u = a._age / a._life;
      if (u >= 1) {
        this.afterimages.splice(i, 1);
        this._recycleAfterimage(a);
      } else {
        a.setAlpha(0.45 * (1 - u));
      }
    }
  }

  destroy() {
    for (const t of this.trails) t.destroy?.();
    for (const t of this.trailPool) t.destroy?.();
    for (const a of this.afterimages) a.destroy?.();
    for (const a of this.afterimagePool) a.destroy?.();
    this.trails.length = 0;
    this.trailPool.length = 0;
    this.afterimages.length = 0;
    this.afterimagePool.length = 0;
    this.combatActive = 0;
  }
}

/**
 * Attach juice controller to a raid scene (idempotent).
 * @param {any} scene
 */
export function ensureAnimJuice(scene) {
  if (scene.animJuice) return scene.animJuice;
  scene.animJuice = new AnimJuice(scene);
  return scene.animJuice;
}
