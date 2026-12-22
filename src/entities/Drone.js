import { ITEMS } from '../data/items.js';
import { ensureWeaponArrays, droneMaxHp, droneTurretAmmoCap } from '../systems/modUi.js';
import { keystoneSalvageDrone } from '../systems/keystones.js';
import { TILE } from '../config.js';
import { isSolid } from '../gen/cave.js';
import { findPath } from '../systems/pathfind.js';

const FOLLOW = 22;

function hasAtt(item, prefix) {
  return (item.attachments || []).some((id) => id && String(id).startsWith(prefix));
}

function attEff(item, prefix, key, fallback = 0) {
  let best = fallback;
  for (const id of item.attachments || []) {
    if (!id || !String(id).startsWith(prefix)) continue;
    const v = ITEMS[id]?.eff?.[key];
    if (typeof v === 'number') best = Math.max(best, v);
    else if (v) best = v;
  }
  return best;
}

/** Sum module-attachment eff values (tier-aware) matching a predicate. */
function mattEffSum(item, key, pred) {
  let sum = 0;
  for (const pair of item.moduleAtts || []) {
    for (const id of pair || []) {
      if (!id) continue;
      const d = ITEMS[id];
      if (!d || (pred && !pred(id, d))) continue;
      const v = d.eff?.[key];
      if (typeof v === 'number') sum += v;
    }
  }
  return sum;
}

function mattHas(item, pred) {
  for (const pair of item.moduleAtts || []) {
    for (const id of pair || []) {
      if (id && pred(id, ITEMS[id])) return true;
    }
  }
  return false;
}

export class PlayerDrone {
  constructor(scene, player, item) {
    this.scene = scene;
    this.owner = player;
    this.item = ensureWeaponArrays(item);
    this.legendary = item.id === 'drone_legendary';
    this.maxHp = this.computeMaxHp();
    this.hp = item.hp != null ? Math.min(this.maxHp, item.hp) : this.maxHp;
    if (this.hasModule('drone_mod_turret') && (item.turretAmmo || 0) > 0) {
      const mul = this.ownerStats().turretAmmoMul || 1;
      if (mul !== 1 && !item._raidAmmoScaled) {
        item.turretAmmo = Math.round(item.turretAmmo * mul);
        item._raidAmmoScaled = true;
      }
    }
    this.shield = 0;
    this.shieldMax = attEff(item, 'drone_att_shield', 'shield', 0) || 0;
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

  ownerStats() {
    return this.owner?.stats || {};
  }

  computeMaxHp() {
    return Math.round(droneMaxHp(this.item) * (this.ownerStats().droneHpMul || 1));
  }

  hasModule(id) {
    return (this.item.modules || []).includes(id);
  }

  scoutActive() {
    return this.hasModule('drone_mod_scout');
  }

  wallHackActive() {
    return this.scoutActive() && mattHas(this.item, (id) => id.includes('tracker') || ITEMS[id]?.eff?.wallHack);
  }

  persistHp() {
    this.item.hp = this.hp;
  }

  canStandAt(x, y) {
    const s = this.scene;
    if (!s?.level) return true;
    const tx = Math.floor(x / TILE);
    const ty = Math.floor(y / TILE);
    if (tx < 0 || ty < 0 || tx >= s.level.w || ty >= s.level.h) return false;
    return !isSolid(s.level, tx, ty);
  }

  follow(dt) {
    const s = this.scene;
    const p = this.owner;
    const thruster = attEff(this.item, 'drone_att_thruster', 'speed', 0);
    const tight = thruster ? 0.75 : 1;

    // Gentle wandering orbit around the player instead of staying rigidly behind them.
    this._bobT = (this._bobT || 0) + dt;
    this._wanderTimer = (this._wanderTimer || 0) - dt;
    if (this._wanderAng == null || this._wanderTimer <= 0) {
      this._wanderTimer = 1.6 + Math.random() * 1.6;
      const baseAng = this._wanderAng == null ? p.aim + 2.2 : this._wanderAng + (Math.random() - 0.5) * 2.4;
      this._wanderAng = baseAng;
      this._wanderDist = (FOLLOW * 0.85 + Math.random() * 16) * tight;
    }
    // Slowly drift angle so the drone orbits lazily between target shifts.
    this._wanderAng += dt * 0.35;
    let tx = p.x + Math.cos(this._wanderAng) * this._wanderDist;
    let ty = p.y + Math.sin(this._wanderAng) * this._wanderDist;
    if (!this.canStandAt(tx, ty)) {
      tx = p.x;
      ty = p.y;
    }
    const maxSpd = 95 * (1 + thruster) * (this.ownerStats().droneSpeedMul || 1);

    // Pathfind around walls when the drone and target are on different tiles.
    let goalX = tx;
    let goalY = ty;
    if (s?.level && s.passable) {
      const sx = Math.floor(this.x / TILE);
      const sy = Math.floor(this.y / TILE);
      const gx = Math.floor(tx / TILE);
      const gy = Math.floor(ty / TILE);
      if (sx !== gx || sy !== gy) {
        this._pathTimer = (this._pathTimer || 0) - dt;
        const goalMoved = this._pathGoalX !== gx || this._pathGoalY !== gy;
        if (!this._path || goalMoved || this._pathTimer <= 0) {
          this._pathTimer = 0.25;
          this._pathGoalX = gx;
          this._pathGoalY = gy;
          this._path = findPath(s.level.w, s.level.h, s.passable, sx, sy, gx, gy, 1800) || null;
          this._pathIdx = 1;
        }
        while (this._path && this._pathIdx < this._path.length) {
          const [wx, wy] = this._path[this._pathIdx];
          const px = wx * TILE + TILE * 0.5;
          const py = wy * TILE + TILE * 0.5;
          if (Math.hypot(px - this.x, py - this.y) < 4) this._pathIdx++;
          else {
            goalX = px;
            goalY = py;
            break;
          }
        }
      } else {
        this._path = null;
      }
    }

    // Smooth steering velocity so the drone eases into stops and turns.
    const dx = goalX - this.x;
    const dy = goalY - this.y;
    const dist = Math.hypot(dx, dy);
    const desiredSpd = dist < 4 ? 0 : Math.min(maxSpd, dist * 3.2);
    const dvx = dist > 0.01 ? (dx / dist) * desiredSpd : 0;
    const dvy = dist > 0.01 ? (dy / dist) * desiredSpd : 0;
    const blend = Math.min(1, dt * 6);
    this._vx = (this._vx || 0) + (dvx - (this._vx || 0)) * blend;
    this._vy = (this._vy || 0) + (dvy - (this._vy || 0)) * blend;

    const nx = this.x + this._vx * dt;
    const ny = this.y + this._vy * dt;
    if (this.canStandAt(nx, this.y)) this.x = nx;
    else this._vx = 0;
    if (this.canStandAt(this.x, ny)) this.y = ny;
    else this._vy = 0;

    const bob = Math.sin(this._bobT * 3.5) * 1.6;
    this.sprite.setPosition(this.x, this.y + bob);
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
    if (hasAtt(this.item, 'drone_att_sd') || hasAtt(this.item, 'drone_att_boom')) {
      const dmg = attEff(this.item, 'drone_att_sd', 'explode', 80);
      const r = attEff(this.item, 'drone_att_sd', 'explodeR', 70);
      s.explode(this.x, this.y, r, dmg, this.owner.id, 'physical');
      for (const e of s.enemies.values()) {
        if (!e.dead && Math.hypot(e.x - this.x, e.y - this.y) < r) e.stun = Math.max(e.stun, 1.2);
      }
    }
    const salvaged = keystoneSalvageDrone(this.owner, this);
    if (!salvaged) {
      const drops = [];
      for (const id of this.item.modules || []) if (id) drops.push(id);
      for (const id of this.item.attachments || []) if (id) drops.push(id);
      for (const pair of this.item.moduleAtts || []) for (const id of pair || []) if (id) drops.push(id);
      for (const loot of this.item.collector || []) if (loot) drops.push(loot);
      this.item.collector = [];
      for (const d of drops) {
        const item = typeof d === 'string' ? { id: d, qty: 1, uid: 'dd' + Math.random().toString(36).slice(2, 8) } : d;
        s.spawnPickup({ x: this.x + (Math.random() - 0.5) * 16, y: this.y + (Math.random() - 0.5) * 12, item });
      }
      this.owner.inv.removeUid(this.item.uid, 1);
    } else {
      this.persistHp();
    }
    this.owner.drone = null;
    this.owner.droneItemUid = null;
    if (!salvaged) s.hud.message('Drone destroyed', 'red');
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

  clearFogTile(tx, ty) {
    const s = this.scene;
    if (tx < 0 || ty < 0 || tx >= s.level.w || ty >= s.level.h) return;
    const i = ty * s.level.w + tx;
    s.explored[i] = 1;
    if (s.vision?.explored) s.vision.explored[i] = 1;
    if (s.vision?.visTiles) s.vision.visTiles.add(i);
    if (s.fogLayer?.hasTileAt?.(tx, ty)) s.fogLayer.removeTileAt(tx, ty, false, false);
  }

  update(dt) {
    if (!this.owner || this.owner.dead || this.owner.extracted) return;
    this.follow(dt);
    this.outOfCombat += dt;
    if (this.fireCd > 0) this.fireCd -= dt;
    if (this.healCd > 0) this.healCd -= dt;
    if (this.shieldCd > 0) this.shieldCd -= dt;
    if (this.zapCd > 0) this.zapCd -= dt;
    const nano = attEff(this.item, 'drone_att_nano', 'regen', 0);
    if (nano && this.outOfCombat > 8) this.hp = Math.min(this.maxHp, this.hp + nano * dt);
    if (this.shieldMax && this.outOfCombat > 6) this.shield = Math.min(this.shieldMax, this.shield + 8 * dt);

    // Tier-aware module attachment bonuses (Overclock I -15% / II -30%, Sensor I +20% / II +40%)
    const st = this.ownerStats();
    const overclock = Math.max(0.3, 1 + mattEffSum(this.item, 'cd', (id) => id.includes('overclock'))) * (st.droneCdMul || 1);
    const sensor = (1 + mattEffSum(this.item, 'range', (id) => id.includes('sensor'))) * (st.droneRangeMul || 1);
    const eff = st.droneEffMul || 1;

    if (this.hasModule('drone_mod_turret') && this.fireCd <= 0) {
      const tgt = this.nearestEnemy(160 * sensor);
      if (tgt && this.scene.los(this.x, this.y, tgt.x, tgt.y)) {
        const ammo = this.item.turretAmmo || 0;
        if (ammo > 0 || this.scene.training) {
          if (!this.scene.training) this.item.turretAmmo = ammo - 1;
          const a = Math.atan2(tgt.y - this.y, tgt.x - this.x);
          const hv = 1 + mattEffSum(this.item, 'dmg', (id) => id.includes('hv') || id.includes('velocity'));
          this.scene.spawnProjectile({
            x: this.x, y: this.y, angle: a, speed: 420, range: 180 * (st.droneRangeMul || 1), dmg: Math.round(12 * hv * (st.turretDmgMul || 1)),
            element: 'physical', isBullet: true, ap: 0.1, knock: 30, owner: this.owner.id, team: this.owner.team, texture: 'bullet',
          });
          this.fireCd = 0.28 * overclock;
        }
      }
    }

    if (this.hasModule('drone_mod_medic') && this.healCd <= 0) {
      const fill = this.item.medicFill || 0;
      if (fill > 0) {
        const bio = 1 + mattEffSum(this.item, 'healEff', (id) => id.includes('bio'));
        const amt = Math.min(fill, 12 * bio * eff);
        this.item.medicFill = fill - amt;
        this.owner.heal(amt);
        this.healCd = 2.4 * overclock;
      }
    }

    if (this.hasModule('drone_mod_shield') && this.shieldCd <= 0) {
      const fill = this.item.shieldFill || 0;
      if (fill > 0 && this.owner.shieldMax) {
        const cap = 1 + mattEffSum(this.item, 'shieldEff', (id) => id.includes('cap'));
        const amt = Math.min(fill, 20 * cap * eff);
        this.item.shieldFill = fill - amt;
        this.owner.addShield(amt);
        this.shieldCd = 2.8 * overclock;
      }
    }

    if (this.hasModule('drone_mod_collector')) {
      const extra = mattEffSum(this.item, 'storage', (id) => id.includes('cargo'));
      const cap = 4 + extra + (st.collectorSlotsBonus || 0);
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
      const chain = mattEffSum(this.item, 'chain', (id) => id.includes('chain') || id.includes('coil'));
      const manaMul = 1 + mattEffSum(this.item, 'manaCost', (id) => id.includes('chain') || id.includes('coil'));
      const cost = Math.max(1, Math.round(20 * manaMul));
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

    // Scout Module: remove fog of war (full map, once) + optional Threat Tracker wall-hack
    if (this.hasModule('drone_mod_scout')) {
      const s = this.scene;
      if (!this._fogCleared) {
        this._fogCleared = true;
        for (let ty = 0; ty < s.level.h; ty++) {
          for (let tx = 0; tx < s.level.w; tx++) this.clearFogTile(tx, ty);
        }
      }
      if (this.wallHackActive()) {
        s._droneWallHack = { x: this.x, y: this.y, until: s.time_ + 0.2 };
      }
    }

    this.persistHp();
  }

  destroy() {
    this.sprite?.destroy();
  }
}

export function droneRepairRate(item) {
  const d = ITEMS[item?.id];
  return d?.repairRate || (item?.id === 'drone_legendary' ? 6 : 3);
}
