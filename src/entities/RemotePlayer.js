import { Avatar } from './Avatar.js';

// A peer's crawler as seen locally. Positions are interpolated between network updates.
export class RemotePlayer {
  constructor(scene, { id, name, team, x, y, color }) {
    this.scene = scene;
    this.id = id;
    this.name = name;
    this.team = team;
    this.local = false;
    this.avatar = new Avatar(scene, x, y, { physics: false, label: name, color });
    this.tx = x;
    this.ty = y;
    this.x = x;
    this.y = y;
    this.aim = 0;
    this.moving = false;
    this.hp = 100;
    this.hpMax = 100;
    this.shield = 0;
    this.shieldMax = 0;
    this.downed = false;
    this.dead = false;
    this.extracted = false;
    this.held = null;
    this.vx = 0;
    this.vy = 0;
    this.lightRadius = 40;
    this.luck = 0;
    this.sprinting = false;
    this.lastUpdate = scene.time.now;
    this.visible = false;
  }

  apply(m) {
    this.tx = m.x;
    this.ty = m.y;
    this.aim = m.a;
    this.moving = !!m.m;
    this.hp = m.hp;
    this.hpMax = m.hm;
    this.shield = m.sh;
    this.shieldMax = m.sm;
    this.downed = !!m.dn;
    this.dead = !!m.dd;
    this.extracted = !!m.ex;
    this.held = m.w;
    this.vx = m.vx;
    this.vy = m.vy;
    this.lightRadius = m.lr || 40;
    this.luck = m.lk || 0;
    this.sprinting = !!m.sp;
    this.lastUpdate = this.scene.time.now;
    // teleport on big jumps (blink / spawn)
    if (Math.hypot(this.tx - this.x, this.ty - this.y) > 90) {
      this.x = this.tx;
      this.y = this.ty;
    }
  }

  update(dt) {
    const k = Math.min(1, dt * 14);
    this.x += (this.tx - this.x) * k;
    this.y += (this.ty - this.y) * k;
    this.avatar.tick(dt);
    this.avatar.setVisual(this.x, this.y, this.aim, this.moving, this.held, this.downed, this.sprinting);
    if (this.dead || this.extracted) this.avatar.setVisible(false);
  }

  setName(name) {
    this.name = String(name || 'Crawler').slice(0, 14);
    this.avatar.setLabel(this.name);
  }

  setVisible(v) {
    this.visible = v;
    this.avatar.setVisible(v && !this.dead && !this.extracted);
  }

  destroy() {
    this.avatar.destroy();
  }
}
