// @ts-check
/**
 * Phase 5 PR3 — biome traps.
 * Hidden until stepped on, then telegraph, fire once, and remain spent.
 * Player-placed trap tools are unchanged (RaidCombatLoop).
 */
import { TILE, WORLD_ART_SCALE } from '../../config.js';
import { sfx } from '../../systems/sfx.js';
import {
  trapDefForBiome,
  serializeTrapState,
  MIN_TRAP_TELEGRAPH,
} from '../../systems/mapInteractivity.js';
import { applySporeTrapEffects } from '../../systems/playerStatus.js';

function applyTrapVisual(trap) {
  if (!trap?.sprite) return;
  if (trap.spent) {
    trap.sprite.setVisible(true);
    trap.sprite.setAlpha(0.7);
    trap.sprite.setTint(0x3a3030);
    trap.sprite.setScale(WORLD_ART_SCALE);
    return;
  }
  if (trap.telegraphUntil > 0 || trap.revealed) {
    trap.sprite.setVisible(true);
    trap.sprite.setAlpha(0.95);
    return;
  }
  trap.sprite.setVisible(false);
  trap.sprite.setAlpha(0);
}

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
      const sprite = this.add.image(wx, wy, 'trap').setDepth(wy - 1).setAlpha(0).setVisible(false);
      if (kind === 'flame_glyph') sprite.setTint(0xff6a2a);
      else if (kind === 'spore_trip') sprite.setTint(0xb6e35a);
      else if (kind === 'void_pulse') sprite.setTint(0x6a3cff);
      else sprite.setTint(0xffd35a);
      const trap = {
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
        revealed: false,
        spent: false,
        tripGlint: false,
      };
      this.biomeTraps.set(raw.id, trap);
      applyTrapVisual(trap);
    }
  },

  /** Host tick. */
  updateBiomeTraps(_dt) {
    if (this.training || !this.biomeTraps?.size) return;
    const t = this.time_;
    for (const trap of this.biomeTraps.values()) {
      if (trap.spent) {
        applyTrapVisual(trap);
        continue;
      }
      if (trap.telegraphUntil > 0) {
        if (t >= trap.telegraphUntil) {
          this.resolveBiomeTrap(trap.id);
        } else {
          applyTrapVisual(trap);
        }
        continue;
      }
      applyTrapVisual(trap);
      if (!trap.armed || !this.isAuthority) continue;
      if (this._biomeTrapOccupied(trap)) {
        this.triggerBiomeTrap(trap.id);
      }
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
    if (!trap || trap.spent || trap.telegraphUntil > 0) return;
    if (!fromNet && !this.isAuthority) {
      this.req('trapTrigger', { id }, () => this.triggerBiomeTrap(id));
      return;
    }
    const tele = Math.max(MIN_TRAP_TELEGRAPH, trap.def?.telegraph ?? 1);
    trap.telegraphUntil = this.time_ + tele;
    trap.armed = false;
    trap.revealed = true;
    applyTrapVisual(trap);
    const r = trap.def?.radius ?? 22;
    if (trap.kind === 'void_pulse') this.telegraphRing(trap.wx, trap.wy, 4, r, tele, fromNet);
    else this.telegraphCircle(trap.wx, trap.wy, r, tele, fromNet);
    if (trap.sprite) {
      this.tweens?.add?.({ targets: trap.sprite, scale: 1.25 * WORLD_ART_SCALE, duration: tele * 1000, yoyo: true });
    }
    if (this.isAuthority && !fromNet) this.ev('trapTrigger', { id, until: trap.telegraphUntil, kind: trap.kind });
  },

  /**
   * Apply trap status effects. Kept isolated so Conservatory slow/poison
   * can be combined with a later spore-trap fix without rewriting resolve.
   */
  applyBiomeTrapEffects(trap, target, dmg, element) {
    const d = trap.def || {};
    if (!target) return;
    if (d.slow) target.slow = Math.max(target.slow || 0, d.slow);
    if (d.poison) target.poison = Math.max(target.poison || 0, d.slowDuration || 3);
    void dmg;
    void element;
  },

  resolveBiomeTrap(id, fromNet = false) {
    const trap = this.biomeTraps?.get?.(id);
    if (!trap || trap.spent) return;
    trap.telegraphUntil = 0;
    trap.triggered = true;
    trap.spent = true;
    trap.armed = false;
    trap.revealed = true;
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
        const nx = p.x + Math.cos(a) * d.pull;
        const ny = p.y + Math.sin(a) * d.pull;
        p.sprite?.setPosition?.(nx, ny);
        p.sprite?.body?.reset?.(nx, ny);
        p.avatar?.setVisual?.(nx, ny, p.aim, false);
      }
      const kx = d.knock ? Math.cos(Math.atan2(p.y - trap.wy, p.x - trap.wx)) * d.knock : 0;
      const ky = d.knock ? Math.sin(Math.atan2(p.y - trap.wy, p.x - trap.wx)) * d.knock : 0;
      p.takeDamage?.(dmg, { element, source: trap.kind, kx, ky });
      if (trap.kind === 'spore_trip' && (d.slow || d.poison)) {
        applySporeTrapEffects(p, d, trap.kind);
      } else {
        this.applyBiomeTrapEffects(trap, p, dmg, element);
      }
    };

    applyToPlayer(this.me);
    if (this.isAuthority && !fromNet) {
      for (const e of this.enemies.values()) {
        if (e.dead) continue;
        if (Math.hypot(e.x - trap.wx, e.y - trap.wy) > r + (e.def?.size || 12) / 2) continue;
        if (d.pull) {
          const a = Math.atan2(trap.wy - e.y, trap.wx - e.x);
          const nx = e.x + Math.cos(a) * d.pull;
          const ny = e.y + Math.sin(a) * d.pull;
          e.sprite?.setPosition?.(nx, ny);
          e.sprite?.body?.reset?.(nx, ny);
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
      this.ev('trapTrigger', { id, resolve: true, kind: trap.kind, spent: true });
    }

    trap.coolingUntil = 0;
    applyTrapVisual(trap);
  },

  applyTrapTrigger(m) {
    if (!m?.id) return;
    if (m.resolve) this.resolveBiomeTrap(m.id, true);
    else {
      const trap = this.biomeTraps?.get?.(m.id);
      if (!trap || trap.spent) return;
      trap.telegraphUntil = m.until || (this.time_ + (trap.def?.telegraph || 1));
      trap.armed = false;
      trap.revealed = true;
      applyTrapVisual(trap);
      const r = trap.def?.radius ?? 22;
      if (trap.kind === 'void_pulse') this.telegraphRing(trap.wx, trap.wy, 4, r, trap.def?.telegraph ?? 1, true);
      else this.telegraphCircle(trap.wx, trap.wy, r, trap.def?.telegraph || 1, true);
    }
  },

  applyTrapSnapshot(list) {
    for (const s of list || []) {
      const trap = this.biomeTraps?.get?.(s.id);
      if (!trap) continue;
      trap.armed = s.armed !== false && !s.spent;
      trap.coolingUntil = s.coolingUntil || 0;
      trap.telegraphUntil = s.telegraphUntil || 0;
      trap.triggered = !!s.triggered;
      trap.spent = !!s.spent || (!!s.triggered && s.armed === false && !(s.telegraphUntil > 0));
      trap.revealed = !!s.revealed || trap.spent || trap.telegraphUntil > 0;
      if (trap.spent) {
        trap.armed = false;
        trap.telegraphUntil = 0;
      }
      applyTrapVisual(trap);
    }
  },

  getTrapSnap() {
    return serializeTrapState([...this.biomeTraps.values()]);
  },
};
