// @ts-check
export const PROP_SOLID = new Set(['barrel', 'pillar', 'lamp_post']);
export const PROP_LIGHT = { glowshroom: 26, lamp_post: 44, candles: 22 };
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
