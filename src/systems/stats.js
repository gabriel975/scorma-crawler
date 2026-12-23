// @ts-check
import { sumStats } from '../data/attributes.js';
import { ITEMS } from '../data/items.js';
import { RULES } from '../data/rules.js';
import { computeArmorTotals, damageReduction } from './defense.js';

const FREE_LOADOUT = { id: 'kit_basic', bonus: {} };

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

function equippedArmor(inventory) {
  if (!inventory?.eq) return {};
  return {
    helmet: inventory.eq.helmet || null,
    vest: inventory.eq.vest || null,
    boots: inventory.eq.boots || null,
  };
}

function skillDefOf(a) {
  return (a.def || 0) + (a.fortifiedDef || 0);
}

function droneEffNodes(a) {
  return Math.round(((a.droneEff || 0) / 0.05) || 0);
}

// Combines attribute nodes, loadout bonuses, and worn armor into raid numbers.
export function computeStats(saveData, inventory, opts = {}) {
  const a = sumStats(saveData?.attrNodes || ['core']);
  const kit = inventory ? inventory.kitDef() : (ITEMS.kit_basic || FREE_LOADOUT);
  const kb = kit.bonus || {};
  const R = RULES.player;
  const spellCd = kb.spellCd != null ? kb.spellCd : (kb.cooldown || 0);
  const rawHealUse = kitHealUse(kb);
  const kitHealUseCut = rawHealUse < 0 ? -rawHealUse : rawHealUse;
  const ammoWeight = kitAmmoWeight(kb) + (a.ammoWeight || 0);
  const spellCdSigned = spellCd > 0 ? -spellCd : spellCd;
  const skillDef = skillDefOf(a);
  const tempDef = (opts.tempDef || 0) + (opts.bulwarkDef || 0);
  const missingHpPct = opts.missingHpPct || 0;
  const armor = computeArmorTotals(equippedArmor(inventory), {
    skillDef,
    tempDef,
    missingHpPct,
  });
  const at = armor.totals;
  const bulwarkBonus = 2 * droneEffNodes(a);
  const s = {
    hp: R.baseHp + (a.hp || 0) + (at.hp || 0),
    speed: R.baseSpeed * (1 + (a.speed || 0) + (kb.speed || 0) + (at.moveSpeed || 0)),
    stamina: R.baseStamina + (a.stamina || 0),
    staminaRegen: R.staminaRegen * (1 + (a.staminaRegen || 0) + (kb.stamina || 0) + (kb.staminaRegen || 0) + (at.staminaRegen || 0)),
    dodgeCost: R.dodgeCost * (1 + (a.dodgeCost || 0) + (at.dodgeCost || 0)),
    dodgeDist: R.dodgeDistMul + (a.dodgeDist || 0),
    mana: R.baseMana + (a.mana || 0) + (kb.mana || 0) + (at.mana || 0),
    manaRegen: R.manaRegen * (1 + (a.manaRegen || 0) + (kb.manaRegen || 0) + (at.manaRegen || 0)),
    noiseMul: 1 + (kb.noise || 0) + (at.noise || 0),
    sprintNoiseMul: 1 + (a.sprintNoise || 0),
    dmgMul: 1 + (a.dmg || 0) + (at.weaponDamage || 0),
    meleeMul: 1 + (a.melee || 0),
    spellMul: 1 + (a.spell || 0) + (at.spellDamage || 0),
    reloadMul: Math.max(0.35, (1 + (a.reload || 0)) * (1 - Math.max(0, kb.reload || 0))),
    spreadMul: 1 + (a.spread || 0),
    crit: (a.crit || 0) + (at.critChance || 0),
    critMul: 1.6 + (a.critDmg || 0) + (at.critDamage || 0),
    fireRateMul: 1 + (a.fireRate || 0) + (at.fireRate || 0),
    recoilMul: 1 + (a.recoil || 0),
    magBonus: a.magSize || 0,
    meleeSpeedMul: 1 + (a.meleeSpeed || 0) + (at.attackSpeed || 0),
    gunNoiseMul: 1 + (a.gunNoise || 0),
    armorPierceBonus: a.armorPierce || 0,
    gunRangeMul: 1 + (a.gunRange || 0),
    projSpeedMul: 1 + (a.projSpeed || 0),
    knockbackMul: 1 + (a.knockback || 0),
    chargeTimeMul: 1 + (a.chargeTime || 0),
    breachMul: 1 + (a.breach || 0),
    breachNoiseMul: 1 + (a.breachNoise || 0),
    castMul: Math.max(0.3, (1 + (a.cast || 0)) * (1 + (kb.cast || 0))),
    cooldownMul: Math.max(0.3, (1 + (a.cooldown || 0) - (at.cooldownReduction || 0)) * (1 + spellCdSigned)),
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
    def: armor.totals.def,
    skillDef,
    fortifiedDef: a.fortifiedDef || 0,
    dr: damageReduction(armor.totals.def),
    armorDurability: a.armorDurability || 0,
    armorWear: a.armorWear || 0,
    repairCost: 1 + (a.repairCost || 0),
    breakShock: a.breakShock || 0,
    phaseStep: a.phaseStep || 0,
    reactiveShockMul: 1 + (a.breakShock || 0),
    phaseBreakBonus: a.phaseStep || 0,
    healingPower: at.healingPower || 0,
    lifesteal: at.lifesteal || 0,
    knockbackResist: Math.min(1, at.knockbackResist || 0),
    healRecvMul: 1 + (a.healRecv || 0),
    healUseSpeed: Math.max(0.25, (1 + (a.healUse || 0)) * (1 - kitHealUseCut)),
    bleedOutBonus: a.bleedOut || 0,
    reviveSpeedMul: Math.max(0.25, 1 + (a.reviveSpeed || 0) - (at.reviveSpeed || 0)),
    reviveHpBonus: 0.4 + (a.reviveHp || 0) + (at.revivedHp || 0),
    hazardDmgMul: 1 + (a.hazardDmg || 0),
    staminaDelayBonus: a.staminaDelay || 0,
    sprintDrainMul: 1 + (a.sprintDrain || 0),
    dodgeInvulnBonus: a.dodgeInvuln || 0,
    walkNoiseMul: 1 + (a.walkNoise || 0) + (at.noise || 0),
    dodgeNoiseMul: 1 + (a.dodgeNoise || 0),
    overweightMul: 1 + (a.overweight || 0),
    containerTimeMul: Math.max(0.25, 1 + (a.containerTime || 0) - (at.lootSpeed || 0)),
    extractTimerMul: 1 + (a.extractTimer || 0),
    hatchTimeBonus: a.hatchTime || 0,
    extractNoiseMul: 1 + (a.extractNoise || 0),
    sellPriceBonus: 1 + (a.sellPrice || 0),
    offeringMul: 1 + (a.offering || 0),
    droneHpMul: 1 + (a.droneHp || 0) + (at.droneHp || 0),
    droneRepairMul: 1 + (a.droneRepair || 0),
    droneSpeedMul: 1 + (a.droneSpeed || 0),
    droneCdMul: Math.max(0.3, 1 + (a.droneCd || 0) - (at.droneCd || 0)),
    droneRangeMul: 1 + (a.droneRange || 0),
    turretDmgMul: 1 + (a.turretDmg || 0) + (at.droneDamage || 0),
    turretAmmoMul: 1 + (a.turretAmmo || 0),
    droneEffMul: 1 + (a.droneEff || 0),
    bulwarkDef: 20 + bulwarkBonus,
    collectorSlotsBonus: a.collectorSlots || 0,
    ammoWeight,
    armorSetId: armor.setId,
    armorHook: armor.hook,
    armorTotals: armor,
  };
  return s;
}
