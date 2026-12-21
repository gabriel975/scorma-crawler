// Wave A (#2) — Projected 3D floating damage numbers & overhead enemy HP bars.
// Uses a lightweight pooled DOM overlay below #ui (`pointer-events: none`).
// Safe no-op when running in headless Node without a DOM.

import * as THREE from 'three';
import { worldToXZ } from './renderer.js';

const MAX_HP_BARS = 16;
const MAX_DMG_NUMS = 24;
const HP_BAR_MAX_DIST = 14;
const DMG_LIFE = 0.65;

export class ThreeOverlay {
  constructor(container = null) {
    this.container = container;
    this.root = null;
    this._dmgPool = [];
    this._dmgActive = [];
    this._hpPool = [];
    this._tmp = new THREE.Vector3();
    this.disposed = false;

    if (typeof document !== 'undefined') {
      const root = document.createElement('div');
      root.className = 'raid-3d-overlay';
      root.setAttribute('aria-hidden', 'true');
      const parent = container || document.getElementById('app') || document.body;
      parent.appendChild(root);
      this.root = root;
    }
  }

  _acquireDmgEl() {
    if (this._dmgPool.length) return this._dmgPool.pop();
    const el = document.createElement('div');
    el.className = 'd3-dmg';
    this.root.appendChild(el);
    return el;
  }

  _acquireHpEl(i) {
    while (this._hpPool.length <= i) {
      const wrap = document.createElement('div');
      wrap.className = 'd3-hp';
      const fill = document.createElement('div');
      fill.className = 'd3-hp-fill';
      wrap.appendChild(fill);
      wrap.hidden = true;
      this.root.appendChild(wrap);
      this._hpPool.push({ wrap, fill });
    }
    return this._hpPool[i];
  }

  spawnDamageNumber(worldX, worldY, text, color = '#ffffff', isCrit = false) {
    if (this.disposed || !this.root) return;
    if (this._dmgActive.length >= MAX_DMG_NUMS) {
      const old = this._dmgActive.shift();
      old.el.hidden = true;
      this._dmgPool.push(old.el);
    }
    const el = this._acquireDmgEl();
    el.textContent = String(text);
    el.style.color = color || '#ffffff';
    el.classList.toggle('crit', Boolean(isCrit));
    el.hidden = false;
    el.style.opacity = '1';
    this._dmgActive.push({
      el,
      x: worldX + (Math.random() - 0.5) * 6,
      y: worldY + (Math.random() - 0.5) * 6,
      elev: 1.35 + Math.random() * 0.2,
      life: DMG_LIFE,
      maxLife: DMG_LIFE,
    });
  }

  update(dt, camera, enemies, width, height) {
    if (this.disposed || !this.root || !camera) return;
    const w = width || this.container?.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 1280);
    const h = height || this.container?.clientHeight || (typeof window !== 'undefined' ? window.innerHeight : 720);
    const v = this._tmp;

    // 1. Floating damage numbers
    for (let i = this._dmgActive.length - 1; i >= 0; i--) {
      const d = this._dmgActive[i];
      d.life -= dt;
      d.elev += dt * 1.1;
      if (d.life <= 0) {
        d.el.hidden = true;
        this._dmgPool.push(d.el);
        this._dmgActive.splice(i, 1);
        continue;
      }
      const pos = worldToXZ(d.x, d.y, d.elev);
      v.set(pos.x, pos.y, pos.z).project(camera);
      if (v.z > 1 || v.z < -1) {
        d.el.hidden = true;
        continue;
      }
      const sx = (v.x * 0.5 + 0.5) * w;
      const sy = (-v.y * 0.5 + 0.5) * h;
      d.el.hidden = false;
      d.el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -50%)`;
      d.el.style.opacity = String(Math.max(0, d.life / d.maxLife).toFixed(2));
    }

    // 2. Overhead HP bars for damaged enemies, elites, and bosses
    let used = 0;
    if (Array.isArray(enemies)) {
      const camX = camera.position.x;
      const camZ = camera.position.z;
      for (let i = 0; i < enemies.length && used < MAX_HP_BARS; i++) {
        const e = enemies[i];
        if (!e || !(e.maxHp > 0)) continue;
        const damaged = e.hp < e.maxHp;
        if (!damaged && !e.isElite && !e.isBoss) continue;
        const elev = e.isBoss ? 2.4 : e.isElite ? 1.65 : 1.3;
        const pos = worldToXZ(e.x, e.y, elev);
        const dist = Math.hypot(pos.x - camX, pos.z - camZ);
        if (dist > HP_BAR_MAX_DIST) continue;
        v.set(pos.x, pos.y, pos.z).project(camera);
        if (v.z > 1 || v.z < -1 || v.x < -1.05 || v.x > 1.05 || v.y < -1.05 || v.y > 1.05) continue;

        const sx = (v.x * 0.5 + 0.5) * w;
        const sy = (-v.y * 0.5 + 0.5) * h;
        const pct = Math.max(0, Math.min(1, e.hp / e.maxHp));
        const bar = this._acquireHpEl(used++);
        bar.wrap.hidden = false;
        bar.wrap.classList.toggle('boss', Boolean(e.isBoss));
        bar.wrap.classList.toggle('elite', Boolean(e.isElite && !e.isBoss));
        bar.wrap.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -100%)`;
        bar.fill.style.width = `${(pct * 100).toFixed(1)}%`;
      }
    }
    for (let i = used; i < this._hpPool.length; i++) {
      this._hpPool[i].wrap.hidden = true;
    }
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this._dmgActive = [];
    this._dmgPool = [];
    this._hpPool = [];
    this.root?.remove?.();
    this.root = null;
  }
}
