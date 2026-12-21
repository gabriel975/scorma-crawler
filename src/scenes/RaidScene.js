import Phaser from 'phaser';
import {
  TIERS, resolveRaidMods, computeScore, rankFor, finalRewardMul, tierIndex,
  maxUnlockedTier, formatRaidModsLabel,
} from '../data/raidModifiers.js';
import { setBlueprintChanceMul, setHealDropMul } from '../systems/loot.js';
import { GAME_WIDTH, GAME_HEIGHT, TILE, TIER_COLORS, DEBUG, EDITOR } from '../config.js';
import { generateLevel, T, isSolid, blocksSight } from '../gen/cave.js';
import { generateTrainingLevel } from '../gen/training.js';
import { TILE_IDX } from '../gen/textures.js';
import { Vision } from '../systems/vision.js';
import { Effects } from '../systems/effects.js';
import { PhaserRaidRenderer } from '../render/phaserRenderer.js';
import { ThreeRaidRenderer } from '../render/threeRenderer.js';
import { buildLive3dSnapshot, weaponViewmodelType } from '../render/live3dBridge.js';
import { assertRendererContract } from '../render/renderer.js';
import {
  aimPointFromYaw, yawFromAim, moveAxesFromLook, normalizeGraphicsMode,
} from '../render/fpsInput.js';
import {
  createVerticalBody, stepVerticalBody, sampleElevation, EYE_HEIGHT_BASE,
} from '../render/threePhysics.js';
import { Rng, hashString } from '../systems/rng.js';
import { save } from '../systems/save.js';
import { sfx } from '../systems/sfx.js';
import { Inventory, EQUIP_SLOTS, crowbarItem, SAFE_SLOTS, equipFreeLoadoutLoaners, isFreeLoadoutPending } from '../systems/inventory.js';
import { computeStats } from '../systems/stats.js';
import { rollContainer, rollEnemyDrop, rollBossDrop, offeringSellValue, offeringQualityBand, rollOfferingReward } from '../systems/loot.js';
import { ITEMS, itemName, makeItem, magicStats, itemDef, gunStats, throwFlightTexture } from '../data/items.js';
import { findKey, spendKey, doorLabel, KEY_FOR_DOOR } from '../systems/keys.js';
import { restoreDroneHpFull } from '../systems/modUi.js';
import { BOSSES, ENEMIES, damageMultiplier, armorReduce, enemyDef } from '../data/enemies.js';
import { BIOMES, resolveDeployMapId } from '../data/biomes.js';
import { LORE } from '../data/lore.js';
import { xpForLevel } from '../data/attributes.js';
import { RULES, takeContainerLootXp } from '../data/rules.js';
import { createQuestState, questHudText, applyQuestEvent, serializeQuest, applyQuestSnapshot } from '../systems/quests.js';
import { getGenOverrides, getPresetRoomList } from '../editor/store.js';
import { Player } from '../entities/Player.js';
import { RemotePlayer } from '../entities/RemotePlayer.js';
import { Enemy } from '../entities/Enemy.js';
import { Projectile } from '../entities/Projectile.js';
import { Hud } from '../ui/hud.js';
import { Wheel } from '../ui/wheel.js';
import { RaidInventory } from '../ui/raidInventory.js';
import { RaidCrosshair } from '../ui/raidCrosshair.js';
import { TEAM_COLORS } from '../ui/lobby.js';
import { h, btn, ui, modal, itemSlot, closeTopOverlay, hasOverlay, toast } from '../ui/dom.js';
import { resolveCombatPointer, RAID_UI_OVERLAY_SELECTOR } from '../systems/raidCombatGate.js';
import { app } from '../app.js';
import { findPath, resetPathBudget } from '../systems/pathfind.js';
import { updateSquads } from '../systems/squadAI.js';
import { getBinds, phaserKeyCode, eventMatchesBind, bindLabel, reloadBinds } from '../systems/keybinds.js';
import { ensureGameplayStats, scanReveals } from '../systems/abilities.js';
import {
  keystoneOnKill, keystoneDamageMul, keystoneOnSpellHit, keystoneBreachMul,
  keystoneContainerNoiseMul, keystoneCarefulBonus, keystoneScavengerEye,
} from '../systems/keystones.js';
import { buildWorldSnapshot, applyWorldSnapshot } from '../systems/worldSnap.js';

const PROP_SOLID = new Set(['barrel', 'pillar', 'lamp_post']);
const PROP_LIGHT = { glowshroom: 26, lamp_post: 44, candles: 22 };
const CONT_TEX = {
  ammo: 'cont_ammo',
  main_small: 'cont_main_small',
  main_big: 'cont_main_big',
  breach: 'cont_breach',
  vault: 'cont_vault',
  weapon: 'cont_weapon',
  crate: 'cont_main_small',
  chest: 'cont_main_big',
  chest_locked: 'cont_main_big',
  armory: 'cont_weapon',
  arcane: 'cont_vault',
  supply: 'cont_main_big',
};
const SEAL_GLYPHS = ['△', '○', '◇'];
const QUICK_CONT = new Set(['ammo', 'main_small', 'crate']);
const FAMILY_TYPES = {
  undead: ['zombie', 'zombie', 'skeleton_archer', 'wraith'],
  machines: ['drone', 'drone', 'golem'],
  beasts: ['crawler', 'crawler', 'hound', 'swarm'],
  cultists: ['cult_gunner', 'cult_gunner', 'cult_caster'],
};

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
    this.biome = rawBiome?.palette ? rawBiome : (BIOMES[resolvedId] || BIOMES.mines);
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
    this.mods = resolveRaidMods(this.training ? { tier: 'standard' } : { tier: cfg.tier, mutators: cfg.mutators, seed: cfg.seed });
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
    this._threeContainer = null;
    this._onThreeResize = null;
    this._onThreeClickLock = null;
    this._graphicsMode = normalizeGraphicsMode(save.data?.settings?.graphicsMode);
    if (cfg.renderer) {
      this.renderer = assertRendererContract(cfg.renderer);
      this.renderer.init(this);
    } else if (this._graphicsMode === '2d') {
      this.renderer = assertRendererContract(new PhaserRaidRenderer(this, {
        quality: save.data?.settings?.graphicsQuality,
      }));
      this.renderer.init(this);
    } else {
      try {
        const container = document.createElement('div');
        container.id = 'game-3d';
        container.className = 'game-3d-layer';
        const gameRoot = document.getElementById('game') || document.body;
        gameRoot.appendChild(container);
        const threeR = new ThreeRaidRenderer({
          container,
          quality: save.data?.settings?.graphicsQuality,
        });
        threeR.init();
        if (!threeR.ready || !threeR.renderer) {
          throw new Error('ThreeRaidRenderer failed to initialize WebGL');
        }
        this.renderer = assertRendererContract(threeR);
        this._threeContainer = container;
        this._onThreeResize = () => {
          threeR.resize(window.innerWidth, window.innerHeight);
        };
        window.addEventListener('resize', this._onThreeResize);
        document.getElementById('app')?.classList.add('raid-3d');
        this._setupFpsControls(threeR);
      } catch (err) {
        console.warn('3D renderer unavailable, falling back to Phaser', err);
        this._teardownFpsControls();
        this._threeContainer?.remove?.();
        this._threeContainer = null;
        document.getElementById('app')?.classList.remove('raid-3d');
        this.renderer = assertRendererContract(new PhaserRaidRenderer(this, {
          quality: save.data?.settings?.graphicsQuality,
        }));
        this.renderer.init(this);
      }
    }

    this.buildMap();
    this.buildProps();
    this.renderer.buildWorld(this.level, this.biome);
    this.buildVision();
    this.buildPlayers();
    this.buildEnemies();
    this.buildExtraction();
    this.buildHud();
    this.buildInput();
    this.buildNet();
    this.computeMiasmaDistances();
    this.initSpecialRooms();
    this.buildQuestSprites();

    document.activeElement?.blur?.();
    this.hud.message(`${this.biome.name}`, 'big');
    if (this.training) this.hud.log('Training Ground — nothing spent is lost.');
    else this.hud.log(this.hasBoss ? 'Something enormous is down here.' : 'Vaults are sealed. Keys only.');
    if (this.mods?.active) this.hud.log(`Modifiers: ${formatRaidModsLabel(this.mods)}`);
    if (this.quest?.title) this.hud.log(this.quest.title);
    sfx.play('descend');
  }

  // ================================================================ world
  buildMap() {
    const lvl = this.level;
    const map = this.make.tilemap({ tileWidth: TILE, tileHeight: TILE, width: lvl.w, height: lvl.h });
    const tileKey = this.biome.id === 'training' ? 'tiles_mines' : `tiles_${this.biome.id}`;
    const tiles = map.addTilesetImage(tileKey, tileKey, TILE, TILE, 0, 0);
    const ground = map.createBlankLayer('ground', tiles).setDepth(0);
    const fog = map.createBlankLayer('fog', tiles).setDepth(5000);
    const rng = new Rng(this.seed + 1);
    for (let y = 0; y < lvl.h; y++)
      for (let x = 0; x < lvl.w; x++) {
        ground.putTileAt(this.tileIndexFor(x, y, rng), x, y, false);
        fog.putTileAt(TILE_IDX.FOG, x, y, false);
      }
    ground.setCollision([TILE_IDX.WALL, TILE_IDX.WALL_FACE, TILE_IDX.WALL_L, TILE_IDX.WALL_R, TILE_IDX.CRACKED]);
    this.map = map;
    this.ground = ground;
    this.fogLayer = fog;
    this.physics.world.setBounds(0, 0, lvl.w * TILE, lvl.h * TILE);
    this.cameras.main.setBounds(0, 0, lvl.w * TILE, lvl.h * TILE);
    this.blockedTiles = new Set(); // tiles occupied by solid props; walkable for vision but not for pathing
    this.passable = (tx, ty) => tx >= 0 && ty >= 0 && tx < lvl.w && ty < lvl.h && !this.solidAt(tx, ty) && !this.blockedTiles.has(ty * lvl.w + tx);
  }

  tileIndexFor(x, y, rng) {
    const lvl = this.level;
    const t = lvl.grid[y * lvl.w + x];
    const below = y + 1 < lvl.h ? lvl.grid[(y + 1) * lvl.w + x] : T.WALL;
    switch (t) {
      case T.WALL:
      case T.VAULT_DOOR: {
        if (!isSolid(below)) return TILE_IDX.WALL_FACE;
        const left = x > 0 ? lvl.grid[y * lvl.w + x - 1] : T.WALL;
        const right = x + 1 < lvl.w ? lvl.grid[y * lvl.w + x + 1] : T.WALL;
        if (!isSolid(right)) return TILE_IDX.WALL_L;
        if (!isSolid(left)) return TILE_IDX.WALL_R;
        return TILE_IDX.WALL;
      }
      case T.CRACK:
        return TILE_IDX.CRACKED;
      case T.WATER:
        return TILE_IDX.WATER;
      case T.RUBBLE:
        return TILE_IDX.RUBBLE;
      case T.VAULT_FLOOR:
        return TILE_IDX.VAULT_FLOOR;
      case T.PAD:
        return TILE_IDX.PAD;
      default: {
        const r = rng.next();
        if (r < 0.06) return TILE_IDX.DETAIL_A;
        if (r < 0.1) return TILE_IDX.DETAIL_B;
        return rng.int(0, 3);
      }
    }
  }

  tileAt(tx, ty) {
    const lvl = this.level;
    if (tx < 0 || ty < 0 || tx >= lvl.w || ty >= lvl.h) return T.WALL;
    return lvl.grid[ty * lvl.w + tx];
  }

  solidAt(tx, ty) {
    if (isSolid(this.tileAt(tx, ty))) return true;
    return this.tempSolid.has(ty * this.level.w + tx);
  }

  setTile(tx, ty, kind) {
    const lvl = this.level;
    lvl.grid[ty * lvl.w + tx] = kind;
    const idx = this.tileIndexFor(tx, ty, this.rng);
    this.ground.putTileAt(idx, tx, ty, true);
    // refresh neighbors' faces
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
      const nx = tx + dx;
      const ny = ty + dy;
      if (nx < 0 || ny < 0 || nx >= lvl.w || ny >= lvl.h) continue;
      if (isSolid(lvl.grid[ny * lvl.w + nx])) this.ground.putTileAt(this.tileIndexFor(nx, ny, this.rng), nx, ny, true);
    }
  }

  containerTex(kind) {
    return CONT_TEX[kind] || CONT_TEX.main_small;
  }

  attachContainerGlint(c) {
    if (c.opened || c.sealed || c.glint) return;
    const glint = this.add.sprite(c.wx, c.wy, 'cont_glint').setDepth(c.wy + 1);
    if (this.anims.exists('cont_glint')) glint.play('cont_glint');
    c.glint = glint;
  }

  hideContainerGlint(c) {
    if (!c?.glint) return;
    c.glint.destroy();
    c.glint = null;
  }

  buildProps() {
    const lvl = this.level;
    this.propGroup = this.physics.add.staticGroup();
    this.staticLights = [];
    this.candleLights = [];
    for (const p of lvl.props || []) {
      const wx = p.x * TILE + 8;
      const wy = p.y * TILE + 8;
      if (PROP_SOLID.has(p.kind)) {
        const s = this.propGroup.create(wx, wy, p.kind).setDepth(wy);
        s.body.setCircle(5, 3, 3);
        s.refreshBody();
        this.blockedTiles.add(p.y * lvl.w + p.x);
      } else this.add.image(wx, wy, p.kind).setDepth(p.kind === 'rail' || p.kind === 'bones' ? 1 : wy);
      if (PROP_LIGHT[p.kind]) {
        const light = { x: wx, y: wy, r: PROP_LIGHT[p.kind], color: p.kind === 'glowshroom' ? 0x7fe3d8 : 0xffd35a, kind: p.kind, dim: false };
        this.staticLights.push(light);
        if (p.kind === 'candles') this.candleLights.push(light);
      }
    }
    for (const c of lvl.containers || []) {
      const wx = c.x * TILE + 8;
      const wy = c.y * TILE + 8;
      const tex = this.containerTex(c.kind);
      const sprite = this.propGroup.create(wx, wy, tex).setDepth(wy);
      sprite.body.setSize(14, 12).setOffset(1, 4);
      sprite.refreshBody();
      this.blockedTiles.add(c.y * lvl.w + c.x);
      const entry = {
        ...c,
        wx,
        wy,
        sprite,
        opened: false,
        xpAwarded: false,
        sealed: !!c.sealed,
        vineLocked: !!c.vineLocked,
        vinesCut: false,
      };
      if (entry.sealed) sprite.setTint(0x6a6578).setAlpha(0.85);
      if (entry.vineLocked) sprite.setTint(0x4a8a5a);
      this.containers.set(c.id, entry);
      if (!entry.sealed) this.attachContainerGlint(entry);
    }
    this.doors = new Map();
    for (const v of lvl.rooms.vaults || []) {
      const tiles = (v.tiles && v.tiles.length) ? v.tiles : (v.door ? [v.door] : []);
      if (!tiles.length) continue;
      const sprites = tiles.map(([dx, dy]) =>
        this.add.image(dx * TILE + 8, dy * TILE + 8, 'vault_door').setDepth(dy * TILE + 16));
      const [dx, dy] = tiles[0];
      this.doors.set(v.id, {
        room: v, tx: dx, ty: dy, tiles, sprites, sprite: sprites[0], open: false,
      });
    }
    this.breaches = new Map();
    for (const b of lvl.rooms.breach || []) {
      this.breaches.set(b.id, { room: b, progress: 0, broken: false, lastNoise: 0 });
      for (const [tx, ty] of b.cracks || []) {
        this.add.image(tx * TILE + 8, ty * TILE + 8, 'jammed_door').setDepth(ty * TILE + 2).setAlpha(0.95);
      }
    }
    this.lorePickups = [];
    for (const l of lvl.lore || []) {
      const wx = l.x * TILE + 8;
      const wy = l.y * TILE + 8;
      const sprite = this.add.image(wx, wy, 'lorepage').setDepth(wy);
      this.lorePickups.push({ id: l.id, x: wx, y: wy, sprite, taken: false, room: l.room || null });
    }
    // Hand maps may still place a generator; rooms gen leaves it null.
    if (lvl.generator && Number.isFinite(lvl.generator.x) && Number.isFinite(lvl.generator.y)) {
      this.gen = { tx: lvl.generator.x, ty: lvl.generator.y, x: lvl.generator.x * TILE + 8, y: lvl.generator.y * TILE + 8 };
      this.gen.sprite = this.propGroup.create(this.gen.x, this.gen.y, 'generator').setDepth(this.gen.y);
      this.gen.sprite.body.setSize(20, 16).setOffset(2, 4);
      this.gen.sprite.refreshBody();
      this.blockedTiles.add(this.gen.ty * lvl.w + this.gen.tx);
      this.generator = this.gen;
    } else {
      this.gen = null;
      this.generator = null;
    }
    this.barsGfx = this.add.graphics().setDepth(3200);
  }

  buildVision() {
    const lvl = this.level;
    this.vision = new Vision(lvl.w, lvl.h, (tx, ty) => blocksSight(this.tileAt(tx, ty)) || this.tempSolid.has(ty * lvl.w + tx) || this.tempSight.has(ty * lvl.w + tx));
    this.explored = this.vision.explored;
    this.coneGfx = this.make.graphics({ add: false });
    this.darkRT = this.add.renderTexture(0, 0, GAME_WIDTH, GAME_HEIGHT).setOrigin(0, 0).setScrollFactor(0).setDepth(5001);
    this.lightImg = this.make.image({ key: 'light', add: false });
    // Fog mask is screen-space (scrollFactor 0). Camera follow + roundPixels finalize
    // scrollX/Y in preRender — after scene.update. Drawing the mask here keeps it in
    // lockstep with the world (avoids 1px shimmer while moving).
    const cam = this.cameras.main;
    const prevPreRender = cam.preRender;
    cam.preRender = (resolution) => {
      prevPreRender.call(cam, resolution);
      this.drawDarknessMask();
    };
  }

  spawnFor(index, team) {
    const sp = this.level.spawns;
    const byTeam = sp[(team - 1) % sp.length];
    return byTeam;
  }

  buildPlayers() {
    const d = save.data;
    const me = this.roster.find((r) => r.id === this.myId) || this.roster[0];
    const usedFree = isFreeLoadoutPending(d);
    this.usedFreeLoadout = usedFree;
    const stats0 = ensureGameplayStats(computeStats(d, null));
    // Free Kit: keep custom save loadout untouched; issue loaners only for this raid instance.
    const inv = new Inventory(usedFree ? { bag: [] } : d.loadout, { slots: stats0.slots, weight: stats0.weight, ammoWeight: stats0.ammoWeight });
    if (usedFree) equipFreeLoadoutLoaners(inv);
    // Between-rounds: drones always start at full HP (incl. Reinforced Hull)
    for (const it of inv.allItems()) {
      if (ITEMS[it.id]?.type === 'drone') restoreDroneHpFull(it);
    }
    const stats = ensureGameplayStats(computeStats(d, inv));
    const sp = this.spawnFor(me.index, me.team);
    const jitter = this.roster.filter((r) => r.team === me.team).indexOf(me);
    const x = sp[0] * TILE + 8 + (jitter % 2) * 14 - 7;
    const y = sp[1] * TILE + 8 + Math.floor(jitter / 2) * 14 - 7;
    // Free Loadout / loaner gear disables Safe Pocket; naked (no loadout) keeps 1 slot via inv.safeSlotCount().
    this.me = new Player(this, {
      id: me.id, name: me.name, team: me.team, x, y, inv, stats,
      noSafePocket: usedFree || (inv.hasLoaner?.() ?? inv.allItems().some((i) => i.loaner)),
      color: TEAM_COLORS[me.team - 1],
    });
    this.physics.add.collider(this.me.sprite, this.ground);
    this.physics.add.collider(this.me.sprite, this.propGroup);
    const cam = this.cameras.main;
    cam.startFollow(this.me.sprite, true, 0.12, 0.12);
    cam.setRoundPixels(true);
    for (const r of this.roster) {
      if (r.id === this.myId) continue;
      const s = this.spawnFor(r.index, r.team);
      const rj = this.roster.filter((x) => x.team === r.team).indexOf(r);
      const rp = new RemotePlayer(this, {
        id: r.id, name: r.name, team: r.team,
        joinSeq: r.joinSeq ?? null,
        x: s[0] * TILE + 8 + (rj % 2) * 14 - 7,
        y: s[1] * TILE + 8 + Math.floor(rj / 2) * 14 - 7,
        color: TEAM_COLORS[r.team - 1],
      });
      this.remote.set(r.id, rp);
    }
  }

  buildEnemies() {
    this.enemyGroup = this.physics.add.group();
    const nestIds = new Set(this.quest?.nestRoomIds || []);
    const nestRooms = (this.level.placedRooms || []).filter((r) => nestIds.has(r.id) || r.type === 'nest_chamber' || r.roomType === 'nest_chamber');
    for (const e of this.level.enemies) {
      let nest = !!e.nest;
      if (!nest && nestRooms.length) {
        nest = nestRooms.some((r) => e.x >= r.x && e.x < r.x + r.w && e.y >= r.y && e.y < r.y + r.h);
      }
      this.addEnemy({ id: e.id, type: e.type, x: e.x * TILE + 8, y: e.y * TILE + 8, nest, isElite: !!(e.elite || e.isElite) });
    }
    this.physics.add.collider(this.enemyGroup, this.ground);
    this.physics.add.collider(this.enemyGroup, this.propGroup);
    this.physics.add.collider(this.enemyGroup, this.enemyGroup);
  }

  addEnemy(data) {
    const e = new Enemy(this, { ...data, remote: !this.isAuthority });
    this.enemies.set(e.id, e);
    if (!e.def.phase) this.enemyGroup.add(e.sprite);
    e.sprite.body.setCircle(Math.max(5, e.def.size / 2 - 2), e.sprite.width / 2 - Math.max(5, e.def.size / 2 - 2), e.sprite.height / 2 - Math.max(5, e.def.size / 2 - 2));
    if (data.boss || e.isBoss) this.boss = e;
    return e;
  }

  // Authority spawn with broadcast.
  spawnEnemy(type, x, y, opts = {}) {
    if (!this.isAuthority) return null;
    const id = 'h' + this.spawnCounter++;
    const isElite = !!(opts?.isElite || opts?.elite);
    const e = this.addEnemy({ id, type, x, y, isElite });
    this.fx.particles(x, y, { count: 6, color: 0x6b6a78, speed: 30, life: 300 });
    this.net?.broadcast({ t: 'ev', k: 'spawn', id, type, x, y, isElite: !!e.isElite });
    return e;
  }

  buildExtraction() {
    this.extractPoints = [];
    for (const e of this.level.extracts || []) {
      if (e.type === 'lift') continue;
      const x = e.x * TILE + 8;
      const y = e.y * TILE + 8;
      const tex = e.type === 'waypoint' ? 'waypoint' : 'hatch'; // exit_small uses hatch pad art
      const sprite = this.add.image(x, y, tex).setDepth(2);
      if (e.type === 'exit_small') sprite.setTint(0xa0d0ff);
      this.extractPoints.push({ id: e.id, type: e.type, tx: e.x, ty: e.y, x, y, sprite, active: false, timer: 0, used: false, waveT: 0 });
    }
  }

  initSpecialRooms() {
    const special = this.level.rooms?.special || this.level.placedRooms || [];
    this.specialRooms = special.map((r) => ({
      ...r,
      type: r.type || r.roomType,
      altarSpot: r.altarSpot || null,
      nextPulse: 2 + Math.random() * 2,
      telegraphing: false,
    }));
    this.specialFlashGfx = this.add.graphics().setDepth(3100);
  }

  buildQuestSprites() {
    this.questSprites = { switches: new Map(), seals: new Map(), pods: new Map(), tree: null, plaque: null, altar: null };
    const q = this.quest;
    if (q?.switches) {
      for (const sw of q.switches) {
        const wx = sw.x * TILE + 8;
        const wy = sw.y * TILE + 8;
        const sprite = this.add.image(wx, wy, sw.on ? 'power_switch_on' : 'power_switch_off').setDepth(wy + 2);
        this.questSprites.switches.set(sw.id, sprite);
      }
    }
    if (q?.heartTree) {
      const wx = q.heartTree.x * TILE + 8;
      const wy = q.heartTree.y * TILE + 8;
      this.questSprites.tree = this.add.image(wx, wy, q.bloomed ? 'heart_tree_bloom' : 'heart_tree').setDepth(wy + 2);
    }
    if (q?.pods) {
      for (let i = 0; i < q.pods.length; i++) {
        const pod = q.pods[i];
        if (pod.looted) continue;
        const wx = pod.x * TILE + 8;
        const wy = pod.y * TILE + 8;
        const sprite = this.add.image(wx, wy, 'seed_pod').setDepth(wy + 2);
        this.questSprites.pods.set(i, sprite);
      }
    }
    if (q?.seals) {
      for (const seal of q.seals) {
        const wx = seal.x * TILE + 8;
        const wy = seal.y * TILE + 8;
        const sprite = this.add.image(wx, wy, seal.lit ? 'seal_plate_lit' : 'seal_plate').setDepth(wy + 2);
        const glyph = this.add.text(wx, wy - 10, SEAL_GLYPHS[seal.symbol] || '?', {
          fontFamily: 'monospace', fontSize: '10px', color: '#f0e6ff', stroke: '#000', strokeThickness: 3,
        }).setOrigin(0.5).setDepth(wy + 3);
        this.questSprites.seals.set(seal.id, { sprite, glyph });
      }
    }
    if (q?.plaque) {
      const wx = q.plaque.x * TILE + 8;
      const wy = q.plaque.y * TILE + 8;
      this.questSprites.plaque = this.add.image(wx, wy, 'plaque').setDepth(wy + 2);
    }
    const altar = this.specialRooms?.find((r) => r.type === 'offering_altar');
    if (altar) {
      const spot = altar.altarSpot;
      const wx = spot ? spot.x * TILE + 8 : (altar.x + altar.w / 2) * TILE;
      const wy = spot ? spot.y * TILE + 8 : (altar.y + altar.h / 2) * TILE;
      this.questSprites.altar = this.add.image(wx, wy, 'offering_altar').setDepth(wy + 2);
      altar.interactX = wx;
      altar.interactY = wy;
    }
    // Mines ore-line reward elevator (own sprite)
    if (q?.rewardSpot) {
      const wx = q.rewardSpot.x * TILE + 8;
      const wy = q.rewardSpot.y * TILE + 8;
      this.questSprites.oreLift = this.add.image(wx, wy, 'ore_elevator').setDepth(wy + 1);
    }
  }

  refreshQuestSprites() {
    const q = this.quest;
    if (!this.questSprites || !q) return;
    for (const sw of q.switches || []) {
      const sp = this.questSprites.switches.get(sw.id);
      if (sp) sp.setTexture(sw.on ? 'power_switch_on' : 'power_switch_off');
    }
    if (this.questSprites.tree && q.heartTree) {
      this.questSprites.tree.setTexture(q.bloomed ? 'heart_tree_bloom' : 'heart_tree');
    }
    for (const [i, sp] of this.questSprites.pods) {
      const pod = q.pods?.[i];
      if (!pod || pod.looted) {
        sp.destroy();
        this.questSprites.pods.delete(i);
      }
    }
    for (const seal of q.seals || []) {
      const entry = this.questSprites.seals.get(seal.id);
      if (entry) entry.sprite.setTexture(seal.lit ? 'seal_plate_lit' : 'seal_plate');
    }
  }

  buildHud() {
    this.hud = new Hud(this);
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
  }

  buildInput() {
    reloadBinds();
    this.applyKeybinds();
    this.prevLeft = false;
    this.prevRight = false;
    this.suppressUseClick = false;
    this.input.mouse?.disableContextMenu();
    this.input.on('wheel', (p, objs, dx, dy) => {
      if (dy !== 0 && !this.isRaidUiBlocking()) this.me.swap();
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
    if (this.spectating && (e.code === 'KeyA' || e.code === 'KeyD' || e.code === 'ArrowLeft' || e.code === 'ArrowRight')) {
      e.preventDefault();
      this.cycleSpectate(e.code === 'KeyD' || e.code === 'ArrowRight' ? 1 : -1);
      return;
    }
    if (eventMatchesBind(e, 'pause')) {
      e.preventDefault();
      this.handleEsc();
    }
  }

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
  }

  // ================================================================ networking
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
      if (m.to === this.myId) this.me.takeDamage(m.dmg, { element: m.el, kx: m.kx, ky: m.ky, source: 'rival' });
      else if (this.isAuthority) net.sendTo(m.to, { ...m, from });
    });
    on('dmg', (m) => {
      this.me.takeDamage(m.amount, { element: m.element, kx: m.kx, ky: m.ky, source: m.source, root: m.root });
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
    on('revived', (m) => this.reviveLocal());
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
    on('becameHost', () => {
      this.isAuthority = true;
      if (this.lastWorldSnap) {
        try { applyWorldSnapshot(this, this.lastWorldSnap); } catch (e) { console.warn('snap apply', e); }
      }
      toast(`You are now the host`);
    });
    on('lobby', () => {
      // Result / party UI listens via stash; raid ignores.
    });
  }

  onEvent(m) {
    switch (m.k) {
      case 'spawn': if (!this.enemies.has(m.id)) this.addEnemy({ id: m.id, type: m.type, x: m.x, y: m.y, isElite: !!(m.isElite || m.elite) }); break;
      case 'eproj': {
        const target = m.o.targetId === this.myId ? this.me : this.remote.get(m.o.targetId);
        this.spawnProjectile({ ...m.o, enemyOwned: true, owner: 'enemy', isBullet: true, targetPlayer: target, netId: m.id });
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
      case 'light': this.addLight(m.x, m.y, m.r, m.ttl, true); break;
      case 'telegraph': {
        const k = m.kind || (m.line ? 'line' : 'circle');
        if (k === 'line') this.telegraphLine(m.x, m.y, m.a, m.len, m.t, true);
        else if (k === 'cone') this.telegraphCone(m.x, m.y, m.a, m.sp, m.r, m.t, true);
        else if (k === 'ring') this.telegraphRing(m.x, m.y, m.ir, m.or, m.t, true);
        else this.telegraphCircle(m.x, m.y, m.r, m.t, true);
        break;
      }
      case 'bossPhase': {
        const b = (m.id && this.enemies.get(m.id)) || this.boss;
        if (b) b.bossPhase = m.phase;
        this.onBossPhaseChange(b || { def: { name: m.name || 'Boss' } }, m.phase, true);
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
  }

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
   */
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
  }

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
  }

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
  }

  markDepartingHostDead() {
    const roster = this.net?.roster || this.roster || [];
    const host = roster.find((r) => r.host && r.id !== this.myId);
    if (!host) return;
    this.markRemoteDead(host.id, { joinSeq: host.joinSeq, name: host.name, lostConn: true });
  }

  /** Kill remotes whose joinSeq/id is no longer in the live roster (mid-raid leave). */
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

  /** After peer-id remap from host migration, re-key remotes by joinSeq. */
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
  }

  bc(msg, except = null) {
    if (this.net && this.isAuthority) this.net.broadcast(msg, except);
  }
  ev(k, data) {
    this.bc({ t: 'ev', k, ...data });
  }
  // Client -> host request (or run directly when we are the authority).
  req(kind, data, direct) {
    if (this.isAuthority) direct();
    else this.net.send({ t: 'interact', kind, ...data });
  }

  // ================================================================ helpers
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

  // ================================================================ noise
  noise(x, y, radius, quiet = false, fromNet = false) {
    if (!fromNet) this.noiseVisual(x, y, radius, 0xffffff, quiet ? 250 : 500);
    if (this.isAuthority) {
      for (const e of this.enemies.values()) e.hear(x, y, radius);
    } else if (!fromNet) this.net.send({ t: 'noise', x: Math.round(x), y: Math.round(y), r: Math.round(radius), q: quiet ? 1 : 0 });
  }

  noiseVisual(x, y, radius, color = 0xffffff, duration = 500) {
    if (radius < 36 || !this.cameras.main.worldView.contains(x, y)) return;
    this.fx.ring(x, y, radius, color, duration, radius > 200 ? 0.35 : 0.2);
  }

  alertEnemies(x, y, radius, target, onlyType = null) {
    for (const e of this.enemies.values()) {
      if (e.dead || e.target) continue;
      if (onlyType && e.type !== onlyType) continue;
      if (Math.hypot(e.x - x, e.y - y) < radius) e.alertTo(target);
    }
  }

  // ================================================================ combat
  spawnProjectile(o) {
    const p = new Projectile(this, o);
    if (!p.netId) {
      this._projSeq = (this._projSeq || 0) + 1;
      p.netId = `lp_${this._projSeq}`;
    }
    this.projectiles.push(p);
    if (o.light) p.lightR = 22;
    return p;
  }

  spawnEnemyProjectile(o) {
    if (!this.isAuthority) return;
    const id = 'ep' + this.spawnCounter++;
    const target = o.targetId === this.myId ? this.me : this.remote.get(o.targetId);
    const p = this.spawnProjectile({ ...o, enemyOwned: true, owner: 'enemy', isBullet: true, targetPlayer: target, netId: id });
    this.bc({ t: 'ev', k: 'eproj', id, o: { x: o.x, y: o.y, angle: o.angle, speed: o.speed, range: o.range, dmg: o.dmg, element: o.element, texture: o.texture, homing: o.homing, targetId: o.targetId, tint: o.tint } });
    return p;
  }

  // Visual replication of another player's shot (including visible bullet projectile in 2D & 3D).
  visualFire(m) {
    if (m.tex === 'melee') {
      const rp = this.remote.get(m.from);
      if (rp) rp.avatar.swing = 1;
      sfx.play('melee', { vol: 0.4 });
      return;
    }
    const is3d = this.renderer?.id === 'three';
    const inView = this.cameras.main.worldView.contains(m.x, m.y);
    if (inView || is3d) {
      const mx = m.x + Math.cos(m.angle) * 4;
      const my = m.y + Math.sin(m.angle) * 4;
      if (inView) this.fx.muzzle(mx, my, m.angle, m.big);
      if (is3d) {
        this.renderer?.spawnFx?.('spark', mx, my, { count: 4, color: 0xffe066, life: 0.14 });
        const trLen = m.range || (m.tex === 'shotgun' ? 96 : 160);
        this.renderer?.spawnFx?.('tracer', mx, my, {
          toX: mx + Math.cos(m.angle || 0) * trLen,
          toY: my + Math.sin(m.angle || 0) * trLen,
          color: m.color ?? 0xffe066,
        });
      }
      const snd = { pistol: 'pistol', shotgun: 'shotgun', rifle: 'rifle', flamer: 'flame', launcher: 'launcher' }[m.tex] || 'pistol';
      if (is3d && this.me) {
        const yaw = this.renderer?.controls?.yaw ?? 0;
        sfx.playAt(snd, mx, my, this.me.x, this.me.y, yaw, { vol: 0.65 });
      } else {
        sfx.play(snd, { vol: 0.5 });
      }
      // Spawn visual-only bullet so remote shots visibly travel on both instances.
      this._vfSeq = (this._vfSeq || 0) + 1;
      this.spawnProjectile({
        x: mx,
        y: my,
        angle: m.angle || 0,
        speed: m.speed || (m.tex === 'shotgun' ? 320 : m.tex === 'rocket' ? 180 : 380),
        range: m.range || (m.tex === 'shotgun' ? 140 : 280),
        dmg: 0,
        visualOnly: true,
        owner: m.from || 'remote',
        isBullet: true,
        texture: m.tex || 'pistol',
        color: m.color ?? 0xffe066,
        netId: `vf_${this._vfSeq}`,
      });
    }
    const rp = this.remote.get(m.from);
    if (rp) rp.avatar.kick = 2;
  }

  netFire(m) {
    if (this.net) this.net.send({ t: 'fire', ...m });
  }

  damageEnemy(e, info) {
    if (e.dead) return;
    if (!this.isAuthority) {
      // Predict visuals locally; the host resolves the hit.
      const mult = damageMultiplier(e.type, info.element, info.isBullet) * (e.coreExposed ? 1.5 : 1);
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
    let amount = armorReduce(e.type, info.amount * mult, info.isBullet, info.ap || 0);
    if (info.status) amount = info.amount * mult;
    if (e.coreExposed) amount *= 1.5;
    const attackerP = info.from === this.myId ? this.me : this.remote.get(info.from);
    if (attackerP?.local) amount *= keystoneDamageMul(attackerP, e);
    if (attackerP && this.mods?.playerDmg !== 1) amount *= this.mods.playerDmg;
    let shatter = false;
    if (e.frozen > 0 && amount >= 8 && !info.status) {
      amount += (magicStatsShatter(e) || 45);
      e.frozen = 0;
      e.freezeStacks = 0;
      e.sprite.clearTint();
      shatter = true;
    }
    if (e.shield > 0 && !info.status) {
      const absorbed = Math.min(e.shield, amount);
      e.shield -= absorbed;
      amount -= absorbed;
    }
    e.hp -= amount;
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
  }

  enemyHitVisual(e, amount, mult, crit, angle, element, immune, shatter = false, status = false) {
    if (!e.visible && !status) {
      e.seenOnce = true;
    }
    if (immune) {
      this.fx.number(e.x, e.y, 'IMMUNE', '#8d899c');
      this.renderer?.spawnFx?.('damage', e.x, e.y, { text: 'IMMUNE', color: '#8d899c', crit: false });
      sfx.play('hit_armor');
      return;
    }
    if (status) {
      if (e.visible && Math.random() < 0.5) this.fx.number(e.x + (Math.random() - 0.5) * 8, e.y, amount, '#ff8c5a');
      return;
    }
    this.fx.flash(e.sprite, 0xffffff, 60);
    const col = mult > 1.2 ? '#ffd35a' : mult < 0.8 ? '#8d899c' : crit ? '#ff6ad5' : '#ffffff';
    const label = mult > 1.2 ? `${amount}!` : amount;
    this.fx.number(e.x + (Math.random() - 0.5) * 6, e.y - 4, label, col, crit || mult > 1.2);
    this.renderer?.spawnFx?.('damage', e.x, e.y, { text: label, color: col, crit: crit || mult > 1.2 });
    const fam = e.def.family;
    const hitCol = fam === 'machines' ? 0xffb469 : fam === 'undead' ? 0x58c45e : fam === 'cultists' ? 0x8c1f2e : 0x9fd3a8;
    this.fx.blood(e.x, e.y, hitCol, angle || 0);
    this.renderer?.spawnFx?.('enemyHit', e.x, e.y, { id: e.id });
    this.renderer?.spawnFx?.('blood', e.x, e.y, { color: hitCol, count: crit ? 10 : 6 });
    sfx.play(mult < 0.8 ? 'hit_armor' : 'hit');
    if (shatter) {
      sfx.play('shatter');
      this.fx.particles(e.x, e.y, { count: 14, color: 0xa8e8ff, speed: 110, life: 400, size: 2 });
      this.renderer?.spawnFx?.('spark', e.x, e.y, { color: 0xa8e8ff, count: 12, life: 0.4 });
    }
    if (amount >= 25 || crit) this.fx.hitStop(crit ? 50 : 30);
  }

  killEnemy(e, from, element) {
    if (!this.isAuthority) return;
    // Training dummies: reset HP, no loot / XP.
    if (this.training && e.def?.dummy) {
      e.hp = e.maxHp;
      e.dead = false;
      this.fx.number(e.x, e.y, 'RESET', '#8d899c');
      return;
    }
    this.ev('die', { id: e.id, from, el: element });
    if (this.mods?.volatile && !e.isBoss) this.volatileBlast(e);
    const def = e.def;
    if (!this.training) {
      const xp = e.isBoss ? 600 : (e.xp ?? def.xp);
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
      const drop = rollBossDrop(this.hostRng, this.biome, luck, { unlockedBlueprints: save.data?.unlockedBlueprints });
      drop.items.forEach((it, i) => this.spawnPickup({ x: e.x + Math.cos(i) * 16, y: e.y + Math.sin(i) * 16, item: it }));
      this.spawnPickup({ x: e.x, y: e.y + 10, credits: drop.credits });
      this.hud.message('BOSS DEFEATED', 'big');
      this.ev('msg', { text: 'BOSS DEFEATED', cls: 'big' });
      save.data.stats.bossKills++;
      this.bossKilled = true;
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
      if (e.nest && this.biome?.id === 'roots') {
        const chance = RULES.quests?.nestSeedDropChance ?? 0.35;
        if (this.hostRng.chance(chance)) {
          this.spawnPickup({ x: e.x, y: e.y - 8, item: makeItem('quest_heart_seed') });
        }
      }
    }
    this.killEnemyVisual(e, from, element);
  }

  /** Volatile mutator: authority-side damage burst when a non-boss enemy dies (FX plays in killEnemyVisual). */
  volatileBlast(e) {
    for (const p of this.livePlayers()) {
      if (Math.hypot(p.x - e.x, p.y - e.y) < 26) this.hurtPlayer(p, 10 * this.dmgScale, { element: 'fire', source: 'volatile' });
    }
  }

  killEnemyVisual(e, from, element) {
    if (e.isElite && !e.dead) this.eliteKills++;
    if (e.isBoss && !e.dead) this.bossKilled = true;
    e.dead = true;
    if (this.mods?.volatile && !e.isBoss) {
      this.fx.particles(e.x, e.y, { count: 14, color: 0xff7a2a, speed: 70, life: 380 });
      this.renderer?.spawnFx?.('explosion', e.x, e.y, { color: 0xff7a2a, count: 14, life: 0.4 });
    }
    if (e.visible || e.isBoss) {
      sfx.play(e.isBoss ? 'roar' : 'death', { vol: e.isBoss ? 1 : 0.6 });
      const fam = e.def.family;
      const deathCol = fam === 'machines' ? 0xffb469 : fam === 'undead' ? 0x58c45e : 0x8c1f2e;
      this.fx.particles(e.x, e.y, { count: e.isBoss ? 40 : 12, color: deathCol, speed: 90, life: 500, size: 2 });
      this.renderer?.spawnFx?.('explosion', e.x, e.y, { color: deathCol, count: e.isBoss ? 22 : 10, life: e.isBoss ? 0.6 : 0.4 });
      this.fx.shake(e.isBoss ? 0.02 : 0.004, e.isBoss ? 500 : 80);
    }
    e.sprite.body.enable = false;
    this.tweens.add({ targets: e.sprite, alpha: 0, scaleX: 0.6, scaleY: 0.6, angle: e.type === 'turret' ? 0 : 90, duration: 350, onComplete: () => { e.sprite.destroy(); this.enemies.delete(e.id); } });
    if (e.isBoss) this.boss = null;
  }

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

  /** Award unscaled container-loot XP; applies local xpMul. No-op in Training Ground. */
  creditLootXp(xp) {
    if (this.training || !xp) return;
    const me = this.me;
    if (!me) return;
    me.xp += Math.round(xp * (me.stats?.xpMul || 1));
  }

  hurtPlayer(p, amount, opts = {}) {
    if (!this.isAuthority) return;
    if (!p) return;
    if (p.decoy) { p.takeDamage?.(amount, opts); return; }
    if (p.local) p.takeDamage(amount, opts);
    else this.net.sendTo(p.id, { t: 'dmg', amount, element: opts.element || 'physical', kx: opts.kx || 0, ky: opts.ky || 0, source: opts.source || 'enemy', root: opts.root || 0 });
  }

  hitRival(o, dmg, element, vx, vy) {
    if (!this.pvp) return;
    if (this.training && !this.trainingFriendlyFire && o.team === this.me.team) return;
    const l = Math.hypot(vx, vy) || 1;
    const msg = { t: 'pvp', to: o.id, dmg: Math.round(dmg * 0.7), el: element, kx: (vx / l) * 80, ky: (vy / l) * 80 };
    if (this.isAuthority) this.net.sendTo(o.id, { ...msg, from: this.myId });
    else this.net.send(msg);
    this.fx.number(o.x, o.y - 6, Math.round(dmg * 0.7), '#ff8b8b');
    this.fx.blood(o.x, o.y, 0x8c1f2e, Math.atan2(vy, vx));
    sfx.play('hit');
  }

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
      hit = true;
      this.damageEnemy(e, { amount: dmg, element, isBullet: false, ap: 0.5, knock, angle: Math.atan2(dy, dx), from: p.id, crit: Math.random() < p.stats.crit });
    }
    // smash small mains / legacy crates with melee
    for (const c of this.containers.values()) {
      if (c.opened || c.sealed || c.vineLocked) continue;
      if (c.kind !== 'crate' && c.kind !== 'main_small') continue;
      if (Math.hypot(c.wx - p.x, c.wy - p.y) > range + 8) continue;
      this.requestOpen(c);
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
        this.hitRival(o, o.downed ? 999 : dmg, element, dx, dy);
        hit = true;
      }
    }
    if (hit) {
      sfx.play('melee_hit');
      this.fx.hitStop(35);
      this.fx.shake(0.004, 60);
    }
  }

  remoteMelee() {}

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
  }

  // ================================================================ spells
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
  }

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
  }

  chronoSlowAt(x, y) {
    for (const z of this.chronoZones || []) {
      if (z.t > 0 && Math.hypot(x - z.x, y - z.y) < z.r) return 0.5;
    }
    return 1;
  }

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
        this.zones.push({ id: 'bog' + Math.random().toString(36).slice(2, 7), x: pt.x, y: pt.y, r: ms.radius || 50, t: ms.duration || 4, heal: 0, root: 0, team: p.team, owner: p.id, dmg: 0, slow: 0.4, sprite: this.add.image(pt.x, pt.y, 'thorn_zone').setDepth(2).setScale(((ms.radius || 50) * 2) / 24).setTint(0x6b8c3a).setAlpha(0.75), tick: 0 });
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
        this.zones.push({ id: 'mire' + Math.random().toString(36).slice(2, 7), x: pt.x, y: pt.y, r: ms.radius || 45, t: ms.duration || 3, heal: 0, root: 0, team: p.team, owner: p.id, dmg: Math.round((ms.dmg ?? ms.dot ?? 6) * stats.spellMul), poison: true, sprite: this.add.image(pt.x, pt.y, 'thorn_zone').setDepth(2).setScale(((ms.radius || 45) * 2) / 24).setTint(0x7dce6b).setAlpha(0.8), tick: 0 });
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
          this.zones.push({ id: 'dash' + Math.random().toString(36).slice(2, 6), x, y, r: 16, t: 3.5, heal: 0, root: 0, team: p.team, owner: p.id, dmg: 0, slow: 0.45, sprite: this.add.image(x, y, 'light_soft').setDepth(2).setTint(0xb06bff).setAlpha(0.45).setScale(0.35), tick: 0 });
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
  }

  raiseWall(cells, ttl, fromNet = false) {
    for (const [tx, ty] of cells) {
      const key = ty * this.level.w + tx;
      if (this.tempSolid.has(key)) continue;
      const sprite = this.physics.add.staticImage(tx * TILE + 8, ty * TILE + 8, 'stone_wall').setDepth(ty * TILE + 8);
      sprite.body.setSize(16, 14).setOffset(0, 1);
      this.tempSolid.set(key, { until: this.time_ + ttl, sprite, collider: null });
      this.fx.particles(tx * TILE + 8, ty * TILE + 8, { count: 6, color: 0xc9a062, speed: 40, life: 300 });
    }
    this.refreshWallColliders();
    if (!fromNet && this.isAuthority) this.ev('wall', { cells, ttl });
  }

  refreshWallColliders() {
    if (this.wallGroup) this.wallGroup.clear(false, false);
    else {
      this.wallGroup = this.physics.add.staticGroup();
      this.physics.add.collider(this.me.sprite, this.wallGroup);
      this.physics.add.collider(this.enemyGroup, this.wallGroup);
    }
    for (const w of this.tempSolid.values()) this.wallGroup.add(w.sprite);
  }

  addZone(zone, fromNet = false) {
    const sprite = this.add.image(zone.x, zone.y, 'thorn_zone').setDepth(2).setScale((zone.r * 2) / 24).setAlpha(0.8);
    this.zones.push({ ...zone, sprite, tick: 0 });
    if (!fromNet && this.isAuthority) this.ev('zone', { zone });
  }

  addBurn(x, y, owner, fromNet = false) {
    const sprite = this.add.sprite(x, y, 'burn').setDepth(2).play('burn_anim');
    this.burns.push({ x, y, owner, t: 3, sprite, tick: 0 });
    if (!fromNet && this.isAuthority) this.ev('burn', { x, y, owner });
  }

  addTrap(x, y, owner, fromNet = false) {
    const id = 'tr' + this.spawnCounter++;
    const sprite = this.add.image(x, y, 'trap').setDepth(2);
    this.traps.push({ id, x, y, owner, sprite });
    if (!fromNet && this.isAuthority) this.ev('trap', { x, y, owner });
  }

  placeTrap(p, item) {
    this.req('trap', { x: p.x, y: p.y, owner: p.id }, () => this.addTrap(p.x, p.y, p.id));
    item.charges = (item.charges ?? 3) - 1;
    if (item.charges <= 0) p.inv.removeUid(item.uid);
    sfx.play('lock');
  }

  addLight(x, y, r, ttl, fromNet = false) {
    this.lights.push({ x, y, r, until: this.time_ + ttl });
    if (!fromNet && this.isAuthority && ttl > 1) this.ev('light', { x, y, r, ttl });
  }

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
    const img = this.add.image(p.x, p.y, tex).setDepth(3000).setScale(0.9);
    const shadow = this.add.image(p.x, p.y + 5, 'shadow').setDepth(2999).setAlpha(0.45).setScale(0.7, 0.35);
    sfx.play('launcher', { vol: 0.4 });
    this.tweens.add({
      targets: img, x: tx, y: ty, angle: 360, duration: 450, ease: 'Quad.easeOut',
      onUpdate: (tw) => {
        const s = 0.9 + Math.sin(tw.progress * Math.PI) * 0.7;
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
  }

  smoke(x, y, ttl) {
    const tx = Math.floor(x / TILE);
    const ty = Math.floor(y / TILE);
    const until = this.time_ + ttl;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) this.tempSight.set((ty + dy) * this.level.w + tx + dx, until);
    for (let i = 0; i < 9; i++) {
      const s = this.add.image(x + (Math.random() - 0.5) * 36, y + (Math.random() - 0.5) * 36, 'light_soft').setDepth(3000).setTint(0x9fa7b3).setAlpha(0.8).setScale(0.6);
      this.tweens.add({ targets: s, alpha: 0, scale: 1.1, duration: ttl * 1000, onComplete: () => s.destroy() });
    }
  }

  _recordTelegraph3d(tg) {
    if (!this._activeTelegraphs) this._activeTelegraphs = [];
    this._tgSeq = (this._tgSeq || 0) + 1;
    const now = this.time_ || 0;
    const dur = Math.max(0.08, tg.duration || 0.5);
    this._activeTelegraphs.push({
      ...tg,
      id: `tg_${this._tgSeq}`,
      startTime: now,
      duration: dur,
      until: now + dur,
    });
  }

  telegraphLine(x, y, a, len, t, fromNet = false) {
    const g = this.add.graphics().setDepth(1);
    g.lineStyle(14, 0xff4040, 0.25);
    g.lineBetween(x, y, x + Math.cos(a) * len, y + Math.sin(a) * len);
    this.tweens.add({ targets: g, alpha: 0, duration: t * 1000, onComplete: () => g.destroy() });
    this._recordTelegraph3d({ shape: 'line', x, y, angle: a, length: len, width: 14, duration: t });
    if (!fromNet && this.isAuthority) this.ev('telegraph', { kind: 'line', line: 1, x, y, a, len, t });
  }

  telegraphCircle(x, y, r, t, fromNet = false) {
    const g = this.add.graphics().setDepth(1);
    g.fillStyle(0xff4040, 0.25);
    g.fillCircle(x, y, r);
    g.lineStyle(1, 0xff6060, 0.8);
    g.strokeCircle(x, y, r);
    this.tweens.add({ targets: g, alpha: 0.2, duration: t * 1000, onComplete: () => g.destroy() });
    this._recordTelegraph3d({ shape: 'circle', x, y, radius: r, duration: t });
    if (!fromNet && this.isAuthority) this.ev('telegraph', { kind: 'circle', line: 0, x, y, r, t });
  }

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
    this._recordTelegraph3d({ shape: 'cone', x, y, angle, spread: spread || 0.7, range, duration: dur });
    if (!fromNet && this.isAuthority) this.ev('telegraph', { kind: 'cone', x, y, a: angle, sp: spread, r: range, t: dur });
  }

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
    this.tweens.add({
      targets: g,
      alpha: { from: 0.95, to: 0.25 },
      duration: Math.max(80, (dur || 0.5) * 1000),
      onComplete: () => g.destroy(),
    });
    this._recordTelegraph3d({ shape: 'ring', x, y, innerR: ir, outerR: or, duration: dur });
    if (!fromNet && this.isAuthority) this.ev('telegraph', { kind: 'ring', x, y, ir, or, t: dur });
  }

  onBossPhaseChange(boss, phase, fromNet = false) {
    const name = boss?.def?.name || boss?.name || 'Boss';
    const p = Math.max(1, Math.min(3, phase | 0));
    this.hud?.message?.(`${name} enters Phase ${p}!`, 'big red');
    this.hud?.log?.(`${name} enters Phase ${p}!`);
    if (save.data?.settings?.shake) this.fx.shake(0.012, 260);
    sfx.play('roar', { vol: 0.75 });
    if (!fromNet && this.isAuthority) {
      this.ev('bossPhase', { id: boss?.id || null, name, phase: p });
    }
  }

  // ================================================================ loot & pickups
  requestOpen(c) {
    if (c.opened || c.opening || c.sealed || (c.vineLocked && !c.vinesCut)) return;
    c.opening = true;
    if (this.isAuthority) this.openContainer(c.id, this.myId, this.me.stats.luck);
    else this.net.send({ t: 'open', id: c.id });
  }

  openContainer(id, by, luck) {
    const c = this.containers.get(id);
    if (!c || c.opened || c.sealed || (c.vineLocked && !c.vinesCut)) return;
    this.markOpened(id);
    this.ev('opened', { id });
    // One-time loot XP for the opener (solo + MP). Never in Training Ground.
    const lootXp = takeContainerLootXp(c, { training: this.training });
    if (lootXp > 0) {
      if (by === this.myId) this.creditLootXp(lootXp);
      else if (by && this.remote.has(by)) this.net.sendTo(by, { t: 'lootXp', xp: lootXp });
    }
    const rng = new Rng((this.seed ^ hashString(id)) >>> 0);
    const quality = (c.quality || 0) + (c.kind === 'vault' || c.kind === 'armory' || c.kind === 'arcane' ? 0.6 : 0);
    let items;
    let credits;
    if (c.presetItems) {
      items = c.presetItems.map((it) => (typeof it === 'string' ? makeItem(it) : { ...it }));
      credits = c.credits || 0;
    } else {
      ({ items, credits } = rollContainer(rng, {
        kind: c.kind,
        biome: this.biome,
        quality,
        luck: (luck || 0) + (this.mods?.lootLuckBonus || 0),
        lootBonus: this.biome.lootBonus,
        unlockedBlueprints: save.data?.unlockedBlueprints,
      }));
      if (c.bonusItems?.length) items.push(...c.bonusItems.map((it) => (typeof it === 'string' ? makeItem(it) : { ...it })));
    }
    if (by === this.myId) keystoneCarefulBonus(this.me, c, items);
    this.noise(c.wx, c.wy, 48 * (this.me?.stats?.noiseMul || 1) * keystoneContainerNoiseMul(this.me), true);
    items.forEach((it, i) => {
      const a = (i / Math.max(1, items.length)) * Math.PI * 2;
      this.spawnPickup({ x: c.wx + Math.cos(a) * 10, y: c.wy + 10 + Math.sin(a) * 6, item: it });
    });
    if (credits) this.spawnPickup({ x: c.wx, y: c.wy + 12, credits });
  }

  markOpened(id) {
    const c = this.containers.get(id);
    if (!c || c.opened) return;
    c.opened = true;
    this.hideContainerGlint(c);
    const smashable = c.kind === 'crate' || c.kind === 'main_small' || c.kind === 'ammo';
    if (smashable) {
      this.fx.particles(c.wx, c.wy, { count: 8, color: 0xc9a26a, speed: 50, life: 350 });
      c.sprite.setAlpha(0.35);
      if (c.sprite.body) c.sprite.body.enable = false;
      this.blockedTiles.delete(c.y * this.level.w + c.x);
    } else {
      c.sprite.setTint(0x888888);
      c.sprite.setAlpha(0.7);
    }
    if (this.cameras.main.worldView.contains(c.wx, c.wy)) sfx.play(smashable ? 'door' : 'chest');
  }

  cutContainerVines(id, fromNet = false) {
    const c = this.containers.get(id);
    if (!c || !c.vineLocked || c.vinesCut) return;
    c.vinesCut = true;
    c.vineLocked = false;
    c.sprite.clearTint();
    this.fx.particles(c.wx, c.wy, { count: 10, color: 0x4a8a5a, speed: 40, life: 350 });
    sfx.play('door', { vol: 0.5 });
    this.attachContainerGlint(c);
    if (!fromNet && this.isAuthority) this.ev('vinesCut', { id });
  }

  spawnPickup(data, fromNet = false) {
    if (!fromNet && !this.isAuthority) {
      this.net.send({ t: 'drop', x: data.x, y: data.y, item: data.item });
      return;
    }
    const id = data.id || 'pk' + this.pickupCounter++;
    const lvl = this.level;
    // keep pickups out of walls
    let x = data.x;
    let y = data.y;
    if (this.solidAt(Math.floor(x / TILE), Math.floor(y / TILE))) {
      const c = this.randomNearbyFloor(x, y, 1);
      if (c) {
        x = c[0] * TILE + 8;
        y = c[1] * TILE + 8;
      }
    }
    let sprite;
    if (data.credits) sprite = this.add.image(x, y, 'credit_icon').setDepth(y);
    else {
      const d = ITEMS[data.item.id];
      const idx = d ? (this.registry.get('iconIndex')[d.icon] ?? 0) : 0;
      sprite = this.add.image(x, y, 'icons', idx).setDepth(y);
      if (d?.type === 'key') sprite.setTexture('key_item');
    }
    sprite.setScale(0.8).setVisible(false);
    this.tweens.add({ targets: sprite, y: y - 3, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.pickups.set(id, { id, x, y, item: data.item, credits: data.credits, sprite, seen: false, born: this.time_ });
    if (!fromNet) this.ev('pickup', { p: { id, x, y, item: data.item, credits: data.credits } });
    void lvl;
  }

  tryTake(pk) {
    if (pk.taken || this.pendingTake.has(pk.id)) return;
    if (pk.item && !this.me.inv.canFitLoot(pk.item)) {
      if (!this.fullMsgT || this.time_ - this.fullMsgT > 2) {
        this.fullMsgT = this.time_;
        this.hud.message('Bag full', 'red');
      }
      return;
    }
    if (this.isAuthority) this.grantPickup(pk.id, this.myId);
    else {
      this.pendingTake.add(pk.id);
      this.net.send({ t: 'take', id: pk.id });
      this.time.delayedCall(1500, () => this.pendingTake.delete(pk.id));
    }
  }

  grantPickup(id, by) {
    const pk = this.pickups.get(id);
    if (!pk || pk.taken) return;
    pk.taken = true;
    this.ev('taken', { id, by });
    this.applyTaken(id, by);
  }

  applyTaken(id, by) {
    const pk = this.pickups.get(id);
    if (!pk) return;
    pk.taken = true;
    this.pickups.delete(id);
    this.pendingTake.delete(id);
    this.tweens.killTweensOf(pk.sprite);
    if (by === this.myId) {
      const me = this.me;
      if (pk.credits) {
        const n = Math.round(pk.credits * me.stats.creditsMul);
        me.credits += n;
        sfx.play('coin');
        this.fx.number(pk.x, pk.y, `${n}`, '#ffd35a');
      } else {
        const left = me.inv.addLoot(pk.item);
        if (left > 0) {
          // couldn't fit after all: put it back
          pk.taken = false;
          this.spawnPickup({ x: pk.x, y: pk.y, item: { ...pk.item, qty: left } });
        }
        me.onEquipChanged?.();
        const d = ITEMS[pk.item.id];
        sfx.play(d.type === 'gun' || d.type === 'magic' || d.type === 'key' ? 'item' : 'pickup', { vol: 0.7 });
        this.hud.log(`+ ${itemName(pk.item)}${pk.item.qty > 1 ? ' x' + pk.item.qty : ''}`);
        if (d.type === 'key') this.hud.message(`Vault key: ${itemName(pk.item)}`, 'codex');
        if (this.raidInv.open) this.raidInv.render();
      }
      this.tweens.add({ targets: pk.sprite, y: pk.sprite.y - 10, alpha: 0, duration: 200, onComplete: () => pk.sprite.destroy() });
    } else pk.sprite.destroy();
  }

  dropItem(item, qty) {
    if (!item) return;
    const want = qty == null ? item.qty : qty;
    // Items already in inventory (normal drop) vs overflow from mid-raid detach (raw makeItem).
    let it = this.me.inv.find(item.uid) ? this.me.inv.removeUid(item.uid, want) : null;
    if (!it) it = { ...item, qty: want };
    if (!it || !(it.qty > 0)) return;
    this.me.onEquipChanged();
    const a = this.me.aim;
    this.spawnPickup({ x: this.me.x + Math.cos(a) * 14, y: this.me.y + Math.sin(a) * 14, item: it });
    sfx.play('door', { vol: 0.4 });
  }

  /** Block weapon fire / melee while raid UI overlays are up; clear latch on open. */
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

  readLore(item) {
    this.me.inv.removeUid(item.uid, 1);
    this.unlockLore();
  }

  unlockLore(opts = {}) {
    const d = save.data;
    const pool = LORE.filter((l) => !d.lore.includes(l.id));
    let candidates = pool.filter((l) => l.map === this.biome.id);
    if (opts.room) {
      const roomMatch = candidates.filter((l) => l.room === opts.room);
      if (roomMatch.length) candidates = roomMatch;
    }
    if (!candidates.length) candidates = pool;
    const pick = candidates[0];
    if (!pick) {
      this.hud.message('A page you already know', '');
      return;
    }
    d.lore.push(pick.id);
    save.commit();
    this.loreFound = (this.loreFound || 0) + 1;
    this.hud.message(`Journal page: ${pick.title}`, 'codex');
    sfx.play('codex');
  }

  // ================================================================ doors, breach, generator, extraction
  openDoor(id, by, fromNet = false) {
    const door = this.doors.get(id);
    if (!door || door.open) return;
    if (this.isAuthority && !fromNet) {
      // validate: the opener must have told us they have a key (trust); host-side we just open
    }
    door.open = true;
    const tiles = (door.tiles && door.tiles.length) ? door.tiles : [[door.tx, door.ty]];
    for (const [tx, ty] of tiles) this.setTile(tx, ty, T.VAULT_FLOOR);
    const sprites = (door.sprites && door.sprites.length) ? door.sprites : (door.sprite ? [door.sprite] : []);
    for (const sprite of sprites) {
      this.tweens.add({
        targets: sprite, alpha: 0, y: sprite.y - 6, duration: 600,
        onComplete: () => sprite.destroy(),
      });
    }
    sfx.play('unlock');
    this.fx.shake(0.004, 200);
    if (!fromNet && this.isAuthority) this.ev('door', { id, by });
    if (by === this.myId) this.hud.message('Door unlocked', 'codex');
  }

  tryOpenDoor(door) {
    const kind = door.room?.kind || 'vault';
    const need = KEY_FOR_DOOR[kind] || 'key_boss';
    const key = findKey(this.me.inv, { id: need, map: kind === 'vault' ? this.biome.id : null });
    if (!key) {
      sfx.play('deny');
      this.hud.message(`Sealed. Needs a ${doorLabel(kind, this.biome.name)} key.`, 'red');
      return;
    }
    spendKey(this.me.inv, key);
    if (this.isAuthority) this.openDoor(door.room.id, this.myId);
    else {
      this.net.send({ t: 'interact', kind: 'door', id: door.room.id });
    }
  }

  breachTick(id, amount, x, y) {
    const b = this.breaches.get(id);
    if (!b || b.broken) return;
    b.progress = Math.min(1, b.progress + amount);
    this.ev('breach', { id, progress: b.progress, x, y });
    if (b.progress >= 1) this.breachRoom(id);
  }

  breachFeedback(x, y) {
    if (!this.cameras.main.worldView.contains(x, y)) return;
    sfx.play('breach');
    this.fx.particles(x, y, { count: 5, color: 0x6b6a78, speed: 40, life: 250 });
  }

  breachRoom(id, fromNet = false) {
    const b = this.breaches.get(id);
    if (!b || b.broken) return;
    b.broken = true;
    for (const [tx, ty] of b.room.cracks) {
      this.setTile(tx, ty, T.RUBBLE);
      this.fx.particles(tx * TILE + 8, ty * TILE + 8, { count: 14, color: 0x6b6a78, speed: 70, life: 500, size: 2 });
    }
    sfx.play('collapse');
    this.fx.shake(0.012, 300);
    // Quiet feedback only — no loud floating popup (Round 4).
    if (this.isAuthority) this.noise(b.room.cracks[0][0] * TILE, b.room.cracks[0][1] * TILE, 400, false, fromNet);
    if (!fromNet && this.isAuthority) this.ev('breached', { id });
  }

  startGenerator(fromNet = false) {
    // Portals/lifts removed; keep a no-op stub for hand maps / legacy net events.
    if (!this.gen || this.generatorOn) return;
    this.generatorOn = true;
    this.gen.sprite?.setTint(0xb8ff7a);
    this.staticLights.push({ x: this.gen.x, y: this.gen.y, r: 70, color: 0xffd35a });
    if (this.isAuthority && !fromNet) this.ev('generator', {});
  }

  tryActivateHatch(e) {
    const key = findKey(this.me.inv, { hatch: true });
    if (!key) {
      sfx.play('deny');
      this.hud.message('Needs a hatch key', 'red');
      return;
    }
    spendKey(this.me.inv, key);
    if (this.raidInv.open) this.raidInv.render();
    // Host trusts remote hatch-key spend (same model as vault keys).
    this.req('extract', { id: e.id }, () => this.activateExtract(e.id, this.myId));
  }

  activateExtract(id, by = this.myId) {
    const e = this.extractPoints.find((x) => x.id === id);
    // Extracts are reusable — only block while a cycle is already active.
    if (!e || e.active) return;
    if (e.type === 'lift') return;
    const Ex = RULES.extract;
    e.active = true;
    e.used = false;
    const st = this.me?.stats || {};
    if (e.type === 'waypoint') {
      e.timer = (this.solo ? Ex.waypointSolo : Ex.waypointMp) * (st.extractTimerMul || 1);
    } else {
      e.timer = (Ex.hatchOpen ?? 30) + (st.hatchTimeBonus || 0);
    }
    e.waveT = 0;
    if (e.type === 'hatch' || e.type === 'exit_small') this.hatchOpenUntil = this.time_ + e.timer;
    this.applyExtractState({ id, active: true, timer: e.timer });
    this.ev('extract', { id, active: true, timer: e.timer });
    if (e.type === 'waypoint') {
      this.noise(e.x, e.y, (Ex.activateNoise?.waypoint ?? 520) * (this.me?.stats?.extractNoiseMul || 1));
      const c = this.randomFloorFarFromPlayers(10, 22);
      if (c) this.spawnPack(c[0] * TILE + 8, c[1] * TILE + 8, 3);
      for (const en of this.enemies.values()) if (!en.dead && Math.hypot(en.x - e.x, en.y - e.y) < 400) en.hear(e.x, e.y, 999);
    } else {
      this.noise(e.x, e.y, (Ex.activateNoise?.hatch ?? 180) * (this.me?.stats?.extractNoiseMul || 1));
      void by;
    }
  }

  isHatchLike(e) {
    return e && (e.type === 'hatch' || e.type === 'exit_small');
  }

  applyExtractState(m) {
    const e = this.extractPoints.find((x) => x.id === m.id);
    if (!e) return;
    e.active = m.active;
    e.used = !!m.used;
    e.timer = m.timer;
    e.startT = this.time_;
    if (m.active) {
      if (this.isHatchLike(e)) this.hatchOpenUntil = this.time_ + m.timer;
      sfx.play(e.type === 'waypoint' ? 'siren' : 'generator');
      // No loud floating popup (Round 4); hatch timer still shows in the HUD hazard line.
      e.sprite.setTint(this.isHatchLike(e) ? 0x7fd0ff : 0xffd35a);
    } else {
      e.sprite.clearTint();
      if (e.type === 'exit_small') e.sprite.setTint(0xa0d0ff);
    }
  }

  extractDone(id, fromNet = false) {
    const e = this.extractPoints.find((x) => x.id === id);
    if (!e) return;
    // All extract types reset after their cycle so they can be triggered again.
    if (this.isHatchLike(e)) {
      this.closeHatch(id, fromNet);
      return;
    }
    // Waypoint: extract anyone still in the zone, then reset to reusable.
    const me = this.me;
    const r = RULES.extract.radiusWaypoint ?? 26;
    if (!me.dead && !me.extracted && !me.downed && Math.hypot(me.x - e.x, me.y - e.y) < r) {
      this.extractLocal('Waypoint');
    }
    // Authority broadcasts extractDone so peers extract+reset together.
    this.resetExtract(id, true);
    if (!fromNet && this.isAuthority) this.ev('extractDone', { id });
  }

  /** Clear active/used so the extract can be triggered again (solo + MP). */
  resetExtract(id, fromNet = false) {
    const e = this.extractPoints.find((x) => x.id === id);
    if (!e) return;
    e.active = false;
    e.used = false;
    e.timer = 0;
    e.waveT = 0;
    e.sprite.clearTint();
    if (e.type === 'exit_small') e.sprite.setTint(0xa0d0ff);
    if (this.isHatchLike(e)) this.hatchOpenUntil = 0;
    if (!fromNet && this.isAuthority) this.ev('extractReset', { id });
  }

  closeHatch(id, fromNet = false) {
    const e = this.extractPoints.find((x) => x.id === id);
    if (!this.isHatchLike(e)) return;
    e.active = false;
    e.used = false;
    e.timer = 0;
    e.sprite.clearTint();
    if (e.type === 'exit_small') e.sprite.setTint(0xa0d0ff);
    this.hatchOpenUntil = 0;
    if (!fromNet && this.isAuthority) this.ev('hatchClose', { id });
    this.hud.log(e.type === 'exit_small' ? 'The exit seals shut' : 'The hatch seals shut');
  }

  openPortal(/* id, tx, ty, ttl, fromNet */) {
    // Portals removed from rooms mode; stub kept for legacy net events.
  }

  closePortal(/* id, fromNet */) {
    // no-op
  }

  spawnPack(x, y, count) {
    count = Math.max(1, Math.round(count * (this.mods?.packMul || 1)));
    const fam = this.hostRng.weighted(this.biome.families);
    const vetChance = this.mods?.active ? Math.min(0.45, 0.08 * (this.mods.eliteMul || 1)) : 0;
    for (let i = 0; i < count; i++) {
      const type = this.hostRng.pick(FAMILY_TYPES[fam]);
      const c = this.randomNearbyFloor(x, y, 2);
      if (!c) continue;
      if (type === 'swarm') for (let s = 0; s < 3; s++) this.spawnEnemy(type, c[0] * TILE + 8 + s * 4, c[1] * TILE + 8);
      else this.spawnEnemy(type, c[0] * TILE + 8, c[1] * TILE + 8, vetChance > 0 && this.hostRng.chance(vetChance) ? { isElite: true } : {});
    }
  }

  // ================================================================ hazards
  computeMiasmaDistances() {
    const lvl = this.level;
    const dist = new Int32Array(lvl.w * lvl.h).fill(-1);
    const q = [[lvl.miasmaOrigin.x, lvl.miasmaOrigin.y]];
    dist[lvl.miasmaOrigin.y * lvl.w + lvl.miasmaOrigin.x] = 0;
    while (q.length) {
      const [x, y] = q.shift();
      const d = dist[y * lvl.w + x];
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= lvl.w || ny >= lvl.h) continue;
        const i = ny * lvl.w + nx;
        if (dist[i] >= 0 || isSolid(lvl.grid[i])) continue;
        dist[i] = d + 1;
        q.push([nx, ny]);
      }
    }
    this.miasmaDist = dist;
    this.miasma = new Uint8Array(lvl.w * lvl.h);
    this.miasmaGfx = this.add.graphics().setDepth(4900);
    this.waterSeeds = [];
    for (let i = 0; i < lvl.grid.length; i++) if (lvl.grid[i] === T.WATER) this.waterSeeds.push(i);
    this.hazardStart = RULES.hazard.startByBiome[this.biome.id] ?? 300;
  }

  setHazard(level, fromNet = false) {
    if (level <= this.hazardLevel && fromNet) return;
    this.hazardLevel = level;
    const lvl = this.level;
    const radius = level * 3;
    let any = false;
    for (let i = 0; i < this.miasma.length; i++) {
      const on = this.miasmaDist[i] >= 0 && this.miasmaDist[i] <= radius;
      this.miasma[i] = on ? 1 : 0;
      any = any || on;
    }
    this.drawMiasma();
    if (this.biome.hazard === 'flood' && level >= 2) {
      // flood: water patches grow one ring per level
      const next = [];
      for (const i of this.waterSeeds) {
        const x = i % lvl.w;
        const y = Math.floor(i / lvl.w);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx;
          const ny = y + dy;
          const j = ny * lvl.w + nx;
          if (nx < 1 || ny < 1 || nx >= lvl.w - 1 || ny >= lvl.h - 1) continue;
          if (lvl.grid[j] === T.FLOOR) {
            lvl.grid[j] = T.WATER;
            this.ground.putTileAt(TILE_IDX.WATER, nx, ny, false);
            next.push(j);
          }
        }
      }
      this.waterSeeds.push(...next);
      if (next.length) this.hud.message('The water is rising', 'red');
    }
    if (level === 1) {
      this.hud.message('MIASMA RISING: the deep is filling with violet air', 'big red');
      sfx.play('siren');
    }
    this.hazardText = `Miasma level ${level}`;
    if (!fromNet) this.ev('hazard', { level });
  }

  drawMiasma() {
    const g = this.miasmaGfx;
    g.clear();
    const lvl = this.level;
    g.fillStyle(0x7a4ac0, 0.35);
    const view = this.cameras.main.worldView;
    const x0 = Math.max(0, Math.floor(view.x / TILE) - 1);
    const y0 = Math.max(0, Math.floor(view.y / TILE) - 1);
    const x1 = Math.min(lvl.w - 1, Math.ceil((view.x + view.width) / TILE) + 1);
    const y1 = Math.min(lvl.h - 1, Math.ceil((view.y + view.height) / TILE) + 1);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (this.miasma[y * lvl.w + x]) g.fillRect(x * TILE, y * TILE, TILE, TILE);
  }

  cavein(x, y, fromNet = false) {
    this.telegraphCircle(x, y, 20, 1.0, true);
    if (!fromNet && this.isAuthority) this.ev('cavein', { x, y });
    this.time.delayedCall(1000, () => {
      if (this.finished) return;
      this.fx.particles(x, y, { count: 12, color: 0x6b6a78, speed: 60, life: 400, size: 2 });
      this.fx.shake(0.006, 200);
      sfx.play('collapse', { vol: 0.6 });
      const me = this.me;
      if (!me.dead && Math.hypot(me.x - x, me.y - y) < 20) me.takeDamage(25, { source: 'cave-in' });
      const tx = Math.floor(x / TILE);
      const ty = Math.floor(y / TILE);
      if (this.tileAt(tx, ty) === T.FLOOR) {
        this.level.grid[ty * this.level.w + tx] = T.RUBBLE;
        this.ground.putTileAt(TILE_IDX.RUBBLE, tx, ty, false);
      }
    });
  }

  // ================================================================ update loop
  update(time, delta) {
    if (this.finished) return;
    let dt = Math.min(0.05, delta / 1000);
    if (this.paused) dt = 0;
    this.fx.update();
    if (this.fx.hitStopUntil) dt *= 0.05;
    this.time_ += dt;
    const me = this.me;
    if (this.spectating) {
      this.handleSpectateInput();
      this.updateEntities(dt);
      if (this.isAuthority) this.authorityTick(dt);
      this.updateZones(dt);
      this.updateSpecialRooms(dt);
      this.updatePickups(dt);
      this.updateCamera(dt);
      this.sync3dRenderer(dt, delta);
      this.updateVision();
      this.updateVisibility();
      this.drawBars();
      this.objectiveText = questHudText(this.quest) || '';
      this.hud.update(me, this);
      this.syncCrosshair(dt, null);
      this.netTick();
      this.cleanupTemp();
      this.checkSpectateRaidEnd();
      return;
    }
    this.wheelInput();
    const input = this.gatherInput();
    if (!this.paused) me.update(dt, input);
    this.handleInteraction(dt, input);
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
    this.sync3dRenderer(dt, delta);
    this.drawBars();
    this.objectiveText = questHudText(this.quest) || '';
    this.hud.update(me, this);
    this.syncCrosshair(dt, input);
    this.netTick();
    if (this.hazardLevel && this.time_ - (this.lastMiasmaDraw || 0) > 0.3) {
      this.lastMiasmaDraw = this.time_;
      this.drawMiasma();
    }
    this.cleanupTemp();
  }

  /** Wire pointer-lock mouse-look for live 3D raids. */
  _setupFpsControls(threeR) {
    if (!threeR?.controls) return;
    const lockEl = threeR.renderer?.domElement || this.game?.canvas || document.body;
    // Seed yaw from whatever aim the player currently has (usually 0 at spawn).
    if (this.me) threeR.controls.yaw = yawFromAim(this.me.aim || 0);
    threeR.controls.attachPointerLock(lockEl, {
      isOverlayOpen: () => this.isRaidUiBlocking() || !!this.finished || !!this.me?.dead || !!this.me?.extracted || !!this.spectating,
      onLockChange: (locked) => {
        if (!locked) this.blockCombatInput();
      },
    });
    this._onThreeClickLock = (e) => {
      if (this.renderer?.id !== 'three') return;
      if (this.isRaidUiBlocking() || this.finished || this.me?.dead || this.me?.extracted) return;
      // Don't steal clicks from HUD / inventory / pause buttons.
      if (e?.target?.closest?.('#ui')) return;
      this.renderer.controls?.requestPointerLock?.();
    };
    window.addEventListener('pointerdown', this._onThreeClickLock, true);
    this._onThreeJumpKey = (e) => {
      if (this.renderer?.id !== 'three' || e.repeat) return;
      if (e.code === 'KeyC' && !this.isRaidUiBlocking() && !this.finished && !this.spectating && !this.me?.dead) {
        this._jumpQueued = true;
      }
    };
    window.addEventListener('keydown', this._onThreeJumpKey);
    // Automatically lock cursor when entering a 3D raid (safe no-op if browser requires a click).
    threeR.controls.requestPointerLock();
    this._wasUiBlocking = this.isRaidUiBlocking();
    if (typeof document !== 'undefined' && !this._lockHintEl) {
      const hint = document.createElement('div');
      hint.className = 'raid-lock-hint';
      hint.textContent = 'Click to resume mouse-look';
      hint.hidden = true;
      (document.getElementById('app') || document.body).appendChild(hint);
      this._lockHintEl = hint;
    }
    if (typeof document !== 'undefined' && !this._damageFlashEl) {
      const fl = document.createElement('div');
      fl.className = 'raid-damage-flash';
      (document.getElementById('app') || document.body).appendChild(fl);
      this._damageFlashEl = fl;
    }
  }

  _teardownFpsControls() {
    if (this._onThreeClickLock) {
      window.removeEventListener('pointerdown', this._onThreeClickLock, true);
      this._onThreeClickLock = null;
    }
    if (this._onThreeJumpKey) {
      window.removeEventListener('keydown', this._onThreeJumpKey);
      this._onThreeJumpKey = null;
    }
    this._lockHintEl?.remove?.();
    this._lockHintEl = null;
    this._damageFlashEl?.remove?.();
    this._damageFlashEl = null;
    try {
      this.renderer?.controls?.releasePointerLock?.();
      this.renderer?.controls?.detachPointerLock?.();
    } catch (_) { /* ignore */ }
    document.getElementById('app')?.classList.remove('raid-3d');
  }

  /** Sync live entity, telegraph, light, fog, viewmodel, and camera state to ThreeRaidRenderer. */
  sync3dRenderer(dt = 0, deltaMs = 16.6) {
    const r = this.renderer;
    if (!r || r.id !== 'three' || !r.ready) return;
    const me = this.me;
    if (!me) return;
    const uiBlocking = this.isRaidUiBlocking();
    // Drop pointer lock whenever a UI overlay is open; auto-relock when it closes.
    if (r.controls?.locked && uiBlocking) {
      r.controls.releasePointerLock();
    } else if (this._wasUiBlocking && !uiBlocking && !this.finished && !me.dead && !me.extracted && !this.spectating) {
      r.controls?.requestPointerLock?.();
    }
    this._wasUiBlocking = uiBlocking;
    if (this._lockHintEl) {
      const showHint = !r.controls?.locked && !uiBlocking && !this.finished && !me.dead && !me.extracted && !this.spectating;
      this._lockHintEl.hidden = !showHint;
    }
    // Red vignette flash when player loses HP in 3D.
    if (this._lastHp3d != null && me.hp < this._lastHp3d && this._damageFlashEl) {
      this._dmgFlash = Math.min(1, (this._dmgFlash || 0) + 0.75);
    }
    this._lastHp3d = me.hp;
    if (this._damageFlashEl && (this._dmgFlash || 0) > 0) {
      this._dmgFlash = Math.max(0, this._dmgFlash - dt * 3.2);
      this._damageFlashEl.style.opacity = String(this._dmgFlash);
    }
    const w = me.weapon?.();
    const wDef = w ? ITEMS[w.id] : null;
    const vmType = weaponViewmodelType(wDef);
    const vmTier = wDef?.tier ?? 1;
    const vmEl = wDef?.element;
    const vmKey = `${vmType}:${w?.id || ''}:${vmTier}:${vmEl || ''}`;
    if (this._vmKey !== vmKey || r.viewmodelType !== vmType) {
      this._vmKey = vmKey;
      r.setWeaponViewmodel(vmType, { tier: vmTier, element: vmEl });
    }
    if (Array.isArray(this._activeTelegraphs) && this._activeTelegraphs.length) {
      const now = this.time_ || 0;
      this._activeTelegraphs = this._activeTelegraphs.filter((tg) => tg && tg.until > now);
    }
    const snap = buildLive3dSnapshot(this);
    r.syncEntities(snap, {
      dt,
      time: this.time_,
      mods: this.mods,
      inMiasma: !!me.inMiasma,
    });
    const isSpec = !!(this.spectating || (me.dead && !this.solo));
    const camActor = isSpec ? (this.spectateTarget() || me) : me;
    const yaw = isSpec ? yawFromAim(camActor.aim || 0) : (r.controls?.yaw ?? yawFromAim(me.aim || 0));
    const pitch = isSpec ? 0 : ((r.controls?.pitch ?? 0) + (this._vmRecoil || 0) * 0.025);
    const bob = isSpec ? { x: 0, y: 0 } : (r.controls?.headBobOffset?.(Math.hypot(me.vx || 0, me.vy || 0) / 16, this.time_) || { x: 0, y: 0 });
    if (r.viewmodel) r.viewmodel.visible = !isSpec;
    if (isSpec && r.controls?.locked) r.controls.releasePointerLock();
    this._vmRecoil = isSpec ? 0 : Math.max(0, (this._vmRecoil || 0) - dt * 8);
    const isSprinting = !isSpec && Boolean(me.sprinting);
    const roll = (!isSpec && me.dodging > 0) ? 0.09 : 0;
    if (!this._vbody) this._vbody = createVerticalBody(0);
    const groundY = sampleElevation(r.elevationMap, camActor.x, camActor.y);
    const jumpNow = !isSpec && Boolean(this._jumpQueued);
    this._jumpQueued = false;
    stepVerticalBody(this._vbody, dt, groundY, jumpNow);
    const eyeHeight = EYE_HEIGHT_BASE + this._vbody.y;
    r.updateCamera({
      x: camActor.x,
      y: camActor.y,
      eyeHeight,
      yaw,
      pitch,
      roll,
      sprinting: isSprinting,
      bobX: bob.x,
      bobY: bob.y,
      recoil: this._vmRecoil,
      reloadT: isSpec ? 0 : (me.reloadProgress?.() || 0),
      dt,
      dtMs: deltaMs,
    });
    // One-time advisory hint if sustained FPS < 30 on Standard quality (never auto-switches).
    if (!this._suggestedLow && r.quality?.mode === 'standard') {
      this._perfCheckT = (this._perfCheckT || 0) + dt;
      if (this._perfCheckT >= 1.0) {
        this._perfCheckT = 0;
        if (r.perf?.shouldSuggestLow?.()) {
          this._suggestedLow = true;
          this.hud?.log?.('Tip: Low 3D FPS detected — try switching 3D Quality to Low in Settings.');
          this.hud?.message?.('Low FPS? Try 3D Quality: Low in Settings', 'small');
        }
      }
    }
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
    if (fired) this._vmRecoil = 1;
    this.crosshair.sync({
      raidActive: true,
      centered: this.renderer?.id === 'three',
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
    const gated = resolveCombatPointer({
      uiBlocking,
      pointerOverUi,
      suppressUseClick: this.suppressUseClick,
      leftDown: !!p.leftButtonDown(),
      rightDown: !!p.rightButtonDown(),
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
      uiBlock: gated.uiBlock,
    };
    for (let i = 0; i < 6; i++) {
      if (just(`quick${i + 1}`)) { input.quickSlotJust = i; break; }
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

    // Live 3D: camera-relative WASD + mouse-look aim (pointer-lock yaw/pitch).
    if (this.renderer?.id === 'three' && this.renderer.controls && !(DEBUG && this.autoPath)) {
      const ctrl = this.renderer.controls;
      const keys = {
        forward: down('up'),
        back: down('down'),
        left: down('left'),
        right: down('right'),
      };
      const move = moveAxesFromLook(ctrl.moveVectorFromKeys(keys));
      input.mx = move.mx;
      input.my = move.my;
      if (!(DEBUG && this.autoAim)) {
        const ap = aimPointFromYaw(this.me.x, this.me.y, ctrl.yaw, 160);
        input.aimX = ap.aimX;
        input.aimY = ap.aimY;
        world.x = ap.aimX;
        world.y = ap.aimY;
        this.me.aim = ap.aim;
      }
    }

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
    const qDown = !!k.quickUse?.isDown;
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
  }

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

  interactKey() {
    return bindLabel('interact');
  }

  // ------------------------------------------------------------ interaction (E / F)
  handleInteraction(dt, input) {
    const me = this.me;
    this.breachTarget = null;
    if (me.dead || me.extracted) {
      this.hud.prompt(null);
      return;
    }
    if (me.downed) {
      this.hud.prompt(`<b>DOWNED</b> · bleeding out in ${Math.ceil(me.bleed)}s · a squadmate can revive you`);
      return;
    }
    const near = (x, y, r) => Math.hypot(x - me.x, y - me.y) < r;
    const Ix = RULES.interact || {};
    const Ex = RULES.extract || {};
    const E = this.interactKey();
    let prompt = null;
    let action = null;
    let holdTime = 0;
    let holdUsesInteract = true;
    // Quest objects win the E prompt over nearby containers.
    {
      let qPrompt = null;
      try {
        qPrompt = this.questPrompt(near);
      } catch (err) {
        console.error('questPrompt failed', err);
      }
      if (qPrompt) {
        prompt = qPrompt.prompt;
        action = qPrompt.action;
        holdTime = qPrompt.holdTime || 0;
      }
    }
    // offering altar (picker)
    if (!action) {
      const altar = this.specialRooms?.find((r) => r.type === 'offering_altar');
      if (altar) {
        const ax = altar.interactX ?? (altar.altarSpot ? altar.altarSpot.x * TILE + 8 : (altar.x + altar.w / 2) * TILE);
        const ay = altar.interactY ?? (altar.altarSpot ? altar.altarSpot.y * TILE + 8 : (altar.y + altar.h / 2) * TILE);
        if (near(ax, ay, 28)) {
          if (this.altarUsed) {
            prompt = '<b>Offering Altar</b> · already accepted an offering this raid';
          } else if (!me.inv.bagCount()) {
            prompt = 'Empty altar · put an offering in your <b>bag</b>';
          } else {
            prompt = `Press <b>${E}</b> to choose an offering`;
            action = () => this.openAltarPicker();
          }
        }
      }
    }
    // containers
    if (!action) for (const c of this.containers.values()) {
      if (c.opened || !near(c.wx, c.wy, Ix.radiusDefault ?? 26)) continue;
      if (c.sealed) {
        prompt = '<b>Sealed reliquary</b> · light the seals first';
        break;
      }
      if (c.vineLocked && !c.vinesCut) {
        holdTime = Ix.jammedDoorHold ?? 1.8;
        prompt = `Hold <b>${E}</b> to cut the vines (crowbar)`;
        action = () => this.req('cutVines', { id: c.id }, () => this.cutContainerVines(c.id));
        break;
      }
      if (c.kind === 'vault' || c.kind === 'armory' || c.kind === 'arcane' || c.kind === 'supply') {
        holdTime = (Ix.chestHold ?? 0.7) * (me.stats.containerTimeMul || 1);
        prompt = `Hold <b>${E}</b> to open ${c.kind === 'vault' ? 'vault cache' : c.kind + ' cache'}`;
        action = () => this.requestOpen(c);
      } else if (QUICK_CONT.has(c.kind)) {
        holdTime = 0;
        prompt = c.kind === 'ammo' ? `Press <b>${E}</b> to open ammo cache` : `Press <b>${E}</b> to open container`;
        action = () => this.requestOpen(c);
      } else {
        holdTime = (Ix.chestHold ?? 0.7) * (me.stats.containerTimeMul || 1);
        prompt = `Hold <b>${E}</b> to open ${c.kind === 'weapon' ? 'weapon rack' : c.kind === 'breach' ? 'breach cache' : 'container'}`;
        action = () => this.requestOpen(c);
      }
      break;
    }
    // vault doors (any tile of a wide/linked door)
    if (!action) for (const d of this.doors.values()) {
      if (d.open) continue;
      const tiles = (d.tiles && d.tiles.length) ? d.tiles : [[d.tx, d.ty]];
      const reach = Ix.radiusDefault ?? 26;
      if (!tiles.some(([tx, ty]) => near(tx * TILE + 8, ty * TILE + 8, reach))) continue;
      const kind = d.room?.kind || 'vault';
      const need = KEY_FOR_DOOR[kind] || 'key_boss';
      const hasKey = !!findKey(me.inv, { id: need, map: kind === 'vault' ? this.biome.id : null });
      const label = doorLabel(kind, this.biome.name);
      prompt = hasKey ? `Press <b>${E}</b> to unlock the ${label}` : `<b>${label}</b> · sealed · needs a key`;
      if (hasKey) action = () => this.tryOpenDoor(d);
      break;
    }
    // extraction (reusable after each cycle — never permanently spent)
    if (!action) for (const e of this.extractPoints) {
      const rad = e.type === 'waypoint' ? (Ex.radiusWaypoint ?? 26) : (Ex.radiusHatch ?? 20);
      if (!near(e.x, e.y, rad)) continue;
      if (e.active) {
        const left = Math.max(0, e.timer - (this.time_ - (e.startT || this.time_)));
        if (this.isHatchLike(e)) {
          prompt = `<b>Escape hatch open</b> · ${left.toFixed(1)}s · Press <b>${E}</b> to extract`;
          action = () => this.extractLocal('escape hatch');
        } else {
          prompt = `<b>Waypoint</b> · stay in the zone · ${left.toFixed(1)}s`;
        }
        break;
      }
      if (this.isHatchLike(e)) {
        const hasKey = !!findKey(me.inv, { hatch: true });
        holdTime = Ex.hatchActivate ?? 1.5;
        prompt = hasKey ? `Hold <b>${E}</b> to open the hatch (uses a hatch key)` : '<b>Escape hatch</b> · needs a hatch key';
        if (hasKey) action = () => this.tryActivateHatch(e);
      } else {
        prompt = `Press <b>${E}</b> to call the Waypoint`;
        action = () => this.req('extract', { id: e.id }, () => this.activateExtract(e.id));
      }
      break;
    }
    // revive
    if (!action && !this.solo) for (const o of this.remote.values()) {
      if (!o.downed || o.dead || o.team !== me.team || !near(o.x, o.y, Ix.reviveRadius ?? 22)) continue;
      prompt = `Hold <b>${E}</b> to revive ${o.name}`;
      holdTime = (Ix.reviveHold ?? 4) * (me.stats.reviveSpeedMul || 1);
      action = () => {
        // Clear locally so the hold UI does not restart while waiting for the revived player's next ps.
        o.downed = false;
        this.req('revive', { to: o.id }, () => this.net.sendTo(o.id, { t: 'revived', by: this.myId }));
      };
      break;
    }
    // lore pages
    for (const l of this.lorePickups) {
      if (l.taken || !near(l.x, l.y, Ix.loreRadius ?? 14)) continue;
      l.taken = true;
      l.sprite.destroy();
      this.unlockLore({ room: l.room || null });
    }
    // jammed doors (breach cracks) — Hold E with crowbar (always available)
    {
      let best = null;
      for (const b of this.breaches.values()) {
        if (b.broken) continue;
        for (const [tx, ty] of b.room.cracks || []) {
          const cx = tx * TILE + 8;
          const cy = ty * TILE + 8;
          if (!near(cx, cy, Ix.breachReach ?? 30)) continue;
          best = { b, cx, cy };
        }
      }
      if (best) {
        this.breachTarget = best;
        if (!action) {
          prompt = `Hold <b>${E}</b> to force the jammed door (${Math.round(best.b.progress * 100)}%)`;
        }
      }
    }
    if (this.breachTarget && input.interact && !me.casting && (!action || this.interactTarget?.includes?.('jammed') || prompt?.includes?.('jammed'))) {
      const melee = crowbarItem();
      const b = this.breachTarget.b;
      const breachStat = ITEMS[melee?.id]?.stats?.breach ?? 1;
      const rate = (breachStat * (me.stats.breachMul || 1) * keystoneBreachMul(me)) / (Ix.breachDurationDivisor ?? 4.5);
      const amt = rate * dt;
      this.breaching = true;
      me.avatar.swing = Math.max(me.avatar.swing, 0.4);
      if (this.isAuthority) this.breachTick(b.room.id, amt, this.breachTarget.cx, this.breachTarget.cy);
      else {
        this.breachAcc = (this.breachAcc || 0) + amt;
        b.progress = Math.min(1, b.progress + amt);
        if (this.breachAcc > 0.05) {
          this.net.send({ t: 'interact', kind: 'breach', id: b.room.id, amount: this.breachAcc, x: this.breachTarget.cx, y: this.breachTarget.cy });
          this.breachAcc = 0;
        }
      }
      const noiseIv = Ix.jammedDoorNoiseInterval ?? Ix.breachNoiseInterval ?? 0.5;
      if (this.time_ - b.lastNoise > noiseIv) {
        b.lastNoise = this.time_;
        this.breachFeedback(this.breachTarget.cx, this.breachTarget.cy);
        this.fx.shake(0.005, 100);
        this.noise(me.x, me.y, (Ix.jammedDoorNoise ?? Ix.breachNoise ?? 380) * me.stats.noiseMul * (me.stats.breachNoiseMul || 1));
      }
      this.hud.prompt(`<b>FORCING DOOR</b> ${Math.round(b.progress * 100)}%`, b.progress);
      return;
    }
    this.breaching = false;
    // hold logic
    if (action) {
      if (holdTime > 0) {
        if (holdUsesInteract && input.interact) {
          if (this.interactTarget !== prompt) {
            this.interactTarget = prompt;
            this.interactHold = 0;
          }
          this.interactHold += dt;
          this.hud.prompt(prompt, Math.min(1, this.interactHold / holdTime));
          if (this.interactHold >= holdTime) {
            this.interactHold = -1;
            this.interactTarget = null;
            action();
          }
          return;
        }
        this.interactHold = 0;
        this.interactTarget = null;
      } else if (input.interactJust) action();
    }
    this.hud.prompt(prompt, null);
  }

  questPrompt(near) {
    const q = this.quest;
    if (!q?.id) return null;
    // Must resolve locally — this method is outside handleInteraction's `E` scope.
    const E = this.interactKey?.() || 'E';
    if (q.id === 'mines_ore') {
      for (const sw of q.switches || []) {
        if (sw.on) continue;
        const x = sw.x * TILE + 8;
        const y = sw.y * TILE + 8;
        if (!near(x, y, 26)) continue;
        return {
          prompt: `Press <b>${E}</b> to engage the power switch`,
          action: () => this.req('quest', { event: { kind: 'switch', id: sw.id, x: sw.x, y: sw.y } }, () => this.runQuestEvent({ kind: 'switch', id: sw.id, x: sw.x, y: sw.y })),
        };
      }
    } else if (q.id === 'roots_heart') {
      for (const pod of q.pods || []) {
        if (pod.looted) continue;
        const x = pod.x * TILE + 8;
        const y = pod.y * TILE + 8;
        if (!near(x, y, 26)) continue;
        return {
          prompt: `Press <b>${E}</b> to gather a heart seed`,
          action: () => this.req('quest', { event: { kind: 'seed_pickup', id: pod.id, x: pod.x, y: pod.y } }, () => this.runQuestEvent({ kind: 'seed_pickup', id: pod.id, x: pod.x, y: pod.y })),
        };
      }
      if (q.heartTree && !q.complete) {
        const x = q.heartTree.x * TILE + 8;
        const y = q.heartTree.y * TILE + 8;
        if (near(x, y, 28)) {
          const seed = this.me.inv.allItems().find((i) => i.id === 'quest_heart_seed');
          return {
            prompt: seed ? `Press <b>${E}</b> to plant a heart seed` : '<b>Heart Tree</b> · needs heart seeds',
            action: seed
              ? () => {
                this.me.inv.removeUid(seed.uid, 1);
                if (this.raidInv.open) this.raidInv.render();
                this.req('quest', { event: { kind: 'plant_seed', x: q.heartTree.x, y: q.heartTree.y } }, () => this.runQuestEvent({ kind: 'plant_seed', x: q.heartTree.x, y: q.heartTree.y }));
              }
              : null,
          };
        }
      }
    } else if (q.id === 'tombs_seals') {
      if (q.plaque) {
        const x = q.plaque.x * TILE + 8;
        const y = q.plaque.y * TILE + 8;
        if (near(x, y, 26)) {
          const order = (q.plaque.order || q.order || []).map((s) => SEAL_GLYPHS[s] || '?').join(' ');
          return { prompt: `<b>Plaque</b> · seal order: ${order}` };
        }
      }
      for (const seal of q.seals || []) {
        if (seal.lit && q.complete) continue;
        const x = seal.x * TILE + 8;
        const y = seal.y * TILE + 8;
        if (!near(x, y, 26)) continue;
        const glyph = SEAL_GLYPHS[seal.symbol] || '?';
        return {
          prompt: seal.lit ? `<b>Seal ${glyph}</b> · lit` : `Press <b>${E}</b> to light seal ${glyph}`,
          action: seal.lit
            ? null
            : () => this.req('quest', { event: { kind: 'seal_press', id: seal.id, symbol: seal.symbol, x: seal.x, y: seal.y } }, () => this.runQuestEvent({ kind: 'seal_press', id: seal.id, symbol: seal.symbol, x: seal.x, y: seal.y })),
        };
      }
    }
    return null;
  }

  runQuestEvent(event, from = this.myId) {
    if (!this.isAuthority || !event) return;
    const result = applyQuestEvent(this.quest, event, { rng: this.hostRng });
    this.applyQuestResult(result, from);
    this.ev('quest', { snap: serializeQuest(this.quest) });
  }

  applyQuestResult(result, from = this.myId) {
    if (!result) return;
    this.refreshQuestSprites();
    for (const msg of result.messages || []) {
      this.hud.log(msg);
      this.ev('log', { text: msg });
    }
    for (const n of result.noise || []) {
      this.noise(n.x * TILE + 8, n.y * TILE + 8, n.r || 300, !!n.quiet);
    }
    for (const u of result.unlocks || []) {
      if (u.type === 'reliquary_inner') {
        for (const c of this.containers.values()) {
          if (!c.sealed && !c.reliquaryInner) continue;
          if (u.x != null && (c.x !== u.x || c.y !== u.y) && !c.reliquaryInner) continue;
          c.sealed = false;
          c.sprite.clearTint().setAlpha(1);
          this.attachContainerGlint(c);
        }
        this.hud.message('Reliquary unlocked', 'codex');
      }
    }
    for (const rc of result.rewardContainers || []) {
      this.spawnQuestContainer(rc);
    }
    for (const sp of result.spawns || []) {
      if (sp.kind === 'seed_item') {
        this.spawnPickup({ x: sp.x * TILE + 8, y: sp.y * TILE + 8, item: makeItem('quest_heart_seed') });
      }
    }
    void from;
  }

  onQuestVisualsFromSnap() {
    this.refreshQuestSprites();
    if (this.quest?.vaultUnlocked || this.quest?.complete) {
      for (const c of this.containers.values()) {
        if (c.sealed && (c.reliquaryInner || this.quest.vaultUnlocked)) {
          c.sealed = false;
          c.sprite.clearTint().setAlpha(1);
          this.attachContainerGlint(c);
        }
      }
    }
  }

  spawnQuestContainer(rc, fromNet = false) {
    if (!rc || rc.x == null || rc.y == null) return;
    const id = rc.id || `qc${this.spawnCounter++}`;
    if (this.containers.has(id)) return;
    let kind = rc.kind || 'main_big';
    if (kind === 'chest' || kind === 'crate') kind = 'main_big';
    const wx = rc.x * TILE + 8;
    const wy = rc.y * TILE + 8;
    const tex = this.containerTex(kind);
    const sprite = this.propGroup.create(wx, wy, tex).setDepth(wy);
    sprite.body.setSize(14, 12).setOffset(1, 4);
    sprite.refreshBody();
    this.blockedTiles.add(rc.y * this.level.w + rc.x);
    const entry = {
      id,
      x: rc.x,
      y: rc.y,
      kind,
      wx,
      wy,
      sprite,
      opened: false,
      xpAwarded: false,
      sealed: false,
      vineLocked: false,
      questReward: true,
      quality: rc.quality || 1,
      presetItems: rc.items,
      bonusItems: rc.bonusItems,
    };
    this.containers.set(id, entry);
    this.attachContainerGlint(entry);
    this.fx.particles(wx, wy, { count: 10, color: 0xffd35a, speed: 40, life: 400 });
    if (!fromNet && this.isAuthority) this.ev('questCont', { c: { id, x: rc.x, y: rc.y, kind, quality: entry.quality, items: rc.items, bonusItems: rc.bonusItems } });
  }

  openAltarPicker() {
    if (this.altarPicker || this.altarUsed) return;
    const me = this.me;
    const items = me.inv.bag.filter(Boolean);
    if (!items.length) {
      this.hud.message('Nothing in your bag to offer', 'red');
      return;
    }
    const list = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '280px', overflow: 'auto' } });
    for (const it of items) {
      const def = itemDef(it);
      const sell = offeringSellValue(it);
      const band = offeringQualityBand(sell);
      const qty = Math.max(1, it.qty | 0);
      const row = h('button.btn', {
        style: { display: 'flex', alignItems: 'center', gap: '8px', textAlign: 'left', width: '100%' },
        onClick: () => {
          root.remove();
          this.altarPicker = null;
          if (this.altarUsed) return;
          const live = me.inv.bag.find((b) => b && b.uid === it.uid);
          if (!live) {
            this.hud.message('That item is gone', 'red');
            return;
          }
          const sellValue = Math.round(offeringSellValue(live) * (me.stats.offeringMul || 1));
          const q = Math.max(1, live.qty | 0);
          me.inv.removeUid(live.uid, q);
          if (this.raidInv.open) this.raidInv.render();
          this.req('altar', { sellValue }, () => this.offerAtAltar(this.myId, sellValue));
        },
      },
      itemSlot(it, { big: false }),
      h('div', { style: { flex: 1 } },
        h('div', { style: { color: TIER_COLORS[def?.tier] || '#ddd' } }, itemName(it), qty > 1 ? ` ×${qty}` : ''),
        h('div.muted', { style: { fontSize: '12px' } }, `${def?.tier || '?'} · ${band} · ${sell}`),
      ));
      list.appendChild(row);
    }
    const root = modal('Choose an offering', [
      h('p.muted', 'Spends the whole stack. Equipped gear is not listed — only bag items.'),
      list,
    ], [
      ['Cancel', () => { this.altarPicker = null; }],
    ]);
    this.altarPicker = root;
  }

  offerAtAltar(by = this.myId, sellValue = 0) {
    if (!this.isAuthority || this.altarUsed) return;
    const altar = this.specialRooms?.find((r) => r.type === 'offering_altar');
    if (!altar) return;
    const ax = altar.interactX ?? (altar.altarSpot ? altar.altarSpot.x * TILE + 8 : (altar.x + altar.w / 2) * TILE);
    const ay = altar.interactY ?? (altar.altarSpot ? altar.altarSpot.y * TILE + 8 : (altar.y + altar.h / 2) * TILE);
    this.altarUsed = true;
    const { item, band, tier } = rollOfferingReward(this.hostRng, sellValue | 0);
    const px = ax + (this.hostRng.next() - 0.5) * 12;
    const py = ay + 12;
    this.spawnPickup({ x: px, y: py, item });
    this.fx.particles(ax, ay, { count: 10, color: 0xffd35a, speed: 40, life: 400 });
    this.noise(ax, ay, 160, true);
    const msg = `Offering accepted (${band}) · ${tier} reward`;
    this.hud.message(msg, 'codex');
    this.ev('altarUsed', {});
    this.ev('msg', { text: msg, cls: 'codex' });
    void by;
  }

  reviveLocal() {
    const me = this.me;
    if (!me.downed || me.dead) return;
    const Ix = RULES.interact || {};
    me.downed = false;
    me.bleed = 0;
    me.hp = Math.max(1, Math.round(me.stats.hp * (me.stats.reviveHpBonus ?? Ix.reviveHpFrac ?? 0.4)));
    me.invuln = Ix.reviveInvuln ?? 1.5;
    sfx.play('revive');
    this.hud.message('Revived!', 'codex');
  }

  // ------------------------------------------------------------ entities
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

  // ------------------------------------------------------------ authority tick
  authorityTick(dt) {
    const t = this.time_;
    // extraction timers
    for (const e of this.extractPoints) {
      if (!e.active) continue;
      if (e.type === 'waypoint') {
        e.waveT += dt;
        const waveIv = RULES.extract.waypointWaveInterval ?? 4;
        if (e.waveT > waveIv) {
          e.waveT = 0;
          this.noise(e.x, e.y, 450);
          for (const en of this.enemies.values()) if (!en.dead && Math.hypot(en.x - e.x, en.y - e.y) < 450) en.hear(e.x, e.y, 999);
        }
        const inZone = this.allPlayers().filter((p) => !p.dead && !p.extracted && Math.hypot(p.x - e.x, p.y - e.y) < (RULES.extract.radiusWaypoint ?? 26)).length;
        if (!this.solo && inZone >= 2) e.timer -= dt * 0.5; // squads speed it up a little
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
    // hazards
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

  // ------------------------------------------------------------ vision & lighting
  updateVision() {
    const me = this.me;
    const miasmaMul = me.inMiasma ? (RULES.hazard?.miasmaVisionMul ?? 0.7) : 1;
    const useCone = RULES.fog?.useViewCone !== false;
    const fov = useCone ? (84 * Math.PI) / 180 : Math.PI * 2;
    const range = (me.visionRange || RULES.fog?.range || 150) * miasmaMul * (this.mods?.visionMul || 1);
    const halo = (me.lightRadius || RULES.fog?.halo || 48) * miasmaMul * (this.mods?.visionMul || 1);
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
    // Same rounding the world uses (Camera#preRender already floored these when roundPixels).
    const sx = -Math.floor(cam.scrollX);
    const sy = -Math.floor(cam.scrollY);
    rt.clear();
    rt.fill(0x05040a, me.dead ? 0.6 : 0.8);
    const g = this.coneGfx;
    g.clear();
    g.fillStyle(0xffffff, 1);
    const cone = this.vision.cone;
    g.beginPath();
    g.moveTo(cone[0][0] + sx, cone[0][1] + sy);
    for (let i = 1; i < cone.length; i++) g.lineTo(cone[i][0] + sx, cone[i][1] + sy);
    g.closePath();
    g.fillPath();
    const halo_ = this.vision.halo;
    if (halo_.length) {
      g.beginPath();
      g.moveTo(halo_[0][0] + sx, halo_[0][1] + sy);
      for (let i = 1; i < halo_.length; i++) g.lineTo(halo_[i][0] + sx, halo_[i][1] + sy);
      g.closePath();
      g.fillPath();
    }
    rt.erase(g, 0, 0);
    const li = this.lightImg;
    li.setAlpha(0.9);
    li.setScale((halo * 2.6) / 128);
    rt.erase(li, observer.x + sx, observer.y + sy);
    // Scout Module clears fog globally; still punch a soft light hole at the drone for readability
    if (me.drone?.scoutActive()) {
      li.setAlpha(0.35);
      li.setScale((280 * 2) / 128);
      rt.erase(li, me.drone.x + sx, me.drone.y + sy);
    }
    const view = cam.worldView;
    const drawLight = (l) => {
      if (l.x < view.x - l.r || l.x > view.right + l.r || l.y < view.y - l.r || l.y > view.bottom + l.r) return;
      const tx = Math.floor(l.x / TILE);
      const ty = Math.floor(l.y / TILE);
      if (!this.vision.isExplored(tx, ty)) return;
      li.setAlpha(0.8);
      li.setScale((l.r * 2) / 128);
      rt.erase(li, l.x + sx, l.y + sy);
    };
    for (const l of this.staticLights) if (!l.dim) drawLight(l);
    for (const l of this.lights) if (l.r > 0) drawLight(l);
    for (const o of this.remote.values()) if (!o.dead && !o.extracted && (o.team === me.team || o.visible)) drawLight({ x: o.x, y: o.y, r: o.lightRadius * 1.1 });
  }

  livingSpectateTargets() {
    // Alive or downed teammates (not extracted / not fully dead).
    return [...this.remote.values()].filter((r) => !r.dead && !r.extracted);
  }

  spectateTarget() {
    const list = this.livingSpectateTargets();
    if (!list.length) return this.me;
    if (this.spectateIndex < 0 || this.spectateIndex >= list.length) this.spectateIndex = 0;
    return list[this.spectateIndex] || list[0] || this.me;
  }

  cycleSpectate(dir = 1) {
    const list = this.livingSpectateTargets();
    if (list.length < 2) return;
    this.spectateIndex = (this.spectateIndex + dir + list.length * 10) % list.length;
    this.refreshSpectateHud();
    const t = this.spectateTarget();
    if (t?.avatar?.body) this.cameras.main.startFollow(t.avatar.body, true, 0.15, 0.15);
  }

  handleSpectateInput() {
    const p = this.input.activePointer;
    if (p.leftButtonDown() && !this._specClickL) {
      this._specClickL = true;
      this.cycleSpectate(-1);
    } else if (!p.leftButtonDown()) this._specClickL = false;
    if (p.rightButtonDown() && !this._specClickR) {
      this._specClickR = true;
      this.cycleSpectate(1);
    } else if (!p.rightButtonDown()) this._specClickR = false;
    // Auto-switch if current target is gone
    const list = this.livingSpectateTargets();
    const cur = list[this.spectateIndex];
    if (!cur || cur.dead && !cur.downed || cur.extracted) {
      this.spectateIndex = 0;
      this.refreshSpectateHud();
      const t = this.spectateTarget();
      if (t?.avatar?.body) this.cameras.main.startFollow(t.avatar.body, true, 0.15, 0.15);
    }
  }

  refreshSpectateHud() {
    this.spectateHud?.remove();
    this.spectateHud = null;
    if (!this.spectating) return;
    const t = this.spectateTarget();
    const name = t?.name || '—';
    const el = h('div.spectate-hud',
      h('div.spectate-title', 'SPECTATING'),
      h('div.spectate-name', name),
      h('div.muted.small', 'A/D or click · cycle targets'),
      btn('Leave', () => this.leaveSpectateToParty(), 'small danger'),
    );
    ui().appendChild(el);
    this.spectateHud = el;
  }

  showDeathSummaryPanel(result) {
    this.deathPanel?.remove();
    const panel = h('div.death-panel',
      h('h3', 'You died'),
      h('div.small.muted', result.cause || 'Lost in the dark'),
      h('div.small', `XP +${result.xp || 0} · Deaths recorded`),
      result.lostItems?.length
        ? h('div.small', `Lost ${result.lostItems.length} item${result.lostItems.length === 1 ? '' : 's'} (safe pocket kept)`)
        : h('div.small', 'Safe pocket kept'),
      btn('Dismiss', () => { this.deathPanel?.remove(); this.deathPanel = null; }, 'small'),
    );
    ui().appendChild(panel);
    this.deathPanel = panel;
  }

  anyoneStillInRaid() {
    if ([...this.remote.values()].some((r) => !r.extracted && (!r.dead || r.downed))) return true;
    if (this.me && !this.me.extracted && (!this.me.dead || this.me.downed)) return true;
    return false;
  }

  checkSpectateRaidEnd() {
    if (!this.spectating || this.finished) return;
    const others = this.livingSpectateTargets();
    if (others.length) return;
    // Nobody left alive/downed — end for spectators with normal flow (already applied death result).
    this.leaveSpectateRaidEnded();
  }

  leaveSpectateToParty() {
    if (this.finished) return;
    this.finished = true;
    this.spectating = false;
    this.spectateHud?.remove();
    this.spectateHud = null;
    this.deathPanel?.remove();
    this.deathPanel = null;
    this.shutdownRaid();
    // Stay in party; unlock lobby on host.
    if (this.net?.isHost) {
      this.net.resetReadyFlags?.();
      this.net.unlockLobby?.();
    } else {
      this.net?.send?.({ t: 'ready', ready: false });
    }
    app.endRaidToParty?.(this._deathResult || {
      outcome: 'died', biome: this.biome, kills: this.me?.kills || 0, credits: 0, xp: 0,
      levelsGained: 0, keptItems: [], lostItems: [], time: this.time_, multiplayer: true,
    });
    this.scene.stop();
  }

  leaveSpectateRaidEnded() {
    if (this.finished) return;
    this.finished = true;
    this.spectating = false;
    this.spectateHud?.remove();
    this.deathPanel?.remove();
    this.shutdownRaid();
    if (this.net?.isHost) {
      this.net.resetReadyFlags?.();
      this.net.unlockLobby?.();
    }
    app.endRaidToParty?.(this._deathResult || {
      outcome: 'died', biome: this.biome, kills: this.me?.kills || 0, credits: 0, xp: 0,
      levelsGained: 0, keptItems: [], lostItems: [], time: this.time_, multiplayer: true,
      cause: 'raid ended',
    });
    this.scene.stop();
  }

  async beginHostMigration({ deliberate = false, handOff = null } = {}) {
    if (this._migratingHost || this.solo || !this.net) return;
    // Old host mid-raid transfer uses transferHostAndBecomeClient on the net side.
    if (this.net._handingOff || (this.net.isHost && deliberate)) return;
    this._migratingHost = true;
    const code = handOff?.code || this.net.code;
    const roster = handOff?.roster || this.net.roster;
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

  updateVisibility() {
    const v = this.vision;
    const me = this.me;
    for (const e of this.enemies.values()) {
      if (e.dead) continue;
      const vis = v.canSee(e.x, e.y, e.def.size / 2) || (e.burn > 0 && v.isExplored(Math.floor(e.x / TILE), Math.floor(e.y / TILE))) || scanReveals(this, e.x, e.y);
      e.visible = vis;
      e.sprite.setVisible(vis);
      if (vis) e.seenOnce = true;
    }
    for (const o of this.remote.values()) {
      const vis = o.team === me.team || v.canSee(o.x, o.y, 8);
      o.setVisible(vis);
    }
    for (const pk of this.pickups.values()) {
      if (pk.taken) continue;
      if (!pk.seen && v.canSee(pk.x, pk.y, 6)) pk.seen = true;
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
    g.clear();
    for (const e of this.enemies.values()) {
      if (e.dead || !e.visible) continue;
      if (e.hp >= e.maxHp && e.shield >= e.maxShield && this.time_ - e.lastHit > 3) continue;
      const w = Math.max(10, Math.min(24, e.def.size));
      const x = e.x - w / 2;
      const y = e.y - e.def.size / 2 - 4;
      g.fillStyle(0x000000, 0.7);
      g.fillRect(x - 1, y - 1, w + 2, e.maxShield ? 4 : 3);
      g.fillStyle(0xe03b3b, 1);
      g.fillRect(x, y, Math.max(0, w * (e.hp / e.maxHp)), 1);
      if (e.maxShield) {
        g.fillStyle(0x7fd0ff, 1);
        g.fillRect(x, y + 1, Math.max(0, w * (e.shield / e.maxShield)), 1);
      }
      if (e.frozen > 0) {
        g.fillStyle(0xa8e8ff, 0.5);
        g.fillRect(x, y + (e.maxShield ? 3 : 2), w, 1);
      }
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
      const t = this.spectateTarget();
      if (t && t !== me && t.avatar?.body) cam.startFollow(t.avatar.body, true, 0.1, 0.1);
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
  }

  // ================================================================ death / extraction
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
    me.bleed = 30 + (me.stats.bleedOutBonus || 0);
    me.casting = 0;
    me.reloading = 0;
    me.reloadTotal = 0;
    sfx.play('death', { vol: 0.6 });
    this.hud.message('DOWNED: a squadmate can revive you', 'big red');
    this.fx.shake(0.01, 300);
  }

  onLocalDeath(cause) {
    const me = this.me;
    if (me.dead) return;
    me.dead = true;
    me.downed = false;
    me.hp = 0;
    sfx.play('death');
    this.fx.shake(0.015, 400);
    this.fx.blood(me.x, me.y, 0x8c1f2e);
    this.hud.prompt(null);
    this.wheel.hide();
    this.raidInv.hide();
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
      const result = this.applyDeathResult(cause, lost);
      this._deathResult = result;
      this.showDeathSummaryPanel(result);
      this.time.delayedCall(400, () => this.enterSpectate());
      return;
    }
    this.time.delayedCall(1400, () => this.finishRaid('died', cause, lost));
  }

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
  }

  enterSpectate() {
    if (this.solo || this.finished) return;
    this.spectating = true;
    this.spectateIndex = 0;
    this.raidInv?.hide();
    this.wheel?.hide();
    this.hud.root.style.display = '';
    this.refreshSpectateHud();
    const t = this.spectateTarget();
    if (t?.avatar?.body) this.cameras.main.startFollow(t.avatar.body, true, 0.15, 0.15);
  }

  extractLocal(type) {
    const me = this.me;
    if (me.extracted || me.dead) return;
    me.extracted = true;
    sfx.play('extract');
    this.hud.message('EXTRACTED', 'big');
    this.hud.prompt(null);
    this.wheel.hide();
    this.raidInv.hide();
    this.fx.particles(me.x, me.y, { count: 20, color: 0xffd35a, speed: 60, life: 600, gravity: -80 });
    this.tweens.add({ targets: [me.sprite, me.avatar.held], alpha: 0, duration: 800 });
    this.cameras.main.fadeOut(1000, 5, 4, 10);
    this.time.delayedCall(1100, () => this.finishRaid('extracted', type));
  }

  trainingRespawn() {
    const me = this.me;
    this.restoreTrainingLoadout();
    me.hp = me.stats.hp;
    me.shield = me.shieldMax;
    me.dead = false;
    me.downed = false;
    me.hurtFlash = 0;
    const sp = this.spawnFor(me.index, me.team);
    me.sprite.setPosition(sp[0] * TILE + 8, sp[1] * TILE + 8);
    me.avatar?.setVisual?.(me.x, me.y, me.aim, false, null, false);
    this.hud.message('Respawned', '');
    sfx.play('heal');
  }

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
      const bagToStash = inv.bag.filter((i) => i && !i.loaner);
      d.stash.push(...bagToStash);
      keptItems.push(...bagToStash);
      inv.bag = [];
      inv.ensureBagSlots();
      for (const s of Object.keys(inv.eq)) {
        if (inv.eq[s]?.loaner) inv.eq[s] = null;
        else if (inv.eq[s]) {
          if (usedFree) {
            // Found gear from a Free Kit raid goes to stash; hub loadout stays intact.
            d.stash.push(inv.eq[s]);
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
      awardedCredits = Math.round(me.credits * rewardMul);
      d.credits += awardedCredits;
      d.stats.creditsEarned += awardedCredits;
      d.stats.extractions++;
      d.freeKit = false;
      d.freeLoadout = false;
      d.stats.raids++;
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
  }

  shutdownRaid() {
    setBlueprintChanceMul(1);
    setHealDropMul(1);
    if (this._onRaidKeyDown) {
      window.removeEventListener('keydown', this._onRaidKeyDown, true);
      this._onRaidKeyDown = null;
    }
    for (const off of this.netHandlers) off();
    this.netHandlers = [];
    this._teardownFpsControls();
    if (this._onThreeResize) {
      window.removeEventListener('resize', this._onThreeResize);
      this._onThreeResize = null;
    }
    this.renderer?.dispose?.();
    this.renderer = null;
    if (this._threeContainer) {
      this._threeContainer.remove();
      this._threeContainer = null;
    }
    document.getElementById('app')?.classList.remove('raid-3d');
    this.crosshair?.destroy?.();
    this.crosshair = null;
    this.hud?.destroy();
    this.wheel?.hide();
    this.raidInv?.hide();
    this.pauseEl?.remove();
    if (this.solo) this.physics.world.resume();
    this.time.timeScale = 1;
    this.physics.world.timeScale = 1;
  }
}

function enemyDefFreeze(e) {
  return e.isBoss ? 8 : e.def.hp > 150 ? 6 : 4;
}
function magicStatsShatter(e) {
  return e.isBoss ? 90 : 45;
}
void magicStats;
void ENEMIES;
