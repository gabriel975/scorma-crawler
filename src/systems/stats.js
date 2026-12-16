import { sumStats } from '../data/attributes.js';
import { ITEMS } from '../data/items.js';

// Combines attribute nodes and kit bonuses into the numbers the raid uses.
export function computeStats(saveData, inventory) {
  const a = sumStats(saveData.attrNodes || ['core']);
  const kit = inventory ? inventory.kitDef() : ITEMS.kit_basic;
  const kb = kit.bonus || {};
  const s = {
    hp: 100 + (a.hp || 0),
    speed: 92 * (1 + (a.speed || 0) + (kb.speed || 0)),
    stamina: 100 + (a.stamina || 0),
    staminaRegen: 22 * (1 + (a.staminaRegen || 0) + (kb.stamina || 0)),
    dodgeCost: 28 * (1 + (a.dodgeCost || 0)),
    dodgeDist: 1 + (a.dodgeDist || 0),
    mana: 100 + (a.mana || 0) + (kb.mana || 0),
    manaRegen: 6 * (1 + (a.manaRegen || 0) + (kb.manaRegen || 0)),
    noiseMul: 1 + (kb.noise || 0),
    sprintNoiseMul: 1 + (a.sprintNoise || 0),
    dmgMul: 1 + (a.dmg || 0),
    meleeMul: 1 + (a.melee || 0),
    spellMul: 1 + (a.spell || 0),
    reloadMul: 1 + (a.reload || 0),
    spreadMul: 1 + (a.spread || 0),
    crit: a.crit || 0,
    castMul: 1 + (a.cast || 0),
    cooldownMul: 1 + (a.cooldown || 0),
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
    maxShieldTier: kit.maxShieldTier,
  };
  return s;
}
