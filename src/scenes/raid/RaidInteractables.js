// @ts-check
import {
  TIERS, resolveRaidMods, computeScore, rankFor, finalRewardMul, tierIndex,
  maxUnlockedTier, formatRaidModsLabel,
} from '../../data/raidModifiers.js';
import { setBlueprintChanceMul, setHealDropMul } from '../../systems/loot.js';
import { GAME_WIDTH, GAME_HEIGHT, TILE, TIER_COLORS, DEBUG, EDITOR, WORLD_ART_SCALE } from '../../config.js';
import { generateLevel, T, isSolid, blocksSight } from '../../gen/cave.js';
import { generateTrainingLevel } from '../../gen/training.js';
import { TILE_IDX, WATER_FRAMES } from '../../gen/textures.js';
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
  DEPTH_MIASMA_HAZARD,
} from './constants.js';
import {
  applyMendingHotToTarget, mendingPulseNetPayload, MENDING_PULSE_RADIUS,
} from '../../systems/armorHooks.js';
import { MapCoverShortcuts } from './mapCoverShortcuts.js';
import { applyRectHitbox } from '../../gen/artScale.js';

/** Extracted from RaidScene — methods keep `this` as the Phaser scene. */
export const RaidInteractables = {
  requestOpen(c) {
    if (c.opened || c.opening || c.sealed || (c.vineLocked && !c.vinesCut)) return;
    c.opening = true;
    if (this.isAuthority) this.openContainer(c.id, this.myId, this.me.stats.luck);
    else this.net.send({ t: 'open', id: c.id });
  },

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
    if (by === this.myId) {
      keystoneCarefulBonus(this.me, c, items);
      this.containersOpened = (this.containersOpened || 0) + 1;
    }
    this.noise(c.wx, c.wy, 48 * (this.me?.stats?.noiseMul || 1) * keystoneContainerNoiseMul(this.me), true);
    const opener = by === this.myId ? this.me : this.remote.get(by);
    const safeDrop = (px, py) => this.safeLootDropPos(c, px, py, opener);
    items.forEach((it, i) => {
      const a = (i / Math.max(1, items.length)) * Math.PI * 2;
      const pos = safeDrop(c.wx + Math.cos(a) * 10, c.wy + 10 + Math.sin(a) * 6);
      this.spawnPickup({ x: pos.x, y: pos.y, item: it });
    });
    if (credits) {
      const pos = safeDrop(c.wx, c.wy + 12);
      this.spawnPickup({ x: pos.x, y: pos.y, credits });
    }
  }

  /** Return a walkable, unblocked drop position on the player's side of a chest. */,

  safeLootDropPos(c, px, py, opener = null) {
    const lvl = this.level;
    if (!lvl?.grid) return { x: px, y: py };
    const isClear = (wx, wy) => {
      const tx = Math.floor(wx / TILE);
      const ty = Math.floor(wy / TILE);
      if (tx < 0 || ty < 0 || tx >= lvl.w || ty >= lvl.h) return false;
      const idx = ty * lvl.w + tx;
      if (isSolid(lvl.grid[idx])) return false;
      if (this.blockedTiles?.has(idx)) return false;
      return true;
    };
    if (isClear(px, py)) return { x: px, y: py };
    const dirs = [
      [0, 1], [0, -1], [1, 0], [-1, 0],
      [1, 1], [-1, 1], [1, -1], [-1, -1],
    ];
    const refX = opener?.x ?? c.wx;
    const refY = opener?.y ?? c.wy;
    let best = null;
    let bestD = Infinity;
    for (const [dx, dy] of dirs) {
      const wx = (c.x + dx) * TILE + 8;
      const wy = (c.y + dy) * TILE + 8;
      if (!isClear(wx, wy)) continue;
      const d = Math.hypot(wx - refX, wy - refY);
      if (d < bestD) { bestD = d; best = { x: wx, y: wy }; }
    }
    if (best) return best;
    if (opener && isClear(opener.x, opener.y)) return { x: opener.x, y: opener.y };
    return { x: c.wx, y: c.wy };
  },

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
  },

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
  },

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
    sprite.setScale(0.8 * WORLD_ART_SCALE).setVisible(false);
    this.tweens.add({ targets: sprite, y: y - 3, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.pickups.set(id, { id, x, y, item: data.item, credits: data.credits, sprite, seen: false, born: this.time_ });
    if (!fromNet) this.ev('pickup', { p: { id, x, y, item: data.item, credits: data.credits } });
    void lvl;
  },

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
  },

  grantPickup(id, by) {
    const pk = this.pickups.get(id);
    if (!pk || pk.taken) return;
    pk.taken = true;
    this.ev('taken', { id, by });
    this.applyTaken(id, by);
  },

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
  },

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

  /** Block weapon fire / melee while raid UI overlays are up; clear latch on open. */,

  readLore(item) {
    this.me.inv.removeUid(item.uid, 1);
    this.unlockLore();
  },

  unlockLore(opts = {}) {
    const d = save.data;
    const pool = LORE.filter((l) => !d.lore.includes(l.id));
    const biomeId = this.biome?.id;
    let candidates = pool.filter((l) => l.map === biomeId
      || (biomeId === 'foundry' && l.map === 'mines')
      || (biomeId === 'conservatory' && l.map === 'roots')
      || (biomeId === 'catacombs' && l.map === 'tombs'));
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
  },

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
  },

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
  },

  breachTick(id, amount, x, y) {
    const b = this.breaches.get(id);
    if (!b || b.broken) return;
    b.progress = Math.min(1, b.progress + amount);
    this.ev('breach', { id, progress: b.progress, x, y });
    if (b.progress >= 1) this.breachRoom(id);
  },

  breachFeedback(x, y) {
    if (!this.cameras.main.worldView.contains(x, y)) return;
    sfx.play('breach');
    this.fx.particles(x, y, { count: 5, color: 0x6b6a78, speed: 40, life: 250 });
  },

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
  },

  startGenerator(fromNet = false) {
    // Portals/lifts removed; keep a no-op stub for hand maps / legacy net events.
    if (!this.gen || this.generatorOn) return;
    this.generatorOn = true;
    this.gen.sprite?.setTint(0xb8ff7a);
    this.staticLights.push({ x: this.gen.x, y: this.gen.y, r: 70, color: 0xffd35a });
    if (this.isAuthority && !fromNet) this.ev('generator', {});
  },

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
  },

  activateExtract(id, by = this.myId) {
    const e = this.extractPoints.find((x) => x.id === id);
    // Extracts are reusable — only block while a cycle is already active.
    if (!e || e.active) return;
    if (e.type === 'lift') return;
    const Ex = RULES.extract;
    e.active = true;
    e.used = false;
    e.phase = e.type === 'waypoint' ? 'charging' : 'open';
    e.halfwaySpawned = false;
    const st = this.me?.stats || {};
    if (e.type === 'waypoint') {
      e.timer = (this.solo ? Ex.waypointSolo : Ex.waypointMp) * (st.extractTimerMul || 1);
    } else {
      e.timer = (Ex.hatchOpen ?? 30) + (st.hatchTimeBonus || 0);
    }
    e.waveT = 0;
    if (e.type === 'hatch' || e.type === 'exit_small') this.hatchOpenUntil = this.time_ + e.timer;
    this.applyExtractState({ id, active: true, timer: e.timer, phase: e.phase });
    this.ev('extract', { id, active: true, timer: e.timer, phase: e.phase });
    if (e.type === 'waypoint') {
      const noiseR = (Ex.activateNoise?.waypoint ?? 220) * (this.me?.stats?.extractNoiseMul || 1);
      const pullR = Ex.waypointPullRadius ?? 180;
      this.noise(e.x, e.y, noiseR);
      for (const en of this.enemies.values()) {
        if (!en.dead && Math.hypot(en.x - e.x, en.y - e.y) < pullR) en.hear(e.x, e.y, pullR);
      }
    } else {
      this.noise(e.x, e.y, (Ex.activateNoise?.hatch ?? 180) * (this.me?.stats?.extractNoiseMul || 1));
      void by;
    }
  }

  /** Return true if a world point is hidden from every live player's line of sight and camera. */,

  isPointHiddenFromPlayers(wx, wy) {
    const view = this.cameras?.main?.worldView;
    if (view && view.contains(wx, wy)) return false;
    const lvl = this.level;
    if (!lvl?.grid) return true;
    const tx = Math.floor(wx / TILE);
    const ty = Math.floor(wy / TILE);
    for (const p of this.livePlayers()) {
      const ptx = Math.floor(p.x / TILE);
      const pty = Math.floor(p.y / TILE);
      const dist = Math.hypot(tx - ptx, ty - pty);
      if (dist < 8) return false;
      // Raycast along grid tiles using blocksSight (no external hasLOS import needed).
      const steps = Math.max(1, Math.ceil(dist * 2));
      let blocked = false;
      for (let i = 1; i < steps; i++) {
        const f = i / steps;
        const cx = Math.floor(ptx + (tx - ptx) * f);
        const cy = Math.floor(pty + (ty - pty) * f);
        if (cx < 0 || cy < 0 || cx >= lvl.w || cy >= lvl.h || blocksSight(lvl.grid[cy * lvl.w + cx])) {
          blocked = true;
          break;
        }
      }
      if (!blocked) return false;
    }
    return true;
  }

  /** Pick a walkable floor tile far from players and strictly out of sight. */,

  randomFloorOutOfSight(minTiles = 10, maxTiles = 22) {
    const players = this.livePlayers();
    const lvl = this.level;
    if (!lvl?.grid || !players.length) return null;
    for (let attempt = 0; attempt < 80; attempt++) {
      const tx = 1 + Math.floor(Math.random() * Math.max(1, lvl.w - 2));
      const ty = 1 + Math.floor(Math.random() * Math.max(1, lvl.h - 2));
      if (isSolid(lvl.grid[ty * lvl.w + tx])) continue;
      let ok = true;
      let minD = Infinity;
      for (const p of players) {
        const d = Math.hypot(p.x / TILE - tx, p.y / TILE - ty);
        minD = Math.min(minD, d);
        if (d < minTiles) { ok = false; break; }
      }
      if (!ok || minD > maxTiles) continue;
      const wx = tx * TILE + 8;
      const wy = ty * TILE + 8;
      if (this.isPointHiddenFromPlayers(wx, wy)) return [tx, ty];
    }
    return null;
  },

  isHatchLike(e) {
    return e && (e.type === 'hatch' || e.type === 'exit_small');
  },

  applyExtractState(m) {
    const e = this.extractPoints.find((x) => x.id === m.id);
    if (!e) return;
    e.active = m.active;
    e.used = !!m.used;
    e.timer = m.timer;
    e.phase = m.phase || (this.isHatchLike(e) ? 'open' : 'charging');
    e.startT = this.time_;
    if (m.active) {
      if (this.isHatchLike(e)) this.hatchOpenUntil = this.time_ + m.timer;
      if (e.phase === 'open') {
        sfx.playWorld('generator', e.x, e.y, this, { vol: 0.7 });
        e.sprite.setTint(this.isHatchLike(e) ? 0x7fd0ff : 0x58c45e);
      } else {
        sfx.playWorld('siren', e.x, e.y, this, { vol: 0.65 });
        e.sprite.setTint(0xffd35a);
      }
    } else {
      e.sprite.clearTint();
      if (e.type === 'exit_small') e.sprite.setTint(0xa0d0ff);
    }
  },

  extractDone(id, fromNet = false) {
    const e = this.extractPoints.find((x) => x.id === id);
    if (!e) return;
    // All extract types reset after their cycle so they can be triggered again.
    if (this.isHatchLike(e)) {
      this.closeHatch(id, fromNet);
      return;
    }
    // Waypoint: when charging finishes, open for 15s (players interact with E to extract).
    if (e.phase !== 'open') {
      const openDur = RULES.extract.waypointOpen ?? 15;
      e.phase = 'open';
      e.timer = openDur;
      e.startT = this.time_;
      e.sprite.setTint(0x58c45e);
      sfx.play('generator');
      if (!fromNet && this.isAuthority) {
        this.ev('extract', { id, active: true, timer: openDur, phase: 'open' });
      }
      return;
    }
    // Open window expired — reset to reusable.
    this.resetExtract(id, true);
    if (!fromNet && this.isAuthority) this.ev('extractDone', { id });
  }

  /** Clear active/used so the extract can be triggered again (solo + MP). */,

  resetExtract(id, fromNet = false) {
    const e = this.extractPoints.find((x) => x.id === id);
    if (!e) return;
    e.active = false;
    e.used = false;
    e.phase = null;
    e.halfwaySpawned = false;
    e.timer = 0;
    e.waveT = 0;
    e.sprite.clearTint();
    if (e.type === 'exit_small') e.sprite.setTint(0xa0d0ff);
    if (this.isHatchLike(e)) this.hatchOpenUntil = 0;
    if (!fromNet && this.isAuthority) this.ev('extractReset', { id });
  },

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
  },

  openPortal(/* id, tx, ty, ttl, fromNet */) {
    // Portals removed from rooms mode; stub kept for legacy net events.
  },

  closePortal(/* id, fromNet */) {
    // no-op
  },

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
  },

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
    this.miasmaGfx = this.add.graphics().setDepth(DEPTH_MIASMA_HAZARD);
    this.waterSeeds = [];
    for (let i = 0; i < lvl.grid.length; i++) if (lvl.grid[i] === T.WATER) this.waterSeeds.push(i);
    this.hazardStart = RULES.hazard.startByBiome[this.biome.id] ?? 300;
  },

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
            this.tileAnim?.register?.(nx, ny, WATER_FRAMES);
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
  },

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
  },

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
  },

  interactKey() {
    return bindLabel('interact');
  },

  handleInteraction(dt, input) {
    const me = this.me;
    this.breachTarget = null;
    if (me.dead || me.extracted) {
      this.hud.prompt(null);
      return;
    }
    if (me.downed) {
      if (this.beingRevivedUntil > this.time_) {
        this.hud.prompt(`<b>DOWNED</b> · being revived… (${Math.ceil(me.bleed)}s)`);
      } else {
        this.hud.prompt(`<b>DOWNED</b> · bleeding out in ${Math.ceil(me.bleed)}s · a squadmate can revive you`);
      }
      return;
    }
    const near = (x, y, r) => Math.hypot(x - me.x, y - me.y) < r;
    const Ix = /** @type {any} */ (RULES.interact || {});
    const Ex = /** @type {any} */ (RULES.extract || {});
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
    // revive downed squadmates (before raid events / loot)
    if (!action && !this.solo) for (const o of this.remote.values()) {
      if (!o.downed || o.dead || o.team !== me.team || !near(o.x, o.y, Ix.reviveRadius ?? 22)) continue;
      prompt = `Hold <b>${E}</b> to revive ${o.name}`;
      holdTime = (Ix.reviveHold ?? 4) * (me.stats.reviveSpeedMul || 1);
      if (input.interact && this.time_ - (this._lastRevivePing || 0) > 0.25) {
        this._lastRevivePing = this.time_;
        this.req('reviving', { to: o.id }, () => this.net.sendTo(o.id, { t: 'reviving', by: this.myId }));
      }
      action = () => {
        o.downed = false;
        this.req('revive', { to: o.id }, () => this.net.sendTo(o.id, { t: 'revived', by: this.myId }));
        this.me.startMendingPulse?.();
      };
      break;
    }
    // random raid events (supply / merchant)
    if (!action && this.raidEventPrompt) {
      const ep = this.raidEventPrompt(near);
      if (ep?.action) {
        prompt = ep.prompt;
        action = ep.action;
        holdTime = ep.holdTime || 0;
        this._raidEventTouchMeta = ep.eventTouch || null;
      } else if (ep?.prompt) {
        prompt = ep.prompt;
        this._raidEventTouchMeta = null;
      } else {
        this._raidEventTouchMeta = null;
      }
    } else {
      this._raidEventTouchMeta = null;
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
          action = () => (this.deepDive?.active ? this.offerDeepDiveExtract('escape hatch') : this.extractLocal('escape hatch'));
        } else if (e.phase === 'open') {
          prompt = `<b>Waypoint open</b> · ${left.toFixed(1)}s · Press <b>${E}</b> to extract`;
          action = () => (this.deepDive?.active ? this.offerDeepDiveExtract('Waypoint') : this.extractLocal('Waypoint'));
        } else {
          prompt = `<b>Waypoint charging</b> · ${left.toFixed(1)}s`;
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
    // lore pages
    for (const l of this.lorePickups) {
      if (l.taken || !near(l.x, l.y, Ix.loreRadius ?? 14)) continue;
      l.taken = true;
      l.sprite.destroy();
      this.unlockLore({ room: l.room || null });
    }
    // Phase 5 shortcuts (switches / valves / levers / one-way gates / breach walls)
    if (!action) {
      for (const sc of this.shortcuts?.values?.() || []) {
        if (sc.open) continue;
        if (!near(sc.wx, sc.wy, Ix.radiusDefault ?? 26)) continue;
        if (sc.opens === 'breach') {
          holdTime = Ix.jammedDoorHold ?? 1.8;
          prompt = `Hold <b>${E}</b> to breach ${sc.label || 'wall'} (${Math.round((sc.progress || 0) * 100)}%)`;
          action = () => this.openShortcut(sc.id);
        } else if (sc.opens === 'one_way') {
          prompt = `Press <b>${E}</b> to open ${sc.label || 'one-way gate'} (Inner side)`;
          action = () => this.tryShortcutInteract(sc);
        } else {
          prompt = `Press <b>${E}</b> to use ${sc.label || 'switch'}`;
          action = () => this.tryShortcutInteract(sc);
        }
        break;
      }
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
    const touch = input.raidEventTouch;
    const interactDown = input.interact || touch?.hold;
    const interactJust = input.interactJust || touch?.just;
    if (action) {
      if (holdTime > 0) {
        if (holdUsesInteract && interactDown) {
          const keepSupplyHold = this.raidEvent?.type === 'supply_drop' && (this.interactHold || 0) > 0;
          if (this.interactTarget !== prompt) {
            if (keepSupplyHold && prompt?.includes('supply')) {
              this.interactTarget = prompt;
            } else {
              this.interactTarget = prompt;
              this.interactHold = 0;
            }
          }
          this.interactHold += dt;
          const prog = Math.min(1, this.interactHold / holdTime);
          this.hud.prompt(prompt, prog);
          this.hud.setRaidEventTouch?.({
            visible: true,
            mode: this._raidEventTouchMeta?.mode || 'hold',
            label: this._raidEventTouchMeta?.label,
            progress: prog,
          });
          if (this.interactHold >= holdTime) {
            this.interactHold = -1;
            this.interactTarget = null;
            action();
          }
          return;
        }
        this.interactHold = 0;
        this.interactTarget = null;
      } else if (interactJust) action();
    }
    if (this._raidEventTouchMeta && action) {
      this.hud.setRaidEventTouch?.({
        visible: true,
        mode: this._raidEventTouchMeta.mode,
        label: this._raidEventTouchMeta.label,
        progress: holdTime > 0 ? Math.min(1, (this.interactHold || 0) / holdTime) : 0,
      });
    } else {
      this.hud.setRaidEventTouch?.({ visible: false });
    }
    this.hud.prompt(prompt, null);
  },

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
    } else if (q.id === 'tombs_seals' || q.id === 'observatory_orrery') {
      const isOrrery = q.id === 'observatory_orrery';
      if (q.plaque) {
        const x = q.plaque.x * TILE + 8;
        const y = q.plaque.y * TILE + 8;
        if (near(x, y, 26)) {
          const order = (q.plaque.order || q.order || []).map((s) => SEAL_GLYPHS[s] || '?').join(' ');
          return {
            prompt: isOrrery
              ? `<b>Star Chart</b> · dial order: ${order}`
              : `<b>Plaque</b> · seal order: ${order}`,
          };
        }
      }
      for (const seal of q.seals || []) {
        if (seal.lit && q.complete) continue;
        const x = seal.x * TILE + 8;
        const y = seal.y * TILE + 8;
        if (!near(x, y, 26)) continue;
        const glyph = SEAL_GLYPHS[seal.symbol] || '?';
        return {
          prompt: seal.lit
            ? (isOrrery ? `<b>Dial ${glyph}</b> · aligned` : `<b>Seal ${glyph}</b> · lit`)
            : (isOrrery
              ? `Press <b>${E}</b> to align dial ${glyph}`
              : `Press <b>${E}</b> to light seal ${glyph}`),
          action: seal.lit
            ? null
            : () => this.req('quest', { event: { kind: 'seal_press', id: seal.id, symbol: seal.symbol, x: seal.x, y: seal.y } }, () => this.runQuestEvent({ kind: 'seal_press', id: seal.id, symbol: seal.symbol, x: seal.x, y: seal.y })),
        };
      }
    }
    return null;
  },

  runQuestEvent(event, from = this.myId) {
    if (!this.isAuthority || !event) return;
    const result = applyQuestEvent(this.quest, event, { rng: this.hostRng });
    this.applyQuestResult(result, from);
    this.ev('quest', { snap: serializeQuest(this.quest) });
  },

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
  },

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
  },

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
    applyRectHitbox(sprite, 14, 12, 1, 4);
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
  },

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
  },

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
  },

  reviveLocal() {
    const me = this.me;
    if (!me.downed || me.dead) return;
    const Ix = /** @type {any} */ (RULES.interact || {});
    me.downed = false;
    me.bleed = 0;
    me.hp = Math.max(1, Math.round(me.stats.hp * (me.stats.reviveHpBonus ?? Ix.reviveHpFrac ?? 0.4)));
    me.invuln = Ix.reviveInvuln ?? 1.5;
    sfx.play('revive');
    this.hud.message('Revived!', 'codex');
  },

  applyMendingPulse(source) {
    if (!source || !this.me || this.me.dead) return;
    const srcHp = source.stats?.hp || 100;
    // Local ally in range (host simulating another local source is rare; usually source === me).
    if (this.me !== source && !this.me.extracted && Math.hypot(this.me.x - source.x, this.me.y - source.y) <= MENDING_PULSE_RADIUS) {
      applyMendingHotToTarget(this.me, srcHp);
    }
    // Authoritative outbound: only the pulsing local client notifies teammates (no host re-fire).
    if (this.net && source.local) {
      const payload = mendingPulseNetPayload(source);
      for (const [id, rp] of this.remote) {
        if (rp.dead || rp.extracted || rp.team !== source.team) continue;
        if (Math.hypot(rp.x - source.x, rp.y - source.y) > MENDING_PULSE_RADIUS) continue;
        this.net.sendTo(id, payload);
      }
    }
  }
};

Object.assign(RaidInteractables, MapCoverShortcuts);
