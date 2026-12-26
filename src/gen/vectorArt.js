// @ts-check
/**
 * Dark-gothic painterly art bake (v3.3) — Darkest Dungeon / Diablo ink.
 * 100% Canvas2D drawers; zero pixel-grid fallback. Ink/grain pre-baked at ART_SCALE.
 * Implementation lives under ./vector/ — this file re-exports the public API.
 */
export {
  ART_SCALE,
  INK,
  INK_WIDTH,
  DETAIL_WIDTH,
  EYE_MAX_R,
  GOTHIC,
  rgba,
  prepStroke,
  roundRectPath,
  softShadow,
  dirShadow,
  rimHighlight,
  moonRim,
  emissiveCore,
  hatchGrain,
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
  clothesForOutfit,
  BASE_CLOTHES,
  CHARACTER_DRAWERS,
} from './vector/characters.js';

export {
  drawArmorBoots,
  drawArmorVest,
  drawArmorHelmet,
  drawArmorPiece,
  drawArmorLayersDowned,
  ARMOR_SET_IDS,
} from './vector/armorLayers.js';

export {
  drawAethelgard,
  ENEMY_DRAWERS,
  drawSkeletonArcherBase,
  drawSkeletonArcherArmor,
  drawCultGunnerBase,
  drawCultGunnerArmor,
  drawCultCasterBase,
  drawCultCasterArmor,
  drawDreadKnightBase,
  drawDreadKnightArmor,
  drawTombLichBase,
  drawTombLichArmor,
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
