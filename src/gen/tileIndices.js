// @ts-check
/**
 * Tileset index layout (Phase 5). Indices 0–15 stay compatible with pre-Phase-5 maps.
 * Kept free of Phaser / DOM imports so Node unit tests can audit bounds safely.
 */

export const TILE_IDX = {
  FLOOR: 0, WALL: 4, WALL_FACE: 5, WALL_L: 6, WALL_R: 7, DETAIL_A: 8, DETAIL_B: 9,
  WATER: 10, CRACKED: 11, RUBBLE: 12, VAULT_FLOOR: 13, FOG: 14, PAD: 15,
  WATER_1: 16, WATER_2: 17, WATER_3: 18,
  MIASMA_0: 19, MIASMA_1: 20, MIASMA_2: 21, MIASMA_3: 22,
  // PR2 liquid hooks (slag / lava / void) — baked so indices stay stable.
  SLAG_0: 23, SLAG_1: 24, LAVA_0: 25, LAVA_1: 26, VOID_0: 27, VOID_1: 28,
  // Transparent decal motifs stamped on the Decals layer.
  DECAL_BORDER: 29, DECAL_CORNER: 30, DECAL_MOTIF_A: 31, DECAL_MOTIF_B: 32,
  DECAL_HAZARD: 33, DECAL_GRATE: 34, DECAL_RUNE: 35, DECAL_GOLD: 36,
  DECAL_RING: 37, DECAL_ORGANIC: 38,
  // Open doorway floor markers (span segments form one continuous rectangle).
  DECAL_DOORWAY_H0: 39, DECAL_DOORWAY_H1: 40, DECAL_DOORWAY_H_MID: 41,
  DECAL_DOORWAY_V0: 42, DECAL_DOORWAY_V1: 43, DECAL_DOORWAY_V_MID: 44,
  DECAL_DOORWAY_SINGLE: 45,
};

/** Inclusive tile count for every biome tileset (indices 0 .. TILESET_COUNT-1). */
export const TILESET_COUNT = 46;

/** Frame cycles for TileAnimator (index 0 is the resting ground-layer tile). */
export const WATER_FRAMES = [TILE_IDX.WATER, TILE_IDX.WATER_1, TILE_IDX.WATER_2, TILE_IDX.WATER_3];
export const MIASMA_FRAMES = [TILE_IDX.MIASMA_0, TILE_IDX.MIASMA_1, TILE_IDX.MIASMA_2, TILE_IDX.MIASMA_3];
export const SLAG_FRAMES = [TILE_IDX.SLAG_0, TILE_IDX.SLAG_1];
export const LAVA_FRAMES = [TILE_IDX.LAVA_0, TILE_IDX.LAVA_1];
export const VOID_FRAMES = [TILE_IDX.VOID_0, TILE_IDX.VOID_1];

export const ANIM_FRAME_SETS = {
  water: WATER_FRAMES,
  miasma: MIASMA_FRAMES,
  slag: SLAG_FRAMES,
  lava: LAVA_FRAMES,
  void: VOID_FRAMES,
};

/** Pre-baked shadow / glow texture keys (shared across biomes). */
export const SHADOW_TEX = {
  south: 'shadow_south',
  east: 'shadow_east',
  corner: 'shadow_corner',
  prop: 'shadow_prop',
};
export const GLOW_TEX = 'glow_soft';
