// @ts-check
/**
 * Merged VECTOR_DRAWERS registry — every baked texture key must resolve here.
 * No pixel-grid fallback.
 */
import { ART_SCALE, drawMote, drawGlow, drawRing } from './common.js';
import { CHARACTER_DRAWERS } from './characters.js';
import { ENEMY_DRAWERS } from './enemies.js';
import { WEAPON_DRAWERS } from './weapons.js';
import { PROP_DRAWERS } from './props.js';
import { ICON_DRAWERS } from './icons.js';
import { drawTile } from './tiles.js';
import { TILESET_COUNT } from '../tileIndices.js';
import { BIOME_LIST, BIOMES } from '../../data/biomes.js';

/** @type {Record<string, Function>} */
export const VECTOR_DRAWERS = {
  ...CHARACTER_DRAWERS,
  ...ENEMY_DRAWERS,
  ...WEAPON_DRAWERS,
  ...PROP_DRAWERS,
  ...ICON_DRAWERS,
  // Utility motes / glows
  px: (ctx, opts = {}) => drawMote(ctx, opts.size || ART_SCALE),
  px4: (ctx, opts = {}) => drawMote(ctx, opts.size || 4 * ART_SCALE),
  light: (ctx, opts = {}) => drawGlow(ctx, opts.size || 128 * ART_SCALE),
  light_soft: (ctx, opts = {}) => drawGlow(ctx, opts.size || 64 * ART_SCALE),
  glow_soft: (ctx, opts = {}) => drawGlow(ctx, opts.size || 48 * ART_SCALE),
  ring: (ctx, opts = {}) => drawRing(ctx, opts.size || 64 * ART_SCALE),
  shadow: (ctx, opts = {}) => {
    const w = (opts.w || 16) * ART_SCALE;
    const h = (opts.h || 6) * ART_SCALE;
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(w / 2, h / 2, w * 0.44, h * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
  },
};

// Tileset keys: drawer paints one tile index; bakeTileset calls drawTile directly,
// but register a key so tests know tilesets are vector-backed.
for (const b of BIOME_LIST) {
  VECTOR_DRAWERS[`tiles_${b.id}`] = (ctx, opts = {}) => {
    const idx = opts.frame ?? opts.index ?? 0;
    drawTile(ctx, idx, opts.palette || b.palette || {}, b.id, opts.ox || 0, opts.oy || 0, opts.rand || Math.random);
  };
}
if (BIOMES.training) {
  VECTOR_DRAWERS.tiles_training = (ctx, opts = {}) => {
    const idx = opts.frame ?? opts.index ?? 0;
    drawTile(ctx, idx, opts.palette || BIOMES.training.palette || {}, 'training', opts.ox || 0, opts.oy || 0, opts.rand || Math.random);
  };
}

export const ALL_TEXTURE_KEYS = Object.keys(VECTOR_DRAWERS);

/**
 * Paint a texture key into ctx. Returns false if no drawer exists.
 * @returns {boolean}
 */
export function drawTextureKey(ctx, key, opts = {}) {
  const drawer = VECTOR_DRAWERS[key];
  if (!drawer) return false;
  drawer(ctx, opts);
  return true;
}

/**
 * Compare two canvases roughly — used by tests.
 * @param {HTMLCanvasElement|OffscreenCanvas} a
 * @param {HTMLCanvasElement|OffscreenCanvas} b
 */
export function canvasPixelDiffRatio(a, b) {
  const wa = a.width; const ha = a.height;
  if (wa !== b.width || ha !== b.height) return 1;
  const ca = a.getContext('2d').getImageData(0, 0, wa, ha).data;
  const cb = b.getContext('2d').getImageData(0, 0, wa, ha).data;
  let diff = 0;
  const step = 4 * 8;
  for (let i = 0; i < ca.length; i += step) {
    if (Math.abs(ca[i] - cb[i]) + Math.abs(ca[i + 1] - cb[i + 1]) + Math.abs(ca[i + 2] - cb[i + 2]) > 30) diff += 1;
  }
  return diff / (ca.length / step);
}

export { TILESET_COUNT, drawTile };
