// @ts-check
import {
  TIERS, resolveRaidMods, computeScore, rankFor, finalRewardMul, tierIndex,
  maxUnlockedTier, formatRaidModsLabel,
} from '../../data/raidModifiers.js';
import { setBlueprintChanceMul, setHealDropMul } from '../../systems/loot.js';
import { GAME_WIDTH, GAME_HEIGHT, TILE, TIER_COLORS, DEBUG, EDITOR, RENDER_SCALE, ART_SCALE, WORLD_ART_SCALE } from '../../config.js';
import { applyRectHitbox, applyArtScale, bodyPx } from '../../gen/artScale.js';
import {
  getRenderQuality,
  layoutScreenSpaceFog,
  LIGHT_MASK_SCALE,
  LIGHT_MASK_WIDTH,
  LIGHT_MASK_HEIGHT,
} from '../../systems/renderQuality.js';
import { generateLevel, T, isSolid, blocksSight } from '../../gen/cave.js';
import { generateTrainingLevel } from '../../gen/training.js';
import { TILE_IDX, SHADOW_TEX, WATER_FRAMES } from '../../gen/textures.js';
import { TileAnimator } from '../../gen/tileAnim.js';
import { buildDecalsLayer } from '../../gen/decals.js';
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
  DEPTH_GROUND, DEPTH_SHADOWS, DEPTH_FOG, DEPTH_DARKNESS, MAX_GLOW_SPRITES,
} from './constants.js';
import { RaidAtmosphere, buildGlowSprites } from './RaidAtmosphere.js';

/** Extracted from RaidScene — methods keep `this` as the Phaser scene. */
export const RaidMapBuilder = {
  buildMap() {
    const lvl = this.level;
    const tilePx = TILE * ART_SCALE;
    const map = this.make.tilemap({ tileWidth: tilePx, tileHeight: tilePx, width: lvl.w, height: lvl.h });
    // Prefer biome-specific sheet (training now bakes its own); fall back to mines.
    const prefer = `tiles_${this.biome.id}`;
    const tileKey = this.textures.exists(prefer) ? prefer : (this.textures.exists('tiles_foundry') ? 'tiles_foundry' : 'tiles_mines');
    const tiles = map.addTilesetImage(tileKey, tileKey, tilePx, tilePx, 0, 0);
    const ground = map.createBlankLayer('ground', tiles).setDepth(DEPTH_GROUND).setScale(WORLD_ART_SCALE);
    const fog = map.createBlankLayer('fog', tiles).setDepth(DEPTH_FOG).setScale(WORLD_ART_SCALE);
    const rng = new Rng(this.seed + 1);
    for (let y = 0; y < lvl.h; y++)
      for (let x = 0; x < lvl.w; x++) {
        ground.putTileAt(this.tileIndexFor(x, y, rng), x, y, false);
        fog.putTileAt(TILE_IDX.FOG, x, y, false);
      }
    if (lvl.genMode === 'rooms') {
      ground.setCollision([TILE_IDX.CRACKED]);
    } else {
      ground.setCollision([TILE_IDX.WALL, TILE_IDX.WALL_FACE, TILE_IDX.WALL_L, TILE_IDX.WALL_R, TILE_IDX.CRACKED]);
    }
    this.map = map;
    this.ground = ground;
    this.fogLayer = fog;
    this.decalsLayer = buildDecalsLayer(this, map, tiles, lvl);
    this.shadowLayer = this.add.container(0, 0).setDepth(DEPTH_SHADOWS);
    this.buildWallShadows();
    this.rebuildWallShape?.();
    if (this.roomsWallsEnabled?.()) {
      this.events?.on?.('postupdate', this.resolveActorsAgainstWalls, this);
    }
    this.tileAnim = new TileAnimator(this, ground);
    this.tileAnim.scanFromGround(lvl.w, lvl.h);
    this.physics.world.setBounds(0, 0, lvl.w * TILE, lvl.h * TILE);
    this.cameras.main.setBounds(0, 0, lvl.w * TILE, lvl.h * TILE);
    this.blockedTiles = new Set(); // tiles occupied by solid props; walkable for vision but not for pathing
    this.passable = (tx, ty) => tx >= 0 && ty >= 0 && tx < lvl.w && ty < lvl.h && !this.solidAt(tx, ty) && !this.blockedTiles.has(ty * lvl.w + tx);
  },

  /** Soft contact shadows along south / east wall faces (pre-baked strips, no blur). */
  buildWallShadows() {
    const lvl = this.level;
    const container = this.shadowLayer;
    if (!container) return;
    // Training and legacy caves keep the original tile-face shadows.
    if (lvl.genMode !== 'rooms') {
      for (let y = 0; y < lvl.h; y++) {
        for (let x = 0; x < lvl.w; x++) {
          const idx = this.ground.getTileAt(x, y)?.index;
          if (idx === TILE_IDX.WALL_FACE) {
            const img = this.add.image(x * TILE + 8, (y + 1) * TILE + 2, SHADOW_TEX.south).setAlpha(0.85);
            container.add(img);
          }
          if (idx === TILE_IDX.WALL_L) {
            const img = this.add.image((x + 1) * TILE + 2, y * TILE + 8, SHADOW_TEX.east).setAlpha(0.75);
            container.add(img);
          }
          if (idx === TILE_IDX.WALL_FACE || idx === TILE_IDX.WALL_L) {
            const belowOpen = y + 1 < lvl.h && !isSolid(lvl.grid[(y + 1) * lvl.w + x]);
            const rightOpen = x + 1 < lvl.w && !isSolid(lvl.grid[y * lvl.w + (x + 1)]);
            if (belowOpen && rightOpen) {
              const corner = this.add.image((x + 1) * TILE + 2, (y + 1) * TILE + 2, SHADOW_TEX.corner).setAlpha(0.7);
              container.add(corner);
            }
          }
        }
      }
      return;
    }
    this._wallShadowSprites = [];
    this.paintRoomWallShadows(0, 0, lvl.w - 1, lvl.h - 1);
  },

  paintRoomWallShadows(x0, y0, x1, y1) {
    const lvl = this.level;
    const container = this.shadowLayer;
    if (!container || lvl.genMode !== 'rooms') return;
    const minX = Math.max(0, x0);
    const minY = Math.max(0, y0);
    const maxX = Math.min(lvl.w - 1, x1);
    const maxY = Math.min(lvl.h - 1, y1);
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        if (!isSolid(lvl.grid[y * lvl.w + x])) continue;
        const belowOpen = y + 1 < lvl.h && !isSolid(lvl.grid[(y + 1) * lvl.w + x]);
        const rightOpen = x + 1 < lvl.w && !isSolid(lvl.grid[y * lvl.w + (x + 1)]);
        if (belowOpen) {
          const img = this.add.image(x * TILE + 8, (y + 1) * TILE + 2, SHADOW_TEX.south).setAlpha(0.85);
          container.add(img);
          this._wallShadowSprites.push({ img, x, y });
        }
        if (rightOpen) {
          const img = this.add.image((x + 1) * TILE + 2, y * TILE + 8, SHADOW_TEX.east).setAlpha(0.75);
          container.add(img);
          this._wallShadowSprites.push({ img, x, y });
        }
        if (belowOpen && rightOpen) {
          const corner = this.add.image((x + 1) * TILE + 2, (y + 1) * TILE + 2, SHADOW_TEX.corner).setAlpha(0.7);
          container.add(corner);
          this._wallShadowSprites.push({ img: corner, x, y });
        }
      }
    }
  },

  refreshRoomWallShadows(tiles) {
    if (this.level?.genMode !== 'rooms' || !tiles?.length) return;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const [tx, ty] of tiles) {
      minX = Math.min(minX, tx);
      minY = Math.min(minY, ty);
      maxX = Math.max(maxX, tx);
      maxY = Math.max(maxY, ty);
    }
    const pad = 2;
    minX -= pad;
    minY -= pad;
    maxX += pad;
    maxY += pad;
    const kept = [];
    for (const shadow of this._wallShadowSprites || []) {
      if (shadow.x >= minX && shadow.x <= maxX && shadow.y >= minY && shadow.y <= maxY) {
        this.shadowLayer?.remove?.(shadow.img);
        shadow.img.destroy?.();
      } else kept.push(shadow);
    }
    this._wallShadowSprites = kept;
    this.paintRoomWallShadows(minX, minY, maxX, maxY);
  },

  /** Soft prop shadows under tall props (pillars, lamps, generators, vault doors). */
  buildPropShadows() {
    const tall = new Set(['pillar', 'lamp_post', 'generator', 'vault_door', 'stone_wall', 'ore_elevator', 'heart_tree']);
    const container = this.shadowLayer;
    if (!container) return;
    for (const p of this.level.props || []) {
      if (!tall.has(p.kind)) continue;
      const img = this.add.image(p.x * TILE + 8, p.y * TILE + 12, SHADOW_TEX.prop).setAlpha(0.7);
      container.add(img);
    }
    for (const v of this.level.rooms?.vaults || []) {
      for (const [dx, dy] of (v.tiles || (v.door ? [v.door] : []))) {
        const img = this.add.image(dx * TILE + 8, dy * TILE + 12, SHADOW_TEX.prop).setAlpha(0.65);
        container.add(img);
      }
    }
  },

  /** Additive glow sprites on lamps / extracts — hard-capped for 60fps. */
  buildGlowLayer() {
    /** @type {{ x: number, y: number, color?: number, scale?: number }[]} */
    const sources = [];
    for (const l of this.staticLights || []) {
      sources.push({
        x: l.x,
        y: l.y,
        color: l.color || 0xffd35a,
        scale: Math.max(0.55, Math.min(1.4, (l.r || 24) / 36)),
      });
    }
    for (const e of this.extractPoints || []) {
      sources.push({ x: e.x, y: e.y, color: 0x80c0ff, scale: 0.9 });
    }
    if (this.gen) sources.push({ x: this.gen.x, y: this.gen.y, color: 0xffd35a, scale: 1.2 });
    this.glowSprites = buildGlowSprites(this, sources, MAX_GLOW_SPRITES);
  },

  /** Ambient haze + budgeted particles. */
  buildAtmosphere() {
    this.atmosphere?.destroy?.();
    this.atmosphere = new RaidAtmosphere(this, this.biome);
  },

  tileIndexFor(x, y, rng) {
    const lvl = this.level;
    const t = lvl.grid[y * lvl.w + x];
    const below = y + 1 < lvl.h ? lvl.grid[(y + 1) * lvl.w + x] : T.WALL;
    switch (t) {
      case T.WALL:
      case T.VAULT_DOOR: {
        if (lvl.genMode === 'rooms' && t === T.WALL) {
          const r = rng.next();
          if (r < 0.06) return TILE_IDX.DETAIL_A;
          if (r < 0.1) return TILE_IDX.DETAIL_B;
          return rng.int(0, 3);
        }
        if (!isSolid(below)) return TILE_IDX.WALL_FACE;
        const left = x > 0 ? lvl.grid[y * lvl.w + x - 1] : T.WALL;
        const right = x + 1 < lvl.w ? lvl.grid[y * lvl.w + x + 1] : T.WALL;
        if (!isSolid(right)) return TILE_IDX.WALL_L;
        if (!isSolid(left)) return TILE_IDX.WALL_R;
        return TILE_IDX.WALL;
      }
      case T.CRACK:
        return TILE_IDX.CRACKED;
      case T.WATER: {
        const liquid = this.biome?.liquid;
        if (liquid === 'slag') return TILE_IDX.SLAG_0;
        if (liquid === 'lava') return TILE_IDX.LAVA_0;
        if (liquid === 'void') return TILE_IDX.VOID_0;
        return TILE_IDX.WATER;
      }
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
  },

  tileAt(tx, ty) {
    const lvl = this.level;
    if (tx < 0 || ty < 0 || tx >= lvl.w || ty >= lvl.h) return T.WALL;
    return lvl.grid[ty * lvl.w + tx];
  },

  solidAt(tx, ty) {
    if (isSolid(this.tileAt(tx, ty))) return true;
    if (this.tempSolid.has(ty * this.level.w + tx)) return true;
    // Destructible cover & closed shortcut tiles block projectiles + pathing.
    if (this.coverBlocksProjAt?.(tx, ty)) return true;
    return false;
  },

  solidAtWorld(x, y) {
    if (typeof this.hitsWallWorld === 'function' && this.wallShape) return this.hitsWallWorld(x, y);
    return this.solidAt(Math.floor(x / TILE), Math.floor(y / TILE));
  },

  setTile(tx, ty, kind) {
    const lvl = this.level;
    lvl.grid[ty * lvl.w + tx] = kind;
    const idx = this.tileIndexFor(tx, ty, this.rng);
    this.ground.putTileAt(idx, tx, ty, true);
    if (this.tileAnim) {
      if (kind === T.WATER) {
        const liquid = this.biome?.liquid;
        if (liquid === 'slag') this.tileAnim.register(tx, ty, 'slag');
        else if (liquid === 'lava') this.tileAnim.register(tx, ty, 'lava');
        else if (liquid === 'void') this.tileAnim.register(tx, ty, 'void');
        else this.tileAnim.register(tx, ty, WATER_FRAMES);
      } else this.tileAnim.unregister(tx, ty);
    }
    if (this.roomsWallsEnabled?.()) {
      if (this.queueWallShapeRebuild) this.queueWallShapeRebuild(tx, ty);
      else this.rebuildWallShape?.();
    }
    // refresh neighbors' faces
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
      const nx = tx + dx;
      const ny = ty + dy;
      if (nx < 0 || ny < 0 || nx >= lvl.w || ny >= lvl.h) continue;
      if (isSolid(lvl.grid[ny * lvl.w + nx])) this.ground.putTileAt(this.tileIndexFor(nx, ny, this.rng), nx, ny, true);
    }
  },

  containerTex(kind) {
    return CONT_TEX[kind] || CONT_TEX.main_small;
  },

  attachContainerGlint(c) {
    if (c.opened || c.sealed || c.glint) return;
    const glint = this.add.sprite(c.wx, c.wy, 'cont_glint').setDepth(c.wy + 1);
    if (this.anims.exists('cont_glint')) glint.play('cont_glint');
    c.glint = glint;
  },

  hideContainerGlint(c) {
    if (!c?.glint) return;
    c.glint.destroy();
    c.glint = null;
  },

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
        applyArtScale(s);
        s.body.setCircle(bodyPx(5), bodyPx(3), bodyPx(3));
        s.refreshBody();
        this.blockedTiles.add(p.y * lvl.w + p.x);
      } else this.add.image(wx, wy, p.kind).setDepth(p.kind === 'rail' || p.kind === 'bones' ? 1 : wy);
      if (PROP_LIGHT[p.kind]) {
        const light = { x: wx, y: wy, r: PROP_LIGHT[p.kind], color: p.kind === 'glowshroom' ? 0x7fe3d8 : 0xffd35a, kind: p.kind, dim: false };
        this.staticLights.push(light);
        if (p.kind === 'candles') this.candleLights.push(light);
      }
    }
    this.buildPropShadows();
    for (const c of lvl.containers || []) {
      const wx = c.x * TILE + 8;
      const wy = c.y * TILE + 8;
      const tex = this.containerTex(c.kind);
      const sprite = this.propGroup.create(wx, wy, tex).setDepth(wy);
      applyRectHitbox(sprite, 14, 12, 1, 4);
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
      applyRectHitbox(this.gen.sprite, 20, 16, 2, 4);
      this.blockedTiles.add(this.gen.ty * lvl.w + this.gen.tx);
      this.generator = this.gen;
    } else {
      this.gen = null;
      this.generator = null;
    }
    this.barsGfx = this.add.graphics().setDepth(3200);
  },

  buildVision() {
    const lvl = this.level;
    this.vision = new Vision(lvl.w, lvl.h, (tx, ty) => (
      blocksSight(this.tileAt(tx, ty))
      || this.tempSolid.has(ty * lvl.w + tx)
      || this.tempSight.has(ty * lvl.w + tx)
      || !!this.coverBlocksSightAt?.(tx, ty)
    ));
    this.explored = this.vision.explored;
    this.coneGfx = this.make.graphics({ add: false });
    // Main's fog recipe: fixed 960×540 darkRT, SF0, scale 1/LIGHT_MASK_SCALE.
    // Camera zoom = backingW / GAME_WIDTH; layout recenters the mask on the live cam.
    const rq = getRenderQuality();
    rq?.refresh?.({ reason: 'raid-vision' });
    const rs = (this.scale?.width ? this.scale.width / GAME_WIDTH : null)
      || rq?.current?.renderScale
      || RENDER_SCALE;
    const cam = this.cameras.main;
    cam.setZoom(rs);
    // Under cam.zoom, SF0 objects zoom around the camera center — center + inverse
    // scale so the 960×540 tex maps 1:1 onto the viewport (same as main at zoom=2).
    this.darkRT = this.add.renderTexture(
      LIGHT_MASK_WIDTH / 2,
      LIGHT_MASK_HEIGHT / 2,
      LIGHT_MASK_WIDTH,
      LIGHT_MASK_HEIGHT,
    )
      .setOrigin(0.5, 0.5)
      .setScale(1 / LIGHT_MASK_SCALE)
      .setScrollFactor(0)
      .setDepth(DEPTH_DARKNESS);
    this.lightImg = this.make.image({ key: 'light', add: false });
    this._renderScale = rs;
    this._lightMaskScale = LIGHT_MASK_SCALE;
    layoutScreenSpaceFog(this, rs);
    // Follow lerp finalizes scroll in preRender — then paint mask in screen space.
    const prevPreRender = cam.preRender;
    cam.preRender = (resolution) => {
      prevPreRender.call(cam, resolution);
      this.drawDarknessMask();
    };
  },

  spawnFor(index, team) {
    const sp = this.level.spawns;
    const byTeam = sp[(team - 1) % sp.length];
    return byTeam;
  },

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
    const rs = this._renderScale
      || (this.scale?.width ? this.scale.width / GAME_WIDTH : RENDER_SCALE);
    cam.setZoom(rs);
    cam.setRoundPixels(true);
    layoutScreenSpaceFog(this, rs);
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
  },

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
  },

  addEnemy(data) {
    const e = new Enemy(this, { ...data, remote: !this.isAuthority });
    this.enemies.set(e.id, e);
    if (!e.def.phase) this.enemyGroup.add(e.sprite);
    e.sprite.body.setCircle(Math.max(5, e.def.size / 2 - 2), e.sprite.width / 2 - Math.max(5, e.def.size / 2 - 2), e.sprite.height / 2 - Math.max(5, e.def.size / 2 - 2));
    if (data.boss || e.isBoss) this.boss = e;
    return e;
  },

  spawnEnemy(type, x, y, opts = {}) {
    if (!this.isAuthority) return null;
    const id = 'h' + this.spawnCounter++;
    const isElite = !!(opts?.isElite || opts?.elite);
    const e = this.addEnemy({ id, type, x, y, isElite });
    this.fx.particles(x, y, { count: 6, color: 0x6b6a78, speed: 30, life: 300 });
    this.net?.broadcast({ t: 'ev', k: 'spawn', id, type, x, y, isElite: !!e.isElite });
    return e;
  },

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
  },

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
  },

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
    this.buildForemanOfficeLights();
  },

  buildForemanOfficeLights() {
    this.foremanLights = [];
    const office = (this.level?.placedRooms || []).find((r) => r.type === 'foreman_office' || r.roomType === 'foreman_office');
    if (!office) return;
    const desks = (this.level.props || []).filter((p) => p.kind === 'desk'
      && p.x >= office.x && p.x < office.x + office.w && p.y >= office.y && p.y < office.y + office.h);
    const deskX = desks.length ? desks.reduce((s, p) => s + p.x, 0) / desks.length : office.x + office.w / 2;
    const deskY = desks.length ? desks.reduce((s, p) => s + p.y, 0) / desks.length : office.y + office.h / 2;
    const walls = [
      { horizontal: true, y: office.y, dist: Math.abs(deskY - office.y) },
      { horizontal: true, y: office.y + office.h - 1, dist: Math.abs(deskY - (office.y + office.h - 1)) },
      { horizontal: false, x: office.x, dist: Math.abs(deskX - office.x) },
      { horizontal: false, x: office.x + office.w - 1, dist: Math.abs(deskX - (office.x + office.w - 1)) },
    ].sort((a, b) => a.dist - b.dist);
    const wall = walls[0];
    const lights = [];
    if (wall.horizontal) {
      const cy = wall.y * TILE + (wall.y === office.y ? 12 : 4);
      let cx = deskX * TILE + 8;
      const minX = (office.x + 1) * TILE + 10;
      const maxX = (office.x + office.w - 1) * TILE - 10;
      cx = Math.max(minX + 16, Math.min(maxX - 16, cx));
      for (const dx of [-14, 0, 14]) lights.push({ wx: cx + dx, wy: cy });
    } else {
      const cx = wall.x * TILE + (wall.x === office.x ? 12 : 4);
      let cy = deskY * TILE + 8;
      const minY = (office.y + 1) * TILE + 10;
      const maxY = (office.y + office.h - 1) * TILE - 10;
      cy = Math.max(minY + 16, Math.min(maxY - 16, cy));
      for (const dy of [-14, 0, 14]) lights.push({ wx: cx, wy: cy + dy });
    }
    for (let i = 0; i < 3; i++) {
      const { wx, wy } = lights[i];
      const sprite = this.add.image(wx, wy, 'office_light_red').setDepth(wy + 6);
      this.foremanLights.push({ sprite, wx, wy, index: i });
    }
    this.refreshForemanOfficeLights();
  },

  refreshForemanOfficeLights() {
    const switches = this.quest?.switches || [];
    let glowDirty = false;
    for (const light of this.foremanLights || []) {
      const on = !!switches[light.index]?.on;
      const color = on ? 0x58c45e : 0x8c1f2e;
      light.sprite.setTexture(on ? 'office_light_green' : 'office_light_red');
      const existing = (this.staticLights || []).find((l) => l.kind === 'foreman_switch' && l.index === light.index);
      if (existing) {
        if (existing.color !== color) {
          existing.color = color;
          glowDirty = true;
        }
      } else if (this.staticLights) {
        this.staticLights.push({
          x: light.wx, y: light.wy, r: 28, color,
          kind: 'foreman_switch', index: light.index, dim: false,
        });
        glowDirty = true;
      }
    }
    if (glowDirty && this.glowSprites) {
      for (const s of this.glowSprites) s.destroy?.();
      this.glowSprites = null;
      this.buildGlowLayer();
    }
  },

  refreshQuestSprites() {
    const q = this.quest;
    if (!this.questSprites || !q) return;
    for (const sw of q.switches || []) {
      const sp = this.questSprites.switches.get(sw.id);
      if (sp) sp.setTexture(sw.on ? 'power_switch_on' : 'power_switch_off');
    }
    this.refreshForemanOfficeLights?.();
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
};
