// @ts-check
/**
 * Shared visuals for local and remote players: directional body, rotating held weapon,
 * cosmetic layers (aura / outfit / hat / weaponSkin), label.
 * Cosmetics are purely visual — physics hitbox is owned by Player via PLAYER_HITBOX_*.
 */
import { WORLD_ART_SCALE, ART_SCALE } from '../config.js';
import { applyArtScale } from '../gen/artScale.js';
import { sanitizeCosmetics, getCosmetic, DEFAULT_COSMETICS } from '../data/cosmetics.js';

/**
 * `player_side` vector/pixel art faces LEFT. Flip when horizontal aim is RIGHT.
 * Shared by local Avatar, RemotePlayer (via Avatar.setVisual), and cosmetics hat flip.
 * @param {number} aimCos cos(aimAngle); negative = left, positive = right
 */
export function playerSideNeedsFlipX(aimCos) {
  return aimCos > 0;
}

export class Avatar {
  /**
   * @param {any} scene
   * @param {number} x
   * @param {number} y
   * @param {{ physics?: boolean, label?: string|null, color?: string, cosmetics?: object }} [opts]
   */
  constructor(scene, x, y, { physics = false, label = null, color = '#ffd35a', cosmetics = null } = {}) {
    this.scene = scene;
    this.cosmetics = sanitizeCosmetics(cosmetics || DEFAULT_COSMETICS);

    // Aura sits behind the body
    this.aura = scene.add.image(x, y, 'glow_soft').setDepth(9).setVisible(false).setBlendMode('ADD');
    applyArtScale(this.aura);

    this.body = physics
      ? scene.physics.add.sprite(x, y, 'player_down', 0)
      : scene.add.sprite(x, y, 'player_down', 0);
    applyArtScale(this.body);
    this.body.setDepth(10);

    this.held = scene.add.image(x, y, 'held_melee').setOrigin(0.2, 0.5).setDepth(11);
    applyArtScale(this.held);

    this.hat = scene.add.image(x, y - 12, 'px4').setDepth(12).setVisible(false);
    applyArtScale(this.hat);

    this.shadow = scene.add.image(x, y + 7, 'shadow').setDepth(9).setAlpha(0.6);
    applyArtScale(this.shadow);

    this.label = label
      ? scene.add.text(x, y - 13, label, {
        fontFamily: 'monospace', fontSize: '16px', color, stroke: '#000', strokeThickness: 3, resolution: 4,
      }).setOrigin(0.5).setScale(0.32).setDepth(12)
      : null;
    this.dot = label
      ? scene.add.image(x, y - 18, 'px4').setTint(parseInt(color.slice(1), 16)).setDepth(12)
      : null;
    if (this.dot) applyArtScale(this.dot, 0.6 / WORLD_ART_SCALE); // net ~0.6 visual

    for (const d of ['down', 'up', 'side']) {
      const key = `player_${d}_walk`;
      if (!scene.anims.exists(key)) {
        scene.anims.create({
          key,
          frames: scene.anims.generateFrameNumbers(`player_${d}`, { start: 0, end: 1 }),
          frameRate: 9,
          repeat: -1,
        });
      }
    }

    this.kick = 0;
    this.swing = 0;
    /** Procedural juice (animJuice) — optional. */
    this.juice = null;
    /** Smooth aim lag (rad). */
    this._aimSmooth = 0;
    this._breath = Math.random() * Math.PI * 2;
    this._bob = 0;
    this._squash = { x: 1, y: 1 };
    this._ghosts = [];

    this.applyCosmetics(this.cosmetics);
  }

  /**
   * @param {Partial<Record<string, string>>|null|undefined} next
   */
  applyCosmetics(next) {
    this.cosmetics = sanitizeCosmetics(next);
    const outfit = getCosmetic(this.cosmetics.outfit, 'outfit');
    const hat = getCosmetic(this.cosmetics.hat, 'hat');
    const aura = getCosmetic(this.cosmetics.aura, 'aura');
    const skin = getCosmetic(this.cosmetics.weaponSkin, 'weaponSkin');

    // Outfit tint on body
    if (outfit.none || outfit.tint == null) this.body.clearTint();
    else this.body.setTint(outfit.tint);

    // Hat overlay — prefer crisp baked vector cosmetic textures over tinted px4.
    if (hat.none) {
      this.hat.setVisible(false);
    } else {
      this.hat.setVisible(true);
      const hatKey = `cosmetic_${hat.id}`;
      if (this.scene.textures?.exists?.(hatKey)) {
        this.hat.setTexture(hatKey);
        this.hat.clearTint();
      } else {
        this.hat.setTexture('px4');
        if (hat.tint != null) this.hat.setTint(hat.tint);
        else this.hat.clearTint();
      }
      const hs = WORLD_ART_SCALE * (hat.scale ?? 1.2);
      this.hat.setScale(hs);
    }

    // Aura behind — vector cosmetic aura when baked, else soft glow disc.
    if (aura.none) {
      this.aura.setVisible(false);
    } else {
      this.aura.setVisible(true);
      const auraKey = `cosmetic_${aura.id}`;
      if (this.scene.textures?.exists?.(auraKey)) {
        this.aura.setTexture(auraKey);
        this.aura.clearTint();
      } else if (this.scene.textures?.exists?.('glow_soft')) {
        this.aura.setTexture('glow_soft');
        const col = aura.color ? parseInt(String(aura.color).replace('#', ''), 16) : 0xffffff;
        this.aura.setTint(col);
      } else {
        const col = aura.color ? parseInt(String(aura.color).replace('#', ''), 16) : 0xffffff;
        this.aura.setTint(col);
      }
      this.aura.setAlpha(aura.alpha ?? 0.45);
      this.aura.setScale(WORLD_ART_SCALE * (aura.scale ?? 1.2));
    }

    // Weapon skin tint remembered for setVisual (vector finishes also tint held sprite)
    this._weaponTint = skin.none ? null : (skin.tint ?? null);
    this._outfitKey = outfit.none ? null : `cosmetic_${outfit.id}`;
    this._weaponSkinKey = skin.none ? null : `cosmetic_${skin.id}`;
  }

  setVisual(x, y, aim, moving, heldTex, downed, sprinting = false) {
    const b = this.body;
    if (!b.active) return;

    // Procedural breath / bob (feet-anchored scaleY)
    this._breath += 0.045;
    const breath = 1 + Math.sin(this._breath) * 0.015;
    const bob = moving ? Math.sin(this._breath * 2.2) * 1.2 : Math.sin(this._breath) * 0.4;
    this._bob = bob;
    const lean = moving ? Math.max(-0.1, Math.min(0.1, Math.cos(aim) * 0.08)) : 0;

    if (!this.scene.physics || b.body == null) b.setPosition(x, y);
    this.shadow.setPosition(x, y + 7);

    // Aura follows body
    if (this.aura.visible) {
      this.aura.setPosition(x, y + 2);
      this.aura.setDepth(y - 2);
    }

    if (downed) {
      b.setTexture('player_downed', 0);
      b.anims.stop();
      this.held.setVisible(false);
      this.hat.setVisible(false);
      b.setDepth(y);
      b.setScale(WORLD_ART_SCALE * this._squash.x, WORLD_ART_SCALE * breath * this._squash.y);
      if (this.label) { this.label.setPosition(x, y - 14); this.dot?.setPosition(x, y - 21); }
      return;
    }

    // Re-show hat if cosmetic equipped
    const hatDef = getCosmetic(this.cosmetics.hat, 'hat');
    if (!hatDef.none) this.hat.setVisible(true);

    this.held.setVisible(!!heldTex);
    const cx = Math.cos(aim);
    const cy = Math.sin(aim);
    let dir = 'side';
    if (cy > 0.72) dir = 'down';
    else if (cy < -0.72) dir = 'up';
    const tex = `player_${dir}`;
    if (b.texture.key !== tex) b.setTexture(tex, 0);
    // player_side art faces LEFT; flipX when aiming RIGHT (cos > 0).
    b.setFlipX(dir === 'side' && playerSideNeedsFlipX(cx));
    if (moving) {
      b.anims.play(`${tex}_walk`, true);
      if (b.anims.currentAnim) b.anims.msPerFrame = sprinting ? 70 : 110;
    } else {
      b.anims.stop();
      b.setFrame(0);
    }

    // Squash/breath scale (visual only — arcade body uses fixed source size × scale)
    b.setScale(WORLD_ART_SCALE * this._squash.x, WORLD_ART_SCALE * breath * this._squash.y);
    b.setRotation(lean);

    // Hat anchored above head with bob
    if (this.hat.visible) {
      const hy = (hatDef.offsetY ?? -12) + bob * 0.5;
      const hx = (hatDef.offsetX ?? 0) + (dir === 'side' ? (cx > 0 ? 1 : -1) : 0);
      this.hat.setPosition(x + hx, y + hy);
      this.hat.setFlipX(b.flipX);
      this.hat.setRotation(lean);
      this.hat.setDepth(y + 1.5);
    }

    // Critically damped aim lag ~60ms
    const lag = 1 - Math.exp(-1 / 0.06 * (1 / 60));
    this._aimSmooth += (aim - this._aimSmooth) * Math.min(1, lag * 3);

    if (heldTex) {
      if (this.held.texture.key !== heldTex) this.held.setTexture(heldTex);
      if (this._weaponTint != null) this.held.setTint(this._weaponTint);
      else this.held.clearTint();
      const swingA = this.swing > 0 ? Math.sin((1 - this.swing) * Math.PI) * 1.6 - 0.8 : 0;
      const a = this._aimSmooth + swingA;
      this.held.setRotation(a);
      this.held.setFlipY(cx < 0);
      const k = this.kick;
      const weaponBob = Math.sin(this._breath * 1.5) * 0.4;
      this.held.setPosition(
        x + Math.cos(a) * (5 - k) ,
        y + 3 + Math.sin(a) * (5 - k) + bob * 0.3 + weaponBob,
      );
      this.held.setScale(WORLD_ART_SCALE);
    }

    b.setDepth(y);
    this.held.setDepth(cy < -0.2 ? y - 0.5 : y + 0.5);
    this.shadow.setDepth(y - 1);
    if (this.label) {
      this.label.setPosition(x, y - 14).setDepth(y + 2);
      this.dot?.setPosition(x, y - 21).setDepth(y + 2);
    }
  }

  /** Trigger dodge squash + afterimage ghosts (pooled via juice if present). */
  playDodge(dirX, dirY) {
    this._squash = { x: 1.25, y: 0.75 };
    if (this.juice?.spawnAfterimage) {
      for (let i = 0; i < 3; i++) this.juice.spawnAfterimage(this.body, i * 40);
    }
  }

  playHit(nx, ny) {
    this._squash = { x: 0.85, y: 1.15 };
  }

  tick(dt) {
    if (this.kick > 0) this.kick = Math.max(0, this.kick - dt * 30);
    if (this.swing > 0) this.swing = Math.max(0, this.swing - dt * 4.5);
    // Spring squash back to 1
    this._squash.x += (1 - this._squash.x) * Math.min(1, dt * 10);
    this._squash.y += (1 - this._squash.y) * Math.min(1, dt * 10);
    this.juice?.tick?.(dt, this);
  }

  setLabel(text) {
    if (this.label) this.label.setText(String(text || ''));
  }

  setVisible(v) {
    this.body.setVisible(v);
    this.held.setVisible(v && this.held.visible);
    this.shadow.setVisible(v);
    this.aura.setVisible(v && this.aura.visible && !getCosmetic(this.cosmetics.aura, 'aura').none);
    this.hat.setVisible(v && this.hat.visible && !getCosmetic(this.cosmetics.hat, 'hat').none);
    this.label?.setVisible(v);
    this.dot?.setVisible(v);
  }

  destroy() {
    this.body.destroy();
    this.held.destroy();
    this.shadow.destroy();
    this.aura?.destroy();
    this.hat?.destroy();
    this.label?.destroy();
    this.dot?.destroy();
    for (const g of this._ghosts) g.destroy?.();
    this._ghosts.length = 0;
  }
}

export function heldTextureFor(item, ITEMS) {
  if (!item) return null;
  const d = ITEMS[item.id];
  if (!d) return null;
  if (d.type === 'gun') return `held_${d.gunType}`;
  // Prefer element so spell families share a wand tip color; fall back to school/spell id.
  if (d.type === 'magic') return `held_${d.element || d.school || 'arcane'}`;
  if (d.type === 'melee') return 'held_melee';
  if (d.type === 'consumable' || d.type === 'tool' || d.use?.throw) return d.icon ? `icon_${d.icon}` : null;
  return null;
}

// Silence unused import lint when ART_SCALE only needed for docs
void ART_SCALE;
