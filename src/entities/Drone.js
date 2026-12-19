import { ITEMS } from '../data/items.js';
import { ensureWeaponArrays } from '../systems/modUi.js';

const FOLLOW = 22;

function hasAtt(item, prefix) {
  return (item.attachments || []).some((id) => id && String(id).startsWith(prefix));
}

function attTier(item, prefix) {
  const id = (item.attachments || []).find((x) => x && String(x).startsWith(prefix));
  if (!id) return 0;
  const d = ITEMS[id];
  if (d?.tier === 'legendary') return 2;
  if (d?.tier === 'epic') return 2;
  return 1;
}

function mattBonus(item, pred) {
  let n = 0;
  for (const pair of item.moduleAtts || []) {
    for (const id of pair || []) {
      if (id && pred(id, ITEMS[id])) n++;
    }
  }
  return n;
}

export class PlayerDrone {
  constructor(scene, player, item) {
    this.scene = scene;
    this.owner = player;
    this.item = ensureWeaponArrays(item);
    this.legendary = item.id === 'drone_legendary';
    this.maxHp = this.computeMaxHp();
    this.hp = item.hp != null ? Math.min(this.maxHp, item.hp) : this.maxHp;
    this.shield = 0;
    this.shieldMax = hasAtt(item, 'drone_att_shield') ? (attTier(item, 'drone_att_shield') >= 2 ? 60 : 30) : 0;
    this.x = player.x + 12;
    this.y = player.y - 10;
    this.recallUsed = false;
    this.fireCd = 0;
    this.healCd = 0;
    this.shieldCd = 0;
    this.zapCd = 0;
    this.outOfCombat = 0;
    this.sprite = scene.add.image(this.x, this.y, scene.textures.exists('e_drone') ? 'e_drone' : 'bullet').setDepth(20).setScale(0.9);
    this.sprite.setTint(this.legendary ? 0xffd35a : 0xb76bff);
  }

  computeMaxHp() {
    const base = this.legendary ? 140 : 90;
    const hull = attTier(this.item, 'drone_att_hull');
    return Math.round(base * (1 + (hull >= 2 ? 0.6 : hull ? 0.3 : 0)));
  }

  hasModule(id) {
    return (this.item.modules || []).includes(id);
  }

  scoutActive() {
    return this.hasModule('drone_mod_scout');
  }

  persistHp() {
    this.item.hp = this.hp;
  }

  follow(dt) {
    const p = this.owner;
    const tight = attTier(this.item, 'drone_att_thruster') ? 0.7 : 1;
    const tx = p.x + Math.cos(p.aim + 2.4) * FOLLOW * tight;
    const ty = p.y + Math.sin(p.aim + 2.4) * FOLLOW * tight;
    const spd = 90 * (1 + (attTier(this.item, 'drone_att_thruster') >= 2 ? 0.5 : attTier(this.item, 'drone_att_thruster') ? 0.25 : 0));
    const dx = tx - this.x;
    const dy = ty - this.y;
    const d = Math.hypot(dx, dy) || 1;
    const step = Math.min(d, spd * dt);
    this.x += (dx / d) * step;
    this.y += (dy / d) * step;
    this.sprite.setPosition(this.x, this.y);
  }

  takeDamage(n) {
    this.outOfCombat = 0;
    let left = n;
    if (this.shield > 0) {
      const a = Math.min(this.shield, left);
      this.shield -= a;
      left -= a;
    }
    this.hp -= left;
    const recall = hasAtt(this.item, 'drone_att_recall') && !this.recallUsed;
    if (recall && this.hp <= 1 && this.hp > 0) {
      this.recallUsed = true;
      this.hp = 1;
      this.owner.despawnDrone(false);
      return;
    }
    if (this.hp <= 0) this.die();
  }

  die() {
    const s = this.scene;
    if (hasAtt(this.item, 'drone_att_boom')) {
      s.explode(this.x, this.y, 70, 80, this.owner.id, 'physical');
      for (const e of s.enemies.values()) {
        if (!e.dead && Math.hypot(e.x - this.x, e.y - this.y) < 70) e.stun = Math.max(e.stun, 1.2);
      }
    }
    const drops = [];
    for (const id of this.item.modules || []) if (id) drops.push(id);
    for (const id of this.item.attachments || []) if (id) drops.push(id);
    for (const pair of this.item.moduleAtts || []) for (const id of pair || []) if (id) drops.push(id);
    for (const loot of this.item.collector || []) if (loot) drops.push(loot);
    for (const d of drops) {
      const item = typeof d === 'string' ? { id: d, qty: 1, uid: 'dd' + Math.random().toString(36).slice(2, 8) } : d;
      s.spawnPickup({ x: this.x + (Math.random() - 0.5) * 16, y: this.y + (Math.random() - 0.5) * 12, item });
    }
    this.owner.inv.removeUid(this.item.uid, 1);
    this.owner.drone = null;
    this.owner.droneItemUid = null;
    s.hud.message('Drone destroyed', 'red');
    this.destroy();
  }

  nearestEnemy(range) {
    let best = null;
    let bestD = range;
    for (const e of this.scene.enemies.values()) {
      if (e.dead) continue;
      const d = Math.hypot(e.x - this.x, e.y - this.y);
      if (d < bestD) { bestD = d; best = e; }
    }
    return best;
  }

  update(dt) {
    if (!this.owner || this.owner.dead || this.owner.extracted) return;
    this.follow(dt);
    this.outOfCombat += dt;
    if (this.fireCd > 0) this.fireCd -= dt;
    if (this.healCd > 0) this.healCd -= dt;
    if (this.shieldCd > 0) this.shieldCd -= dt;
    if (this.zapCd > 0) this.zapCd -= dt;
    const nano = attTier(this.item, 'drone_att_nano');
    if (nano && this.outOfCombat > 8) this.hp = Math.min(this.maxHp, this.hp + (nano >= 2 ? 4 : 2) * dt);
    if (this.shieldMax && this.outOfCombat > 6) this.shield = Math.min(this.shieldMax, this.shield + 8 * dt);

    const overclock = 1 - 0.15 * mattBonus(this.item, (id) => id.includes('overclock'));
    const sensor = 1 + 0.2 * mattBonus(this.item, (id) => id.includes('sensor'));

    if (this.hasModule('drone_mod_turret') && this.fireCd <= 0) {
      const tgt = this.nearestEnemy(160 * sensor);
      if (tgt && this.scene.los(this.x, this.y, tgt.x, tgt.y)) {
        const ammo = this.item.turretAmmo || 0;
        if (ammo > 0 || this.scene.training) {
          if (!this.scene.training) this.item.turretAmmo = ammo - 1;
          const a = Math.atan2(tgt.y - this.y, tgt.x - this.x);
          const hv = 1 + 0.15 * mattBonus(this.item, (id) => id.includes('hv') || id.includes('velocity'));
          this.scene.spawnProjectile({
            x: this.x, y: this.y, angle: a, speed: 420, range: 180, dmg: Math.round(12 * hv),
            element: 'physical', isBullet: true, ap: 0.1, knock: 30, owner: this.owner.id, team: this.owner.team, texture: 'bullet',
          });
          this.fireCd = 0.28 * overclock;
        }
      }
    }

    if (this.hasModule('drone_mod_medic') && this.healCd <= 0) {
      const fill = this.item.medicFill || 0;
      if (fill > 0) {
        const bio = 1 + 0.2 * mattBonus(this.item, (id) => id.includes('bio'));
        const amt = Math.min(fill, 12 * bio);
        this.item.medicFill = fill - amt;
        this.owner.heal(amt);
        this.healCd = 2.4 * overclock;
      }
    }

    if (this.hasModule('drone_mod_shield') && this.shieldCd <= 0) {
      const fill = this.item.shieldFill || 0;
      if (fill > 0 && this.owner.shieldMax) {
        const cap = 1 + 0.2 * mattBonus(this.item, (id) => id.includes('capacitor'));
        const amt = Math.min(fill, 20 * cap);
        this.item.shieldFill = fill - amt;
        this.owner.addShield(amt);
        this.shieldCd = 2.8 * overclock;
      }
    }

    if (this.hasModule('drone_mod_collector')) {
      const extra = 2 * mattBonus(this.item, (id) => id.includes('cargo'));
      const cap = 4 + extra;
      this.item.collector = this.item.collector || [];
      for (const pk of [...this.scene.pickups.values()]) {
        if (pk.taken || !pk.item) continue;
        if (this.item.collector.length >= cap) break;
        if (Math.hypot(pk.x - this.x, pk.y - this.y) > 28 * sensor) continue;
        this.item.collector.push(pk.item);
        pk.taken = true;
        pk.sprite?.destroy();
        this.scene.pickups.delete(pk.id);
      }
    }

    if (this.hasModule('drone_mod_zapper') && this.zapCd <= 0) {
      const chain = mattBonus(this.item, (id) => id.includes('chain') || id.includes('coil')) ? 1 : 0;
      const cost = chain ? 16 : 20;
      if (this.owner.mana >= cost) {
        const tgt = this.nearestEnemy(140 * sensor);
        if (tgt) {
          this.owner.mana -= cost;
          this.scene.damageEnemy(tgt, { amount: 45, element: 'lightning', isBullet: false, ap: 1, knock: 20, angle: Math.atan2(tgt.y - this.y, tgt.x - this.x), from: this.owner.id, stun: 0.35, slow: 1 });
          if (chain) {
            const t2 = this.nearestEnemy(90);
            if (t2 && t2 !== tgt) this.scene.damageEnemy(t2, { amount: 32, element: 'lightning', isBullet: false, ap: 1, knock: 10, angle: 0, from: this.owner.id, slow: 1 });
          }
          this.scene.fx.lightning([[this.x, this.y], [tgt.x, tgt.y]]);
          this.zapCd = 3.5 * overclock;
        }
      }
    }

    if (this.hasModule('drone_mod_scout')) {
      const wide = mattBonus(this.item, (id) => id.includes('threat')) ? 220 : 160;
      const tx = Math.floor(this.x / 16);
      const ty = Math.floor(this.y / 16);
      const r = Math.ceil(wide / 16);
      for (let y = ty - r; y <= ty + r; y++) {
        for (let x = tx - r; x <= tx + r; x++) {
          if (x < 0 || y < 0 || x >= this.scene.level.w || y >= this.scene.level.h) continue;
          if (Math.hypot(x - tx, y - ty) <= r) this.scene.explored[y * this.scene.level.w + x] = 1;
        }
      }
    }

    this.persistHp();
  }

  destroy() {
    this.sprite?.destroy();
  }
}

export function droneRepairRate(item) {
  return item?.id === 'drone_legendary' ? 6 : 3;
}
