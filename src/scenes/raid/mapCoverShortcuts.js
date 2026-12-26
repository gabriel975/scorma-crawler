// @ts-check
/**
 * Phase 5 PR3 — destructible cover, explosive props, and dynamic shortcuts.
 * Mixed into RaidScene via RaidInteractables Object.assign.
 */
import { TILE } from '../../config.js';
import { T } from '../../gen/cave.js';
import { sfx } from '../../systems/sfx.js';
import { applyArtScale, bodyPx } from '../../gen/artScale.js';
import {
  coverDefForBiome,
  explosiveDefForBiome,
  applyCoverDamage,
  coverBlocksProjectile,
  coverBlocksSight,
  coverBlocksMove,
  getChainTargets,
  canOpenOneWayGate,
  serializeCoverState,
  serializeShortcutState,
} from '../../systems/mapInteractivity.js';

export const MapCoverShortcuts = {
  initMapInteractivity() {
    this.cover = new Map();
    this.explosiveProps = new Map();
    this.shortcuts = new Map();
    this.coverByTile = new Map(); // tileKey → cover id
    this._pendingPropChains = new Set();

    const biomeId = this.biome?.id;
    const coverDef = coverDefForBiome(biomeId);
    const expDef = explosiveDefForBiome(biomeId);

    for (const raw of this.level?.cover || []) {
      this._spawnCover(raw, coverDef);
    }
    for (const raw of this.level?.explosives || []) {
      this._spawnExplosive(raw, expDef);
    }
    for (const raw of this.level?.shortcuts || []) {
      this._spawnShortcut(raw);
    }
  },

  _spawnCover(raw, biomeDef) {
    const def = { ...(biomeDef || {}), ...(raw.def || {}), kind: raw.kind || biomeDef?.kind };
    if (!def?.kind) return;
    const wx = raw.x * TILE + 8;
    const wy = raw.y * TILE + 8;
    const tex = def.texture || 'crate';
    const sprite = this.propGroup
      ? this.propGroup.create(wx, wy, tex).setDepth(wy)
      : this.add.image(wx, wy, tex).setDepth(wy);
    if (sprite.body) {
      applyArtScale(sprite);
      sprite.body.setCircle(bodyPx(5), bodyPx(3), bodyPx(3));
      sprite.refreshBody?.();
    }
    if (def.shimmer) sprite.setTint(0xa78bfa);
    const id = raw.id || `cv${this.cover.size}`;
    const entry = {
      id,
      kind: def.kind,
      x: raw.x,
      y: raw.y,
      wx,
      wy,
      sprite,
      hp: raw.hp ?? def.hp ?? 40,
      maxHp: def.hp ?? 40,
      broken: false,
      blocksMove: def.blocksMove !== false,
      blocksProj: def.blocksProj !== false,
      blocksSight: !!def.blocksSight,
      onBreak: def.onBreak || 'debris',
      sporeSlow: def.sporeSlow,
      sporeDuration: def.sporeDuration,
      sporeRadius: def.sporeRadius,
      debris: null,
    };
    this.cover.set(id, entry);
    this.coverByTile.set(raw.y * this.level.w + raw.x, id);
    if (coverBlocksMove(entry)) this.blockedTiles.add(raw.y * this.level.w + raw.x);
  },

  _spawnExplosive(raw, biomeDef) {
    const def = { ...(biomeDef || {}), ...(raw.def || {}), kind: raw.kind || biomeDef?.kind };
    if (!def?.kind) return;
    const wx = raw.x * TILE + 8;
    const wy = raw.y * TILE + 8;
    const tex = def.texture || 'barrel';
    const sprite = this.propGroup
      ? this.propGroup.create(wx, wy, tex).setDepth(wy)
      : this.add.image(wx, wy, tex).setDepth(wy);
    if (sprite.body) {
      applyArtScale(sprite);
      sprite.body.setCircle(bodyPx(5), bodyPx(3), bodyPx(3));
      sprite.refreshBody?.();
    }
    if (def.kind === 'rune_crystal') sprite.setTint(0xc04ad4);
    if (def.kind === 'unstable_lens') sprite.setTint(0xd8b25a);
    if (def.kind === 'spore_pod') sprite.setTint(0xb6e35a);
    const id = raw.id || `xp${this.explosiveProps.size}`;
    const entry = {
      id,
      kind: def.kind,
      x: raw.x,
      y: raw.y,
      wx,
      wy,
      sprite,
      exploded: false,
      def,
    };
    this.explosiveProps.set(id, entry);
    if (def.blocksMove !== false) this.blockedTiles.add(raw.y * this.level.w + raw.x);
  },

  _spawnShortcut(raw) {
    const id = raw.id || `sc${this.shortcuts.size}`;
    const tiles = (raw.tiles || []).map((t) => (Array.isArray(t) ? t : [t.x, t.y]));
    const ix = raw.x ?? tiles[0]?.[0] ?? 0;
    const iy = raw.y ?? tiles[0]?.[1] ?? 0;
    const wx = ix * TILE + 8;
    const wy = iy * TILE + 8;
    const tex = raw.interactTex || (raw.kind === 'one_way_gate' || raw.kind === 'breach_wall' ? (raw.kind === 'breach_wall' ? 'cracked_wall' : 'gate') : 'power_switch_off');
    let sprite = null;
    if (raw.kind !== 'breach_wall' || raw.hasSwitch) {
      sprite = this.add.image(wx, wy, tex).setDepth(wy);
    }
    // Mapgen leaves shortcut tiles as WALL. Breach walls get a cracked overlay.
    // Opening converts sealed tiles to FLOOR / RUBBLE — connectivity stays intact via hallways.
    if (!raw.open && raw.opens === 'breach') {
      for (const [tx, ty] of tiles) {
        this.add.image(tx * TILE + 8, ty * TILE + 8, 'cracked_wall').setDepth(ty * TILE + 2).setAlpha(0.9);
      }
    }
    const entry = {
      id,
      kind: raw.kind,
      opens: raw.opens,
      x: ix,
      y: iy,
      wx,
      wy,
      tiles,
      sprite,
      open: !!raw.open,
      gateToward: raw.gateToward || 'outer',
      innerSide: raw.innerSide || null,
      progress: 0,
      label: raw.label || raw.kind,
    };
    this.shortcuts.set(id, entry);
  },

  coverAtTile(tx, ty) {
    const id = this.coverByTile?.get?.(ty * this.level.w + tx);
    return id ? this.cover.get(id) : null;
  },

  coverBlocksProjAt(tx, ty) {
    return coverBlocksProjectile(this.coverAtTile(tx, ty));
  },

  coverBlocksSightAt(tx, ty) {
    return coverBlocksSight(this.coverAtTile(tx, ty));
  },

  shortcutBlocksAt(tx, ty) {
    for (const s of this.shortcuts?.values?.() || []) {
      if (s.open) continue;
      if (s.opens === 'breach') continue; // wall tiles already solid
      for (const [sx, sy] of s.tiles || []) {
        if (sx === tx && sy === ty) return true;
      }
    }
    return false;
  },

  hitCoverAt(tx, ty, amount, from = null) {
    const cover = this.coverAtTile(tx, ty);
    if (!cover || cover.broken) return false;
    if (!this.isAuthority) {
      this.req('coverHit', { id: cover.id, amount, tx, ty }, () => this.hitCover(cover.id, amount, from));
      return true;
    }
    this.hitCover(cover.id, amount, from);
    return true;
  },

  hitCover(id, amount, from = null, fromNet = false) {
    const cover = this.cover?.get?.(id);
    if (!cover || cover.broken) return;
    if (!fromNet && !this.isAuthority) {
      this.req('coverHit', { id, amount }, () => this.hitCover(id, amount, from));
      return;
    }
    const { broken, hp } = applyCoverDamage(cover, amount);
    if (this.isAuthority && !fromNet) this.ev('coverHit', { id, hp, amount, from });
    if (cover.sprite && !broken) {
      cover.sprite.setTint(0xffaaaa);
      this.time.delayedCall(80, () => { if (!cover.broken) cover.sprite?.clearTint?.(); });
    }
    if (broken) this.breakCover(id, fromNet);
    void from;
  },

  breakCover(id, fromNet = false) {
    const cover = this.cover?.get?.(id);
    if (!cover || (cover.broken && cover.debris)) {
      if (cover) cover.broken = true;
      return;
    }
    cover.broken = true;
    cover.hp = 0;
    this.blockedTiles.delete(cover.y * this.level.w + cover.x);
    if (cover.sprite?.body) cover.sprite.body.enable = false;
    // Cosmetic debris — does not block
    if (cover.sprite) {
      cover.sprite.setAlpha(0.35).setTint(0x888888);
      cover.debris = cover.sprite;
    }
    this.fx.particles(cover.wx, cover.wy, { count: 12, color: 0x9a8b78, speed: 55, life: 400 });
    sfx.play('collapse', { vol: 0.45 });
    if (cover.onBreak === 'slow_spores') {
      this.addZone?.({
        x: cover.wx,
        y: cover.wy,
        r: cover.sporeRadius || 28,
        t: cover.sporeDuration || 1.2,
        slow: cover.sporeSlow || 0.35,
        owner: null,
        poison: false,
        dmg: 0,
      });
    }
    if (this.isAuthority && !fromNet) this.ev('coverBreak', { id });
  },

  hitExplosiveAt(tx, ty, from = null) {
    for (const p of this.explosiveProps?.values?.() || []) {
      if (p.exploded || p.x !== tx || p.y !== ty) continue;
      this.explodeProp(p.id, from);
      return true;
    }
    return false;
  },

  explodeProp(id, from = null, fromNet = false) {
    const prop = this.explosiveProps?.get?.(id);
    if (!prop || prop.exploded) return;
    if (!fromNet && !this.isAuthority) {
      this.req('propExplode', { id }, () => this.explodeProp(id, from));
      return;
    }
    prop.exploded = true;
    this.blockedTiles.delete(prop.y * this.level.w + prop.x);
    if (prop.sprite) {
      if (prop.sprite.body) prop.sprite.body.enable = false;
      prop.sprite.setAlpha(0.2);
    }
    const d = prop.def || {};
    if (this.isAuthority && !fromNet) this.ev('propExplode', { id, kind: prop.kind, x: prop.wx, y: prop.wy });

    if (d.cloudRadius) {
      this.addZone?.({
        x: prop.wx,
        y: prop.wy,
        r: d.cloudRadius,
        t: d.cloudDuration || 6,
        slow: 0.25,
        poison: true,
        dmg: 4,
        owner: from,
      });
      this.fx.particles(prop.wx, prop.wy, { count: 16, color: 0xb6e35a, speed: 40, life: 600 });
      sfx.play('explode', { vol: 0.4 });
    } else if (d.beam) {
      const len = d.beamLength || 96;
      const ang = (prop.beamAngle != null) ? prop.beamAngle : Math.random() * Math.PI * 2;
      this.telegraphLine(prop.wx, prop.wy, ang, len, 0.15, fromNet);
      const steps = Math.ceil(len / 8);
      for (let i = 0; i <= steps; i++) {
        const px = prop.wx + Math.cos(ang) * (i / steps) * len;
        const py = prop.wy + Math.sin(ang) * (i / steps) * len;
        this._propBlastPoint(px, py, d.beamWidth || 14, d.dmg || 28, d.element || 'void', from);
      }
      this.fx.particles(prop.wx, prop.wy, { count: 10, color: 0xd8b25a, speed: 70, life: 350 });
      sfx.play('explode', { vol: 0.5 });
    } else {
      // Radius blast (slag drum / rune crystal)
      if (!fromNet) this.explode(prop.wx, prop.wy, d.radius || 40, d.dmg || 24, from || this.myId, d.element || 'fire');
      else this.explode(prop.wx, prop.wy, d.radius || 40, d.dmg || 24, from, d.element || 'fire', true);
    }

    // Chain reactions (host only)
    if (this.isAuthority && d.chainKind && d.chainRadius) {
      const targets = getChainTargets(
        [...this.explosiveProps.values()],
        prop,
        d.chainRadius,
        d.chainKind,
        TILE,
      );
      for (const t of targets) {
        if (this._pendingPropChains.has(t.id)) continue;
        this._pendingPropChains.add(t.id);
        this.time.delayedCall(120 + Math.random() * 180, () => {
          this._pendingPropChains.delete(t.id);
          this.explodeProp(t.id, from);
        });
      }
    }
  },

  _propBlastPoint(wx, wy, r, dmg, element, from) {
    const me = this.me;
    if (me && !me.dead && Math.hypot(me.x - wx, me.y - wy) <= r) {
      me.takeDamage(dmg, { element, source: 'prop' });
    }
    if (!this.isAuthority) return;
    for (const e of this.enemies.values()) {
      if (e.dead) continue;
      if (Math.hypot(e.x - wx, e.y - wy) > r + (e.def?.size || 12) / 2) continue;
      this.damageEnemy(e, { amount: dmg, element, isBullet: false, from: from || 'prop' });
    }
  },

  tryShortcutInteract(sc) {
    if (!sc || sc.open) return;
    if (sc.opens === 'one_way') {
      const wing = this._playerWingId?.() || this._wingAtWorld?.(this.me.x, this.me.y);
      if (!canOpenOneWayGate(wing, sc.gateToward || 'outer')) {
        sfx.play('deny');
        this.hud.message('One-way — open from the Inner side', 'red');
        return;
      }
    }
    if (sc.opens === 'breach') {
      // Instant interact breach OR heavy damage path elsewhere
      this.openShortcut(sc.id);
      return;
    }
    this.openShortcut(sc.id);
  },

  openShortcut(id, fromNet = false) {
    const sc = this.shortcuts?.get?.(id);
    if (!sc || sc.open) return;
    if (!fromNet && !this.isAuthority) {
      this.req('shortcutOpen', { id }, () => this.openShortcut(id));
      return;
    }
    sc.open = true;
    for (const [tx, ty] of sc.tiles || []) {
      this.setTile(tx, ty, sc.opens === 'breach' ? T.RUBBLE : T.FLOOR);
    }
    if (sc.sprite) {
      if (sc.kind === 'power_switch' || sc.kind === 'valve' || sc.kind === 'lever' || sc.kind === 'align_switch') {
        sc.sprite.setTexture('power_switch_on');
      } else {
        this.tweens.add({ targets: sc.sprite, alpha: 0.25, duration: 400 });
      }
    }
    this.fx.particles(sc.wx, sc.wy, { count: 10, color: 0xffd35a, speed: 40, life: 400 });
    sfx.play('unlock');
    this.hud.message(`${sc.label || 'Shortcut'} opened`, 'codex');
    if (this.isAuthority && !fromNet) this.ev('shortcutOpen', { id });
  },

  damageShortcutBreach(id, amount) {
    const sc = this.shortcuts?.get?.(id);
    if (!sc || sc.open || sc.opens !== 'breach') return;
    sc.progress = Math.min(1, (sc.progress || 0) + amount);
    if (sc.progress >= 1) this.openShortcut(id);
  },

  applyCoverHit(m) {
    const cover = this.cover?.get?.(m.id);
    if (!cover) return;
    cover.hp = m.hp ?? cover.hp;
    if (cover.sprite) cover.sprite.setTint(0xffaaaa);
  },

  applyCoverBreak(m) {
    this.breakCover(m.id, true);
  },

  applyPropExplode(m) {
    this.explodeProp(m.id, null, true);
  },

  applyShortcutOpen(m) {
    this.openShortcut(m.id, true);
  },

  applyCoverSnapshot(list) {
    for (const s of list || []) {
      const c = this.cover?.get?.(s.id);
      if (!c) continue;
      c.hp = s.hp ?? c.hp;
      if (s.broken && !c.broken) this.breakCover(s.id, true);
    }
  },

  applyShortcutSnapshot(list) {
    for (const s of list || []) {
      const sc = this.shortcuts?.get?.(s.id);
      if (!sc) continue;
      if (s.open && !sc.open) this.openShortcut(s.id, true);
    }
  },

  getCoverSnap() {
    return serializeCoverState(this.cover);
  },

  getExplosiveSnap() {
    const list = [];
    for (const p of this.explosiveProps?.values?.() || []) {
      list.push({ id: p.id, kind: p.kind, exploded: !!p.exploded });
    }
    return list;
  },

  getShortcutSnap() {
    return serializeShortcutState(this.shortcuts);
  },

  applyExplosiveSnapshot(list) {
    for (const s of list || []) {
      if (s.exploded) this.explodeProp(s.id, null, true);
    }
  },

  _wingAtWorld(wx, wy) {
    const tx = Math.floor(wx / TILE);
    const ty = Math.floor(wy / TILE);
    for (const r of this.level?.placedRooms || []) {
      if (tx >= r.x && tx < r.x + r.w && ty >= r.y && ty < r.y + r.h) return r.wingId || null;
    }
    return null;
  },

  _playerWingId() {
    return this._wingAtWorld(this.me?.x || 0, this.me?.y || 0);
  },
};

