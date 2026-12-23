// @ts-check
// Skill tree data layer: 5 radial branches, 79 stats, actives, keystones, slot unlocks.
// Node positions and links come from skillTreeLayout.json so the editor can re-place
// without rewriting unlock logic. A node can be bought when any connected neighbor is active.

import { RULES } from './rules.js';
import layout from './skillTreeLayout.json' with { type: 'json' };

/** Bump when node IDs / layout change enough that old unlocks must be refunded. */
export const SKILL_TREE_VER = 3;

export const BRANCHES = {
  combat: { name: 'Combat & Gunplay', color: '#ff8b5a', angle: -90 },
  arcane: { name: 'Arcane & Magic', color: '#b58cff', angle: -18 },
  surv: { name: 'Survivability & Armor', color: '#6be0a0', angle: 54 },
  mobility: { name: 'Mobility & Stealth', color: '#6bc5ff', angle: 126 },
  tech: { name: 'Tech, Drones & Scavenging', color: '#ffd35a', angle: 198 },
};

const BRANCH_FROM_LAYOUT = {
  'Combat & Gunplay': 'combat',
  'Arcane & Magic': 'arcane',
  'Survivability & Shields': 'surv',
  'Survivability & Armor': 'surv',
  'Mobility & Stealth': 'mobility',
  'Tech, Drones & Scavenging': 'tech',
  Core: null,
};

/**
 * Stat keys and display.
 * `pct` = percentage, `mul` = crit-style × addition, `pts` = percentage-point addition,
 * `unit` = flat suffix (s, HP, rds). `per` is the per-node Stat value.
 */
export const STAT_INFO = {
  // Combat
  dmg: { name: 'Weapon damage', short: 'Damage', pct: true, per: 0.025, layout: 'Weapon damage' },
  reload: { name: 'Reload time', short: 'Reload', pct: true, per: -0.04, layout: 'Reload time' },
  spread: { name: 'Weapon spread', short: 'Spread', pct: true, per: -0.04, layout: 'Weapon spread' },
  crit: { name: 'Crit chance', short: 'Crit', pct: true, per: 0.025, layout: 'Crit chance' },
  critDmg: { name: 'Crit damage', short: 'Crit dmg', mul: true, per: 0.05, layout: 'Crit damage' },
  melee: { name: 'Melee damage', short: 'Melee', pct: true, per: 0.04, layout: 'Melee (crowbar) damage' },
  meleeSpeed: { name: 'Melee swing speed', short: 'Melee spd', pct: true, per: -0.04, layout: 'Melee swing speed' },
  fireRate: { name: 'Fire rate', short: 'Fire rate', pct: true, per: 0.025, layout: 'Fire rate' },
  recoil: { name: 'Recoil', short: 'Recoil', pct: true, per: -0.04, layout: 'Recoil' },
  magSize: { name: 'Magazine size', short: 'Mag size', unit: 'rds', per: 1, layout: 'Magazine size' },
  gunNoise: { name: 'Gunshot noise', short: 'Gun noise', pct: true, per: -0.04, layout: 'Gunshot noise' },
  armorPierce: { name: 'Armor pierce', short: 'Armor pierce', pct: true, per: 0.03, layout: 'Armor pierce' },
  gunRange: { name: 'Weapon range', short: 'Range', pct: true, per: 0.03, layout: 'Weapon range' },
  projSpeed: { name: 'Projectile speed', short: 'Proj speed', pct: true, per: 0.04, layout: 'Projectile speed' },
  knockback: { name: 'Knockback dealt', short: 'Knockback', pct: true, per: 0.05, layout: 'Knockback dealt' },
  chargeTime: { name: 'Charge / spin-up time', short: 'Charge', pct: true, per: -0.05, layout: 'Charge / spin-up time' },
  breach: { name: 'Breaching speed', short: 'Breach', pct: true, per: 0.06, layout: 'Breaching speed (jammed doors)' },
  breachNoise: { name: 'Breaching noise', short: 'Breach noise', pct: true, per: -0.06, layout: 'Breaching noise' },
  // Arcane
  mana: { name: 'Max mana', short: 'Mana', per: 6, layout: 'Max mana' },
  manaRegen: { name: 'Mana regen', short: 'Mana regen', pct: true, per: 0.05, layout: 'Mana regen' },
  cast: { name: 'Cast time', short: 'Cast time', pct: true, per: -0.04, layout: 'Cast time' },
  spell: { name: 'Spell damage', short: 'Spell dmg', pct: true, per: 0.025, layout: 'Spell damage' },
  cooldown: { name: 'Spell cooldown', short: 'Cooldown', pct: true, per: -0.04, layout: 'Spell cooldown' },
  magicNoise: { name: 'Casting noise', short: 'Cast noise', pct: true, per: -0.04, layout: 'Casting noise' },
  spellCost: { name: 'Spell mana cost', short: 'Spell cost', pct: true, per: -0.04, layout: 'Spell mana cost' },
  spellRange: { name: 'Spell range', short: 'Spell range', pct: true, per: 0.04, layout: 'Spell range' },
  spellDuration: { name: 'Spell duration', short: 'Spell dur', pct: true, per: 0.04, layout: 'Spell effect duration' },
  spellAoe: { name: 'Spell AoE radius', short: 'Spell AoE', pct: true, per: 0.04, layout: 'Spell AoE radius' },
  castMove: { name: 'Move speed while casting', short: 'Cast move', pts: true, per: 0.05, layout: 'Move speed while casting' },
  // Survivability
  hp: { name: 'Max health', short: 'Max HP', unit: 'HP', per: 4, layout: 'Max health' },
  def: { name: 'Defense', short: 'DEF', per: 6, layout: 'Shield capacity' },
  armorDurability: { name: 'Armor Durability', short: 'Armor dur', pct: true, per: 0.08, layout: 'Shield regen rate (Regen family)' },
  armorWear: { name: 'Armor Wear', short: 'Armor wear', pct: true, per: -0.08, layout: 'Shield regen delay (Regen family)' },
  fortifiedDef: { name: 'Fortified Plating', short: 'Fortify DEF', per: 5, layout: 'Aegis damage reduction' },
  breakShock: { name: 'Reactive Plating', short: 'Break shock', pct: true, per: 0.06, layout: 'Reactive break shockwave' },
  phaseStep: { name: 'Phase Weave', short: 'Phase step', unit: 's', per: 0.1, layout: 'Phase break effect' },
  repairCost: { name: 'Field Repair', short: 'Repair cost', pct: true, per: -0.10, layout: 'Shield Cell refill' },
  healRecv: { name: 'Healing received', short: 'Heal recv', pct: true, per: 0.04, layout: 'Healing received' },
  healUse: { name: 'Consumable / heal use speed', short: 'Heal use', pct: true, per: -0.05, layout: 'Consumable / heal use speed' },
  bleedOut: { name: 'Downed bleed-out time', short: 'Bleed-out', unit: 's', per: 3, layout: 'Downed bleed-out time' },
  reviveSpeed: { name: 'Revive speed', short: 'Revive spd', pct: true, per: -0.06, layout: 'Revive speed' },
  reviveHp: { name: 'Revived health', short: 'Revive HP', pts: true, per: 0.05, layout: 'Revived health' },
  hazardDmg: { name: 'Hazard damage taken', short: 'Hazard dmg', pct: true, per: -0.05, layout: 'Miasma / hazard damage taken' },
  // Mobility
  speed: { name: 'Move speed', short: 'Move speed', pct: true, per: 0.015, layout: 'Move speed' },
  stamina: { name: 'Max stamina', short: 'Stamina', per: 4, layout: 'Max stamina' },
  staminaRegen: { name: 'Stamina regen', short: 'Stamina regen', pct: true, per: 0.05, layout: 'Stamina regen' },
  staminaDelay: { name: 'Stamina regen delay', short: 'Stamina delay', unit: 's', per: -0.05, layout: 'Stamina regen delay' },
  sprintDrain: { name: 'Sprint stamina drain', short: 'Sprint drain', pct: true, per: -0.04, layout: 'Sprint stamina drain' },
  dodgeCost: { name: 'Dodge stamina cost', short: 'Dodge cost', pct: true, per: -0.04, layout: 'Dodge stamina cost' },
  dodgeDist: { name: 'Dodge distance', short: 'Dodge dist', pct: true, per: 0.03, layout: 'Dodge distance' },
  dodgeInvuln: { name: 'Dodge invulnerability', short: 'Dodge i-frames', unit: 's', per: 0.03, layout: 'Dodge invulnerability' },
  sprintNoise: { name: 'Sprint noise', short: 'Sprint noise', pct: true, per: -0.06, layout: 'Sprint noise' },
  walkNoise: { name: 'Footstep noise', short: 'Walk noise', pct: true, per: -0.05, layout: 'Footstep (walk) noise' },
  dodgeNoise: { name: 'Dodge noise', short: 'Dodge noise', pct: true, per: -0.06, layout: 'Dodge noise' },
  overweight: { name: 'Overweight penalty', short: 'Overweight', pct: true, per: -0.05, layout: 'Overweight penalty' },
  // Tech
  weight: { name: 'Carry weight', short: 'Carry weight', per: 2, layout: 'Carry weight' },
  slots: { name: 'Bag slots', short: 'Bag slots', per: 1, layout: 'Bag slots' },
  ammoWeight: { name: 'Ammo weight', short: 'Ammo weight', pct: true, per: -0.05, layout: 'Ammo weight' },
  luck: { name: 'Loot quality', short: 'Luck', pct: true, per: 0.03, layout: 'Loot quality (luck)' },
  credits: { name: 'Credits found', short: 'Credits', pct: true, per: 0.03, layout: 'Credits found' },
  materials: { name: 'Materials found', short: 'Materials', pct: true, per: 0.03, layout: 'Materials found' },
  containerTime: { name: 'Container open time', short: 'Loot time', pct: true, per: -0.06, layout: 'Container open time' },
  vision: { name: 'Vision range', short: 'Vision', pct: true, per: 0.02, layout: 'Vision range' },
  light: { name: 'Light radius', short: 'Light', pct: true, per: 0.04, layout: 'Light radius' },
  xp: { name: 'XP gain', short: 'XP', pct: true, per: 0.05, layout: 'XP gain' },
  extractTimer: { name: 'Waypoint extraction timer', short: 'Extract timer', pct: true, per: -0.03, layout: 'Waypoint extraction timer' },
  hatchTime: { name: 'Hatch open time', short: 'Hatch time', unit: 's', per: 2, layout: 'Hatch open time' },
  extractNoise: { name: 'Extraction noise', short: 'Extract noise', pct: true, per: -0.06, layout: 'Extraction noise' },
  sellPrice: { name: 'Trader sell price', short: 'Sell price', pts: true, per: 0.02, layout: 'Trader sell price' },
  offering: { name: 'Offering Altar reward', short: 'Offering', pct: true, per: 0.04, layout: 'Offering Altar reward' },
  droneHp: { name: 'Drone max HP', short: 'Drone HP', pct: true, per: 0.05, layout: 'Drone max HP' },
  droneRepair: { name: 'Drone repair rate', short: 'Drone repair', pct: true, per: 0.08, layout: 'Drone repair rate' },
  droneSpeed: { name: 'Drone move speed', short: 'Drone speed', pct: true, per: 0.05, layout: 'Drone move / follow speed' },
  droneCd: { name: 'Drone module cooldown', short: 'Drone CD', pct: true, per: -0.04, layout: 'Drone module cooldown' },
  droneRange: { name: 'Drone module range', short: 'Drone range', pct: true, per: 0.05, layout: 'Drone module range' },
  turretDmg: { name: 'Turret Module damage', short: 'Turret dmg', pct: true, per: 0.05, layout: 'Turret Module damage' },
  turretAmmo: { name: 'Turret ammo capacity', short: 'Turret ammo', pct: true, per: 0.10, layout: 'Turret ammo capacity' },
  droneEff: { name: 'Medic / Bulwark efficiency', short: 'Drone eff', pct: true, per: 0.05, layout: 'Medic / Shield Relay efficiency' },
  collectorSlots: { name: 'Collector storage', short: 'Collector', per: 1, layout: 'Collector storage' },
};

const LAYOUT_TO_KEY = {};
for (const [key, info] of Object.entries(STAT_INFO)) LAYOUT_TO_KEY[info.layout] = key;

/**
 * Full-tree totals from the pre–Round 5 tree (36 nodes + core).
 * Kept for migration reports / tests.
 */
export const LEGACY_FULL_TOTALS = {
  speed: 0.22,
  stamina: 40,
  staminaRegen: 0.45,
  dodgeCost: -0.5,
  dodgeDist: 0.15,
  sprintNoise: -0.6,
  dmg: 0.37,
  reload: -0.2,
  spread: -0.25,
  crit: 0.18,
  hp: 40,
  shield: 0.2,
  melee: 0.35,
  mana: 92,
  manaRegen: 0.5,
  cast: -0.25,
  spell: 0.29,
  cooldown: -0.37,
  magicNoise: -0.3,
  weight: 24,
  slots: 3,
  luck: 0.46,
  lockpick: 0.75,
  credits: 0.15,
  materials: 0.2,
  vision: 0.12,
  light: 0.25,
  breach: 0.4,
};

export const ACTIVES = {
  combat_active_point_blank_blast: {
    id: 'combat_active_point_blank_blast', name: 'Point-Blank Blast', branch: 'combat',
    cooldown: 30, mana: 0,
    effect: 'Fire a short-range concussive shockwave cone in your aim direction that knocks enemies back, cancels their attack windups, and stuns them for 1.5s.',
  },
  combat_active_breach_charge: {
    id: 'combat_active_breach_charge', name: 'Breach Charge', branch: 'combat',
    cooldown: 60, mana: 0,
    effect: 'Instantly force open the jammed door or sealed cache you are facing. 1.5× breach noise.',
  },
  arcane_active_phase_blink: {
    id: 'arcane_active_phase_blink', name: 'Phase Blink', branch: 'arcane',
    cooldown: 25, mana: 15,
    effect: 'Teleport 120 px in your aim direction, crossing hazards and enemies, and leave an arcane burst that slows enemies where you blinked from.',
  },
  arcane_active_gravity_well: {
    id: 'arcane_active_gravity_well', name: 'Gravity Well', branch: 'arcane',
    cooldown: 35, mana: 20,
    effect: 'Lob a void orb that pulls nearby enemies inward and slows them by 40% for 2.5s, setting up spells or explosives.',
  },
  surv_active_fortify: {
    id: 'surv_active_fortify', name: 'Fortify', branch: 'surv',
    cooldown: 45, mana: 0,
    effect: 'For 5s, take 45% less damage and gain immunity to knockback, hazards and status effects, while moving 15% slower.',
  },
  surv_active_kinetic_pulse: {
    id: 'surv_active_kinetic_pulse', name: 'Kinetic Barrier', branch: 'surv',
    cooldown: 40, mana: 0,
    effect: 'Release a shockwave around yourself that shoves enemies back, wipes incoming enemy projectiles in the blast, and grants +30 DEF for 5s.',
  },
  mobility_active_holo_decoy: {
    id: 'mobility_active_holo_decoy', name: 'Holo Decoy', branch: 'mobility',
    cooldown: 35, mana: 0,
    effect: 'Send a holographic decoy running forward for 5s to pull enemy aggro and gunfire away from you.',
  },
  mobility_active_burst_sprint: {
    id: 'mobility_active_burst_sprint', name: 'Burst Sprint', branch: 'mobility',
    cooldown: 30, mana: 0,
    effect: '+20% move speed and free sprinting for 4s.',
  },
  tech_active_emp_pulse: {
    id: 'tech_active_emp_pulse', name: 'Armor Shred Pulse', branch: 'tech',
    cooldown: 40, mana: 0,
    effect: 'Release a 160 px electromagnetic blast that stuns machine enemies and turrets for 3s, disables traps, and strips 50% of enemy DEF within range for 6s.',
  },
  tech_active_tactical_scan: {
    id: 'tech_active_tactical_scan', name: 'Tactical Scan', branch: 'tech',
    cooldown: 45, mana: 0,
    effect: 'Send out a 260 px radar pulse that reveals enemies, traps and containers through walls for 6s.',
  },
};

export const KEYSTONES = {
  combat_keystone_adrenaline_reload: {
    id: 'combat_keystone_adrenaline_reload', name: 'Adrenaline Reload', branch: 'combat',
    cooldown: 12, mana: 0,
    effect: 'Kills refill 15% of your current magazine from reserves.',
  },
  combat_keystone_executioner: {
    id: 'combat_keystone_executioner', name: 'Executioner', branch: 'combat',
    cooldown: 0, mana: 0,
    effect: '+8% weapon and crowbar damage vs enemies below 25% HP.',
  },
  combat_keystone_heavy_hitter: {
    id: 'combat_keystone_heavy_hitter', name: 'Heavy Hitter', branch: 'combat',
    cooldown: 0, mana: 0,
    effect: 'Crowbar swings give +25% breach progress and +15% knockback.',
  },
  arcane_keystone_arcane_overflow: {
    id: 'arcane_keystone_arcane_overflow', name: 'Arcane Overflow', branch: 'arcane',
    cooldown: 6, mana: 0,
    effect: "Spell kills refund 10% of the spell's mana cost and trim 0.5s off the remaining cooldowns of all spells currently on cooldown.",
  },
  arcane_keystone_mana_shield: {
    id: 'arcane_keystone_mana_shield', name: 'Mana Shield', branch: 'arcane',
    cooldown: 0, mana: 0,
    effect: 'Above 40% mana, 8% of damage after armor DR is paid from mana instead, at 1.5 mana per 1 damage.',
  },
  arcane_keystone_siphon_mind: {
    id: 'arcane_keystone_siphon_mind', name: 'Siphon Mind', branch: 'arcane',
    cooldown: 0, mana: 0,
    effect: 'Spell hits restore 0.5 mana. Max 2.5 mana/s.',
  },
  surv_keystone_second_wind: {
    id: 'surv_keystone_second_wind', name: 'Second Wind', branch: 'surv',
    cooldown: 0, mana: 0,
    effect: 'The first time per raid you drop below 25% HP, heal 10 HP over 4s and gain +8% move speed for 2.5s.',
  },
  surv_keystone_shield_siphon: {
    id: 'surv_keystone_shield_siphon', name: 'Armor Siphon', branch: 'surv',
    cooldown: 5, mana: 0,
    effect: 'Kills grant +10 temporary DEF for 4s (5s cooldown).',
  },
  surv_keystone_last_stand: {
    id: 'surv_keystone_last_stand', name: 'Last Stand', branch: 'surv',
    cooldown: 0, mana: 0,
    effect: 'The first lethal hit per raid leaves you at 1 HP with 0.75s of brief damage immunity.',
  },
  mobility_keystone_shadow_step: {
    id: 'mobility_keystone_shadow_step', name: 'Shadow Step', branch: 'mobility',
    cooldown: 14, mana: 0,
    effect: 'Dodging cuts footstep and sprint noise by 60% for 2s.',
  },
  mobility_keystone_light_pack: {
    id: 'mobility_keystone_light_pack', name: 'Light Pack', branch: 'mobility',
    cooldown: 0, mana: 0,
    effect: 'Overweight speed and stamina penalties are 15% weaker.',
  },
  mobility_keystone_escape_artist: {
    id: 'mobility_keystone_escape_artist', name: 'Escape Artist', branch: 'mobility',
    cooldown: 0, mana: 0,
    effect: '+5% move speed and −10% damage taken near an active extraction Waypoint or hatch.',
  },
  tech_keystone_careful_hands: {
    id: 'tech_keystone_careful_hands', name: 'Careful Hands', branch: 'tech',
    cooldown: 0, mana: 0,
    effect: 'Opening containers is 50% quieter, and breach / keyed caches have a 5% chance for +1 bonus material.',
  },
  tech_keystone_salvage_protocol: {
    id: 'tech_keystone_salvage_protocol', name: 'Salvage Protocol', branch: 'tech',
    cooldown: 0, mana: 0,
    effect: 'Once per raid, if your drone is destroyed, it returns to your bag at 10% HP.',
  },
  tech_keystone_scavenger_s_eye: {
    id: 'tech_keystone_scavenger_s_eye', name: "Scavenger's Eye", branch: 'tech',
    cooldown: 0, mana: 0,
    effect: 'Unopened containers and ground loot within 90 px show a subtle outline through walls.',
  },
};

export const SLOT_NODES = {
  slot_2: { requireSpent: 15, slots: 2 },
  slot_3: { requireSpent: 35, slots: 3 },
};

export const NODES = {};
export const EDGES = [];

function defaultCost(type) {
  if (type === 'Core') return 0;
  if (type === 'Stat') return 1;
  if (type === 'Slot') return 3;
  return 2; // Active / Keystone
}

for (const row of layout.nodes) {
  const [id, name, type, branchName, tier, cost, effect, x, y, statName, rank] = row;
  const branch = Object.prototype.hasOwnProperty.call(BRANCH_FROM_LAYOUT, branchName)
    ? BRANCH_FROM_LAYOUT[branchName]
    : (BRANCHES[branchName] ? branchName : null);
  const node = {
    id,
    name,
    short: name,
    type,
    branch,
    tier,
    cost: cost != null ? cost : defaultCost(type),
    desc: effect || '',
    effect: effect || '',
    x,
    y,
    rank: rank || '',
    stats: {},
    key: type === 'Keystone' || type === 'Active',
  };
  if (type === 'Stat') {
    const statKey = LAYOUT_TO_KEY[statName];
    if (!statKey) throw new Error(`Unknown layout stat "${statName}" on ${id}`);
    node.stat = statKey;
    node.statName = statName;
    node.stats = { [statKey]: STAT_INFO[statKey].per };
    node.short = STAT_INFO[statKey].short;
  } else if (type === 'Active' || type === 'Keystone' || type === 'Slot') {
    node.abilityId = id;
    if (type === 'Slot' && SLOT_NODES[id]) {
      const req = SLOT_NODES[id].requireSpent;
      node.requireSpent = req;
      const syncText = (t) => String(t || '').replace(/\b\d+\s+pts are spent\b/, `${req} pts are spent`);
      node.desc = syncText(node.desc);
      node.effect = syncText(node.effect);
    }
  }
  NODES[id] = node;
}

for (const [a, b] of layout.links) {
  if (a === b) continue;
  if (!NODES[a] || !NODES[b]) continue;
  EDGES.push([a, b]);
}

/** Keep node IDs; rewrite display names/effects after layout load. */
const ARMOR_NODE_COPY = {
  surv_shield_capacity_1: { name: 'Defense 1/4', effect: '+6 DEF per node · max +24 DEF · Skill-tree defense stacks with every armor class' },
  surv_shield_capacity_2: { name: 'Defense 2/4', effect: '+6 DEF per node · max +24 DEF · Skill-tree defense stacks with every armor class' },
  surv_shield_capacity_3: { name: 'Defense 3/4', effect: '+6 DEF per node · max +24 DEF · Skill-tree defense stacks with every armor class' },
  surv_shield_capacity_4: { name: 'Defense 4/4', effect: '+6 DEF per node · max +24 DEF · Skill-tree defense stacks with every armor class' },
  surv_shield_regen_rate_regen_family_1: { name: 'Armor Durability 1/3', effect: '+8% max durability on all armor per node · max +24%' },
  surv_shield_regen_rate_regen_family_2: { name: 'Armor Durability 2/3', effect: '+8% max durability on all armor per node · max +24%' },
  surv_shield_regen_rate_regen_family_3: { name: 'Armor Durability 3/3', effect: '+8% max durability on all armor per node · max +24%' },
  surv_shield_regen_delay_regen_family_1: { name: 'Armor Wear 1/3', effect: '−8% durability wear per node · max −24%' },
  surv_shield_regen_delay_regen_family_2: { name: 'Armor Wear 2/3', effect: '−8% durability wear per node · max −24%' },
  surv_shield_regen_delay_regen_family_3: { name: 'Armor Wear 3/3', effect: '−8% durability wear per node · max −24%' },
  surv_aegis_damage_reduction_1: { name: 'Fortified Plating 1/2', effect: '+5 DEF per node · max +10 DEF' },
  surv_aegis_damage_reduction_2: { name: 'Fortified Plating 2/2', effect: '+5 DEF per node · max +10 DEF' },
  surv_shield_cell_refill_1: { name: 'Field Repair 1/3', effect: '−10% Stash repair materials per node · max −30%' },
  surv_shield_cell_refill_2: { name: 'Field Repair 2/3', effect: '−10% Stash repair materials per node · max −30%' },
  surv_shield_cell_refill_3: { name: 'Field Repair 3/3', effect: '−10% Stash repair materials per node · max −30%' },
  surv_reactive_break_shockwave_1: { name: 'Reactive Plating 1/3', effect: '+6% knockback per node on a 60px pulse when a piece breaks' },
  surv_reactive_break_shockwave_2: { name: 'Reactive Plating 2/3', effect: '+6% knockback per node on a 60px pulse when a piece breaks' },
  surv_reactive_break_shockwave_3: { name: 'Reactive Plating 3/3', effect: '+6% knockback per node on a 60px pulse when a piece breaks' },
  surv_phase_break_effect_1: { name: 'Phase Weave 1/2', effect: '+0.1s Phase-Weave Phase Step invulnerability per node' },
  surv_phase_break_effect_2: { name: 'Phase Weave 2/2', effect: '+0.1s Phase-Weave Phase Step invulnerability per node' },
  tech_medic_shield_relay_efficiency_1: { name: 'Medic / Bulwark efficiency 1/3', effect: '+5% Medic heal and +2 Bulwark DEF per node' },
  tech_medic_shield_relay_efficiency_2: { name: 'Medic / Bulwark efficiency 2/3', effect: '+5% Medic heal and +2 Bulwark DEF per node' },
  tech_medic_shield_relay_efficiency_3: { name: 'Medic / Bulwark efficiency 3/3', effect: '+5% Medic heal and +2 Bulwark DEF per node' },
  surv_active_kinetic_pulse: { name: 'Kinetic Barrier', effect: ACTIVES.surv_active_kinetic_pulse.effect },
  tech_active_emp_pulse: { name: 'Armor Shred Pulse', effect: ACTIVES.tech_active_emp_pulse.effect },
  surv_keystone_shield_siphon: { name: 'Armor Siphon', effect: KEYSTONES.surv_keystone_shield_siphon.effect },
  arcane_keystone_mana_shield: { name: 'Mana Shield', effect: KEYSTONES.arcane_keystone_mana_shield.effect },
};
for (const [id, copy] of Object.entries(ARMOR_NODE_COPY)) {
  const n = NODES[id];
  if (!n) continue;
  if (copy.name) { n.name = copy.name; n.short = copy.name; }
  if (copy.effect) { n.effect = copy.effect; n.desc = copy.effect; }
}

export const NEIGHBORS = {};
for (const [a, b] of EDGES) {
  (NEIGHBORS[a] ||= new Set()).add(b);
  (NEIGHBORS[b] ||= new Set()).add(a);
}

export function nodeCost(node) {
  if (node == null) return 0;
  const n = typeof node === 'string' ? NODES[node] : node;
  if (!n) return 0;
  if (n.cost != null) return n.cost;
  return defaultCost(n.type);
}

export function spentPoints(active) {
  let sum = 0;
  for (const id of active || []) {
    if (id === 'core') continue;
    sum += nodeCost(id);
  }
  return sum;
}

export function canUnlock(id, active, opts) {
  if (!id || !NODES[id] || (active || []).includes(id)) return false;
  let linked = false;
  for (const n of NEIGHBORS[id] || []) {
    if ((active || []).includes(n)) { linked = true; break; }
  }
  if (!linked) return false;
  const node = NODES[id];
  if (node.type === 'Slot' || node.requireSpent != null) {
    const need = node.requireSpent ?? SLOT_NODES[id]?.requireSpent ?? 0;
    const spent = opts?.spent != null ? opts.spent : spentPoints(active);
    if (spent < need) return false;
  }
  return true;
}

export function sumStats(active) {
  const out = {};
  for (const id of active || []) {
    const n = NODES[id];
    if (!n || n.type !== 'Stat') continue;
    for (const [k, v] of Object.entries(n.stats || {})) out[k] = (out[k] || 0) + v;
  }
  return out;
}

/** Stats plus unlocked actives, keystones, and slot count. */
export function sumAllEffects(active) {
  const stats = sumStats(active);
  const abilities = [];
  const keystones = [];
  const slots = [];
  for (const id of active || []) {
    const n = NODES[id];
    if (!n) continue;
    if (n.type === 'Active') abilities.push(id);
    else if (n.type === 'Keystone') keystones.push(id);
    else if (n.type === 'Slot') slots.push(id);
  }
  return { stats, abilities, keystones, slots, activeSlots: activeAbilitySlots(active) };
}

export function allNodeIds() {
  return Object.keys(NODES);
}

export function fullTreeTotals() {
  return sumStats(allNodeIds());
}

function formatStatValue(k, v) {
  const info = STAT_INFO[k] || { name: k };
  const sign = v > 0 ? '+' : '';
  if (info.mul) return `${sign}${v}× ${info.name}`;
  if (info.pct) {
    const pct = Math.round(v * 1000) / 10;
    const shown = Number.isInteger(pct) ? String(pct) : pct.toFixed(1);
    return `${sign}${shown}% ${info.name}`;
  }
  if (info.pts) {
    const pts = Math.round(v * 1000) / 10;
    const shown = Number.isInteger(pts) ? String(pts) : pts.toFixed(1);
    return `${sign}${shown} pts ${info.name}`;
  }
  if (info.unit) return `${sign}${v} ${info.unit} ${info.name}`;
  return `${sign}${v} ${info.name}`;
}

export function describeStats(stats) {
  return Object.entries(stats || {}).map(([k, v]) => formatStatValue(k, v));
}

/** Short stat name(s) for tree node labels — no +X% values. Core → "Core". */
export function nodeStatLabel(nodeOrStats) {
  if (nodeOrStats && typeof nodeOrStats === 'object' && nodeOrStats.type) {
    if (nodeOrStats.type === 'Core' || nodeOrStats.id === 'core') return 'Core';
    if (nodeOrStats.type === 'Stat') {
      const keys = Object.keys(nodeOrStats.stats || {});
      if (!keys.length) return nodeOrStats.name || 'Stat';
      return keys.map((k) => STAT_INFO[k]?.short || STAT_INFO[k]?.name || k).join(' · ');
    }
    return nodeOrStats.name || nodeOrStats.short || nodeOrStats.type;
  }
  const stats = nodeOrStats?.stats != null ? nodeOrStats.stats : nodeOrStats;
  const keys = Object.keys(stats || {});
  if (!keys.length) return 'Core';
  return keys.map((k) => STAT_INFO[k]?.short || STAT_INFO[k]?.name || k).join(' · ');
}

export function xpForLevel(level) {
  return Math.round(RULES.xp.curveBase * Math.pow(level, RULES.xp.curveExponent));
}

export function resetCost(active) {
  const unlockable = (active || []).filter((id) => id && id !== 'core').length;
  return unlockable * (RULES.xp.attrResetPerNode || 120);
}

/**
 * Refund spent points when the tree version changes or unlocked IDs no longer exist.
 * Refunds by summed node cost (legacy nodes counted as 1). Returns true if a refund was applied.
 */
export function migrateSkillTree(data) {
  if (!data) return false;
  if (!Array.isArray(data.attrNodes) || !data.attrNodes.includes('core')) {
    data.attrNodes = ['core'];
  }
  const ver = data.skillTreeVer || 1;
  const invalid = data.attrNodes.some((id) => !NODES[id]);
  if (ver >= SKILL_TREE_VER && !invalid) return false;
  let refund = 0;
  for (const id of data.attrNodes) {
    if (id === 'core') continue;
    refund += NODES[id] ? nodeCost(id) : 1;
  }
  data.attrPoints = (data.attrPoints || 0) + refund;
  data.attrNodes = ['core'];
  data.skillTreeVer = SKILL_TREE_VER;
  return refund > 0 || ver < SKILL_TREE_VER;
}

/** Bounding box of all node positions (for initial camera fit). */
export function treeBounds() {
  let minX = 0; let maxX = 0; let minY = 0; let maxY = 0;
  for (const n of Object.values(NODES)) {
    minX = Math.min(minX, n.x);
    maxX = Math.max(maxX, n.x);
    minY = Math.min(minY, n.y);
    maxY = Math.max(maxY, n.y);
  }
  return { minX, maxX, minY, maxY, width: maxX - minX, height: maxY - minY };
}

/** 1 base slot, then 2 / 3 when the matching Core slot nodes are unlocked. */
export function activeAbilitySlots(active) {
  const set = new Set(active || []);
  if (set.has('slot_3')) return 3;
  if (set.has('slot_2')) return 2;
  return 1;
}

/** Default On when unlocked; `saveData.keystoneToggles[id] === false` turns it off. */
export function isKeystoneEnabled(saveData, id) {
  if (!saveData || !id) return false;
  const active = saveData.attrNodes || [];
  if (!active.includes(id)) return false;
  const toggles = saveData.keystoneToggles || {};
  if (Object.prototype.hasOwnProperty.call(toggles, id)) return toggles[id] !== false;
  return true;
}

export function setKeystoneToggle(saveData, id, on) {
  if (!saveData) return;
  saveData.keystoneToggles ||= {};
  saveData.keystoneToggles[id] = !!on;
}

/** ICON_SPEC lookup key for a node. */
export function nodeIconKey(node) {
  if (!node) return 'star';
  if (typeof node === 'string') {
    const n = NODES[node];
    return n ? nodeIconKey(n) : node;
  }
  if (node.type === 'Core' || node.id === 'core') return 'core';
  if (node.type === 'Slot') return node.id;
  if (node.type === 'Stat') return node.statName || STAT_INFO[node.stat]?.layout || node.stat || 'star';
  return node.id;
}
