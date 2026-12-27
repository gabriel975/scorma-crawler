// @ts-check
/**
 * Shared visuals for local and remote players: directional body, rotating held weapon,
 * layered armor composites, cosmetic layers (aura / hat / weaponSkin), label.
 * Cosmetics and armor art are purely visual — physics hitbox is owned by Player via PLAYER_HITBOX_*.
 */
import { WORLD_ART_SCALE, ART_SCALE } from '../config.js';
import { applyArtScale } from '../gen/artScale.js';
import { sanitizeCosmetics, getCosmetic, DEFAULT_COSMETICS } from '../data/cosmetics.js';
import {
  emptyLook, lookFromEquipment, lookFromNet, lookCacheKey, ensureLookTextures,
} from '../gen/playerLook.js';
const NAME_OFFSET_BASE = 14;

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
   * @param {{ physics?: boolean, label?: string|null, color?: string, cosmetics?: object, look?: object }} [opts]
   */
  constructor(scene, x, y, { physics = false, label = null, color = '#ffd35a', cosmetics = null, look = null } = {}) {
    this.scene = scene;
    this.cosmetics = sanitizeCosmetics(cosmetics || DEFAULT_COSMETICS);
    this.look = look || emptyLook();
    this.look.outfit = this.cosmetics.outfit || 'outfit_none';
    this.look.hat = this.cosmetics.hat || 'hat_none';
    this.look.hideHelmet = !getCosmetic(this.cosmetics.hat, 'hat').none;
    this._lookKey = '';
    this._texPrefix = 'player';

    // Aura sits behind the body
    this.aura = scene.add.image(x, y, 'glow_soft').setDepth(9).setVisible(false).setBlendMode('ADD');
    applyArtScale(this.aura);

    // Start with armorless base sheets; applyLook upgrades to composites.
    this.body = physics
      ? scene.physics.add.sprite(x, y, 'player_down', 0)
      : scene.add.sprite(x, y, 'player_down', 0);
    applyArtScale(this.body);
    this.body.setDepth(10);

    // Origin (0.2, 0.5) = grip point in the 16×16 held bake (see drawGun / drawMagicHeld).
    this.held = scene.add.image(x, y, 'held_melee').setOrigin(0.2, 0.5).setDepth(11);
    applyArtScale(this.held);

    // Origin bottom-center: hat textures are baked with the band at the bottom edge.
    this.hat = scene.add.image(x, y - 6, 'px4').setDepth(12).setVisible(false).setOrigin(0.5, 1);
    applyArtScale(this.hat);

    this.shadow = scene.add.image(x, y + 7, 'shadow').setDepth(9).setAlpha(0.6);
    applyArtScale(this.shadow);

    this.label = null;
    this.dot = null;
    this._labelColor = color;
    this._labelText = label ? String(label) : '';
    this._nameOverlayId = null;
    this._labelVisible = true;
    if (label && scene.raidNameOverlay) {
      this._nameOverlayId = scene.raidNameOverlay.register({ text: this._labelText, color });
    }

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
    this.applyLook(this.look);
    this._ensureNameOverlay();
  }

  /** Extra lift (world px) so labels clear tall cosmetic hats. */
  overheadLabelLift() {
    const hatDef = getCosmetic(this.cosmetics?.hat, 'hat');
    if (hatDef.none) return 0;
    const band = Math.abs(hatDef.offsetY ?? 3.9);
    const top = (hatDef.height ?? 6) * WORLD_ART_SCALE * (hatDef.scale ?? 1);
    return Math.max(0, band + top - 2);
  }

  positionOverheadLabel(x, y) {
    if (!this._nameOverlayId || !this.scene.raidNameOverlay) return;
    const lift = this.overheadLabelLift();
    const anchorY = y - (NAME_OFFSET_BASE + lift);
    this.scene.raidNameOverlay.update(this._nameOverlayId, {
      worldX: x,
      worldY: anchorY,
      visible: this._labelVisible && !!this._labelText,
      text: this._labelText,
      color: this._labelColor,
    });
  }

  _ensureNameOverlay() {
    if (!this._labelText || this._nameOverlayId || !this.scene.raidNameOverlay) return;
    this._nameOverlayId = this.scene.raidNameOverlay.register({
      text: this._labelText,
      color: this._labelColor,
    });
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

    // Outfit is baked into clothes in the look composite — never tint the whole body
    // (that would wash armor colors).
    this.body.clearTint();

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
      // Vector hat bakes are already ART_SCALE; WORLD_ART_SCALE brings them to body size.
      // Do not multiply by large cosmetic.scale — that floated oversized crowns above the head.
      const hs = WORLD_ART_SCALE * (hat.scale ?? 1);
      this.hat.setScale(hs);
      this.hat.setOrigin(0.5, 1);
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

    this._weaponTint = skin.none ? null : (skin.tint ?? null);
    this._outfitKey = outfit.none ? null : `cosmetic_${outfit.id}`;
    this._weaponSkinKey = skin.none ? null : `cosmetic_${skin.id}`;

    // Sync look cosmetics fields and rebuild composite when outfit/hat change.
    if (this.look) {
      this.look.outfit = this.cosmetics.outfit || 'outfit_none';
      this.look.hat = this.cosmetics.hat || 'hat_none';
      this.look.hideHelmet = !hat.none;
      this.applyLook(this.look);
    }
  }

  /**
   * Apply / rebuild layered armor look textures.
   * @param {import('../gen/playerLook.js').PlayerLook|object|null|undefined} look
   */
  applyLook(look) {
    this.look = look ? { ...emptyLook(), ...look } : emptyLook();
    this.look.outfit = this.cosmetics?.outfit || this.look.outfit || 'outfit_none';
    this.look.hat = this.cosmetics?.hat || this.look.hat || 'hat_none';
    this.look.hideHelmet = !getCosmetic(this.look.hat, 'hat').none;
    const key = lookCacheKey(this.look);
    if (key === this._lookKey && this.scene.textures?.exists?.(`${this._texPrefix}_down`)) return;
    this._lookKey = key;
    try {
      this._texPrefix = ensureLookTextures(this.scene, this.look);
    } catch (err) {
      console.warn('[Avatar] look bake failed, falling back to base', err);
      this._texPrefix = 'player';
    }
    // Swap body to new sheet if currently showing a directional texture
    const cur = this.body?.texture?.key || '';
    const dir = cur.includes('_up') ? 'up' : cur.includes('_side') ? 'side' : cur.includes('downed') ? 'downed' : 'down';
    if (dir === 'downed') {
      if (this.scene.textures.exists(`${this._texPrefix}_downed`)) {
        this.body.setTexture(`${this._texPrefix}_downed`, 0);
      }
    } else if (this.scene.textures.exists(`${this._texPrefix}_${dir}`)) {
      const frame = this.body.frame?.name ?? this.body.frame?.textureFrame ?? 0;
      this.body.setTexture(`${this._texPrefix}_${dir}`, typeof frame === 'number' ? frame : 0);
    }
  }

  /** Convenience: rebuild look from equipment slots. */
  applyEquipment(eq, cosmetics) {
    if (cosmetics) this.applyCosmetics(cosmetics);
    this.applyLook(lookFromEquipment(eq, this.cosmetics));
  }

  /** Convenience: rebuild look from network appearance fields. */
  applyNetAppearance(m) {
    if (m?.cos) this.applyCosmetics(m.cos);
    this.applyLook(lookFromNet(m));
  }

  setVisual(x, y, aim, moving, heldTex, downed, sprinting = false) {
    const b = this.body;
    if (!b.active) return;

    this._breath += 0.045;
    const breath = 1 + Math.sin(this._breath) * 0.015;
    const bob = moving ? Math.sin(this._breath * 2.2) * 1.2 : Math.sin(this._breath) * 0.4;
    this._bob = bob;
    const lean = moving ? Math.max(-0.1, Math.min(0.1, Math.cos(aim) * 0.08)) : 0;

    if (!this.scene.physics || b.body == null) b.setPosition(x, y);
    this.shadow.setPosition(x, y + 7);

    if (this.aura.visible) {
      this.aura.setPosition(x, y + 2);
      this.aura.setDepth(y - 2);
    }

    const prefix = this._texPrefix || 'player';

    if (downed) {
      const downedKey = this.scene.textures.exists(`${prefix}_downed`) ? `${prefix}_downed` : 'player_downed';
      b.setTexture(downedKey, 0);
      b.anims.stop();
      this.held.setVisible(false);
      this.hat.setVisible(false);
      b.setDepth(y);
      b.setScale(WORLD_ART_SCALE * this._squash.x, WORLD_ART_SCALE * breath * this._squash.y);
      this.positionOverheadLabel(x, y);
      return;
    }

    const hatDef = getCosmetic(this.cosmetics.hat, 'hat');
    if (!hatDef.none) this.hat.setVisible(true);

    this.held.setVisible(!!heldTex);
    const cx = Math.cos(aim);
    const cy = Math.sin(aim);
    let dir = 'side';
    if (cy > 0.72) dir = 'down';
    else if (cy < -0.72) dir = 'up';
    const tex = this.scene.textures.exists(`${prefix}_${dir}`) ? `${prefix}_${dir}` : `player_${dir}`;
    if (b.texture.key !== tex) b.setTexture(tex, 0);
    // player_side art faces LEFT; flipX when aiming RIGHT (cos > 0).
    b.setFlipX(dir === 'side' && playerSideNeedsFlipX(cx));
    const walkKey = `${prefix}_${dir}_walk`;
    const fallbackWalk = `player_${dir}_walk`;
    const anim = this.scene.anims.exists(walkKey) ? walkKey : fallbackWalk;
    if (moving) {
      b.anims.play(anim, true);
      if (b.anims.currentAnim) b.anims.msPerFrame = sprinting ? 70 : 110;
    } else {
      b.anims.stop();
      b.setFrame(0);
    }

    b.setScale(WORLD_ART_SCALE * this._squash.x, WORLD_ART_SCALE * breath * this._squash.y);
    b.setRotation(lean);

    if (this.hat.visible) {
      // Origin is bottom of bake (hat band). Push into hair so the band overlaps.
      const base = hatDef.offsetY ?? -3.9;
      // Positive nudge seats the band into the hair for every facing.
      const dirNudge = dir === 'up' ? 0.05 : dir === 'side' ? 0.15 : 0.25;
      const hy = base + dirNudge + bob * 0.35;
      const hx = (hatDef.offsetX ?? 0) + (dir === 'side' ? (cx > 0 ? 0.5 : -0.5) : 0);
      this.hat.setOrigin(0.5, 1);
      this.hat.setPosition(x + hx, y + hy);
      this.hat.setFlipX(b.flipX);
      this.hat.setRotation(lean);
      this.hat.setDepth(y + 1.5);
    }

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
      // Sprites are armless: seat the grip at the torso so the gun emerges from
      // the body (reads as held). Tiny radial nudge + almost no vertical travel
      // keeps up-aim at chest height instead of above the helmet.
      const reach = 0.55 - k * 0.35;
      this.held.setPosition(
        x + Math.cos(a) * reach,
        y + 0.7 + Math.sin(a) * reach * 0.12 + bob * 0.15 + weaponBob * 0.25,
      );
      this.held.setScale(WORLD_ART_SCALE);
    }

    b.setDepth(y);
    this.held.setDepth(cy < -0.2 ? y - 0.5 : y + 0.5);
    this.shadow.setDepth(y - 1);
    this.positionOverheadLabel(x, y);
  }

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
    this._squash.x += (1 - this._squash.x) * Math.min(1, dt * 10);
    this._squash.y += (1 - this._squash.y) * Math.min(1, dt * 10);
    this.juice?.tick?.(dt, this);
  }

  setLabel(text) {
    this._labelText = String(text || '');
    if (!this._labelText) {
      if (this._nameOverlayId && this.scene.raidNameOverlay) {
        this.scene.raidNameOverlay.unregister(this._nameOverlayId);
        this._nameOverlayId = null;
      }
      return;
    }
    this._ensureNameOverlay();
    if (this._nameOverlayId) {
      const bx = this.body?.x ?? 0;
      const by = this.body?.y ?? 0;
      this.positionOverheadLabel(bx, by);
    }
  }

  setVisible(v) {
    this.body.setVisible(v);
    this.held.setVisible(v && this.held.visible);
    this.shadow.setVisible(v);
    this.aura.setVisible(v && this.aura.visible && !getCosmetic(this.cosmetics.aura, 'aura').none);
    this.hat.setVisible(v && this.hat.visible && !getCosmetic(this.cosmetics.hat, 'hat').none);
    this._labelVisible = v;
  }

  destroy() {
    if (this._nameOverlayId && this.scene.raidNameOverlay) {
      this.scene.raidNameOverlay.unregister(this._nameOverlayId);
      this._nameOverlayId = null;
    }
    this.body.destroy();
    this.held.destroy();
    this.shadow.destroy();
    this.aura?.destroy();
    this.hat?.destroy();
    for (const g of this._ghosts) g.destroy?.();
    this._ghosts.length = 0;
  }
}

export function heldTextureFor(item, ITEMS) {
  if (!item) return null;
  const d = ITEMS[item.id];
  if (!d) return null;
  if (d.type === 'gun') return `held_${d.gunType}`;
  if (d.type === 'magic') return `held_${d.element || d.school || 'arcane'}`;
  if (d.type === 'melee') return 'held_melee';
  if (d.type === 'consumable' || d.type === 'tool' || d.use?.throw) return d.icon ? `icon_${d.icon}` : null;
  return null;
}

void ART_SCALE;
