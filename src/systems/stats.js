import { sumStats } from '../data/attributes.js';
import { ITEMS } from '../data/items.js';
import { RULES } from '../data/rules.js';

const FREE_LOADOUT = { id: 'kit_basic', bonus: {}, maxShieldTier: 1 };

// Combines attribute nodes and loadout bonuses into the numbers the raid uses.
export function computeStats(saveData, inventory) {
  const a = sumStats(saveData.attrNodes || ['core']);
  const kit = inventory ? inventory.kitDef() : (ITEMS.kit_basic || FREE_LOADOUT);
  const kb = kit.bonus || {};
  const R = RULES.player;
  const reloadBonus = (kb.reload || 0) + (a.reload || 0);
  const spellCd = kb.spellCd != null ? kb.spellCd : (kb.cooldown || 0);
  const healUse = kb.healUseSpeed != null ? kb.healUseSpeed : (kb.healSpeed || 0);
  const ammoWeight = kb.ammoWeight != null ? kb.ammoWeight : (kb.ammoWeightCut || 0);
  const spellCdSigned = spellCd > 0 ? -spellCd : spellCd;
  const healSigned = healUse < 0 ? -healUse : healUse;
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
    castMul: Math.max(0.3, (1 + (a.cast || 0)) * (1 + (kb.cast || 0))),
    cooldownMul: Math.max(0.3, (1 + (a.cooldown || 0)) * (1 + spellCdSigned)),
    magicNoiseMul: 1 + (a.magicNoise || 0),
    weight: a.weight || 0,
    slots: a.slots || 0,
    luck: a.luck || 0,
    toolSpeed: 1 + (a.lockpick || 0),
    creditsMul: 1 + (a.credits || 0),
    materialsMul: 1 + (a.materials || 0),
    visionMul: 1 + (a.vision || 0),
    lightMul: 1 + (a.light || 0),
    xpMul: 1 + (a.xp || 0),
    breachMul: 1 + (a.breach || 0),
    shieldMul: 1 + (a.shield || 0),
    healUseSpeed: Math.max(0.25, 1 - healSigned),
    ammoWeight,
    maxShieldTier: kit.maxShieldTier != null ? kit.maxShieldTier : (kit.maxShieldTiers || 0),
  };
  return s;
}
