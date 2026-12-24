// @ts-check
/**
 * Armor System catalog — Helmet / Vest / Boots, class sets, gemstones, repair.
 * Values match the approved Armor System Rework Blueprint.
 */

export const ARMOR_SLOTS = ['helmet', 'vest', 'boots'];

export const SOCKETS_BY_RARITY = {
  common: 0,
  uncommon: 0,
  rare: 1,
  epic: 2,
  legendary: 2,
  special: 2,
};

export const ARMOR_CLASSES = {
  starter: { id: 'starter', name: 'Starter' },
  tank: { id: 'tank', name: 'Tank / Vanguard' },
  berserker: { id: 'berserker', name: 'Berserker' },
  mage: { id: 'mage', name: 'Mage / Arcanist' },
  healer: { id: 'healer', name: 'Healer / Medic' },
  assassin: { id: 'assassin', name: 'Assassin / Shadow' },
  ranger: { id: 'ranger', name: 'Ranger / Marksman' },
  engineer: { id: 'engineer', name: 'Engineer / Scavenger' },
};

/** Flat DEF / % DEF from 3-piece set bonuses, plus named procedural hooks. */
export const ARMOR_SETS = {
  scrap: {
    id: 'scrap', name: 'Scrap', cls: 'starter', rarity: 'common',
    bonusDef: 4, bonusDefPct: 0,
    bonus: { },
    bonusText: '+4 DEF',
  },
  ironclad: {
    id: 'ironclad', name: 'Ironclad', cls: 'tank', rarity: 'uncommon',
    bonusDef: 6, bonusDefPct: 0,
    bonus: { hp: 5, knockbackResist: 0.10 },
    bonusText: '+6 DEF, +5 max HP, +10% knockback resistance',
  },
  pathfinder: {
    id: 'pathfinder', name: 'Pathfinder', cls: 'ranger', rarity: 'uncommon',
    bonusDef: 0, bonusDefPct: 0,
    bonus: { weaponDamage: 0.05, critChance: 0.03 },
    bonusText: '+5% weapon damage, +3% crit chance',
  },
  scavenger: {
    id: 'scavenger', name: 'Scavenger', cls: 'engineer', rarity: 'uncommon',
    bonusDef: 0, bonusDefPct: 0,
    bonus: { droneDamage: 0.10, lootSpeed: 0.10 },
    bonusText: 'Drone +10% damage, −10% container open time',
  },
  ravager: {
    id: 'ravager', name: 'Ravager', cls: 'berserker', rarity: 'rare',
    bonusDef: 0, bonusDefPct: 0,
    bonus: { weaponDamage: 0.08, lifesteal: 0.03 },
    bonusText: '+8% weapon damage, +3% lifesteal',
  },
  arcanist: {
    id: 'arcanist', name: 'Arcanist', cls: 'mage', rarity: 'rare',
    bonusDef: 0, bonusDefPct: 0,
    bonus: { spellDamage: 0.12, mana: 15, cooldownReduction: 0.04 },
    bonusText: '+12% spell damage, +15 max mana, +4% cooldown reduction',
  },
  fieldmedic: {
    id: 'fieldmedic', name: 'Field Medic', cls: 'healer', rarity: 'rare',
    bonusDef: 0, bonusDefPct: 0,
    bonus: { healingPower: 0.10, reviveSpeed: 0.10 },
    bonusText: '+10% Healing Power, +10% revive speed',
  },
  shadowstep: {
    id: 'shadowstep', name: 'Shadowstep', cls: 'assassin', rarity: 'rare',
    bonusDef: 0, bonusDefPct: 0,
    bonus: { critDamage: 0.10, moveSpeed: 0.04 },
    bonusText: '+10% crit damage, +4% move speed',
  },
  juggernaut: {
    id: 'juggernaut', name: 'Juggernaut', cls: 'tank', rarity: 'epic',
    bonusDef: 10, bonusDefPct: 0,
    bonus: { hp: 10, knockbackResist: 0.25 },
    bonusText: '+10 DEF, +10 max HP, +25% knockback resistance',
  },
  bloodforged: {
    id: 'bloodforged', name: 'Bloodforged', cls: 'berserker', rarity: 'epic',
    bonusDef: 0, bonusDefPct: 0,
    bonus: { lifesteal: 0.05 },
    hook: 'bloodrage',
    bonusText: 'Bloodrage: +1% weapon damage per 4% missing HP (max +20%), +5% lifesteal',
  },
  nightblade: {
    id: 'nightblade', name: 'Nightblade', cls: 'assassin', rarity: 'epic',
    bonusDef: 0, bonusDefPct: 0,
    bonus: { moveSpeed: 0.06 },
    hook: 'shadowStrike',
    bonusText: 'Shadow Strike: first hit within 2s after a dodge is a guaranteed crit, +6% move speed',
  },
  lifebinder: {
    id: 'lifebinder', name: 'Lifebinder', cls: 'healer', rarity: 'epic',
    bonusDef: 0, bonusDefPct: 0,
    bonus: {},
    hook: 'mendingPulse',
    bonusText: 'Mending Pulse: heal/revive releases a pulse healing you and teammates within 160px for 15% max HP over 4s (7s ICD, does not stack)',
  },
  deadeye: {
    id: 'deadeye', name: 'Deadeye', cls: 'ranger', rarity: 'epic',
    bonusDef: 0, bonusDefPct: 0,
    bonus: {},
    hook: 'marksmanRange',
    bonusText: "Marksman's Range: +15% weapon damage against targets more than 220px away",
  },
  artificer: {
    id: 'artificer', name: 'Artificer', cls: 'engineer', rarity: 'epic',
    bonusDef: 0, bonusDefPct: 0,
    bonus: { droneDamage: 0.20, droneHp: 0.20, lootSpeed: 0.15, droneCd: 0.15 },
    hook: 'droneOverclock',
    bonusText: 'Drone Overclock: drone +20% damage and +20% max HP, −15% drone module cooldown, −15% container open time',
  },
  titan: {
    id: 'titan', name: 'Titan', cls: 'tank', rarity: 'legendary',
    bonusDef: 0, bonusDefPct: 0.15,
    bonus: { hp: 15, knockbackResist: 1.0 },
    bonusText: '+15% armor DEF, +15 max HP, immune to stagger and knockback',
  },
  archmage: {
    id: 'archmage', name: 'Archmage', cls: 'mage', rarity: 'legendary',
    bonusDef: 0, bonusDefPct: 0,
    bonus: {},
    hook: 'arcaneEcho',
    bonusText: 'Arcane Echo: every 4th spell is echoed at 50% power and refunds 25% of its mana cost',
  },
  phaseweave: {
    id: 'phaseweave', name: 'Phase-Weave', cls: 'assassin', rarity: 'special',
    bonusDef: 0, bonusDefPct: 0,
    bonus: {},
    hook: 'phaseStep',
    bonusText: 'Phase Step: first hit each 45s that breaks a piece or drops you below 30% HP grants 0.6s invuln and +20% move for 1.5s',
  },
};

/**
 * Piece-level role stats (flat HP/mana; fractions for %).
 * Keys match armorTotals aggregation.
 */
export const ARMOR_PIECES = [
  // Scrap
  { id: 'armor_scrap_helmet', name: 'Scrap Helmet', set: 'scrap', slot: 'helmet', rarity: 'common', def: 5, durabilityMax: 40, weight: 0.6, value: 234, stats: { hp: 2 }, recipe: { mat_scrap: 3, mat_cloth: 1 }, bp: false },
  { id: 'armor_scrap_vest', name: 'Scrap Vest', set: 'scrap', slot: 'vest', rarity: 'common', def: 8, durabilityMax: 60, weight: 1.0, value: 405, stats: { hp: 3 }, recipe: { mat_scrap: 5, mat_cloth: 2 }, bp: false },
  { id: 'armor_scrap_boots', name: 'Scrap Boots', set: 'scrap', slot: 'boots', rarity: 'common', def: 4, durabilityMax: 40, weight: 0.5, value: 288, stats: { moveSpeed: 0.01 }, recipe: { mat_scrap: 2, mat_fiber: 2 }, bp: false },
  // Ironclad
  { id: 'armor_ironclad_helmet', name: 'Ironclad Helmet', set: 'ironclad', slot: 'helmet', rarity: 'uncommon', def: 9, durabilityMax: 70, weight: 0.8, value: 630, stats: { hp: 4 }, recipe: { mat_scrap: 4, mat_kevlar: 1, mat_std_parts: 1 }, bp: false },
  { id: 'armor_ironclad_vest', name: 'Ironclad Vest', set: 'ironclad', slot: 'vest', rarity: 'uncommon', def: 15, durabilityMax: 100, weight: 1.5, value: 936, stats: { hp: 6, knockbackResist: 0.10 }, recipe: { mat_scrap: 6, mat_kevlar: 2, mat_std_parts: 1 }, bp: false },
  { id: 'armor_ironclad_boots', name: 'Ironclad Boots', set: 'ironclad', slot: 'boots', rarity: 'uncommon', def: 7, durabilityMax: 70, weight: 0.7, value: 594, stats: { hp: 3 }, recipe: { mat_scrap: 4, mat_kevlar: 1, mat_fiber: 2 }, bp: false },
  // Pathfinder
  { id: 'armor_pathfinder_helmet', name: 'Pathfinder Hood', set: 'pathfinder', slot: 'helmet', rarity: 'uncommon', def: 5, durabilityMax: 50, weight: 0.6, value: 560, stats: { critChance: 0.03, hp: 2 }, recipe: { mat_scrap: 4, mat_kevlar: 1, mat_fiber: 1 }, bp: false },
  { id: 'armor_pathfinder_vest', name: 'Pathfinder Vest', set: 'pathfinder', slot: 'vest', rarity: 'uncommon', def: 8, durabilityMax: 75, weight: 1.1, value: 850, stats: { weaponDamage: 0.06, hp: 3 }, recipe: { mat_scrap: 5, mat_kevlar: 2, mat_std_parts: 1 }, bp: false },
  { id: 'armor_pathfinder_boots', name: 'Pathfinder Boots', set: 'pathfinder', slot: 'boots', rarity: 'uncommon', def: 4, durabilityMax: 50, weight: 0.5, value: 540, stats: { moveSpeed: 0.04, staminaRegen: 0.06, hp: 2 }, recipe: { mat_scrap: 3, mat_fiber: 3 }, bp: false },
  // Scavenger
  { id: 'armor_scavenger_helmet', name: 'Scavenger Goggles', set: 'scavenger', slot: 'helmet', rarity: 'uncommon', def: 6, durabilityMax: 55, weight: 0.7, value: 610, stats: { lootSpeed: 0.08 }, recipe: { mat_scrap: 4, mat_circuit: 1, mat_kevlar: 1 }, bp: false },
  { id: 'armor_scavenger_vest', name: 'Scavenger Rig', set: 'scavenger', slot: 'vest', rarity: 'uncommon', def: 9, durabilityMax: 80, weight: 1.3, value: 900, stats: { droneDamage: 0.08, droneHp: 0.06 }, recipe: { mat_scrap: 6, mat_circuit: 2, mat_kevlar: 1 }, bp: false },
  { id: 'armor_scavenger_boots', name: 'Scavenger Boots', set: 'scavenger', slot: 'boots', rarity: 'uncommon', def: 5, durabilityMax: 55, weight: 0.6, value: 580, stats: { moveSpeed: 0.03, staminaRegen: 0.06 }, recipe: { mat_scrap: 3, mat_circuit: 1, mat_fiber: 2 }, bp: false },
  // Ravager
  { id: 'armor_ravager_helmet', name: 'Ravager Helm', set: 'ravager', slot: 'helmet', rarity: 'rare', def: 5, durabilityMax: 60, weight: 0.7, value: 1300, stats: { attackSpeed: 0.06 }, recipe: { mat_alloy: 2, mat_std_parts: 2 }, bp: false },
  { id: 'armor_ravager_vest', name: 'Ravager Harness', set: 'ravager', slot: 'vest', rarity: 'rare', def: 9, durabilityMax: 90, weight: 1.2, value: 1980, stats: { weaponDamage: 0.12, lifesteal: 0.03, hp: 4 }, recipe: { mat_alloy: 3, mat_std_parts: 2, mat_kevlar: 1 }, bp: false },
  { id: 'armor_ravager_boots', name: 'Ravager Greaves', set: 'ravager', slot: 'boots', rarity: 'rare', def: 4, durabilityMax: 60, weight: 0.6, value: 1290, stats: { moveSpeed: 0.04, lifesteal: 0.02 }, recipe: { mat_alloy: 2, mat_std_parts: 1, mat_fiber: 2 }, bp: false },
  // Arcanist
  { id: 'armor_arcanist_helmet', name: 'Arcanist Hood', set: 'arcanist', slot: 'helmet', rarity: 'rare', def: 6, durabilityMax: 60, weight: 0.6, value: 1656, stats: { mana: 18, hp: 3 }, recipe: { mat_alloy: 1, mat_crystal: 2, mat_rune_stone: 2 }, bp: false },
  { id: 'armor_arcanist_vest', name: 'Arcanist Robe', set: 'arcanist', slot: 'vest', rarity: 'rare', def: 10, durabilityMax: 90, weight: 1.0, value: 2196, stats: { spellDamage: 0.14, hp: 4 }, recipe: { mat_alloy: 2, mat_crystal: 2, mat_rune_stone: 2, mat_cloth: 2 }, bp: false },
  { id: 'armor_arcanist_boots', name: 'Arcanist Boots', set: 'arcanist', slot: 'boots', rarity: 'rare', def: 5, durabilityMax: 60, weight: 0.5, value: 1413, stats: { manaRegen: 0.15, cooldownReduction: 0.04 }, recipe: { mat_alloy: 1, mat_crystal: 1, mat_rune_stone: 2, mat_fiber: 2 }, bp: false },
  // Field Medic
  { id: 'armor_fieldmedic_helmet', name: 'Field Medic Cap', set: 'fieldmedic', slot: 'helmet', rarity: 'rare', def: 6, durabilityMax: 60, weight: 0.6, value: 1400, stats: { healingPower: 0.08, reviveSpeed: 0.10 }, recipe: { mat_alloy: 2, mat_med: 2, mat_cloth: 1 }, bp: false },
  { id: 'armor_fieldmedic_vest', name: 'Field Medic Vest', set: 'fieldmedic', slot: 'vest', rarity: 'rare', def: 9, durabilityMax: 90, weight: 1.1, value: 2050, stats: { healingPower: 0.10, mana: 12 }, recipe: { mat_alloy: 2, mat_med: 3, mat_kevlar: 2 }, bp: false },
  { id: 'armor_fieldmedic_boots', name: 'Field Medic Boots', set: 'fieldmedic', slot: 'boots', rarity: 'rare', def: 5, durabilityMax: 60, weight: 0.5, value: 1320, stats: { cooldownReduction: 0.04, moveSpeed: 0.04 }, recipe: { mat_alloy: 1, mat_med: 2, mat_fiber: 2 }, bp: false },
  // Shadowstep
  { id: 'armor_shadowstep_helmet', name: 'Shadowstep Hood', set: 'shadowstep', slot: 'helmet', rarity: 'rare', def: 5, durabilityMax: 55, weight: 0.5, value: 1330, stats: { critChance: 0.06, hp: 2 }, recipe: { mat_alloy: 2, mat_void: 1, mat_cloth: 1 }, bp: false },
  { id: 'armor_shadowstep_vest', name: 'Shadowstep Vest', set: 'shadowstep', slot: 'vest', rarity: 'rare', def: 8, durabilityMax: 85, weight: 0.9, value: 2040, stats: { critDamage: 0.15, hp: 3 }, recipe: { mat_alloy: 3, mat_void: 1, mat_kevlar: 1 }, bp: false },
  { id: 'armor_shadowstep_boots', name: 'Shadowstep Boots', set: 'shadowstep', slot: 'boots', rarity: 'rare', def: 4, durabilityMax: 55, weight: 0.4, value: 1310, stats: { moveSpeed: 0.07, dodgeCost: -0.10 }, recipe: { mat_alloy: 2, mat_void: 1, mat_fiber: 2 }, bp: false },
  // Juggernaut
  { id: 'armor_juggernaut_helmet', name: 'Juggernaut Helmet', set: 'juggernaut', slot: 'helmet', rarity: 'epic', def: 20, durabilityMax: 105, weight: 1.2, value: 3555, stats: { hp: 8 }, recipe: { mat_alloy: 3, mat_carbon: 2, mat_circuit: 1 }, bp: true },
  { id: 'armor_juggernaut_vest', name: 'Juggernaut Vest', set: 'juggernaut', slot: 'vest', rarity: 'epic', def: 32, durabilityMax: 155, weight: 2.2, value: 5445, stats: { hp: 14, knockbackResist: 0.15, moveSpeed: -0.02 }, recipe: { mat_alloy: 5, mat_carbon: 3, mat_circuit: 1 }, bp: true },
  { id: 'armor_juggernaut_boots', name: 'Juggernaut Boots', set: 'juggernaut', slot: 'boots', rarity: 'epic', def: 16, durabilityMax: 105, weight: 1.1, value: 3330, stats: { hp: 6 }, recipe: { mat_alloy: 3, mat_carbon: 2 }, bp: true },
  // Bloodforged
  { id: 'armor_bloodforged_helmet', name: 'Bloodforged Helm', set: 'bloodforged', slot: 'helmet', rarity: 'epic', def: 6, durabilityMax: 75, weight: 0.7, value: 3200, stats: { attackSpeed: 0.08, lifesteal: 0.03, hp: 3 }, recipe: { mat_carbon: 2, mat_std_parts: 2, mat_void: 1 }, bp: true },
  { id: 'armor_bloodforged_vest', name: 'Bloodforged Cuirass', set: 'bloodforged', slot: 'vest', rarity: 'epic', def: 10, durabilityMax: 105, weight: 1.3, value: 4500, stats: { weaponDamage: 0.18, lifesteal: 0.04, hp: 5 }, recipe: { mat_carbon: 3, mat_std_parts: 3, mat_void: 1 }, bp: true },
  { id: 'armor_bloodforged_boots', name: 'Bloodforged Greaves', set: 'bloodforged', slot: 'boots', rarity: 'epic', def: 5, durabilityMax: 75, weight: 0.6, value: 3150, stats: { moveSpeed: 0.05, attackSpeed: 0.06 }, recipe: { mat_carbon: 2, mat_void: 1, mat_fiber: 3 }, bp: true },
  // Nightblade
  { id: 'armor_nightblade_helmet', name: 'Nightblade Hood', set: 'nightblade', slot: 'helmet', rarity: 'epic', def: 5, durabilityMax: 70, weight: 0.5, value: 2970, stats: { critChance: 0.09 }, recipe: { mat_carbon: 2, mat_void: 1, mat_cloth: 2 }, bp: true },
  { id: 'armor_nightblade_vest', name: 'Nightblade Vest', set: 'nightblade', slot: 'vest', rarity: 'epic', def: 9, durabilityMax: 100, weight: 1.0, value: 4230, stats: { critDamage: 0.24, hp: 3 }, recipe: { mat_carbon: 3, mat_void: 1, mat_kevlar: 2 }, bp: true },
  { id: 'armor_nightblade_boots', name: 'Nightblade Boots', set: 'nightblade', slot: 'boots', rarity: 'epic', def: 4, durabilityMax: 70, weight: 0.5, value: 3123, stats: { moveSpeed: 0.10, noise: -0.20, dodgeCost: -0.12 }, recipe: { mat_carbon: 2, mat_void: 1, mat_fiber: 3 }, bp: true },
  // Lifebinder
  { id: 'armor_lifebinder_helmet', name: 'Lifebinder Circlet', set: 'lifebinder', slot: 'helmet', rarity: 'epic', def: 7, durabilityMax: 75, weight: 0.6, value: 3150, stats: { healingPower: 0.12, reviveSpeed: 0.15 }, recipe: { mat_carbon: 2, mat_med: 3, mat_void: 1 }, bp: true },
  { id: 'armor_lifebinder_vest', name: 'Lifebinder Vestments', set: 'lifebinder', slot: 'vest', rarity: 'epic', def: 11, durabilityMax: 110, weight: 1.2, value: 4450, stats: { healingPower: 0.16, mana: 15, revivedHp: 0.10 }, recipe: { mat_carbon: 3, mat_med: 4, mat_circuit: 1 }, bp: true },
  { id: 'armor_lifebinder_boots', name: 'Lifebinder Boots', set: 'lifebinder', slot: 'boots', rarity: 'epic', def: 6, durabilityMax: 75, weight: 0.6, value: 3180, stats: { cooldownReduction: 0.06, moveSpeed: 0.06 }, recipe: { mat_carbon: 2, mat_med: 2, mat_fiber: 2 }, bp: true },
  // Deadeye
  { id: 'armor_deadeye_helmet', name: 'Deadeye Visor', set: 'deadeye', slot: 'helmet', rarity: 'epic', def: 6, durabilityMax: 75, weight: 0.7, value: 3100, stats: { critChance: 0.07 }, recipe: { mat_carbon: 2, mat_alloy: 2, mat_std_parts: 1 }, bp: true },
  { id: 'armor_deadeye_vest', name: 'Deadeye Coat', set: 'deadeye', slot: 'vest', rarity: 'epic', def: 9, durabilityMax: 105, weight: 1.2, value: 4400, stats: { weaponDamage: 0.14, fireRate: 0.08 }, recipe: { mat_carbon: 3, mat_alloy: 2, mat_circuit: 1 }, bp: true },
  { id: 'armor_deadeye_boots', name: 'Deadeye Boots', set: 'deadeye', slot: 'boots', rarity: 'epic', def: 5, durabilityMax: 75, weight: 0.6, value: 3200, stats: { moveSpeed: 0.08, staminaRegen: 0.10 }, recipe: { mat_carbon: 2, mat_alloy: 1, mat_fiber: 3 }, bp: true },
  // Artificer
  { id: 'armor_artificer_helmet', name: 'Artificer Headset', set: 'artificer', slot: 'helmet', rarity: 'epic', def: 8, durabilityMax: 80, weight: 0.8, value: 3300, stats: { lootSpeed: 0.12, droneHp: 0.08 }, recipe: { mat_carbon: 2, mat_circuit: 2, mat_alloy: 1 }, bp: true },
  { id: 'armor_artificer_vest', name: 'Artificer Rig', set: 'artificer', slot: 'vest', rarity: 'epic', def: 14, durabilityMax: 115, weight: 1.5, value: 4600, stats: { droneDamage: 0.16, droneHp: 0.12 }, recipe: { mat_carbon: 3, mat_circuit: 3, mat_alloy: 1 }, bp: true },
  { id: 'armor_artificer_boots', name: 'Artificer Boots', set: 'artificer', slot: 'boots', rarity: 'epic', def: 7, durabilityMax: 80, weight: 0.7, value: 3250, stats: { moveSpeed: 0.06, staminaRegen: 0.12 }, recipe: { mat_carbon: 2, mat_circuit: 2, mat_fiber: 2 }, bp: true },
  // Titan
  { id: 'armor_titan_helmet', name: 'Titan Helmet', set: 'titan', slot: 'helmet', rarity: 'legendary', def: 26, durabilityMax: 125, weight: 1.4, value: 8280, stats: { hp: 12 }, recipe: { mat_alloy: 4, mat_carbon: 2, mat_titan: 1 }, bp: true },
  { id: 'armor_titan_vest', name: 'Titan Plate', set: 'titan', slot: 'vest', rarity: 'legendary', def: 42, durabilityMax: 185, weight: 2.6, value: 10170, stats: { hp: 20, knockbackResist: 0.20, moveSpeed: -0.03 }, recipe: { mat_alloy: 6, mat_carbon: 3, mat_titan: 1 }, bp: true },
  { id: 'armor_titan_boots', name: 'Titan Boots', set: 'titan', slot: 'boots', rarity: 'legendary', def: 20, durabilityMax: 125, weight: 1.3, value: 8280, stats: { hp: 8 }, recipe: { mat_alloy: 4, mat_carbon: 2, mat_titan: 1 }, bp: true },
  // Archmage
  { id: 'armor_archmage_helmet', name: 'Archmage Crown', set: 'archmage', slot: 'helmet', rarity: 'legendary', def: 6, durabilityMax: 90, weight: 0.8, value: 7800, stats: { mana: 26, cooldownReduction: 0.06 }, recipe: { mat_alloy: 3, mat_crystal: 3, mat_relic: 1 }, bp: true },
  { id: 'armor_archmage_vest', name: 'Archmage Robe', set: 'archmage', slot: 'vest', rarity: 'legendary', def: 10, durabilityMax: 135, weight: 1.3, value: 9800, stats: { spellDamage: 0.22, manaRegen: 0.10 }, recipe: { mat_alloy: 4, mat_crystal: 4, mat_rune_stone: 2, mat_relic: 1 }, bp: true },
  { id: 'armor_archmage_boots', name: 'Archmage Boots', set: 'archmage', slot: 'boots', rarity: 'legendary', def: 5, durabilityMax: 90, weight: 0.7, value: 7600, stats: { manaRegen: 0.25, cooldownReduction: 0.06, moveSpeed: 0.04 }, recipe: { mat_alloy: 3, mat_crystal: 2, mat_rune_stone: 2, mat_relic: 1 }, bp: true },
  // Phase-Weave (drop only)
  { id: 'armor_phaseweave_helmet', name: 'Phase-Weave Hood', set: 'phaseweave', slot: 'helmet', rarity: 'special', def: 6, durabilityMax: 110, weight: 0.6, value: 15255, stats: { critChance: 0.10, spellDamage: 0.10, hp: 3 }, recipe: null, bp: false, dropOnly: true },
  { id: 'armor_phaseweave_vest', name: 'Phase-Weave Vest', set: 'phaseweave', slot: 'vest', rarity: 'special', def: 10, durabilityMax: 150, weight: 1.0, value: 15255, stats: { critDamage: 0.25, cooldownReduction: 0.06, hp: 4 }, recipe: null, bp: false, dropOnly: true },
  { id: 'armor_phaseweave_boots', name: 'Phase-Weave Boots', set: 'phaseweave', slot: 'boots', rarity: 'special', def: 5, durabilityMax: 110, weight: 0.5, value: 15255, stats: { moveSpeed: 0.14, dodgeCost: -0.15 }, recipe: null, bp: false, dropOnly: true },
];

export const GEM_TYPES = {
  ruby: {
    id: 'ruby', name: 'Ruby',
    flawed: { weaponDamage: 0.03 },
    fine: { weaponDamage: 0.06 },
    perfect: { weaponDamage: 0.10 },
    craft: { mat_rune_stone: 1, mat_std_parts: 1, mat_scrap: 2 },
  },
  sapphire: {
    id: 'sapphire', name: 'Sapphire',
    flawed: { mana: 6, cooldownReduction: 0.02 },
    fine: { mana: 12, cooldownReduction: 0.04 },
    perfect: { mana: 20, cooldownReduction: 0.06 },
    craft: { mat_rune_stone: 1, mat_crystal: 2 },
  },
  amethyst: {
    id: 'amethyst', name: 'Amethyst',
    flawed: { spellDamage: 0.04 },
    fine: { spellDamage: 0.08 },
    perfect: { spellDamage: 0.12 },
    craft: { mat_rune_stone: 1, mat_crystal: 1, mat_circuit: 1 },
  },
  onyx: {
    id: 'onyx', name: 'Onyx',
    flawed: { critChance: 0.02, critDamage: 0.04 },
    fine: { critChance: 0.03, critDamage: 0.07 },
    perfect: { critChance: 0.05, critDamage: 0.12 },
    craft: { mat_rune_stone: 1, mat_carbon: 1 },
  },
  emerald: {
    id: 'emerald', name: 'Emerald',
    flawed: { moveSpeed: 0.02, staminaRegen: 0.04 },
    fine: { moveSpeed: 0.03, staminaRegen: 0.07 },
    perfect: { moveSpeed: 0.05, staminaRegen: 0.10 },
    craft: { mat_rune_stone: 1, mat_fiber: 3 },
  },
  topaz: {
    id: 'topaz', name: 'Topaz',
    flawed: { def: 4, hp: 3 },
    fine: { def: 8, hp: 6 },
    perfect: { def: 12, hp: 10 },
    craft: { mat_rune_stone: 1, mat_kevlar: 2 },
  },
};

export const GEM_TIERS = {
  flawed: { id: 'flawed', label: 'Flawed', rarity: 'uncommon', weight: 0.1, value: 450, stack: 20 },
  fine: { id: 'fine', label: 'Fine', rarity: 'rare', weight: 0.1, value: 1800, stack: 20 },
  perfect: { id: 'perfect', label: 'Perfect', rarity: 'epic', weight: 0.2, value: 6000, stack: 10 },
};

export const REPAIR_COSTS = {
  common: { mat: 'mat_scrap', units: 3 },
  uncommon: { mat: 'mat_scrap', units: 5 },
  rare: { mat: 'mat_alloy', units: 2 },
  epic: { mat: 'mat_alloy', units: 3 },
  legendary: { mat: 'mat_carbon', units: 2 },
  special: { mat: 'mat_void', units: 2 },
};

/** Credit refund table for legacy shield / cell migration (v4 → v5). */
export const SHIELD_REFUND = {
  shield_core_0: 324, shield_core_1: 981, shield_core_2: 3366, shield_core_3: 6831,
  shield_core_4: 14751, shield_regen_0: 3015, shield_regen_1: 6480, shield_reactive_0: 2646,
  shield_reactive_1: 5742, shield_aegis_0: 5445, shield_aegis_1: 16785, shield_phase: 25178,
  c_cell_s: 266, c_cell_l: 1935,
};

/** Blueprint recipe id remaps for save migration. */
export const SHIELD_BP_MAP = {
  r_shield_core_3: ['r_armor_juggernaut_helmet', 'r_armor_juggernaut_vest', 'r_armor_juggernaut_boots'],
  r_shield_regen_1: ['r_armor_nightblade_helmet', 'r_armor_nightblade_vest', 'r_armor_nightblade_boots'],
  r_shield_reactive_1: ['r_armor_nightblade_helmet', 'r_armor_nightblade_vest', 'r_armor_nightblade_boots'],
  r_shield_aegis_0: [
    'r_armor_juggernaut_helmet', 'r_armor_juggernaut_vest', 'r_armor_juggernaut_boots',
    'r_armor_nightblade_helmet', 'r_armor_nightblade_vest', 'r_armor_nightblade_boots',
  ],
  r_shield_core_4: ['r_armor_titan_helmet', 'r_armor_titan_vest', 'r_armor_titan_boots'],
  r_shield_aegis_1: ['r_armor_archmage_helmet', 'r_armor_archmage_vest', 'r_armor_archmage_boots'],
};

/** Sets available in loot pools by rarity. */
export const LOOT_SETS_BY_RARITY = {
  common: ['scrap'],
  uncommon: ['ironclad', 'pathfinder', 'scavenger'],
  rare: ['ravager', 'arcanist', 'fieldmedic', 'shadowstep'],
  epic: ['juggernaut', 'bloodforged', 'nightblade', 'lifebinder', 'deadeye', 'artificer'],
  legendary: ['titan', 'archmage'],
  special: ['phaseweave'],
};

export function socketsForRarity(rarity) {
  return SOCKETS_BY_RARITY[rarity] ?? 0;
}

export function pieceById(id) {
  return ARMOR_PIECES.find((p) => p.id === id) || null;
}

export function piecesOfSet(setId) {
  return ARMOR_PIECES.filter((p) => p.set === setId);
}

export function setOfPiece(pieceOrId) {
  const id = typeof pieceOrId === 'string' ? pieceOrId : pieceOrId?.id;
  const piece = pieceById(id);
  return piece ? ARMOR_SETS[piece.set] : null;
}

export function gemId(type, tier) {
  return `gem_${type}_${tier}`;
}

export function allGemIds() {
  const out = [];
  for (const t of Object.keys(GEM_TYPES)) {
    for (const tier of Object.keys(GEM_TIERS)) out.push(gemId(t, tier));
  }
  return out;
}

export function gemStats(id) {
  const m = /^gem_(\w+)_(\w+)$/.exec(id || '');
  if (!m) return null;
  const type = GEM_TYPES[m[1]];
  if (!type) return null;
  return type[m[2]] || null;
}

export function emptySockets(rarity) {
  const n = socketsForRarity(rarity);
  return Array.from({ length: n }, () => null);
}

export function isArmorBroken(item, def) {
  if (!item || !def || def.type !== 'armor') return false;
  const max = def.durabilityMax || 1;
  const cur = item.durability != null ? item.durability : max;
  return cur <= 0;
}

export function normalizeArmorInstance(item, def) {
  if (!item || !def || def.type !== 'armor') return item;
  const max = def.durabilityMax || 40;
  if (item.durability == null || item.durability > max) item.durability = max;
  if (item.durability < 0) item.durability = 0;
  const n = socketsForRarity(def.tier || def.rarity || 'common');
  const raw = Array.isArray(item.sockets) ? item.sockets : [];
  item.sockets = Array.from({ length: n }, (_, i) => {
    const g = raw[i];
    return g && typeof g === 'string' ? g : null;
  });
  return item;
}

/** Class filter display name for UI. */
export function classDisplayName(cls) {
  return ARMOR_CLASSES[cls]?.name || cls || '';
}
