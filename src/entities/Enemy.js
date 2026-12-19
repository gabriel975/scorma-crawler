import { TILE } from '../config.js';
import { enemyDef, FAMILIES, BOSS_MINIONS } from '../data/enemies.js';
import { findPath } from '../systems/pathfind.js';
import { sfx } from '../systems/sfx.js';

const SHIELDS = { cult_gunner: 20, cult_caster: 30, golem: 40, turret: 30, drone: 0, drill_colossus: 200, tomb_lich: 150 };

export class Enemy {
  constructor(scene, { id, type, x, y, hp, remote = false, nest = false }) {
    this.scene = scene;
    this.id = id;
    this.type = type;
    this.def = enemyDef(type);
    this.isBoss = !!scene.bossTypes[type];
    this.remote = remote;
    this.nest = !!nest;
    this.maxHp = Math.round(this.def.hp * scene.hpScale);
    this.hp = hp ?? this.maxHp;
    this.maxShield = SHIELDS[type] || 0;
    this.shield = this.maxShield;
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
    this.bossPhase = 0;
    this.bossTimer = 2.5;
    this.bossBusy = 0;
    this.telegraphs = [];
    this.knockVx = 0;
    this.knockVy = 0;
    this.spawnT = 0;
    this.visible = false;
    this.seenOnce = false;

    const tex = `e_${type}`;
    const hasAnim = scene.textures.get(tex).frameTotal > 2;
    this.sprite = scene.physics.add.sprite(x, y, tex, 0).setDepth(10);
    this.sprite.enemy = this;
    const r = Math.max(5, this.def.size / 2 - 2);
    this.sprite.body.setCircle(r, this.sprite.width / 2 - r, this.sprite.height / 2 - r);
    this.sprite.body.setDrag(600, 600);
    if (type === 'wraith') this.sprite.setAlpha(0.8);
    if (hasAnim) {
      if (!scene.anims.exists(tex + '_walk')) scene.anims.create({ key: tex + '_walk', frames: scene.anims.generateFrameNumbers(tex, { start: 0, end: 1 }), frameRate: 7, repeat: -1 });
    }
    this.hasAnim = hasAnim;
    this.netX = x;
    this.netY = y;
    this.netState = 'idle';
  }

  get x() {
    return this.sprite.x;
  }
  get y() {
    return this.sprite.y;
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
        this.sprite.clearTint();
      }
    }
    if (this.stun > 0) this.stun -= dt;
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
    for (const p of s.livePlayers()) {
      const drone = p.drone;
      if (!drone || drone.hp <= 0) continue;
      const decoy = (drone.item?.attachments || []).some((id) => id && String(id).startsWith('drone_att_decoy'));
      if (!decoy) continue;
      const d = Math.hypot(drone.x - this.x, drone.y - this.y);
      if (d > this.def.see * 1.2) continue;
      if (!s.los(this.x, this.y, drone.x, drone.y)) continue;
      if (!best || d < bestD * 0.85) {
        bestD = d;
        best = drone;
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
      this.pathTimer = 0.7 + Math.random() * 0.3;
      const p = findPath(s.level.w, s.level.h, s.passable, Math.floor(this.x / TILE), Math.floor(this.y / TILE), Math.floor(tx / TILE), Math.floor(ty / TILE), 1800);
      this.path = p && p.length ? p : null;
      if (!this.path) return this.moveToward(tx, ty, speedMul * 0.5);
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
          s.damageEnemy(best, { amount: this.def.dmg || 8, element: 'physical', isBullet: false, knock: 40, angle: this.facing, from: this.id });
        }
      }
      return;
    }
    const t = this.target;
    if (!t || t.dead || t.extracted || (t.hp != null && t.hp <= 0 && t.takeDamage)) {
      this.target = null;
      this.state = 'investigate';
      return;
    }
    if (t.takeDamage && t.owner) {
      const dDrone = Math.hypot(t.x - this.x, t.y - this.y);
      this.facing = Math.atan2(t.y - this.y, t.x - this.x);
      if (dDrone > (this.def.atkRange || 18) + 4) this.navigate(t.x, t.y, dt, 1);
      else if (this.atkCd <= 0) {
        this.atkCd = 1 / (this.def.atkRate || 1);
        t.takeDamage(this.def.dmg || 8);
      }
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
        if (goal) this.navigate(goal.x, goal.y, dt, 1);
      }
    } else if (def.atk === 'ranged') {
      const inRange = seen && d <= def.atkRange && s.los(this.x, this.y, t.x, t.y);
      if (inRange) {
        this.facing = Math.atan2(t.y - this.y, t.x - this.x);
        if (d < def.atkRange * 0.45 && this.root <= 0) {
          // back away
          const a = Math.atan2(this.y - t.y, this.x - t.x);
          this.sprite.body.setVelocity(Math.cos(a) * this.speed * 0.7, Math.sin(a) * this.speed * 0.7);
        } else this.sprite.body.setVelocity(this.knockVx, this.knockVy);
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
    this.sprite.clearTint();
    if (!t || t.dead) return;
    const d = Math.hypot(t.x - this.x, t.y - this.y);
    if (def.atk === 'melee' || def.atk === 'swarm') {
      this.atkCd = 1 / def.atkRate;
      if (d <= def.atkRange + 12) {
        const a = Math.atan2(t.y - this.y, t.x - this.x);
        s.hurtPlayer(t, def.dmg * s.dmgScale, { element: def.element || 'physical', kx: Math.cos(a) * 120, ky: Math.sin(a) * 120, source: this.type });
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
    const tex = { skeleton_archer: 'arrow', drone: 'laser', turret: 'laser', cult_gunner: 'bullet', cult_caster: 'voidbolt', tomb_lich: 'voidbolt', drill_colossus: 'laser', rootmother: 'iceshard' }[this.type] || 'bullet';
    const dmg = (opts.dmg || def.dmg) * s.dmgScale;
    s.spawnEnemyProjectile({ x: this.x, y: this.y, angle: opts.angle ?? a, speed, range: (def.atkRange || 200) * 1.4, dmg, element: def.element || 'physical', texture: tex, homing: def.homing || opts.homing || 0, targetId: t.id, tint: tex === 'bullet' ? 0xff8c5a : null });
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
  bossUpdate(dt) {
    const s = this.scene;
    const t = this.target;
    if (this.bossBusy > 0) {
      this.bossBusy -= dt;
      this.bossAct(dt);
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
    } else if (d > this.def.atkRange) this.navigate(t.x, t.y, dt, 1);
    else this.sprite.body.setVelocity(0, 0);
    this.facing = Math.atan2(t.y - this.y, t.x - this.x);
    if (this.type === 'drill_colossus') this.sprite.setRotation(this.facing);
    this.animate(this.sprite.body.speed > 5);
    if (this.bossTimer <= 0) {
      const phases = this.def.phases;
      const hpFrac = this.hp / this.maxHp;
      this.bossTimer = hpFrac < 0.4 ? 2.6 : 3.8;
      this.bossPhase = (this.bossPhase + 1) % phases.length;
      this.currentPhase = phases[this.bossPhase];
      // tomb lich melee range check
      if (this.type === 'tomb_lich' && this.currentPhase === 'blink' && d > 160) this.currentPhase = 'volley';
      if (this.type === 'rootmother' && this.currentPhase === 'slam' && d > 70) this.currentPhase = 'roots';
      this.bossBusy = 1.6;
      this.bossStep = 0;
      this.bossStart = true;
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
          this.chargeT = 0.9;
          this.sprite.setTint(0xff8080);
          s.telegraphLine(this.x, this.y, this.chargeDir, 180, 0.9);
          if (this.visible) sfx.play('roar', { vol: 0.5 });
        }
        this.chargeT -= dt;
        if (this.chargeT > 0) {
          this.sprite.body.setVelocity(0, 0);
          return;
        }
        this.sprite.clearTint();
        this.sprite.body.setVelocity(Math.cos(this.chargeDir) * 240, Math.sin(this.chargeDir) * 240);
        this.sprite.setRotation(this.chargeDir);
        for (const p of s.livePlayers()) {
          if (Math.hypot(p.x - this.x, p.y - this.y) < 26 && !this.hitSet?.has(p.id)) {
            (this.hitSet ||= new Set()).add(p.id);
            s.hurtPlayer(p, this.def.dmg * s.dmgScale, { kx: Math.cos(this.chargeDir) * 260, ky: Math.sin(this.chargeDir) * 260, source: this.type });
          }
        }
        if (this.bossBusy <= 0.05) this.hitSet = null;
        if (this.sprite.body.blocked.none === false) {
          this.bossBusy = 0;
          this.hitSet = null;
          s.fx.shake(0.01, 200);
        }
        break;
      }
      case 'drones':
      case 'hounds':
      case 'raise': {
        if (start) {
          this.sprite.setTint(0xffd080);
          const type = BOSS_MINIONS[this.type];
          for (let i = 0; i < 2; i++) {
            const a = Math.random() * Math.PI * 2;
            const c = s.randomNearbyFloor(this.x + Math.cos(a) * 30, this.y + Math.sin(a) * 30, 2);
            if (c) s.spawnEnemy(type, c[0] * TILE + 8, c[1] * TILE + 8);
          }
          if (this.visible) sfx.play('roar', { vol: 0.4 });
        }
        this.sprite.body.setVelocity(0, 0);
        if (this.bossBusy <= 0.05) this.sprite.clearTint();
        break;
      }
      case 'spin': {
        this.sprite.body.setVelocity(0, 0);
        this.spinAcc = (this.spinAcc || 0) + dt;
        if (this.spinAcc > 0.5) {
          this.spinAcc = 0;
          for (let i = 0; i < 8; i++) this.fireAt(t, { angle: (i / 8) * Math.PI * 2 + this.bossStep * 0.2, speed: 160, dmg: 14, spread: 0 });
          this.bossStep++;
        }
        break;
      }
      case 'roots': {
        if (start) {
          this.sprite.setTint(0xb8ff7a);
          this.rootTargets = s.livePlayers().map((p) => ({ x: p.x, y: p.y }));
          for (const r of this.rootTargets) s.telegraphCircle(r.x, r.y, 24, 0.9);
          this.rootT = 0.9;
        }
        this.sprite.body.setVelocity(0, 0);
        this.rootT -= dt;
        if (this.rootT <= 0 && this.rootTargets) {
          for (const r of this.rootTargets) {
            s.fx.particles(r.x, r.y, { count: 10, color: 0x58c45e, speed: 70, life: 350, size: 2 });
            s.fx.ring(r.x, r.y, 24, 0x58c45e, 300, 0.7);
            for (const p of s.livePlayers()) if (Math.hypot(p.x - r.x, p.y - r.y) < 24) s.hurtPlayer(p, this.def.dmg * s.dmgScale, { source: this.type, root: 1.2 });
          }
          this.rootTargets = null;
          this.sprite.clearTint();
          if (this.visible) sfx.play('earth');
        }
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
          this.sprite.clearTint();
        }
        break;
      }
      case 'volley': {
        this.sprite.body.setVelocity(0, 0);
        this.volleyAcc = (this.volleyAcc || 0) + dt;
        if (start) this.volleyAcc = 0.3;
        if (this.volleyAcc > 0.35 && this.bossStep < 4) {
          this.volleyAcc = 0;
          this.bossStep++;
          for (let i = -1; i <= 1; i++) {
            const a = Math.atan2(t.y - this.y, t.x - this.x) + i * 0.25;
            this.fireAt(t, { angle: a, speed: 150, dmg: 16, homing: 0.5, spread: 0 });
          }
        }
        break;
      }
      case 'blink': {
        if (start) {
          const a = Math.random() * Math.PI * 2;
          const c = s.randomNearbyFloor(t.x + Math.cos(a) * 60, t.y + Math.sin(a) * 60, 2);
          s.fx.particles(this.x, this.y, { count: 14, color: 0xc98cff, speed: 80, life: 400 });
          if (c) this.sprite.setPosition(c[0] * TILE + 8, c[1] * TILE + 8);
          s.fx.particles(this.x, this.y, { count: 14, color: 0xc98cff, speed: 80, life: 400 });
          if (this.visible) sfx.play('blink');
          this.bossBusy = 0.6;
          s.time.delayedCall(300, () => {
            if (this.dead || !this.target) return;
            for (let i = 0; i < 2; i++) this.fireAt(this.target, { speed: 170, dmg: 18, homing: 0.3 });
          });
        }
        this.sprite.body.setVelocity(0, 0);
        break;
      }
      default:
        break;
    }
  }

  animate(moving) {
    this.sprite.setDepth(this.y);
    if (!this.hasAnim) return;
    if (moving) this.sprite.anims.play(`e_${this.type}_walk`, true);
    else {
      this.sprite.anims.stop();
      this.sprite.setFrame(0);
    }
    if (this.type !== 'turret' && this.type !== 'drill_colossus') this.sprite.setFlipX(Math.cos(this.facing) < 0);
  }

  // ------------------------------------------------------------ client-side (remote) interpolation
  netApply(x, y, hp, shield, state, facing, frozen, stun) {
    this.netX = x;
    this.netY = y;
    this.hp = hp;
    this.shield = shield;
    this.netState = state;
    this.facing = facing;
    if (frozen && this.frozen <= 0) this.sprite.setTint(0xa8e8ff);
    if (!frozen && this.frozen > 0) this.sprite.clearTint();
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
    return [this.id, Math.round(this.x), Math.round(this.y), Math.round(this.hp), Math.round(this.shield), this.state === 'attack' ? 1 : 0, +this.facing.toFixed(2), this.frozen > 0 ? 1 : 0, this.stun > 0 ? 1 : 0];
  }

  destroy() {
    this.dead = true;
    this.sprite.destroy();
  }
}

export { FAMILIES };
