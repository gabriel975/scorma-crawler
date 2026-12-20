import { sumStats } from '../data/attributes.js';
import { ITEMS } from '../data/items.js';
import { RULES } from '../data/rules.js';

const FREE_LOADOUT = { id: 'kit_basic', bonus: {}, maxShieldTier: 1 };

function kitHealUse(kb) {
  if (kb.healUse != null) return kb.healUse;
  if (kb.healUseSpeed != null) return kb.healUseSpeed;
  if (kb.healSpeed != null) return kb.healSpeed;
  return 0;
}

function kitAmmoWeight(kb) {
  if (kb.ammoWeight != null) return kb.ammoWeight;
  if (kb.ammoWeightCut != null) return kb.ammoWeightCut;
  return 0;
}

// Combines attribute nodes and loadout bonuses into the numbers the raid uses.
export function computeStats(saveData, inventory) {
  const a = sumStats(saveData.attrNodes || ['core']);
  const kit = inventory ? inventory.kitDef() : (ITEMS.kit_basic || FREE_LOADOUT);
  const kb = kit.bonus || {};
  const R = RULES.player;
  const spellCd = kb.spellCd != null ? kb.spellCd : (kb.cooldown || 0);
  const rawHealUse = kitHealUse(kb);
  const kitHealUseCut = rawHealUse < 0 ? -rawHealUse : rawHealUse;
  const ammoWeight = kitAmmoWeight(kb) + (a.ammoWeight || 0);
  const spellCdSigned = spellCd > 0 ? -spellCd : spellCd;
  const s = {
    hp: R.baseHp + (a.hp || 0),
    speed: R.baseSpeed * (1 + (a.speed || 0) + (kb.speed || 0)),
    stamina: R.baseStamina + (a.stamina || 0),
    staminaRegen: R.staminaRegen * (1 + (a.staminaRegen || 0) + (kb.stamina || 0) + (kb.staminaRegen || 0)),
    dodgeCost: R.dodgeCost * (1 + (a.dodgeCost || 0)),
    dodgeDist: R.dodgeDistMul + (a.dodgeDist || 0),
    mana: R.baseMana + (a.mana || 0) + (kb.mana || 0),
    manaRegen: R.manaRegen * (1 + (a.manaRegen || 0) + (kb.manaRegen || 0)),
    noiseMul: 1 + (kb.noise || 0),
    sprintNoiseMul: 1 + (a.sprintNoise || 0),
    dmgMul: 1 + (a.dmg || 0),
    meleeMul: 1 + (a.melee || 0),
    spellMul: 1 + (a.spell || 0),
    reloadMul: Math.max(0.35, (1 + (a.reload || 0)) * (1 - Math.max(0, kb.reload || 0))),
    spreadMul: 1 + (a.spread || 0),
    crit: a.crit || 0,
    critMul: 1.6 + (a.critDmg || 0),
    fireRateMul: 1 + (a.fireRate || 0),
    recoilMul: 1 + (a.recoil || 0),
    magBonus: a.magSize || 0,
    meleeSpeedMul: 1 + (a.meleeSpeed || 0),
    gunNoiseMul: 1 + (a.gunNoise || 0),
    armorPierceBonus: a.armorPierce || 0,
    gunRangeMul: 1 + (a.gunRange || 0),
    projSpeedMul: 1 + (a.projSpeed || 0),
    knockbackMul: 1 + (a.knockback || 0),
    chargeTimeMul: 1 + (a.chargeTime || 0),
    breachMul: 1 + (a.breach || 0),
    breachNoiseMul: 1 + (a.breachNoise || 0),
    castMul: Math.max(0.3, (1 + (a.cast || 0)) * (1 + (kb.cast || 0))),
    cooldownMul: Math.max(0.3, (1 + (a.cooldown || 0)) * (1 + spellCdSigned)),
    magicNoiseMul: 1 + (a.magicNoise || 0),
    spellCostMul: 1 + (a.spellCost || 0),
    spellRangeMul: 1 + (a.spellRange || 0),
    spellDurationMul: 1 + (a.spellDuration || 0),
    spellAoeMul: 1 + (a.spellAoe || 0),
    castMoveSpeed: Math.min(0.70, 0.55 + (a.castMove || 0)),
    weight: a.weight || 0,
    slots: a.slots || 0,
    luck: a.luck || 0,
    creditsMul: 1 + (a.credits || 0),
    materialsMul: 1 + (a.materials || 0),
    visionMul: 1 + (a.vision || 0),
    lightMul: 1 + (a.light || 0),
    xpMul: 1 + (a.xp || 0),
    shieldMul: 1 + (a.shield || 0),
    shieldRegenMul: 1 + (a.shieldRegen || 0),
    shieldRegenDelayBonus: a.shieldRegenDelay || 0,
    aegisDrBonus: a.aegisDr || 0,
    reactiveShockMul: 1 + (a.reactiveShock || 0),
    phaseBreakBonus: a.phaseBreak || 0,
    shieldCellMul: 1 + (a.shieldCell || 0),
    healRecvMul: 1 + (a.healRecv || 0),
    healUseSpeed: Math.max(0.25, (1 + (a.healUse || 0)) * (1 - kitHealUseCut)),
    bleedOutBonus: a.bleedOut || 0,
    reviveSpeedMul: 1 + (a.reviveSpeed || 0),
    reviveHpBonus: 0.4 + (a.reviveHp || 0),
    hazardDmgMul: 1 + (a.hazardDmg || 0),
    staminaDelayBonus: a.staminaDelay || 0,
    sprintDrainMul: 1 + (a.sprintDrain || 0),
    dodgeInvulnBonus: a.dodgeInvuln || 0,
    walkNoiseMul: 1 + (a.walkNoise || 0),
    dodgeNoiseMul: 1 + (a.dodgeNoise || 0),
    overweightMul: 1 + (a.overweight || 0),
    containerTimeMul: 1 + (a.containerTime || 0),
    extractTimerMul: 1 + (a.extractTimer || 0),
    hatchTimeBonus: a.hatchTime || 0,
    extractNoiseMul: 1 + (a.extractNoise || 0),
    sellPriceBonus: 0.5 + (a.sellPrice || 0),
    offeringMul: 1 + (a.offering || 0),
    droneHpMul: 1 + (a.droneHp || 0),
    droneRepairMul: 1 + (a.droneRepair || 0),
    droneSpeedMul: 1 + (a.droneSpeed || 0),
    droneCdMul: 1 + (a.droneCd || 0),
    droneRangeMul: 1 + (a.droneRange || 0),
    turretDmgMul: 1 + (a.turretDmg || 0),
    turretAmmoMul: 1 + (a.turretAmmo || 0),
    droneEffMul: 1 + (a.droneEff || 0),
    collectorSlotsBonus: a.collectorSlots || 0,
    ammoWeight,
    maxShieldTier: kit.maxShieldTier != null ? kit.maxShieldTier : (kit.maxShieldTiers || 0),
  };
  return s;
}
