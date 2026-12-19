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
    weaponContainerChance: 0.35,
    gearRollPool: { weapons: 0.35, gunAttachments: 0.20, magicRunes: 0.15, loadouts: 0.15, shields: 0.15 },
    // Supply Locker Key (Uncommon): 2% crates · 3% big chests · 1% enemies
    supplyKeyCrate: 0.02,
    supplyKeyBig: 0.03,
    supplyKeyEnemy: 0.01,
    // Hatch Key (Rare): 0.5% big chests · 0.75% breach chests · 0.25% enemies
    hatchKeyCrate: 0,
    hatchKeyBig: 0.005,
    hatchKeyMain: 0.005,
    hatchKeyBreach: 0.0075,
    hatchKeyEnemy: 0.0025,
    // Armory & Arcane Seal Keys (Rare): 1.2% big chests · 2.5% elites / breach chests
    armoryKeyBig: 0.012,
    arcaneKeyBig: 0.012,
    armoryKeyElite: 0.025,
    arcaneKeyElite: 0.025,
    armoryKeyBreach: 0.025,
    arcaneKeyBreach: 0.025,
    // [Boss Name] Key is a 100% boss drop (never crates/chests). Vault Key removed.
    vaultKeyCrate: 0,
    vaultKeyMain: 0,
    bossKeyBoss: 1,
    // Master Skeleton Key (Legendary): 0.3% Boss Vaults · 1% Boss Kills
    masterKeyVault: 0.003,
    masterKeyBoss: 0.01,
    // Drones: 0.5% Epic / 0.15% Legendary in Armory/Arcane Shrine and Boss Vaults only
    droneEpicDrop: 0.005,
    droneLegendaryDrop: 0.0015,
    // Drone modules & attachments: 2% Big Chests · 6% Breach/Armory/Arcane · 15% Boss Vaults · 20% Boss Kills
    dronePartBig: 0.02,
    dronePartBreach: 0.06,
    dronePartArmory: 0.06,
    dronePartArcane: 0.06,
    dronePartVault: 0.15,
    dronePartBoss: 0.20,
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
    chanceEach: 0.1,
  },
  // Tombs Offering Altar: sell value = item.value * quantity → quality band → reward tier odds.
  offeringAltar: {
    // Upper bounds (exclusive): Junk < junkMax, Low < lowMax, Mid < midMax, High < highMax, else Top.
    junkMax: 3000,
    lowMax: 6000,
    midMax: 9000,
    highMax: 15000,
    // Percent weights for common / uncommon / rare / epic / legendary / special.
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
