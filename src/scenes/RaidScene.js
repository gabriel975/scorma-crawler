import Phaser from 'phaser';
import {
  TIERS, resolveRaidMods, computeScore, rankFor, finalRewardMul, tierIndex,
  maxUnlockedTier, formatRaidModsLabel,
} from '../data/raidModifiers.js';
import { setBlueprintChanceMul, setHealDropMul } from '../systems/loot.js';
import { GAME_WIDTH, GAME_HEIGHT, TILE, TIER_COLORS, DEBUG, EDITOR, RENDER_SCALE, ART_SCALE } from '../config.js';
import { generateLevel, T, isSolid, blocksSight } from '../gen/cave.js';
import { generateTrainingLevel } from '../gen/training.js';
import { Vision } from '../systems/vision.js';
import { Effects } from '../systems/effects.js';
import { Rng, hashString } from '../systems/rng.js';
import { save } from '../systems/save.js';
import { sfx } from '../systems/sfx.js';
import { music } from '../systems/music.js';
import { Inventory, EQUIP_SLOTS, crowbarItem, SAFE_SLOTS, equipFreeLoadoutLoaners, isFreeLoadoutPending } from '../systems/inventory.js';
import { computeStats } from '../systems/stats.js';
import { ITEMS, gunStats } from '../data/items.js';
import { BOSSES } from '../data/enemies.js';
import { BIOMES, resolveDeployMapId } from '../data/biomes.js';
import { RULES } from '../data/rules.js';
import { createQuestState, questHudText } from '../systems/quests.js';
import { getGenOverrides, getPresetRoomList } from '../editor/store.js';
import { Player } from '../entities/Player.js';
import { Hud } from '../ui/hud.js';
import { RaidNameOverlay } from '../ui/raidNameOverlay.js';
import { Wheel } from '../ui/wheel.js';
import { RaidInventory } from '../ui/raidInventory.js';
import { RaidCrosshair } from '../ui/raidCrosshair.js';
import { RaidTouchControls, shouldMountRaidTouchControls } from '../ui/raidTouchControls.js';
import { TEAM_COLORS } from '../ui/lobby.js';
import { h, btn, ui, modal, closeTopOverlay, hasOverlay, toast } from '../ui/dom.js';
import { resolveCombatPointer, RAID_UI_OVERLAY_SELECTOR } from '../systems/raidCombatGate.js';
import { app } from '../app.js';
import { findPath, resetPathBudget } from '../systems/pathfind.js';
import { updateSquads } from '../systems/squadAI.js';
import { getBinds, phaserKeyCode, eventMatchesBind, bindLabel, reloadBinds } from '../systems/keybinds.js';
import { ensureGameplayStats, scanReveals } from '../systems/abilities.js';
import { keystoneScavengerEye } from '../systems/keystones.js';
import { buildWorldSnapshot, applyWorldSnapshot } from '../systems/worldSnap.js';
import { isLiveGameObject } from '../systems/animJuice.js';
import { PROP_LIGHT } from './raid/constants.js';
import { updateGlowSprites } from './raid/RaidAtmosphere.js';
import { getRenderQuality, LIGHT_MASK_SCALE } from '../systems/renderQuality.js';

import { RaidMapBuilder } from './raid/RaidMapBuilder.js';
import { RaidNetSync } from './raid/RaidNetSync.js';
import { RaidCombatLoop } from './raid/RaidCombatLoop.js';
import { RaidInteractables } from './raid/RaidInteractables.js';
import { RaidSpectator } from './raid/RaidSpectator.js';
import { RaidLifecycle } from './raid/RaidLifecycle.js';
import { RaidHazards } from './raid/RaidHazards.js';
import { RaidTraps } from './raid/RaidTraps.js';
import { RaidWallShape } from './raid/RaidWallShape.js';
import { RaidDeepDive } from './raid/RaidDeepDive.js';
import { RaidEvents } from './raid/RaidEvents.js';
import { deepDepthStatMul, MAX_DEEP_MUTATORS, deepDiveExtractionMul } from '../data/deepDive.js';

/**
 * Raid orchestrator — scene lifecycle, input, and per-frame update.
 * Domain logic lives in src/scenes/raid/* controllers (prototype mixins).
 */
export default class RaidScene extends Phaser.Scene {
  constructor() {
    super('Raid');
  }

  init(cfg) {
    this.cfg = cfg;
  }

  create() {
    const cfg = this.cfg;
    this.net = cfg.net || null;
    this.isAuthority = !this.net || this.net.isHost;
    this.myId = cfg.myId;
    this.roster = cfg.roster;
    this.solo = !this.net;
    const rawBiome = typeof cfg.biome === 'string' ? BIOMES[cfg.biome] : cfg.biome;
    const resolvedId = resolveDeployMapId(rawBiome?.id || (typeof cfg.biome === 'string' ? cfg.biome : null));
    this.biome = rawBiome?.palette ? rawBiome : (BIOMES[resolvedId] || BIOMES.foundry);
    this.training = !!cfg.training || this.biome.id === 'training';
    this.trainingMonsters = !!cfg.trainingMonsters;
    this.trainingFriendlyFire = !!cfg.trainingFriendlyFire;
    // Raids are co-op only; PvP / teams exist only in Training Ground.
    this.pvp = this.training && (this.trainingFriendlyFire || new Set(this.roster.map((r) => r.team)).size > 1);
    this.seed = cfg.seed;
    this.hasBoss = this.training ? false : cfg.hasBoss;
    this.trainingSnapshot = cfg.trainingSnapshot || null;
    this.bossTypes = BOSSES;
    const n = this.roster.length;
    this.hpScale = 1 + (n - 1) * RULES.scaling.enemyHpPerExtraPlayer;
    this.dmgScale = RULES.scaling.enemyDmgScale;
    // Phase 7: raid tier + mutators (never in Training Ground).
    if (!this.training && cfg.deepDive?.active) {
      const depth = cfg.deepDive.depth || 1;
      const setup = {
        tier: cfg.tier || 'nightmare',
        mutators: cfg.mutators || [],
        seed: cfg.seed,
        deepDive: true,
        authoritativeMutators: true,
        mutatorsMax: MAX_DEEP_MUTATORS,
        raidTiers: save.data.raidTiers,
        biomeId: resolvedId,
      };
      let mods = resolveRaidMods(setup);
      const statMul = deepDepthStatMul(depth);
      this.mods = { ...mods, hp: mods.hp * statMul, dmg: mods.dmg * statMul };
    } else {
      this.mods = resolveRaidMods(this.training ? { tier: 'standard' } : { tier: cfg.tier, mutators: cfg.mutators, seed: cfg.seed });
    }
    this.initDeepDiveFromCfg();
    this.hpScale *= this.mods.hp;
    this.dmgScale *= this.mods.dmg;
    this.eliteKills = 0;
    this.bossKilled = false;
    this.toxicAirTick = 0;
    setBlueprintChanceMul(this.mods.bpMul);
    setHealDropMul(this.mods.famine ? 0.5 : 1);
    this.speedScale = RULES.scaling.enemySpeedScale;
    this.time_ = 0;
    this.ended = false;
    this.finished = false;
    this.spectating = false;
    this.deathResolved = false;
    this.spectateIndex = 0;
    this.spectateHud = null;
    this.deathPanel = null;
    this.lastWorldSnap = null;
    this.lastWorldSnapAt = 0;
    this._migratingHost = false;
    this.rng = new Rng(this.seed ^ 0x5bd1e995);
    this.hostRng = new Rng((this.seed + 77) >>> 0);
    // Hand-built maps or gen overrides (solo / host-sent). Guests receive genOverrides on start.
    if (cfg.handLevel) this.level = cfg.handLevel;
    else if (this.training) {
      this.level = generateTrainingLevel({ seed: this.seed, players: n });
      if (!this.trainingMonsters) {
        // Dummies only when monsters are off (shooting range).
        this.level.enemies = (this.level.enemies || []).filter((e) => e.type === 'target_dummy');
      } else {
        // Monsters on: keep a few scrap drones instead of only dummies.
        const midX = Math.floor(this.level.w / 2);
        const midY = Math.floor(this.level.h / 2);
        this.level.enemies = [
          ...this.level.enemies.filter((e) => e.type === 'target_dummy').slice(0, 2),
          { type: 'drone', x: midX - 6, y: midY, id: 'tr_m0' },
          { type: 'drone', x: midX + 6, y: midY, id: 'tr_m1' },
          { type: 'turret', x: midX, y: midY - 8, id: 'tr_m2' },
        ];
      }
    } else {
      const genOverrides = cfg.genOverrides || ((this.solo || this.isAuthority) ? getGenOverrides() : null);
      const presetRooms = cfg.presetRooms
        || ((this.solo || this.isAuthority) ? getPresetRoomList() : []);
      this.level = generateLevel({
        seed: this.seed, biome: this.biome, hasBoss: this.hasBoss, players: n,
        genOverrides,
        presetRooms: Array.isArray(presetRooms) ? presetRooms : Object.values(presetRooms || {}),
        eliteMul: this.mods.eliteMul,
      });
    }
    this.explored = null;
    this.enemies = new Map();
    this.projectiles = [];
    this.pickups = new Map();
    this.containers = new Map();
    this.remote = new Map();
    this.portals = [];
    this.zones = [];
    this.burns = [];
    this.traps = [];
    this.lights = [];
    this.tempSolid = new Map();
    this.tempSight = new Map();
    this.hazardLevel = 0;
    this.hazardText = '';
    this.objectiveText = '';
    this.wingHudText = '';
    this._lastWingId = null;
    this._lastLandmarkName = null;
    this.generatorOn = false;
    this.spawnCounter = 0;
    this.pickupCounter = 0;
    this.lastSnap = 0;
    this.lastPs = 0;
    this.nextPortal = Infinity;
    this.hatchOpenUntil = 0;
    this.altarUsed = false;
    this.chronoZones = [];
    this.spellWalls = [];
    this.decoys = [];
    this.scanUntil = 0;
    this.scanX = 0;
    this.scanY = 0;
    this.scanR = 260;
    this.quest = createQuestState(this.level, this.biome);
    this.nextSpawn = RULES.raid.firstSpawnAt;
    if (this.mods.huntedStart != null) this.nextSpawn = Math.min(this.nextSpawn, this.mods.huntedStart);
    this.nextCavein = 0;
    this.bossVisible = false;
    this.boss = null;
    this.breaching = false;
    this.breachTarget = null;
    this.interactHold = 0;
    this.interactTarget = null;
    this.netHandlers = [];
    this.pendingTake = new Set();
    this.cameras.main.setBackgroundColor(this.biome.palette.bg);
    this.fx = new Effects(this);
    this.raidNameOverlay = new RaidNameOverlay(this);

    this.buildMap();
    this.buildProps();
    this.initMapInteractivity();
    this.initBiomeTraps();
    this.buildVision();
    this.buildPlayers();
    this.applyDeepCarryToPlayer();
    this.buildEnemies();
    this.buildExtraction();
    this.buildGlowLayer();
    this.buildAtmosphere();
    this.buildHud();
    this.buildInput();
    this.buildNet();
    this.computeMiasmaDistances();
    this.initBiomeHazards();
    this.initSpecialRooms();
    this.buildQuestSprites();
    this.initRaidEvents();
    if (this.isAuthority && this.raidEvent) this.broadcastRaidEvent();

    // Ensure visual-engine cleanup on scene shutdown / restart (lobby return, next raid).
    this.events.once('shutdown', () => {
      this.teardownVisualEngine();
      this.raidNameOverlay?.destroy();
      this.raidNameOverlay = null;
    });

    document.activeElement?.blur?.();
    this.hud.showBiomeBanner(this.biome.name);
    if (this.training) this.hud.log('Training Ground — nothing spent is lost.');
    else this.hud.log(this.hasBoss ? 'Something enormous is down here.' : 'Vaults are sealed. Keys only.');
    if (this.deepDive?.active) this.hud.log(`Deep Dive — Depth ${this.deepDive.depth}`);
    if (this.mods?.active) {
      if (this.deepDive?.active) {
        this.hud.log(`Raid base (tier+mutators): ${formatRaidModsLabel(this.mods)}`);
        const est = deepDiveExtractionMul(this.mods, this.deepDive.depth || 1, 0);
        this.hud.log(`Est. bank ~${est.toFixed(2)}× incl. depth bonus (+score bonus at extract)`);
      } else {
        this.hud.log(`Modifiers: ${formatRaidModsLabel(this.mods)}`);
      }
    }
    this.restoreSpectatorAfterDeepCarry?.();
    if (this.quest?.title) this.hud.log(this.quest.title);
    sfx.play('descend');
    if (!this.training && save.data.settings?.sound) {
      music.setEnabled(true);
      music.startBiome(this.biome.id);
    }
  }

  /** Destroy tile anim / atmosphere / glow / juice so raids never leak timers or particles. */
  teardownVisualEngine() {
    this.tileAnim?.destroy?.();
    this.tileAnim = null;
    this.events?.off?.('postupdate', this.resolveActorsAgainstWalls, this);
    this.destroyWallChunks?.();
    this.atmosphere?.destroy?.();
    this.atmosphere = null;
    if (this.glowSprites) {
      for (const s of this.glowSprites) s.destroy();
      this.glowSprites = null;
    }
    // Must clear animJuice: Phaser scene.stop destroys pooled Images, and a stale
    // pool would crash spawnTrail via setTexture reading undefined.sys.
    this.animJuice?.destroy?.();
    this.animJuice = null;
  }

  buildHud() {
    this.hud = new Hud(this);
    // Paint minimap immediately — do not wait for raid.time_ to crawl past 0.25s
    // (sharp 1080p frames can stall game-time while the world is already visible).
    if (this.me) {
      try { this.hud.updateMaps(this, this.me); } catch (_) { /* ignore */ }
    }
    this.wheel = new Wheel();
    this.raidInv = new RaidInventory(this.me, {
      drop: (item, qty) => this.dropItem(item, qty),
      use: (item) => {
        this.me.useConsumable(item);
        this.me.heldQuickItem(); // clear held if that stack was depleted
      },
      changed: () => {
        this.me.onEquipChanged();
      },
    });
    this.crosshair = new RaidCrosshair();
    this.crosshair.mount();
    this.raidNameOverlay?.mount();
    this.raidTouch = null;
    if (shouldMountRaidTouchControls()) {
      this.raidTouch = new RaidTouchControls(this);
      this.raidTouch.mount();
    }
  }

  buildInput() {
    reloadBinds();
    this.applyKeybinds();
    this.prevLeft = false;
    this.prevRight = false;
    this.suppressUseClick = false;
    this.input.mouse?.disableContextMenu();
    this.input.on('wheel', (p, objs, dx, dy) => {
      if (dy !== 0 && !this.isRaidUiBlocking()) this.me.cycleSlot(dy > 0 ? 1 : -1);
    });
    this._onRaidKeyDown = (e) => this.onRaidKeyDown(e);
    window.addEventListener('keydown', this._onRaidKeyDown, true);
  }

  applyKeybinds() {
    const kb = this.input.keyboard;
    const binds = getBinds();
    this.binds = binds;
    this.keys = {};
    for (const [action, name] of Object.entries(binds)) {
      const code = phaserKeyCode(name);
      if (code == null) continue;
      this.keys[action] = kb.addKey(code, false);
    }
    const capture = [...new Set(Object.values(binds))];
    kb.addCapture(capture);
  }

  onRaidKeyDown(e) {
    if (e.repeat) return;
    if (!this.sys?.settings?.active) return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    // Keep Tab (or rebound inventory) from focusing chrome; toggle inventory here so it works after UI clicks.
    if (eventMatchesBind(e, 'inventory')) {
      e.preventDefault();
      e.stopPropagation();
      try { document.activeElement?.blur?.(); } catch (_) { /* ignore */ }
      if (this.finished || this.spectating || hasOverlay()) return;
      // Debounce with wall clock — this.time_ freezes while paused.
      const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : (e.timeStamp || Date.now());
      if (now - (this.lastTabMs || 0) > 150) {
        this.lastTabMs = now;
        if (this.paused) this.togglePause();
        const wasOpen = !!this.raidInv?.open;
        this.raidInv?.toggle();
        // Opening OR closing inventory must not latch a shot from the current mouse state.
        this.blockCombatInput();
        if (!wasOpen && this.raidInv?.open) this.blockCombatInput();
      }
      return;
    }
    if (eventMatchesBind(e, 'pause')) {
      e.preventDefault();
      this.handleEsc();
    }
  }

  debugGoto(tx, ty) {
    const me = this.me;
    const path = findPath(this.level.w, this.level.h, this.passable, Math.floor(me.x / TILE), Math.floor(me.y / TILE), tx, ty, 50000);
    this.autoPath = path && path.length ? path : null;
    this.autoStuck = 0;
    this.autoGoal = [tx, ty];
    this.autoLastPos = { x: me.x, y: me.y };
    this.autoBlockExtra = this.autoBlockExtra || new Set();
    return path ? path.length : -1;
  }

  debugWarp(tx, ty) {
    const x = tx * TILE + 8;
    const y = ty * TILE + 8;
    this.me.sprite.setPosition(x, y);
    this.me.sprite.body.reset(x, y);
    this.me.sprite._wallPrevX = x;
    this.me.sprite._wallPrevY = y;
    this.autoPath = null;
    this.autoStuck = 0;
  }

  livePlayers() {
    const out = [];
    if (!this.me.dead && !this.me.extracted && !this.me.downed) out.push(this.me);
    for (const r of this.remote.values()) if (!r.dead && !r.extracted && !r.downed && !r.lostConn) out.push(r);
    for (const d of this.decoys || []) if (d && !d.dead) out.push(d);
    return out;
  }

  remotePlayers() {
    return [...this.remote.values()];
  }

  allPlayers() {
    return [this.me, ...this.remote.values()];
  }

  los(x0, y0, x1, y1) {
    return this.vision.los(x0, y0, x1, y1);
  }

  randomNearbyFloor(x, y, r) {
    const tx = Math.floor(x / TILE);
    const ty = Math.floor(y / TILE);
    for (let i = 0; i < 12; i++) {
      const nx = tx + this.hostRng.int(-r, r);
      const ny = ty + this.hostRng.int(-r, r);
      if (this.passable(nx, ny)) return [nx, ny];
    }
    return null;
  }

  randomFloorFarFromPlayers(minTiles, maxTiles = Infinity) {
    const lvl = this.level;
    const players = this.livePlayers();
    for (let i = 0; i < 200; i++) {
      const tx = this.hostRng.int(2, lvl.w - 3);
      const ty = this.hostRng.int(2, lvl.h - 3);
      if (!this.passable(tx, ty)) continue;
      if (lvl.rooms.vaults.some((v) => tx >= v.x && tx < v.x + v.w && ty >= v.y && ty < v.y + v.h)) continue;
      if (lvl.rooms.breach.some((v) => tx >= v.x && tx < v.x + v.w && ty >= v.y && ty < v.y + v.h)) continue;
      let ok = true;
      let minD = Infinity;
      for (const p of players) {
        const d = Math.hypot(p.x / TILE - tx, p.y / TILE - ty);
        minD = Math.min(minD, d);
        if (d < minTiles) ok = false;
      }
      if (ok && minD <= maxTiles) return [tx, ty];
    }
    return null;
  }

  blockCombatInput() {
    this.suppressUseClick = true;
    this.prevLeft = true;
    this.prevRight = true;
  }

  isRaidUiBlocking() {
    return !!(
      this.paused
      || this.raidInv?.open
      || this.wheel?.open
      || hasOverlay()
      || this.hud?.bigMap
    );
  }

  update(time, delta) {
    if (this.finished) return;
    let dt = Math.min(0.05, delta / 1000);
    if (this.paused) dt = 0;
    this.fx.update();
    if (this.fx.hitStopUntil) dt *= 0.05;
    this.time_ += dt;
    // Auto graphics: step backing resolution down/up from sustained FPS (hysteresis + cooldown).
    if (!this.paused && dt > 0) {
      const fps = this.game?.loop?.actualFps;
      getRenderQuality()?.updateAutoFps?.(dt, fps);
    }
    if (!this.paused) {
      this.tileAnim?.update?.(time, delta);
      this.atmosphere?.update?.(dt);
      updateGlowSprites(this.glowSprites, this.time_);
    }
    const me = this.me;
    if (this.spectating) {
      this.handleSpectateInput(dt);
      this.updateEntities(dt);
      if (this.isAuthority) this.authorityTick(dt);
      this.updateZones(dt);
      this.updateSpecialRooms(dt);
      this.updatePickups(dt);
      this.updateCamera(dt);
      this.updateVision();
      this.updateVisibility();
      this.drawBars();
      this.objectiveText = questHudText(this.quest) || '';
      this.hud.update(me, this);
      this.raidTouch?.syncRaidState(this);
      this.raidTouch?.layoutNow();
      this.syncCrosshair(dt, null);
      this.updateRaidEvents(dt);
      this.netTick();
      this.cleanupTemp();
      this.checkSpectateRaidEnd();
      return;
    }
    this.wheelInput();
    const input = this.gatherInput();
    if (!this.paused) me.update(dt, input);
    if (!this.solo && me.downed && !me.dead) {
      const hasStandingMate = [...this.remote.values()].some((r) => r.team === me.team && !r.dead && !r.extracted && !r.downed);
      if (!hasStandingMate) this.onLocalDeath('squad wiped');
    }
    this.handleInteraction(dt, input);
    if (!this.training) {
      const extracting = (this.extractPoints || []).some((e) => e.active);
      if (extracting !== this._wasExtracting) {
        this._wasExtracting = extracting;
        music.setExtracting(extracting);
      }
    }
    this.updateEntities(dt);
    if (this.isAuthority) this.authorityTick(dt);
    this.updateZones(dt);
    this.updateSpecialRooms(dt);
    this.updatePickups(dt);
    // Follow offset before vision paint: Camera#preRender (after this update) uses it
    // when finalizing scroll; darkness is drawn in that same preRender hook.
    this.updateCamera(dt);
    this.updateVision();
    this.updateVisibility();
    this.drawBars();
    this.objectiveText = questHudText(this.quest) || '';
    this.updateWingHud(me);
    this.hud.update(me, this);
    this.raidTouch?.syncRaidState(this);
    this.raidTouch?.layoutNow();
    this.syncCrosshair(dt, input);
    this.updateRaidEvents(dt);
    this.netTick();
    if (this.hazardLevel && this.time_ - (this.lastMiasmaDraw || 0) > 0.3) {
      this.lastMiasmaDraw = this.time_;
      this.drawMiasma();
    }
    this.cleanupTemp();
  }

  /** Detect wing / landmark entry for minimap label + subtle banner. */
  updateWingHud(me) {
    if (!me || this.training || !this.level?.placedRooms?.length) {
      this.wingHudText = '';
      return;
    }
    const tx = Math.floor((me.x || 0) / TILE);
    const ty = Math.floor((me.y || 0) / TILE);
    let room = null;
    for (const p of this.level.placedRooms) {
      if (tx >= p.x && tx < p.x + p.w && ty >= p.y && ty < p.y + p.h) {
        room = p;
        break;
      }
    }
    const wingId = room?.wingId || null;
    const landmark = room?.landmarkName || null;
    if (landmark && landmark !== this._lastLandmarkName) {
      this._lastLandmarkName = landmark;
      this.hud?.message?.(landmark, '');
    }
    this.wingHudText = landmark || '';
  }

  /** Keep the tactical crosshair aligned and restore the OS cursor in any UI. */

  syncCrosshair(dt = 0, input = null) {
    if (!this.crosshair) return;
    const me = this.me;
    let spreadDeg = 4;
    const w = me?.weapon?.();
    if (w) {
      const d = ITEMS[w.id];
      if (d?.type === 'gun') {
        const gs = gunStats(w);
        const recoilMul = 1 + (gs.recoil || 0);
        spreadDeg = Math.max(0, (gs.spread || 0) * recoilMul * (me.stats?.spreadMul || 1));
      } else {
        spreadDeg = 2;
      }
    }
    const fired = !!(input?.fireJust && !input.uiBlock && !me?.reloading && w && ITEMS[w.id]?.type === 'gun');
    this.crosshair.sync({
      raidActive: true,
      finished: !!this.finished,
      spectating: !!this.spectating,
      paused: !!this.paused,
      inventoryOpen: !!this.raidInv?.open,
      wheelOpen: !!this.wheel?.open,
      overlayOpen: hasOverlay(),
      deathPanel: !!this.deathPanel,
      bigMap: !!this.hud?.bigMap,
      dead: !!me?.dead,
      extracted: !!me?.extracted,
      spreadDeg,
      reloadProgress: me?.reloadProgress?.() || 0,
      reloading: !!(me?.reloading > 0),
      fired,
    }, dt);
  }

  gatherInput() {
    const k = this.keys;
    const down = (a) => !!k[a]?.isDown;
    const just = (a) => k[a] && Phaser.Input.Keyboard.JustDown(k[a]);
    const p = this.input.activePointer;
    const cam = this.cameras.main;
    const world = p.positionToCamera(cam);
    const uiBlocking = this.isRaidUiBlocking();
    // Pointer over interactive raid overlays (not the always-on HUD) must never fire.
    let pointerOverUi = false;
    try {
      if (typeof document !== 'undefined' && p) {
        const canvas = this.game?.canvas;
        const bounds = canvas?.getBoundingClientRect?.();
        let cx = p.event?.clientX;
        let cy = p.event?.clientY;
        if ((cx == null || cy == null) && bounds) {
          cx = bounds.left + (p.x / Math.max(1, this.scale.width)) * bounds.width;
          cy = bounds.top + (p.y / Math.max(1, this.scale.height)) * bounds.height;
        }
        if (cx != null && cy != null) {
          const el = document.elementFromPoint(cx, cy);
          pointerOverUi = !!(el?.closest?.(RAID_UI_OVERLAY_SELECTOR));
        }
      }
    } catch (_) { /* ignore */ }
    const touchCombat = this.raidTouch?.consumeCombat(this.me);
    const useTouch = !!touchCombat?.suppressPhaserPointer;
    const gated = resolveCombatPointer({
      uiBlocking,
      pointerOverUi,
      suppressUseClick: this.suppressUseClick,
      leftDown: useTouch ? false : !!p.leftButtonDown(),
      rightDown: useTouch ? false : !!p.rightButtonDown(),
    });
    this.suppressUseClick = gated.suppressUseClick;
    const left = gated.fire;
    const right = gated.meleePointer;
    const input = {
      mx: (down('right') ? 1 : 0) - (down('left') ? 1 : 0),
      my: (down('down') ? 1 : 0) - (down('up') ? 1 : 0),
      aimX: world.x,
      aimY: world.y,
      fire: left,
      fireJust: left && !this.prevLeft,
      melee: right || (!gated.uiBlock && down('melee')),
      meleeJust: (right && !this.prevRight) || (!gated.uiBlock && just('melee')),
      sprint: down('sprint'),
      dodgeJust: just('dodge'),
      ability1: just('ability1'),
      ability2: just('ability2'),
      ability3: just('ability3'),
      reloadJust: just('reload'),
      selectWeapon1: just('weapon1'),
      selectWeapon2: just('weapon2'),
      selectWeapon3: just('weapon3'),
      selectCrowbar: just('crowbar'),
      quickSlotJust: null,
      swapJust: false,
      interact: down('interact'),
      interactJust: just('interact'),
      raidEventTouch: this.hud?.consumeRaidEventTouch?.(),
      uiBlock: gated.uiBlock,
    };
    if (input.raidEventTouch?.hold || input.raidEventTouch?.just) input.uiBlock = true;
    for (let i = 0; i < 6; i++) {
      if (just(`quick${i + 1}`)) { input.quickSlotJust = i; break; }
    }
    if (touchCombat) {
      input.mx = touchCombat.mx;
      input.my = touchCombat.my;
      input.aimX = touchCombat.aimX;
      input.aimY = touchCombat.aimY;
      input.fire = touchCombat.fire;
      input.fireJust = touchCombat.fireJust;
      input.melee = touchCombat.melee;
      input.meleeJust = touchCombat.meleeJust;
      input.sprint = touchCombat.sprint || input.sprint;
      input.dodgeJust = touchCombat.dodgeJust || input.dodgeJust;
      input.reloadJust = touchCombat.reloadJust || input.reloadJust;
      input.swapJust = touchCombat.swapJust || input.swapJust;
      input.interact = touchCombat.interact || input.interact;
      input.interactJust = touchCombat.interactJust || input.interactJust;
      input.ability1 = touchCombat.ability1 || input.ability1;
      input.ability2 = touchCombat.ability2 || input.ability2;
      input.ability3 = touchCombat.ability3 || input.ability3;
      if (touchCombat.quickSlotJust != null) input.quickSlotJust = touchCombat.quickSlotJust;
      this._touchWheelHeld = touchCombat.wheelHeld;
    } else {
      this._touchWheelHeld = false;
    }
    if (DEBUG && this.autoPath) {
      // Debug autopilot: follow an A* path, used by automated playtests.
      const me = this.me;
      while (this.autoPath.length && Math.hypot(this.autoPath[0][0] * TILE + 8 - me.x, this.autoPath[0][1] * TILE + 8 - me.y) < 6) this.autoPath.shift();
      const last = this.autoLastPos || { x: me.x, y: me.y };
      const progressed = Math.hypot(me.x - last.x, me.y - last.y) > 0.6;
      this.autoLastPos = { x: me.x, y: me.y };
      if (this.autoPath.length && !progressed) this.autoStuck = (this.autoStuck || 0) + 1;
      else this.autoStuck = 0;
      if (this.autoStuck > 45 && this.autoPath.length) {
        // Mark the blocked waypoint and repath around it (handles tight hall scrapes).
        const [bx, by] = this.autoPath[0];
        this.autoBlockExtra = this.autoBlockExtra || new Set();
        this.autoBlockExtra.add(by * this.level.w + bx);
        const goal = this.autoGoal || this.autoPath[this.autoPath.length - 1];
        const pass = (tx, ty) => this.passable(tx, ty) && !this.autoBlockExtra.has(ty * this.level.w + tx);
        const path = findPath(this.level.w, this.level.h, pass, Math.floor(me.x / TILE), Math.floor(me.y / TILE), goal[0], goal[1], 50000);
        this.autoPath = path && path.length ? path : null;
        this.autoStuck = 0;
        if (this.autoBlockExtra.size > 40) this.autoBlockExtra.clear();
      }
      if (this.autoPath && this.autoPath.length) {
        const [nx, ny] = this.autoPath[0];
        const dx = nx * TILE + 8 - me.x;
        const dy = ny * TILE + 8 - me.y;
        const l = Math.hypot(dx, dy) || 1;
        input.mx = dx / l;
        input.my = dy / l;
        // Nudge off walls when scraping so the centered body can slip past corners.
        const b = me.sprite.body.blocked;
        if (b.left || b.right) input.my += b.up ? 0.35 : b.down ? -0.35 : (dy >= 0 ? 0.25 : -0.25);
        if (b.up || b.down) input.mx += b.left ? 0.35 : b.right ? -0.35 : (dx >= 0 ? 0.25 : -0.25);
      } else this.autoPath = null;
    }
    if (DEBUG && this.autoAim) {
      input.aimX = this.autoAim.x;
      input.aimY = this.autoAim.y;
      world.x = this.autoAim.x;
      world.y = this.autoAim.y;
    }
    if (DEBUG && this.autoFire) input.fire = true;
    this.me.aimPointX = world.x;
    this.me.aimPointY = world.y;
    this.prevLeft = left;
    this.prevRight = right;
    // Inventory toggle is handled in onRaidKeyDown (capture) so Tab works after UI focus.
    if (just('map') && this.time_ - (this.lastMap || -1) > 0.2) {
      this.lastMap = this.time_;
      this.hud.toggleBigMap();
    }
    if (this.raidInv.open && this.time_ - (this.lastInvRender || 0) > 0.5) {
      this.lastInvRender = this.time_;
    }
    return input;
  }

  wheelInput() {
    const k = this.keys;
    const qDown = !!k.quickUse?.isDown || !!this._touchWheelHeld;
    if (qDown && !this.wheel.open && !this.me.dead && !this.me.downed) {
      // Active Quick Use slots only (empties included; bag/safe never appear). 7th is wheel-only.
      this.wheel.show(this.me.inv.consumables());
    }
    if (this.wheel.open) {
      const p = this.input.activePointer;
      // Convert Phaser game coords → viewport client pixels, then hit-test against
      // the wheel's own DOM/SVG geometry. Do NOT use canvas-center offsets: the
      // wheel is viewport-centered while FIT letterboxing shifts the canvas.
      const bounds = this.scale.canvasBounds;
      const ds = this.scale.displayScale;
      const clientX = bounds.left + p.x / ds.x;
      const clientY = bounds.top + p.y / ds.y;
      this.wheel.update(clientX, clientY);
      if (!qDown) {
        const sel = this.wheel.hide();
        if (sel) {
          // Ready in hand — do not consume on the same click/release that picked the wedge.
          this.me.holdQuickItem(sel);
          this.suppressUseClick = true;
          if (this.raidInv.open) this.raidInv.render();
        }
      }
    }
  }

  handleEsc() {
    if (hasOverlay()) {
      closeTopOverlay();
      this.blockCombatInput();
      return;
    }
    if (this.raidInv?.open) {
      this.raidInv.hide();
      this.blockCombatInput();
      return;
    }
    if (this.hud?.bigMap) {
      this.hud.toggleBigMap();
      this.blockCombatInput();
      return;
    }
    this.togglePause();
  }

  togglePause() {
    if (this.paused) {
      this.paused = false;
      this.pauseEl?.remove();
      this.pauseEl = null;
      if (this.solo) this.physics.world.resume();
      this.blockCombatInput();
      return;
    }
    if (this.spectating || this.finished) return;
    this.paused = true;
    this.blockCombatInput();
    if (this.solo) this.physics.world.pause();
    const kids = [
      h('h1.title', { style: { fontSize: '28px' } }, this.solo ? 'PAUSED' : 'MENU'),
      this.solo ? null : h('div.muted.small', 'The raid keeps running in multiplayer.'),
      btn('Resume', () => this.togglePause(), 'primary big'),
    ];
    if (this.training) {
      kids.push(btn('End training', () => { this.togglePause(); this.endTraining(); }, 'danger'));
    } else if (!this.spectating) {
      kids.push(btn('Abandon raid (counts as death)', () => {
        modal('Abandon the raid?', [h('p', 'You lose everything you carry except the Safe Pocket.')], [['Stay'], ['Abandon', () => { this.togglePause(); this.onLocalDeath('abandoned the raid'); }, 'danger']]);
      }, 'danger'));
    }
    const el = h('div.pause', ...kids);
    ui().appendChild(el);
    this.pauseEl = el;
  }

  updateEntities(dt) {
    for (const p of this.projectiles) {
      p.update(dt);
      if (p.lightR && !p.dead) this.lights.push({ x: p.x, y: p.y, r: p.lightR, until: this.time_ + 0.01 });
      if (p.dead && p.leaveBurn && !p.burnLeft) {
        p.burnLeft = true;
        if (!this.solidAt(Math.floor(p.x / TILE), Math.floor(p.y / TILE))) this.req('burn', { x: p.x, y: p.y, owner: p.owner }, () => this.addBurn(p.x, p.y, p.owner));
      }
    }
    this.projectiles = this.projectiles.filter((p) => !p.dead);
    if (this.decoys?.length) {
      for (const d of this.decoys) d.update?.(dt);
      this.decoys = this.decoys.filter((d) => d && !d.dead);
    }
    for (const r of this.remote.values()) r.update(dt);
    if (this.isAuthority) {
      resetPathBudget(3);
      if (!this.editor?.pauseAi) updateSquads(dt, this);
    }
    for (const e of this.enemies.values()) {
      if (e.dead) continue;
      if (this.isAuthority && this.editor?.pauseAi) {
        // Zero velocity while paused so enemies don't keep sliding from last moveToward.
        e.sprite?.body?.setVelocity?.(0, 0);
        continue;
      }
      if (this.isAuthority) e.update(dt);
      else e.netUpdate(dt);
    }
    for (const b of this.burns) {
      b.t -= dt;
      this.lights.push({ x: b.x, y: b.y, r: 30, until: this.time_ + 0.01 });
      if (this.isAuthority) {
        b.tick += dt;
        if (b.tick > 0.5) {
          b.tick = 0;
          for (const e of this.enemies.values()) if (!e.dead && Math.hypot(e.x - b.x, e.y - b.y) < 12) this.damageEnemy(e, { amount: 4, element: 'fire', isBullet: false, from: b.owner, status: true, burn: 1.5 });
        }
      }
      if (b.t <= 0) b.sprite.destroy();
    }
    this.burns = this.burns.filter((b) => b.t > 0);
  }

  updateZones(dt) {
    const me = this.me;
    for (const z of this.zones) {
      z.t -= dt;
      z.sprite.setAlpha(0.5 + Math.sin(this.time_ * 6) * 0.2);
      if (!me.dead && z.team === me.team && Math.hypot(me.x - z.x, me.y - z.y) < z.r) me.heal(z.heal * dt, true);
      if (this.isAuthority) {
        z.tick += dt;
        if (z.tick > 0.5) {
          z.tick = 0;
          for (const e of this.enemies.values()) {
            if (e.dead || Math.hypot(e.x - z.x, e.y - z.y) > z.r) continue;
            e.root = Math.max(e.root, z.root);
            if (z.slow) {
              e.slow = Math.max(e.slow, z.t);
              e.slowMul = 1 - z.slow;
            }
            if (z.pull) {
              const a = Math.atan2(z.y - e.y, z.x - e.x);
              e.knockVx = Math.cos(a) * z.pull;
              e.knockVy = Math.sin(a) * z.pull;
              e.sprite.body.velocity.x += e.knockVx;
              e.sprite.body.velocity.y += e.knockVy;
            }
            if (z.dmg) this.damageEnemy(e, { amount: z.dmg * 0.5, element: z.poison ? 'nature' : 'nature', isBullet: false, from: z.owner, status: true });
          }
        }
      }
      if (z.t <= 0) z.sprite.destroy();
    }
    this.zones = this.zones.filter((z) => z.t > 0);
    for (const z of this.chronoZones || []) z.t -= dt;
    this.chronoZones = (this.chronoZones || []).filter((z) => z.t > 0);
    // traps
    if (this.isAuthority) {
      for (const t of [...this.traps]) {
        for (const e of this.enemies.values()) {
          if (e.dead || Math.hypot(e.x - t.x, e.y - t.y) > 10) continue;
          this.damageEnemy(e, { amount: 30, element: 'physical', isBullet: false, ap: 1, knock: 0, angle: 0, from: t.owner });
          e.root = Math.max(e.root, 2.5);
          t.sprite.destroy();
          this.traps.splice(this.traps.indexOf(t), 1);
          this.ev('trapGone', { id: t.id });
          sfx.play('lock');
          break;
        }
      }
    }
    // hatch open window: soft light while active
    for (const e of this.extractPoints) {
      if (this.isHatchLike(e) && e.active) this.lights.push({ x: e.x, y: e.y, r: 36, until: this.time_ + 0.01 });
    }
    // miasma
    const tx = Math.floor(me.x / TILE);
    const ty = Math.floor(me.y / TILE);
    me.inMiasma = !!this.miasma[ty * this.level.w + tx] && me.antidote <= 0;
    if (me.inMiasma && !me.dead) {
      sfx.play('miasma');
      this.miasmaTick = (this.miasmaTick || 0) + dt;
      if (this.miasmaTick > 0.5) {
        this.miasmaTick = 0;
        me.takeDamage(1.5, { source: 'miasma', silent: true });
      }
    }
    // Phase 7: Toxic Air mutator — slow DoT outside light sources.
    if (!this.training && this.mods?.toxicAir && !me.dead && !me.extracted && !me.downed && me.antidote <= 0) {
      let lit = false;
      for (const l of this.candleLights || []) {
        if (!l.dim && Math.hypot(me.x - l.x, me.y - l.y) < 56) { lit = true; break; }
      }
      if (!lit) {
        for (const l of this.lights || []) {
          if (l.until > this.time_ && l.r > 0 && Math.hypot(me.x - l.x, me.y - l.y) < 56) { lit = true; break; }
        }
      }
      if (!lit) {
        for (const e of this.extractPoints || []) {
          if (Math.hypot(me.x - e.x, me.y - e.y) < 56) { lit = true; break; }
        }
      }
      if (!lit) {
        for (const r of this.specialRooms || []) {
          if (r.type === 'glowshroom_grotto' && this.inRoomAABB(r, me.x, me.y)) { lit = true; break; }
        }
      }
      if (lit) {
        this.toxicAirTick = 0;
      } else {
        this.toxicAirTick = (this.toxicAirTick || 0) + dt;
        if (this.toxicAirTick >= 2.0) {
          this.toxicAirTick = 0;
          me.takeDamage(1, { source: 'toxic_air', silent: true });
        }
      }
    } else {
      this.toxicAirTick = 0;
    }
  }

  updatePickups(dt) {
    const me = this.me;
    if (me.dead || me.extracted || me.downed) return;
    for (const pk of this.pickups.values()) {
      if (pk.taken) continue;
      const d = Math.hypot(pk.x - me.x, pk.y - me.y);
      if (d < (RULES.interact?.pickupRadius ?? 11) && this.time_ - pk.born > 0.25) this.tryTake(pk);
    }
  }

  inRoomAABB(room, x, y) {
    if (!room) return false;
    const tx = x / TILE;
    const ty = y / TILE;
    return tx >= room.x && ty >= room.y && tx < room.x + room.w && ty < room.y + room.h;
  }

  updateSpecialRooms(dt) {
    const me = this.me;
    if (!this.specialRooms?.length || me.dead || me.extracted) return;
    const g = this.specialFlashGfx;
    g?.clear();
    for (const room of this.specialRooms) {
      const inside = this.inRoomAABB(room, me.x, me.y);
      if (room.type === 'collapsed_shaft' && inside) {
        room.nextPulse = (room.nextPulse ?? 4) - dt;
        if (room.nextPulse <= 0.8 && !room.telegraphing) {
          room.telegraphing = true;
          g.fillStyle(0xff4040, 0.2);
          g.fillRect(room.x * TILE, room.y * TILE, room.w * TILE, room.h * TILE);
        }
        if (room.nextPulse <= 0) {
          room.nextPulse = 4;
          room.telegraphing = false;
          me.takeDamage(12, { source: 'collapsed shaft' });
          this.fx.shake(0.008, 180);
          sfx.play('collapse', { vol: 0.45 });
        } else if (room.telegraphing) {
          g.fillStyle(0xff4040, 0.12 + (0.8 - room.nextPulse) * 0.25);
          g.fillRect(room.x * TILE, room.y * TILE, room.w * TILE, room.h * TILE);
        }
      } else if (room.type === 'collapsed_shaft') {
        room.telegraphing = false;
        if ((room.nextPulse ?? 4) < 2) room.nextPulse = 2 + Math.random();
      }

      if (room.type === 'glowshroom_grotto' && inside) {
        for (let ty = room.y; ty < room.y + room.h; ty++) {
          for (let tx = room.x; tx < room.x + room.w; tx++) {
            if (tx < 0 || ty < 0 || tx >= this.level.w || ty >= this.level.h) continue;
            const i = ty * this.level.w + tx;
            this.vision.explored[i] = 1;
            this.vision.visTiles.add(i);
            if (this.fogLayer.hasTileAt(tx, ty)) this.fogLayer.removeTileAt(tx, ty, false, false);
          }
        }
      }
    }
    // crypt candles dim when an enemy is nearby
    for (const light of this.candleLights || []) {
      let dim = false;
      for (const e of this.enemies.values()) {
        if (e.dead) continue;
        if (Math.hypot(e.x - light.x, e.y - light.y) < 40) { dim = true; break; }
      }
      light.dim = dim;
      light.r = dim ? 6 : PROP_LIGHT.candles;
    }
  }

  authorityTick(dt) {
    const t = this.time_;
    // extraction timers
    for (const e of this.extractPoints) {
      if (!e.active) continue;
      if (e.type === 'waypoint' && e.phase !== 'open') {
        const elapsed = t - e.startT;
        if (!e.halfwaySpawned && elapsed >= e.timer * 0.5) {
          e.halfwaySpawned = true;
          const packSize = RULES.extract.waypointWavePackSize ?? 3;
          const c = this.randomFloorOutOfSight(10, 22);
          if (c) {
            const wx = c[0] * TILE + 8;
            const wy = c[1] * TILE + 8;
            this.spawnPack(wx, wy, packSize);
          }
        }
        e.waveT += dt;
        const waveIv = RULES.extract.waypointWaveInterval ?? 10;
        if (e.waveT > waveIv) {
          e.waveT = 0;
          const pullR = RULES.extract.waypointPullRadius ?? 180;
          this.noise(e.x, e.y, pullR);
          for (const en of this.enemies.values()) {
            if (!en.dead && Math.hypot(en.x - e.x, en.y - e.y) < pullR) en.hear(e.x, e.y, pullR);
          }
        }
      }
      if (t - e.startT >= e.timer) {
        if (this.isHatchLike(e)) this.closeHatch(e.id);
        else this.extractDone(e.id);
      }
    }
    // portals disabled (nextPortal = Infinity); keep empty portals array
    // spawn director (disabled in training)
    if (!this.training && t >= this.nextSpawn) {
      const interval = Math.max(35, 90 - t / 12);
      this.nextSpawn = t + interval;
      const alive = [...this.enemies.values()].filter((e) => !e.dead).length;
      if (alive < 55) {
        const c = this.randomFloorFarFromPlayers(20, 45);
        if (c) this.spawnPack(c[0] * TILE + 8, c[1] * TILE + 8, 2 + Math.floor(t / 240));
      }
    }
    // Phase 5 biome traps + upgraded hazards
    this.updateBiomeTraps?.(dt);
    this.updateBiomeHazards?.(dt);
    // Legacy miasma escalation (still used under Magma Tremors / fallbacks)
    if (!this.training && t >= this.hazardStart) {
      const level = 1 + Math.floor((t - this.hazardStart) / 25);
      if (level > this.hazardLevel) this.setHazard(level);
      if (this.biome.hazard === 'cavein' && t >= this.nextCavein) {
        this.nextCavein = t + 7;
        const players = this.livePlayers();
        if (players.length) {
          const p = this.hostRng.pick(players);
          const a = this.hostRng.float(0, Math.PI * 2);
          const d = this.hostRng.float(10, 48);
          this.cavein(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d);
        }
      }
    }
    const hatchLeft = this.hatchOpenUntil > t ? this.hatchOpenUntil - t : 0;
    if (hatchLeft > 0) {
      const miasma = this.hazardLevel ? `Miasma ${this.hazardLevel} · ` : '';
      this.hazardText = `${miasma}HATCH OPEN ${hatchLeft.toFixed(1)}s`;
    } else if (this.hazardLevel) {
      this.hazardText = `Miasma level ${this.hazardLevel}`;
    } else {
      this.hazardText = '';
    }
    const duration = RULES.raid.duration ?? RULES.raid.darkEndAt;
    const warnAt = duration - (RULES.raid.warnRemaining ?? 120);
    if (t >= warnAt && t < duration) {
      if (!this.raidWarnShown && t >= warnAt) {
        this.raidWarnShown = true;
        this.hud.message('2:00 remaining', 'red');
      }
    }
    this.objectiveText = questHudText(this.quest) || '';
    if (t >= duration && !this.darkEnded) {
      this.darkEnded = true;
      this.ev('end', {});
      this.onEvent({ k: 'end' });
    }
    // boss bar visibility
    if (this.boss && !this.boss.dead) {
      const near = this.allPlayers().some((p) => !p.dead && Math.hypot(p.x - this.boss.x, p.y - this.boss.y) < 230);
      this.bossVisible = near || !!this.boss.target;
    } else this.bossVisible = false;
    // enemy snapshots
    if (this.net && t - this.lastSnap > 0.1) {
      this.lastSnap = t;
      const e = [];
      for (const en of this.enemies.values()) if (!en.dead) e.push(en.snapshot());
      this.net.broadcast({ t: 'snap', e, time: +t.toFixed(2) });
    }
  }

  updateVision() {
    const me = this.me;
    const miasmaMul = me.inMiasma ? (RULES.hazard?.miasmaVisionMul ?? 0.7) : 1;
    const biomeHazMul = this.biomeHazardVisionMul?.() ?? 1;
    const visionMul = miasmaMul * biomeHazMul * (this.mods?.visionMul || 1);
    const useCone = RULES.fog?.useViewCone !== false;
    const fov = useCone ? (84 * Math.PI) / 180 : Math.PI * 2;
    const range = (me.visionRange || RULES.fog?.range || 150) * visionMul;
    const halo = (me.lightRadius || RULES.fog?.halo || 48) * visionMul;
    const observer = (me.dead || this.spectating) && !this.solo ? this.spectateTarget() : me;
    this._visionObserver = observer;
    this._visionHalo = halo;
    this.vision.compute(observer.x, observer.y, observer === me ? me.aim : observer.aim || 0, fov, range, halo);
    // Reveal fog tiles (tilemap follows the camera transform on its own).
    for (const i of this.vision.visTiles) {
      const tx = i % this.level.w;
      const ty = Math.floor(i / this.level.w);
      if (this.fogLayer.hasTileAt(tx, ty)) this.fogLayer.removeTileAt(tx, ty, false, false);
    }
    // Shared ally vision in multiplayer (same team only).
    const allyLights = [];
    if (!this.solo) {
      const allyR = Math.max(halo, Math.round(range * 0.55));
      const tileR = Math.ceil(allyR / TILE);
      for (const r of this.remote.values()) {
        if (!r || r.dead || r.extracted || r.team !== me.team || r === observer) continue;
        allyLights.push({ x: r.x, y: r.y, r: allyR });
        const cx = Math.floor(r.x / TILE);
        const cy = Math.floor(r.y / TILE);
        for (let dy = -tileR; dy <= tileR; dy++) {
          const ty = cy + dy;
          if (ty < 0 || ty >= this.level.h) continue;
          for (let dx = -tileR; dx <= tileR; dx++) {
            const tx = cx + dx;
            if (tx < 0 || tx >= this.level.w) continue;
            if (dx * dx + dy * dy > tileR * tileR) continue;
            if (this.fogLayer.hasTileAt(tx, ty)) this.fogLayer.removeTileAt(tx, ty, false, false);
          }
        }
      }
    }
    this._allyLights = allyLights;
    this.lights = this.lights.filter((l) => l.until > this.time_);
  }

  /**
   * Paint the screen-space darkness mask using the camera's finalized scroll.
   * Must run after Camera#preRender (follow lerp + roundPixels) so edges lock to the world.
   */

  drawDarknessMask() {
    const me = this.me;
    const rt = this.darkRT;
    const observer = this._visionObserver || me;
    const halo = this._visionHalo ?? (me?.lightRadius || RULES.fog?.halo || 48);
    if (!me || !rt || !this.vision?.cone?.length) return;
    const cam = this.cameras.main;
    const camZoom = cam.zoom || RENDER_SCALE;
    // Mask buffer is always 960×540 (LIGHT_MASK_SCALE). Paint with that zoom so
    // cutouts stay in mask space; SF0 display upscales under the live cam zoom.
    const maskZoom = LIGHT_MASK_SCALE;
    // worldView is the zoomed viewport top-left (scrollX alone is NOT when cam.width
    // is the backing store). Prefer live worldView; fall back with cam-sized inset.
    const wvx = cam.worldView?.x
      ?? (cam.scrollX + (cam.width - cam.width / camZoom) * 0.5);
    const wvy = cam.worldView?.y
      ?? (cam.scrollY + (cam.height - cam.height / camZoom) * 0.5);
    const toScreen = (wx, wy) => [(wx - wvx) * maskZoom, (wy - wvy) * maskZoom];
    rt.clear();
    rt.fill(0x05040a, me.dead ? 0.6 : 0.8);
    const g = this.coneGfx;
    g.clear();
    g.fillStyle(0xffffff, 1);
    const cone = this.vision.cone;
    const [c0x, c0y] = toScreen(cone[0][0], cone[0][1]);
    g.beginPath();
    g.moveTo(c0x, c0y);
    for (let i = 1; i < cone.length; i++) {
      const [px, py] = toScreen(cone[i][0], cone[i][1]);
      g.lineTo(px, py);
    }
    g.closePath();
    g.fillPath();
    const halo_ = this.vision.halo;
    if (halo_.length) {
      const [h0x, h0y] = toScreen(halo_[0][0], halo_[0][1]);
      g.beginPath();
      g.moveTo(h0x, h0y);
      for (let i = 1; i < halo_.length; i++) {
        const [px, py] = toScreen(halo_[i][0], halo_[i][1]);
        g.lineTo(px, py);
      }
      g.closePath();
      g.fillPath();
    }
    rt.erase(g, 0, 0);
    const li = this.lightImg;
    // light texture is ART_SCALE×; scale so world radius maps to mask pixels.
    const lightBase = 128 * ART_SCALE;
    li.setAlpha(0.9);
    li.setScale((halo * 2.6 * maskZoom) / lightBase);
    {
      const [lx, ly] = toScreen(observer.x, observer.y);
      rt.erase(li, lx, ly);
    }
    // Scout Module clears fog globally; still punch a soft light hole at the drone for readability
    if (me.drone?.scoutActive()) {
      li.setAlpha(0.35);
      li.setScale((280 * 2 * maskZoom) / lightBase);
      const [lx, ly] = toScreen(me.drone.x, me.drone.y);
      rt.erase(li, lx, ly);
    }
    if (this._allyLights?.length) {
      li.setAlpha(0.85);
      for (const al of this._allyLights) {
        li.setScale((al.r * 2 * maskZoom) / lightBase);
        const [lx, ly] = toScreen(al.x, al.y);
        rt.erase(li, lx, ly);
      }
    }
    const view = cam.worldView;
    const drawLight = (l) => {
      if (l.x < view.x - l.r || l.x > view.right + l.r || l.y < view.y - l.r || l.y > view.bottom + l.r) return;
      const tx = Math.floor(l.x / TILE);
      const ty = Math.floor(l.y / TILE);
      if (!this.vision.isExplored(tx, ty)) return;
      li.setAlpha(0.8);
      li.setScale((l.r * 2 * maskZoom) / lightBase);
      const [lx, ly] = toScreen(l.x, l.y);
      rt.erase(li, lx, ly);
    };
    for (const l of this.staticLights) if (!l.dim) drawLight(l);
    for (const l of this.lights) if (l.r > 0) drawLight(l);
    for (const o of this.remote.values()) if (!o.dead && !o.extracted && (o.team === me.team || o.visible)) drawLight({ x: o.x, y: o.y, r: o.lightRadius * 1.1 });
  }

  updateVisibility() {
    const v = this.vision;
    const me = this.me;
    const now = this.time_ || 0;
    if (Array.isArray(this.flareReveals) && this.flareReveals.length) {
      this.flareReveals = this.flareReveals.filter((f) => f && f.until > now);
    }
    const flares = this.flareReveals || [];
    const allyLights = this._allyLights || [];
    const allySees = (x, y) => {
      for (let i = 0; i < allyLights.length; i++) {
        const al = allyLights[i];
        if (Math.hypot(x - al.x, y - al.y) <= al.r) return true;
      }
      return false;
    };
    for (const e of this.enemies.values()) {
      if (e.dead) continue;
      let flareLit = false;
      for (let i = 0; i < flares.length; i++) {
        const f = flares[i];
        if (Math.hypot(e.x - f.x, e.y - f.y) <= f.r) { flareLit = true; break; }
      }
      const vis = v.canSee(e.x, e.y, e.def.size / 2) || (e.burn > 0 && v.isExplored(Math.floor(e.x / TILE), Math.floor(e.y / TILE))) || scanReveals(this, e.x, e.y) || flareLit || allySees(e.x, e.y);
      e.visible = vis;
      e.sprite.setVisible(vis);
      if (vis) e.seenOnce = true;
    }
    for (const o of this.remote.values()) {
      const vis = o.team === me.team || v.canSee(o.x, o.y, 8) || allySees(o.x, o.y);
      o.setVisible(vis);
    }
    for (const pk of this.pickups.values()) {
      if (pk.taken) continue;
      if (!pk.seen && (v.canSee(pk.x, pk.y, 6) || allySees(pk.x, pk.y))) pk.seen = true;
      const eye = keystoneScavengerEye(me) && Math.hypot(pk.x - me.x, pk.y - me.y) <= 90;
      const scanned = scanReveals(this, pk.x, pk.y);
      pk.sprite.setVisible(pk.seen || eye || scanned);
      if (eye || scanned) pk.sprite.setTint(0xffe08a);
      else pk.sprite.clearTint();
    }
    for (const p of this.projectiles) {
      if (p.dead) continue;
      p.sprite.setVisible(p.enemyOwned ? v.isExplored(Math.floor(p.x / TILE), Math.floor(p.y / TILE)) : true);
    }
    for (const c of this.containers.values()) {
      if (c.opened || !c.sprite) continue;
      const eye = keystoneScavengerEye(me) && Math.hypot(c.wx - me.x, c.wy - me.y) <= 90;
      const scanned = scanReveals(this, c.wx, c.wy);
      if (eye || scanned) {
        c.sprite.setVisible(true);
        c.sprite.setTint(0xffe08a);
      }
    }
    for (const t of this.traps) {
      if (!t.sprite) continue;
      if (scanReveals(this, t.x, t.y)) {
        t.sprite.setVisible(true);
        t.sprite.setTint(0xff6a6a);
      }
    }
  }

  drawBars() {
    const g = this.barsGfx;
    // Guard: scene.stop can leave a destroyed Graphics until the next create().
    if (!isLiveGameObject(g)) return;
    g.clear();
    for (const e of this.enemies.values()) {
      if (e.dead || !e.visible) continue;
      if (e.hp >= e.maxHp && this.time_ - e.lastHit > 3) continue;
      // e.def is the enemy catalog object (size, name) — not the DEF number.
      const size = (e.def && typeof e.def === 'object' ? e.def.size : 16) || 16;
      const w = Math.max(10, Math.min(24, size));
      const x = e.x - w / 2;
      const y = e.y - size / 2 - 4;
      g.fillStyle(0x000000, 0.7);
      g.fillRect(x - 1, y - 1, w + 2, 3);
      g.fillStyle(0xe03b3b, 1);
      g.fillRect(x, y, Math.max(0, w * (e.hp / e.maxHp)), 1);
      if (e.frozen > 0) {
        g.fillStyle(0xa8e8ff, 0.5);
        g.fillRect(x, y + 2, w, 1);
      }
    }
    const dr = this.me?.drone;
    if (dr && dr.hp > 0 && dr.maxHp > 0) {
      const w = 14;
      const x = dr.x - w / 2;
      const y = dr.y + 8;
      g.fillStyle(0x000000, 0.75);
      g.fillRect(x - 1, y - 1, w + 2, 3);
      g.fillStyle(0x6be0a0, 1);
      g.fillRect(x, y, Math.max(0, w * (dr.hp / dr.maxHp)), 1);
    }
    this.drawReloadRing(g);
  }

  /** On-character circular reload progress (local player only). */

  drawReloadRing(g) {
    const me = this.me;
    if (!me || me.dead || me.downed || me.extracted || this.spectating) return;
    const using = me.usingItem > 0;
    const progress = using ? (me.useProgress?.() ?? 0) : (me.reloadProgress?.() ?? 0);
    if ((!using && !(me.reloading > 0)) || progress <= 0) return;

    const x = me.x;
    const y = me.y + 1;
    const r = 14;
    const start = -Math.PI / 2; // 12 o'clock
    const end = start + progress * Math.PI * 2;

    // Dark track for readability in fog / busy combat
    g.lineStyle(4, 0x0b0a0e, 0.72);
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2, false);
    g.strokePath();

    g.lineStyle(2.5, 0x3a3546, 0.95);
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2, false);
    g.strokePath();

    // Bright gold progress arc, clockwise from 12 o'clock
    g.lineStyle(3, 0xffd35a, 1);
    g.beginPath();
    g.arc(x, y, r, start, end, false);
    g.strokePath();
  }

  updateCamera(dt) {
    const cam = this.cameras.main;
    const me = this.me;
    const look = (me.dead || this.spectating) ? 0 : 22;
    const ox = Math.cos(me.aim) * look;
    const oy = Math.sin(me.aim) * look;
    cam.setFollowOffset(-ox, -oy);
    if ((me.dead || this.spectating) && !this.solo) {
      if (this.spectating) {
        if (!this.ghostPos) {
          const t = this.spectateTarget();
          this.ghostPos = { x: t ? t.x : me.x, y: t ? t.y : me.y };
        }
        cam.stopFollow();
        cam.centerOn(this.ghostPos.x, this.ghostPos.y);
      } else {
        const t = this.spectateTarget();
        if (t && t !== me && t.avatar?.body) cam.startFollow(t.avatar.body, true, 0.1, 0.1);
      }
    }
  }

  cleanupTemp() {
    let changed = false;
    for (const [k, w] of this.tempSolid) {
      if (w.until <= this.time_) {
        this.fx.particles(w.sprite.x, w.sprite.y, { count: 6, color: 0xc9a062, speed: 40, life: 300 });
        w.sprite.destroy();
        this.tempSolid.delete(k);
        changed = true;
      }
    }
    if (changed) this.refreshWallColliders();
    for (const [k, until] of this.tempSight) if (until <= this.time_) this.tempSight.delete(k);
  }
}

Object.assign(
  RaidScene.prototype,
  RaidMapBuilder,
  RaidNetSync,
  RaidCombatLoop,
  RaidInteractables,
  RaidHazards,
  RaidTraps,
  RaidWallShape,
  RaidSpectator,
  RaidLifecycle,
  RaidDeepDive,
  RaidEvents,
);
