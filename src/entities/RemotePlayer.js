// @ts-check
import { Avatar } from './Avatar.js';
import { sanitizeCosmetics, DEFAULT_COSMETICS } from '../data/cosmetics.js';

// A peer's crawler as seen locally. Positions are interpolated between network updates.
export class RemotePlayer {
  constructor(scene, { id, name, team, x, y, color, joinSeq = null, cosmetics = null }) {
    this.scene = scene;
    this.id = id;
    this.name = name;
    this.team = team;
    this.joinSeq = joinSeq;
    this.local = false;
    this.cosmetics = sanitizeCosmetics(cosmetics || DEFAULT_COSMETICS);
    this.avatar = new Avatar(scene, x, y, { physics: false, label: name, color, cosmetics: this.cosmetics });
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
    this.def = 0;
    this.dr = 0;
    this.dh = 0;
    this.dv = 0;
    this.db = 0;
    this.ih = null;
    this.iv = null;
    this.ib = null;
    this.set = null;
    this.downed = false;
    this.dead = false;
    this.extracted = false;
    this.lostConn = false;
    this._deathFxPlayed = false;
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
    // Disconnect / leave marks stay sticky so a late ps cannot revive a ghost.
    if (this.lostConn || this.dead || this.extracted) {
      if (m.dd) this.dead = true;
      if (m.ex) this.extracted = true;
      this.avatar.setVisible(false);
      return;
    }
    this.tx = m.x;
    this.ty = m.y;
    this.aim = m.a;
    this.moving = !!m.m;
    this.hp = m.hp;
    this.hpMax = m.hm;
    this.def = m.def || 0;
    this.dr = m.dr || 0;
    this.dh = m.dh || 0;
    this.dv = m.dv || 0;
    this.db = m.db || 0;
    this.ih = m.ih || null;
    this.iv = m.iv || null;
    this.ib = m.ib || null;
    this.set = m.set || null;
    this.shield = 0;
    this.shieldMax = 0;
    this.downed = !!m.dn;
    // Dead / extracted are sticky once set (no mid-raid respawn outside training).
    if (m.ex) this.extracted = true;
    if (m.dd) {
      // Prefer scene death presentation (FX + spectate end) over a silent hide.
      if (typeof this.scene.markRemoteDead === 'function') {
        this.scene.markRemoteDead(this.id, {
          joinSeq: this.joinSeq,
          x: this.tx,
          y: this.ty,
          playFx: true,
          log: false,
          lostConn: false,
        });
      } else {
        this.dead = true;
        this.downed = false;
        this.avatar.setVisible(false);
      }
      return;
    }
    this.held = m.w;
    this.vx = m.vx;
    this.vy = m.vy;
    this.lightRadius = m.lr || 40;
    this.luck = m.lk || 0;
    this.sprinting = !!m.sp;
    // Cosmetics + per-slot armor piece ids / durability → layered look
    if (m.cos || m.ih !== undefined || m.iv !== undefined || m.ib !== undefined
      || m.dh !== undefined || m.dv !== undefined || m.db !== undefined) {
      if (m.cos) this.cosmetics = sanitizeCosmetics(m.cos);
      this.avatar.applyNetAppearance({
        cos: this.cosmetics,
        ih: this.ih, iv: this.iv, ib: this.ib,
        dh: this.dh, dv: this.dv, db: this.db,
      });
    }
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
