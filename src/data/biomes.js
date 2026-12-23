// @ts-check
export const BIOMES = {
  mines: {
    id: 'mines',
    name: 'Collapsing Mines',
    difficulty: 1,
    diffName: 'Easy',
    blurb: 'Timber props, rusted rail, and machines that never stopped working. Good scrap, bad air.',
    families: { machines: 50, beasts: 30, undead: 20 },
    boss: 'drill_colossus',
    lootBonus: 0,
    enemyCount: 30,
    size: 78,
    fill: 0.455,
    hazard: 'cavein',
    // Cool gray stone — lamp/ore accent stays warm so props & cracks read.
    palette: {
      floor: ['#4a4c50', '#525458', '#45474b', '#57595d'],
      floorDetail: '#6a6c70',
      wall: '#6e7074',
      wallTop: '#2a2c30',
      wallEdge: '#8a8c90',
      accent: '#c08a3a',
      bg: '#101214',
      water: '#1a2830',
      miasma: '#6b8c3a',
    },
    propSet: ['barrel', 'lamp_post', 'scrap', 'rail'],
  },
  roots: {
    id: 'roots',
    name: 'Overgrown Roots',
    difficulty: 2,
    diffName: 'Medium',
    blurb: 'The roots of something enormous. Wet, loud with life, and it all wants to eat you.',
    families: { beasts: 50, undead: 25, cultists: 25 },
    boss: 'rootmother',
    lootBonus: 0.12,
    enemyCount: 36,
    size: 84,
    fill: 0.47,
    hazard: 'flood',
    // Mossy green floors, darker green-brown walls.
    palette: {
      floor: ['#3a4e32', '#425838', '#34462e', '#48623c'],
      floorDetail: '#5a7a48',
      wall: '#4a5c38',
      wallTop: '#1c2416',
      wallEdge: '#6e8a52',
      accent: '#8fd36b',
      bg: '#0c120a',
      water: '#1a3a3a',
      miasma: '#9a7acb',
    },
    propSet: ['mushroom', 'root', 'bones', 'glowshroom'],
  },
  tombs: {
    id: 'tombs',
    name: 'Ancient Tombs',
    difficulty: 3,
    diffName: 'Hard',
    blurb: 'Cut stone older than the mines, older than the roots. The dead are busy here.',
    families: { undead: 55, cultists: 30, machines: 15 },
    boss: 'tomb_lich',
    lootBonus: 0.25,
    enemyCount: 42,
    size: 90,
    fill: 0.48,
    hazard: 'miasma',
    // Sand / sandstone — warm dark bg; gold accent so loot & doors pop.
    palette: {
      floor: ['#8a7358', '#947c60', '#806a50', '#9a8468'],
      floorDetail: '#b09870',
      wall: '#b8a078',
      wallTop: '#3a3024',
      wallEdge: '#d4c090',
      accent: '#d4a05a',
      bg: '#16120e',
      water: '#2a3840',
      miasma: '#7a4ac0',
    },
    propSet: ['pillar', 'bones', 'candles'],
  },
  // Training Ground uses the Mines palette (reported). Not in BIOME_LIST raid rotation.
  training: {
    id: 'training',
    name: 'Training Ground',
    difficulty: 1,
    diffName: 'Practice',
    blurb: 'A sealed arena. Nothing spent is lost.',
    families: { machines: 100 },
    boss: 'drill_colossus',
    lootBonus: 0,
    enemyCount: 0,
    size: 36,
    fill: 0.4,
    hazard: null,
    palette: {
      floor: ['#4a4c50', '#525458', '#45474b', '#57595d'],
      floorDetail: '#6a6c70',
      wall: '#6e7074',
      wallTop: '#2a2c30',
      wallEdge: '#8a8c90',
      accent: '#c08a3a',
      bg: '#101214',
      water: '#1a2830',
      miasma: '#6b8c3a',
    },
    propSet: ['barrel', 'lamp_post', 'scrap', 'rail'],
  },
};

export const BIOME_LIST = Object.values(BIOMES).filter((b) => b.id !== 'training');
export const DEPLOY_MAPS = [
  ...BIOME_LIST.map((b) => ({ id: b.id, name: b.name, blurb: b.blurb.split('.')[0] + '.' })),
  { id: 'training', name: 'Training Ground', blurb: 'Practice arena. Nothing spent is lost.' },
];

const DEPLOY_MAP_IDS = new Set(DEPLOY_MAPS.map((m) => m.id));

/** Resolve a deploy map id; fall back to Collapsing Mines when missing/invalid/unlocked-later. */
export function resolveDeployMapId(id, { unlockedIds = null } = {}) {
  if (!id || !DEPLOY_MAP_IDS.has(id)) return 'mines';
  if (unlockedIds && !unlockedIds.has(id) && !unlockedIds.has('*')) return 'mines';
  return id;
}
