// @ts-check
import {
  TIERS, resolveRaidMods, computeScore, rankFor, finalRewardMul, tierIndex,
  maxUnlockedTier, formatRaidModsLabel,
} from '../../data/raidModifiers.js';
import { setBlueprintChanceMul, setHealDropMul } from '../../systems/loot.js';
import { GAME_WIDTH, GAME_HEIGHT, TILE, TIER_COLORS, DEBUG, EDITOR, WORLD_ART_SCALE } from '../../config.js';
import { generateLevel, T, isSolid, blocksSight } from '../../gen/cave.js';
import { generateTrainingLevel } from '../../gen/training.js';
import { TILE_IDX } from '../../gen/textures.js';
import { Vision } from '../../systems/vision.js';
import { Effects } from '../../systems/effects.js';
import { Rng, hashString } from '../../systems/rng.js';
import { save } from '../../systems/save.js';
import { recordRaidQuestEvents } from '../../systems/questTracker.js';
import { sfx } from '../../systems/sfx.js';
import { music } from '../../systems/music.js';
import { Inventory, EQUIP_SLOTS, crowbarItem, SAFE_SLOTS, equipFreeLoadoutLoaners, isFreeLoadoutPending } from '../../systems/inventory.js';
import { computeStats } from '../../systems/stats.js';
import { rollContainer, rollEnemyDrop, rollBossDrop, offeringSellValue, offeringQualityBand, rollOfferingReward } from '../../systems/loot.js';
import { ITEMS, itemName, makeItem, magicStats, itemDef, gunStats, throwFlightTexture } from '../../data/items.js';
import { findKey, spendKey, doorLabel, KEY_FOR_DOOR } from '../../systems/keys.js';
import { restoreDroneHpFull } from '../../systems/modUi.js';
import { BOSSES, ENEMIES, damageMultiplier, armorReduce, enemyDef } from '../../data/enemies.js';
import { BIOMES, resolveDeployMapId } from '../../data/biomes.js';
import { LORE } from '../../data/lore.js';
import { xpForLevel } from '../../data/attributes.js';
import { RULES, takeContainerLootXp } from '../../data/rules.js';
import { createQuestState, questHudText, applyQuestEvent, serializeQuest, applyQuestSnapshot } from '../../systems/quests.js';
import { getGenOverrides, getPresetRoomList } from '../../editor/store.js';
import { Player } from '../../entities/Player.js';
import {
  isArchonBossType,
  archonBodyDamageMul,
  archonPhaseNetPayload,
  archonPhaseName,
  onArchonConduitBroken,
  ARCHON_CONDUIT_HP,
} from './RaidBossArena.js';
import { RemotePlayer } from '../../entities/RemotePlayer.js';
import { Enemy } from '../../entities/Enemy.js';
import { Projectile } from '../../entities/Projectile.js';
import { Hud } from '../../ui/hud.js';
import { Wheel } from '../../ui/wheel.js';
import { RaidInventory } from '../../ui/raidInventory.js';
import { RaidCrosshair } from '../../ui/raidCrosshair.js';
import { TEAM_COLORS } from '../../ui/lobby.js';
import { h, btn, ui, modal, itemSlot, closeTopOverlay, hasOverlay, toast } from '../../ui/dom.js';
import { resolveCombatPointer, RAID_UI_OVERLAY_SELECTOR } from '../../systems/raidCombatGate.js';
import { entityDefNumber } from '../../ui/armorUi.js';
import { app } from '../../app.js';
import { findPath, resetPathBudget } from '../../systems/pathfind.js';
import { updateSquads } from '../../systems/squadAI.js';
import { getBinds, phaserKeyCode, eventMatchesBind, bindLabel, reloadBinds } from '../../systems/keybinds.js';
import { ensureGameplayStats, scanReveals } from '../../systems/abilities.js';
import {
  keystoneOnKill, keystoneDamageMul, keystoneOnSpellHit, keystoneBreachMul,
  keystoneContainerNoiseMul, keystoneCarefulBonus, keystoneScavengerEye,
} from '../../systems/keystones.js';
import { buildWorldSnapshot, applyWorldSnapshot } from '../../systems/worldSnap.js';
import {
  PROP_SOLID, PROP_LIGHT, CONT_TEX, SEAL_GLYPHS, QUICK_CONT, FAMILY_TYPES,
} from './constants.js';
import { lifestealHealAmount } from '../../systems/armorHooks.js';
import { applyRectHitbox, bodyPx, applyArtScale } from '../../gen/artScale.js';

/** Extracted from RaidScene — methods keep `this` as the Phaser scene. */
export const RaidCombatLoop = {
  _archonArenaApi: { archonBodyDamageMul },

  noise(x, y, radius, quiet = false, fromNet = false) {
    if (!fromNet) this.noiseVisual(x, y, radius, 0xffffff, quiet ? 250 : 500);
    if (this.isAuthority) {
      for (const e of this.enemies.values()) e.hear(x, y, radius);
    } else if (!fromNet) this.net.send({ t: 'noise', x: Math.round(x), y: Math.round(y), r: Math.round(radius), q: quiet ? 1 : 0 });
  },

  noiseVisual(x, y, radius, color = 0xffffff, duration = 500) {
    if (radius < 36 || !this.cameras.main.worldView.contains(x, y)) return;
    this.fx.ring(x, y, radius, color, duration, radius > 200 ? 0.35 : 0.2);
  },

  alertEnemies(x, y, radius, target, onlyType = null) {
    for (const e of this.enemies.values()) {
      if (e.dead || e.target) continue;
      if (onlyType && e.type !== onlyType) continue;
      if (Math.hypot(e.x - x, e.y - y) < radius) e.alertTo(target);
    }
  },

  spawnProjectile(o) {
    const p = new Projectile(this, o);
    this.projectiles.push(p);
    if (o.light) p.lightR = 22;
    return p;
  },

  spawnEnemyProjectile(o) {
    if (!this.isAuthority) return;
    const id = 'ep' + this.spawnCounter++;
    const target = o.targetId === this.myId ? this.me : this.remote.get(o.targetId);
    const source = o.source || 'enemy';
    const p = this.spawnProjectile({
      ...o, enemyOwned: true, owner: 'enemy', source, isBullet: true, targetPlayer: target, netId: id,
    });
    this.bc({
      t: 'ev', k: 'eproj', id,
      o: {
        x: o.x, y: o.y, angle: o.angle, speed: o.speed, range: o.range, dmg: o.dmg,
        element: o.element, texture: o.texture, homing: o.homing, targetId: o.targetId, tint: o.tint,
        source,
      },
    });
    return p;
  },

  visualFire(m) {
    if (m.tex === 'melee') {
      const rp = this.remote.get(m.from);
      if (rp) rp.avatar.swing = 1;
      sfx.play('melee', { vol: 0.4 });
      return;
    }
    if (!this.cameras.main.worldView.contains(m.x, m.y)) return;
    this.fx.muzzle(m.x + Math.cos(m.angle) * 4, m.y + Math.sin(m.angle) * 4, m.angle, m.big);
    sfx.play({ pistol: 'pistol', shotgun: 'shotgun', rifle: 'rifle', flamer: 'flame', launcher: 'launcher' }[m.tex] || 'pistol', { vol: 0.5 });
    const rp = this.remote.get(m.from);
    if (rp) rp.avatar.kick = 2;
  },

  netFire(m) {
    if (this.net) this.net.send({ t: 'fire', ...m });
  },

  damageEnemy(e, info) {
    if (e.dead) return;
    if (!this.isAuthority) {
      // Predict visuals locally; the host resolves the hit.
      let mult = damageMultiplier(e.type, info.element, info.isBullet) * (e.coreExposed ? 1.5 : 1);
      if (e.isBoss && this.archonArena && (e.type === 'aethelgard' || e.type === 'observatory_archon')) {
        const { archonBodyDamageMul } = this._archonArenaApi || {};
        if (archonBodyDamageMul) mult *= archonBodyDamageMul(this.archonArena);
      }
      this.enemyHitVisual(e, Math.round(info.amount * mult), mult, info.crit, info.angle, info.element, mult === 0);
      if (info.from === this.myId && !info.status && mult > 0 && (info.amount || 0) > 0) this.crosshair?.pulseHit?.();
      this.net.send({ t: 'hit', id: e.id, amount: info.amount, element: info.element, isBullet: !!info.isBullet, ap: info.ap || 0, knock: info.knock || 0, angle: info.angle || 0, crit: !!info.crit, burn: info.burn || 0, slow: info.slow || 0, stun: info.stun || 0 });
      return;
    }
    const mult = damageMultiplier(e.type, info.element, info.isBullet);
    if (mult === 0) {
      this.enemyHitVisual(e, 0, 0, false, info.angle, info.element, true);
      this.ev('ehit', { id: e.id, amount: 0, mult: 0, crit: false, angle: info.angle, el: info.element, imm: true });
      return;
    }
    // Archon transition invuln / phase-2 shield (host-authoritative).
    let archonMul = 1;
    if (e.isBoss && this.archonArena && (e.type === 'aethelgard' || e.type === 'observatory_archon')) {
      archonMul = (this._archonArenaApi?.archonBodyDamageMul?.(this.archonArena) ?? 1);
      if (archonMul <= 0) {
        this.enemyHitVisual(e, 0, 0, false, info.angle, info.element, true);
        this.ev('ehit', { id: e.id, amount: 0, mult: 0, crit: false, angle: info.angle, el: info.element, imm: true });
        return;
      }
    }
    let amount = armorReduce(e.type, info.amount * mult, info.isBullet, info.ap || 0, e);
    if (info.status) amount = info.amount * mult;
    if (archonMul !== 1) amount *= archonMul;
    if (e.coreExposed) amount *= 1.5;
    const attackerP = info.from === this.myId ? this.me : this.remote.get(info.from);
    if (attackerP?.local) amount *= keystoneDamageMul(attackerP, e);
    if (attackerP && this.mods?.playerDmg !== 1) amount *= this.mods.playerDmg;
    const marksman = attackerP?.stats?.armorHook === 'marksmanRange' || attackerP?.set === 'deadeye';
    if (attackerP && (info.isBullet || info.melee) && marksman) {
      const ax = attackerP.x ?? attackerP.tx;
      const ay = attackerP.y ?? attackerP.ty;
      if (Math.hypot(e.x - ax, e.y - ay) > 220) amount *= 1.15;
    }
    let shatter = false;
    if (e.frozen > 0 && amount >= 8 && !info.status) {
      amount += (magicStatsShatter(e) || 45);
      e.frozen = 0;
      e.freezeStacks = 0;
      e.sprite.clearTint();
      shatter = true;
    }
    e.hp -= amount;
    if (attackerP?.local && (info.isBullet || info.melee) && !info.status && amount > 0) {
      const ls = attackerP.stats?.lifesteal || 0;
      const healAmt = lifestealHealAmount(amount, ls, !!e.isBoss);
      if (healAmt > 0) attackerP.heal(healAmt, true, { skipPower: true });
    }
    e.lastHit = this.time_;
    if (info.knock) {
      const k = info.knock * (1 - (e.def.knockResist || 0));
      e.knockVx = Math.cos(info.angle) * k;
      e.knockVy = Math.sin(info.angle) * k;
      e.sprite.body.velocity.x += e.knockVx;
      e.sprite.body.velocity.y += e.knockVy;
    }
    if (info.burn) {
      e.burn = Math.max(e.burn, info.burn);
      e.burnDps = info.burnDps || 5;
      e.burnFrom = info.from;
    }
    if (info.manaOnHit && info.from) {
      const shooter = info.from === this.me?.id ? this.me
        : [...(this.remote?.values?.() || [])].find((p) => p.id === info.from);
      if (shooter && !shooter.dead) {
        const cap = shooter.stats?.mana || shooter.manaMax || 100;
        shooter.mana = Math.min(cap, (shooter.mana || 0) + info.manaOnHit);
      }
    }
    if (info.slow) {
      e.slow = Math.max(e.slow, 1.6);
      if (e.frozen <= 0) {
        e.freezeStacks++;
        const need = enemyDefFreeze(e);
        if (e.freezeStacks >= need) {
          e.frozen = e.isBoss ? 1.2 : 2.5;
          e.sprite.setTint(0xa8e8ff);
        }
      }
    }
    if (info.stun && !e.isBoss) e.stun = Math.max(e.stun, info.stun);
    else if (info.stun && e.isBoss) e.stun = Math.max(e.stun, info.stun * 0.3);
    // Wake up
    const attacker = info.from === this.myId ? this.me : this.remote.get(info.from);
    if (attacker && !e.target && !attacker.dead) e.alertTo(attacker);
    const spellHit = !!(info.spell || (!info.isBullet && info.element && info.element !== 'physical'));
    if (attackerP?.local) attackerP.lastHitWasSpell = spellHit && amount > 0;
    if (attackerP?.local && spellHit && !info.status && amount > 0) keystoneOnSpellHit(attackerP);
    this.enemyHitVisual(e, Math.round(amount), mult, info.crit, info.angle, info.element, false, shatter, info.status);
    if (info.from === this.myId && !info.status && amount > 0) this.crosshair?.pulseHit?.();
    if (!info.status || Math.random() < 0.3) this.ev('ehit', { id: e.id, amount: Math.round(amount), mult, crit: !!info.crit, angle: info.angle, el: info.element, imm: false });
    if (e.hp <= 0) this.killEnemy(e, info.from, info.element);
  },

  enemyHitVisual(e, amount, mult, crit, angle, element, immune, shatter = false, status = false) {
    if (!e.visible && !status) {
      e.seenOnce = true;
    }
    if (immune) {
      this.fx.number(e.x, e.y, 'IMMUNE', '#8d899c');
      sfx.play('hit_armor');
      return;
    }
    if (status) {
      if (e.visible && Math.random() < 0.5) this.fx.number(e.x + (Math.random() - 0.5) * 8, e.y, amount, '#ff8c5a');
      return;
    }
    const armorHit = mult < 0.8;
    this.fx.flash(e.sprite, armorHit ? 0xa8b8c8 : crit ? 0xff9be0 : 0xffffff, armorHit ? 45 : 60);
    this.fx.hitSparks(e.x, e.y, angle, { crit, armor: armorHit });
    const col = mult > 1.2 ? '#ffd35a' : armorHit ? '#8d899c' : crit ? '#ff6ad5' : '#ffffff';
    this.fx.number(e.x + (Math.random() - 0.5) * 6, e.y - 4, mult > 1.2 ? `${amount}!` : amount, col, crit || mult > 1.2);
    const fam = e.def.family;
    this.fx.blood(e.x, e.y, fam === 'machines' ? 0xffb469 : fam === 'undead' ? 0x58c45e : fam === 'cultists' ? 0x8c1f2e : 0x9fd3a8, angle || 0);
    const lx = this.me?.x ?? e.x;
    const ly = this.me?.y ?? e.y;
    if (crit) sfx.playAt('hit_crit', e.x, e.y, lx, ly, { vol: 0.9 });
    else if (armorHit) sfx.playAt('hit_armor', e.x, e.y, lx, ly, { vol: 0.85 });
    else sfx.playAt('hit', e.x, e.y, lx, ly);
    if (shatter) {
      sfx.play('shatter');
      this.fx.particles(e.x, e.y, { count: 14, color: 0xa8e8ff, speed: 110, life: 400, size: 2 });
    }
    if (crit) this.fx.hitStop(36);
    else if (amount >= 28) this.fx.hitStop(22);
  },

  killEnemy(e, from, element) {
    if (!this.isAuthority) return;
    // Training dummies: reset HP, no loot / XP.
    if (this.training && e.def?.dummy) {
      e.hp = e.maxHp;
      e.dead = false;
      this.fx.number(e.x, e.y, 'RESET', '#8d899c');
      return;
    }
    if (e.isArchonConduit) {
      this.notifyArchonConduitKilled?.(e);
    }
    this.ev('die', { id: e.id, from, el: element });
    if (this.mods?.volatile && !e.isBoss && !e.isArchonConduit) this.volatileBlast(e);
    const def = e.def;
    if (!this.training) {
      const xp = e.isBoss ? (e.xp ?? def?.xp ?? 600) : (e.xp ?? def.xp);
      if (from === this.myId) this.creditKill(e.type, xp);
      else if (from && this.remote.has(from)) this.net.sendTo(from, { t: 'kill', type: e.type, xp });
    }
    // drops
    if (this.training) {
      e.dead = true;
      e.sprite.destroy();
      this.enemies.delete(e.id);
      return;
    }
    const killer = from === this.myId ? this.me : this.remote.get(from);
    const luck = (killer?.stats?.luck ?? killer?.luck ?? 0) + (this.mods?.lootLuckBonus || 0);
    if (e.isBoss) {
      const drop = rollBossDrop(this.hostRng, this.biome, luck, {
        unlockedBlueprints: save.data?.unlockedBlueprints,
        bossType: e.type,
      });
      drop.items.forEach((it, i) => this.spawnPickup({ x: e.x + Math.cos(i) * 16, y: e.y + Math.sin(i) * 16, item: it }));
      this.spawnPickup({ x: e.x, y: e.y + 10, credits: drop.credits });
      this.hud.message('BOSS DEFEATED', 'big');
      this.ev('msg', { text: 'BOSS DEFEATED', cls: 'big' });
      save.data.stats.bossKills++;
      this.bossKilled = true;
      this.bossKillType = e.type;
      const eid = `${this.seed}-${(this.bossDefeatEventSeq = (this.bossDefeatEventSeq || 0) + 1)}-${e.type}`;
      this.ev('bossDefeat', { bossType: e.type, eid });
      if (this.isAuthority) this.awardBossTrophy?.({ bossType: e.type, eid });
      this.archonArena = null;
      this.boss = null;
    } else {
      const drop = rollEnemyDrop(this.hostRng, e.type, {
        luck,
        biome: this.biome,
        materialsMul: killer?.stats?.materialsMul || 1,
        isElite: !!e.isElite,
        unlockedBlueprints: save.data?.unlockedBlueprints,
        isTraining: !!this.training,
      });
      drop.items.forEach((it, i) => this.spawnPickup({ x: e.x + (i - 0.5) * 10, y: e.y + 4, item: it }));
      if (drop.credits) this.spawnPickup({ x: e.x, y: e.y - 4, credits: drop.credits });
      // Overgrown Roots nest enemies drop Heart Seeds on every raid, not only the Roots quest.
      if (e.nest && (this.biome?.id === 'roots' || this.biome?.id === 'conservatory')) {
        const chance = RULES.quests?.nestSeedDropChance ?? 0.35;
        if (this.hostRng.chance(chance)) {
          this.spawnPickup({ x: e.x, y: e.y - 8, item: makeItem('quest_heart_seed') });
        }
      }
    }
    this.killEnemyVisual(e, from, element);
  }

  /** Volatile mutator: authority-side damage burst when a non-boss enemy dies (FX plays in killEnemyVisual). */,

  volatileBlast(e) {
    for (const p of this.livePlayers()) {
      if (Math.hypot(p.x - e.x, p.y - e.y) < 26) this.hurtPlayer(p, 10 * this.dmgScale, { element: 'fire', source: 'volatile' });
    }
  },

  killEnemyVisual(e, from, element) {
    if (e.isElite && !e.dead) this.eliteKills++;
    if (e.isBoss && !e.dead) this.bossKilled = true;
    e.dead = true;
    if (this.mods?.volatile && !e.isBoss) {
      this.fx.particles(e.x, e.y, { count: 14, color: 0xff7a2a, speed: 70, life: 380 });
    }
    if (e.visible || e.isBoss) {
      const lx = this.me?.x ?? e.x;
      const ly = this.me?.y ?? e.y;
      if (!e.isBoss) sfx.playAt('hit_kill', e.x, e.y, lx, ly, { vol: 0.75 });
      else sfx.playAt('roar', e.x, e.y, lx, ly, { vol: 1 });
      const fam = e.def.family;
      this.fx.particles(e.x, e.y, { count: e.isBoss ? 40 : 12, color: fam === 'machines' ? 0xffb469 : fam === 'undead' ? 0x58c45e : 0x8c1f2e, speed: 90, life: 500, size: 2 });
      this.fx.shake(e.isBoss ? 0.02 : 0.004, e.isBoss ? 500 : 80);
    }
    e.sprite.body.enable = false;
    this.tweens.add({ targets: e.sprite, alpha: 0, scaleX: 0.08, scaleY: 0.08, angle: e.type === 'turret' ? 0 : 90, duration: 350, onComplete: () => { e.sprite.destroy(); this.enemies.delete(e.id); } });
    if (e.isBoss) this.boss = null;
  },

  creditKill(type, xp, fromNet = false) {
    const me = this.me;
    me.kills++;
    me.xp += Math.round(xp * me.stats.xpMul);
    const d = save.data;
    d.stats.kills++;
    save.commit();
    keystoneOnKill(me, { type }, { spell: !!me.lastHitWasSpell, manaCost: me.lastSpellMana || 0 });
    me.lastSpellWasSpell = false;
    me.lastHitWasSpell = false;
  }

  /** Award unscaled container-loot XP; applies local xpMul. No-op in Training Ground. */,

  creditLootXp(xp) {
    if (this.training || !xp) return;
    const me = this.me;
    if (!me) return;
    me.xp += Math.round(xp * (me.stats?.xpMul || 1));
  },

  hurtPlayer(p, amount, opts = {}) {
    if (!this.isAuthority) return;
    if (!p) return;
    if (p.decoy) { p.takeDamage?.(amount, opts); return; }
    if (p.local) p.takeDamage(amount, opts);
    else this.net.sendTo(p.id, { t: 'dmg', amount, element: opts.element || 'physical', kx: opts.kx || 0, ky: opts.ky || 0, source: opts.source || 'enemy', root: opts.root || 0 });
  },

  hitRival(o, dmg, element, vx, vy) {
    if (!this.pvp) return;
    if (this.training && !this.trainingFriendlyFire && o.team === this.me.team) return;
    const l = Math.hypot(vx, vy) || 1;
    const msg = {
      t: 'pvp',
      to: o.id,
      dmg: Math.round(dmg * 0.7),
      el: element,
      kx: (vx / l) * 80,
      ky: (vy / l) * 80,
      name: this.me?.name || 'Rival',
    };
    if (this.isAuthority) this.net.sendTo(o.id, { ...msg, from: this.myId });
    else this.net.send(msg);
    this.fx.number(o.x, o.y - 6, Math.round(dmg * 0.7), '#ff8b8b');
    this.fx.blood(o.x, o.y, 0x8c1f2e, Math.atan2(vy, vx));
    sfx.play('hit');
  }

  /** Return true when no wall tile blocks the segment between two world coordinates. */,

  hasClearWallLOS(x1, y1, x2, y2) {
    const lvl = this.level;
    if (!lvl?.grid) return true;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy);
    const steps = Math.max(1, Math.ceil(dist / 4));
    for (let i = 1; i < steps; i++) {
      const f = i / steps;
      const tx = Math.floor((x1 + dx * f) / TILE);
      const ty = Math.floor((y1 + dy * f) / TILE);
      if (tx < 0 || ty < 0 || tx >= lvl.w || ty >= lvl.h) return false;
      if (blocksSight(lvl.grid[ty * lvl.w + tx])) return false;
      if (this.coverBlocksSightAt?.(tx, ty)) return false;
    }
    return true;
  },

  meleeHit(p, range, arc, dmg, knock, element) {
    let hit = false;
    for (const e of this.enemies.values()) {
      if (e.dead) continue;
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > range + e.def.size / 2) continue;
      let da = Math.atan2(dy, dx) - p.aim;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      if (Math.abs(da) > arc / 2) continue;
      if (!this.hasClearWallLOS(p.x, p.y, e.x, e.y)) continue;
      hit = true;
      this.damageEnemy(e, { amount: dmg, element, isBullet: false, melee: true, ap: 0.5, knock, angle: Math.atan2(dy, dx), from: p.id, crit: Math.random() < p.stats.crit });
    }
    // smash small mains / legacy crates with melee
    for (const c of this.containers.values()) {
      if (c.opened || c.sealed || c.vineLocked) continue;
      if (c.kind !== 'crate' && c.kind !== 'main_small') continue;
      if (Math.hypot(c.wx - p.x, c.wy - p.y) > range + 8) continue;
      if (!this.hasClearWallLOS(p.x, p.y, c.wx, c.wy)) continue;
      this.requestOpen(c);
      hit = true;
    }
    // Destructible cover + explosive props
    for (const cover of this.cover?.values?.() || []) {
      if (cover.broken) continue;
      if (Math.hypot(cover.wx - p.x, cover.wy - p.y) > range + 8) continue;
      if (!this.hasClearWallLOS(p.x, p.y, cover.wx, cover.wy)) continue;
      this.hitCover(cover.id, dmg, p.id);
      hit = true;
    }
    for (const prop of this.explosiveProps?.values?.() || []) {
      if (prop.exploded) continue;
      if (Math.hypot(prop.wx - p.x, prop.wy - p.y) > range + 8) continue;
      if (!this.hasClearWallLOS(p.x, p.y, prop.wx, prop.wy)) continue;
      this.explodeProp(prop.id, p.id);
      hit = true;
    }
    // Breachable shortcut walls via heavy melee
    for (const sc of this.shortcuts?.values?.() || []) {
      if (sc.open || sc.opens !== 'breach') continue;
      const [tx, ty] = sc.tiles?.[0] || [sc.x, sc.y];
      const wx = tx * TILE + 8;
      const wy = ty * TILE + 8;
      if (Math.hypot(wx - p.x, wy - p.y) > range + 10) continue;
      this.damageShortcutBreach(sc.id, 0.2);
      hit = true;
    }
    if (this.pvp) {
      for (const o of this.remotePlayers()) {
        if (o.dead || o.extracted || o.team === p.team) continue;
        const dx = o.x - p.x;
        const dy = o.y - p.y;
        if (Math.hypot(dx, dy) > range + 6) continue;
        let da = Math.atan2(dy, dx) - p.aim;
        while (da > Math.PI) da -= Math.PI * 2;
        while (da < -Math.PI) da += Math.PI * 2;
        if (Math.abs(da) > arc / 2) continue;
        if (!this.hasClearWallLOS(p.x, p.y, o.x, o.y)) continue;
        this.hitRival(o, o.downed ? 999 : dmg, element, dx, dy);
        hit = true;
      }
    }
    if (hit) {
      sfx.play('melee_hit');
      this.fx.hitStop(35);
      this.fx.shake(0.004, 60);
    }
  },

  remoteMelee() {},

  explode(x, y, radius, dmg, from, element = 'physical', replicated = false) {
    this.fx.explosion(x, y, radius);
    sfx.play('explode');
    this.lights.push({ x, y, r: radius * 1.5, until: this.time_ + 0.3 });
    const me = this.me;
    const d = Math.hypot(me.x - x, me.y - y);
    if (d < radius + 6 && !me.dead) {
      const fall = 1 - Math.max(0, d - 10) / (radius + 10);
      const a = Math.atan2(me.y - y, me.x - x);
      me.takeDamage(Math.round(dmg * 0.4 * fall), { element, kx: Math.cos(a) * 180 * fall, ky: Math.sin(a) * 180 * fall, source: 'explosion' });
    }
    if (replicated) return;
    for (const e of this.enemies.values()) {
      if (e.dead) continue;
      const de = Math.hypot(e.x - x, e.y - y);
      if (de > radius + e.def.size / 2) continue;
      const fall = 1 - Math.max(0, de - 10) / (radius + 10);
      this.damageEnemy(e, { amount: Math.round(dmg * (0.5 + 0.5 * fall)), element, isBullet: false, ap: 0.6, knock: 200 * fall, angle: Math.atan2(e.y - y, e.x - x), from });
    }
    this.noise(x, y, 340);
    if (this.isAuthority) this.ev('explode', { x, y, r: radius, dmg, from, el: element });
    else this.net.send({ t: 'interact', kind: 'explode', x, y, r: radius, dmg, el: element });
  },

  spellAimPoint(p, ms, aimX, aimY) {
    let zx = aimX;
    let zy = aimY;
    const dist = Math.hypot(aimX - p.x, aimY - p.y);
    const range = ms.range || 160;
    if (dist > range) {
      zx = p.x + ((aimX - p.x) / dist) * range;
      zy = p.y + ((aimY - p.y) / dist) * range;
    }
    if (!this.los(p.x, p.y, zx, zy)) {
      zx = p.x;
      zy = p.y;
    }
    return { x: zx, y: zy };
  },

  nearestEnemyFrom(x, y, range, aim = null, cone = null) {
    let best = null;
    let bestD = range;
    for (const e of this.enemies.values()) {
      if (e.dead) continue;
      const dx = e.x - x;
      const dy = e.y - y;
      const dist = Math.hypot(dx, dy);
      if (dist > bestD) continue;
      if (aim != null && cone != null) {
        let da = Math.atan2(dy, dx) - aim;
        while (da > Math.PI) da -= Math.PI * 2;
        while (da < -Math.PI) da += Math.PI * 2;
        if (Math.abs(da) > cone) continue;
      }
      if (!this.los(x, y, e.x, e.y)) continue;
      bestD = dist;
      best = e;
    }
    return best;
  },

  chronoSlowAt(x, y) {
    for (const z of this.chronoZones || []) {
      if (z.t > 0 && Math.hypot(x - z.x, y - z.y) < z.r) return 0.5;
    }
    return 1;
  },

  castSpell(p, w, d, ms, aimX, aimY) {
    const stats = p.stats;
    const dmg = Math.round((ms.dmg || 0) * stats.spellMul);
    const aim = p.aim;
    const spell = d.spell || d.school;
    const ox = p.x + Math.cos(aim) * 8;
    const oy = p.y + 3 + Math.sin(aim) * 8;
    switch (spell) {
      case 'firebolt': {
        sfx.play('fire');
        this.spawnProjectile({ x: ox, y: oy, angle: aim, speed: 340, range: ms.range || 200, dmg, element: 'fire', isBullet: false, ap: 0.15, knock: 25, owner: p.id, team: p.team, texture: 'fireball', burn: 1.6, radius: 4, light: true });
        this.addLight(ox, oy, 40, 0.2);
        break;
      }
      case 'gust': {
        sfx.play('blink');
        for (const e of this.enemies.values()) {
          if (e.dead) continue;
          const dist = Math.hypot(e.x - p.x, e.y - p.y);
          if (dist > (ms.range || 120)) continue;
          let da = Math.atan2(e.y - p.y, e.x - p.x) - aim;
          while (da > Math.PI) da -= Math.PI * 2;
          while (da < -Math.PI) da += Math.PI * 2;
          if (Math.abs(da) > 0.7) continue;
          this.damageEnemy(e, { amount: 0, element: 'physical', isBullet: false, knock: 240, angle: Math.atan2(e.y - p.y, e.x - p.x), from: p.id, slow: 1, status: true });
          e.slow = Math.max(e.slow, 3);
          e.slowMul = 0.65;
        }
        this.fx.particles(ox, oy, { count: 10, color: 0xcfe8ff, speed: 80, life: 280 });
        break;
      }
      case 'bog': {
        sfx.play('nature');
        const pt = this.spellAimPoint(p, ms, aimX, aimY);
        this.zones.push({ id: 'bog' + Math.random().toString(36).slice(2, 7), x: pt.x, y: pt.y, r: ms.radius || 50, t: ms.duration || 4, heal: 0, root: 0, team: p.team, owner: p.id, dmg: 0, slow: 0.4, sprite: this.add.image(pt.x, pt.y, 'thorn_zone').setDepth(2).setScale(((ms.radius || 50) * 2) / (24 * 4)).setTint(0x6b8c3a).setAlpha(0.75), tick: 0 });
        break;
      }
      case 'fireball': {
        sfx.play('fire');
        this.spawnProjectile({ x: ox, y: oy, angle: aim, speed: 280, range: ms.range || 200, dmg, element: 'fire', isBullet: false, ap: 0.2, knock: 50, owner: p.id, team: p.team, texture: 'fireball', explosive: ms.radius || 36, burn: 2, radius: 5, light: true });
        break;
      }
      case 'arc_bolt': {
        sfx.play('lightning');
        const tgt = this.nearestEnemyFrom(p.x, p.y, ms.range || 220, aim, 0.5);
        const pts = [[p.x, p.y]];
        if (tgt) {
          pts.push([tgt.x, tgt.y]);
          this.damageEnemy(tgt, { amount: dmg, element: 'lightning', isBullet: false, ap: 1, knock: 30, angle: Math.atan2(tgt.y - p.y, tgt.x - p.x), from: p.id });
        } else pts.push([p.x + Math.cos(aim) * (ms.range || 220) * 0.6, p.y + Math.sin(aim) * (ms.range || 220) * 0.6]);
        this.fx.lightning(pts);
        this.addLight(p.x, p.y, 70, 0.15);
        break;
      }
      case 'aegis': {
        sfx.play('cell');
        p.aegisWall = 1;
        const cx = p.x + Math.cos(aim) * 28;
        const cy = p.y + Math.sin(aim) * 28;
        const px = -Math.sin(aim);
        const py = Math.cos(aim);
        const cells = [];
        for (let i = -1; i <= 1; i++) {
          const tx = Math.floor((cx + px * i * TILE) / TILE);
          const ty = Math.floor((cy + py * i * TILE) / TILE);
          if (this.passable(tx, ty)) cells.push([tx, ty]);
        }
        this.raiseWall(cells, 1);
        break;
      }
      case 'mire': {
        sfx.play('nature');
        const pt = this.spellAimPoint(p, ms, aimX, aimY);
        this.zones.push({ id: 'mire' + Math.random().toString(36).slice(2, 7), x: pt.x, y: pt.y, r: ms.radius || 45, t: ms.duration || 3, heal: 0, root: 0, team: p.team, owner: p.id, dmg: Math.round((ms.dmg ?? ms.dot ?? 6) * stats.spellMul), poison: true, sprite: this.add.image(pt.x, pt.y, 'thorn_zone').setDepth(2).setScale(((ms.radius || 45) * 2) / (24 * 4)).setTint(0x7dce6b).setAlpha(0.8), tick: 0 });
        break;
      }
      case 'jolt': {
        sfx.play('lightning');
        const tgt = this.nearestEnemyFrom(p.x, p.y, ms.range || 185, aim, 0.55);
        if (tgt) {
          this.fx.lightning([[p.x, p.y], [tgt.x, tgt.y]]);
          this.damageEnemy(tgt, { amount: dmg || 12, element: 'lightning', isBullet: false, ap: 1, knock: 20, angle: Math.atan2(tgt.y - p.y, tgt.x - p.x), from: p.id, stun: ms.stun || 0.8 });
        }
        break;
      }
      case 'shatter': {
        sfx.play('ice');
        p.shatterWard = 4;
        this.fx.ring(p.x, p.y, 16, 0xa8e8ff, 400, 0.9);
        break;
      }
      case 'siphon': {
        sfx.play('void');
        const tgt = this.nearestEnemyFrom(p.x, p.y, ms.range || 140, aim, 0.6);
        if (tgt) {
          const total = dmg || 36;
          this.damageEnemy(tgt, { amount: total, element: 'void', isBullet: false, ap: 0.4, knock: 10, angle: Math.atan2(tgt.y - p.y, tgt.x - p.x), from: p.id });
          p.heal(ms.heal || 24);
          this.fx.lightning([[tgt.x, tgt.y], [p.x, p.y]]);
        }
        break;
      }
      case 'seeker': {
        sfx.play('void');
        const pr = this.spawnProjectile({ x: ox, y: oy, angle: aim, speed: 140, range: ms.range || 220, dmg, element: 'arcane', isBullet: false, ap: 0.3, knock: 40, owner: p.id, team: p.team, texture: 'voidbolt', homing: 1.4, radius: 5, scale: 1.2 });
        const tgt = this.nearestEnemyFrom(p.x, p.y, ms.range || 220);
        if (tgt) pr.seekEnemy = tgt;
        break;
      }
      case 'nova': {
        sfx.play('earth');
        this.fx.ring(p.x, p.y, ms.radius || 75, 0xff7ad9, 380, 0.9);
        for (const e of this.enemies.values()) {
          if (e.dead) continue;
          if (Math.hypot(e.x - p.x, e.y - p.y) > (ms.radius || 75)) continue;
          this.damageEnemy(e, { amount: dmg, element: 'arcane', isBullet: false, ap: 0.3, knock: 200, angle: Math.atan2(e.y - p.y, e.x - p.x), from: p.id });
        }
        break;
      }
      case 'chain': {
        sfx.play('lightning');
        const pts = [[p.x, p.y]];
        const hitList = [];
        let cur = { x: p.x, y: p.y };
        let first = true;
        const jumps = [1, 0.8, 0.64, 0.51];
        for (let i = 0; i < 4; i++) {
          const best = this.nearestEnemyFrom(cur.x, cur.y, first ? (ms.range || 210) : 80, first ? aim : null, first ? 0.45 : null);
          if (!best || hitList.includes(best)) break;
          hitList.push(best);
          pts.push([best.x, best.y]);
          cur = best;
          first = false;
        }
        if (!hitList.length) pts.push([p.x + Math.cos(aim) * 120, p.y + Math.sin(aim) * 120]);
        this.fx.lightning(pts);
        hitList.forEach((e, i) => this.damageEnemy(e, { amount: Math.round((dmg || 42) * jumps[i]), element: 'lightning', isBullet: false, ap: 1, knock: 30, angle: Math.atan2(e.y - p.y, e.x - p.x), from: p.id }));
        this.addLight(p.x, p.y, 70, 0.15);
        break;
      }
      case 'chrono': {
        sfx.play('ice');
        const zone = { x: p.x, y: p.y, r: ms.radius || 85, t: ms.duration || 3.5 };
        this.chronoZones.push(zone);
        this.fx.ring(p.x, p.y, zone.r, 0xa8e8ff, 500, 0.7);
        for (const e of this.enemies.values()) {
          if (e.dead) continue;
          if (Math.hypot(e.x - p.x, e.y - p.y) > zone.r) continue;
          e.slow = Math.max(e.slow, zone.t);
          e.slowMul = 0.5;
          e.atkSlow = Math.max(e.atkSlow || 0, zone.t);
        }
        break;
      }
      case 'veil': {
        sfx.play('blink');
        p.invisible = 5;
        this.fx.particles(p.x, p.y, { count: 12, color: 0x6b6a78, speed: 40, life: 400 });
        break;
      }
      case 'quake': {
        sfx.play('earth');
        this.fx.shake(0.012, 240);
        const r = ms.radius || 90;
        this.fx.ring(p.x, p.y, r, 0xc9a062, 420, 0.9);
        for (const e of this.enemies.values()) {
          if (e.dead) continue;
          if (Math.hypot(e.x - p.x, e.y - p.y) > r) continue;
          this.damageEnemy(e, { amount: dmg || 48, element: 'earth', isBullet: false, ap: 0.4, knock: 80, angle: Math.atan2(e.y - p.y, e.x - p.x), from: p.id, slow: 1 });
          e.slow = Math.max(e.slow, 4);
          e.slowMul = 0.65;
        }
        break;
      }
      case 'charm': {
        sfx.play('nature');
        const tgt = this.nearestEnemyFrom(p.x, p.y, ms.range || 200, aim, 0.55);
        if (tgt && !tgt.isBoss) {
          tgt.charm = 5;
          tgt.sprite.setTint(0xff7ad9);
          this.hud.message(`${tgt.def.name} charmed`, 'codex');
        }
        break;
      }
      case 'dash': {
        sfx.play('dodge');
        const dist = 120;
        let last = { x: p.x, y: p.y };
        for (let step = 8; step <= dist; step += 8) {
          const x = p.x + Math.cos(aim) * step;
          const y = p.y + Math.sin(aim) * step;
          if (this.solidAt(Math.floor(x / TILE), Math.floor(y / TILE))) break;
          last = { x, y };
          this.zones.push({ id: 'dash' + Math.random().toString(36).slice(2, 6), x, y, r: 16, t: 3.5, heal: 0, root: 0, team: p.team, owner: p.id, dmg: 0, slow: 0.45, sprite: this.add.image(x, y, 'light_soft').setDepth(2).setTint(0xb06bff).setAlpha(0.45).setScale(0.35 * WORLD_ART_SCALE), tick: 0 });
        }
        p.sprite.setPosition(last.x, last.y);
        p.invuln = Math.max(p.invuln, 0.2);
        break;
      }
      default: {
        // Legacy school fallback if items still use old magic.
        if (d.school) {
          sfx.play(d.sfx || 'cast_charge');
          this.spawnProjectile({ x: ox, y: oy, angle: aim, speed: 300, range: ms.range || 200, dmg: dmg || 16, element: d.element || 'arcane', isBullet: false, ap: 0.2, knock: 30, owner: p.id, team: p.team, texture: 'fireball', radius: 4 });
        }
        break;
      }
    }
  },

  raiseWall(cells, ttl, fromNet = false) {
    for (const [tx, ty] of cells) {
      const key = ty * this.level.w + tx;
      if (this.tempSolid.has(key)) continue;
      const sprite = this.physics.add.staticImage(tx * TILE + 8, ty * TILE + 8, 'stone_wall').setDepth(ty * TILE + 8);
      applyRectHitbox(sprite, 16, 14, 0, 1);
      this.tempSolid.set(key, { until: this.time_ + ttl, sprite, collider: null });
      this.fx.particles(tx * TILE + 8, ty * TILE + 8, { count: 6, color: 0xc9a062, speed: 40, life: 300 });
    }
    this.refreshWallColliders();
    if (!fromNet && this.isAuthority) this.ev('wall', { cells, ttl });
  },

  refreshWallColliders() {
    if (this.wallGroup) this.wallGroup.clear(false, false);
    else {
      this.wallGroup = this.physics.add.staticGroup();
      this.physics.add.collider(this.me.sprite, this.wallGroup);
      this.physics.add.collider(this.enemyGroup, this.wallGroup);
    }
    for (const w of this.tempSolid.values()) this.wallGroup.add(w.sprite);
  },

  addZone(zone, fromNet = false) {
    const sprite = this.add.image(zone.x, zone.y, 'thorn_zone').setDepth(2).setScale((zone.r * 2) / (24 * 4)).setAlpha(0.8);
    this.zones.push({ ...zone, sprite, tick: 0 });
    if (!fromNet && this.isAuthority) this.ev('zone', { zone });
  },

  addBurn(x, y, owner, fromNet = false) {
    const sprite = this.add.sprite(x, y, 'burn').setDepth(2).play('burn_anim');
    this.burns.push({ x, y, owner, t: 3, sprite, tick: 0 });
    if (!fromNet && this.isAuthority) this.ev('burn', { x, y, owner });
  },

  addTrap(x, y, owner, fromNet = false) {
    const id = 'tr' + this.spawnCounter++;
    const sprite = this.add.image(x, y, 'trap').setDepth(2);
    this.traps.push({ id, x, y, owner, sprite });
    if (!fromNet && this.isAuthority) this.ev('trap', { x, y, owner });
  },

  placeTrap(p, item) {
    this.req('trap', { x: p.x, y: p.y, owner: p.id }, () => this.addTrap(p.x, p.y, p.id));
    item.charges = (item.charges ?? 3) - 1;
    if (item.charges <= 0) p.inv.removeUid(item.uid);
    sfx.play('lock');
  },

  addLight(x, y, r, ttl, fromNet = false) {
    this.lights.push({ x, y, r, until: this.time_ + ttl });
    if (!fromNet && this.isAuthority && ttl > 1) this.ev('light', { x, y, r, ttl });
  },

  throwItem(p, kind) {
    const dist = Math.min(120, Math.hypot(p.aimPointX - p.x, p.aimPointY - p.y) || 80);
    const tx = p.x + Math.cos(p.aim) * dist;
    const ty = p.y + Math.sin(p.aim) * dist;
    // Use the item's inventory/loot icon as a baked standalone texture (never icons-sheet frame names alone).
    const tex = throwFlightTexture(kind);
    if (!tex || !this.textures.exists(tex) || this.textures.get(tex)?.key === '__MISSING') {
      console.error(`[throw] missing flight texture for kind="${kind}" key="${tex}"`);
      return;
    }
    const img = this.add.image(p.x, p.y, tex).setDepth(3000).setScale(0.9 * WORLD_ART_SCALE);
    const shadow = this.add.image(p.x, p.y + 5, 'shadow').setDepth(2999).setAlpha(0.45).setScale(0.7 * WORLD_ART_SCALE, 0.35 * WORLD_ART_SCALE);
    sfx.play('launcher', { vol: 0.4 });
    this.tweens.add({
      targets: img, x: tx, y: ty, angle: 360, duration: 450, ease: 'Quad.easeOut',
      onUpdate: (tw) => {
        const s = (0.9 + Math.sin(tw.progress * Math.PI) * 0.7) * WORLD_ART_SCALE;
        img.setScale(s);
        shadow.setPosition(img.x, img.y + 5);
        shadow.setScale(s * 0.75, s * 0.35);
        shadow.setAlpha(0.5 * (1 - tw.progress * 0.35));
      },
      onComplete: () => {
        img.destroy();
        shadow.destroy();
        if (kind === 'frag') this.explode(tx, ty, 46, 90, p.id, 'physical');
        else if (kind === 'flare') {
          const fl = this.add.image(tx, ty, 'flare').setDepth(ty);
          this.time.delayedCall(20000, () => fl.destroy());
          if (!this.flareReveals) this.flareReveals = [];
          this.flareReveals.push({ x: tx, y: ty, r: 120, until: this.time_ + 20 });
          this.req('light', { x: tx, y: ty, r: 90, ttl: 20 }, () => this.addLight(tx, ty, 90, 20));
          this.noise(tx, ty, 220);
        } else if (kind === 'smoke') {
          this.req('smoke', { x: tx, y: ty, ttl: 10 }, () => { this.smoke(tx, ty, 10); this.ev('smoke', { x: tx, y: ty, ttl: 10 }); });
        } else if (kind === 'stun') {
          this.fx.explosion(tx, ty, 36);
          sfx.play('explode', { vol: 0.35 });
          this.lights.push({ x: tx, y: ty, r: 50, until: this.time_ + 0.2 });
          for (const e of this.enemies.values()) {
            if (e.dead) continue;
            if (Math.hypot(e.x - tx, e.y - ty) > 65 + e.def.size / 2) continue;
            this.damageEnemy(e, { amount: 1, element: 'lightning', isBullet: false, ap: 1, knock: 10, angle: Math.atan2(e.y - ty, e.x - tx), from: p.id, stun: 1.5 });
          }
          this.noise(tx, ty, 160);
        } else if (kind === 'incendiary') {
          this.fx.explosion(tx, ty, 40);
          sfx.play('explode', { vol: 0.4 });
          for (const [ox, oy] of [[0, 0], [18, 0], [-18, 0], [0, 18], [0, -18]]) {
            this.req('burn', { x: tx + ox, y: ty + oy, owner: p.id }, () => this.addBurn(tx + ox, ty + oy, p.id));
          }
          this.noise(tx, ty, 200);
        }
      },
    });
  },

  smoke(x, y, ttl) {
    const tx = Math.floor(x / TILE);
    const ty = Math.floor(y / TILE);
    const until = this.time_ + ttl;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) this.tempSight.set((ty + dy) * this.level.w + tx + dx, until);
    for (let i = 0; i < 9; i++) {
      const s = this.add.image(x + (Math.random() - 0.5) * 36, y + (Math.random() - 0.5) * 36, 'light_soft').setDepth(3000).setTint(0x9fa7b3).setAlpha(0.8).setScale(0.6 * WORLD_ART_SCALE);
      this.tweens.add({ targets: s, alpha: 0, scale: 1.1, duration: ttl * 1000, onComplete: () => s.destroy() });
    }
  },

  telegraphLine(x, y, a, len, t, fromNet = false) {
    const g = this.add.graphics().setDepth(1);
    g.lineStyle(14, 0xff4040, 0.25);
    g.lineBetween(x, y, x + Math.cos(a) * len, y + Math.sin(a) * len);
    this.tweens.add({ targets: g, alpha: 0, duration: t * 1000, onComplete: () => g.destroy() });
    if (!fromNet && this.isAuthority) this.ev('telegraph', { kind: 'line', line: 1, x, y, a, len, t });
  },

  telegraphCircle(x, y, r, t, fromNet = false) {
    const g = this.add.graphics().setDepth(1);
    g.fillStyle(0xff4040, 0.25);
    g.fillCircle(x, y, r);
    g.lineStyle(1, 0xff6060, 0.8);
    g.strokeCircle(x, y, r);
    this.tweens.add({ targets: g, alpha: 0.2, duration: t * 1000, onComplete: () => g.destroy() });
    if (!fromNet && this.isAuthority) this.ev('telegraph', { kind: 'circle', line: 0, x, y, r, t });
  },

  telegraphCone(x, y, angle, spread, range, dur, fromNet = false) {
    const g = this.add.graphics().setDepth(1);
    const half = (spread || 0.7) / 2;
    const startA = angle - half;
    const endA = angle + half;
    g.fillStyle(0xff4040, 0.24);
    g.beginPath();
    g.moveTo(x, y);
    g.arc(x, y, range, startA, endA, false);
    g.closePath();
    g.fillPath();
    g.lineStyle(1.5, 0xff6b52, 0.85);
    g.lineBetween(x, y, x + Math.cos(startA) * range, y + Math.sin(startA) * range);
    g.lineBetween(x, y, x + Math.cos(endA) * range, y + Math.sin(endA) * range);
    g.beginPath();
    g.arc(x, y, range, startA, endA, false);
    g.strokePath();
    this.tweens.add({ targets: g, alpha: 0.15, duration: Math.max(80, (dur || 0.5) * 1000), onComplete: () => g.destroy() });
    if (!fromNet && this.isAuthority) this.ev('telegraph', { kind: 'cone', x, y, a: angle, sp: spread, r: range, t: dur });
  },

  telegraphRing(x, y, innerR, outerR, dur, fromNet = false) {
    const g = this.add.graphics().setDepth(1);
    const ir = Math.max(0, innerR || 0);
    const or = Math.max(ir + 2, outerR || 40);
    const midR = (ir + or) / 2;
    const thickness = Math.max(2, or - ir);
    g.lineStyle(thickness, 0xff4848, 0.24);
    g.strokeCircle(x, y, midR);
    g.lineStyle(1.5, 0xff7058, 0.85);
    g.strokeCircle(x, y, or);
    if (ir > 2) g.strokeCircle(x, y, ir);
    g.setAlpha(0.85);
    this.tweens.add({
      targets: g,
      alpha: 0.2,
      duration: Math.max(80, (dur || 0.5) * 1000),
      onComplete: () => g.destroy(),
    });
    if (!fromNet && this.isAuthority) this.ev('telegraph', { kind: 'ring', x, y, ir, or, t: dur });
  },

  onBossPhaseChange(boss, phase, fromNet = false) {
    const name = boss?.def?.name || boss?.name || 'Boss';
    const p = Math.max(1, Math.min(3, phase | 0));
    const phaseLabel = isArchonBossType(boss?.type) ? archonPhaseName(p) : `Phase ${p}`;
    this.hud?.message?.(`${name} enters ${phaseLabel}!`, 'big red');
    this.hud?.log?.(`${name} enters ${phaseLabel}!`);
    if (save.data?.settings?.shake) this.fx.shake(0.012, 260);
    sfx.play('roar', { vol: 0.75 });
    music.setBossPhase(p);
    if (!fromNet && this.isAuthority) {
      if (isArchonBossType(boss?.type) && this.archonArena) {
        this.ev('bossPhase', archonPhaseNetPayload(boss, this.archonArena));
      } else {
        this.ev('bossPhase', { id: boss?.id || null, name, phase: p });
      }
    }
  },

  /** Host: apply Archon arena transform + spawn phase adds/conduits. */
  onArchonPhaseEnter(boss, phase, arena) {
    if (!this.isAuthority || !arena) return;
    this._archonArenaApi = { archonBodyDamageMul };
    if (phase === 2) {
      this.spawnArchonConduits?.(arena);
      this.spawnArchonAdds?.(3);
      this.hud?.message?.('Shield Conduits rise — break them!', 'big');
    } else if (phase === 3) {
      this.clearArchonConduits?.();
      this.applyArchonSafeRing?.(arena.safeRingRadius);
      this.hud?.message?.('The Citadel fractures — stay on the core!', 'big red');
    }
  },

  handleArchonArenaEvent(boss, ev, arena) {
    if (!ev || !this.isAuthority) return;
    if (ev.kind === 'spawnAdds') this.spawnArchonAdds?.(ev.count || 2);
    if (ev.kind === 'safeRingShrink') this.applyArchonSafeRing?.(ev.radius);
    if (ev.kind === 'fissureTick') this.applyArchonFissureTick?.(ev.dmg || 6);
    if (ev.kind === 'transitionEnd') {
      // Re-broadcast settled arena state for late joiners mid-transition.
      if (boss) this.ev('bossPhase', archonPhaseNetPayload(boss, arena));
    }
  },

  spawnArchonAdds(count = 2) {
    if (!this.isAuthority || !this.boss) return;
    const type = 'rift_sentinel';
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const c = this.randomNearbyFloor?.(
        this.boss.x + Math.cos(a) * 40,
        this.boss.y + Math.sin(a) * 40,
        3,
      );
      if (c) this.spawnEnemy?.(type, c[0] * TILE + 8, c[1] * TILE + 8);
    }
  },

  spawnArchonConduits(arena) {
    if (!arena?.conduits?.length) return;
    this.archonConduitEnemies = this.archonConduitEnemies || new Map();
    for (const c of arena.conduits) {
      if (c.dead) continue;
      const wx = c.tx * TILE + 8;
      const wy = c.ty * TILE + 8;
      const id = c.id;
      if (this.archonConduitEnemies.has(id)) continue;
      // Stationary turret-like props using golem body as stand-in (no AI attack).
      const e = this.spawnEnemy?.('golem', wx, wy);
      if (!e) continue;
      e.archonConduitId = id;
      e.isArchonConduit = true;
      e.maxHp = ARCHON_CONDUIT_HP;
      e.hp = ARCHON_CONDUIT_HP;
      e.def = { ...e.def, speed: 0, dmg: 0, atkRate: 99, see: 0 };
      e.dmg = 0;
      e.xp = 40;
      e.sprite?.body?.setVelocity?.(0, 0);
      this.archonConduitEnemies.set(id, e.id);
    }
  },

  clearArchonConduits() {
    if (!this.archonConduitEnemies) return;
    for (const eid of this.archonConduitEnemies.values()) {
      const e = this.enemies?.get?.(eid);
      if (e && !e.dead) {
        e.dead = true;
        e.sprite?.destroy?.();
        this.enemies.delete(eid);
      }
    }
    this.archonConduitEnemies.clear();
  },

  applyArchonSafeRing(radiusTiles) {
    if (!this.level || !this.archonArena?.arena) return;
    const { cx, cy } = this.archonArena.arena;
    const half = Math.floor((radiusTiles || 9) / 2);
    this.archonSafeHalf = half;
    // Mark void outside safe ring (visual + hazard handled in fissure/safe tick).
    this.archonVoidTiles = this.archonVoidTiles || new Set();
    this.archonVoidTiles.clear();
    const arenaHalf = Math.floor((this.archonArena.arena.size || 19) / 2);
    for (let dy = -arenaHalf; dy <= arenaHalf; dy++) {
      for (let dx = -arenaHalf; dx <= arenaHalf; dx++) {
        if (Math.abs(dx) <= half && Math.abs(dy) <= half) continue;
        const tx = cx + dx;
        const ty = cy + dy;
        this.archonVoidTiles.add(`${tx},${ty}`);
      }
    }
  },

  applyArchonFissureTick(dmg) {
    if (!this.archonArena?.arena) return;
    const { cx, cy } = this.archonArena.arena;
    // Two void fissures split the arena (horizontal + vertical strips through center).
    for (const p of this.livePlayers?.() || []) {
      const tx = Math.floor(p.x / TILE);
      const ty = Math.floor(p.y / TILE);
      const onFissure = tx === cx || ty === cy;
      const onVoid = this.archonVoidTiles?.has?.(`${tx},${ty}`);
      if (onFissure || onVoid) {
        this.hurtPlayer?.(p, dmg * (this.dmgScale || 1), { element: 'void', source: 'archon_fissure' });
      }
    }
  },

  /** Called from killEnemy when an Archon conduit dies. */
  notifyArchonConduitKilled(e) {
    if (!e?.isArchonConduit || !this.archonArena) return;
    const res = onArchonConduitBroken(this.archonArena, e.archonConduitId);
    if (res.spawnedAdds) this.spawnArchonAdds?.(res.spawnedAdds);
    if (this.archonArena.conduitsAlive <= 0) {
      this.hud?.message?.('Archon shield shattered!', 'big');
    } else {
      this.hud?.message?.('Conduit destroyed — shield flickers!', '');
    }
    if (this.isAuthority && this.boss) {
      this.ev('bossPhase', archonPhaseNetPayload(this.boss, this.archonArena));
    }
  },
};

// Eager bind for client prediction in damageEnemy.

function enemyDefFreeze(e) {
  return e.isBoss ? 8 : e.def.hp > 150 ? 6 : 4;
}
function magicStatsShatter(e) {
  return e.isBoss ? 90 : 45;
}
