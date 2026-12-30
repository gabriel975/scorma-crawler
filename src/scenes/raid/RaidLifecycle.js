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
import { recordHideoutBossDefeat } from '../../systems/hideout.js';
import { sfx } from '../../systems/sfx.js';
import { music } from '../../systems/music.js';
import { Inventory, EQUIP_SLOTS, crowbarItem, SAFE_SLOTS, equipFreeLoadoutLoaners, isFreeLoadoutPending } from '../../systems/inventory.js';
import { computeStats } from '../../systems/stats.js';
import { rollContainer, rollEnemyDrop, rollBossDrop, offeringSellValue, offeringQualityBand, rollOfferingReward } from '../../systems/loot.js';
import { ITEMS, itemName, makeItem, magicStats, itemDef, gunStats, throwFlightTexture } from '../../data/items.js';
import { findKey, spendKey, doorLabel, KEY_FOR_DOOR } from '../../systems/keys.js';
import { restoreDroneHpFull } from '../../systems/modUi.js';
import { depositToStash, getStashMaxSlots } from '../../systems/stashCapacity.js';
import { BOSSES, ENEMIES, damageMultiplier, armorReduce, enemyDef } from '../../data/enemies.js';
import { BIOMES, resolveDeployMapId } from '../../data/biomes.js';
import { LORE } from '../../data/lore.js';
import { xpForLevel } from '../../data/attributes.js';
import { RULES, takeContainerLootXp } from '../../data/rules.js';
import { createQuestState, questHudText, applyQuestEvent, serializeQuest, applyQuestSnapshot } from '../../systems/quests.js';
import { getGenOverrides, getPresetRoomList } from '../../editor/store.js';
import { Player } from '../../entities/Player.js';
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
import { deepDiveExtractionMul } from '../../data/deepDive.js';
import { findPath, resetPathBudget } from '../../systems/pathfind.js';
import { updateSquads } from '../../systems/squadAI.js';
import { getBinds, phaserKeyCode, eventMatchesBind, bindLabel, reloadBinds } from '../../systems/keybinds.js';
import { ensureGameplayStats, scanReveals } from '../../systems/abilities.js';
import {
  keystoneOnKill, keystoneDamageMul, keystoneOnSpellHit, keystoneBreachMul,
  keystoneContainerNoiseMul, keystoneCarefulBonus, keystoneScavengerEye,
} from '../../systems/keystones.js';
import { buildWorldSnapshot, applyWorldSnapshot } from '../../systems/worldSnap.js';
import { formatDeathCause } from '../../systems/deathCause.js';
import {
  PROP_SOLID, PROP_LIGHT, CONT_TEX, SEAL_GLYPHS, QUICK_CONT, FAMILY_TYPES,
} from './constants.js';

/** Extracted from RaidScene — methods keep `this` as the Phaser scene. */
export const RaidLifecycle = {
  onLocalZeroHp(source) {
    const me = this.me;
    if (me.dead || me.downed) return;
    if (this.training) {
      this.trainingRespawn();
      return;
    }
    const mates = [...this.remote.values()].filter((r) => r.team === me.team && !r.dead && !r.extracted && !r.downed);
    if (this.solo || !mates.length) {
      this.onLocalDeath(source);
      return;
    }
    me.downed = true;
    me.downedBy = source || me.lastDamageSource || '';
    me.bleed = 60 + (me.stats.bleedOutBonus || 0);
    me.casting = 0;
    me.reloading = 0;
    me.reloadTotal = 0;
    sfx.play('death', { vol: 0.6 });
    this.hud.message('DOWNED: a squadmate can revive you', 'big red');
    this.fx.shake(0.01, 300);
  },

  /**
   * @param {unknown} cause
   * @param {{ bledOut?: boolean, downedBy?: unknown }} [opts]
   */
  onLocalDeath(cause, opts = {}) {
    const me = this.me;
    if (me.dead) return;
    me.dead = true;
    me.downed = false;
    me.hp = 0;
    const bledOut = !!(opts.bledOut || (typeof cause === 'string' && /^bled out$/i.test(cause.trim())));
    const downedBy = opts.downedBy != null ? opts.downedBy : me.downedBy;
    const displayCause = formatDeathCause(bledOut ? (downedBy || me.lastDamageSource) : cause, {
      bledOut,
      downedBy,
    });
    sfx.play('death');
    this.fx.shake(0.015, 400);
    this.fx.blood(me.x, me.y, 0x8c1f2e);
    this.hud.prompt(null);
    this.wheel.hide();
    this.raidInv.hide();
    this.closeRaidEventMerchant?.();
    this.pauseEl?.remove();
    this.paused = false;
    me.avatar.setVisual(me.x, me.y, me.aim, false, null, true);
    // Drop everything but safe-pocket items on the floor (lootable by others)
    const lost = [];
    for (const it of me.inv.allItems()) if (!me.inv.isSafeItem(it)) lost.push(it);
    if (this.net) {
      const items = lost.filter((i) => !i.loaner).map((i) => ({ ...i }));
      const joinSeq = this.net.me()?.joinSeq ?? null;
      // Immediate final pose so remotes don't freeze while waiting for spectate ticks.
      const st = me.netState();
      if (this.isAuthority) {
        items.forEach((it) => this.spawnPickup({ x: me.x + (Math.random() - 0.5) * 24, y: me.y + (Math.random() - 0.5) * 24, item: it }));
        if (me.credits > 0) this.spawnPickup({ x: me.x, y: me.y, credits: me.credits });
        this.ev('log', { text: `${me.name} died` });
        this.net.broadcast({ ...st, from: this.myId });
        this.net.broadcast({
          t: 'ev',
          k: 'playerGone',
          id: this.myId,
          joinSeq,
          x: me.x,
          y: me.y,
          name: me.name,
          cause: 'died',
          fromDeathMsg: true,
        });
      } else {
        this.net.send(st);
        this.net.send({ t: 'died', x: me.x, y: me.y, items, credits: me.credits, joinSeq, name: me.name });
      }
    }
    const othersAlive = this.net && this.livingSpectateTargets().length > 0;
    if (othersAlive) {
      // Apply death result once now; enter spectate instead of finishing the raid.
      const result = this.applyDeathResult(displayCause, lost);
      this._deathResult = result;
      this.showDeathSummaryPanel(result);
      this.time.delayedCall(400, () => this.enterSpectate());
      return;
    }
    this.time.delayedCall(1400, () => this.finishRaid('died', displayCause, lost));
  },

  applyDeathResult(detail, lostItems = []) {
    if (this.deathResolved) return this._deathResult;
    this.deathResolved = true;
    const me = this.me;
    const d = save.data;
    const inv = me.inv;
    const keptItems = [];
    const usedFree = this.usedFreeLoadout || isFreeLoadoutPending(d);
    if (usedFree) {
      // Custom hub loadout was never risked — leave d.loadout alone.
    } else {
      const loadout = { bag: [] };
      for (const s of EQUIP_SLOTS) loadout[s] = null;
      for (const s of SAFE_SLOTS) {
        const it = inv.eq[s];
        if (it && !it.loaner) {
          loadout[s] = { ...it };
          keptItems.push(loadout[s]);
        }
      }
      d.loadout = loadout;
    }
    d.stats.deaths++;
    d.freeKit = false;
    d.freeLoadout = false;
    d.stats.raids++;
    recordRaidQuestEvents(d, {
      biome: this.biome?.id || null,
      training: !!this.training,
      extracted: false,
      kills: me.kills || 0,
      eliteKills: this.eliteKills || 0,
      bossKilled: !!this.bossKilled,
      bossType: this.bossKillType || null,
      containersOpened: this.containersOpened || 0,
      biomeQuestCompleted: !!this.quest?.complete,
    });
    let gained = me.xp + RULES.xp.deathFlat;
    d.xp += gained;
    let levels = 0;
    while (d.xp >= xpForLevel(d.level)) {
      d.xp -= xpForLevel(d.level);
      d.level++;
      d.attrPoints++;
      levels++;
    }
    if (levels) sfx.play('levelup');
    save.commit();
    const deathScore = computeScore({
      kills: me.kills, eliteKills: this.eliteKills, bossKilled: !!this.bossKilled,
      extracted: false, credits: 0, time: this.time_,
    });
    const result = {
      outcome: 'died',
      biome: this.biome,
      kills: me.kills,
      credits: me.credits,
      tier: this.mods?.tier || 'standard',
      mutators: this.mods?.mutators || [],
      score: deathScore,
      rank: rankFor(deathScore),
      rewardMul: 1,
      xp: gained,
      levelsGained: levels,
      keptItems,
      lostItems: lostItems.filter((i) => !i.loaner),
      time: this.time_,
      extractType: null,
      cause: detail,
      loreFound: this.loreFound || 0,
      multiplayer: !!this.net,
      spectate: true,
    };
    this._deathResult = result;
    return result;
  },

  extractLocal(type) {
    const me = this.me;
    if (me.extracted || me.dead) return;
    me.extracted = true;
    sfx.playWorld('extract', me.x, me.y, this, { vol: 0.85 });
    music.setExtracting(false);
    this.hud.message('EXTRACTED', 'big');
    this.hud.prompt(null);
    this.wheel.hide();
    this.raidInv.hide();
    this.closeRaidEventMerchant?.();
    this.fx.particles(me.x, me.y, { count: 28, color: 0xffd35a, speed: 80, life: 720, gravity: -90, size: 2 });
    this.fx.ring(me.x, me.y, 48, 0xffd35a, 500, 0.55);
    this.tweens.add({ targets: [me.sprite, me.avatar.held], alpha: 0, duration: 800 });
    this.cameras.main.fadeOut(1000, 5, 4, 10);
    this.time.delayedCall(1100, () => this.finishRaid('extracted', type));
  },

  trainingRespawn() {
    const me = this.me;
    this.restoreTrainingLoadout();
    me.hp = me.stats.hp;
    me.dead = false;
    me.downed = false;
    me.hurtFlash = 0;
    const sp = this.spawnFor(me.index, me.team);
    me.sprite.setPosition(sp[0] * TILE + 8, sp[1] * TILE + 8);
    me.avatar?.setVisual?.(me.x, me.y, me.aim, false, null, false);
    this.hud.message('Respawned', '');
    sfx.play('heal');
  },

  finishRaid(outcome, detail, lostItems = []) {
    if (this.finished) return;
    if (this.training) {
      this.endTraining();
      return;
    }
    this.finished = true;
    this.spectating = false;
    this.spectateHud?.remove();
    this.deathPanel?.remove();
    const me = this.me;
    const d = save.data;
    const inv = me.inv;
    const win = outcome === 'extracted';
    let keptItems = [];
    let gained = 0;
    let levels = 0;
    let rewardMul = 1;
    let awardedCredits = me.credits;
    // Death result may already have been applied when entering spectate.
    if (outcome === 'died' && this.deathResolved && this._deathResult) {
      keptItems = this._deathResult.keptItems || [];
      gained = this._deathResult.xp || 0;
      levels = this._deathResult.levelsGained || 0;
      lostItems = this._deathResult.lostItems || lostItems;
    } else if (win) {
      const usedFree = this.usedFreeLoadout || isFreeLoadoutPending(d);
      // Drones always regenerate to 100% HP (incl. Reinforced Hull) between rounds
      for (const it of inv.allItems()) {
        if (ITEMS[it.id]?.type === 'drone') restoreDroneHpFull(it);
      }
      const maxSlots = getStashMaxSlots(d);
      const bagToStash = inv.bag.filter((i) => i && !i.loaner);
      // Forced extract return — may temporarily overflow stash capacity.
      for (const it of bagToStash) depositToStash(d.stash, it, { force: true, maxSlots });
      keptItems.push(...bagToStash);
      inv.bag = [];
      inv.ensureBagSlots();
      for (const s of Object.keys(inv.eq)) {
        if (inv.eq[s]?.loaner) inv.eq[s] = null;
        else if (inv.eq[s]) {
          if (usedFree) {
            // Found gear from a Free Kit raid goes to stash; hub loadout stays intact.
            depositToStash(d.stash, inv.eq[s], { force: true, maxSlots });
            keptItems.push(inv.eq[s]);
            inv.eq[s] = null;
          } else {
            keptItems.push(inv.eq[s]);
          }
        }
      }
      if (!usedFree) d.loadout = inv.serialize();
      const preScore = computeScore({ kills: me.kills, eliteKills: this.eliteKills, bossKilled: !!this.bossKilled, extracted: true, credits: me.credits, time: this.time_ });
      rewardMul = this.mods.active ? finalRewardMul(this.mods, preScore) : 1;
      if (this.deepDive?.active) {
        rewardMul = deepDiveExtractionMul(this.mods, this.deepDive.depth || 1, preScore);
      }
      awardedCredits = Math.round(me.credits * rewardMul);
      d.credits += awardedCredits;
      d.stats.creditsEarned += awardedCredits;
      d.stats.extractions++;
      d.freeKit = false;
      d.freeLoadout = false;
      d.stats.raids++;
      recordRaidQuestEvents(d, {
        biome: this.biome?.id || null,
        training: !!this.training,
        extracted: true,
        kills: me.kills || 0,
        eliteKills: this.eliteKills || 0,
        bossKilled: !!this.bossKilled,
        bossType: this.bossKillType || null,
        containersOpened: this.containersOpened || 0,
        biomeQuestCompleted: !!this.quest?.complete,
      });
      gained = Math.round((me.xp + RULES.xp.extractFlat + Math.round(this.time_ * RULES.xp.extractPerSecond)) * rewardMul);
      d.xp += gained;
      while (d.xp >= xpForLevel(d.level)) {
        d.xp -= xpForLevel(d.level);
        d.level++;
        d.attrPoints++;
        levels++;
      }
      if (levels) sfx.play('levelup');
      save.commit();
    } else {
      const result = this.applyDeathResult(detail, lostItems);
      keptItems = result.keptItems;
      gained = result.xp;
      levels = result.levelsGained;
      lostItems = result.lostItems;
    }
    const score = computeScore({
      kills: me.kills, eliteKills: this.eliteKills, bossKilled: !!this.bossKilled,
      extracted: win, credits: win ? me.credits : 0, time: this.time_,
    });
    let unlockedTierName = null;
    let newBestScore = false;
    if (win) {
      // Phase 7: clearing a tier unlocks the next one on this biome; keep best score per biome+tier.
      if (!d.raidTiers || typeof d.raidTiers !== 'object') d.raidTiers = {};
      if (!d.bestScores || typeof d.bestScores !== 'object') d.bestScores = {};
      const ti = tierIndex(this.mods.tier);
      const bid = this.biome.id;
      const prevMax = maxUnlockedTier(d.raidTiers, bid);
      if (!(d.raidTiers[bid] >= ti)) d.raidTiers[bid] = ti;
      const nextMax = maxUnlockedTier(d.raidTiers, bid);
      if (nextMax > prevMax) unlockedTierName = TIERS[nextMax]?.name || null;
      const bk = `${bid}:${this.mods.tier}`;
      const prevBest = Number.isFinite(d.bestScores[bk]) ? d.bestScores[bk] : 0;
      if (score > prevBest) {
        d.bestScores[bk] = score;
        newBestScore = true;
      }
      if (this.deepDive?.active) {
        if (!d.bestDeepDepth || typeof d.bestDeepDepth !== 'object') d.bestDeepDepth = {};
        const bid = this.biome.id;
        const depth = this.deepDive.depth || 1;
        const prevD = d.bestDeepDepth[bid] || 0;
        if (depth > prevD) d.bestDeepDepth[bid] = depth;
      }
      save.commit();
    }
    const result = {
      outcome,
      biome: this.biome,
      kills: me.kills,
      credits: awardedCredits,
      tier: this.mods.tier,
      mutators: this.mods.mutators,
      score,
      rank: rankFor(score),
      rewardMul,
      unlockedTierName,
      newBestScore,
      xp: gained,
      levelsGained: levels,
      keptItems,
      lostItems: (lostItems || []).filter((i) => !i.loaner),
      time: this.time_,
      extractType: win ? detail : null,
      cause: win ? null : detail,
      loreFound: this.loreFound || 0,
      multiplayer: !!this.net,
      deepDepth: this.deepDive?.active ? this.deepDive.depth : null,
      deepHaul: this.deepDive?.active ? this.deepHaulCredits?.() : null,
    };
    this.shutdownRaid();
    if (this.net?.connected) {
      if (this.net.isHost) {
        this.net.resetReadyFlags?.();
        this.net.unlockLobby?.();
      }
      app.endRaidToParty?.(result);
    } else {
      app.endRaid(result);
    }
    this.scene.stop();
  },

  shutdownRaid() {
    music.stop();
    setBlueprintChanceMul(1);
    setHealDropMul(1);
    if (this._onRaidKeyDown) {
      window.removeEventListener('keydown', this._onRaidKeyDown, true);
      this._onRaidKeyDown = null;
    }
    this.input?.keyboard?.clearCaptures?.();
    for (const off of this.netHandlers) off();
    this.netHandlers = [];
    this.teardownVisualEngine?.();
    this.crosshair?.destroy?.();
    this.crosshair = null;
    this.cleanupRaidEvents?.();
    this.raidTouch?.destroy();
    this.raidTouch = null;
    this.hud?.destroy();
    this.wheel?.hide();
    this.raidInv?.hide();
    this.pauseEl?.remove();
    this.spectateHud?.remove();
    this.spectateHud = null;
    this.deathPanel?.remove();
    this.deathPanel = null;
    document.querySelectorAll('#ui .spectate-hud').forEach((el) => el.remove());
    if (this.solo && this.physics?.world) this.physics.world.resume();
    this.time.timeScale = 1;
    if (this.physics?.world) this.physics.world.timeScale = 1;
  },

  restoreTrainingLoadout() {
    try {
      let inv;
      if (this.usedFreeLoadout) {
        inv = new Inventory({ bag: [] }, { slots: this.me.stats.slots, weight: this.me.stats.weight, ammoWeight: this.me.stats.ammoWeight });
        equipFreeLoadoutLoaners(inv);
      } else {
        if (!this.trainingSnapshot) return;
        const snap = JSON.parse(this.trainingSnapshot);
        inv = new Inventory(snap, { slots: this.me.stats.slots, weight: this.me.stats.weight, ammoWeight: this.me.stats.ammoWeight });
      }
      this.me.inv = inv;
      this.me.onEquipChanged?.();
      if (this.raidInv?.open) this.raidInv.render();
    } catch (_) { /* ignore */ }
  },

  /** Hideout trophy progress — alive or downed local player only. */
  awardBossTrophy(m) {
    const me = this.me;
    if (!me || me.dead || me.extracted || this.training) return;
    recordHideoutBossDefeat(m.bossType, {
      eventId: m.eid,
      training: this.training,
      dead: me.dead,
      extracted: me.extracted,
    });
  },

  endTraining() {
    if (this.finished) return;
    this.finished = true;
    this.restoreTrainingLoadout();
    if (this.trainingSnapshot) {
      try {
        save.data.loadout = JSON.parse(this.trainingSnapshot);
        save.commit();
      } catch (_) { /* ignore */ }
    }
    this.shutdownRaid();
    app.leaveMultiplayer();
    app.stash('lobby');
    this.scene.stop();
  }
};
