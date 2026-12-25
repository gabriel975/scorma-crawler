// @ts-check
/**
 * Phase 5 PR2 — Arcane-Industrial biomes.
 * Legacy ids (mines / roots / tombs) resolve via LEGACY_BIOME_MAP until PR4 save migration.
 */

function paletteFloor(hex) {
  // Slight variants so floor tiling isn't a flat fill.
  return [hex, hex, hex, hex];
}

export const LEGACY_BIOME_MAP = {
  mines: 'foundry',
  roots: 'conservatory',
  tombs: 'catacombs',
};

/**
 * Canonical biome → quest-builder key.
 * Phase 5 PR4: quests use foundry/conservatory/catacombs/observatory directly;
 * legacy mines/roots/tombs still resolve for old fixtures.
 */
export const QUEST_BIOME_ALIAS = {
  foundry: 'foundry',
  conservatory: 'conservatory',
  catacombs: 'catacombs',
  observatory: 'observatory',
  training: 'foundry',
  mines: 'foundry',
  roots: 'conservatory',
  tombs: 'catacombs',
};

export const BIOMES = {
  foundry: {
    id: 'foundry',
    name: 'Sunken Foundry',
    difficulty: 1,
    diffName: 'Easy',
    blurb: 'Molten slag, jammed conveyors, and machines that never clocked out. Good scrap, bad air.',
    families: { machines: 55, cultists: 30, beasts: 15 },
    boss: 'drill_colossus',
    elite: 'foreman_mech',
    lootBonus: 0,
    enemyCount: 30,
    size: 78,
    fill: 0.455,
    hazard: 'slag_surge',
    liquid: 'slag',
    palette: {
      floor: paletteFloor('#3e3a38'),
      floorDetail: '#6b5a4a',
      wall: '#5c5652',
      wallTop: '#221f1e',
      wallEdge: '#8a7f76',
      accent: '#ff7a2a',
      bg: '#0e0b0a',
      water: '#3a3428',
      miasma: '#c2410c',
      slag: '#c2410c',
    },
    propSet: ['barrel', 'lamp_post', 'scrap', 'rail'],
  },
  conservatory: {
    id: 'conservatory',
    name: 'Blighted Conservatory',
    difficulty: 2,
    diffName: 'Medium',
    blurb: 'Shattered glass halls choking on spores. Wet, loud with life, and it all wants to eat you.',
    families: { beasts: 50, cultists: 30, machines: 20 },
    boss: 'rootmother',
    elite: 'sporeweaver',
    lootBonus: 0.12,
    enemyCount: 36,
    size: 84,
    fill: 0.47,
    hazard: 'spore_bloom',
    liquid: 'spores',
    palette: {
      floor: paletteFloor('#2f4a3c'),
      floorDetail: '#6fae7a',
      wall: '#4d6b5a',
      wallTop: '#16241c',
      wallEdge: '#9fd3b0',
      accent: '#7fe3d8',
      bg: '#08110c',
      water: '#1a3a3a',
      miasma: '#b6e35a',
      spores: '#b6e35a',
    },
    propSet: ['mushroom', 'root', 'bones', 'glowshroom'],
  },
  catacombs: {
    id: 'catacombs',
    name: 'Obsidian Catacombs',
    difficulty: 3,
    diffName: 'Hard',
    blurb: 'Cut stone older than the Foundry. Rune-lit halls and a throne that still answers.',
    families: { undead: 55, cultists: 35, machines: 10 },
    boss: 'tomb_lich',
    elite: 'dread_knight',
    lootBonus: 0.25,
    enemyCount: 42,
    size: 90,
    fill: 0.48,
    hazard: 'magma_tremors',
    liquid: 'lava',
    palette: {
      floor: paletteFloor('#2b2530'),
      floorDetail: '#5a4a66',
      wall: '#3a3142',
      wallTop: '#120f16',
      wallEdge: '#6e5f7a',
      accent: '#c04ad4',
      bg: '#0a070c',
      water: '#2a1810',
      miasma: '#7a4ac0',
      lava: '#ff4d1a',
    },
    propSet: ['pillar', 'bones', 'candles'],
  },
  observatory: {
    id: 'observatory',
    name: 'Shattered Observatory',
    difficulty: 4,
    diffName: 'Endgame',
    blurb: 'Brass lenses and a broken sky. The Archon waits beyond the star-map hall.',
    families: { machines: 30, undead: 30, cultists: 25, beasts: 15 },
    boss: 'aethelgard',
    elite: 'rift_sentinel',
    lootBonus: 0.4,
    enemyCount: 48,
    size: 96,
    fill: 0.49,
    hazard: 'astral_rift',
    liquid: 'void',
    unlockAfter: 'catacombs',
    palette: {
      floor: paletteFloor('#23263a'),
      floorDetail: '#8a7a4a',
      wall: '#3b3f5c',
      wallTop: '#10121f',
      wallEdge: '#7d84b0',
      accent: '#d8b25a',
      bg: '#05060d',
      water: '#12101a',
      miasma: '#6a3cff',
      void: '#6a3cff',
    },
    propSet: ['pillar', 'lamp_post', 'scrap', 'candles'],
  },
  // Training Ground uses the Foundry palette. Not in BIOME_LIST raid rotation.
  training: {
    id: 'training',
    name: 'Training Ground',
    difficulty: 1,
    diffName: 'Practice',
    blurb: 'A sealed arena. Nothing spent is lost.',
    families: { machines: 100 },
    boss: 'drill_colossus',
    elite: 'foreman_mech',
    lootBonus: 0,
    enemyCount: 0,
    size: 36,
    fill: 0.4,
    hazard: null,
    liquid: 'slag',
    palette: {
      floor: paletteFloor('#3e3a38'),
      floorDetail: '#6b5a4a',
      wall: '#5c5652',
      wallTop: '#221f1e',
      wallEdge: '#8a7f76',
      accent: '#ff7a2a',
      bg: '#0e0b0a',
      water: '#3a3428',
      miasma: '#c2410c',
      slag: '#c2410c',
    },
    propSet: ['barrel', 'lamp_post', 'scrap', 'rail'],
  },
};

/** Resolve any biome id (including legacy mines/roots/tombs) to a canonical BIOMES key. */
export function resolveBiomeId(id) {
  if (!id) return 'foundry';
  if (LEGACY_BIOME_MAP[id]) return LEGACY_BIOME_MAP[id];
  if (BIOMES[id]) return id;
  return 'foundry';
}

/** Lookup biome object; accepts legacy ids. */
export function getBiome(id) {
  return BIOMES[resolveBiomeId(id)] || BIOMES.foundry;
}

/** Map canonical biome → legacy quest key (mines/roots/tombs) or null. */
export function legacyQuestBiomeId(id) {
  const resolved = resolveBiomeId(id);
  if (Object.prototype.hasOwnProperty.call(QUEST_BIOME_ALIAS, resolved)) {
    return QUEST_BIOME_ALIAS[resolved];
  }
  if (LEGACY_BIOME_MAP[id]) return id; // already legacy
  if (id === 'mines' || id === 'roots' || id === 'tombs') return id;
  return null;
}

// Legacy id aliases — same object reference so BIOMES.mines === BIOMES.foundry.
// Saves/tests that still key by mines/roots/tombs keep working until PR4 migration.
BIOMES.mines = BIOMES.foundry;
BIOMES.roots = BIOMES.conservatory;
BIOMES.tombs = BIOMES.catacombs;

/** Raid biomes only (deduped; excludes training + legacy alias duplicates). */
export const BIOME_LIST = (() => {
  const seen = new Set();
  const list = [];
  for (const b of Object.values(BIOMES)) {
    if (!b?.id || b.id === 'training' || seen.has(b.id)) continue;
    seen.add(b.id);
    list.push(b);
  }
  return list;
})();

export const DEPLOY_MAPS = [
  ...BIOME_LIST.map((b) => ({ id: b.id, name: b.name, blurb: b.blurb.split('.')[0] + '.' })),
  { id: 'training', name: 'Training Ground', blurb: 'Practice arena. Nothing spent is lost.' },
];

const DEPLOY_MAP_IDS = new Set(DEPLOY_MAPS.map((m) => m.id));

/**
 * Resolve a deploy map id; fall back to Sunken Foundry when missing/invalid.
 * Accepts legacy ids (mines→foundry, etc.).
 * Optional unlockedIds gates locked maps (observatory); pass `*` or omit for testing ease.
 */
export function resolveDeployMapId(id, { unlockedIds = null } = {}) {
  const resolved = resolveBiomeId(id);
  const candidate = DEPLOY_MAP_IDS.has(resolved)
    ? resolved
    : (DEPLOY_MAP_IDS.has(id) ? id : 'foundry');
  if (!DEPLOY_MAP_IDS.has(candidate)) return 'foundry';
  if (unlockedIds && !unlockedIds.has(candidate) && !unlockedIds.has('*')) {
    // Prefer foundry when locked; never leave callers with an invalid id.
    if (unlockedIds.has('foundry') || unlockedIds.has('mines')) return 'foundry';
    // If caller gated everything except nothing usable, still return foundry.
    return 'foundry';
  }
  return candidate;
}

/**
 * Whether a deploy map is unlocked for the player.
 * Observatory opens after clearing Catacombs Standard (raidTiers.catacombs >= 0).
 * Legacy tombs clears also count. Debug / missing tiers → unlocked for easy testing.
 */
export function isDeployMapUnlocked(mapId, raidTiers = null, { debug = false } = {}) {
  const id = resolveBiomeId(mapId);
  if (debug) return true;
  if (id !== 'observatory') return true;
  if (!raidTiers) return true; // no save context → allow (tests / solo debug)
  const cleared =
    (Number.isInteger(raidTiers.catacombs) ? raidTiers.catacombs : -1) >= 0
    || (Number.isInteger(raidTiers.tombs) ? raidTiers.tombs : -1) >= 0;
  return cleared;
}

/** Build unlocked set for resolveDeployMapId from save raidTiers. */
export function unlockedDeployMapIds(raidTiers = null, { debug = false } = {}) {
  const set = new Set(['foundry', 'conservatory', 'catacombs', 'training', 'mines', 'roots', 'tombs']);
  if (isDeployMapUnlocked('observatory', raidTiers, { debug })) {
    set.add('observatory');
  }
  if (debug) set.add('*');
  return set;
}
