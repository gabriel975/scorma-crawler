// @ts-check
/**
 * Helpers for ART_SCALE texture display + arcade body parity with v3.0.0.
 * Arcade bodies are authored in source (texture) pixels and scale with the sprite.
 */
import { ART_SCALE, WORLD_ART_SCALE, PLAYER_HITBOX_RADIUS, PLAYER_HITBOX_OFFSET_X, PLAYER_HITBOX_OFFSET_Y } from '../config.js';

export { ART_SCALE, WORLD_ART_SCALE, PLAYER_HITBOX_RADIUS, PLAYER_HITBOX_OFFSET_X, PLAYER_HITBOX_OFFSET_Y };

/** @type {Set<string>} */
export const ART_TEXTURE_KEYS = new Set();

/** Mark a baked texture as 4× art (display at WORLD_ART_SCALE by default). */
export function registerArtTexture(key) {
  if (key) ART_TEXTURE_KEYS.add(key);
}

export function isArtTexture(key) {
  return ART_TEXTURE_KEYS.has(key);
}

/** Apply the standard world-display scale for a 4× baked texture. */
export function applyArtScale(gameObject, extra = 1) {
  if (!gameObject) return gameObject;
  const s = WORLD_ART_SCALE * extra;
  if (typeof gameObject.setScale === 'function') gameObject.setScale(s);
  return gameObject;
}

/**
 * If this GO uses a registered art texture and still has default scale, shrink to world size.
 * Safe to call repeatedly; skips when scale was already customized (|scale-1| > epsilon after art).
 */
export function maybeApplyArtScale(gameObject) {
  if (!gameObject?.texture?.key) return gameObject;
  if (!ART_TEXTURE_KEYS.has(gameObject.texture.key)) return gameObject;
  // Only auto-apply when still at identity (creator default).
  if (Math.abs((gameObject.scaleX ?? 1) - 1) < 1e-6 && Math.abs((gameObject.scaleY ?? 1) - 1) < 1e-6) {
    applyArtScale(gameObject);
  }
  return gameObject;
}

/**
 * World-display scale so a source-sized feature of `sourcePx` appears as `worldPx` pixels.
 * Use when replacing v3.0 formulas like `setScale(worldDiameter / oldTexSize)`.
 */
export function worldScaleFor(worldPx, sourcePxAt1x) {
  return worldPx / (sourcePxAt1x * ART_SCALE);
}

/**
 * Multiply a v3.0.0 source-pixel body size by ART_SCALE so world size is unchanged
 * when the sprite is displayed at WORLD_ART_SCALE.
 * @param {number} n
 */
export function bodyPx(n) {
  return n * ART_SCALE;
}

/**
 * Apply the canonical player circle hitbox (source pixels × ART_SCALE).
 * @param {*} body
 */
export function applyPlayerHitbox(body) {
  if (!body) return;
  body.setCircle(
    bodyPx(PLAYER_HITBOX_RADIUS),
    bodyPx(PLAYER_HITBOX_OFFSET_X),
    bodyPx(PLAYER_HITBOX_OFFSET_Y),
  );
}

/**
 * Enemy circle from def.size (world), matching v3.0.0 formula then × ART_SCALE.
 * @param {*} sprite
 * @param {number} defSize
 */
export function applyEnemyHitbox(sprite, defSize) {
  const rWorld = Math.max(5, defSize / 2 - 2);
  const r = bodyPx(rWorld);
  const fw = sprite.frame?.width ?? sprite.width;
  const fh = sprite.frame?.height ?? sprite.height;
  sprite.body.setCircle(r, fw / 2 - r, fh / 2 - r);
  applyArtScale(sprite);
}

/**
 * Rectangular body: v3.0.0 (w,h,ox,oy) → ART_SCALE source pixels + world display scale.
 * @param {*} sprite
 * @param {number} w
 * @param {number} h
 * @param {number} [ox]
 * @param {number} [oy]
 */
export function applyRectHitbox(sprite, w, h, ox = 0, oy = 0) {
  applyArtScale(sprite);
  sprite.body.setSize(bodyPx(w), bodyPx(h)).setOffset(bodyPx(ox), bodyPx(oy));
  sprite.refreshBody?.();
}

/**
 * Patch Phaser factories once so newly created images/sprites auto-scale art textures.
 * @param {typeof import('phaser')} Phaser
 */
export function installArtScaleHooks(Phaser) {
  if (!Phaser || installArtScaleHooks._done) return;
  installArtScaleHooks._done = true;
  const factory = Phaser.GameObjects.GameObjectFactory?.prototype;
  if (!factory) return;
  for (const method of ['image', 'sprite']) {
    const orig = factory[method];
    if (typeof orig !== 'function') continue;
    factory[method] = function patchedArtFactory(...args) {
      const go = orig.apply(this, args);
      maybeApplyArtScale(go);
      return go;
    };
  }
  // Static physics group create
  const staticGroup = Phaser.Physics?.Arcade?.StaticGroup?.prototype;
  if (staticGroup?.create) {
    const origCreate = staticGroup.create;
    staticGroup.create = function patchedCreate(...args) {
      const go = origCreate.apply(this, args);
      maybeApplyArtScale(go);
      return go;
    };
  }
  const group = Phaser.Physics?.Arcade?.Group?.prototype;
  if (group?.create) {
    const origCreate = group.create;
    group.create = function patchedCreate(...args) {
      const go = origCreate.apply(this, args);
      maybeApplyArtScale(go);
      return go;
    };
  }
}
installArtScaleHooks._done = false;
