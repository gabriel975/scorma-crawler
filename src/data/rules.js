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
    lift: 6,
    hatch: 5,
    radiusWaypoint: 26,
    radiusOther: 20,
    portalStandRadius: 12,
    portalHold: 2.5,
    waypointWaveInterval: 4,
    activateNoise: { waypoint: 520, lift: 160, hatch: 50 },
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
    generatorHold: 2,
    breachReach: 30,
    breachDurationDivisor: 4.5,
    breachNoiseInterval: 0.6,
    breachNoise: 320,
  },
  downed: { bleedSeconds: 30 },
  raid: {
    firstPortalAt: 150,
    portalIntervalMin: 75,
    portalIntervalJitter: 25,
    portalTtl: 20,
    firstSpawnAt: 120,
    spawnIntervalBase: 90,
    spawnIntervalPerSecond: 1 / 12,
    spawnIntervalMin: 35,
    spawnEnemyCap: 55,
    darkWarnFrom: 600,
    darkEndAt: 840,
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
  loot: {
    luckQualityMul: 2,
    vaultKeyCrate: 0.003,
    vaultKeyChest: 0.008,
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
