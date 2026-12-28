// @ts-check
/**
 * Phase 5 PR3 — upgraded biome hazards (host-authoritative).
 * Slag Surge / Spore Bloom / Magma Tremors / Astral Rift Pulse.
 */
import { TILE } from '../../config.js';
import { RULES } from '../../data/rules.js';
import { sfx } from '../../systems/sfx.js';
import {
  hazardDefForBiome,
  sporeBloomRingCount,
  serializeHazardState,
} from '../../systems/mapInteractivity.js';
import { DEPTH_MIASMA_HAZARD } from './constants.js';
import { refreshSporeBloomSlow } from '../../systems/playerStatus.js';
import { T } from '../../gen/cave.js';
import { lowFxEnabled } from '../../systems/animJuice.js';
import { getRenderQuality } from '../../systems/renderQuality.js';
import { save } from '../../systems/save.js';

/**
 * @param {any} scene
 * @param {number} wx
 * @param {number} wy
 * @param {number} dmg
 * @param {object} opts
 */
function hurtAt(scene, wx, wy, dmg, opts = {}) {
  const r = opts.radius ?? 10;
  const me = scene.me;
  if (me && !me.dead && !me.extracted && Math.hypot(me.x - wx, me.y - wy) <= r + 6) {
    me.takeDamage(dmg, {
      element: opts.element || 'fire',
      source: opts.source || 'hazard',
      silent: !!opts.silent,
      kx: opts.kx || 0,
      ky: opts.ky || 0,
    });
    if (opts.burn && me.applyBurn) me.applyBurn?.(opts.burnDps || RULES.combat?.burnDps || 5, opts.burnDur || 3);
    else if (opts.burn) me.burn = Math.max(me.burn || 0, opts.burnDur || 3);
  }
  if (!scene.isAuthority) return;
  for (const e of scene.enemies.values()) {
    if (e.dead) continue;
    if (Math.hypot(e.x - wx, e.y - wy) > r + (e.def?.size || 12) / 2) continue;
    scene.damageEnemy(e, {
      amount: dmg,
      element: opts.element || 'fire',
      isBullet: false,
      from: 'hazard',
      status: true,
      burn: opts.burn ? (opts.burnDur || 3) : 0,
      burnDps: opts.burnDps || RULES.combat?.burnDps || 5,
    });
  }
}

export const RaidHazards = {
  initBiomeHazards() {
    const biomeId = this.biome?.id;
    const def = hazardDefForBiome(biomeId);
    this.hazardDef = def;
    this.hazardState = {
      id: def?.id || null,
      stage: 0,
      active: false,
      nextPulseAt: def ? def.startAt : Infinity,
      pulseUntil: 0,
      telegraphUntil: 0,
      rings: 0,
      clearedUntil: 0,
      miasmaThick: false,
    };
    this.hazardMarkers = (this.level?.hazardMarkers || []).slice();
    this.hazardSafe = new Set((this.level?.hazardSafe || []).map(([x, y]) => `${x},${y}`));
    this.hazardGfx = this.add.graphics().setDepth(DEPTH_MIASMA_HAZARD + 1);
    this.slagGfx = this.add.graphics().setDepth(1.2);
    this._hazardTickAcc = 0;
    this._slagTiles = [];
    if (this.biome?.liquid === 'slag' && this.level?.grid) {
      const slagAt = (x, y) => x >= 0 && y >= 0 && x < this.level.w && y < this.level.h
        && this.level.grid[y * this.level.w + x] === T.WATER;
      for (let y = 0; y < this.level.h; y++) {
        for (let x = 0; x < this.level.w; x++) {
          if (!slagAt(x, y)) continue;
          this._slagTiles.push({
            x, y,
            n: !slagAt(x, y - 1),
            s: !slagAt(x, y + 1),
            w: !slagAt(x - 1, y),
            e: !slagAt(x + 1, y),
          });
        }
      }
    }
    // Keep legacy miasma start aligned with new hazard start times.
    if (def) this.hazardStart = def.startAt;
  },

  /** Host tick — call from RaidScene update. */
  updateBiomeHazards(dt) {
    if (this.training || !this.hazardDef || !this.isAuthority) {
      this.drawBiomeHazards();
      return;
    }
    const t = this.time_;
    const def = this.hazardDef;
    const st = this.hazardState;
    if (t < def.startAt) {
      this.drawBiomeHazards();
      return;
    }
    if (!st.active) {
      st.active = true;
      st.stage = 1;
      this.hud.message(`${def.label.toUpperCase()}`, 'big red');
      sfx.play('siren');
      this.ev('hazardPulse', { id: def.id, phase: 'start', stage: st.stage });
    }

    if (def.id === 'slag_surge') this._tickSlagSurge(dt, t, def, st);
    else if (def.id === 'spore_bloom') this._tickSporeBloom(dt, t, def, st);
    else if (def.id === 'magma_tremors') this._tickMagmaTremors(dt, t, def, st);
    else if (def.id === 'astral_rift') this._tickAstralRift(dt, t, def, st);

    this.drawBiomeHazards();
  },

  _tickSlagSurge(dt, t, def, st) {
    if (t >= st.nextPulseAt && st.telegraphUntil <= 0 && st.pulseUntil <= 0) {
      st.telegraphUntil = t + def.telegraph;
      st.stage += 1;
      this.ev('hazardPulse', { id: def.id, phase: 'telegraph', stage: st.stage, until: st.telegraphUntil });
      this.hud.message('Conveyors glowing — slag incoming', 'red');
    }
    if (st.telegraphUntil > 0 && t >= st.telegraphUntil) {
      st.telegraphUntil = 0;
      st.pulseUntil = t + def.duration;
      st.nextPulseAt = t + def.interval;
      this.ev('hazardPulse', { id: def.id, phase: 'active', stage: st.stage, until: st.pulseUntil });
      sfx.play('collapse', { vol: 0.5 });
    }
    if (st.pulseUntil > 0) {
      this._hazardTickAcc += dt;
      if (this._hazardTickAcc >= def.tick) {
        this._hazardTickAcc = 0;
        for (const m of this.hazardMarkers) {
          if (m.kind !== 'slag_lane' && m.kind !== 'slag_channel') continue;
          const wx = m.x * TILE + 8;
          const wy = m.y * TILE + 8;
          if (this.hazardSafe.has(`${m.x},${m.y}`)) continue;
          hurtAt(this, wx, wy, def.dmg, { radius: 10, element: 'fire', burn: true, source: 'slag_surge', silent: true });
        }
      }
      if (t >= st.pulseUntil) st.pulseUntil = 0;
    }
    this.hazardText = st.pulseUntil > 0 ? 'SLAG SURGE' : (st.telegraphUntil > 0 ? 'SLAG WARNING' : 'Slag Surge armed');
  },

  _tickSporeBloom(dt, t, def, st) {
    const rings = sporeBloomRingCount(t, def.startAt, def.interval);
    if (rings > st.rings) {
      st.rings = rings;
      st.stage = rings;
      this.ev('hazardPulse', { id: def.id, phase: 'grow', stage: st.stage, rings });
      this.hud.message(`Spore bloom expands (ring ${rings})`, 'red');
    }
    // Fire/burning clears clouds temporarily.
    if (this.burns?.length) {
      for (const b of this.burns) {
        for (const m of this.hazardMarkers) {
          if (m.kind !== 'spore_vent') continue;
          const wx = m.x * TILE + 8;
          const wy = m.y * TILE + 8;
          if (Math.hypot(b.x - wx, b.y - wy) < 40) {
            st.clearedUntil = Math.max(st.clearedUntil, t + def.fireClearSec);
          }
        }
      }
    }
    const cleared = st.clearedUntil > t;
    if (!cleared) {
      this._hazardTickAcc += dt;
      if (this._hazardTickAcc >= 1) {
        this._hazardTickAcc = 0;
        const me = this.me;
        if (me && !me.dead && this._inSporeCloud(me.x, me.y, st.rings)) {
          me.takeDamage(def.dmgPerSec, { element: 'nature', source: 'spore_bloom', silent: true });
          refreshSporeBloomSlow(me, def.moveSlow);
          me.inSporeBloom = true;
        } else if (me) me.inSporeBloom = false;
        for (const e of this.enemies.values()) {
          if (e.dead || !this._inSporeCloud(e.x, e.y, st.rings)) continue;
          this.damageEnemy(e, { amount: def.dmgPerSec, element: 'nature', isBullet: false, from: 'hazard', status: true });
        }
      }
    } else if (this.me) this.me.inSporeBloom = false;
    this.hazardText = cleared ? 'Spore Bloom (cleared)' : `Spore Bloom · ring ${st.rings}`;
  },

  _inSporeCloud(wx, wy, rings) {
    if (!rings) return false;
    for (const m of this.hazardMarkers) {
      if (m.kind !== 'spore_vent') continue;
      const cx = m.x * TILE + 8;
      const cy = m.y * TILE + 8;
      if (Math.hypot(wx - cx, wy - cy) <= rings * 36) return true;
    }
    return false;
  },

  _tickMagmaTremors(dt, t, def, st) {
    st.miasmaThick = true;
    if (t >= st.nextPulseAt && st.telegraphUntil <= 0 && st.pulseUntil <= 0) {
      st.telegraphUntil = t + def.telegraph;
      st.stage += 1;
      this.ev('hazardPulse', { id: def.id, phase: 'telegraph', stage: st.stage, until: st.telegraphUntil });
    }
    if (st.telegraphUntil > 0 && t >= st.telegraphUntil) {
      st.telegraphUntil = 0;
      st.pulseUntil = t + def.duration;
      st.nextPulseAt = t + def.interval;
      this.ev('hazardPulse', { id: def.id, phase: 'active', stage: st.stage, until: st.pulseUntil });
      sfx.play('collapse', { vol: 0.55 });
      this.fx.shake(0.008, 250);
    }
    if (st.pulseUntil > 0) {
      this._hazardTickAcc += dt;
      if (this._hazardTickAcc >= def.tick) {
        this._hazardTickAcc = 0;
        for (const m of this.hazardMarkers) {
          if (m.kind !== 'lava_crack') continue;
          hurtAt(this, m.x * TILE + 8, m.y * TILE + 8, def.dmg, {
            radius: 12, element: 'fire', burn: true, source: 'magma_tremors', silent: true,
          });
        }
      }
      if (t >= st.pulseUntil) st.pulseUntil = 0;
    }
    this.hazardText = st.pulseUntil > 0 ? 'MAGMA FISSURES' : 'Magma Tremors';
  },

  _tickAstralRift(dt, t, def, st) {
    if (t >= st.nextPulseAt && st.telegraphUntil <= 0 && st.pulseUntil <= 0) {
      st.telegraphUntil = t + def.telegraph;
      st.stage += 1;
      this.ev('hazardPulse', { id: def.id, phase: 'telegraph', stage: st.stage, until: st.telegraphUntil });
      for (const m of this.hazardMarkers) {
        if (m.kind !== 'astral_rift') continue;
        this.telegraphRing(m.x * TILE + 8, m.y * TILE + 8, 8, 48, def.telegraph, false);
      }
    }
    if (st.telegraphUntil > 0 && t >= st.telegraphUntil) {
      st.telegraphUntil = 0;
      st.pulseUntil = t + 0.35;
      st.nextPulseAt = t + def.interval;
      this.ev('hazardPulse', { id: def.id, phase: 'pulse', stage: st.stage });
      sfx.play('explode', { vol: 0.45 });
      for (const m of this.hazardMarkers) {
        if (m.kind !== 'astral_rift') continue;
        const cx = m.x * TILE + 8;
        const cy = m.y * TILE + 8;
        // Pull then edge damage.
        const me = this.me;
        if (me && !me.dead && !me.extracted) {
          const d = Math.hypot(me.x - cx, me.y - cy);
          if (d > 4 && d < 72) {
            const a = Math.atan2(cy - me.y, cx - me.x);
            me.x += Math.cos(a) * Math.min(def.pullPx, d);
            me.y += Math.sin(a) * Math.min(def.pullPx, d);
            me.sprite?.setPosition?.(me.x, me.y);
          }
          const edge = Math.abs(d - 40);
          if (edge < 14 && !this.hazardSafe.has(`${Math.floor(me.x / TILE)},${Math.floor(me.y / TILE)}`)) {
            me.takeDamage(def.ringDmg, { element: def.element, source: 'astral_rift' });
          }
        }
        for (const e of this.enemies.values()) {
          if (e.dead) continue;
          const d = Math.hypot(e.x - cx, e.y - cy);
          if (d > 4 && d < 72) {
            const a = Math.atan2(cy - e.y, cx - e.x);
            e.x += Math.cos(a) * Math.min(def.pullPx, d);
            e.y += Math.sin(a) * Math.min(def.pullPx, d);
            e.sprite?.setPosition?.(e.x, e.y);
          }
          if (Math.abs(d - 40) < 14) {
            this.damageEnemy(e, { amount: def.ringDmg, element: def.element, isBullet: false, from: 'hazard' });
          }
        }
      }
    }
    if (st.pulseUntil > 0 && t >= st.pulseUntil) st.pulseUntil = 0;
    this.hazardText = st.telegraphUntil > 0 ? 'ASTRAL RIFT' : 'Astral Rift Pulse';
  },

  /** Client apply from net / snapshot. */
  applyHazardPulse(m) {
    if (!m || !this.hazardState) return;
    const st = this.hazardState;
    if (m.stage != null) st.stage = m.stage;
    if (m.rings != null) st.rings = m.rings;
    if (m.phase === 'start') st.active = true;
    if (m.phase === 'telegraph' && m.until) st.telegraphUntil = m.until;
    if ((m.phase === 'active' || m.phase === 'pulse') && m.until) st.pulseUntil = m.until;
    if (m.phase === 'active' || m.phase === 'pulse' || m.phase === 'grow') st.active = true;
    this.drawBiomeHazards();
  },

  applyHazardSnapshot(snap) {
    if (!snap || !this.hazardState) return;
    Object.assign(this.hazardState, {
      id: snap.id ?? this.hazardState.id,
      stage: snap.stage | 0,
      active: !!snap.active,
      nextPulseAt: snap.nextPulseAt || this.hazardState.nextPulseAt,
      pulseUntil: snap.pulseUntil || 0,
      telegraphUntil: snap.telegraphUntil || 0,
      rings: snap.rings | 0,
      clearedUntil: snap.clearedUntil || 0,
      miasmaThick: !!snap.miasmaThick,
    });
  },

  getHazardSnap() {
    return serializeHazardState(this.hazardState);
  },

  /** Vision multiplier from active biome hazards. */
  biomeHazardVisionMul() {
    const def = this.hazardDef;
    const st = this.hazardState;
    if (!def || !st?.active) return 1;
    if (def.id === 'spore_bloom' && this.me?.inSporeBloom && !(st.clearedUntil > this.time_)) {
      return def.visionMul ?? 0.7;
    }
    if (def.id === 'magma_tremors' && st.miasmaThick) {
      return 1 - (def.miasmaVisionCut ?? 0.2);
    }
    return 1;
  },

  slagParticlesEnabled() {
    if (lowFxEnabled()) return false;
    const mode = getRenderQuality()?.getMode?.() || save.data?.settings?.graphics;
    return mode !== 'performance';
  },

  drawSlagPool() {
    const g = this.slagGfx;
    if (!g) return;
    g.clear();
    if (!this._slagTiles?.length) return;
    const t = this.time_ || 0;
    const view = this.cameras?.main?.worldView;
    const particles = this.slagParticlesEnabled();
    // Slow pulse between deep orange and bright yellow, confined to each pool tile.
    const pulse = 0.5 + 0.5 * Math.sin(t * 1.7);
    const mix = (a, b) => Math.round(a + (b - a) * pulse);
    if (!this._slagSet || this._slagSetSize !== this._slagTiles.length) {
      this._slagSet = new Set(this._slagTiles.map((tile) => `${tile.x},${tile.y}`));
      this._slagSetSize = this._slagTiles.length;
    }
    const slagAt = (x, y) => this._slagSet.has(`${x},${y}`);
    const paintOnSlag = (px, py, w, h) => {
      const x0 = Math.floor(px / TILE);
      const y0 = Math.floor(py / TILE);
      const x1 = Math.floor((px + w - 1) / TILE);
      const y1 = Math.floor((py + h - 1) / TILE);
      for (let ty = y0; ty <= y1; ty++) {
        for (let tx = x0; tx <= x1; tx++) {
          if (!slagAt(tx, ty)) continue;
          const left = Math.max(px, tx * TILE);
          const top = Math.max(py, ty * TILE);
          const right = Math.min(px + w, tx * TILE + TILE);
          const bottom = Math.min(py + h, ty * TILE + TILE);
          if (right > left && bottom > top) g.fillRect(left, top, right - left, bottom - top);
        }
      }
    };
    for (const tile of this._slagTiles) {
      const tx = tile.x;
      const ty = tile.y;
      const wx = tx * TILE;
      const wy = ty * TILE;
      if (view && !view.contains(wx + 8, wy + 8)) continue;
      const wave = 0.5 + 0.5 * Math.sin(t * 1.15 + tx * 0.55 + ty * 0.35);
      const heat = pulse * 0.72 + wave * 0.28;
      const base = (mix(0xc4, 0xff) << 16) | (Math.round(0x3a + (0xb0 - 0x3a) * heat) << 8) | Math.round(0x08 + (0x28 - 0x08) * heat);
      g.fillStyle(base, 0.96);
      g.fillRect(wx, wy, TILE, TILE);
      if (tile.n || tile.s || tile.w || tile.e) {
        const jag = (tx * 5 + ty * 3) % 3;
        g.fillStyle(0x1a0c06, 0.96);
        if (tile.n) g.fillRect(wx, wy, TILE, 3 + (jag === 0 ? 1 : 0));
        if (tile.s) g.fillRect(wx, wy + TILE - (3 + (jag === 1 ? 1 : 0)), TILE, 3 + (jag === 1 ? 1 : 0));
        if (tile.w) g.fillRect(wx, wy, 3 + (jag === 2 ? 1 : 0), TILE);
        if (tile.e) g.fillRect(wx + TILE - (3 + (jag === 0 ? 1 : 0)), wy, 3 + (jag === 0 ? 1 : 0), TILE);
      }
    }
    // Flowing hot streaks, irregular crust, and bright cracks. Placement is hashed so it does not tile.
    const hash = (n) => {
      let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
      x ^= x >>> 13;
      return (x >>> 0) / 4294967296;
    };
    g.fillStyle((mix(0xff, 0xff) << 16) | (Math.round(0x86 + 0x48 * pulse) << 8) | Math.round(0x18 + 0x3a * pulse), 0.42);
    for (let i = 0; i < this._slagTiles.length; i++) {
      const tile = this._slagTiles[i];
      if (hash(tile.x * 31 + tile.y * 17) < 0.45) continue;
      const px = tile.x * TILE + Math.round(hash(i + 3) * 6);
      const py = tile.y * TILE + 4 + Math.round(Math.sin(t * 1.1 + tile.x * 0.7 + tile.y) * 3);
      paintOnSlag(px, py, 9 + Math.round(hash(i + 9) * 6), 2);
    }
    g.fillStyle(0x241006, 0.94);
    for (let i = 0; i < this._slagTiles.length; i++) {
      const tile = this._slagTiles[i];
      const roll = hash(tile.x * 73 + tile.y * 41 + 11);
      if (roll < 0.62) continue;
      const drift = Math.round(Math.sin(t * 0.45 + tile.x + tile.y) * 1.5);
      const px = tile.x * TILE + 1 + Math.round(hash(tile.x + tile.y * 9) * 5) + drift;
      const py = tile.y * TILE + 1 + Math.round(hash(tile.y + tile.x * 5) * 5);
      const w = 6 + Math.round(roll * 8);
      const h = 4 + Math.round(hash(tile.x * 3 + tile.y) * 5);
      paintOnSlag(px, py, w, h);
      paintOnSlag(px + 3, py + h - 1, Math.max(3, w - 4), 3);
    }
    g.fillStyle(0xfff4b8, 0.7 + 0.25 * pulse);
    for (let i = 0; i < this._slagTiles.length; i++) {
      const tile = this._slagTiles[i];
      if (hash(tile.x * 19 + tile.y * 29 + 5) < 0.55) continue;
      const px = tile.x * TILE + 2 + Math.round(hash(i + 21) * 6);
      const py = tile.y * TILE + 3 + Math.round(hash(i + 27) * 6);
      paintOnSlag(px, py, 6 + Math.round(hash(i + 4) * 5), 1);
      paintOnSlag(px + 2, py + 1, 4 + Math.round(hash(i + 8) * 4), 1);
    }
    // Bubbles stay visible in Performance mode; spark flecks are the only particle extra.
    for (let i = 0; i < this._slagTiles.length; i++) {
      const tile = this._slagTiles[i];
      if (hash(tile.x * 13 + tile.y * 23) < 0.5) continue;
      const phase = t * 2.1 + tile.x * 1.4 + tile.y;
      const rise = (Math.sin(phase) + 1) * 2.2;
      const bx = tile.x * TILE + 4 + Math.round(hash(tile.x * 7 + tile.y) * 7);
      const by = tile.y * TILE + 5 + rise;
      const radius = 1.8 + 0.8 * (0.5 + 0.5 * Math.sin(phase * 1.4));
      g.fillStyle(0xfff8d0, 0.9);
      g.fillCircle(bx, by, radius);
      g.fillStyle(0xff7a14, 0.6);
      g.fillCircle(bx, by, Math.max(0.7, radius - 1.2));
      if (particles && hash(tile.x + tile.y + Math.floor(t * 2)) > 0.7) {
        g.fillStyle(0xfff8d0, 0.8);
        g.fillCircle(bx + 3, by - 3, 1.1);
      }
    }
  },

  drawBiomeHazards() {
    this.drawSlagPool();
    const g = this.hazardGfx;
    if (!g) return;
    g.clear();
    const st = this.hazardState;
    const def = this.hazardDef;
    if (!def || !st) return;
    const view = this.cameras?.main?.worldView;
    const inView = (wx, wy) => !view || view.contains(wx, wy);

    if (def.id === 'slag_surge') {
      const telegraph = st.telegraphUntil > this.time_;
      const active = st.pulseUntil > this.time_;
      for (const m of this.hazardMarkers) {
        if (m.kind !== 'slag_lane' && m.kind !== 'slag_channel') continue;
        if (this.hazardSafe.has(`${m.x},${m.y}`)) continue;
        const wx = m.x * TILE;
        const wy = m.y * TILE;
        if (!inView(wx + 8, wy + 8)) continue;
        if (telegraph) g.fillStyle(0xff7a2a, 0.35);
        else if (active) g.fillStyle(0xc2410c, 0.55);
        else continue;
        g.fillRect(wx, wy, TILE, TILE);
      }
    } else if (def.id === 'spore_bloom' && st.rings > 0 && !(st.clearedUntil > this.time_)) {
      g.fillStyle(0xb6e35a, 0.22);
      for (const m of this.hazardMarkers) {
        if (m.kind !== 'spore_vent') continue;
        const cx = m.x * TILE + 8;
        const cy = m.y * TILE + 8;
        if (!inView(cx, cy)) continue;
        g.fillCircle(cx, cy, st.rings * 36);
      }
    } else if (def.id === 'magma_tremors') {
      const telegraph = st.telegraphUntil > this.time_;
      const active = st.pulseUntil > this.time_;
      for (const m of this.hazardMarkers) {
        if (m.kind !== 'lava_crack') continue;
        const wx = m.x * TILE;
        const wy = m.y * TILE;
        if (!inView(wx + 8, wy + 8)) continue;
        if (telegraph) g.fillStyle(0xff4d1a, 0.4);
        else if (active) g.fillStyle(0xff2200, 0.65);
        else g.fillStyle(0x5a2010, 0.25);
        g.fillRect(wx + 2, wy + 6, TILE - 4, 4);
      }
    } else if (def.id === 'astral_rift') {
      for (const m of this.hazardMarkers) {
        if (m.kind !== 'astral_rift') continue;
        const cx = m.x * TILE + 8;
        const cy = m.y * TILE + 8;
        if (!inView(cx, cy)) continue;
        g.lineStyle(2, 0x6a3cff, st.telegraphUntil > this.time_ ? 0.8 : 0.35);
        g.strokeCircle(cx, cy, 20);
      }
      // Brass safe-lane markers
      g.fillStyle(0xd8b25a, 0.2);
      for (const key of this.hazardSafe) {
        const [sx, sy] = key.split(',').map(Number);
        if (!inView(sx * TILE + 8, sy * TILE + 8)) continue;
        g.fillRect(sx * TILE + 4, sy * TILE + 4, 8, 8);
      }
    }
  },
};
