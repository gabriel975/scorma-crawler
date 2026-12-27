// @ts-check
/**
 * Smooth screen-space raid overhead names — linear-filtered, sans-serif.
 * Global Phaser config keeps pixelArt/nearest-neighbor for sprites; only these labels opt in.
 */
import { GAME_WIDTH } from '../config.js';

/** {@link Phaser.Textures.FilterMode.LINEAR} — avoid importing Phaser in unit tests. */
const TEXTURE_FILTER_LINEAR = 1;

export const RAID_NAME_FONT_STACK = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';

/** Display scale vs legacy 16px monospace @ 0.32 (~19% smaller). */
export const RAID_NAME_WORLD_SCALE = 0.26;


/**
 * Canvas resolution for the text texture from current backing-store zoom (Auto / Performance).
 * @param {Phaser.Scene} scene
 */
export function raidNameLabelResolution(scene) {
  const gw = scene?.game?.scale?.width;
  if (!gw || !Number.isFinite(gw)) return 2;
  const zoom = gw / GAME_WIDTH;
  return Math.min(4, Math.max(2, zoom));
}

/**
 * @param {string} color css color
 * @param {Phaser.Scene} scene
 */
export function raidNameLabelStyle(color, scene) {
  return {
    fontFamily: RAID_NAME_FONT_STACK,
    fontSize: '16px',
    fontStyle: '600',
    color,
    stroke: '#000000',
    strokeThickness: 2,
    shadow: {
      offsetX: 0,
      offsetY: 1,
      color: '#000000',
      blur: 1,
      stroke: true,
      fill: true,
    },
    resolution: raidNameLabelResolution(scene),
  };
}

/**
 * Nearest-neighbor is global for pixel art; raid names alone use linear sampling.
 * @param {Phaser.GameObjects.Text | null | undefined} text
 * @param {Phaser.Scene} scene
 */
export function configureRaidNameLabel(text, scene) {
  if (!text || !scene) return;
  const res = raidNameLabelResolution(scene);
  if (text.style?.resolution !== res) {
    text.setResolution(res);
  }
  const key = text.texture?.key;
  if (key && scene.textures?.exists?.(key)) {
    scene.textures.get(key).setFilter(TEXTURE_FILTER_LINEAR);
  } else if (text.texture?.setFilter) {
    text.texture.setFilter(TEXTURE_FILTER_LINEAR);
  }
}