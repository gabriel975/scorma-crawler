// Dungeon-generation knobs. Defaults match the original cave.js magic numbers exactly
// so the same seed+biome+hasBoss+players still produce identical maps.
// The editor deep-merges overrides onto a copy; never mutate GEN_DEFAULTS in place.

export const GEN_DEFAULTS = {
  // 'caves' reproduces the original CA generator. 'rooms' uses preset + filler rooms.
  mode: 'rooms',
  roomMode: {
    // Enough slots for specials/quest helpers + ≥6 normal rooms.
    roomCount: 20,
    minNormalRooms: 6,
    padding: 4,
    placeTries: 240,
    fillerWMin: 5,
    fillerWMax: 16,
    fillerHMin: 5,
    fillerHMax: 12,
    // Desired hallway tile width (full width). rooms.js currently reads corridorW* as carve radius
    // (diameter ≈ 2*r+1), so corridorW 1 → width 3 until generators map hallwayWidth → radius.
    hallwayWidthMin: 2,
    hallwayWidthMax: 3,
    corridorWMin: 1,
    corridorWMax: 1,
    wStraight: 0.35,
    wL: 0.4,
    wWinding: 0.25,
    loopChance: 0.2,
    wobbleFreq: 0.55,
    wobbleAmp: 1.2,
  },
  map: {
    borderInit: 3,
    borderSmooth: 2,
    ca: {
      iterations: 5,
      birthWall: 5,
      fillTinyMax: 1,
      fillTinyIters: 3,
    },
  },
  regions: {
    tinyFill: 40,
    connectSamples: 60,
    reconnectSamples: 80,
    reconnectTinyFill: 12,
  },
  corridor: {
    radius: 1,
    wobbleFreq: 0.7,
    wobbleAmp: 1.2,
    margin: 2,
  },
  spawns: {
    count: 4,
    edgeBand: 14,
    minDist: 30,
    opennessR: 2,
    opennessMin: 0.8,
    padRadius: 1,
  },
  rooms: {
    stampTries: 300,
    edgeMargin: 4,
    reservedPad: 2,
    doorReachMax: 7,
    vault: {
      countMin: 2,
      countMax: 3,
      bossCount: 1,
      wMin: 7,
      wMax: 9,
      hMin: 6,
      hMax: 8,
      minSpawnDist: 24,
    },
    breach: {
      countMin: 2,
      countMax: 3,
      wMin: 6,
      wMax: 8,
      hMin: 5,
      hMax: 7,
      minSpawnDist: 18,
    },
    boss: {
      radius: 10,
      edgeMargin: 4,
      minSpawnDist: 34,
      rimWallChance: 0.4,
      tries: 300,
    },
  },
  patches: {
    count: 8,
    radiusMin: 2,
    radiusMax: 4,
    density: 0.8,
    opennessR: 2,
    opennessMin: 0.9,
  },
  extraction: {
    pickTries: 600,
    fallbackOpen: 0.7,
    fallbackMinOther: 8,
    waypoint: { count: 1, minSpawn: 34, minOther: 30, open: 0.85 },
    hatch: { minSpawn: 22, minOther: 16, open: 0.7 },
  },
  containers: {
    ammoPerMap: 3,
    mainSmallBase: 8,
    mainBigBase: 10,
    // Soft target: ~0.3–0.6 weapon racks per raid outside guaranteed spots.
    weaponChance: 0.12,
    foremanWeaponChance: 0.55,
    minDist: 5,
    minTaken: 4,
    openMin: 0.5,
    openMax: 0.95,
    // Legacy cave/rooms placement knobs (crate/chest kinds) until remapped to new container kinds.
    base: 22,
    perSize: 8,
    crateChance: 0.55,
    chestChance: 0.85,
    vaultQuality: 2,
    breachQuality: 1,
    breachChestChance: 0.5,
  },
  props: {
    density: 0.9, // count = round(size * density)
    minDist: 3,
    minContainer: 2,
    minTaken: 4,
    openMax: 0.9,
  },
  enemies: {
    nestDivisor: 3.2,
    perExtraPlayer: 8,
    nestMinSpawn: 22,
    nestMinDist: 10,
    nestOpenMin: 0.6,
    perNestMin: 2,
    nestJitter: 2,
    golemDemoteChance: 0.6,
    vaultGuards: 2,
    vaultGuardOffset: 3,
  },
  lore: { count: 3, minSpawn: 12, minContainer: 2, minProp: 1 },
  miasma: { samples: 200 },
  pick: { defaultTries: 400, opennessDefaultR: 2 },
  specialRoomChances: {
    chanceEach: 1,
  },
};

export function deepMerge(base, over) {
  if (over == null) return structuredClone(base);
  if (typeof base !== 'object' || base === null || Array.isArray(base)) return over !== undefined ? over : base;
  const out = Array.isArray(base) ? [...base] : { ...base };
  for (const [k, v] of Object.entries(over)) {
    if (v && typeof v === 'object' && !Array.isArray(v) && typeof out[k] === 'object' && out[k] && !Array.isArray(out[k])) {
      out[k] = deepMerge(out[k], v);
    } else out[k] = v;
  }
  return out;
}

export function resolveGen(overrides) {
  return overrides ? deepMerge(GEN_DEFAULTS, overrides) : GEN_DEFAULTS;
}
