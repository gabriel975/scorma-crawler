// @ts-check
import { save } from './save.js';

// Juice: screen shake, hit-stop, particles, damage numbers, noise rings.
export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.numbers = [];
    this.hitStopUntil = 0;
  }

  shake(intensity = 0.004, duration = 80) {
    if (!save.data.settings.shake) return;
    this.scene.cameras.main.shake(duration, intensity);
  }

  hitStop(ms = 40) {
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
  }

  flash(sprite, color = 0xffffff, ms = 70) {
    if (!sprite || !sprite.active) return;
    sprite.setTintFill(color);
    this.scene.time.delayedCall(ms, () => {
      if (sprite.active) sprite.clearTint();
      if (sprite.baseTint != null && sprite.active) sprite.setTint(sprite.baseTint);
    });
  }

  particles(x, y, { count = 6, color = 0xffffff, speed = 60, life = 300, size = 1, gravity = 0, spread = Math.PI * 2, angle = 0 } = {}) {
    for (let i = 0; i < count; i++) {
      const a = angle + (Math.random() - 0.5) * spread;
      const s = speed * (0.4 + Math.random() * 0.8);
      const p = this.scene.add.image(x, y, size > 1 ? 'px4' : 'px').setTint(color).setDepth(3100);
      if (size > 1) p.setScale(size / 4);
      const vx = Math.cos(a) * s;
      const vy = Math.sin(a) * s;
      this.scene.tweens.add({
        targets: p,
        x: x + vx * (life / 1000),
        y: y + vy * (life / 1000) + gravity * (life / 1000),
        alpha: 0,
        duration: life * (0.6 + Math.random() * 0.6),
        ease: 'Quad.easeOut',
        onComplete: () => p.destroy(),
      });
    }
  }

  blood(x, y, color = 0x8c1f2e, angle = 0) {
    this.particles(x, y, { count: 7, color, speed: 70, life: 260, spread: 1.6, angle, gravity: 20 });
  }

  spark(x, y) {
    this.particles(x, y, { count: 4, color: 0xffd35a, speed: 90, life: 180 });
  }

  number(x, y, value, color = '#ffffff', crit = false) {
    const t = this.scene.add.text(x, y - 10, String(value), { fontFamily: 'monospace', fontSize: crit ? '11px' : '8px', color, stroke: '#000', strokeThickness: 2, resolution: 2 }).setOrigin(0.5).setDepth(3300);
    this.scene.tweens.add({ targets: t, y: y - 26, alpha: 0, duration: 650, ease: 'Quad.easeOut', onComplete: () => t.destroy() });
  }

  ring(x, y, radius, color = 0xffffff, duration = 500, alpha = 0.35) {
    const r = this.scene.add.image(x, y, 'ring').setTint(color).setAlpha(alpha).setDepth(3050).setScale(0.1);
    this.scene.tweens.add({ targets: r, scale: (radius * 2) / 64, alpha: 0, duration, ease: 'Quad.easeOut', onComplete: () => r.destroy() });
  }

  muzzle(x, y, angle, big = false) {
    const m = this.scene.add.image(x, y, 'px4').setTint(0xfff2b0).setDepth(3100).setRotation(angle).setScale(big ? 2.2 : 1.4, big ? 1.2 : 0.8).setAlpha(0.95);
    this.scene.time.delayedCall(40, () => m.destroy());
  }

  explosion(x, y, radius) {
    this.shake(0.012, 220);
    this.ring(x, y, radius, 0xff8c5a, 320, 0.8);
    this.particles(x, y, { count: 18, color: 0xffd35a, speed: 160, life: 420, size: 2 });
    this.particles(x, y, { count: 12, color: 0xff6b35, speed: 90, life: 520, size: 3 });
    this.particles(x, y, { count: 10, color: 0x3b3a46, speed: 50, life: 800, size: 3 });
  }

  lightning(points) {
    const g = this.scene.add.graphics().setDepth(3100);
    g.lineStyle(2, 0xffffff, 1);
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
    g.lineStyle(1, 0x7fe3ff, 1);
    for (let i = 0; i < points.length - 1; i++) g.lineBetween(points[i][0], points[i][1], points[i + 1][0], points[i + 1][1]);
    this.scene.tweens.add({ targets: g, alpha: 0, duration: 180, onComplete: () => g.destroy() });
  }
}
