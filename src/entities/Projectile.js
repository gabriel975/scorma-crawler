// @ts-check
import { TILE, WORLD_ART_SCALE } from '../config.js';
import { applyArtScale } from '../gen/artScale.js';

// Projectiles are simulated manually (no arcade bodies): fast, predictable, and cheap.
// opts: { x, y, angle, speed, range, dmg, element, isBullet, ap, knock, owner (player id | 'enemy'),
//         source (enemy type / cause id for death UI), team, enemyOwned, texture, pierceWalls,
//         explosive, burn, slow, homing, targetPlayer, net }
export class Projectile {
  /**
   * @param {any} scene
   * @param {any} o
   */
  constructor(scene, o) {
    this.scene = scene;
    this.dmg = o.dmg ?? 10;
    this.element = o.element ?? 'physical';
    this.isBullet = o.isBullet ?? true;
    this.ap = o.ap ?? 0;
    this.knock = o.knock ?? 50;
    this.team = o.team ?? 0;
    this.enemyOwned = o.enemyOwned ?? false;
    this.pierceWalls = o.pierceWalls ?? false;
    this.explosive = o.explosive ?? 0;
    this.burn = o.burn ?? 0;
    this.burnDps = o.burnDps ?? 0;
    this.slow = o.slow ?? 0;
    this.homing = o.homing ?? 0;
    this.crit = o.crit ?? false;
    this.pierce = o.pierce ?? 0;
    this.range = o.range ?? 0;
    this.tint = o.tint ?? null;
    this.scale = o.scale ?? 1;
    this.gravityDrop = o.gravityDrop ?? false;
    this.bounces = o.bounces ?? 0;
    this.pull = o.pull ?? 0;
    this.owner = o.owner ?? null;
    // Prefer explicit source (enemy type id); fall back to owner only when it is not the generic 'enemy' token.
    this.source = o.source || (o.owner && o.owner !== 'enemy' ? o.owner : null) || (o.enemyOwned ? 'enemy' : null);
    this.netId = o.netId ?? null;
    this.manaOnHit = o.manaOnHit ?? 0;
    this.seekEnemy = o.seekEnemy ?? null;
    this.targetPlayer = o.targetPlayer ?? null;
    this.lightR = o.lightR ?? 0;
    this.x = o.x;
    this.y = o.y;
    this.angle = o.angle;
    this.speed = o.speed;
    this.vx = Math.cos(o.angle) * o.speed;
    this.vy = Math.sin(o.angle) * o.speed;
    this.traveled = 0;
    this.dead = false;
    this.hitSet = new Set();
    this.sprite = scene.add.image(o.x, o.y, o.texture || 'bullet').setDepth(3000).setRotation(o.angle);
    applyArtScale(this.sprite, o.scale || 1);
    if (o.tint != null) this.sprite.setTint(o.tint);
    this.radius = o.radius || 3;
    this._trailAcc = 0;
  }

  update(dt) {
    if (this.dead) return;
    const s = this.scene;
    // Pooled trail segments
    this._trailAcc = (this._trailAcc || 0) + dt;
    if (this._trailAcc > 0.03 && s.animJuice) {
      this._trailAcc = 0;
      const trailColor = this.element === 'fire' ? 0xff8c5a
        : this.element === 'ice' ? 0xa8e8ff
        : this.element === 'void' ? 0xb06bff
        : this.element === 'lightning' ? 0x7fe3ff
        : 0xfff2b0;
      s.animJuice.spawnTrail(this.x, this.y, { color: trailColor, scale: 0.55, life: 0.16 });
    }
    const homingTarget = (this.seekEnemy && !this.seekEnemy.dead) ? this.seekEnemy : (this.homing && this.targetPlayer && !this.targetPlayer.dead ? this.targetPlayer : null);
    if (this.homing && homingTarget) {
      const want = Math.atan2(homingTarget.y - this.y, homingTarget.x - this.x);
      const cur = Math.atan2(this.vy, this.vx);
      let d = want - cur;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      const turn = Math.max(-this.homing * dt * 3, Math.min(this.homing * dt * 3, d));
      const spd = Math.hypot(this.vx, this.vy);
      this.vx = Math.cos(cur + turn) * spd;
      this.vy = Math.sin(cur + turn) * spd;
      this.sprite.setRotation(cur + turn);
    }
    const slow = this.scene.chronoSlowAt ? this.scene.chronoSlowAt(this.x, this.y) : 1;
    this.vx *= 1; this.vy *= 1;
    const steps = Math.max(1, Math.ceil((Math.hypot(this.vx, this.vy) * dt * slow) / 6));
    for (let i = 0; i < steps && !this.dead; i++) {
      const nx = this.x + (this.vx * dt * slow) / steps;
      const ny = this.y + (this.vy * dt * slow) / steps;
      this.traveled += Math.hypot(nx - this.x, ny - this.y);
      const ttx = Math.floor(nx / TILE);
      const tty = Math.floor(ny / TILE);
      // Explosive props sit on floor — check before wall solid so shots can detonate them.
      if (s.explosiveProps?.size && s.hitExplosiveAt?.(ttx, tty, this.owner)) {
        this.onWall(nx, ny);
        return;
      }
      if (!this.pierceWalls && (s.solidAtWorld ? s.solidAtWorld(nx, ny) : s.solidAt(ttx, tty))) {
        // Destructible cover absorbs the hit (and may break).
        s.hitCoverAt?.(ttx, tty, this.dmg, this.owner);
        this.onWall(nx, ny);
        return;
      }
      this.x = nx;
      this.y = ny;
      if (this.traveled >= this.range) {
        this.expire();
        return;
      }
      if (this.enemyOwned) this.checkPlayers();
      else this.checkEnemies();
    }
    this.sprite.setPosition(this.x, this.y);
    if (this.gravityDrop) {
      const t = this.traveled / this.range;
      this.sprite.setScale(WORLD_ART_SCALE * (this.scale || 1) * (1 + Math.sin(t * Math.PI) * 0.6));
    }
  }

  checkEnemies() {
    const s = this.scene;
    for (const e of s.enemies.values()) {
      if (e.dead || this.hitSet.has(e.id)) continue;
      const r = e.def.size / 2 + this.radius;
      if (Math.abs(e.x - this.x) > r || Math.abs(e.y - this.y) > r) continue;
      if ((e.x - this.x) ** 2 + (e.y - this.y) ** 2 > r * r) continue;
      this.hitSet.add(e.id);
      this.onHitEnemy(e);
      if (this.pierce > 0) this.pierce--;
      else {
        this.kill();
        return;
      }
    }
    // PvP: player projectiles against rival players
    if (s.pvp && this.owner === s.myId) {
      for (const o of s.remotePlayers()) {
        if (o.dead || o.extracted || o.team === s.me.team || this.hitSet.has(o.id)) continue;
        const r = 7 + this.radius;
        if ((o.x - this.x) ** 2 + (o.y - this.y) ** 2 > r * r) continue;
        this.hitSet.add(o.id);
        s.hitRival(o, this.dmg, this.element, this.vx, this.vy);
        this.kill();
        return;
      }
    }
  }

  checkPlayers() {
    const s = this.scene;
    const me = s.me;
    if (!me || me.dead || me.extracted || me.invuln > 0) return;
    const r = 6 + this.radius;
    if ((me.x - this.x) ** 2 + (me.y - this.y) ** 2 > r * r) return;
    me.takeDamage(this.dmg, {
      element: this.element,
      kx: this.vx * 0.3,
      ky: this.vy * 0.3,
      source: this.source || 'enemy',
    });
    if (this.netId) s.net?.send({ t: 'projHit', id: this.netId });
    this.kill();
  }

  onHitEnemy(e) {
    const s = this.scene;
    const angle = Math.atan2(this.vy, this.vx);
    if (this.explosive) {
      s.explode(this.x, this.y, this.explosive, this.dmg, this.owner, this.element);
      return;
    }
    s.damageEnemy(e, {
      amount: this.dmg, element: this.element, isBullet: this.isBullet, ap: this.ap, knock: this.knock, angle, from: this.owner, crit: this.crit, burn: this.burn, burnDps: this.burnDps, manaOnHit: this.manaOnHit, slow: this.slow,
    });
    if (this.pull) {
      const owner = this.owner === s.myId ? s.me : s.remote.get(this.owner);
      if (owner) {
        const a = Math.atan2(owner.y - e.y, owner.x - e.x);
        e.knockVx = Math.cos(a) * this.pull;
        e.knockVy = Math.sin(a) * this.pull;
        e.sprite.body.velocity.x += e.knockVx;
        e.sprite.body.velocity.y += e.knockVy;
      }
    }
  }

  onWall(x, y) {
    if (this.bounces > 0 && !this.explosive) {
      this.bounces--;
      const tx = Math.floor(x / TILE);
      const ty = Math.floor(y / TILE);
      const solid = (px, py) => (this.scene.solidAtWorld
        ? this.scene.solidAtWorld(px, py)
        : this.scene.solidAt(Math.floor(px / TILE), Math.floor(py / TILE)));
      const hitX = solid(tx * TILE + (this.vx >= 0 ? TILE + 1 : -1), this.y);
      const hitY = solid(this.x, ty * TILE + (this.vy >= 0 ? TILE + 1 : -1));
      if (hitX) this.vx *= -1;
      if (hitY) this.vy *= -1;
      if (!hitX && !hitY) { this.vx *= -1; this.vy *= -1; }
      const spd = Math.hypot(this.vx, this.vy);
      this.sprite.setRotation(Math.atan2(this.vy, this.vx));
      this.x += Math.sign(this.vx) * 2;
      this.y += Math.sign(this.vy) * 2;
      this.hitSet.clear();
      void spd;
      return;
    }
    if (this.explosive) {
      this.scene.explode(this.x, this.y, this.explosive, this.dmg, this.owner, this.element);
    } else if (!this.enemyOwned) this.scene.fx.spark(this.x, this.y);
    this.kill();
  }

  expire() {
    if (this.explosive) this.scene.explode(this.x, this.y, this.explosive, this.dmg, this.owner, this.element);
    this.kill();
  }

  kill() {
    this.dead = true;
    this.sprite.destroy();
  }
}
