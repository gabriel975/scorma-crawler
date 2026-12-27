// @ts-check
/**
 * Phase 5 PR3 — biome traps with ≥0.8s telegraphs.
 * Triggered by players OR enemies; damage hits both.
 */
import { TILE, WORLD_ART_SCALE } from '../../config.js';
import { sfx } from '../../systems/sfx.js';
import {
  trapDefForBiome,
  serializeTrapState,
  MIN_TRAP_TELEGRAPH,
} from '../../systems/mapInteractivity.js';

export const RaidTraps = {
  initBiomeTraps() {
    this.biomeTraps = new Map();
    const biomeId = this.biome?.id;
    const def = trapDefForBiome(biomeId);
    this.biomeTrapDef = def;
    for (const raw of this.level?.biomeTraps || []) {
      const kind = raw.kind || def?.kind;
      const trapDef = def && kind === def.kind ? def : { ...def, kind, ...(raw.def || {}) };
      const telegraph = Math.max(MIN_TRAP_TELEGRAPH, trapDef?.telegraph ?? 1);
      const wx = raw.x * TILE + 8;
      const wy = raw.y * TILE + 8;
      const sprite = this.add.image(wx, wy, 'trap').setDepth(wy - 1).setAlpha(0.55);
      if (kind === 'flame_glyph') sprite.setTint(0xff6a2a);
      else if (kind === 'spore_trip') sprite.setTint(0xb6e35a);
      else if (kind === 'void_pulse') sprite.setTint(0x6a3cff);
      else sprite.setTint(0xffd35a);
      this.biomeTraps.set(raw.id, {
        id: raw.id,
        kind,
        x: raw.x,
        y: raw.y,
        wx,
        wy,
        sprite,
        def: { ...trapDef, telegraph },
        armed: true,
        coolingUntil: 0,
        telegraphUntil: 0,
        triggered: false,
        tripGlint: kind === 'spore_trip',
      });
    }
  },

  /** Host tick. */
  updateBiomeTraps(_dt) {
    if (this.training || !this.biomeTraps?.size) return;    const t = this.time_;
    for (const trap of this.biomeTraps.values()) {
      if (trap.coolingUntil > t) continue;
      if (trap.telegraphUntil > 0) {
        if (t >= trap.telegraphUntil) {
          this.resolveBiomeTrap(trap.id);
        }
        continue;
      }
      if (!trap.armed || !this.isAuthority) continue;
      if (this._biomeTrapOccupied(trap)) {
        this.triggerBiomeTrap(trap.id);
      }
    }
    // Cosmetic trip-line glint for spore traps
    for (const trap of this.biomeTraps.values()) {
      if (!trap.tripGlint || !trap.sprite) continue;
      trap.sprite.setAlpha(0.4 + 0.25 * Math.sin(t * 6));
    }
  },

  _biomeTrapOccupied(trap) {
    const r = 12;
    const me = this.me;
    if (me && !me.dead && !me.extracted && Math.hypot(me.x - trap.wx, me.y - trap.wy) <= r) return true;
    for (const rp of this.remote?.values?.() || []) {
      if (rp.dead || rp.extracted) continue;
      if (Math.hypot(rp.x - trap.wx, rp.y - trap.wy) <= r) return true;
    }
    for (const e of this.enemies.values()) {
      if (e.dead) continue;
      if (Math.hypot(e.x - trap.wx, e.y - trap.wy) <= r + 4) return true;
    }
    return false;
  },

  triggerBiomeTrap(id, fromNet = false) {
    const trap = this.biomeTraps?.get?.(id);
    if (!trap || trap.telegraphUntil > 0 || trap.coolingUntil > this.time_) return;
    if (!fromNet && !this.isAuthority) {
      this.req('trapTrigger', { id }, () => this.triggerBiomeTrap(id));
      return;
    }
    const tele = Math.max(MIN_TRAP_TELEGRAPH, trap.def?.telegraph ?? 1);
    trap.telegraphUntil = this.time_ + tele;
    trap.armed = false;
    // Visual telegraph
    const r = trap.def?.radius ?? 22;
    if (trap.kind === 'void_pulse') this.telegraphRing(trap.wx, trap.wy, 4, r, tele, fromNet);
    else this.telegraphCircle(trap.wx, trap.wy, r, tele, fromNet);
    if (trap.sprite) {
      trap.sprite.setAlpha(0.95);
      this.tweens?.add?.({ targets: trap.sprite, scale: 1.25 * WORLD_ART_SCALE, duration: tele * 1000, yoyo: true });
    }
    if (this.isAuthority && !fromNet) this.ev('trapTrigger', { id, until: trap.telegraphUntil, kind: trap.kind });
  },

  resolveBiomeTrap(id, fromNet = false) {
    const trap = this.biomeTraps?.get?.(id);
    if (!trap) return;
    trap.telegraphUntil = 0;
    trap.triggered = true;
    const d = trap.def || {};
    const r = d.radius ?? 22;
    const dmg = d.dmg ?? 10;
    const element = d.element || 'physical';
    sfx.playWorld(trap.kind === 'steam_vent' ? 'siren' : 'explode', trap.wx, trap.wy, this, { vol: 0.45 });
    this.fx.particles(trap.wx, trap.wy, {
      count: 10,
      color: element === 'void' ? 0x6a3cff : element === 'nature' ? 0xb6e35a : 0xff7a2a,
      speed: 60,
      life: 400,
    });

    const applyToPlayer = (p) => {
      if (!p || p.dead || p.extracted) return;
      if (Math.hypot(p.x - trap.wx, p.y - trap.wy) > r + 6) return;
      if (d.pull) {
        const a = Math.atan2(trap.wy - p.y, trap.wx - p.x);
        p.x += Math.cos(a) * d.pull;
        p.y += Math.sin(a) * d.pull;
        p.sprite?.setPosition?.(p.x, p.y);
      }
      const kx = d.knock ? Math.cos(Math.atan2(p.y - trap.wy, p.x - trap.wx)) * d.knock : 0;
      const ky = d.knock ? Math.sin(Math.atan2(p.y - trap.wy, p.x - trap.wx)) * d.knock : 0;
      p.takeDamage?.(dmg, { element, source: trap.kind, kx, ky });
      if (d.slow) p.slow = Math.max(p.slow || 0, d.slow);
      if (d.poison) p.poison = Math.max(p.poison || 0, d.slowDuration || 3);
    };

    applyToPlayer(this.me);
    if (this.isAuthority && !fromNet) {
      for (const e of this.enemies.values()) {
        if (e.dead) continue;
        if (Math.hypot(e.x - trap.wx, e.y - trap.wy) > r + (e.def?.size || 12) / 2) continue;
        if (d.pull) {
          const a = Math.atan2(trap.wy - e.y, trap.wx - e.x);
          e.x += Math.cos(a) * d.pull;
          e.y += Math.sin(a) * d.pull;
          e.sprite?.setPosition?.(e.x, e.y);
        }
        this.damageEnemy(e, {
          amount: dmg,
          element,
          isBullet: false,
          knock: d.knock || 0,
          angle: Math.atan2(e.y - trap.wy, e.x - trap.wx),
          from: 'trap',
          slow: d.slow || 0,
          burn: element === 'fire' ? 2 : 0,
        });
      }
      this.ev('trapTrigger', { id, resolve: true, kind: trap.kind });
    }

    trap.coolingUntil = this.time_ + (d.cooldown || 8);
    trap.armed = true;
    if (trap.sprite) trap.sprite.setAlpha(0.55).setScale(WORLD_ART_SCALE);
  },

  applyTrapTrigger(m) {
    if (!m?.id) return;
    if (m.resolve) this.resolveBiomeTrap(m.id, true);
    else {
      const trap = this.biomeTraps?.get?.(m.id);
      if (!trap) return;
      trap.telegraphUntil = m.until || (this.time_ + (trap.def?.telegraph || 1));
      trap.armed = false;
      const r = trap.def?.radius ?? 22;
      if (trap.kind === 'void_pulse') this.telegraphRing(trap.wx, trap.wy, 4, r, trap.def.telegraph, true);
      else this.telegraphCircle(trap.wx, trap.wy, r, trap.def?.telegraph || 1, true);
    }
  },

  applyTrapSnapshot(list) {
    for (const s of list || []) {
      const trap = this.biomeTraps?.get?.(s.id);
      if (!trap) continue;
      trap.armed = s.armed !== false;
      trap.coolingUntil = s.coolingUntil || 0;
      trap.telegraphUntil = s.telegraphUntil || 0;
      trap.triggered = !!s.triggered;
    }
  },

  getTrapSnap() {
    return serializeTrapState([...this.biomeTraps.values()]);
  },
};
