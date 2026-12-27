import { TILE } from '../config.js';
import { enemyDef, FAMILIES, BOSS_MINIONS, resolveBossType, BOSSES } from '../data/enemies.js';
import { findPath, canSpendPathBudget } from '../systems/pathfind.js';
import { sfx } from '../systems/sfx.js';
import { applyEnemyHitbox } from '../gen/artScale.js';
import {
  isArchonBossType,
  archonNextPhase,
  beginArchonTransition,
  tickArchonArena,
  ARCHON_CADENCE,
  ARCHON_SPEED,
  createArchonArenaState,
} from '../scenes/raid/RaidBossArena.js';

const FLANK_OFFSET_RAD = (50 * Math.PI) / 180; // ±50° flank offset
const FLANK_RADIUS = 55;
const BOSS_CADENCE = [3.8, 3.8, 3.0, 2.3]; // indexed by bossPhase (1..3)

function archonBossBusy(ability, phase) {
  switch (ability) {
    case 'orrery_sweep': return phase >= 2 ? 3.2 : 4.2;
    case 'astrolabe_volley': return 1.8;
    case 'starlance': return 1.6;
    case 'gravity_tear': return 2.4;
    case 'rift_step': return 1.8;
    case 'collapse_burst': return 3.2;
    case 'gravity_orrery': return 5.2;
    default: return 1.65;
  }
}

// @ts-check
export class Enemy {
  constructor(scene, data, opts = {}) {
    const { id, type, x, y, hp, remote = false, nest = false } = data;
    this.scene = scene;
    this.id = id;
    this.type = resolveBossType(type) || type;
    const baseDef = enemyDef(this.type);
    this.isBoss = !!(scene.bossTypes?.[this.type] || scene.bossTypes?.[type] || BOSSES[this.type]);
    this.remote = remote;
    this.nest = !!nest;

    const wantElite = !!(data.isElite || data.elite || opts?.isElite || opts?.elite);
    const isBespokeElite = !!baseDef?.elite;
    const isPromotedVeteran = wantElite && !isBespokeElite && !this.isBoss && !baseDef?.dummy;
    this.isElite = isBespokeElite || isPromotedVeteran;

    if (isPromotedVeteran) {
      this.def = {
        ...baseDef,
        dmg: Math.round((baseDef.dmg || 0) * 1.25),
        xp: Math.round((baseDef.xp || 0) * 2.2),
      };
      this.maxHp = Math.round(baseDef.hp * scene.hpScale * 1.6);
    } else {
      this.def = baseDef;
      this.maxHp = Math.round(baseDef.hp * scene.hpScale);
    }

    this.hp = hp ?? this.maxHp;
    this.dmg = this.def.dmg || 0;
    this.xp = this.def.xp || 0;
    this.defense = this.def.def || 0;
    this.defShred = 0;
    this.maxShield = 0;
    this.shield = 0;
    this.dead = false;
    this.state = 'idle';
    this.target = null;
    this.lastKnown = null;
    this.lostTimer = 0;
    this.path = null;
    this.pathTimer = 0;
    this.wanderTimer = Math.random() * 3;
    this.wanderTo = null;
    this.facing = Math.random() * Math.PI * 2;
    this.atkCd = Math.random() * 0.5;
    this.windup = 0;
    this.burn = 0;
    this.burnDps = 0;
    this.burnFrom = null;
    this.slow = 0;
    this.freezeStacks = 0;
    this.frozen = 0;
    this.stun = 0;
    this.root = 0;
    this.charm = 0;
    this.atkSlow = 0;
    this.slowMul = 0.5;
    this.lastHit = -10;
    this.lungeT = 0;
    this.howled = false;
    this.alertT = 0;
    this.squadRole = null;
    this.squadAlerted = false;
    this.strafeDir = Math.random() < 0.5 ? -1 : 1;
    this.strafeTimer = 1.1 + Math.random() * 0.7;
    this.bossPhase = this.isBoss ? 1 : 0;
    this.bossAbilityIdx = 0;
    this.bossTimer = 2.5;
    this.bossBusy = 0;
    this.coreExposed = false;
    this.coreExposedT = 0;
    this.telegraphs = [];
    this.knockVx = 0;
    this.knockVy = 0;
    this.spawnT = 0;
    this.visible = false;
    this.seenOnce = false;
    this.aura = null;

    const tex = `e_${type}`;
    const hasAnim = scene.textures.get(tex).frameTotal > 2;
    this.sprite = scene.physics.add.sprite(x, y, tex, 0).setDepth(10);
    this.sprite.enemy = this;
    // Hitbox parity with v3.0.0: world radius unchanged when texture is ART_SCALE× + WORLD_ART_SCALE.
    applyEnemyHitbox(this.sprite, this.def.size);
    this.sprite.body.setDrag(600, 600);
    if (type === 'wraith') this.sprite.setAlpha(0.8);
    if (hasAnim) {
      if (!scene.anims.exists(tex + '_walk')) scene.anims.create({ key: tex + '_walk', frames: scene.anims.generateFrameNumbers(tex, { start: 0, end: 1 }), frameRate: 7, repeat: -1 });
    }
    this.hasAnim = hasAnim;
    this.netX = x;
    this.netY = y;
    this.netState = 'idle';

    if (this.isElite) this.ensureEliteAura();
    this.restoreBaseTint();
    this.sprite.once?.('destroy', () => {
      this.aura?.destroy?.();
      this.aura = null;
    });
  }

  get x() {
    return this.sprite.x;
  }
  get y() {
    return this.sprite.y;
  }

  // ------------------------------------------------------------ visual & elemental helpers
  ensureEliteAura() {
    if (this.aura || !this.scene?.add?.graphics) return;
    const g = this.scene.add.graphics();
    const rad = Math.max(8, (this.def?.size || 16) * 0.56);
    g.lineStyle(1.5, 0xf5b942, 0.6);
    g.strokeCircle(0, 0, rad);
    g.fillStyle(0xf5b942, 0.12);
    g.fillCircle(0, 0, rad);
    g.setPosition(this.x, this.y);
    g.setDepth(this.y - 1);
    g.setVisible(!!this.visible && !!this.sprite?.visible);
    this.aura = g;
  }

  syncAura() {
    if (!this.aura) return;
    this.aura.setPosition(this.x, this.y);
    this.aura.setDepth(this.y - 1);
    this.aura.setVisible(!!this.visible && !!this.sprite?.visible);
  }

  restoreBaseTint() {
    if (!this.sprite) return;
    if (this.frozen > 0) this.sprite.setTint(0xa8e8ff);
    else if (this.coreExposed) this.sprite.setTint(0xffcc44);
    else if (this.isElite) this.sprite.setTint(0xffe09a);
    else this.sprite.clearTint();
  }

  // Honor per-enemy def.weak / def.resist overrides before family multipliers.
  getElementMultiplier(elem) {
    if (!elem) return 1;
    const defWeak = this.def?.weak?.[elem];
    if (defWeak != null) return defWeak;
    const defResist = this.def?.resist?.[elem];
    if (defResist != null) return defResist;
    const fam = FAMILIES[this.def?.family];
    if (!fam) return 1;
    let m = 1;
    if (fam.weak?.[elem]) m *= fam.weak[elem];
    if (fam.resist?.[elem]) m *= fam.resist[elem];
    return m;
  }

  getCoreExposedMult() {
    return this.coreExposed ? 1.5 : 1;
  }

  // ------------------------------------------------------------ status helpers
  get speed() {
    let s = this.def.speed;
    if (this.slow > 0) s *= (this.slowMul != null ? this.slowMul : 0.5);
    if (this.frozen > 0 || this.root > 0 || this.stun > 0) s = 0;
    return s * this.scene.speedScale;
  }

  canAct() {
    return this.frozen <= 0 && this.stun <= 0 && this.windup <= 0;
  }

  applyStatus(dt) {
    if (this.burn > 0) {
      this.burn -= dt;
      this.burnAcc = (this.burnAcc || 0) + dt;
      if (this.burnAcc >= 0.5) {
        this.burnAcc = 0;
        this.scene.damageEnemy(this, { amount: this.burnDps * 0.5, element: 'fire', isBullet: false, ap: 0, knock: 0, angle: 0, from: this.burnFrom, silent: true, status: true });
        if (this.visible) this.scene.fx.particles(this.x, this.y - 4, { count: 2, color: 0xff8c5a, speed: 20, life: 300, gravity: -30 });
      }
    }
    if (this.slow > 0) this.slow -= dt;
    if (this.frozen > 0) {
      this.frozen -= dt;
      if (this.frozen <= 0) {
        this.freezeStacks = 0;
        this.restoreBaseTint();
      }
    }
    if (this.stun > 0) this.stun -= dt;
    if (this.defShred > 0) this.defShred -= dt;
    if (this.root > 0) this.root -= dt;
    if (this.charm > 0) this.charm -= dt;
    if (this.atkSlow > 0) this.atkSlow -= dt;
    if (this.freezeStacks > 0 && this.frozen <= 0) {
      this.freezeDecay = (this.freezeDecay || 0) + dt;
      if (this.freezeDecay > 3) {
        this.freezeDecay = 0;
        this.freezeStacks = Math.max(0, this.freezeStacks - 1);
      }
    }
  }

  // ------------------------------------------------------------ perception
  hear(x, y, radius, pos) {
    if (this.dead || this.remote) return;
    const d = Math.hypot(x - this.x, y - this.y);
    if (d > radius * this.def.hear) return;
    const to = pos || { x, y };
    if (this.state === 'chase' && this.target) return;
    this.lastKnown = { x: to.x, y: to.y };
    this.state = 'investigate';
    this.path = null;
    this.pathTimer = 0;
    this.alertT = 0.3;
  }

  alertTo(target) {
    if (this.dead) return;
    this.target = target;
    this.lastKnown = { x: target.x, y: target.y };
    this.state = 'chase';
    this.lostTimer = 0;
    this.path = null;
    this.pathTimer = 0;
  }

  perceive() {
    const s = this.scene;
    let best = null;
    let bestD = Infinity;
    for (const p of s.livePlayers()) {
      const dx = p.x - this.x;
      const dy = p.y - this.y;
      const d = Math.hypot(dx, dy);
      if (p.invisible > 0) continue;
      const lightBonus = 1 + (p.lightRadius || 40) / 120;
      const range = this.def.see * lightBonus * (p.sneaking ? 0.7 : 1);
      if (d > range) continue;
      if (this.def.fov < 360) {
        let da = Math.atan2(dy, dx) - this.facing;
        while (da > Math.PI) da -= Math.PI * 2;
        while (da < -Math.PI) da += Math.PI * 2;
        if (Math.abs(da) > (this.def.fov * Math.PI) / 360 && d > 24) continue;
      }
      if (!s.los(this.x, this.y, p.x, p.y)) continue;
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  // ------------------------------------------------------------ movement
  moveToward(tx, ty, speedMul = 1) {
    const dx = tx - this.x;
    const dy = ty - this.y;
    const d = Math.hypot(dx, dy);
    if (d < 2) {
      this.sprite.body.setVelocity(0, 0);
      return true;
    }
    const sp = this.speed * speedMul;
    this.sprite.body.setVelocity((dx / d) * sp, (dy / d) * sp);
    if (sp > 0) this.facing = Math.atan2(dy, dx);
    return d < 6;
  }

  // Follow an A* path toward (tx,ty) in world px; falls back to direct steering with LOS.
  navigate(tx, ty, dt, speedMul = 1) {
    const s = this.scene;
    if (this.def.phase || s.los(this.x, this.y, tx, ty)) {
      this.path = null;
      return this.moveToward(tx, ty, speedMul);
    }
    this.pathTimer -= dt;
    if (!this.path || this.pathTimer <= 0) {
      if (canSpendPathBudget()) {
        this.pathTimer = 0.7 + Math.random() * 0.3;
        const p = findPath(s.level.w, s.level.h, s.passable, Math.floor(this.x / TILE), Math.floor(this.y / TILE), Math.floor(tx / TILE), Math.floor(ty / TILE), 1800);
        this.path = p && p.length ? p : null;
        if (!this.path) return this.moveToward(tx, ty, speedMul * 0.5);
      } else {
        this.pathTimer = 0.12 + Math.random() * 0.1;
        if (!this.path || !this.path.length) return this.moveToward(tx, ty, speedMul * 0.65);
      }
    }
    if (this.path && this.path.length) {
      const [nx, ny] = this.path[0];
      const wx = nx * TILE + TILE / 2;
      const wy = ny * TILE + TILE / 2;
      if (Math.hypot(wx - this.x, wy - this.y) < 5) {
        this.path.shift();
        return false;
      }
      this.moveToward(wx, wy, speedMul);
    }
    return false;
  }

  // ------------------------------------------------------------ main update (authority only)
  update(dt) {
    if (this.dead) return;
    const s = this.scene;
    this.spawnT += dt;
    this.applyStatus(dt);
    if (this.alertT > 0) this.alertT -= dt;
    if (this.atkCd > 0) this.atkCd -= dt * (this.atkSlow > 0 ? 0.5 : 1);
    if (this.knockVx || this.knockVy) {
      this.knockVx *= 0.8;
      this.knockVy *= 0.8;
      if (Math.abs(this.knockVx) < 2 && Math.abs(this.knockVy) < 2) this.knockVx = this.knockVy = 0;
    }

    // Practice dummies never chase or attack.
    if (this.def.dummy) {
      this.sprite.body.setVelocity(0, 0);
      this.animate(false);
      return;
    }

    if (this.frozen > 0 || this.stun > 0) {
      this.sprite.body.setVelocity(this.knockVx, this.knockVy);
      this.animate(false);
      return;
    }

    // Perception
    const seen = this.perceive();
    if (seen) {
      if (this.state !== 'chase' && this.state !== 'attack') {
        if (this.visible) sfx.play('alert', { vol: 0.5 });
        if (this.def.pack && !this.howled) {
          this.howled = true;
          s.alertEnemies(this.x, this.y, 170, seen, this.type);
          s.noiseVisual(this.x, this.y, 170, 0xe8a3ff);
        }
      }
      this.target = seen;
      this.lastKnown = { x: seen.x, y: seen.y };
      this.lostTimer = 0;
      if (this.state !== 'attack') this.state = 'chase';
    } else if (this.state === 'chase' || this.state === 'attack') {
      this.lostTimer += dt;
      if (this.lostTimer > 6 && this.windup <= 0) {
        this.state = 'investigate';
        this.target = null;
        this.path = null;
      }
    }

    if (this.isBoss) {
      this.bossUpdate(dt);
      return;
    }
    if (this.def.atk === 'turret') {
      this.turretUpdate(dt);
      this.syncAura();
      return;
    }

    switch (this.state) {
      case 'idle':
        this.wanderTimer -= dt;
        if (this.wanderTimer <= 0) {
          this.wanderTimer = 2 + Math.random() * 3;
          const c = s.randomNearbyFloor(this.x, this.y, 4);
          this.wanderTo = c ? { x: c[0] * TILE + 8, y: c[1] * TILE + 8 } : null;
          if (!this.wanderTo) this.facing = Math.random() * Math.PI * 2;
        }
        if (this.wanderTo) {
          if (this.navigate(this.wanderTo.x, this.wanderTo.y, dt, 0.45)) this.wanderTo = null;
        } else this.sprite.body.setVelocity(this.knockVx, this.knockVy);
        break;
      case 'investigate':
        if (this.lastKnown) {
          const arrived = this.navigate(this.lastKnown.x, this.lastKnown.y, dt, 0.8);
          if (arrived || Math.hypot(this.lastKnown.x - this.x, this.lastKnown.y - this.y) < 10) {
            this.lookTimer = (this.lookTimer || 0) + dt;
            this.facing += dt * 2.2;
            this.sprite.body.setVelocity(0, 0);
            if (this.lookTimer > 2.5) {
              this.lookTimer = 0;
              this.lastKnown = null;
              this.state = 'idle';
            }
          }
        } else this.state = 'idle';
        break;
      case 'chase':
      case 'attack':
        this.combat(dt, seen);
        break;
      default:
        break;
    }
    this.animate(this.sprite.body.speed > 5);
  }

  combat(dt, seen) {
    const s = this.scene;
    if (this.charm > 0) {
      let best = null;
      let bestD = 180;
      for (const o of s.enemies.values()) {
        if (o.dead || o.id === this.id) continue;
        const d = Math.hypot(o.x - this.x, o.y - this.y);
        if (d < bestD) { bestD = d; best = o; }
      }
      if (best) {
        this.facing = Math.atan2(best.y - this.y, best.x - this.x);
        if (bestD > 18) this.navigate(best.x, best.y, dt, 1);
        else if (this.atkCd <= 0) {
          this.atkCd = 1 / (this.def.atkRate || 1);
          s.damageEnemy(best, { amount: this.dmg || 8, element: 'physical', isBullet: false, knock: 40, angle: this.facing, from: this.id });
        }
      }
      return;
    }
    const t = this.target;
    if (!t || t.dead || t.extracted) {
      this.target = null;
      this.state = 'investigate';
      return;
    }
    const goal = seen ? { x: t.x, y: t.y } : this.lastKnown;
    const d = Math.hypot(t.x - this.x, t.y - this.y);
    const def = this.def;

    if (this.windup > 0) {
      this.windup -= dt;
      this.sprite.body.setVelocity(this.knockVx, this.knockVy);
      if (this.windup <= 0) this.strike();
      return;
    }

    if (def.atk === 'melee' || def.atk === 'swarm') {
      if (def.lunge && seen && d < 70 && d > 24 && this.lungeT <= 0 && this.atkCd <= 0) {
        this.lungeT = 0.28;
        this.lungeDir = Math.atan2(t.y - this.y, t.x - this.x);
        if (this.visible) sfx.play('dodge', { vol: 0.6 });
      }
      if (this.lungeT > 0) {
        this.lungeT -= dt;
        this.sprite.body.setVelocity(Math.cos(this.lungeDir) * 250, Math.sin(this.lungeDir) * 250);
        if (d < def.atkRange + 6 && this.atkCd <= 0) {
          this.lungeT = 0;
          this.strike();
        }
        return;
      }
      if (seen && d <= def.atkRange + 4) {
        this.sprite.body.setVelocity(0, 0);
        this.facing = Math.atan2(t.y - this.y, t.x - this.x);
        if (this.atkCd <= 0) {
          this.state = 'attack';
          this.windup = def.atk === 'swarm' ? 0.08 : this.type === 'golem' ? 0.55 : 0.32;
          if (this.visible) this.sprite.setTint(0xff8080);
        }
      } else {
        this.state = 'chase';
        if (goal) {
          let navX = goal.x;
          let navY = goal.y;
          // Apply squad flank offset (±50° at ~55px) when in LOS and outside immediate strike range.
          if (seen && (this.squadRole === 'flank_l' || this.squadRole === 'flank_r') && d > def.atkRange + 16) {
            const baseA = Math.atan2(this.y - t.y, this.x - t.x);
            const flankA = baseA + (this.squadRole === 'flank_l' ? -FLANK_OFFSET_RAD : FLANK_OFFSET_RAD);
            const fx = t.x + Math.cos(flankA) * FLANK_RADIUS;
            const fy = t.y + Math.sin(flankA) * FLANK_RADIUS;
            if (!s.passable || s.passable(Math.floor(fx / TILE), Math.floor(fy / TILE))) {
              navX = fx;
              navY = fy;
            }
          }
          this.navigate(navX, navY, dt, 1);
        }
      }
    } else if (def.atk === 'ranged') {
      const inRange = seen && d <= def.atkRange && s.los(this.x, this.y, t.x, t.y);
      if (inRange) {
        this.facing = Math.atan2(t.y - this.y, t.x - this.x);
        if (d < def.atkRange * 0.45 && this.root <= 0) {
          // back away from close targets
          const a = Math.atan2(this.y - t.y, this.x - t.x);
          this.sprite.body.setVelocity(Math.cos(a) * this.speed * 0.72, Math.sin(a) * this.speed * 0.72);
        } else if ((def.cover || this.squadRole === 'support') && this.root <= 0 && this.atkCd > 0.15) {
          // Cover/support units strafe & peek laterally at optimal range between bursts.
          this.strafeTimer -= dt;
          if (this.strafeTimer <= 0 || this.sprite.body?.blocked?.none === false) {
            this.strafeDir = -this.strafeDir;
            this.strafeTimer = 1.1 + Math.random() * 0.8;
          }
          const perp = this.facing + (Math.PI / 2) * this.strafeDir;
          const sp = this.speed * (def.cover ? 0.6 : 0.45);
          this.sprite.body.setVelocity(Math.cos(perp) * sp + this.knockVx, Math.sin(perp) * sp + this.knockVy);
        } else {
          this.sprite.body.setVelocity(this.knockVx, this.knockVy);
        }
        if (this.atkCd <= 0) {
          this.state = 'attack';
          this.windup = 0.35;
          if (this.visible) this.sprite.setTint(0xffd080);
        }
      } else {
        this.state = 'chase';
        if (goal) this.navigate(goal.x, goal.y, dt, 1);
      }
    }
  }

  strike() {
    const s = this.scene;
    const def = this.def;
    const t = this.target;
    this.restoreBaseTint();
    if (!t || t.dead) return;
    const d = Math.hypot(t.x - this.x, t.y - this.y);
    if (def.atk === 'melee' || def.atk === 'swarm') {
      this.atkCd = 1 / def.atkRate;
      if (d <= def.atkRange + 12) {
        const a = Math.atan2(t.y - this.y, t.x - this.x);
        s.hurtPlayer(t, (this.dmg || def.dmg) * s.dmgScale, { element: def.element || 'physical', kx: Math.cos(a) * 120, ky: Math.sin(a) * 120, source: this.type });
        if (this.visible) {
          sfx.play('melee', { vol: 0.5 });
          s.fx.particles(t.x, t.y, { count: 4, color: 0xffffff, speed: 40, life: 150 });
        }
      }
      // lunge forward a touch for punch
      const a = Math.atan2(t.y - this.y, t.x - this.x);
      this.sprite.body.setVelocity(Math.cos(a) * 90, Math.sin(a) * 90);
    } else {
      this.atkCd = 1 / def.atkRate;
      const burst = def.burst || 1;
      for (let i = 0; i < burst; i++) {
        s.time.delayedCall(i * 90, () => {
          if (this.dead || !this.target) return;
          this.fireAt(this.target);
        });
      }
    }
  }

  fireAt(t, opts = {}) {
    const s = this.scene;
    const def = this.def;
    const speed = opts.speed || def.projSpeed || 200;
    const lead = Math.min(0.5, Math.hypot(t.x - this.x, t.y - this.y) / speed) * (t.vx ? 0.6 : 0);
    const tx = t.x + (t.vx || 0) * lead;
    const ty = t.y + (t.vy || 0) * lead;
    const a = Math.atan2(ty - this.y, tx - this.x) + (Math.random() - 0.5) * (opts.spread ?? 0.12);
    const tex = opts.texture || {
      skeleton_archer: 'arrow',
      drone: 'laser',
      turret: 'laser',
      foreman_mech: 'laser',
      sporeweaver: 'iceshard',
      dread_knight: 'voidbolt',
      rift_sentinel: 'voidbolt',
      cult_gunner: 'bullet',
      cult_caster: 'voidbolt',
      tomb_lich: 'voidbolt',
      drill_colossus: 'laser',
      rootmother: 'iceshard',
      observatory_archon: 'voidbolt',
      aethelgard: 'voidbolt',
    }[this.type] || 'bullet';
    const dmg = (opts.dmg || this.dmg || def.dmg) * s.dmgScale;
    s.spawnEnemyProjectile({
      x: this.x,
      y: this.y,
      angle: opts.angle ?? a,
      speed,
      range: opts.range || (def.atkRange || 200) * 1.4,
      dmg,
      element: opts.element || def.element || 'physical',
      texture: tex,
      homing: def.homing || opts.homing || 0,
      targetId: t.id,
      tint: opts.tint !== undefined ? opts.tint : (tex === 'bullet' ? 0xff8c5a : null),
      source: this.type,
    });
    if (this.visible) sfx.play(tex === 'voidbolt' ? 'void' : 'eshoot', { vol: 0.6 });
    s.noiseVisual(this.x, this.y, 40, 0xff8080, 200);
  }

  turretUpdate(dt) {
    const t = this.target;
    this.sprite.body.setVelocity(0, 0);
    if (t && (this.state === 'chase' || this.state === 'attack') && this.scene.los(this.x, this.y, t.x, t.y)) {
      const want = Math.atan2(t.y - this.y, t.x - this.x);
      let d = want - this.facing;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      const step = this.def.turnRate * dt;
      this.facing += Math.max(-step, Math.min(step, d));
      if (Math.abs(d) < 0.15 && this.atkCd <= 0 && Math.hypot(t.x - this.x, t.y - this.y) < this.def.atkRange) {
        this.atkCd = 1 / this.def.atkRate;
        this.fireAt(t, { spread: 0.05 });
      }
    } else {
      // idle sweep
      this.sweepDir = this.sweepDir || 1;
      this.sweepBase = this.sweepBase ?? this.facing;
      this.facing += this.sweepDir * 0.5 * dt;
      if (this.facing > this.sweepBase + 1.1) this.sweepDir = -1;
      if (this.facing < this.sweepBase - 1.1) this.sweepDir = 1;
    }
    this.sprite.setRotation(this.facing);
  }

  // ------------------------------------------------------------ bosses
  openExposedCore(dur = 2.5) {
    if (this.type !== 'drill_colossus' || this.dead) return;
    this.coreExposed = true;
    this.coreExposedT = dur;
    this.restoreBaseTint();
  }

  ensureArchonArena() {
    const s = this.scene;
    if (!s || !isArchonBossType(this.type)) return null;
    if (!s.archonArena) {
      const cx = Math.floor(this.x / TILE);
      const cy = Math.floor(this.y / TILE);
      s.archonArena = createArchonArenaState({ cx, cy });
    }
    return s.archonArena;
  }

  checkBossPhaseTransition() {
    if (!this.isBoss || this.dead || this.hp <= 0 || this.maxHp <= 0) return;
    const s = this.scene;
    const hpFrac = this.hp / this.maxHp;

    if (isArchonBossType(this.type)) {
      const arena = this.ensureArchonArena();
      if (!arena || arena.transitioning || arena.invulnT > 0) return;
      const next = archonNextPhase(hpFrac, this.bossPhase);
      if (next <= this.bossPhase) return;
      beginArchonTransition(arena, next);
      this.bossPhase = next;
      // Clamp HP so a single burst cannot carry past the threshold into the next phase.
      if (next === 2) this.hp = Math.min(this.hp, this.maxHp * 0.65);
      if (next === 3) this.hp = Math.min(this.hp, this.maxHp * 0.30);
      s.onBossPhaseChange?.(this, next);
      s.onArchonPhaseEnter?.(this, next, arena);
      s.telegraphRing?.(this.x, this.y, 14, 96, 0.7);
      if (this.visible) sfx.play('roar', { vol: 0.65 });
      return;
    }

    const targetPhase = hpFrac <= 0.30 ? 3 : hpFrac <= 0.65 ? 2 : 1;
    if (targetPhase > this.bossPhase) {
      this.bossPhase = targetPhase;
      s.onBossPhaseChange?.(this, targetPhase);
      s.telegraphRing?.(this.x, this.y, 14, 96, 0.7);
      if (this.visible) sfx.play('roar', { vol: 0.65 });
      const bx = this.x;
      const by = this.y;
      s.time?.delayedCall?.(700, () => {
        if (this.dead) return;
        s.fx?.ring?.(bx, by, 96, 0xff9040, 320, 0.8);
        s.fx?.shake?.(0.012, 220);
        for (const p of s.livePlayers()) {
          const d = Math.hypot(p.x - bx, p.y - by);
          if (d < 96 && d > 12) {
            const a = Math.atan2(p.y - by, p.x - bx);
            s.hurtPlayer(p, 14 * s.dmgScale, { kx: Math.cos(a) * 260, ky: Math.sin(a) * 260, source: this.type });
          }
        }
      });
    }
  }

  bossAbilityList() {
    if (isArchonBossType(this.type)) {
      if (this.bossPhase >= 3) return ['rift_step', 'collapse_burst', 'gravity_orrery'];
      if (this.bossPhase >= 2) return ['orrery_sweep', 'gravity_tear', 'starlance'];
      return ['starlance', 'orrery_sweep', 'astrolabe_volley'];
    }
    if (this.type === 'rootmother' && this.bossPhase >= 2) return ['roots', 'thorns', 'hounds', 'slam'];
    if (this.type === 'tomb_lich' && this.bossPhase >= 3) return ['volley', 'blink', 'void_nova', 'raise'];
    return this.def.phases || [];
  }

  bossUpdate(dt) {
    const s = this.scene;
    const t = this.target;
    this.checkBossPhaseTransition();

    if (isArchonBossType(this.type)) {
      const arena = this.ensureArchonArena();
      if (arena) {
        arena.phase = this.bossPhase;
        const { events } = tickArchonArena(arena, dt);
        for (const ev of events) s.handleArchonArenaEvent?.(this, ev, arena);
        // Phase-scaled move speed for Archon.
        if (this.def) this.def.speed = ARCHON_SPEED[this.bossPhase] || this.def.speed;
      }
    }

    if (this.coreExposedT > 0) {
      this.coreExposedT -= dt;
      if (this.coreExposedT <= 0 && this.coreExposed) {
        this.coreExposed = false;
        this.restoreBaseTint();
      }
    }

    if (this.bossBusy > 0) {
      this.bossBusy -= dt;
      this.bossAct(dt);
      this.syncAura();
      return;
    }
    if (!t) {
      this.sprite.body.setVelocity(0, 0);
      this.animate(false);
      return;
    }
    this.bossTimer -= dt;
    const d = Math.hypot(t.x - this.x, t.y - this.y);
    if (this.type === 'tomb_lich') {
      if (d < 90) {
        const a = Math.atan2(this.y - t.y, this.x - t.x);
        this.sprite.body.setVelocity(Math.cos(a) * this.speed, Math.sin(a) * this.speed);
      } else if (d > 200) this.navigate(t.x, t.y, dt, 1);
      else this.sprite.body.setVelocity(0, 0);
    } else if (isArchonBossType(this.type) && this.bossPhase >= 3) {
      // Hovering core — slow drift toward target between rift steps.
      if (d > 40) this.navigate(t.x, t.y, dt, 0.7);
      else this.sprite.body.setVelocity(0, 0);
    } else if (d > this.def.atkRange) this.navigate(t.x, t.y, dt, 1);
    else this.sprite.body.setVelocity(0, 0);
    this.facing = Math.atan2(t.y - this.y, t.x - this.x);
    if (this.type === 'drill_colossus' || isArchonBossType(this.type)) this.sprite.setRotation(this.facing);
    this.animate(this.sprite.body.speed > 5);
    if (this.bossTimer <= 0) {
      const phases = this.bossAbilityList();
      if (!phases.length) return;
      const cadence = isArchonBossType(this.type)
        ? (ARCHON_CADENCE[this.bossPhase] || 3.8)
        : (BOSS_CADENCE[this.bossPhase] || 3.8);
      this.bossTimer = cadence;
      this.bossAbilityIdx = (this.bossAbilityIdx + 1) % phases.length;
      this.currentPhase = phases[this.bossAbilityIdx];
      // range-aware substitutions
      if (this.type === 'tomb_lich' && this.currentPhase === 'blink' && d > 170) this.currentPhase = 'volley';
      if (this.type === 'rootmother' && this.currentPhase === 'slam' && d > 75) this.currentPhase = this.bossPhase >= 2 ? 'thorns' : 'roots';
      this.bossBusy = archonBossBusy(this.currentPhase, this.bossPhase);
      this.bossStep = 0;
      this.bossStart = true;
      this._coreOpenedForAct = false;
      s.noiseVisual(this.x, this.y, 60, 0xff6060, 300);
    }
  }

  bossAct(dt) {
    const s = this.scene;
    const t = this.target;
    const ph = this.currentPhase;
    const start = this.bossStart;
    this.bossStart = false;
    if (!t) return;
    switch (ph) {
      case 'charge': {
        if (start) {
          this.chargeDir = Math.atan2(t.y - this.y, t.x - this.x);
          this.chargeT = this.bossPhase >= 3 ? 0.75 : 0.9;
          this.sprite.setTint(0xff8080);
          s.telegraphLine(this.x, this.y, this.chargeDir, 185, this.chargeT);
          if (this.visible) sfx.play('roar', { vol: 0.5 });
        }
        this.chargeT -= dt;
        if (this.chargeT > 0) {
          this.sprite.body.setVelocity(0, 0);
          return;
        }
        this.restoreBaseTint();
        const chSpeed = this.bossPhase >= 2 ? 270 : 240;
        this.sprite.body.setVelocity(Math.cos(this.chargeDir) * chSpeed, Math.sin(this.chargeDir) * chSpeed);
        this.sprite.setRotation(this.chargeDir);
        for (const p of s.livePlayers()) {
          if (Math.hypot(p.x - this.x, p.y - this.y) < 26 && !this.hitSet?.has(p.id)) {
            (this.hitSet ||= new Set()).add(p.id);
            s.hurtPlayer(p, this.def.dmg * s.dmgScale, { kx: Math.cos(this.chargeDir) * 260, ky: Math.sin(this.chargeDir) * 260, source: this.type });
          }
        }
        if (this.sprite.body.blocked.none === false) {
          this.bossBusy = 0;
          this.hitSet = null;
          this.sprite.body.setVelocity(0, 0);
          s.fx.shake(0.01, 200);
          if (!this._coreOpenedForAct) {
            this._coreOpenedForAct = true;
            this.openExposedCore(2.5);
          }
        } else if (this.bossBusy <= 0.05) {
          this.hitSet = null;
          this.sprite.body.setVelocity(0, 0);
          if (!this._coreOpenedForAct) {
            this._coreOpenedForAct = true;
            this.openExposedCore(2.5);
          }
        }
        break;
      }
      case 'drones':
      case 'hounds':
      case 'raise': {
        if (start) {
          this.sprite.setTint(0xffd080);
          const type = BOSS_MINIONS[this.type];
          let existing = 0;
          for (const o of s.enemies.values()) if (!o.dead && o.type === type) existing++;
          const want = this.bossPhase >= 3 ? 3 : 2;
          const count = Math.max(0, Math.min(want, 6 - existing));
          for (let i = 0; i < count; i++) {
            const a = Math.random() * Math.PI * 2;
            const c = s.randomNearbyFloor(this.x + Math.cos(a) * 30, this.y + Math.sin(a) * 30, 2);
            if (c) s.spawnEnemy(type, c[0] * TILE + 8, c[1] * TILE + 8);
          }
          if (this.visible) sfx.play('roar', { vol: 0.4 });
        }
        this.sprite.body.setVelocity(0, 0);
        if (this.bossBusy <= 0.05) this.restoreBaseTint();
        break;
      }
      case 'spin': {
        this.sprite.body.setVelocity(0, 0);
        if (start) {
          this.spinWindup = 0.65;
          this.spinAcc = 0.45;
          this.sprite.setTint(0xff8080);
          s.telegraphRing?.(this.x, this.y, 20, 110, this.spinWindup);
          if (this.visible) sfx.play('roar', { vol: 0.45 });
        }
        if (this.spinWindup > 0) {
          this.spinWindup -= dt;
          if (this.spinWindup <= 0) this.restoreBaseTint();
          return;
        }
        this.spinAcc = (this.spinAcc || 0) + dt;
        const shots = this.bossPhase >= 3 ? 12 : this.bossPhase === 2 ? 10 : 8;
        if (this.spinAcc > 0.48) {
          this.spinAcc = 0;
          for (let i = 0; i < shots; i++) {
            this.fireAt(t, { angle: (i / shots) * Math.PI * 2 + this.bossStep * 0.22, speed: 165, dmg: 14, spread: 0 });
          }
          this.bossStep++;
        }
        if (this.bossBusy <= 0.05 && !this._coreOpenedForAct) {
          this._coreOpenedForAct = true;
          this.openExposedCore(2.5);
        }
        break;
      }
      case 'roots': {
        if (start) {
          this.sprite.setTint(0xb8ff7a);
          const waves = this.bossPhase >= 3 ? 3 : this.bossPhase === 2 ? 2 : 1;
          const staggerMs = this.bossPhase >= 3 ? 320 : 360;
          for (let w = 0; w < waves; w++) {
            s.time.delayedCall(w * staggerMs, () => {
              if (this.dead) return;
              const targets = s.livePlayers().map((p) => {
                const jitter = w === 0 ? 0 : 14;
                const a = Math.random() * Math.PI * 2;
                return { x: p.x + Math.cos(a) * jitter, y: p.y + Math.sin(a) * jitter };
              });
              for (const r of targets) s.telegraphCircle(r.x, r.y, 24, 0.85);
              s.time.delayedCall(850, () => {
                if (this.dead) return;
                for (const r of targets) {
                  s.fx.particles(r.x, r.y, { count: 10, color: 0x58c45e, speed: 70, life: 350, size: 2 });
                  s.fx.ring(r.x, r.y, 24, 0x58c45e, 300, 0.7);
                  for (const p of s.livePlayers()) {
                    if (Math.hypot(p.x - r.x, p.y - r.y) < 24) {
                      s.hurtPlayer(p, this.def.dmg * s.dmgScale, { source: this.type, root: 1.2 });
                    }
                  }
                }
                if (this.visible) sfx.play('earth');
              });
            });
          }
        }
        this.sprite.body.setVelocity(0, 0);
        if (this.bossBusy <= 0.05) this.restoreBaseTint();
        break;
      }
      case 'thorns': {
        if (start) {
          this.sprite.setTint(0x98ff70);
          this.thornDir = Math.atan2(t.y - this.y, t.x - this.x);
          this.thornSpread = this.bossPhase >= 3 ? 1.05 : 0.85;
          this.thornT = 0.75;
          this.thornsFired = false;
          s.telegraphCone?.(this.x, this.y, this.thornDir, this.thornSpread, 155, this.thornT);
          if (this.visible) sfx.play('roar', { vol: 0.4 });
        }
        this.sprite.body.setVelocity(0, 0);
        this.thornT -= dt;
        if (this.thornT <= 0 && !this.thornsFired) {
          this.thornsFired = true;
          const count = this.bossPhase >= 3 ? 7 : 5;
          for (let i = 0; i < count; i++) {
            const frac = count > 1 ? i / (count - 1) - 0.5 : 0;
            const a = this.thornDir + frac * this.thornSpread;
            this.fireAt(t, { angle: a, speed: 185, dmg: 18, element: 'nature', spread: 0, range: 170 });
          }
          this.restoreBaseTint();
        }
        if (this.bossBusy <= 0.05) this.restoreBaseTint();
        break;
      }
      case 'slam': {
        if (start) {
          this.sprite.setTint(0xff8080);
          s.telegraphCircle(this.x, this.y, 56, 0.7);
          this.slamT = 0.7;
        }
        this.sprite.body.setVelocity(0, 0);
        this.slamT -= dt;
        if (this.slamT <= 0 && !this.slammed) {
          this.slammed = true;
          s.fx.shake(0.015, 260);
          s.fx.ring(this.x, this.y, 56, 0xffffff, 300, 0.8);
          for (const p of s.livePlayers()) {
            const d = Math.hypot(p.x - this.x, p.y - this.y);
            if (d < 58) {
              const a = Math.atan2(p.y - this.y, p.x - this.x);
              s.hurtPlayer(p, 44 * s.dmgScale, { kx: Math.cos(a) * 320, ky: Math.sin(a) * 320, source: this.type });
            }
          }
          if (this.visible) sfx.play('explode');
        }
        if (this.bossBusy <= 0.05) {
          this.slammed = false;
          this.restoreBaseTint();
        }
        break;
      }
      case 'volley': {
        this.sprite.body.setVelocity(0, 0);
        if (start) {
          this.volleyWindup = 0.55;
          this.volleyAcc = 0.35;
          const aimA = Math.atan2(t.y - this.y, t.x - this.x);
          this.sprite.setTint(0xc98cff);
          s.telegraphCone?.(this.x, this.y, aimA, 0.75, 200, this.volleyWindup);
        }
        if (this.volleyWindup > 0) {
          this.volleyWindup -= dt;
          if (this.volleyWindup <= 0) this.restoreBaseTint();
          return;
        }
        this.volleyAcc = (this.volleyAcc || 0) + dt;
        const maxSteps = this.bossPhase >= 3 ? 4 : 3;
        if (this.volleyAcc > 0.35 && this.bossStep < maxSteps) {
          this.volleyAcc = 0;
          this.bossStep++;
          for (let i = -1; i <= 1; i++) {
            const a = Math.atan2(t.y - this.y, t.x - this.x) + i * 0.25;
            this.fireAt(t, { angle: a, speed: 155, dmg: 16, homing: 0.5, spread: 0 });
          }
        }
        break;
      }
      case 'blink': {
        if (start) {
          const a = Math.random() * Math.PI * 2;
          const c = s.randomNearbyFloor(t.x + Math.cos(a) * 64, t.y + Math.sin(a) * 64, 2);
          this.blinkDest = c ? { x: c[0] * TILE + 8, y: c[1] * TILE + 8 } : { x: this.x, y: this.y };
          this.blinkT = 0.55;
          this.blinkDone = false;
          this.sprite.setTint(0xc98cff);
          s.telegraphRing?.(this.blinkDest.x, this.blinkDest.y, 8, 28, this.blinkT);
        }
        this.sprite.body.setVelocity(0, 0);
        this.blinkT -= dt;
        if (this.blinkT <= 0 && !this.blinkDone) {
          this.blinkDone = true;
          this.restoreBaseTint();
          s.fx.particles(this.x, this.y, { count: 14, color: 0xc98cff, speed: 80, life: 400 });
          if (this.blinkDest) this.sprite.setPosition(this.blinkDest.x, this.blinkDest.y);
          s.fx.particles(this.x, this.y, { count: 14, color: 0xc98cff, speed: 80, life: 400 });
          if (this.visible) sfx.play('blink');
          this.bossBusy = 0.45;
          const bolts = this.bossPhase >= 3 ? 3 : 2;
          s.time.delayedCall(250, () => {
            if (this.dead || !this.target) return;
            for (let i = 0; i < bolts; i++) this.fireAt(this.target, { speed: 175, dmg: 18, homing: 0.35 });
          });
        }
        break;
      }
      case 'void_nova': {
        if (start) {
          this.novaT = 0.85;
          this.novaFired = false;
          this.sprite.setTint(0xc98cff);
          s.telegraphRing?.(this.x, this.y, 30, 120, this.novaT);
          if (this.visible) sfx.play('roar', { vol: 0.5 });
        }
        this.sprite.body.setVelocity(0, 0);
        this.novaT -= dt;
        if (this.novaT <= 0 && !this.novaFired) {
          this.novaFired = true;
          this.restoreBaseTint();
          s.fx.ring(this.x, this.y, 120, 0xc98cff, 350, 0.85);
          s.fx.shake(0.014, 240);
          for (const p of s.livePlayers()) {
            const d = Math.hypot(p.x - this.x, p.y - this.y);
            if (d >= 26 && d <= 124) {
              const a = Math.atan2(p.y - this.y, p.x - this.x);
              s.hurtPlayer(p, 26 * s.dmgScale, { element: 'void', kx: Math.cos(a) * 240, ky: Math.sin(a) * 240, source: this.type });
            }
          }
          for (let i = 0; i < 8; i++) {
            this.fireAt(t, { angle: (i / 8) * Math.PI * 2, speed: 155, dmg: 15, element: 'void', spread: 0 });
          }
          if (this.visible) sfx.play('void', { vol: 0.7 });
        }
        break;
      }
      // ---- Aethelgard (Shattered Archon) ----
      case 'starlance': {
        if (start) {
          this.lanceDir = Math.atan2(t.y - this.y, t.x - this.x);
          this.lanceT = 0.9;
          this.lanceFired = false;
          this.sprite.setTint(0xffe08a);
          s.telegraphLine?.(this.x, this.y, this.lanceDir, 260, this.lanceT);
          if (this.visible) sfx.play('roar', { vol: 0.45 });
        }
        this.sprite.body.setVelocity(0, 0);
        this.lanceT -= dt;
        if (this.lanceT <= 0 && !this.lanceFired) {
          this.lanceFired = true;
          this.restoreBaseTint();
          this.fireAt(t, {
            angle: this.lanceDir, speed: 420, dmg: 30, element: 'void',
            spread: 0, range: 280, texture: 'voidbolt',
          });
          if (this.visible) sfx.play('void', { vol: 0.65 });
        }
        break;
      }
      case 'orrery_sweep': {
        this.sprite.body.setVelocity(0, 0);
        if (start) {
          this.orreryAcc = 0;
          this.orreryAngle = Math.atan2(t.y - this.y, t.x - this.x);
          this.sprite.setTint(0xffd35a);
          const lap = this.bossPhase >= 2 ? 3.0 : 4.0;
          this.orreryLap = lap;
          s.telegraphRing?.(this.x, this.y, 40, 140, 0.6);
          if (this.visible) sfx.play('roar', { vol: 0.4 });
        }
        this.orreryAcc = (this.orreryAcc || 0) + dt;
        const lap = this.orreryLap || 4;
        this.orreryAngle = (this.orreryAngle || 0) + (Math.PI * 2 * dt) / lap;
        if (this.orreryAcc > 0.22) {
          this.orreryAcc = 0;
          this.fireAt(t, {
            angle: this.orreryAngle, speed: 200, dmg: 22, element: 'void',
            spread: 0, range: 160, texture: 'voidbolt',
          });
        }
        if (this.bossBusy <= 0.05) this.restoreBaseTint();
        break;
      }
      case 'astrolabe_volley': {
        if (start) {
          this.volleyWindup = 0.7;
          this.volleyFired = false;
          this.sprite.setTint(0xa8c8ff);
          s.telegraphRing?.(this.x, this.y, 20, 90, this.volleyWindup);
          if (this.visible) sfx.play('roar', { vol: 0.4 });
        }
        this.sprite.body.setVelocity(0, 0);
        this.volleyWindup -= dt;
        if (this.volleyWindup <= 0 && !this.volleyFired) {
          this.volleyFired = true;
          this.restoreBaseTint();
          // 8 radial bolts with two adjacent safe gaps (~90° wedge).
          const safeStart = Math.floor(Math.random() * 8);
          const safe = new Set([safeStart, (safeStart + 1) % 8]);
          for (let i = 0; i < 8; i++) {
            if (safe.has(i)) continue;
            this.fireAt(t, {
              angle: (i / 8) * Math.PI * 2, speed: 180, dmg: 18, element: 'void',
              spread: 0, range: 0, texture: 'voidbolt',
            });
          }
        }
        break;
      }
      case 'gravity_tear': {
        if (start) {
          this.tearX = t.x;
          this.tearY = t.y;
          this.tearT = 1.2;
          this.tearPulled = false;
          this.sprite.setTint(0x9b6bff);
          s.telegraphCircle?.(this.tearX, this.tearY, 64, this.tearT);
          if (this.visible) sfx.play('void', { vol: 0.5 });
        }
        this.sprite.body.setVelocity(0, 0);
        this.tearT -= dt;
        for (const p of s.livePlayers()) {
          const d = Math.hypot(p.x - this.tearX, p.y - this.tearY);
          if (d < 120 && d > 4) {
            const a = Math.atan2(this.tearY - p.y, this.tearX - p.x);
            const pull = 90 * dt;
            if (p.sprite?.body) {
              p.sprite.body.setVelocity(
                (p.sprite.body.velocity.x || 0) + Math.cos(a) * pull,
                (p.sprite.body.velocity.y || 0) + Math.sin(a) * pull,
              );
            }
          }
        }
        if (this.tearT <= 0 && !this.tearPulled) {
          this.tearPulled = true;
          this.restoreBaseTint();
          s.fx?.ring?.(this.tearX, this.tearY, 64, 0x9b6bff, 320, 0.8);
          for (const p of s.livePlayers()) {
            if (Math.hypot(p.x - this.tearX, p.y - this.tearY) < 64) {
              s.hurtPlayer(p, 28 * s.dmgScale, { element: 'void', source: this.type });
            }
          }
        }
        break;
      }
      case 'rift_step': {
        if (start) {
          const arena = this.ensureArchonArena();
          const anchors = arena?.anchors || [];
          if (anchors.length) {
            arena.anchorIndex = ((arena.anchorIndex | 0) + 1) % anchors.length;
            const a = anchors[arena.anchorIndex];
            this.blinkDest = { x: a.x * TILE + 8, y: a.y * TILE + 8 };
          } else {
            const ang = Math.random() * Math.PI * 2;
            const c = s.randomNearbyFloor(this.x + Math.cos(ang) * 80, this.y + Math.sin(ang) * 80, 3);
            this.blinkDest = c ? { x: c[0] * TILE + 8, y: c[1] * TILE + 8 } : { x: this.x, y: this.y };
          }
          this.blinkT = 0.45;
          this.blinkDone = false;
          this.sprite.setTint(0xffe08a);
          s.telegraphRing?.(this.blinkDest.x, this.blinkDest.y, 8, 28, this.blinkT);
        }
        this.sprite.body.setVelocity(0, 0);
        this.blinkT -= dt;
        if (this.blinkT <= 0 && !this.blinkDone) {
          this.blinkDone = true;
          this.restoreBaseTint();
          s.fx?.particles?.(this.x, this.y, { count: 14, color: 0xffe08a, speed: 80, life: 400 });
          if (this.blinkDest) this.sprite.setPosition(this.blinkDest.x, this.blinkDest.y);
          s.fx?.particles?.(this.x, this.y, { count: 14, color: 0xffe08a, speed: 80, life: 400 });
          if (this.visible) sfx.play('blink');
          this.lanceDir = Math.atan2(t.y - this.y, t.x - this.x);
          s.telegraphLine?.(this.x, this.y, this.lanceDir, 260, 0.35);
          s.time?.delayedCall?.(350, () => {
            if (this.dead || !this.target) return;
            this.fireAt(this.target, {
              angle: this.lanceDir, speed: 420, dmg: 30, element: 'void',
              spread: 0, range: 280, texture: 'voidbolt',
            });
          });
        }
        break;
      }
      case 'collapse_burst': {
        if (start) {
          this.collapseAcc = 0;
          this.collapseRing = 0;
          this.collapseSafe = Math.random() * Math.PI * 2;
          this.sprite.setTint(0xff6b6b);
          s.telegraphRing?.(this.x, this.y, 20, 60, 0.5);
          if (this.visible) sfx.play('roar', { vol: 0.55 });
        }
        this.sprite.body.setVelocity(0, 0);
        this.collapseAcc = (this.collapseAcc || 0) + dt;
        this.collapseSafe = (this.collapseSafe || 0) + dt * 1.2;
        if (this.collapseAcc > 0.85 && this.collapseRing < 3) {
          this.collapseAcc = 0;
          this.collapseRing++;
          const r = 40 + this.collapseRing * 36;
          s.fx?.ring?.(this.x, this.y, r, 0xff6b6b, 280, 0.75);
          const wedge = 0.55;
          for (const p of s.livePlayers()) {
            const d = Math.hypot(p.x - this.x, p.y - this.y);
            if (Math.abs(d - r) > 18) continue;
            let ang = Math.atan2(p.y - this.y, p.x - this.x) - this.collapseSafe;
            while (ang > Math.PI) ang -= Math.PI * 2;
            while (ang < -Math.PI) ang += Math.PI * 2;
            if (Math.abs(ang) < wedge) continue;
            s.hurtPlayer(p, 32 * s.dmgScale, { element: 'void', source: this.type });
          }
        }
        if (this.bossBusy <= 0.05) this.restoreBaseTint();
        break;
      }
      case 'gravity_orrery': {
        if (start) {
          this.comboStage = 0;
          this.tearX = t.x;
          this.tearY = t.y;
          this.tearT = 1.2;
          this.tearPulled = false;
          this.sprite.setTint(0x9b6bff);
          s.telegraphCircle?.(this.tearX, this.tearY, 64, this.tearT);
        }
        this.sprite.body.setVelocity(0, 0);
        if (this.comboStage === 0) {
          this.tearT -= dt;
          for (const p of s.livePlayers()) {
            const d = Math.hypot(p.x - this.tearX, p.y - this.tearY);
            if (d < 120 && d > 4) {
              const a = Math.atan2(this.tearY - p.y, this.tearX - p.x);
              const pull = 90 * dt;
              if (p.sprite?.body) {
                p.sprite.body.setVelocity(
                  (p.sprite.body.velocity.x || 0) + Math.cos(a) * pull,
                  (p.sprite.body.velocity.y || 0) + Math.sin(a) * pull,
                );
              }
            }
          }
          if (this.tearT <= 0 && !this.tearPulled) {
            this.tearPulled = true;
            s.fx?.ring?.(this.tearX, this.tearY, 64, 0x9b6bff, 320, 0.8);
            for (const p of s.livePlayers()) {
              if (Math.hypot(p.x - this.tearX, p.y - this.tearY) < 64) {
                s.hurtPlayer(p, 28 * s.dmgScale, { element: 'void', source: this.type });
              }
            }
            this.comboStage = 1;
            this.orreryAcc = 0;
            this.orreryAngle = 0;
            this.orreryLap = 3.0;
            this.sprite.setTint(0xffd35a);
          }
        } else {
          this.orreryAcc = (this.orreryAcc || 0) + dt;
          this.orreryAngle = (this.orreryAngle || 0) + (Math.PI * 2 * dt) / (this.orreryLap || 3);
          if (this.orreryAcc > 0.22) {
            this.orreryAcc = 0;
            this.fireAt(t, {
              angle: this.orreryAngle, speed: 200, dmg: 22, element: 'void',
              spread: 0, range: 160, texture: 'voidbolt',
            });
          }
          if (this.bossBusy <= 0.05) this.restoreBaseTint();
        }
        break;
      }
      default:
        break;
    }
  }

  animate(moving) {
    this.sprite.setDepth(this.y);
    this.syncAura();
    if (!this.hasAnim) return;
    if (moving) this.sprite.anims.play(`e_${this.type}_walk`, true);
    else {
      this.sprite.anims.stop();
      this.sprite.setFrame(0);
    }
    if (this.type !== 'turret' && this.type !== 'drill_colossus') this.sprite.setFlipX(Math.cos(this.facing) < 0);
  }

  // ------------------------------------------------------------ client-side (remote) interpolation
  applyNetFlags(flags) {
    const f = Number(flags) || 0;
    this.netState = (f & 1) ? 'attack' : 'idle';
    const elite = !!(f & 2);
    if (elite && !this.isElite) {
      this.isElite = true;
      this.ensureEliteAura();
      this.restoreBaseTint();
    }
    const phase = (f >> 2) & 3;
    if (this.isBoss && phase > 0) this.bossPhase = phase;
    const exposed = !!(f & 16);
    if (exposed !== this.coreExposed) {
      this.coreExposed = exposed;
      this.restoreBaseTint();
    }
  }

  netApply(x, y, hp, shield, state, facing, frozen, stun) {
    this.netX = x;
    this.netY = y;
    this.hp = hp;
    if (shield != null) this.defense = shield;
    this.shield = 0;
    if (typeof state === 'number') this.applyNetFlags(state);
    else this.netState = state;
    this.facing = facing;
    if (frozen && this.frozen <= 0) this.sprite.setTint(0xa8e8ff);
    if (!frozen && this.frozen > 0) {
      this.frozen = 0;
      this.restoreBaseTint();
    }
    this.frozen = frozen ? 1 : 0;
    this.stun = stun ? 1 : 0;
  }

  netUpdate(dt) {
    const dx = this.netX - this.x;
    const dy = this.netY - this.y;
    const moving = Math.hypot(dx, dy) > 1;
    const k = Math.min(1, dt * 12);
    this.sprite.setPosition(this.x + dx * k, this.y + dy * k);
    this.animate(moving);
    if (this.type === 'turret' || this.type === 'drill_colossus') this.sprite.setRotation(this.facing);
  }

  snapshot() {
    const flags =
      (this.state === 'attack' ? 1 : 0) |
      (this.isElite ? 2 : 0) |
      ((this.bossPhase & 3) << 2) |
      (this.coreExposed ? 16 : 0);
    return [this.id, Math.round(this.x), Math.round(this.y), Math.round(this.hp), Math.round(this.defense || 0), flags, +this.facing.toFixed(2), this.frozen > 0 ? 1 : 0, this.stun > 0 ? 1 : 0];
  }

  destroy() {
    this.dead = true;
    this.aura?.destroy?.();
    this.aura = null;
    this.sprite.destroy();
  }
}

export { FAMILIES };
