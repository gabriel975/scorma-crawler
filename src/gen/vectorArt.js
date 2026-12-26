// @ts-check
/**
 * Stylized vector art bake (v3.2) — Hades / Brawl Stars vibe.
 * 100% genuine vector drawers; zero pixel-grid fallback.
 * Implementation lives under ./vector/ — this file re-exports the public API.
 */
export {
  ART_SCALE,
  INK,
  INK_WIDTH,
  DETAIL_WIDTH,
  rgba,
  prepStroke,
  roundRectPath,
  softShadow,
  rimHighlight,
  emissiveCore,
  normalizeRows,
  walkFrameRows,
  fillGrad,
  strokeInk,
  ellipseBody,
  capsule,
  poly,
  fillRound,
  drawBoot,
  drawEye,
  metaBox,
  detailLine,
  drawMote,
  drawRing,
  drawGlow,
  drawShadowStrip,
  TILE_IDX,
  TILESET_COUNT,
} from './vector/common.js';

export {
  drawPlayer,
  drawPlayerDowned,
  drawPlayerPortrait,
  drawCosmeticHat,
  drawCosmeticAura,
  drawCosmeticOutfit,
  drawCosmeticWeaponSkin,
  CHARACTER_DRAWERS,
} from './vector/characters.js';

export {
  drawAethelgard,
  ENEMY_DRAWERS,
} from './vector/enemies.js';

export { WEAPON_DRAWERS } from './vector/weapons.js';
export { PROP_DRAWERS } from './vector/props.js';
export { ICON_DRAWERS, ICON_KEYS, drawIconKey } from './vector/icons.js';
export { drawTile } from './vector/tiles.js';

export {
  VECTOR_DRAWERS,
  ALL_TEXTURE_KEYS,
  drawTextureKey,
  canvasPixelDiffRatio,
} from './vector/registry.js';

// Re-export sprites namespace for callers that historically imported S from vectorArt.
import * as S from './sprites.js';
export { S };
