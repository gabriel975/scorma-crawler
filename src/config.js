// @ts-check
// Logical world resolution (tile grid + gameplay). Camera zoom maps this view onto
// the Phaser backing store (see systems/renderQuality.js). Textures bake at ART_SCALE×
// for crisp nearest-neighbor pixel art.
export const GAME_WIDTH = 480;
export const GAME_HEIGHT = 270;
export const TILE = 16;
export const PIXEL = 1;

/**
 * Performance-mode / floor canvas multiplier: 960×540 vs 480×270 world.
 * Auto/sharp mode uses a DPR-aware backing size (capped ~1920×1080) via renderQuality.
 */
export const RENDER_SCALE = 2;
/** Texture bake multiplier: 64 px per 16 px world tile (sprites as 4×4 blocks). */
export const ART_SCALE = 4;
/** Display scale to bring ART_SCALE textures back to world size. */
export const WORLD_ART_SCALE = 1 / ART_SCALE;

/**
 * Canonical player hitbox in world units — NEVER derived from sprite/cosmetic bounds.
 * Matches v3.0.0: setCircle(5, 3, 3) on a 16×16 sprite at scale 1.
 */
export const PLAYER_HITBOX_RADIUS = 5;
export const PLAYER_HITBOX_OFFSET_X = 3;
export const PLAYER_HITBOX_OFFSET_Y = 3;

export const DEBUG = new URLSearchParams(location.search).has('debug');
export const EDITOR = new URLSearchParams(location.search).has('editor');

export const SAVE_KEY = 'scorma.save.v1';
export const PROTOCOL_VERSION = 1;

/** Experimental PeerJS Open Rooms browser. Set false to fully disable without touching room codes. */
export const OPEN_ROOMS_ENABLED = true;

// Optional TURN relay — only added when VITE_TURN_URLS is set at build time (plus optional
// VITE_TURN_USERNAME / VITE_TURN_CREDENTIAL). Without them the client stays STUN-only.
const _env = (typeof import.meta !== 'undefined' && import.meta.env) || {};
const _turnUrls = _env.VITE_TURN_URLS
  ? String(_env.VITE_TURN_URLS).split(',').map((s) => s.trim()).filter(Boolean)
  : [];
export const DEFAULT_TURN = _turnUrls.length
  ? {
      urls: _turnUrls,
      username: _env.VITE_TURN_USERNAME || undefined,
      credential: _env.VITE_TURN_CREDENTIAL || undefined,
    }
  : null;

export const TIERS = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'special'];
export const TIER_NAMES = {
  common: 'Common', uncommon: 'Uncommon', rare: 'Rare',
  epic: 'Epic', legendary: 'Legendary', special: 'Special',
};
export const TIER_COLORS = {
  common: '#b8b8b0', uncommon: '#5ad36a', rare: '#4aa3ff',
  epic: '#b76bff', legendary: '#ffb02e', special: '#ff5ad6',
};
export const TIER_INDEX = { common: 0, uncommon: 1, rare: 2, epic: 3, legendary: 4, special: 5 };

/** Map quality scaling for Rare+ drop weights (then normalize to 100%). */
export const MAP_QUALITY = {
  foundry: 0, conservatory: 0.12, catacombs: 0.25, observatory: 0.4,
  // Legacy aliases until PR4.
  mines: 0, roots: 0.12, tombs: 0.25,
};

// Currency display uses the coin icon in credits(); bare numbers elsewhere (no ₡ glyph).
export const CREDIT = '';

export const ELEMENTS = {
  physical: { name: 'Physical', color: '#d8d8d0' },
  fire: { name: 'Fire', color: '#ff7a2e' },
  lightning: { name: 'Lightning', color: '#7fe3ff' },
  ice: { name: 'Ice', color: '#a8e8ff' },
  void: { name: 'Void', color: '#b06bff' },
  earth: { name: 'Earth', color: '#c9a062' },
  nature: { name: 'Nature', color: '#6bd96b' },
  arcane: { name: 'Arcane', color: '#ff7ad9' },
};
