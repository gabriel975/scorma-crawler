// Central gameplay rules. Defaults match the pre-editor hardcoded values exactly.
// The editor deep-merges overrides onto a working copy via resolveRules().

export const RULES_DEFAULTS = {
  player: {
    baseHp: 100,
    baseSpeed: 92,
    baseStamina: 100,
    staminaRegen: 22,
    dodgeCost: 28,
    dodgeDistMul: 1,
    baseMana: 100,
    manaRegen: 6,
    baseLight: 40,
    torchLight: 68,
    torchLightRare: 92,
    baseVision: 150,
    rareTorchVisionBonus: 0.2,
    fovDeg: 84,
    critMul: 1.6,
  },
  movement: {
    overweightSlowCap: 0.45,
    hasteMul: 1.25,
    waterMul: 0.6,
    castingMul: 0.55,
    reloadingMul: 0.85,
    dodgeDuration: 0.22,
    dodgeInvuln: 0.3,
    dodgeStaminaDelay: 0.7,
    dodgeSpeed: 330,
    dodgeNoise: 50,
    sprintMul: 1.6,
    sprintDrain: 22,
    sprintStaminaDelay: 0.8,
    sprintNoiseInterval: 0.35,
    sprintNoise: 115,
    walkStepInterval: 0.4,
    walkNoise: 32,
    meleeNoise: 55,
  },
  scaling: {
    enemyHpPerExtraPlayer: 0.3,
    enemyDmgScale: 1,
    enemySpeedScale: 1,
  },
  xp: {
    curveBase: 90,
    curveExponent: 1.35,
    extractFlat: 40,
    extractPerSecond: 0.1,
    deathFlat: 10,
    attrResetPerNode: 120,
  },
  economy: {
    startingCredits: 300,
  },
  extract: {
    waypointSolo: 22,
    waypointMp: 30,
    hatchOpen: 30,
    hatchActivate: 1.5,
    radiusWaypoint: 26,
    radiusHatch: 20,
    waypointWaveInterval: 4,
    activateNoise: { waypoint: 520, hatch: 180 },
  },
  interact: {
    radiusDefault: 26,
    reviveRadius: 22,
    reviveHold: 4,
    reviveHpFrac: 0.4,
    reviveInvuln: 1.5,
    loreRadius: 14,
    pickupRadius: 11,
    lockpickBase: 2.6,
    chestHold: 0.7,
    // jammed doors (breach* kept as aliases for existing callers)
    jammedDoorHold: 1.8,
    jammedDoorNoise: 380,
    jammedDoorNoiseInterval: 0.5,
    breachReach: 30,
    breachDurationDivisor: 4.5,
    breachNoiseInterval: 0.5,
    breachNoise: 380,
  },
  downed: { bleedSeconds: 30 },
  raid: {
    firstSpawnAt: 120,
    spawnIntervalBase: 90,
    spawnIntervalPerSecond: 1 / 12,
    spawnIntervalMin: 35,
    spawnEnemyCap: 55,
    // 10:00 countdown; warn with 2:00 left; at 0 → existing dark-end death.
    duration: 600,
    warnRemaining: 120,
    darkWarnFrom: 480,
    darkEndAt: 600,
  },
  hazard: {
    startByBiome: { mines: 300, roots: 270, tombs: 210 },
    levelInterval: 25,
    miasmaTilesPerLevel: 3,
    miasmaTick: 0.5,
    miasmaDamage: 1.5,
    miasmaVisionMul: 0.7,
    caveinInterval: 7,
    caveinRadius: 20,
    caveinDamage: 25,
  },
  combat: {
    pvpDamageMul: 0.7,
    burnDps: 5,
    burnTick: 0.5,
    explodeSelfMul: 0.4,
    explodeNoise: 340,
  },
  quests: {
    minesSwitches: 3,
    rootsSeeds: 3,
    tombsSeals: 3,
    heartbloomChance: 0.12,
    heartbloomHealPerSec: 2,
    heartbloomDuration: 60,
    switchNoise: 420,
    sealWrongNoise: 350,
    nestSeedDropChance: 0.35,
  },
  loot: {
    luckQualityMul: 2,
    // Key drop rates (per-container/kill) from obtainability table.
    supplyKeyCrate: 0.02,
    supplyKeyBig: 0.03,
    supplyKeyEnemy: 0.01,
    hatchKeyBig: 0.005,
    hatchKeyBreach: 0.0075,
    hatchKeyEnemy: 0.0025,
    armoryKeyBig: 0.012,
    armoryKeyElite: 0.025,
    masterKeyVault: 0.003,
    masterKeyBoss: 0.01,
    // Drones: Armory/Arcane/Boss Vault only
    droneEpic: 0.005,
    droneEpicDrop: 0.005,
    droneLegendary: 0.0015,
    droneLegendaryDrop: 0.0015,
    // Drone parts
    dronePartBig: 0.02,
    dronePartBreach: 0.06,
    dronePartSpecial: 0.06,
    dronePartVault: 0.15,
    dronePartBoss: 0.2,
    weaponContainerChance: 0.35,
    // Gear roll chances
    gearSmall: 0.05,
    gearBig: 0.2,
    gearBreach: 0.75,
    gearWeaponSecond: 0.5,
    offeringTopDrone: 0.005,
    offeringDroneTop: 0.005,
  },
  containers: {
    ammoCount: 1,
    mainSmallMin: 1,
    mainSmallMax: 2,
    mainBigMin: 2,
    mainBigMax: 4,
    weaponMin: 1,
    weaponMax: 2,
  },
  fog: {
    useViewCone: false,
    halo: 48,
    range: 150,
  },
  specialRooms: {
    // 10% per raid each for Armory and Arcane Shrine
    chanceEach: 0.1,
  },
  // Tombs Offering Altar bands (<3000 … 15000+) with Special weights.
  offeringAltar: {
    junkMax: 3000,
    lowMax: 6000,
    midMax: 9000,
    highMax: 15000,
    // C / U / R / E / L / S
    oddsJunk: [60, 30, 10, 0, 0, 0],
    oddsLow: [35, 40, 20, 5, 0, 0],
    oddsMid: [15, 35, 35, 13, 2, 0],
    oddsHigh: [5, 20, 39, 28, 7, 1],
    oddsTop: [0, 10, 33, 39, 15, 3],
  },
};

import { deepMerge } from './genParams.js';

let _live = structuredClone(RULES_DEFAULTS);

export function getRules() {
  return _live;
}

export function resolveRules(overrides) {
  return overrides ? deepMerge(RULES_DEFAULTS, overrides) : structuredClone(RULES_DEFAULTS);
}

export function applyRulesOverrides(overrides) {
  _live = resolveRules(overrides);
  return _live;
}

export function resetRulesLive() {
  _live = structuredClone(RULES_DEFAULTS);
  return _live;
}

/** Mutable live rules object used by gameplay code. */
export const RULES = new Proxy({}, {
  get(_, prop) {
    return _live[prop];
  },
  set(_, prop, value) {
    _live[prop] = value;
    return true;
  },
  ownKeys() {
    return Reflect.ownKeys(_live);
  },
  getOwnPropertyDescriptor(_, prop) {
    return Object.getOwnPropertyDescriptor(_live, prop);
  },
});
