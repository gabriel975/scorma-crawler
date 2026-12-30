// @ts-check
import { TILE } from '../config.js';
import { ITEMS, gunStats, magicStats, itemName, toolSpeed } from '../data/items.js';
import { WEAPON_SLOTS, crowbarItem } from '../systems/inventory.js';
import { sfx } from '../systems/sfx.js';
import { Avatar, heldTextureFor } from './Avatar.js';
import { applyPlayerHitbox } from '../gen/artScale.js';
import { sanitizeCosmetics, DEFAULT_COSMETICS } from '../data/cosmetics.js';
import { T } from '../gen/cave.js';
import { PlayerDrone, droneRepairRate } from './Drone.js';
import { ensureWeaponArrays, droneMaxHp } from '../systems/modUi.js';
import {
  ensureGameplayStats, ensurePlayerAbilityState, tickAbilities, tryActivate,
  abilityMoveMul, critMulOf, magCap,
} from '../systems/abilities.js';
import {
  keystoneTick, keystoneOnDodge, keystoneNoiseMul, keystoneOverweightMul,
  keystoneEscapeMoveMul, keystoneModifyIncoming, keystoneManaShield, keystoneLastStand,
  keystoneMeleeKnockMul,
} from '../systems/keystones.js';
import { applyArmorDr, applyArmorWear } from '../systems/defense.js';
import {
  startMendingPulseState, tickMendingTimers, consumeShadowStrike, shouldArcaneEcho,
  MENDING_PULSE_RADIUS,
} from '../systems/armorHooks.js';
import { tickPlayerStatus } from '../systems/playerStatus.js';
import { computeStats } from '../systems/stats.js';
import { save } from '../systems/save.js';

const SEMI_AUTO = new Set(['pistol', 'shotgun', 'launcher', 'heavy', 'marksman', 'harpoon', 'railgun']);
const HOLD_AUTO = new Set(['smg', 'carbine', 'auto_shotgun', 'flamer', 'minigun', 'dual_pistol', 'burst', 'rifle']);

/** Pure HP heals (instant or HoT) with no stamina/mana/speed/buff — blocked at full health. */
export function consumableBlockedAtFullHealth(u, hp, hpMax) {
  if (!u) return false;
  const healOnly = !!(u.heal || u.healOverTime);
  const noOtherBenefit = !u.mana && !u.stamina && !u.regen && !u.speed && !u.buff;
  return healOnly && noOtherBenefit && hp >= hpMax;
}

export class Player {
  /**
   * @param {any} scene
   * @param {{ id: string, name: string, team: number, x: number, y: number, inv: any, stats: any, noSafePocket?: boolean, color?: string, cosmetics?: object }} opts
   */
  constructor(scene, { id, name, team, x, y, inv, stats, noSafePocket, color, cosmetics }) {
    this.scene = scene;
    this.id = id;
    this.name = name;
    this.team = team;
    this.cosmetics = sanitizeCosmetics(cosmetics || save.data?.cosmetics || DEFAULT_COSMETICS);
    this.inv = inv;
    this.stats = ensureGameplayStats(stats);
    this.abilityCd = {};
    this.keystoneState = {};
    this.abilityBuffs = { fortify: 0, burst: 0, kineticDef: 0, kineticDefT: 0, siphonDef: 0, siphonDefT: 0, shadowStep: 0, secondWindMove: 0 };
    this.pendingUse = null;
    this.usingItemTotal = 0;
    this.lastSpellMana = 0;
    this.lastSpellWasSpell = false;
    this.noSafePocket = noSafePocket;
    this.local = true;
    this.hp = stats.hp;
    this.shadowStrikeT = 0;
    this.mendingPulseCd = 0;
    this.mendingRecvCd = 0;
    this.mendingHot = 0;
    this.mendingHotRate = 0;
    this.spellCastCount = 0;
    this.phaseStepCd = 0;
    this.stamina = stats.stamina;
    this.mana = stats.mana;
    this.aim = 0;
    this.vx = 0;
    this.vy = 0;
    this.dead = false;
    this.downed = false;
    this.extracted = false;
    this.bleed = 0;
    /** @type {string} last combat source that damaged this player (enemy type, trap, name, …) */
    this.lastDamageSource = '';
    /** @type {string} source that put the player into the downed/bleed state */
    this.downedBy = '';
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
    /** @type {number} seconds remaining */
    this.slow = 0;
    /** @type {number} move speed multiplier while slowed (1 = normal) */
    this.slowMul = 1;
    /** @type {number} poison duration seconds */
    this.poison = 0;
    this.poisonTick = 0;
    this.poisonSource = '';
    this.inMiasma = false;
    this.inWater = false;
    this.stepTimer = 0;
    this.sprintNoiseT = 0;
    this.staminaDelay = 0;
    this.kills = 0;
    this.credits = 0;
    this.xp = 0;
    this.lightRadius = 40;
    this.spinUp = 0;
    this.railCharge = 0;
    this.burstLeft = 0;
    this.dualRight = false;
    this.outOfCombat = 99;
    this.phaseCd = 0;
    this.phaseHaste = 0;
    this.invisible = 0;
    this.shatterWard = 0;
    this.aegisWall = 0;
    this.usingItem = 0;
    this.drone = null;
    this.droneItemUid = null;
    this.dronePersist = {};
    this.fireMoveBoost = 0;
    this.dualRight = false;
    this.avatar = new Avatar(scene, x, y, {
      physics: true, label: null, color,
      cosmetics: this.cosmetics,
    });
    this.sprite = this.avatar.body;
    // STRICT: hitbox from canonical constants × ART_SCALE — never from sprite/cosmetic bounds.
    applyPlayerHitbox(this.sprite.body);
    this.sprite.body.setMaxVelocity(400, 400);
    this.sprite.player = this;
    this.onEquipChanged();
    // load magazines
    for (const slot of WEAPON_SLOTS) {
      const w = inv.eq[slot];
      if (w && ITEMS[w.id].type === 'gun' && w.mag == null) {
        const gs = gunStats(w);
        const cap = magCap(gs, this.stats);
        w.mag = inv.takeAmmo(gs.ammo, cap);
        w._magCap = cap;
      }
    }
  }

  get x() {
    return this.sprite.x;
  }
  get y() {
    return this.sprite.y;
  }

  tempDefBonus() {
    /** @type {any} */
    const b = this.abilityBuffs;
    let n = 0;
    if ((b?.kineticDefT || 0) > 0) n += b.kineticDef || 0;
    if ((b?.siphonDefT || 0) > 0) n += b.siphonDef || 0;
    if (this.drone?.bulwarkDef) n += this.drone.bulwarkDef();
    return n;
  }

  refreshStats() {
    const missingHpPct = this.stats?.hp ? Math.max(0, 100 * (1 - (this.hp || 0) / this.stats.hp)) : 0;
    const next = ensureGameplayStats(computeStats(save.data, this.inv, {
      tempDef: this.tempDefBonus(),
      missingHpPct,
    }));
    this.fortifiedDef = next.fortifiedDef || 0;
    this.repairCostMul = next.repairCost || 1;
    this.breakShock = next.breakShock || 0;
    const hpRatio = this.stats?.hp ? (this.hp / this.stats.hp) : 1;
    this.stats = next;
    if (this.hp > this.stats.hp) this.hp = this.stats.hp;
    else if (hpRatio > 0 && hpRatio < 1) this.hp = Math.min(this.stats.hp, this.hp);
    if (this.mana > this.stats.mana) this.mana = this.stats.mana;
  }

  onEquipChanged() {
    const inv = this.inv;
    this.refreshStats();
    const torch = inv.hasTool('torch');
    let light = 40;
    if (torch) light = (ITEMS[torch.id].tier === 'rare' ? 92 : 68) * (toolSpeed ? toolSpeed(torch) : 1);
    this.lightRadius = light * this.stats.lightMul;
    let vis = 1;
    const w = this.weapon();
    if (w && ITEMS[w.id]?.type === 'gun') vis += gunStats(w).vision || 0;
    if (torch && ITEMS[torch.id].tier === 'rare') vis += 0.2;
    this.visionRange = 150 * this.stats.visionMul * vis;
    this.syncDroneEquip();
    if (this.activeSlot !== 'crowbar' && !inv.eq[this.activeSlot]) {
      this.activeSlot = WEAPON_SLOTS.find((s) => inv.eq[s]) || 'weapon1';
    }
    // Dropped / kit-shrunk / depleted quick-use — exit held state so click isn't stuck.
    if (this.heldQuickUid && !this.heldQuickItem()) this.heldQuickUid = null;
    this.reloading = 0;
    this.reloadTotal = 0;
    this.casting = 0;
    // Refresh layered armor look (equip / unequip / repair).
    this.avatar?.applyEquipment?.(inv.eq, this.cosmetics);
  }

  /** 0–1 progress through the current reload, or 0 if not reloading. */
  reloadProgress() {
    if (!(this.reloading > 0) || !(this.reloadTotal > 0)) return 0;
    return Math.max(0, Math.min(1, 1 - this.reloading / this.reloadTotal));
  }

  useProgress() {
    if (!(this.usingItem > 0) || !(this.usingItemTotal > 0)) return 0;
    return Math.max(0, Math.min(1, 1 - this.usingItem / this.usingItemTotal));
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

  /** Reversible mouse-wheel cycle: weapon1-3 → filled quick-use slots → crowbar. Never touches abilities. */
  cycleSlot(dir = 1) {
    const entries = [];
    for (const s of WEAPON_SLOTS) {
      if (this.inv.eq[s]) entries.push({ kind: 'weapon', slot: s });
    }
    for (const s of this.inv.activeQuickSlots()) {
      const it = this.inv.eq[s];
      if (it) entries.push({ kind: 'quick', slot: s, item: it });
    }
    entries.push({ kind: 'weapon', slot: 'crowbar' });
    if (!entries.length) return;
    const heldUid = this.heldQuickUid;
    let cur = -1;
    if (heldUid) {
      cur = entries.findIndex((e) => e.kind === 'quick' && e.item.uid === heldUid);
    }
    if (cur < 0) {
      cur = entries.findIndex((e) => e.kind === 'weapon' && e.slot === this.activeSlot);
    }
    const step = dir >= 0 ? 1 : -1;
    const nextIdx = cur < 0 ? 0 : (cur + step + entries.length) % entries.length;
    const next = entries[nextIdx];
    if (next.kind === 'quick') this.holdQuickItem(next.item);
    else this.selectWeapon(next.slot);
  }

  /** Overweight-only move/dodge penalty (1 = none). Caps ~40–45% slow at heavy encumbrance. */
  overweightMul() {
    const over = this.inv.overweight();
    if (over <= 0) return 1;
    const pen = Math.min(0.45, (over / Math.max(1, this.inv.weightCap())) * 0.9 + 0.1);
    const weak = (this.stats.overweightMul != null ? this.stats.overweightMul : 1) * keystoneOverweightMul(this);
    return 1 - pen * weak;
  }

  speedMul() {
    let m = this.overweightMul();
    if (this.haste > 0) m *= 1.25;
    if (this.phaseHaste > 0) m *= 1.2;
    if (this.inWater) m *= 0.6;
    if (this.casting > 0) m *= (this.stats.castMoveSpeed != null ? this.stats.castMoveSpeed : 0.55);
    if (this.usingItem > 0) m *= 0.15;
    if (this.reloading > 0) m *= 0.85;
    // Phase Stock: +move speed while firing
    if (this.fireMoveBoost > 0) m *= (1 + this.fireMoveBoost);
    m *= abilityMoveMul(this);
    m *= keystoneEscapeMoveMul(this);
    if (this.slow > 0) m *= this.slowMul ?? 1;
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
    tickPlayerStatus(this, dt);
    if (this.fireCd > 0) this.fireCd -= dt;
    else this.fireMoveBoost = 0;
    if (this.swingCd > 0) this.swingCd -= dt;
    for (const k of Object.keys(this.cooldowns)) if (this.cooldowns[k] > 0) this.cooldowns[k] -= dt;
    if (this.hot > 0) {
      this.hot -= dt;
      this.heal(this.hotRate * dt, true);
    }
    if (this.mendingHot > 0) {
      this.mendingHot -= dt;
      this.heal(this.mendingHotRate * dt, true, { skipPower: true });
    }
    this.tickDroneRepair(dt);
    tickMendingTimers(this, dt);
    if (this.shadowStrikeT > 0) this.shadowStrikeT -= dt;
    if (this.phaseStepCd > 0) this.phaseStepCd -= dt;
    if ((this.scene?.time_ || 0) - (this._statRefreshT || 0) > 0.25) {
      this._statRefreshT = this.scene?.time_ || 0;
      this.refreshStats();
    }
    if (this.invisible > 0) this.invisible -= dt;
    if (this.shatterWard > 0) this.shatterWard -= dt;
    if (this.aegisWall > 0) this.aegisWall -= dt;
    if (this.phaseCd > 0) this.phaseCd -= dt;
    if (this.phaseHaste > 0) this.phaseHaste -= dt;
    if (this.usingItem > 0) {
      this.usingItem -= dt;
      if (this.usingItem <= 0) this.finishConsumable();
    }
    tickAbilities(this, dt);
    keystoneTick(this, dt);
    this.outOfCombat += dt;
    if (this.drone) this.drone.update(dt);
    const tile = s.tileAt(Math.floor(this.x / TILE), Math.floor(this.y / TILE));
    this.inWater = tile === T.WATER;

    if (this.dead || this.extracted) {
      b.setVelocity(0, 0);
      return;
    }
    if (this.downed) {
      b.setVelocity(0, 0);
      if (!(s.beingRevivedUntil > s.time_)) this.bleed -= dt;
      this.avatar.setVisual(this.x, this.y, this.aim, false, null, true);
      if (this.bleed <= 0) s.onLocalDeath('bled out', { bledOut: true, downedBy: this.downedBy || this.lastDamageSource });
      return;
    }

    this.aim = Math.atan2(input.aimY - this.y, input.aimX - this.x);
    this._aimX = input.aimX;
    this._aimY = input.aimY;
    const stats = this.stats;

    if (input.ability1) tryActivate(this, 0);
    if (input.ability2) tryActivate(this, 1);
    if (input.ability3) tryActivate(this, 2);

    const busyUse = this.usingItem > 0;

    // Dodge
    if (!busyUse && input.dodgeJust && this.dodging <= 0 && this.stamina >= stats.dodgeCost && this.rooted <= 0) {
      const mx = input.mx || Math.cos(this.aim);
      const my = input.my || Math.sin(this.aim);
      const l = Math.hypot(mx, my) || 1;
      this.dodgeDir = { x: mx / l, y: my / l };
      this.dodging = 0.22;
      this.invuln = 0.3 + (stats.dodgeInvulnBonus || stats.dodgeInvuln || 0);
      this.stamina -= stats.dodgeCost;
      if (this.stats.armorHook === 'shadowStrike') this.shadowStrikeT = 2;
      this.staminaDelay = Math.max(0.15, 0.7 + (stats.staminaDelayBonus || stats.staminaDelay || 0));
      this.casting = 0;
      sfx.play('dodge');
      this.avatar.playDodge?.(this.dodgeDir.x, this.dodgeDir.y);
      s.fx.particles(this.x, this.y + 4, { count: 5, color: 0x6b6a78, speed: 30, life: 250 });
      s.noise(this.x, this.y, 50 * (stats.dodgeNoiseMul || 1) * stats.noiseMul);
      keystoneOnDodge(this);
    }

    let speed = stats.speed * this.speedMul();
    const freeSprint = (this.abilityBuffs?.burst || 0) > 0;
    const wantSprint = !busyUse && input.sprint && (input.mx || input.my) && (this.stamina > 1 || freeSprint) && this.casting <= 0;
    this.sprinting = wantSprint;
    if (this.sprinting) {
      speed *= 1.6;
      if (!freeSprint) this.stamina = Math.max(0, this.stamina - 22 * (stats.sprintDrainMul || 1) * dt);
      this.staminaDelay = Math.max(0.15, 0.8 + (stats.staminaDelayBonus || stats.staminaDelay || 0));
      this.sprintNoiseT -= dt;
      if (this.sprintNoiseT <= 0) {
        this.sprintNoiseT = 0.35;
        s.noise(this.x, this.y, 115 * stats.sprintNoiseMul * stats.noiseMul * (this.inv.overweight() > 0 ? 1.3 : 1) * keystoneNoiseMul(this, 'sprint'));
      }
    } else {
      if (this.staminaDelay > 0) this.staminaDelay -= dt;
      else {
        const pack = keystoneOverweightMul(this);
        const regenMul = this.inv.overweight() > 0 ? (1 - 0.5 * pack) : 1;
        this.stamina = Math.min(stats.stamina, this.stamina + stats.staminaRegen * regenMul * dt);
      }
    }
    this.mana = Math.min(stats.mana, this.mana + stats.manaRegen * dt);

    if (this.dodging > 0) {
      this.dodging -= dt;
      const sp = 330 * stats.dodgeDist * this.overweightMul();
      b.setVelocity(this.dodgeDir.x * sp, this.dodgeDir.y * sp);
    } else if (this.rooted > 0 || busyUse) {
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
        if (!this.sprinting) s.noise(this.x, this.y, 32 * (stats.walkNoiseMul || 1) * stats.noiseMul * (this.inv.overweight() > 0 ? 1.5 : 1) * keystoneNoiseMul(this, 'walk'), true);
      }
    }

    // Weapons — 1/2/3 select weapon slots; V selects crowbar; scroll cycles guns/magic; F bashes
    if (!busyUse && input.selectWeapon1) this.selectWeapon('weapon1');
    if (!busyUse && input.selectWeapon2) this.selectWeapon('weapon2');
    if (!busyUse && input.selectWeapon3) this.selectWeapon('weapon3');
    if (!busyUse && input.selectCrowbar) this.selectWeapon('crowbar');
    if (!busyUse && input.swapJust) this.swap();
    if (!busyUse && input.quickSlotJust != null) this.useQuickSlot(input.quickSlotJust);
    const held = this.heldQuickItem();
    const w = this.weapon();
    if (!busyUse && input.reloadJust) this.startReload();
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
    } else if (busyUse) {
      /* channeling a consumable */
    } else if (held && input.fireJust && !input.uiBlock) {
      // Left-click uses the held quick-use item instead of firing a weapon.
      this.useConsumable(held);
      this.heldQuickItem(); // clear uid if stack depleted / removed
    } else if (w && !held && !input.uiBlock) {
      const d = ITEMS[w.id];
      if (this.invisible > 0) {
        /* Veil of Shadows: cannot attack */
      } else if (d?.type === 'gun') this.gunFire(w, d, input);
      else if (d?.type === 'magic' && input.fireJust) this.startCast(w, d, input);
      else if (d?.type === 'melee' && (input.fireJust || (input.fire && this.swingCd <= -0.1))) this.meleeSwing();
    }
    if (!input.fire) {
      this.spinUp = Math.max(0, this.spinUp - dt * 1.6);
      if (this.railCharge > 0 && this.railCharge < 1.1) this.railCharge = 0;
    }
    // F / RMB: crowbar bash (does not switch weapon)
    if (!busyUse && (input.meleeJust || (input.melee && this.swingCd <= -0.1)) && !input.uiBlock && !s.breachTarget) this.meleeSwing();

    // Prefer a held quick-use visual when one is active; never fall back to the weapon while holding a quick-use item.
    const heldTex = held ? heldTextureFor(held, ITEMS) : heldTextureFor(w || crowbarItem(), ITEMS);
    this.avatar.setVisual(this.x, this.y, this.aim, moving, heldTex, false, this.sprinting);
    if (this.dodging > 0) this.sprite.setAlpha(0.6);
    else if (this.invisible > 0) this.sprite.setAlpha(0.25);
    else this.sprite.setAlpha(1);
  }

  onArmorPieceBreak() {
    const s = this.scene;
    const r = 60;
    const knock = 180 * (1 + (this.stats.breakShock || this.breakShock || 0));
    for (const e of s.enemies.values()) {
      if (e.dead) continue;
      const dist = Math.hypot(e.x - this.x, e.y - this.y);
      if (dist > r) continue;
      const a = Math.atan2(e.y - this.y, e.x - this.x);
      s.damageEnemy(e, { amount: 0, element: 'physical', isBullet: false, knock, angle: a, from: this.id, status: true });
    }
    s.fx.ring(this.x, this.y, r, 0x7fd0ff, 320, 0.85);
    this.tryPhaseStep(true);
    // Switch broken slot to damaged art.
    this.avatar?.applyEquipment?.(this.inv.eq, this.cosmetics);
  }

  tryPhaseStep(fromBreak = false) {
    if (this.stats.armorHook !== 'phaseStep') return;
    if ((this.phaseStepCd || 0) > 0) return;
    if (!fromBreak && this.hp >= this.stats.hp * 0.3) return;
    this.invuln = Math.max(this.invuln, 0.6 + (this.stats.phaseStep || this.stats.phaseBreakBonus || 0));
    this.phaseHaste = 1.5;
    this.phaseStepCd = 45;
    this.scene?.hud?.message?.('Phase Step!', 'codex');
  }

  startMendingPulse() {
    const started = startMendingPulseState(this);
    if (!started.ok) return;
    this.scene?.fx?.ring?.(this.x, this.y, MENDING_PULSE_RADIUS, 0x6be0a0, 360, 0.7);
    // applyMendingPulse notifies in-range teammates with a single mending payload (heal + FX).
    this.scene?.applyMendingPulse?.(this);
  }

  tickDroneRepair(dt) {
    if (this.drone) return;
    for (const it of this.inv.allItems()) {
      if (ITEMS[it.id]?.type !== 'drone') continue;
      ensureWeaponArrays(it);
      const max = droneMaxHp(it);
      if (it.hp == null) it.hp = max;
      if (it.hp < max) it.hp = Math.min(max, it.hp + droneRepairRate(it) * (this.stats.droneRepairMul || 1) * dt);
    }
  }

  syncDroneEquip() {
    const eq = this.inv.equippedDrone();
    if (this.drone && (!eq || eq.item.uid !== this.droneItemUid)) this.despawnDrone(false);
  }

  deployDrone(item) {
    if (this.drone && this.droneItemUid === item.uid) {
      this.despawnDrone(false);
      return;
    }
    if (this.drone) this.despawnDrone(false);
    ensureWeaponArrays(item);
    this.drone = new PlayerDrone(this.scene, this, item);
    this.droneItemUid = item.uid;
    this.scene.hud.message('Drone deployed', 'codex');
  }

  despawnDrone(destroyed) {
    if (!this.drone) return;
    this.drone.persistHp();
    if (!destroyed) this.drone.destroy();
    this.drone = null;
    this.droneItemUid = null;
  }

  // ------------------------------------------------------------ guns
  gunFire(w, d, input) {
    const s = this.scene;
    ensureWeaponArrays(w);
    const gt = d.gunType;
    // Shared mag/ammo (side-agnostic); per-shot L/R stats applied after the shot commits
    const gsPeek = gunStats(w);

    const chargeMul = this.stats.chargeTimeMul || 1;
    if (gt === 'minigun') {
      if (!input.fire) return;
      this.spinUp = Math.min(1.2, this.spinUp + (1 / 60) / Math.max(0.35, chargeMul));
      if (this.spinUp < 1.2) return;
    }
    if (gt === 'railgun') {
      if (input.fire) this.railCharge = Math.min(1.1, this.railCharge + (1 / 60) / Math.max(0.35, chargeMul));
      if (!input.fireJust && !(this.railCharge >= 1.1 && input.fire === false)) {
        if (this.railCharge < 1.1) return;
      }
      if (this.railCharge < 1.1) return;
    }

    const semi = SEMI_AUTO.has(gt);
    let wants = semi ? input.fireJust : input.fire;
    if (gt === 'burst') {
      if (input.fireJust) this.burstLeft = 3;
      wants = this.burstLeft > 0;
    }
    if (gt === 'railgun') wants = this.railCharge >= 1.1;
    if (!wants || this.fireCd > 0) return;
    if ((w.mag || 0) <= 0) {
      if (this.scene.training) {
        w.mag = magCap(gsPeek, this.stats);
      } else if (input.fireJust || gt === 'burst') {
        if (this.inv.ammoCount(gsPeek.ammo) > 0) this.startReload();
        else {
          sfx.play('empty');
          s.hud.message(`No ${gsPeek.ammo} ammo`, 'red');
          this.fireCd = 0.3;
        }
        return;
      } else return;
    }
    if (!this.scene.training) w.mag--;
    if (gt === 'burst') this.burstLeft = Math.max(0, this.burstLeft - 1);
    if (gt === 'dual_pistol') this.dualRight = !this.dualRight;
    if (gt === 'railgun') this.railCharge = 0;
    const sideKey = gt === 'dual_pistol' ? (this.dualRight ? 'r' : 'l') : null;
    const gs = gunStats(w, sideKey);
    const pellets = gs.pellets || (gt === 'shotgun' || gt === 'auto_shotgun' ? 5 : 1);
    const rof = gs.rof || 4;
    const fireRateMul = this.stats.fireRateMul || 1;
    this.fireCd = gt === 'burst' ? (this.burstLeft > 0 ? 0.07 : 1 / Math.max(0.4, rof * fireRateMul)) : 1 / Math.max(0.2, rof * fireRateMul);
    // Phase Stock fire-move boost lasts through the fire cooldown window
    this.fireMoveBoost = gs.fireMoveSpeed || 0;
    const stats = this.stats;
    const forcedCrit = consumeShadowStrike(this);
    const crit = forcedCrit || Math.random() < stats.crit;
    const critHitMul = critMulOf(stats);
    w._shotCount = (w._shotCount || 0) + 1;
    const empower = gs.everyNth > 0 && (w._shotCount % gs.everyNth === 0);
    const dmgMul = empower ? (1 + (gs.empowerDmg || 0)) : 1;
    const empowerSlow = empower ? (gs.empowerSlow || 0) : 0;
    const muzzleSide = gt === 'dual_pistol' ? (this.dualRight ? 4 : -4) : 0;
    const ox = this.x + Math.cos(this.aim) * 10 + Math.cos(this.aim + Math.PI / 2) * muzzleSide;
    const oy = this.y + 3 + Math.sin(this.aim) * 10 + Math.sin(this.aim + Math.PI / 2) * muzzleSide;
    const flamer = gt === 'flamer';
    const launcher = gt === 'launcher';
    const shotgun = gt === 'shotgun' || gt === 'auto_shotgun';
    const recoilMul = 1 + (gs.recoil || 0);
    // bounceBonus only stacks on weapons that already ricochet/bounce.
    const baseBounces = Number(gs.bounces) || (gt === 'ricochet' ? 3 : 0);
    const bounces = baseBounces > 0 ? baseBounces + (gs.bounceBonus || 0) : 0;
    const arcane = gs.arcaneBurn || 0;
    for (let i = 0; i < pellets; i++) {
      const spread = ((gs.spread * recoilMul * (stats.recoilMul || 1) * stats.spreadMul * (Math.random() - 0.5) * 2) * Math.PI) / 180;
      s.spawnProjectile({
        x: ox, y: oy, angle: this.aim + spread,
        speed: (gs.speed || 400) * (stats.projSpeedMul || 1) * (flamer ? 0.8 + Math.random() * 0.4 : 1),
        range: (gs.range || 200) * (stats.gunRangeMul || stats.rangeMul || 1) * (flamer ? 0.7 + Math.random() * 0.5 : 1),
        dmg: Math.round((gs.dmg || 10) * stats.dmgMul * dmgMul * (crit ? critHitMul : 1)),
        element: arcane ? 'arcane' : (d.element || (flamer ? 'fire' : 'physical')),
        isBullet: !flamer && !launcher,
        ap: Math.min(0.95, (gs.ap || 0) + (stats.armorPierceBonus || stats.armorPierce || 0)), knock: (gs.knock || (gt === 'shotgun' ? 160 : 50)) * (stats.knockbackMul || 1), owner: this.id, team: this.team,
        texture: flamer ? 'fireball' : launcher ? 'grenade' : shotgun ? 'pellet' : 'bullet',
        explosive: gs.explosive || (launcher ? 48 : 0),
        burn: arcane ? 2 : ((gs.burn || flamer) ? 2.5 : 0),
        burnDps: arcane ? (arcane / 2) : 5,
        manaOnHit: gs.manaOnHit || 0,
        slow: empowerSlow,
        crit,
        pierce: flamer ? 1 : gt === 'railgun' ? 8 : 0,
        radius: flamer ? 5 : gt === 'railgun' ? 4 : 3,
        gravityDrop: launcher, light: flamer,
        bounces,
        pull: gt === 'harpoon' ? 220 : 0,
        pierceWalls: false,
      });
    }
    this.avatar.kick = shotgun ? 4 : 2;
    s.fx.muzzle(ox + Math.cos(this.aim) * 4, oy + Math.sin(this.aim) * 4, this.aim, shotgun);
    const shake = { pistol: 0.0025, shotgun: 0.008, auto_shotgun: 0.006, rifle: 0.003, carbine: 0.003, smg: 0.002, flamer: 0.001, launcher: 0.009, minigun: 0.004, railgun: 0.01 }[gt] || 0.003;
    s.fx.shake(shake, 70);
    const suppressed = (gs.noise || 150) < 90;
    sfx.play(suppressed && !flamer ? 'pistol_sup' : (d.sfx || 'rifle'));
    s.noise(this.x, this.y, (gs.noise || 150) * this.stats.noiseMul * (this.stats.gunNoiseMul || 1));
    s.netFire({ x: ox, y: oy, angle: this.aim, tex: shotgun ? 'shotgun' : flamer ? 'flamer' : launcher ? 'launcher' : 'rifle', big: shotgun });
    if (w.mag <= 0 && this.inv.ammoCount(gs.ammo) > 0) this.startReload();
  }

  startReload() {
    const w = this.weapon();
    if (!w || this.reloading > 0) return;
    const d = ITEMS[w.id];
    if (d.type !== 'gun') return;
    const gs = gunStats(w);
    const cap = magCap(gs, this.stats);
    w._magCap = cap;
    if ((w.mag || 0) >= cap || this.inv.ammoCount(gs.ammo) <= 0) {
      if (this.inv.ammoCount(gs.ammo) <= 0 && (w.mag || 0) < cap) this.scene.hud.message(`No ${gs.ammo} ammo`, 'red');
      return;
    }
    let reload = gs.reload * this.stats.reloadMul;
    // Mana-Siphon Mag: spend mana for faster reload
    if (gs.manaReloadBoost > 0 && gs.manaReloadCost > 0 && this.mana >= gs.manaReloadCost) {
      this.mana -= gs.manaReloadCost;
      reload *= (1 - gs.manaReloadBoost);
    }
    this.reloadTotal = Math.max(0.15, reload);
    this.reloading = this.reloadTotal;
    this.casting = 0;
    sfx.play('reload');
  }

  finishReload() {
    this.reloadTotal = 0;
    const w = this.weapon();
    if (!w) return;
    const gs = gunStats(w);
    const cap = magCap(gs, this.stats);
    const need = cap - (w.mag || 0);
    if (this.scene.training) w.mag = cap;
    else w.mag = (w.mag || 0) + this.inv.takeAmmo(gs.ammo, need);
    sfx.play('reload', { vol: 0.6 });
  }

  // ------------------------------------------------------------ magic
  startCast(w, d, input) {
    const ms = magicStats(w);
    const cost = Math.max(1, Math.round(ms.mana * (this.stats.spellCostMul || this.stats.spellManaMul || 1)));
    if ((this.cooldowns[w.uid] || 0) > 0) return;
    if (this.mana < cost) {
      sfx.play('empty');
      this.scene.hud.message('Not enough mana', 'red');
      return;
    }
    this.casting = Math.max(0.03, ms.cast * this.stats.castMul);
    this.castData = { w, ms: { ...ms, mana: cost }, aimX: input.aimX, aimY: input.aimY };
    if (this.casting > 0.2) sfx.play('cast_charge');
    this.scene.fx.particles(this.x, this.y + 2, { count: 5, color: 0xc98cff, speed: 25, life: Math.max(150, this.casting * 1000), gravity: -40 });
  }

  finishCast() {
    const cd = this.castData;
    if (!cd) return;
    const { w, ms } = cd;
    const d = ITEMS[w.id];
    this.mana -= ms.mana;
    this.lastSpellMana = ms.mana;
    this.lastSpellWasSpell = true;
    this.cooldowns[w.uid] = ms.cooldown * this.stats.cooldownMul;
    this.spellCastCount = (this.spellCastCount || 0) + 1;
    this.scene.noise(this.x, this.y, ms.noise * this.stats.magicNoiseMul * this.stats.noiseMul);
    const scaled = {
      ...ms,
      range: (ms.range || 0) * (this.stats.spellRangeMul || 1) || ms.range,
      radius: (ms.radius || 0) * (this.stats.spellAoeMul || 1) || ms.radius,
      duration: (ms.duration || 0) * (this.stats.spellDurationMul || this.stats.spellDurMul || 1) || ms.duration,
    };
    this.scene.castSpell(this, w, d, scaled, cd.aimX, cd.aimY);
    if (shouldArcaneEcho(this, this.spellCastCount)) {
      // Echo is local-authoritative (same as the primary cast); clients send hits via damageEnemy.
      const echo = { ...scaled, dmg: Math.round((scaled.dmg || 0) * 0.5), _arcaneEcho: true };
      this.mana = Math.min(this.stats.mana, this.mana + ms.mana * 0.25);
      this.scene.castSpell(this, w, d, echo, cd.aimX, cd.aimY);
    }
    this.avatar.kick = 3;
    this.castData = null;
  }

  // ------------------------------------------------------------ melee (always crowbar)
  meleeSwing() {
    if (this.swingCd > 0 || this.casting > 0) return;
    const d = ITEMS[crowbarItem().id];
    this.swingCd = d.stats.swing * (this.stats.meleeSpeedMul || this.stats.meleeSwingMul || 1);
    this.avatar.swing = 1;
    this.reloading = 0;
    this.reloadTotal = 0;
    sfx.play('melee');
    const forcedCrit = consumeShadowStrike(this);
    const crit = forcedCrit || Math.random() < this.stats.crit;
    const dmg = Math.round(d.stats.dmg * this.stats.meleeMul * (crit ? critMulOf(this.stats) : 1));
    const knock = d.stats.knock * (this.stats.knockbackMul || 1) * keystoneMeleeKnockMul(this);
    this.scene.meleeHit(this, d.stats.range + 6, 1.9, dmg, knock, d.element || 'physical');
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
  takeDamage(amount, { element = 'physical', kx = 0, ky = 0, source = '', root = 0, silent = false, ap = 0 } = {}) {
    if (this.dead || this.extracted || this.downed) return;
    if (this.invuln > 0 && source !== 'miasma') return;
    if (this.scene.god) return;
    const s = this.scene;
    this.outOfCombat = 0;
    if (source) this.lastDamageSource = String(source);
    let left = amount;
    const mod = keystoneModifyIncoming(this, left, { kx, ky, root, source });
    if (mod.blocked) return;
    left = mod.amount;
    kx = mod.kx;
    ky = mod.ky;
    root = mod.root;
    if (this.shatterWard > 0) {
      this.shatterWard = 0;
      s.fx.ring(this.x, this.y, 18, 0xa8e8ff, 280, 0.9);
      sfx.play('shield_break');
      return;
    }
    this.refreshStats();
    const incomingBeforeDr = left;
    if (left > 0) {
      left = applyArmorDr(left, this.stats.def || 0, ap);
    }
    if (left > 0) {
      left = keystoneManaShield(this, left);
    }
    const hpBefore = this.hp;
    if (left > 0) {
      this.hp -= left;
      this.hurtFlash = 1;
      if (!silent) {
        sfx.play('hurt');
        s.fx.shake(Math.min(0.02, 0.004 + left * 0.0006), 120);
        s.fx.blood(this.x, this.y, 0x8c1f2e, Math.atan2(ky, kx));
      }
    }
    if (incomingBeforeDr > 0 && !silent) {
      const wearMul = Math.max(0.15, (1 + (this.stats.armorWear || 0)) / (1 + Math.max(0, this.stats.armorDurability || 0)));
      // Blend wear by post-DR taken so high-DR tanks don't pay full repair tax on mitigated hits.
      const worn = applyArmorWear(this.inv, incomingBeforeDr, wearMul, left);
      if (worn.broken.length) {
        this.onArmorPieceBreak();
        this.refreshStats();
      }
    }
    if (hpBefore >= this.stats.hp * 0.3 && this.hp < this.stats.hp * 0.3) this.tryPhaseStep(false);
    const kr = Math.min(1, this.stats.knockbackResist || 0);
    if (kx || ky) {
      this.sprite.body.velocity.x += kx * (1 - kr);
      this.sprite.body.velocity.y += ky * (1 - kr);
    }
    if (root && kr < 1) this.rooted = Math.max(this.rooted, root);
    this.casting = Math.max(0, this.casting - 0.1);
    if (this.usingItem > 0) this.cancelConsumable();
    if (this.hp <= 0) {
      if (keystoneLastStand(this)) return;
      this.hp = 0;
      s.onLocalZeroHp(source);
    }
  }

  heal(n, silent = false, opts = {}) {
    if (this.dead) return;
    const before = this.hp;
    const power = opts.skipPower ? 1 : (1 + (this.stats.healingPower || 0));
    const amt = n * (this.stats.healRecvMul || 1) * power;
    this.hp = Math.min(this.stats.hp, this.hp + amt);
    if (!silent && this.hp > before) sfx.play('heal');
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
    if (d.type === 'drone') {
      this.deployDrone(item);
      return true;
    }
    const u = d.use;
    if (!u) return false;
    if (consumableBlockedAtFullHealth(u, this.hp, this.stats.hp)) {
      s.hud.message('Already at full health', 'muted');
      sfx.play('deny');
      return false;
    }
    if (u.useTime) {
      if (this.usingItem > 0) return false;
      this.usingItem = Math.max(0.08, u.useTime * (this.stats.healUseSpeed || 1));
      this.usingItemTotal = this.usingItem;
      this.pendingUse = { uid: item.uid, id: item.id };
      this.reloading = 0;
      this.reloadTotal = 0;
      this.casting = 0;
      s.hud.log(`Using ${itemName(item)}…`);
      return true;
    }
    return this.applyConsumable(item);
  }

  cancelConsumable() {
    this.usingItem = 0;
    this.usingItemTotal = 0;
    this.pendingUse = null;
  }

  finishConsumable() {
    const pending = this.pendingUse;
    this.cancelConsumable();
    if (!pending) return;
    let item = null;
    for (const it of this.inv.allItems()) {
      if (it?.uid === pending.uid) { item = it; break; }
    }
    if (!item) return;
    this.applyConsumable(item);
    this.heldQuickItem();
  }

  applyConsumable(item) {
    const s = this.scene;
    const d = ITEMS[item.id];
    const u = d?.use;
    if (!u) return false;
    if (u.heal) this.heal(u.heal);
    if (u.healOverTime) {
      this.hot = u.time;
      this.hotRate = u.healOverTime / u.time;
      sfx.play('heal');
    }
    if (u.heal || u.healOverTime) this.startMendingPulse();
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
    if (!s.training) this.inv.removeUid(item.uid, 1);
    s.hud.log(`Used ${itemName(item)}`);
    return true;
  }

  // ------------------------------------------------------------ net
  netState() {
    const w = this.weapon() || crowbarItem();
    return {
      t: 'ps', x: Math.round(this.x), y: Math.round(this.y), a: +this.aim.toFixed(2), m: this.sprite.body.speed > 8 ? 1 : 0, hp: Math.round(this.hp), hm: this.stats.hp,
      def: Math.round(this.stats.def || 0), dr: +((this.stats.dr || 0).toFixed(3)),
      dh: Math.round(this.inv.eq.helmet?.durability ?? 0), dv: Math.round(this.inv.eq.vest?.durability ?? 0), db: Math.round(this.inv.eq.boots?.durability ?? 0),
      ih: this.inv.eq.helmet?.id || null, iv: this.inv.eq.vest?.id || null, ib: this.inv.eq.boots?.id || null,
      set: this.stats.armorSetId || null, sh: 0, sm: 0,
      dn: this.downed ? 1 : 0, dd: this.dead ? 1 : 0, ex: this.extracted ? 1 : 0, w: heldTextureFor(w, ITEMS), vx: Math.round(this.vx), vy: Math.round(this.vy), lr: Math.round(this.lightRadius), lk: +this.stats.luck.toFixed(2), sp: this.sprinting ? 1 : 0,
      cos: this.cosmetics,
    };
  }

  destroy() {
    this.despawnDrone(false);
    this.avatar.destroy();
  }
}
