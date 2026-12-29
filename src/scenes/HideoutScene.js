// @ts-check
import Phaser from 'phaser';
import { Avatar } from '../entities/Avatar.js';
import { applyPlayerHitbox } from '../gen/artScale.js';
import { appearanceFromSave } from '../gen/appearance.js';
import { lookFromNet, lookFromEquipment } from '../gen/playerLook.js';
import { getBinds, phaserKeyCode } from '../systems/keybinds.js';
import { save } from '../systems/save.js';
import {
  HIDEOUT_STATIONS,
  HIDEOUT_SPAWNS,
  HIDEOUT_HEIGHT,
  HIDEOUT_WIDTH,
  stationClickContains,
} from '../data/hideout.js';
import {
  buildHideoutCollision,
  clampToOpenArea,
  nearestDecorSlot,
  decorSlotWorld,
  HIDEOUT_PLAYER_MIN_CENTER_Y,
} from './hideout/hideoutLayout.js';
import {
  bakeHideoutTextures,
  bakeHideoutFloor,
  stationTextureKey,
  bakeTrophyPlaque,
  trophyBossTexture,
  FLOOR_KEY,
} from '../gen/hideoutArt.js';
import { BOSS_TROPHY_IDS } from '../data/hideout.js';
import { syncHideoutCamera } from '../systems/hideoutRender.js';

const MOVE_SPEED = 95;

export default class HideoutScene extends Phaser.Scene {
  constructor() {
    super('Hideout');
    this.bridge = null;
    this.wallBodies = null;
    this.localAvatar = null;
    this.remoteAvatars = new Map();
    this.moveTarget = null;
    this.keys = null;
    this.nearStation = null;
    this._decorSprites = [];
    this._lastPosSend = 0;
    this._snapshot = null;
    this.reducedMotion = false;
    this.joystick = { x: 0, y: 0 };
    this._keyState = {};
    this._wallCollider = null;
  }

  setJoystickVector(v) {
    this.joystick = v || { x: 0, y: 0 };
  }

  init(data) {
    this.bridge = data?.bridge || null;
    this._snapshot = data?.snapshot || null;
  }

  create() {
    bakeHideoutTextures(this);
    this.reducedMotion = !!save.data?.settings?.shake === false;
    this.physics.world.setBounds(0, 0, HIDEOUT_WIDTH, HIDEOUT_HEIGHT);
    this.cameras.main.setBounds(0, 0, HIDEOUT_WIDTH, HIDEOUT_HEIGHT);
    this.cameras.main.setScroll(0, 0);
    syncHideoutCamera(this.game);

    this.floor = this.add.image(0, 0, FLOOR_KEY).setOrigin(0).setDepth(0);
    this.wallLayer = this.add.graphics().setDepth(5);
    this.trophyLayer = this.add.group();
    this.stationMarkers = this.add.group();
    this.wallBodies = this.physics.add.staticGroup();
    bakeHideoutFloor(this, this.currentUpgrades());
    this.floor.setTexture(FLOOR_KEY);
    this.rebuildWalls();

    this.input.on('pointerdown', (ptr) => {
      if (this.bridge?.inputBlocked?.()) return;
      const wp = this.cameras.main.getWorldPoint(ptr.x, ptr.y);
      if (this.bridge?.onWorldTap?.(wp.x, wp.y)) return;
      const peer = this.peerAt(wp.x, wp.y);
      if (peer && this.bridge?.openPeerMenu?.(peer, ptr)) return;
      const station = this.stationAtClick(wp.x, wp.y);
      if (station) {
        this.bridge?.openStation?.(station);
        this.walkTo(station.x, station.y + 12);
        return;
      }
      this.walkTo(wp.x, wp.y);
    });

    this.applyKeybinds();
    this.spawnLocal();
    this.paintDecor();
    this.events.on('wake', () => {
      syncHideoutCamera(this.game);
      this.bridge?.onSceneReady?.();
    });
    this.bridge?.onSceneReady?.();
    syncHideoutCamera(this.game);
  }

  rebuildWalls() {
    const up = this.currentUpgrades();
    const rects = buildHideoutCollision(up);
    bakeHideoutFloor(this, up);
    if (this.floor) this.floor.setTexture(FLOOR_KEY);
    this.wallLayer.clear();
    for (const w of rects) {
      this.paintWallBlock(w.x, w.y, w.w, w.h);
    }
    this.paintWingDoors(up);
    this.refreshStationSprites();
    this.wallBodies.clear(true, true);
    for (const w of rects) {
      const b = this.wallBodies.create(w.x + w.w / 2, w.y + w.h / 2, 'px4');
      b.setDisplaySize(w.w, w.h);
      b.setVisible(false);
      b.body.setSize(w.w, w.h);
    }
    this.paintDecor();
    this.bindWallCollider();
  }

  currentUpgrades() {
    return this._snapshot?.upgrades || save.data?.hideout?.upgrades || {};
  }

  applyPublicSnapshot(snap) {
    this._snapshot = snap;
    this.rebuildWalls();
    const body = this.localAvatar?.body;
    if (body) {
      const p = clampToOpenArea(body.x, body.y, snap?.upgrades || {});
      body.setPosition(p.x, p.y);
    }
  }

  spawnLocal() {
    const spawn = HIDEOUT_SPAWNS[0];
    const app = appearanceFromSave();
    const look = lookFromEquipment(save.data?.loadout, app);
    this.localAvatar = new Avatar(this, spawn.x, spawn.y, {
      physics: true,
      label: save.data?.name || 'Crawler',
      cosmetics: app.cos,
      look,
    });
    applyPlayerHitbox(this.localAvatar.body.body);
    this.localAvatar.body.body.setCollideWorldBounds(true);
    this.localAvatar.held.setVisible(false);
    this.bindWallCollider();
  }

  bindWallCollider() {
    if (this._wallCollider) {
      this._wallCollider.destroy();
      this._wallCollider = null;
    }
    if (this.localAvatar?.body && this.wallBodies) {
      this._wallCollider = this.physics.add.collider(this.localAvatar.body, this.wallBodies);
    }
  }

  applyKeybinds() {
    const kb = this.input.keyboard;
    const binds = getBinds();
    this.keys = {};
    for (const [action, name] of Object.entries(binds)) {
      const code = phaserKeyCode(name);
      if (code == null) continue;
      this.keys[action] = kb.addKey(code, false);
    }
  }

  walkTo(x, y, onArrive) {
    this.moveTarget = { x, y, onArrive };
  }

  peerAt(x, y) {
    for (const [id, r] of this.remoteAvatars) {
      const dx = r.avatar.body.x - x;
      const dy = r.avatar.body.y - y;
      if (Math.hypot(dx, dy) < 14) return { id, ...r.meta };
    }
    return null;
  }

  stationAtClick(x, y) {
    let best = null;
    let bestD = Infinity;
    for (const s of HIDEOUT_STATIONS) {
      if (!stationClickContains(s, x, y)) continue;
      const d = Math.hypot(x - s.x, y - s.y);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    return best;
  }

  stationAt(x, y) {
    let best = null;
    let bestD = Infinity;
    for (const s of HIDEOUT_STATIONS) {
      const dx = x - s.x;
      const dy = y - s.y;
      let hit = false;
      if (dy > 0 && dy < 52 && Math.abs(dx) <= s.r + 14) hit = true;
      else {
        const front = dy > 0 && dy < 42 ? 14 : 0;
        const rad = s.r + (s.id === 'trophy_wall' ? 8 : 14);
        if (Math.hypot(dx, dy + front) <= rad) {
          if (s.id !== 'trophy_wall' && dy < -10) hit = false;
          else hit = true;
        }
      }
      if (!hit) continue;
      const d = Math.hypot(dx, dy);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    return best;
  }

  update(_t, dt) {
    const dtSec = dt / 1000;
    this.updateLocalMove(dtSec);
    this.enforceRoomFloor();
    this.updateRemotes(dtSec);
    this.checkStationProximity();
    const now = this.time.now;
    if (now - this._lastPosSend > 100) {
      this._lastPosSend = now;
      const b = this.localAvatar?.body;
      if (b) this.bridge?.sendLocalPos?.({ x: b.x, y: b.y, moving: !!this.moveTarget });
    }
    this.bridge?.onFrame?.();
  }

  updateLocalMove(dt) {
    if (!this.localAvatar || this.bridge?.inputBlocked?.()) {
      this.localAvatar?.body?.body?.setVelocity(0, 0);
      return;
    }
    let mx = this.joystick?.x || 0;
    let my = this.joystick?.y || 0;
    if (this.keys?.up?.isDown) my -= 1;
    if (this.keys?.down?.isDown) my += 1;
    if (this.keys?.left?.isDown) mx -= 1;
    if (this.keys?.right?.isDown) mx += 1;

    const body = this.localAvatar.body;
    if (mx !== 0 || my !== 0) {
      this.moveTarget = null;
      const len = Math.hypot(mx, my) || 1;
      body.body.setVelocity((mx / len) * MOVE_SPEED, (my / len) * MOVE_SPEED);
      this.localAvatar.setVisual(body.x, body.y, Math.atan2(my, mx), true, null, false, false);
      return;
    }

    if (this.moveTarget) {
      const dx = this.moveTarget.x - body.x;
      const dy = this.moveTarget.y - body.y;
      const d = Math.hypot(dx, dy);
      const arriveR = this.moveTarget.onArrive ? 14 : 4;
      if (d < arriveR) {
        body.body.setVelocity(0, 0);
        const cb = this.moveTarget.onArrive;
        this.moveTarget = null;
        cb?.();
        this.localAvatar.setVisual(body.x, body.y, 0, false, null, false, false);
        return;
      }
      body.body.setVelocity((dx / d) * MOVE_SPEED, (dy / d) * MOVE_SPEED);
      this.localAvatar.setVisual(body.x, body.y, Math.atan2(dy, dx), true, null, false, false);
      return;
    }
    body.body.setVelocity(0, 0);
    this.localAvatar.setVisual(body.x, body.y, 0, false, null, false, false);
  }

  enforceRoomFloor() {
    const b = this.localAvatar?.body;
    if (!b?.body) return;
    if (b.y < HIDEOUT_PLAYER_MIN_CENTER_Y) {
      b.setPosition(b.x, HIDEOUT_PLAYER_MIN_CENTER_Y);
      b.body.setVelocity(b.body.velocity.x, Math.max(0, b.body.velocity.y));
    }
  }

  checkStationProximity() {
    const b = this.localAvatar?.body;
    if (!b) return;
    const st = this.stationAt(b.x, b.y);
    this.nearStation = st;
    const interactKey = this.keys?.interact;
    if (st && interactKey && Phaser.Input.Keyboard.JustDown(interactKey)) {
      if (!this.bridge?.inputBlocked?.()) this.bridge?.openStation?.(st);
    }
  }

  tryInteract() {
    if (this.nearStation) this.bridge?.openStation?.(this.nearStation);
  }

  updateRemotes(dt) {
    for (const [id, r] of this.remoteAvatars) {
      if (!r.target) continue;
      const dx = r.target.x - r.avatar.body.x;
      const dy = r.target.y - r.avatar.body.y;
      const d = Math.hypot(dx, dy);
      if (d < 2) {
        r.avatar.body.setPosition(r.target.x, r.target.y);
        r.avatar.setVisual(r.target.x, r.target.y, 0, false, null, false, false);
        continue;
      }
      const sp = Math.min(d, MOVE_SPEED * dt * 1.2);
      const nx = r.avatar.body.x + (dx / d) * sp;
      const ny = r.avatar.body.y + (dy / d) * sp;
      r.avatar.body.setPosition(nx, ny);
      r.avatar.setVisual(nx, ny, Math.atan2(dy, dx), d > 4, null, false, false);
    }
  }

  syncRoster(roster, myId, net) {
    const ids = new Set();
    for (const p of roster || []) {
      if (p.id === myId) continue;
      ids.add(p.id);
      let r = this.remoteAvatars.get(p.id);
      if (!r) {
        const idx = (p.index ?? 0) % HIDEOUT_SPAWNS.length;
        const sp = HIDEOUT_SPAWNS[idx];
        const look = lookFromNet(p);
        const av = new Avatar(this, sp.x, sp.y, {
          physics: false,
          label: p.name || 'Crawler',
          cosmetics: p.cos,
          look,
        });
        av.held.setVisible(false);
        r = { avatar: av, target: { x: sp.x, y: sp.y } };
        this.remoteAvatars.set(p.id, r);
      }
      r.meta = p;
      this.bridge?.syncPlayerLabel?.(p.id, p);
    }
    for (const [id, r] of this.remoteAvatars) {
      if (!ids.has(id)) {
        r.avatar.destroy();
        this.remoteAvatars.delete(id);
        this.bridge?.removePlayerLabel?.(id);
      }
    }
  }

  setRemotePos(id, pos) {
    const r = this.remoteAvatars.get(id);
    if (r && pos) r.target = { x: pos.x, y: pos.y };
  }

  paintWallBlock(x, y, w, h) {
    const g = this.wallLayer;
    g.fillStyle(0x3a3548, 1);
    g.fillRect(x, y, w, h);
    g.fillStyle(0x524a5c, 1);
    g.fillRect(x, y, w, Math.min(3, h));
    g.fillStyle(0x2a2434, 1);
    g.fillRect(x, y + Math.max(0, h - 3), w, Math.min(3, h));
    if (w >= 8 && h >= 8) {
      g.fillStyle(0x2e2838, 1);
      g.fillRect(x + 2, y + 3, w - 4, h - 5);
    }
  }

  paintWingDoors(upgrades) {
    this.wallLayer.fillStyle(0x1a1524, 1);
    if (!upgrades?.wing_left) {
      this.wallLayer.fillRect(112, 150, 10, 68);
      this.wallLayer.fillStyle(0x6a5038, 1);
      this.wallLayer.fillRect(114, 172, 6, 24);
      this.wallLayer.fillStyle(0x8b6914, 1);
      this.wallLayer.fillRect(115, 173, 4, 22);
    }
    if (!upgrades?.wing_right) {
      this.wallLayer.fillStyle(0x1a1524, 1);
      this.wallLayer.fillRect(358, 150, 10, 68);
      this.wallLayer.fillStyle(0x6a5038, 1);
      this.wallLayer.fillRect(360, 172, 6, 24);
      this.wallLayer.fillStyle(0x8b6914, 1);
      this.wallLayer.fillRect(361, 173, 4, 22);
    }
  }

  refreshStationSprites() {
    const up = this.currentUpgrades();
    if (this.stationMarkers?.clear) this.stationMarkers.clear(true, true);
    for (const s of HIDEOUT_STATIONS) {
      const key = stationTextureKey(s.id, up);
      if (!this.textures.exists(key)) continue;
      const scale = s.id === 'trophy_wall' ? 1 : 1.35;
      const g = this.add.image(s.x, s.y, key).setDepth(6).setScale(scale);
      this.stationMarkers.add(g);
    }
    this.paintTrophyPlaques();
  }

  paintTrophyPlaques() {
    if (this.trophyLayer?.clear) this.trophyLayer.clear(true, true);
    else this.trophyLayer?.getChildren?.()?.forEach((c) => c.destroy());
    const trophies = this._snapshot?.trophies || save.data?.hideout?.trophies || {};
    const wallUp = this._snapshot?.trophyWallUp || save.data?.hideout?.upgrades?.trophy_wall;
    const xs = [200, 228, 256, 284];
    BOSS_TROPHY_IDS.forEach((bossId, i) => {
      const earned = (trophies[bossId] || 0) > 0;
      const px = xs[i];
      const py = 108;
      const plaqueKey = bakeTrophyPlaque(this, bossId, earned);
      const plaque = this.add.image(px, py, plaqueKey).setDepth(7);
      this.trophyLayer.add(plaque);
      if (earned) {
        const tex = trophyBossTexture(bossId);
        if (tex && this.textures.exists(tex)) {
          const icon = this.add.image(px, py + 1, tex).setDepth(8).setScale(0.22);
          if (!wallUp) icon.setTint(0xcccccc);
          this.trophyLayer.add(icon);
        }
      }
    });
    if (wallUp) {
      const lampL = this.add.image(188, 100, 'hideout_trophy_lamp').setDepth(6);
      const lampR = this.add.image(292, 100, 'hideout_trophy_lamp').setDepth(6);
      this.trophyLayer.add(lampL);
      this.trophyLayer.add(lampR);
    }
  }

  paintDecor() {
    for (const s of this._decorSprites) s.destroy();
    this._decorSprites = [];
    const placed = this._snapshot?.decorPlaced || save.data?.hideout?.decorPlaced || {};
    const slots = Object.entries(placed);
    for (const [slot, decorId] of slots) {
      const pos = decorSlotPosition(slot);
      if (!pos) continue;
      const key = `hideout_decor_${decorId}`;
      if (!this.textures.exists(key)) continue;
      const img = this.add.image(pos.x, pos.y, key).setDepth(pos.depth || 4);
      this._decorSprites.push(img);
    }
    if (this._snapshot?.trophyWallUp || save.data?.hideout?.upgrades?.trophy_wall) {
      const back = this.add.image(240, 108, 'hideout_trophy_back').setDepth(3);
      this._decorSprites.push(back);
    }
  }

  getLocalPosition() {
    const b = this.localAvatar?.body;
    return b ? { x: b.x, y: b.y } : null;
  }

  shutdown() {
    this.remoteAvatars.forEach((r) => r.avatar.destroy());
    this.remoteAvatars.clear();
    this.localAvatar?.destroy();
    this.localAvatar = null;
  }
}

function decorSlotPosition(slot) {
  const p = decorSlotWorld(slot);
  if (!p) return null;
  const depth = slot.includes('_w') ? 7 : 4;
  return { ...p, depth };
}