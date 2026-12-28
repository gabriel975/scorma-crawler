// @ts-check
export const PROP_SOLID = new Set(['barrel', 'pillar', 'lamp_post', 'desk', 'files', 'bookshelf']);
export const PROP_LIGHT = { glowshroom: 26, lamp_post: 44, candles: 22, office_lamp: 36 };
export const CONT_TEX = {
  ammo: 'cont_ammo',
  main_small: 'cont_main_small',
  main_big: 'cont_main_big',
  breach: 'cont_breach',
  vault: 'cont_vault',
  weapon: 'cont_weapon',
  crate: 'cont_main_small',
  chest: 'cont_main_big',
  chest_locked: 'cont_main_big',
  armory: 'cont_weapon',
  arcane: 'cont_vault',
  supply: 'cont_main_big',
};
export const SEAL_GLYPHS = ['△', '○', '◇'];
export const QUICK_CONT = new Set(['ammo', 'main_small', 'crate']);
export const FAMILY_TYPES = {
  undead: ['zombie', 'zombie', 'skeleton_archer', 'wraith'],
  machines: ['drone', 'drone', 'golem'],
  beasts: ['crawler', 'crawler', 'hound', 'swarm'],
  cultists: ['cult_gunner', 'cult_gunner', 'cult_caster'],
};

/** Phase 5 visual engine — render layer depths (ground → fog). */
export const DEPTH_GROUND = 0;
export const DEPTH_DECALS = 1;
export const DEPTH_SHADOWS = 2;
/** Soft additive lamp/brazier/extract glow (below fog / HUD). */
export const DEPTH_GLOW = 3100;
/** Biome-tinted ambient haze overlay (screen-space). */
export const DEPTH_FOG_TINT = 4900;
/** Budgeted ambient dust / spores / ash. */
export const DEPTH_AMBIENT_PARTICLES = 4950;
export const DEPTH_FOG = 5000;
/** Darkness render texture sits just above fog. */
export const DEPTH_DARKNESS = 5001;
/** Hazard miasma fill sits just above ambient haze. */
export const DEPTH_MIASMA_HAZARD = 4905;

/** Soft caps for school-laptop 60fps. */
export const MAX_GLOW_SPRITES = 40;
export const MAX_AMBIENT_PARTICLES = 120;
/** Combat VFX particle pool (Effects.particles). */
export const MAX_COMBAT_PARTICLES = 160;
/** Projectile trail segments. */
export const MAX_TRAIL_SEGMENTS = 48;
/** Dodge / motion afterimages. */
export const MAX_AFTERIMAGES = 24;
/** Animated tile frame rate (water / miasma / future liquids). */
export const TILE_ANIM_FPS = 6;
