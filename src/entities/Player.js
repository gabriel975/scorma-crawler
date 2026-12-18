import { TILE } from '../config.js';
import { ITEMS, gunStats, magicStats, itemName, toolSpeed } from '../data/items.js';
import { WEAPON_SLOTS, crowbarItem } from '../systems/inventory.js';
import { sfx } from '../systems/sfx.js';
import { Avatar, heldTextureFor } from './Avatar.js';
import { T } from '../gen/cave.js';

const SEMI_AUTO = new Set(['pistol', 'shotgun', 'launcher']);

export class Player {
  constructor(scene, { id, name, team, x, y, inv, stats, noSafePocket, color }) {
    this.scene = scene;
    this.id = id;
    this.name = name;
    this.team = team;
    this.inv = inv;
    this.stats = stats;
    this.noSafePocket = noSafePocket;
    this.local = true;
    this.hp = stats.hp;
    this.shieldMax = 0;
    this.shield = 0;
    this.stamina = stats.stamina;
    this.mana = stats.mana;
    this.aim = 0;
    this.vx = 0;
    this.vy = 0;
    this.dead = false;
    this.downed = false;
    this.extracted = false;
    this.bleed = 0;
    this.invuln = 0;
    this.dodging = 0;
    this.dodgeDir = { x: 1, y: 0 };
    this.sprinting = false;
    this.sneaking = false;
    this.reloading = 0;
    this.reloadTotal = 0;
    this.casting = 0;
    this.castData = null;
    this.cooldowns = {};
    this.fireCd = 0;
    this.swingCd = 0;
    this.hurtFlash = 0;
    this.activeSlot = WEAPON_SLOTS.find((s) => inv.eq[s]) || 'weapon1';
    this.heldQuickUid = null; // quick-use item ready in hand; left-click consumes
    this.hot = 0;
    this.haste = 0;
    this.antidote = 0;
    this.rooted = 0;
    this.inMiasma = false;
    this.inWater = false;
    this.stepTimer = 0;
    this.sprintNoiseT = 0;
    this.staminaDelay = 0;
    this.kills = 0;
    this.credits = 0;
    this.xp = 0;
    this.lightRadius = 40;
    this.avatar = new Avatar(scene, x, y, { physics: true, label: null, color });
    this.sprite = this.avatar.body;
    // Center the hit circle on the 16×16 sprite (origin 0.5). An offset of (3,7)
    // sat the body 4px low and jammed crawlers against ceiling tiles in 1-wide halls.
    this.sprite.body.setCircle(5, 3, 3);
    this.sprite.body.setMaxVelocity(400, 400);
    this.sprite.player = this;
    this.onEquipChanged();
    // load magazines
    for (const slot of WEAPON_SLOTS) {
      const w = inv.eq[slot];
      if (w && ITEMS[w.id].type === 'gun' && w.mag == null) {
        const gs = gunStats(w);
        w.mag = inv.takeAmmo(gs.ammo, gs.mag);
      }
    }
  }

  get x() {
    return this.sprite.x;
  }
  get y() {
    return this.sprite.y;
  }

  onEquipChanged() {
    const inv = this.inv;
    const sh = inv.eq.shield;
    const cap = sh ? Math.round(ITEMS[sh.id].capacity * this.stats.shieldMul) : 0;
    if (cap !== this.shieldMax) {
      if (sh && sh.charge == null) sh.charge = cap;
      this.shieldMax = cap;
      this.shield = sh ? Math.min(cap, sh.charge) : 0;
    }
    const torch = inv.hasTool('torch');
    let light = 40;
    if (torch) light = (ITEMS[torch.id].tier === 'rare' ? 92 : 68) * toolSpeed(torch);
    this.lightRadius = light * this.stats.lightMul;
    let vis = 1;
    const w = this.weapon();
    if (w && ITEMS[w.id].type === 'gun') vis += gunStats(w).vision;
    if (torch && ITEMS[torch.id].tier === 'rare') vis += 0.2;
    this.visionRange = 150 * this.stats.visionMul * vis;
    if (this.activeSlot !== 'crowbar' && !inv.eq[this.activeSlot]) {
      this.activeSlot = WEAPON_SLOTS.find((s) => inv.eq[s]) || 'weapon1';
    }
    // Dropped / kit-shrunk / depleted quick-use — exit held state so click isn't stuck.
    if (this.heldQuickUid && !this.heldQuickItem()) this.heldQuickUid = null;
    this.reloading = 0;
    this.reloadTotal = 0;
    this.casting = 0;
  }

  /** 0–1 progress through the current reload, or 0 if not reloading. */
  reloadProgress() {
    if (!(this.reloading > 0) || !(this.reloadTotal > 0)) return 0;
    return Math.max(0, Math.min(1, 1 - this.reloading / this.reloadTotal));
  }

  /** Currently held quick-use stack, or null (also clears stale held uid). */
  heldQuickItem() {
    if (!this.heldQuickUid) return null;
    for (const s of this.inv.activeQuickSlots()) {
      const it = this.inv.eq[s];
      if (it?.uid === this.heldQuickUid) return it;
    }
    this.heldQuickUid = null;
    return null;
  }

  clearHeldQuick() {
    this.heldQuickUid = null;
  }

  /** Ready a quick-use item in hand (does not consume). */
  holdQuickItem(item) {
    if (!item?.uid) return false;
    const inQuick = this.inv.activeQuickSlots().some((s) => this.inv.eq[s]?.uid === item.uid);
    if (!inQuick) return false;
    this.heldQuickUid = item.uid;
    this.reloading = 0;
    this.reloadTotal = 0;
    this.casting = 0;
    this.fireCd = 0.12;
    sfx.play('item', { vol: 0.55 });
    return true;
  }

  weapon() {
    if (this.activeSlot === 'crowbar') return crowbarItem();
    return this.inv.eq[this.activeSlot] || null;
  }

  otherWeapon() {
    for (const s of WEAPON_SLOTS) {
      if (s !== this.activeSlot && this.inv.eq[s]) return this.inv.eq[s];
    }
    return null;
  }

  /** Active + two smaller HUD slots + bind ids for the inactive ones. */
  weaponSlots() {
    const binds = { weapon1: 'weapon1', weapon2: 'weapon2', weapon3: 'weapon3', crowbar: 'crowbar' };
    const order = this.activeSlot === 'crowbar'
      ? ['crowbar', ...WEAPON_SLOTS]
      : [...WEAPON_SLOTS];
    const itemFor = (s) => (s === 'crowbar' ? crowbarItem() : this.inv.eq[s] || null);
    const rest = order.filter((s) => s !== this.activeSlot);
    return {
      active: itemFor(this.activeSlot),
      second: itemFor(rest[0]),
      third: itemFor(rest[1]),
      secondBind: binds[rest[0]] || 'weapon2',
      thirdBind: binds[rest[1]] || 'weapon3',
    };
  }

  selectWeapon(slot) {
    if (slot === 'crowbar') {
      this.clearHeldQuick();
      if (this.activeSlot === 'crowbar') return;
      this.activeSlot = 'crowbar';
      this.reloading = 0;
      this.reloadTotal = 0;
      this.casting = 0;
      this.fireCd = 0.15;
      sfx.play('reload', { vol: 0.5 });
      this.onEquipChanged();
      return;
    }
    if (!WEAPON_SLOTS.includes(slot)) return;
    if (!this.inv.eq[slot]) return;
    // Always exit held quick-use when switching to a weapon slot (even same slot).
    this.clearHeldQuick();
    if (this.activeSlot === slot) return;
    this.activeSlot = slot;
    this.reloading = 0;
    this.reloadTotal = 0;
    this.casting = 0;
    this.fireCd = 0.15;
    sfx.play('reload', { vol: 0.5 });
    this.onEquipChanged();
  }

  swap() {
    const order = WEAPON_SLOTS.filter((s) => this.inv.eq[s]);
    if (this.activeSlot === 'crowbar') {
      if (order.length) this.selectWeapon(order[0]);
      return;
    }
    if (order.length < 2) return;
    const i = order.indexOf(this.activeSlot);
    this.selectWeapon(order[(i + 1) % order.length]);
  }

  speedMul() {
    const inv = this.inv;
    const over = inv.overweight();
    let m = 1;
    if (over > 0) m *= 1 - Math.min(0.45, (over / Math.max(1, inv.weightCap())) * 0.9 + 0.1);
    if (this.haste > 0) m *= 1.25;
    if (this.inWater) m *= 0.6;
    if (this.casting > 0) m *= 0.55;
    if (this.reloading > 0) m *= 0.85;
    return m;
  }

  // ------------------------------------------------------------ update
  update(dt, input) {
    const s = this.scene;
    const b = this.sprite.body;
    this.avatar.tick(dt);
    if (this.invuln > 0) this.invuln -= dt;
    if (this.hurtFlash > 0) this.hurtFlash = Math.max(0, this.hurtFlash - dt * 2.5);
    if (this.haste > 0) this.haste -= dt;
    if (this.antidote > 0) this.antidote -= dt;
    if (this.rooted > 0) this.rooted -= dt;
    if (this.fireCd > 0) this.fireCd -= dt;
    if (this.swingCd > 0) this.swingCd -= dt;
    for (const k of Object.keys(this.cooldowns)) if (this.cooldowns[k] > 0) this.cooldowns[k] -= dt;
    if (this.hot > 0) {
      this.hot -= dt;
      this.heal(this.hotRate * dt, true);
    }
    const tile = s.tileAt(Math.floor(this.x / TILE), Math.floor(this.y / TILE));
    this.inWater = tile === T.WATER;

    if (this.dead || this.extracted) {
      b.setVelocity(0, 0);
      return;
    }
    if (this.downed) {
      b.setVelocity(0, 0);
      this.bleed -= dt;
      this.avatar.setVisual(this.x, this.y, this.aim, false, null, true);
      if (this.bleed <= 0) s.onLocalDeath('bled out');
      return;
    }

    this.aim = Math.atan2(input.aimY - this.y, input.aimX - this.x);
    const stats = this.stats;

    // Dodge
    if (input.dodgeJust && this.dodging <= 0 && this.stamina >= stats.dodgeCost && this.rooted <= 0) {
      const mx = input.mx || Math.cos(this.aim);
      const my = input.my || Math.sin(this.aim);
      const l = Math.hypot(mx, my) || 1;
      this.dodgeDir = { x: mx / l, y: my / l };
      this.dodging = 0.22;
      this.invuln = 0.3;
      this.stamina -= stats.dodgeCost;
      this.staminaDelay = 0.7;
      this.casting = 0;
      sfx.play('dodge');
      s.fx.particles(this.x, this.y + 4, { count: 5, color: 0x6b6a78, speed: 30, life: 250 });
      s.noise(this.x, this.y, 50 * stats.noiseMul);
    }

    let speed = stats.speed * this.speedMul();
    const wantSprint = input.sprint && (input.mx || input.my) && this.stamina > 1 && this.casting <= 0;
    this.sprinting = wantSprint;
    if (this.sprinting) {
      speed *= 1.6;
      this.stamina = Math.max(0, this.stamina - 22 * dt);
      this.staminaDelay = 0.8;
      this.sprintNoiseT -= dt;
      if (this.sprintNoiseT <= 0) {
        this.sprintNoiseT = 0.35;
        s.noise(this.x, this.y, 115 * stats.sprintNoiseMul * stats.noiseMul * (this.inv.overweight() > 0 ? 1.3 : 1));
      }
    } else {
      if (this.staminaDelay > 0) this.staminaDelay -= dt;
      else this.stamina = Math.min(stats.stamina, this.stamina + stats.staminaRegen * (this.inv.overweight() > 0 ? 0.5 : 1) * dt);
    }
    this.mana = Math.min(stats.mana, this.mana + stats.manaRegen * dt);

    if (this.dodging > 0) {
      this.dodging -= dt;
      const sp = 330 * stats.dodgeDist;
      b.setVelocity(this.dodgeDir.x * sp, this.dodgeDir.y * sp);
    } else if (this.rooted > 0) {
      b.setVelocity(0, 0);
    } else {
      let mx = input.mx;
      let my = input.my;
      const l = Math.hypot(mx, my);
      if (l > 1) {
        mx /= l;
        my /= l;
      }
      const tx = mx * speed;
      const ty = my * speed;
      const accel = l > 0 ? 14 : 18;
      const k = Math.min(1, accel * dt);
      b.setVelocity(b.velocity.x + (tx - b.velocity.x) * k, b.velocity.y + (ty - b.velocity.y) * k);
      if (Math.abs(b.velocity.x) < 2 && Math.abs(b.velocity.y) < 2 && l === 0) b.setVelocity(0, 0);
    }
    this.vx = b.velocity.x;
    this.vy = b.velocity.y;
    const moving = b.speed > 8;
    if (moving) {
      this.stepTimer -= dt * (this.sprinting ? 1.6 : 1);
      if (this.stepTimer <= 0) {
        this.stepTimer = 0.4;
        sfx.play('step', { vol: this.sprinting ? 1.2 : 0.7 });
        if (!this.sprinting) s.noise(this.x, this.y, 32 * stats.noiseMul * (this.inv.overweight() > 0 ? 1.5 : 1), true);
      }
    }

    // Weapons — 1/2/3 select weapon slots; V selects crowbar; scroll cycles guns/magic; F bashes
    if (input.selectWeapon1) this.selectWeapon('weapon1');
    if (input.selectWeapon2) this.selectWeapon('weapon2');
    if (input.selectWeapon3) this.selectWeapon('weapon3');
    if (input.selectCrowbar) this.selectWeapon('crowbar');
    if (input.swapJust) this.swap();
    if (input.quickSlotJust != null) this.useQuickSlot(input.quickSlotJust);
    const held = this.heldQuickItem();
    const w = this.weapon();
    if (input.reloadJust) this.startReload();
    if (this.reloading > 0) {
      this.reloading -= dt;
      if (this.reloading <= 0) {
        this.reloading = 0;
        this.reloadTotal = 0;
        this.finishReload();
      }
    } else if (this.casting > 0) {
      this.casting -= dt;
      if (this.casting <= 0) this.finishCast();
    } else if (held && input.fireJust && !input.uiBlock) {
      // Left-click uses the held quick-use item instead of firing a weapon.
      this.useConsumable(held);
      this.heldQuickItem(); // clear uid if stack depleted / removed
    } else if (w && !held && !input.uiBlock) {
      const d = ITEMS[w.id];
      if (d.type === 'gun') this.gunFire(w, d, input);
      else if (d.type === 'magic' && input.fireJust) this.startCast(w, d, input);
      else if (d.type === 'melee' && (input.fireJust || (input.fire && this.swingCd <= -0.1))) this.meleeSwing();
    }
    // F / RMB: crowbar bash (does not switch weapon)
    if ((input.meleeJust || (input.melee && this.swingCd <= -0.1)) && !input.uiBlock && !s.breachTarget) this.meleeSwing();

    // Prefer a held quick-use visual when one exists; otherwise active weapon / crowbar.
    const heldTex = heldTextureFor(held, ITEMS) || heldTextureFor(w || crowbarItem(), ITEMS);
    this.avatar.setVisual(this.x, this.y, this.aim, moving, heldTex, false, this.sprinting);
    if (this.dodging > 0) this.sprite.setAlpha(0.6);
    else this.sprite.setAlpha(1);
  }

  // ------------------------------------------------------------ guns
  gunFire(w, d, input) {
    const s = this.scene;
    const gs = gunStats(w);
    const semi = SEMI_AUTO.has(d.gunType);
    const wants = semi ? input.fireJust : input.fire;
    if (!wants || this.fireCd > 0) return;
    if ((w.mag || 0) <= 0) {
      if (this.scene.training) {
        w.mag = gs.mag; // Training: free refill, nothing spent
      } else if (input.fireJust) {
        if (this.inv.ammoCount(gs.ammo) > 0) this.startReload();
        else {
          sfx.play('empty');
          s.hud.message(`No ${gs.ammo} ammo`, 'red');
          this.fireCd = 0.3;
        }
        return;
      } else return;
    }
    if (!this.scene.training) w.mag--;
    this.fireCd = 1 / gs.rof;
    const stats = this.stats;
    const crit = Math.random() < stats.crit;
    const ox = this.x + Math.cos(this.aim) * 10;
    const oy = this.y + 3 + Math.sin(this.aim) * 10;
    for (let i = 0; i < gs.pellets; i++) {
      const spread = ((gs.spread * stats.spreadMul * (Math.random() - 0.5) * 2) * Math.PI) / 180;
      s.spawnProjectile({
        x: ox, y: oy, angle: this.aim + spread, speed: gs.speed * (d.gunType === 'flamer' ? 0.8 + Math.random() * 0.4 : 1), range: gs.range * (d.gunType === 'flamer' ? 0.7 + Math.random() * 0.5 : 1),
        dmg: Math.round(gs.dmg * stats.dmgMul * (crit ? 1.6 : 1)), element: d.element, isBullet: d.gunType !== 'flamer' && d.gunType !== 'launcher', ap: gs.ap, knock: gs.knock, owner: this.id, team: this.team,
        texture: d.gunType === 'flamer' ? 'fireball' : d.gunType === 'launcher' ? 'grenade' : d.gunType === 'shotgun' ? 'pellet' : 'bullet',
        explosive: gs.explosive || 0, burn: gs.burn ? 2.5 : 0, crit, pierce: d.gunType === 'flamer' ? 1 : 0, radius: d.gunType === 'flamer' ? 5 : 3, gravityDrop: d.gunType === 'launcher', light: d.gunType === 'flamer',
      });
    }
    this.avatar.kick = d.gunType === 'shotgun' ? 4 : 2;
    s.fx.muzzle(ox + Math.cos(this.aim) * 4, oy + Math.sin(this.aim) * 4, this.aim, d.gunType === 'shotgun');
    const shake = { pistol: 0.0025, shotgun: 0.008, rifle: 0.003, flamer: 0.001, launcher: 0.009 }[d.gunType];
    s.fx.shake(shake, 70);
    const suppressed = gs.noise < 90;
    sfx.play(suppressed && d.gunType !== 'flamer' ? 'pistol_sup' : d.sfx);
    s.noise(this.x, this.y, gs.noise * this.stats.noiseMul);
    s.netFire({ x: ox, y: oy, angle: this.aim, tex: d.gunType, big: d.gunType === 'shotgun' });
    if (w.mag <= 0 && this.inv.ammoCount(gs.ammo) > 0) this.startReload();
  }

  startReload() {
    const w = this.weapon();
    if (!w || this.reloading > 0) return;
    const d = ITEMS[w.id];
    if (d.type !== 'gun') return;
    const gs = gunStats(w);
    if ((w.mag || 0) >= gs.mag || this.inv.ammoCount(gs.ammo) <= 0) {
      if (this.inv.ammoCount(gs.ammo) <= 0 && (w.mag || 0) < gs.mag) this.scene.hud.message(`No ${gs.ammo} ammo`, 'red');
      return;
    }
    this.reloadTotal = gs.reload * this.stats.reloadMul;
    this.reloading = this.reloadTotal;
    this.casting = 0;
    sfx.play('reload');
  }

  finishReload() {
    this.reloadTotal = 0;
    const w = this.weapon();
    if (!w) return;
    const gs = gunStats(w);
    const need = gs.mag - (w.mag || 0);
    if (this.scene.training) w.mag = gs.mag;
    else w.mag = (w.mag || 0) + this.inv.takeAmmo(gs.ammo, need);
    sfx.play('reload', { vol: 0.6 });
  }

  // ------------------------------------------------------------ magic
  startCast(w, d, input) {
    const ms = magicStats(w);
    const cost = ms.mana;
    if ((this.cooldowns[w.uid] || 0) > 0) return;
    if (this.mana < cost) {
      sfx.play('empty');
      this.scene.hud.message('Not enough mana', 'red');
      return;
    }
    this.casting = Math.max(0.03, ms.cast * this.stats.castMul);
    this.castData = { w, ms, aimX: input.aimX, aimY: input.aimY };
    if (this.casting > 0.2) sfx.play('cast_charge');
    this.scene.fx.particles(this.x, this.y + 2, { count: 5, color: 0xc98cff, speed: 25, life: Math.max(150, this.casting * 1000), gravity: -40 });
  }

  finishCast() {
    const cd = this.castData;
    if (!cd) return;
    const { w, ms } = cd;
    const d = ITEMS[w.id];
    this.mana -= ms.mana;
    this.cooldowns[w.uid] = ms.cooldown * this.stats.cooldownMul;
    this.scene.noise(this.x, this.y, ms.noise * this.stats.magicNoiseMul * this.stats.noiseMul);
    this.scene.castSpell(this, w, d, ms, cd.aimX, cd.aimY);
    this.avatar.kick = 3;
    this.castData = null;
  }

  // ------------------------------------------------------------ melee (always crowbar)
  meleeSwing() {
    if (this.swingCd > 0 || this.casting > 0) return;
    const d = ITEMS[crowbarItem().id];
    this.swingCd = d.stats.swing;
    this.avatar.swing = 1;
    this.reloading = 0;
    this.reloadTotal = 0;
    sfx.play('melee');
    const dmg = Math.round(d.stats.dmg * this.stats.meleeMul);
    this.scene.meleeHit(this, d.stats.range + 6, 1.9, dmg, d.stats.knock, d.element || 'physical');
    this.scene.noise(this.x, this.y, 55 * this.stats.noiseMul);
    this.scene.netFire({ x: this.x, y: this.y, angle: this.aim, tex: 'melee' });
  }

  useQuickSlot(index) {
    // index 0..5 → quick1..quick6 (keys 4–9); slots 7+ are wheel-only
    // Selecting readies the item in hand — left-click consumes it.
    const slots = this.inv.activeQuickSlots();
    if (index < 0 || index >= Math.min(6, slots.length)) return;
    const item = this.inv.eq[slots[index]];
    if (!item) return;
    // Pressing the same hotkey again keeps it held (idempotent).
    this.holdQuickItem(item);
  }

  // ------------------------------------------------------------ damage & healing
  takeDamage(amount, { element = 'physical', kx = 0, ky = 0, source = '', root = 0, pierceShield = false, silent = false } = {}) {
    if (this.dead || this.extracted || this.downed) return;
    if (this.invuln > 0 && source !== 'miasma') return;
    if (this.scene.god) return;
    const s = this.scene;
    let left = amount;
    if (this.shield > 0 && !pierceShield) {
      const absorbed = Math.min(this.shield, left);
      this.shield -= absorbed;
      left -= absorbed;
      if (this.inv.eq.shield) this.inv.eq.shield.charge = this.shield;
      if (!silent) sfx.play(this.shield <= 0 ? 'shield_break' : 'shield_hit');
      s.fx.particles(this.x, this.y, { count: 5, color: 0x7fd0ff, speed: 60, life: 200 });
      if (this.shield <= 0 && absorbed > 0) s.hud.message('Shield down!', 'red');
    }
    if (left > 0) {
      this.hp -= left;
      this.hurtFlash = 1;
      if (!silent) {
        sfx.play('hurt');
        s.fx.shake(Math.min(0.02, 0.004 + left * 0.0006), 120);
        s.fx.blood(this.x, this.y, 0x8c1f2e, Math.atan2(ky, kx));
      }
    }
    if (kx || ky) {
      this.sprite.body.velocity.x += kx;
      this.sprite.body.velocity.y += ky;
    }
    if (root) this.rooted = Math.max(this.rooted, root);
    this.casting = Math.max(0, this.casting - 0.1);
    if (this.hp <= 0) {
      this.hp = 0;
      s.onLocalZeroHp(source);
    }
  }

  heal(n, silent = false) {
    if (this.dead) return;
    const before = this.hp;
    this.hp = Math.min(this.stats.hp, this.hp + n);
    if (!silent && this.hp > before) sfx.play('heal');
  }

  addShield(n) {
    if (!this.shieldMax) return false;
    this.shield = Math.min(this.shieldMax, this.shield + n);
    if (this.inv.eq.shield) this.inv.eq.shield.charge = this.shield;
    sfx.play('cell');
    this.scene.fx.ring(this.x, this.y, 16, 0x7fd0ff, 300, 0.8);
    return true;
  }

  useConsumable(item) {
    const s = this.scene;
    const d = ITEMS[item.id];
    if (d.type === 'tool' && d.toolType === 'trap') {
      s.placeTrap(this, item);
      return true;
    }
    if (d.type === 'lore') {
      s.readLore(item);
      return true;
    }
    const u = d.use;
    if (!u) return false;
    if (u.shield && !this.shieldMax) {
      s.hud.message('No shield equipped', 'red');
      sfx.play('deny');
      return false;
    }
    if (u.heal) this.heal(u.heal);
    if (u.healOverTime) {
      this.hot = u.time;
      this.hotRate = u.healOverTime / u.time;
      sfx.play('heal');
    }
    if (u.shield) this.addShield(u.shield);
    if (u.stamina) this.stamina = Math.min(this.stats.stamina, this.stamina + u.stamina);
    if (u.haste) {
      this.haste = u.haste;
      sfx.play('cell');
    }
    if (u.mana) {
      this.mana = Math.min(this.stats.mana, this.mana + u.mana);
      sfx.play('cell');
    }
    if (u.antidote) {
      this.antidote = u.antidote;
      sfx.play('heal');
    }
    if (u.throw) s.throwItem(this, u.throw);
    // Decrement this exact stack only (never bag/safe just because the id matches).
    if (!s.training) this.inv.removeUid(item.uid, 1);
    s.hud.log(`Used ${itemName(item)}`);
    return true;
  }

  // ------------------------------------------------------------ net
  netState() {
    const w = this.weapon() || crowbarItem();
    return {
      t: 'ps', x: Math.round(this.x), y: Math.round(this.y), a: +this.aim.toFixed(2), m: this.sprite.body.speed > 8 ? 1 : 0, hp: Math.round(this.hp), hm: this.stats.hp, sh: Math.round(this.shield), sm: this.shieldMax,
      dn: this.downed ? 1 : 0, dd: this.dead ? 1 : 0, ex: this.extracted ? 1 : 0, w: heldTextureFor(w, ITEMS), vx: Math.round(this.vx), vy: Math.round(this.vy), lr: Math.round(this.lightRadius), lk: +this.stats.luck.toFixed(2), sp: this.sprinting ? 1 : 0,
    };
  }

  destroy() {
    this.avatar.destroy();
  }
}
