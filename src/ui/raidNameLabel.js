// @ts-check
/**
 * Raid overhead name constants + world→viewport projection for DOM overlay tags.
 */

export const RAID_NAME_FONT_STACK = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';

/** Display scale vs legacy 16px monospace @ 0.32 (~19% smaller). */
export const RAID_NAME_WORLD_SCALE = 0.26;

/** Screen-space labels — not Phaser canvas text (avoids pixel-art upscale). */
export const RAID_NAME_RENDER_MODE = 'dom-overlay';

/** Phaser.Textures.FilterMode.LINEAR (nearest-neighbor = 1). */
export const PHASER_TEXTURE_FILTER_LINEAR = 0;

/**
 * CSS font size for overlay tags (viewport px), slightly below legacy on-screen size.
 * @param {number} displayHeight
 */
export function raidNameFontSizeCss(displayHeight) {
  const h = Number(displayHeight) || 720;
  return Math.round(Math.max(10, Math.min(14, h * 0.0165)));
}

/** World pixels above avatar feet for name anchor (matches Avatar.js). */
export const RAID_NAME_OFFSET_BASE = 14;

/**
 * Top-left of the camera view in world space (live scroll; matches RaidScene vision mask).
 * @param {any} cam Phaser.Camera
 */
export function cameraWorldViewOrigin(cam) {
  const z = cam?.zoom || 1;
  const w = cam?.width || 0;
  const h = cam?.height || 0;
  const wv = cam?.worldView;
  if (wv && wv.width > 0 && wv.height > 0) {
    return { x: wv.x, y: wv.y, z };
  }
  const sx = cam?.scrollX || 0;
  const sy = cam?.scrollY || 0;
  return {
    x: sx + (w - w / z) * 0.5,
    y: sy + (h - h / z) * 0.5,
    z,
  };
}

/**
 * Project world position to canvas CSS pixels (origin = top-left of letterboxed canvas).
 * @param {any} scene RaidScene
 * @param {number} worldX
 * @param {number} worldY
 */
export function worldToViewport(scene, worldX, worldY) {
  const cam = scene?.cameras?.main;
  const game = scene?.game;
  if (!cam || !game?.canvas) {
    return { x: 0, y: 0, inView: false };
  }
  const origin = cameraWorldViewOrigin(cam);
  const z = origin.z;
  let cx = (worldX - origin.x) * z;
  let cy = (worldY - origin.y) * z;
  const shake = cam.shakeEffect;
  if (shake?.isRunning) {
    cx += shake._offsetX || 0;
    cy += shake._offsetY || 0;
  }
  const bw = game.scale.width;
  const bh = game.scale.height;
  const dw = game.scale.displaySize.width;
  const dh = game.scale.displaySize.height;
  const x = (cx / bw) * dw;
  const y = (cy / bh) * dh;
  const margin = 64;
  const inView = cx >= -margin && cx <= bw + margin && cy >= -margin * 2 && cy <= bh + margin;
  return { x, y, inView };
}