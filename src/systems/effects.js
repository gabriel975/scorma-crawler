// @ts-check
import { save } from './save.js';
import { ART_SCALE, WORLD_ART_SCALE, RENDER_SCALE } from '../config.js';
import { applyArtScale } from '../gen/artScale.js';
import { MAX_COMBAT_PARTICLES } from '../scenes/raid/constants.js';
import { clampCombatSpawn } from '../scenes/raid/visualBudgets.js';
import { lowFxEnabled, ensureAnimJuice } from './animJuice.js';

/**
 * Phaser Camera.shake offset is `intensity * camera.width * camera.zoom` (canvas px).
 * With DPR-aware backings, width ∝ zoom and Scale.FIT CSS scale ∝ 1/width, so
 * on-screen motion ∝ intensity * zoom. Normalize to v3.5.0's zoom (= RENDER_SCALE)
 * and apply SHAKE_STRENGTH so all modes match at half of v3.5.0 strength.
 *
 * Use linear (1/zoom), not (1/zoom)^2: squared would under-shake sharp Auto modes
 * on screen. Recompute from live zoom each frame so Auto resolution steps mid-shake
 * stay consistent.
 *
 * @param {number} zoom
 * @param {{ referenceZoom?: number, strength?: number }} [opts]
 * @returns {number}
 */
export function shakeIntensityFactor(zoom, opts = {}) {
  const referenceZoom = opts.referenceZoom ?? RENDER_SCALE;
  const strength = opts.strength ?? SHAKE_STRENGTH;
  const z = Number.isFinite(zoom) && zoom > 0 ? zoom : referenceZoom;
  return strength * (referenceZoom / z);
}

/** Half of v3.5.0 on-screen shake once zoom-normalized. */
export const SHAKE_STRENGTH = 0.5;

/** Soft pan fraction for kick() — half of the pre-3.5.2 0.15 nudge. */
export const KICK_SCROLL_NUDGE = 0.075;

/**
 * Keep shake intensity matched to the live camera zoom for the whole duration.
 * @param {any} cam
 * @param {number} baseIntensity gameplay intensity (before zoom/strength scale)
 * @param {number} duration
 */
function startZoomNormalizedShake(cam, baseIntensity, duration) {
  const apply = () => {
    if (!cam?.shakeEffect?.intensity) return;
    const z = cam.zoom || RENDER_SCALE;
    cam.shakeEffect.intensity.set(baseIntensity * shakeIntensityFactor(z));
  };
  const scaled = baseIntensity * shakeIntensityFactor(cam.zoom || RENDER_SCALE);
  cam.shake(duration, scaled, false, apply);
  apply();
}

// Juice: screen shake, hit-stop, pooled particles, damage numbers, noise rings.
export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.numbers = [];
    this.hitStopUntil = 0;
    /** @type {any[]} */
    this.particlePool = [];
    this.particleActive = 0;
    ensureAnimJuice(scene);
  }

  shake(intensity = 0.004, duration = 80) {
    if (!save.data.settings.shake) return;
    if (lowFxEnabled()) intensity *= 0.45;
    startZoomNormalizedShake(this.scene.cameras.main, intensity, duration);
  }

  /** Directional camera kick (respects shake + lowFx). */
  kick(angle, amount = 0.006, duration = 60) {
    if (!save.data.settings.shake || lowFxEnabled()) return;
    const cam = this.scene.cameras.main;
    const ox = Math.cos(angle) * amount * 40;
    const oy = Math.sin(angle) * amount * 40;
    startZoomNormalizedShake(cam, amount, duration);
    // Soft pan nudge (world units — already resolution-independent on screen)
    cam.scrollX -= ox * KICK_SCROLL_NUDGE;
    cam.scrollY -= oy * KICK_SCROLL_NUDGE;
  }

  hitStop(ms = 40) {
    if (lowFxEnabled()) ms = Math.min(ms, 20);
    this.scene.time.timeScale = 0.05;
    this.scene.physics.world.timeScale = 20;
    this.hitStopUntil = performance.now() + ms;
  }

  update() {
    if (this.hitStopUntil && performance.now() > this.hitStopUntil) {
      this.hitStopUntil = 0;
      this.scene.time.timeScale = 1;
      this.scene.physics.world.timeScale = 1;
    }
    this.scene.animJuice?.update?.(this.scene.game.loop.delta / 1000);
  }

  flash(sprite, color = 0xffffff, ms = 70) {
    if (!sprite || !sprite.active) return;
    sprite.setTintFill(color);
    this.scene.time.delayedCall(ms, () => {
      if (sprite.active) sprite.clearTint();
      if (sprite.baseTint != null && sprite.active) sprite.setTint(sprite.baseTint);
    });
  }

  _acquireParticle(key) {
    let p = null;
    while (this.particlePool.length) {
      const cand = this.particlePool.pop();
      // Skip Images destroyed on a prior raid scene stop (scene.sys gone).
      if (cand && cand.scene && cand.scene.sys && !cand.destroyed) {
        p = cand;
        break;
      }
    }
    if (!p) {
      p = this.scene.add.image(0, 0, key);
      applyArtScale(p);
    } else {
      p.setTexture(key);
      p.setActive(true).setVisible(true);
      p.setScale(WORLD_ART_SCALE);
    }
    this.particleActive += 1;
    return p;
  }

  _releaseParticle(p) {
    if (!p) return;
    this.particleActive = Math.max(0, this.particleActive - 1);
    if (!p.scene || !p.scene.sys || p.destroyed) return;
    p.setActive(false).setVisible(false);
    this.particlePool.push(p);
  }

  particles(x, y, { count = 6, color = 0xffffff, speed = 60, life = 300, size = 1, gravity = 0, spread = Math.PI * 2, angle = 0 } = {}) {
    const max = lowFxEnabled() ? Math.floor(MAX_COMBAT_PARTICLES / 3) : MAX_COMBAT_PARTICLES;
    const n = clampCombatSpawn(count, this.particleActive, max);
    for (let i = 0; i < n; i++) {
      const a = angle + (Math.random() - 0.5) * spread;
      const s = speed * (0.4 + Math.random() * 0.8);
      const key = size > 1 ? 'px4' : 'px';
      const p = this._acquireParticle(key);
      p.setPosition(x, y);
      p.setTint(color);
      p.setAlpha(1);
      p.setDepth(3100);
      if (size > 1) p.setScale(WORLD_ART_SCALE * (size / 4));
      else p.setScale(WORLD_ART_SCALE);
      const vx = Math.cos(a) * s;
      const vy = Math.sin(a) * s;
      const dur = life * (0.6 + Math.random() * 0.6);
      this.scene.tweens.add({
        targets: p,
        x: x + vx * (life / 1000),
        y: y + vy * (life / 1000) + gravity * (life / 1000),
        alpha: 0,
        duration: dur,
        ease: 'Quad.easeOut',
        onComplete: () => this._releaseParticle(p),
      });
    }
  }

  blood(x, y, color = 0x8c1f2e, angle = 0) {
    this.particles(x, y, { count: 7, color, speed: 70, life: 260, size: 1.6, angle, gravity: 20 });
  }

  spark(x, y) {
    this.particles(x, y, { count: 4, color: 0xffd35a, speed: 90, life: 180 });
  }

  hitSparks(x, y, angle = 0, { crit = false, armor = false } = {}) {
    const col = armor ? 0xb8c4d0 : crit ? 0xff6ad5 : 0xffe9a8;
    const n = lowFxEnabled() ? 2 : (crit ? 7 : 4);
    this.particles(x, y, {
      count: n,
      color: col,
      speed: crit ? 110 : 80,
      life: 160,
      size: 1,
      angle,
      spread: crit ? 1.2 : 0.9,
    });
  }

  number(x, y, value, color = '#ffffff', crit = false) {
    const t = this.scene.add.text(x, y - 10, String(value), {
      fontFamily: 'monospace', fontSize: crit ? '11px' : '8px', color, stroke: '#000', strokeThickness: 2, resolution: 2,
    }).setOrigin(0.5).setDepth(3300);
    // Spring-pop
    t.setScale(0.6);
    this.scene.tweens.add({
      targets: t,
      y: y - 26,
      alpha: 0,
      scale: crit ? 1.35 : 1.1,
      duration: 650,
      ease: 'Back.easeOut',
      onComplete: () => t.destroy(),
    });
  }

  ring(x, y, radius, color = 0xffffff, duration = 500, alpha = 0.35) {
    const r = this.scene.add.image(x, y, 'ring').setTint(color).setAlpha(alpha).setDepth(3050);
    // ring tex is 64*ART_SCALE; scale so diameter ≈ radius*2 world px
    const base = 64 * ART_SCALE;
    r.setScale(0.1 * WORLD_ART_SCALE);
    this.scene.tweens.add({
      targets: r,
      scale: (radius * 2) / base,
      alpha: 0,
      duration,
      ease: 'Quad.easeOut',
      onComplete: () => r.destroy(),
    });
  }

  muzzle(x, y, angle, big = false) {
    // Directional vector muzzle cone
    const m = this.scene.add.image(x, y, 'px4')
      .setTint(0xfff2b0)
      .setDepth(3100)
      .setRotation(angle)
      .setScale(WORLD_ART_SCALE * (big ? 2.2 : 1.4), WORLD_ART_SCALE * (big ? 1.2 : 0.8))
      .setAlpha(0.95);
    this.scene.time.delayedCall(40, () => m.destroy());
  }

  explosion(x, y, radius) {
    this.shake(0.012, 220);
    this.kick(Math.random() * Math.PI * 2, 0.01, 120);
    // Flash core
    this.particles(x, y, { count: 6, color: 0xffffff, speed: 40, life: 120, size: 2.5 });
    this.ring(x, y, radius, 0xff8c5a, 320, 0.8);
    this.particles(x, y, { count: 18, color: 0xffd35a, speed: 160, life: 420, size: 2 });
    this.particles(x, y, { count: 12, color: 0xff6b35, speed: 90, life: 520, size: 3 });
    // Rising smoke
    this.particles(x, y, { count: 10, color: 0x3b3a46, speed: 50, life: 800, size: 3, gravity: -30 });
  }

  lightning(points) {
    const g = this.scene.add.graphics().setDepth(3100);
    g.lineStyle(2.4, 0xffffff, 1);
    for (let i = 0; i < points.length - 1; i++) {
      const [ax, ay] = points[i];
      const [bx, by] = points[i + 1];
      g.beginPath();
      g.moveTo(ax, ay);
      const segs = 5;
      for (let s = 1; s <= segs; s++) {
        const t = s / segs;
        const jit = s === segs ? 0 : (Math.random() - 0.5) * 10;
        g.lineTo(ax + (bx - ax) * t + jit, ay + (by - ay) * t + jit);
      }
      g.strokePath();
    }
    g.lineStyle(1.4, 0x7fe3ff, 1);
    for (let i = 0; i < points.length - 1; i++) g.lineBetween(points[i][0], points[i][1], points[i + 1][0], points[i + 1][1]);
    this.scene.tweens.add({ targets: g, alpha: 0, duration: 180, onComplete: () => g.destroy() });
  }
}
