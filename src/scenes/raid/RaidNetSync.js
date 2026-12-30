// @ts-check
import {
  TIERS, resolveRaidMods, computeScore, rankFor, finalRewardMul, tierIndex,
  maxUnlockedTier, formatRaidModsLabel,
} from '../../data/raidModifiers.js';
import { setBlueprintChanceMul, setHealDropMul } from '../../systems/loot.js';
import { GAME_WIDTH, GAME_HEIGHT, TILE, TIER_COLORS, DEBUG, EDITOR } from '../../config.js';
import { generateLevel, T, isSolid, blocksSight } from '../../gen/cave.js';
import { generateTrainingLevel } from '../../gen/training.js';
import { TILE_IDX } from '../../gen/textures.js';
import { Vision } from '../../systems/vision.js';
import { Effects } from '../../systems/effects.js';
import { Rng, hashString } from '../../systems/rng.js';
import { save } from '../../systems/save.js';
import { recordRaidQuestEvents } from '../../systems/questTracker.js';
import { sfx } from '../../systems/sfx.js';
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
import { peerIdForCode } from '../../net/net.js';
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
import { handleRaidEventNetMessage } from './raidEventNetHandlers.js';
import {
  PROP_SOLID, PROP_LIGHT, CONT_TEX, SEAL_GLYPHS, QUICK_CONT, FAMILY_TYPES,
} from './constants.js';
import {
  applyMendingHotToTarget, MENDING_PULSE_RADIUS,
} from '../../systems/armorHooks.js';
import { applyArchonArenaSnap, createArchonArenaState } from './RaidBossArena.js';
import { music } from '../../systems/music.js';

/** Extracted from RaidScene — methods keep `this` as the Phaser scene. */
export const RaidNetSync = {
  _archonSnapApi: { applyArchonArenaSnap, createArchonArenaState },

  applyRosterNames(roster) {
    if (!roster?.length) return;
    for (const r of roster) {
      if (r.id === this.myId) {
        if (this.me) this.me.name = r.name;
        continue;
      }
      const rp = this.remote.get(r.id);
      if (rp && r.name && rp.name !== r.name) rp.setName(r.name);
    }
    // Keep cfg roster in sync for any mid-raid consumers.
    if (this.roster) {
      for (const r of roster) {
        const slot = this.roster.find((x) => x.id === r.id);
        if (slot) slot.name = r.name;
      }
    }
  },

  buildNet() {
    const net = this.net;
    if (!net) return;
    const on = (t, fn) => this.netHandlers.push(net.on(t, fn));
    on('roster', (roster) => {
      this.applyRosterNames(roster);
      // Belt-and-suspenders if a `left` packet was missed mid-raid.
      if (!this._migratingHost) this.reconcileRemotesAgainstRoster(roster, { killMissing: true });
    });
    on('name', (m) => {
      if (!m?.id) return;
      if (m.id === this.myId) {
        if (this.me) this.me.name = m.name;
        return;
      }
      const rp = this.remote.get(m.id);
      if (rp) rp.setName(m.name);
    });
    on('ps', (m, from) => {
      const rp = this.remote.get(from);
      if (!rp) return;
      rp.apply(m);
      if (this.isAuthority) net.broadcast({ ...m, from }, from);
    });
    on('fire', (m, from) => {
      this.visualFire(m);
      if (this.isAuthority) net.broadcast({ ...m, from }, from);
    });
    on('noise', (m, from) => {
      if (this.isAuthority) {
        this.noise(m.x, m.y, m.r, m.q, true);
        net.broadcast({ ...m, from }, from);
      } else this.noiseVisual(m.x, m.y, m.r, 0xffffff, m.q ? 250 : 500);
    });
    on('hit', (m, from) => {
      if (!this.isAuthority) return;
      const e = this.enemies.get(m.id);
      if (e && !e.dead) this.damageEnemy(e, { ...m, from });
    });
    on('pvp', (m, from) => {
      if (m.to === this.myId) {
        const attackerId = m.from || from;
        const attacker = attackerId === this.myId ? this.me : this.remote.get(attackerId);
        const name = (m.name || attacker?.name || this.net?.roster?.find?.((r) => r.id === attackerId)?.name || 'Rival');
        this.me.takeDamage(m.dmg, { element: m.el, kx: m.kx, ky: m.ky, source: name });
      } else if (this.isAuthority) net.sendTo(m.to, { ...m, from });
    });
    on('dmg', (m) => {
      this.me.takeDamage(m.amount, { element: m.element, kx: m.kx, ky: m.ky, source: m.source || 'enemy', root: m.root });
    });
    on('deepDescend', (m) => {
      if (this.isAuthority) return;
      this.applyDeepDescendNet?.(m);
    });
    on('deepExtract', (m) => {
      if (this.isAuthority) return;
      if (this.me && !this.me.dead && !this.me.extracted) this.extractLocal(m.type);
    });
    on('kill', (m) => this.creditKill(m.type, m.xp, true));
    on('lootXp', (m) => this.creditLootXp(m.xp));
    on('open', (m, from) => {
      if (!this.isAuthority) return;
      const c = this.containers.get(m.id);
      if (!c || c.sealed || (c.vineLocked && !c.vinesCut)) return;
      const rp = this.remote.get(from);
      this.openContainer(m.id, from, rp?.luck || 0);
    });
    on('take', (m, from) => {
      if (!this.isAuthority) return;
      this.grantPickup(m.id, from);
    });
    on('drop', (m, from) => {
      if (!this.isAuthority) return;
      this.spawnPickup({ x: m.x, y: m.y, item: m.item });
    });
    on('interact', (m, from) => {
      if (!this.isAuthority) return;
      if (m.kind === 'door') this.openDoor(m.id, from);
      else if (m.kind === 'generator') this.startGenerator();
      else if (m.kind === 'extract') this.activateExtract(m.id, from);
      else if (m.kind === 'breach') this.breachTick(m.id, m.amount, m.x, m.y);
      else if (m.kind === 'quest') this.runQuestEvent(m.event, from);
      else if (m.kind === 'cutVines') this.cutContainerVines(m.id, true);
      else if (m.kind === 'altar') this.offerAtAltar(from, m.sellValue | 0);
      else if (m.kind === 'wall') this.raiseWall(m.cells, m.ttl);
      else if (m.kind === 'zone') this.addZone(m.zone);
      else if (m.kind === 'burn') this.addBurn(m.x, m.y, m.owner);
      else if (m.kind === 'trap') this.addTrap(m.x, m.y, m.owner);
      else if (m.kind === 'coverHit') this.hitCover(m.id, m.amount, from);
      else if (m.kind === 'propExplode') this.explodeProp(m.id, from);
      else if (m.kind === 'shortcutOpen') this.openShortcut(m.id);
      else if (m.kind === 'trapTrigger') this.triggerBiomeTrap(m.id);
      else if (m.kind === 'reviving') {
        if (m.to === this.myId) this.beingRevivedUntil = this.time_ + 0.6;
        else this.net.sendTo(m.to, { t: 'reviving', by: from });
      }
      else if (m.kind === 'revive') {
        // sendTo(self) is a no-op (no PeerJS self-conn); apply locally when host is the target.
        if (m.to === this.myId) this.reviveLocal();
        else this.net.sendTo(m.to, { t: 'revived', by: from });
      }
      else if (m.kind === 'explode') {
        this.explode(m.x, m.y, m.r, m.dmg, from, m.el, true);
        this.noise(m.x, m.y, 340, false, true);
        this.bc({ t: 'ev', k: 'explode', x: m.x, y: m.y, r: m.r, dmg: m.dmg, from, el: m.el }, from);
      } else if (m.kind === 'lightning') {
        this.fx.lightning(m.pts);
        this.bc({ t: 'ev', k: 'lightning', pts: m.pts }, from);
      } else if (m.kind === 'smoke') this.smoke(m.x, m.y, m.ttl);
      else if (m.kind === 'light') this.addLight(m.x, m.y, m.r, m.ttl);
      else if (m.kind === 'alert') this.noise(m.x, m.y, m.r);
    });
    on('reviving', () => { this.beingRevivedUntil = this.time_ + 0.6; });
    on('revived', (m) => this.reviveLocal());
    on('mending', (m) => {
      if (!this.me || this.me.dead) return;
      // Recipient ICD prevents double-fire / multi-healer stacking.
      const r = applyMendingHotToTarget(this.me, m.hp || this.me.stats.hp);
      if (r.applied && m.x != null && m.y != null) {
        this.fx?.ring?.(m.x, m.y, MENDING_PULSE_RADIUS, 0x6be0a0, 360, 0.7);
      }
    });
    on('died', (m, from) => {
      if (!this.isAuthority) return;
      for (const it of m.items) this.spawnPickup({ x: m.x + (Math.random() - 0.5) * 24, y: m.y + (Math.random() - 0.5) * 24, item: it });
      if (m.credits > 0) this.spawnPickup({ x: m.x, y: m.y, credits: m.credits });
      const rp = this.findRemote(from, m.joinSeq);
      const name = rp?.name || m.name || 'A crawler';
      // Mark dead with FX before logging so late ps cannot leave a standing ghost.
      this.markRemoteDead(from, {
        joinSeq: m.joinSeq ?? rp?.joinSeq,
        x: m.x,
        y: m.y,
        name,
        log: false,
        lostConn: false,
      });
      this.hud.log(`${name} died`);
      net.broadcast({
        t: 'ev',
        k: 'playerGone',
        id: from,
        joinSeq: m.joinSeq ?? rp?.joinSeq ?? null,
        x: m.x,
        y: m.y,
        name,
        cause: 'died',
        fromDeathMsg: true,
      }, from);
      net.broadcast({ t: 'ev', k: 'log', text: `${name} died` }, from);
    });
    on('projHit', (m) => {
      const p = this.projectiles.find((x) => x.netId === m.id);
      if (p) p.kill();
    });
    on('snap', (m) => {
      if (this.isAuthority) return;
      for (const s of m.e) {
        const e = this.enemies.get(s[0]);
        if (e && !e.dead) {
          const flags = s[5] | 0;
          e.netApply(s[1], s[2], s[3], s[4], (flags & 1) ? 'attack' : 'idle', s[6], s[7], s[8]);
          e.applyNetFlags?.(flags);
        }
      }
      this.time_ = m.time;
    });
    on('ev', (m) => this.onEvent(m));
    on('left', (m) => this.onRemoteLeft(m));
    on('hostLost', () => {
      if (this.finished || this._migratingHost) return;
      this.markDepartingHostDead();
      this.beginHostMigration({ deliberate: false });
    });
    on('hostHandOff', (m) => {
      if (this.finished) return;
      // Deliberate leave strips the old host from the handoff roster; transfer keeps them.
      this.reconcileRemotesAgainstRoster(m.roster || [], { killMissing: true });
      this.beginHostMigration({ deliberate: true, handOff: m });
    });
    on('worldSnap', (m) => {
      this.lastWorldSnap = m;
      this.lastWorldSnapAt = this.time_;
    });
    on('raidEvent', (m, from) => {
      handleRaidEventNetMessage(this, m, from);
    });
    on('raidEventClaim', (m, from) => {
      handleRaidEventNetMessage(this, m, from);
    });
    on('raidEventTrade', (m, from) => {
      handleRaidEventNetMessage(this, m, from);
    });
    on('raidEventResult', (m, from) => {
      handleRaidEventNetMessage(this, m, from);
    });
    on('raidEventAck', (m, from) => {
      handleRaidEventNetMessage(this, m, from);
    });
    on('raidEventTxStatus', (m, from) => {
      handleRaidEventNetMessage(this, m, from);
    });
    on('raidEventLedgerReq', (m, from) => {
      handleRaidEventNetMessage(this, m, from);
    });
    on('raidEventLedger', (m, from) => {
      handleRaidEventNetMessage(this, m, from);
    });
    on('becameHost', () => {
      this.isAuthority = true;
      if (this.lastWorldSnap) {
        try { applyWorldSnapshot(this, this.lastWorldSnap); } catch (e) { console.warn('snap apply', e); }
      }
      if (this.raidEvent) {
        this.rebuildRaidEventPlayerUsedFromTrades?.();
        this.resendUnappliedRaidEventResults?.();
        this.beginRaidEventLedgerMerge?.();
        this.net?.broadcast?.({ t: 'raidEventLedgerReq' });
      }
      toast(`You are now the host`);
    });
    on('lobby', () => {
      // Result / party UI listens via stash; raid ignores.
    });
  },

  onEvent(m) {
    switch (m.k) {
      case 'spawn': if (!this.enemies.has(m.id)) this.addEnemy({ id: m.id, type: m.type, x: m.x, y: m.y, isElite: !!(m.isElite || m.elite) }); break;
      case 'eproj': {
        const target = m.o.targetId === this.myId ? this.me : this.remote.get(m.o.targetId);
        this.spawnProjectile({
          ...m.o,
          enemyOwned: true,
          owner: 'enemy',
          source: m.o.source || 'enemy',
          isBullet: true,
          targetPlayer: target,
          netId: m.id,
        });
        break;
      }
      case 'smoke': this.smoke(m.x, m.y, m.ttl); break;
      case 'die': { const e = this.enemies.get(m.id); if (e && !e.dead) this.killEnemyVisual(e, m.from, m.el); break; }
      case 'ehit': { const e = this.enemies.get(m.id); if (e && !e.dead) this.enemyHitVisual(e, m.amount, m.mult, m.crit, m.angle, m.el, m.imm); break; }
      case 'opened': this.markOpened(m.id); break;
      case 'pickup': this.spawnPickup(m.p, true); break;
      case 'taken': this.applyTaken(m.id, m.by); break;
      case 'door': this.openDoor(m.id, m.by, true); break;
      case 'generator': this.startGenerator(true); break;
      case 'extract': this.applyExtractState(m); break;
      case 'extractDone': this.extractDone(m.id, true); break;
      case 'extractReset': this.resetExtract(m.id, true); break;
      case 'hatchClose': this.closeHatch(m.id, true); break;
      case 'quest': applyQuestSnapshot(this.quest, m.snap); this.onQuestVisualsFromSnap(); break;
      case 'questCont': this.spawnQuestContainer(m.c, true); break;
      case 'altarUsed': this.altarUsed = true; break;
      case 'vinesCut': this.cutContainerVines(m.id, true); break;
      case 'breach': { const b = this.breaches.get(m.id); if (b) { b.progress = m.progress; } if (m.x != null) this.breachFeedback(m.x, m.y); break; }
      case 'breached': this.breachRoom(m.id, true); break;
      case 'portal': this.openPortal(m.id, m.tx, m.ty, m.ttl, true); break;
      case 'portalGone': this.closePortal(m.id, true); break;
      case 'hazard': this.setHazard(m.level, true); break;
      case 'cavein': this.cavein(m.x, m.y, true); break;
      case 'wall': this.raiseWall(m.cells, m.ttl, true); break;
      case 'zone': this.addZone(m.zone, true); break;
      case 'burn': this.addBurn(m.x, m.y, m.owner, true); break;
      case 'trap': this.addTrap(m.x, m.y, m.owner, true); break;
      case 'trapGone': { const t = this.traps.find((x) => x.id === m.id); if (t) { t.sprite.destroy(); this.traps.splice(this.traps.indexOf(t), 1); } break; }
      case 'coverHit': this.applyCoverHit?.(m); break;
      case 'coverBreak': this.applyCoverBreak?.(m); break;
      case 'propExplode': this.applyPropExplode?.(m); break;
      case 'trapTrigger': this.applyTrapTrigger?.(m); break;
      case 'shortcutOpen': this.applyShortcutOpen?.(m); break;
      case 'hazardPulse': this.applyHazardPulse?.(m); break;
      case 'light': this.addLight(m.x, m.y, m.r, m.ttl, true); break;
      case 'telegraph': {
        const k = m.kind || (m.line ? 'line' : 'circle');
        if (k === 'line') this.telegraphLine(m.x, m.y, m.a, m.len, m.t, true);
        else if (k === 'cone') this.telegraphCone(m.x, m.y, m.a, m.sp, m.r, m.t, true);
        else if (k === 'ring') this.telegraphRing(m.x, m.y, m.ir, m.or, m.t, true);
        else this.telegraphCircle(m.x, m.y, m.r, m.t, true);
        break;
      }
      case 'bossDefeat':
        this.awardBossTrophy?.(m);
        break;
      case 'bossPhase': {
        const b = (m.id && this.enemies.get(m.id)) || this.boss;
        if (b) b.bossPhase = m.phase;
        music.setBossPhase(m.phase || 1);
        if (m.arena || m.conduits || m.safeRingRadius != null) {
          const { applyArchonArenaSnap, createArchonArenaState } = this._archonSnapApi
            || {};
          if (applyArchonArenaSnap) {
            this.archonArena = applyArchonArenaSnap(this.archonArena || createArchonArenaState({
              cx: m.arena?.cx, cy: m.arena?.cy,
            }), {
              phase: m.phase,
              transitioning: !!m.transitioning,
              arena: m.arena,
              conduits: m.conduits,
              safeRingRadius: m.safeRingRadius,
              anchorIndex: m.anchorIndex,
            });
            if (m.safeRingRadius != null) this.applyArchonSafeRing?.(m.safeRingRadius);
          }
        }
        this.onBossPhaseChange(b || { def: { name: m.name || 'Boss' }, type: b?.type }, m.phase, true);
        break;
      }
      case 'explode': this.explode(m.x, m.y, m.r, m.dmg, m.from, m.el, true); break;
      case 'lightning': this.fx.lightning(m.pts); break;
      case 'log': this.hud.log(m.text); break;
      case 'msg': this.hud.message(m.text, m.cls || ''); break;
      case 'playerGone': this.onRemotePlayerGone(m); break;
      case 'end': this.hud.message('THE DARK CLOSES IN', 'big red'); if (!this.me.dead && !this.me.extracted) this.onLocalDeath('lost to the dark'); break;
      default: break;
    }
  },

  findRemote(id, joinSeq = null) {
    if (id != null && this.remote.has(id)) return this.remote.get(id);
    if (joinSeq != null) {
      for (const rp of this.remote.values()) {
        if (rp.joinSeq === joinSeq) return rp;
      }
    }
    return null;
  }

  /**
   * Consistent mid-raid remote death: hide live sprite/nametag, play death FX,
   * and keep the tombstone so spectate / AI stop treating them as alive.
   * Idempotent — already dead or extracted remotes are left alone.
   */,

  markRemoteDead(id, opts = {}) {
    const {
      joinSeq = null,
      x = null,
      y = null,
      name = null,
      playFx = true,
      log = true,
      lostConn = true,
    } = opts;
    const rp = this.findRemote(id, joinSeq);
    if (!rp) return null;
    if (rp.extracted) return rp;
    const alreadyDead = !!rp.dead;
    if (x != null && Number.isFinite(x)) { rp.x = x; rp.tx = x; }
    if (y != null && Number.isFinite(y)) { rp.y = y; rp.ty = y; }
    rp.dead = true;
    rp.downed = false;
    rp.hp = 0;
    rp.lostConn = rp.lostConn || !!lostConn;
    if (playFx && !rp._deathFxPlayed) {
      rp._deathFxPlayed = true;
      sfx.play('death', { vol: 0.6 });
      this.fx.blood(rp.x, rp.y, 0x8c1f2e);
    }
    rp.setVisible(false);
    if (this.interactHold > 0) this.interactHold = 0;
    if (log && !alreadyDead) {
      const n = name || rp.name || 'A crawler';
      this.hud.log(`${n} died`);
    }
    if (!alreadyDead) this.checkSpectateRaidEnd();
    return rp;
  },

  onRemoteLeft(m) {
    const rp = this.findRemote(m?.id, m?.joinSeq);
    if (!rp || rp.extracted || rp.dead) return;
    const name = m?.name || rp.name || 'A crawler';
    this.markRemoteDead(m.id, {
      joinSeq: m?.joinSeq ?? rp.joinSeq,
      name,
      lostConn: true,
    });
    // Authority re-broadcasts a reliable death event so guests who miss `left`
    // still get the same FX / state (and host already applied locally).
    if (this.isAuthority && this.net) {
      this.net.broadcast({
        t: 'ev',
        k: 'playerGone',
        id: m.id,
        joinSeq: m?.joinSeq ?? rp.joinSeq ?? null,
        x: rp.x,
        y: rp.y,
        name,
        cause: 'left',
      });
    }
  },

  onRemotePlayerGone(m) {
    if (!m) return;
    // Host already applied via died/left; guests (and any peer that missed left) apply here.
    // Death-message path also broadcasts a separate `log` ev — skip duplicate feed lines.
    this.markRemoteDead(m.id, {
      joinSeq: m.joinSeq,
      x: m.x,
      y: m.y,
      name: m.name,
      log: !m.fromDeathMsg,
      lostConn: m.cause === 'left',
    });
  },

  markDepartingHostDead() {
    const roster = this.net?.roster || this.roster || [];
    const host = roster.find((r) => r.host && r.id !== this.myId);
    if (!host) return;
    this.markRemoteDead(host.id, { joinSeq: host.joinSeq, name: host.name, lostConn: true });
  }

  /** Kill remotes whose joinSeq/id is no longer in the live roster (mid-raid leave). */,

  reconcileRemotesAgainstRoster(roster, { killMissing = false } = {}) {
    if (!killMissing || !roster) return;
    const liveIds = new Set(roster.map((r) => r.id));
    const liveSeqs = new Set(roster.map((r) => r.joinSeq).filter((s) => s != null));
    for (const [id, rp] of this.remote) {
      if (rp.dead || rp.extracted) continue;
      const inRoster = liveIds.has(id) || (rp.joinSeq != null && liveSeqs.has(rp.joinSeq));
      if (!inRoster) {
        this.markRemoteDead(id, { joinSeq: rp.joinSeq, name: rp.name, lostConn: true });
      }
    }
  }

  /** After peer-id remap from host migration, re-key remotes by joinSeq. */,

  remapRemotesToRoster(roster) {
    if (!roster?.length) return;
    const bySeq = new Map();
    for (const rp of this.remote.values()) {
      if (rp.joinSeq != null) bySeq.set(rp.joinSeq, rp);
    }
    const next = new Map();
    const kept = new Set();
    for (const r of roster) {
      if (r.id === this.myId) continue;
      let rp = this.remote.get(r.id) || (r.joinSeq != null ? bySeq.get(r.joinSeq) : null);
      if (!rp) continue;
      rp.id = r.id;
      if (r.joinSeq != null) rp.joinSeq = r.joinSeq;
      if (r.name && rp.name !== r.name) rp.setName(r.name);
      next.set(r.id, rp);
      kept.add(rp);
    }
    // Preserve dead/extracted tombstones and kill anyone who vanished from the roster.
    for (const [id, rp] of this.remote) {
      if (kept.has(rp)) continue;
      if (!rp.dead && !rp.extracted) {
        this.markRemoteDead(id, { joinSeq: rp.joinSeq, name: rp.name, lostConn: true });
      }
      if (!next.has(rp.id)) next.set(rp.id, rp);
    }
    this.remote = next;
  },

  bc(msg, except = null) {
    if (this.net && this.isAuthority) this.net.broadcast(msg, except);
  },

  ev(k, data) {
    this.bc({ t: 'ev', k, ...data });
  },

  req(kind, data, direct) {
    if (this.isAuthority) direct();
    else this.net.send({ t: 'interact', kind, ...data });
  },

  netTick() {
    if (!this.net) return;
    if (this.time_ - this.lastPs > 0.05) {
      this.lastPs = this.time_;
      if (!this.me.dead || this.spectating) {
        const st = this.me.netState();
        if (this.isAuthority) this.net.broadcast({ ...st, from: this.myId });
        else this.net.send(st);
      }
    }
    // Host broadcasts a compact world snapshot for migration (~1.5s).
    if (this.isAuthority && this.time_ - (this.lastWorldSnapAt || 0) > 1.5) {
      this.lastWorldSnapAt = this.time_;
      try {
        const snap = buildWorldSnapshot(this);
        this.lastWorldSnap = snap;
        this.net.broadcast(snap);
      } catch (e) { /* ignore */ }
    }
  },

  async beginHostMigration({ deliberate = false, handOff = null } = {}) {
    if (this._migratingHost || this.solo || !this.net) return;
    // Old host mid-raid transfer uses transferHostAndBecomeClient on the net side.
    if (this.net._handingOff || (this.net.isHost && deliberate)) return;
    this._migratingHost = true;
    const code = handOff?.code || this.net.code;
    let roster = (handOff?.roster || this.net.roster || []).map((r) => ({ ...r }));
    // Unexpected host drop: room-code peer is gone — drop it so joinSeq rank is among survivors.
    if (!deliberate) {
      const roomPeer = peerIdForCode(code);
      roster = roster.filter((r) => r.id !== roomPeer);
    }
    const name = save.data.name;
    const level = save.data.level;
    this.hud?.message?.('Host migrating…', '');
    try {
      const result = (deliberate && handOff?.nextId)
        ? await this.net.followDeliberateHandOff(handOff, { name, level })
        : await this.net.beginHostClaimRace({
          name,
          code,
          roster,
          onProgress: () => {},
        });
      this.isAuthority = !!result.becameHost;
      this.myId = this.net.myId;
      if (this.me) this.me.id = this.myId;
      if (result.becameHost && this.lastWorldSnap) {
        try { applyWorldSnapshot(this, this.lastWorldSnap); } catch (e) { console.warn(e); }
      }
      if (this.isAuthority && this.raidEvent) {
        this.rebuildRaidEventPlayerUsedFromTrades?.();
        this.resendUnappliedRaidEventResults?.();
        this.beginRaidEventLedgerMerge?.();
        this.net?.broadcast?.({ t: 'raidEventLedgerReq' });
      } else {
        this.submitRaidEventLedgerReport?.();
      }
      // Re-bind net handlers after peer rebuild
      for (const off of this.netHandlers) try { off(); } catch (_) { /* ignore */ }
      this.netHandlers = [];
      this.buildNet();
      this.remapRemotesToRoster(this.net.roster || []);
      const hostName = this.net.roster.find((r) => r.host)?.name || 'host';
      toast(`Host migrated to ${hostName}`);
      // Re-announce local player state
      try {
        if (this.isAuthority) this.net.broadcast({ ...this.me.netState(), from: this.myId });
        else this.net.send(this.me.netState());
      } catch (_) { /* ignore */ }
    } catch (err) {
      console.warn('host migration failed', err);
      toast('Could not migrate host — returning to stash');
      this.shutdownRaid();
      app.leaveMultiplayer();
      app.stash('lobby');
      this.scene.stop();
    } finally {
      this._migratingHost = false;
    }
  }
};
