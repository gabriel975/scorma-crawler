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

/**
 * Project world position to viewport CSS pixels (includes camera shake via Phaser matrix).
 * @param {any} scene RaidScene
 * @param {number} worldX
 * @param {number} worldY
 */
export function worldToViewport(scene, worldX, worldY) {
  const cam = scene?.cameras?.main;
  const game = scene?.game;
  const canvas = game?.canvas;
  if (!cam?.matrix || !canvas) {
    return { x: 0, y: 0, inView: false };
  }
  const cx = cam.matrix.getX(worldX, worldY);
  const cy = cam.matrix.getY(worldX, worldY);
  const bw = game.scale.width;
  const bh = game.scale.height;
  const dw = game.scale.displaySize.width;
  const dh = game.scale.displaySize.height;
  const rect = canvas.getBoundingClientRect();
  const x = rect.left + (cx / bw) * dw;
  const y = rect.top + (cy / bh) * dh;
  const margin = 48;
  const inView = cx >= -margin && cx <= bw + margin && cy >= -margin * 2 && cy <= bh + margin;
  return { x, y, inView };
}