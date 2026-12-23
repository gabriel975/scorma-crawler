import {
  applyEconomyFromRecipes, ITEMS, registerBlueprints,
  recipeRequiresBlueprint, recipeIsUnlocked,
} from './items.js';

// Crafting recipes at the stash workbench. in: { itemId: qty }, out: { id, qty }.
export const RECIPES = [];

function r(id, name, inp, outId, outQty, cat) {
  RECIPES.push({ id, name, in: inp, out: { id: outId, qty: outQty }, cat });
}

export { recipeRequiresBlueprint, recipeIsUnlocked };

// ===================================================================== Supplies / Ammo / Throwables / Tools
r('r_light', 'Light Rounds ×40', { mat_scrap: 2, mat_powder: 1 }, 'ammo_light', 40, 'Ammo');
r('r_rifle', 'Rifle Rounds ×30', { mat_scrap: 3, mat_powder: 2 }, 'ammo_rifle', 30, 'Ammo');
r('r_shell', 'Shells ×16', { mat_scrap: 2, mat_powder: 2 }, 'ammo_shell', 16, 'Ammo');
r('r_heavy', 'Heavy Ammo ×10', { mat_scrap: 3, mat_powder: 3, mat_alloy: 1 }, 'ammo_heavy', 10, 'Ammo');
r('r_fuel', 'Fuel Canister ×80', { mat_volatile_oil: 2, mat_scrap: 1 }, 'ammo_fuel', 80, 'Ammo');
r('r_grenade_ammo', 'Launcher Shells ×4', { mat_scrap: 3, mat_powder: 3, mat_volatile_oil: 1 }, 'ammo_grenade', 4, 'Ammo');

r('r_bandage', 'Bandage ×3', { mat_cloth: 3 }, 'c_bandage', 3, 'Supplies');
r('r_medkit', 'Medkit', { mat_cloth: 3, mat_med: 2 }, 'c_medkit', 1, 'Supplies');
r('r_heartbloom', 'Heartbloom', { quest_heart_seed: 2, mat_med: 4, mat_relic: 1 }, 'c_heartbloom', 1, 'Supplies');
r('r_cell', 'Shield Cell ×2', { mat_scrap: 2, mat_crystal: 1 }, 'c_cell_s', 2, 'Supplies');
r('r_cell_l', 'Heavy Shield Cell', { mat_alloy: 2, mat_crystal: 2, mat_circuit: 1 }, 'c_cell_l', 1, 'Supplies');
r('r_mana', 'Mana Vial ×2', { mat_arcane_dust: 3, mat_fiber: 1 }, 'c_mana', 2, 'Supplies');
r('r_mana_g', 'Greater Mana Flask', { mat_crystal: 2, mat_arcane_dust: 2, mat_void: 1 }, 'c_mana_g', 1, 'Supplies');
r('r_stim', 'Stim Shot ×2', { mat_med: 2, mat_fiber: 2 }, 'c_stim', 2, 'Supplies');
r('r_antidote', 'Antidote ×2', { mat_med: 2, mat_fiber: 2, mat_bone: 1 }, 'c_antidote', 2, 'Supplies');

r('r_flare', 'Flare ×3', { mat_powder: 1, mat_cloth: 1, mat_bone: 1 }, 'c_flare', 3, 'Throwables');
r('r_frag', 'Frag Grenade', { mat_scrap: 2, mat_powder: 2 }, 'c_frag', 1, 'Throwables');
r('r_smoke', 'Smoke Bomb', { mat_powder: 2, mat_cloth: 2 }, 'c_smoke', 1, 'Throwables');
r('r_stun', 'Stun Charge', { mat_circuit: 2, mat_powder: 2 }, 'c_stun', 1, 'Throwables');
r('r_incendiary', 'Incendiary Flask ×2', { mat_volatile_oil: 3, mat_powder: 2, mat_cloth: 1 }, 'c_incendiary', 2, 'Throwables');
r('r_trap', 'Spike Trap', { mat_scrap: 3, mat_bone: 3 }, 'tool_trap', 1, 'Tools');

// ===================================================================== Loadouts
const ARCH = ['shadow', 'heavy', 'arcane', 'scout', 'medic', 'gunner'];
const ARCH_COMMON = {
  shadow: { mat_cloth: 5, mat_fiber: 3 },
  heavy: { mat_scrap: 6, mat_cloth: 3 },
  arcane: { mat_cloth: 4, mat_arcane_dust: 4 },
  scout: { mat_fiber: 5, mat_bone: 3 },
  medic: { mat_cloth: 4, mat_med: 2 },
  gunner: { mat_scrap: 4, mat_scrap_parts: 2 },
};
const ARCH_UNCOMMON = {
  shadow: { mat_kevlar: 3, mat_fiber: 4 },
  heavy: { mat_kevlar: 3, mat_scrap: 5 },
  arcane: { mat_kevlar: 3, mat_rune_stone: 2 },
  scout: { mat_kevlar: 3, mat_fiber: 4 },
  medic: { mat_kevlar: 3, mat_med: 3 },
  gunner: { mat_kevlar: 3, mat_std_parts: 2 },
};
const ARCH_RARE = {
  shadow: { mat_alloy: 3, mat_kevlar: 2, mat_circuit: 2 },
  heavy: { mat_alloy: 5, mat_kevlar: 2 },
  arcane: { mat_alloy: 3, mat_kevlar: 2, mat_crystal: 2 },
  scout: { mat_alloy: 3, mat_kevlar: 2, mat_circuit: 2 },
  medic: { mat_alloy: 3, mat_kevlar: 2, mat_med: 4 },
  gunner: { mat_alloy: 3, mat_kevlar: 2, mat_prec_parts: 2 },
};
const ARCH_EPIC = {
  shadow: { mat_carbon: 5, mat_void: 1 },
  heavy: { mat_carbon: 3, mat_void: 1, mat_alloy: 3 },
  arcane: { mat_carbon: 3, mat_void: 1, mat_crystal: 3 },
  scout: { mat_carbon: 5, mat_void: 1 },
  medic: { mat_carbon: 3, mat_void: 1, quest_heart_seed: 1 },
  gunner: { mat_carbon: 3, mat_void: 1, mat_master_parts: 2 },
};
const ARCH_LEG = {
  shadow: { mat_carbon: 3, mat_titan: 1 },
  heavy: { mat_carbon: 3, mat_titan: 1 },
  arcane: { mat_carbon: 3, mat_relic: 1 },
  scout: { mat_carbon: 3, mat_titan: 1 },
  medic: { mat_carbon: 3, mat_titan: 1 },
  gunner: { mat_carbon: 3, mat_titan: 1 },
};

for (const a of ARCH) {
  r(`r_kit_${a}_0`, `Common ${a[0].toUpperCase() + a.slice(1)} Loadout`, ARCH_COMMON[a], `kit_${a}_0`, 1, 'Loadouts');
  r(`r_kit_${a}_1`, `Uncommon ${a[0].toUpperCase() + a.slice(1)} Loadout`, { [`kit_${a}_0`]: 1, ...ARCH_UNCOMMON[a] }, `kit_${a}_1`, 1, 'Loadouts');
  r(`r_kit_${a}_2`, `Rare ${a[0].toUpperCase() + a.slice(1)} Loadout`, { [`kit_${a}_1`]: 1, ...ARCH_RARE[a] }, `kit_${a}_2`, 1, 'Loadouts');
  r(`r_kit_${a}_3`, `Epic ${a[0].toUpperCase() + a.slice(1)} Loadout`, { [`kit_${a}_2`]: 1, ...ARCH_EPIC[a] }, `kit_${a}_3`, 1, 'Loadouts');
  r(`r_kit_${a}_4`, `Legendary ${a[0].toUpperCase() + a.slice(1)} Loadout`, { [`kit_${a}_3`]: 1, ...ARCH_LEG[a] }, `kit_${a}_4`, 1, 'Loadouts');
}

// ===================================================================== Shields
r('r_shield_core_0', 'Scrap Core Shield', { mat_scrap: 4, mat_arcane_dust: 1 }, 'shield_core_0', 1, 'Shields');
r('r_shield_core_1', 'Riveted Core Shield', { shield_core_0: 1, mat_scrap: 4, mat_crystal: 1 }, 'shield_core_1', 1, 'Shields');
r('r_shield_core_2', 'Hardened Core Shield', { shield_core_1: 1, mat_alloy: 3, mat_crystal: 2, mat_circuit: 1 }, 'shield_core_2', 1, 'Shields');
r('r_shield_core_3', 'Warded Core Shield', { shield_core_2: 1, mat_alloy: 3, mat_crystal: 3, mat_void: 1 }, 'shield_core_3', 1, 'Shields');
r('r_shield_core_4', 'Aegis Core Shield', { shield_core_3: 1, mat_alloy: 4, mat_crystal: 4, mat_titan: 1 }, 'shield_core_4', 1, 'Shields');

r('r_shield_regen_0', 'Regen Shield', { mat_alloy: 3, mat_crystal: 3, mat_circuit: 2 }, 'shield_regen_0', 1, 'Shields');
r('r_shield_regen_1', 'Epic Regen Shield', { shield_regen_0: 1, mat_crystal: 3, mat_void: 2, mat_circuit: 2 }, 'shield_regen_1', 1, 'Shields');
r('r_shield_reactive_0', 'Reactive Shield', { mat_alloy: 3, mat_crystal: 2, mat_powder: 3 }, 'shield_reactive_0', 1, 'Shields');
r('r_shield_reactive_1', 'Epic Reactive Shield', { shield_reactive_0: 1, mat_crystal: 2, mat_void: 2, mat_powder: 3 }, 'shield_reactive_1', 1, 'Shields');
r('r_shield_aegis_0', 'Aegis Plate', { mat_alloy: 5, mat_crystal: 3, mat_carbon: 2 }, 'shield_aegis_0', 1, 'Shields');
r('r_shield_aegis_1', 'Legendary Aegis Plate', { shield_aegis_0: 1, mat_alloy: 5, mat_crystal: 4, mat_carbon: 3, mat_titan: 1 }, 'shield_aegis_1', 1, 'Shields');

// ===================================================================== Drones
r('r_drone_epic', 'Epic Drone', { mat_alloy: 6, mat_servo: 4, mat_ai: 2, mat_circuit: 4 }, 'drone_epic', 1, 'Drones');
r('r_drone_leg', 'Legendary Drone', { drone_epic: 1, mat_alloy: 6, mat_servo: 4, mat_ai: 3, mat_titan: 2 }, 'drone_legendary', 1, 'Drones');

r('r_dmod_turret', 'Turret Module', { mat_alloy: 3, mat_servo: 2, mat_prec_parts: 2, mat_circuit: 2, mat_ai: 1 }, 'drone_mod_turret', 1, 'Drones');
r('r_dmod_medic', 'Medic Module', { mat_alloy: 3, mat_servo: 2, mat_ai: 1, mat_med: 4, quest_heart_seed: 1 }, 'drone_mod_medic', 1, 'Drones');
r('r_dmod_shield', 'Shield Relay Module', { mat_alloy: 3, mat_servo: 2, mat_ai: 1, mat_crystal: 4 }, 'drone_mod_shield', 1, 'Drones');
r('r_dmod_scout', 'Scout Module', { mat_alloy: 4, mat_servo: 3, mat_ai: 2, mat_relic: 1 }, 'drone_mod_scout', 1, 'Drones');
r('r_dmod_collector', 'Collector Module', { mat_alloy: 3, mat_servo: 3, mat_kevlar: 2, mat_circuit: 2 }, 'drone_mod_collector', 1, 'Drones');
r('r_dmod_zapper', 'Arc Zapper Module', { mat_alloy: 4, mat_servo: 2, mat_ai: 2, mat_void: 3, mat_relic: 1, mat_titan: 1 }, 'drone_mod_zapper', 1, 'Drones');

// Drone chassis attachments
r('r_datt_hull_0', 'Reinforced Hull', { mat_alloy: 4, mat_servo: 1 }, 'drone_att_hull_0', 1, 'Drones');
r('r_datt_hull_1', 'Reinforced Hull II', { drone_att_hull_0: 1, mat_alloy: 2, mat_servo: 2, mat_ai: 1, mat_carbon: 2 }, 'drone_att_hull_1', 1, 'Drones');
r('r_datt_thrust_0', 'Thruster Pack', { mat_alloy: 2, mat_servo: 1, mat_volatile_oil: 2 }, 'drone_att_thruster_0', 1, 'Drones');
r('r_datt_thrust_1', 'Thruster Pack II', { drone_att_thruster_0: 1, mat_alloy: 2, mat_servo: 2, mat_ai: 1, mat_volatile_oil: 3 }, 'drone_att_thruster_1', 1, 'Drones');
r('r_datt_stealth_0', 'Stealth Rotors', { mat_alloy: 2, mat_servo: 1, mat_kevlar: 2 }, 'drone_att_stealth_0', 1, 'Drones');
r('r_datt_stealth_1', 'Stealth Rotors II', { drone_att_stealth_0: 1, mat_alloy: 2, mat_servo: 2, mat_ai: 1, mat_carbon: 2 }, 'drone_att_stealth_1', 1, 'Drones');
r('r_datt_nano_0', 'Nano-Repair Frame', { mat_alloy: 2, mat_servo: 2, mat_ai: 1, mat_med: 3 }, 'drone_att_nano_0', 1, 'Drones');
r('r_datt_nano_1', 'Nano-Repair Frame II', { drone_att_nano_0: 1, mat_servo: 2, mat_ai: 1, mat_titan: 1, quest_heart_seed: 1 }, 'drone_att_nano_1', 1, 'Drones');
r('r_datt_shield_0', 'Drone Shield Plating', { mat_alloy: 2, mat_servo: 2, mat_ai: 1, mat_crystal: 3 }, 'drone_att_shield_0', 1, 'Drones');
r('r_datt_shield_1', 'Drone Shield Plating II', { drone_att_shield_0: 1, mat_servo: 2, mat_ai: 1, mat_titan: 1, mat_crystal: 3, mat_void: 2 }, 'drone_att_shield_1', 1, 'Drones');
r('r_datt_decoy', 'Decoy Beacon', { mat_alloy: 2, mat_servo: 2, mat_ai: 1, mat_circuit: 2, mat_powder: 2 }, 'drone_att_decoy', 1, 'Drones');
r('r_datt_recall', 'Emergency Recall', { mat_alloy: 2, mat_servo: 2, mat_ai: 1, mat_void: 2, mat_crystal: 2 }, 'drone_att_recall', 1, 'Drones');
r('r_datt_sd', 'Self-Destruct Core', { mat_servo: 2, mat_ai: 1, mat_titan: 1, mat_powder: 4 }, 'drone_att_sd', 1, 'Drones');

// Drone module attachments
r('r_dmatt_oc_0', 'Overclock Chip', { mat_circuit: 4, mat_servo: 1 }, 'drone_matt_overclock_0', 1, 'Drones');
r('r_dmatt_oc_1', 'Overclock Chip II', { drone_matt_overclock_0: 1, mat_servo: 2, mat_ai: 1, mat_void: 2 }, 'drone_matt_overclock_1', 1, 'Drones');
r('r_dmatt_sens_0', 'Extended Sensor', { mat_circuit: 2, mat_servo: 1, mat_crystal: 2 }, 'drone_matt_sensor_0', 1, 'Drones');
r('r_dmatt_sens_1', 'Extended Sensor II', { drone_matt_sensor_0: 1, mat_servo: 2, mat_ai: 1, mat_void: 2 }, 'drone_matt_sensor_1', 1, 'Drones');
r('r_dmatt_hv_0', 'High-Velocity Barrel', { mat_circuit: 2, mat_servo: 1, mat_prec_parts: 2 }, 'drone_matt_hv_0', 1, 'Drones');
r('r_dmatt_hv_1', 'High-Velocity Barrel II', { drone_matt_hv_0: 1, mat_servo: 2, mat_ai: 1, mat_master_parts: 2 }, 'drone_matt_hv_1', 1, 'Drones');
r('r_dmatt_hop_0', 'Ammo Hopper', { mat_circuit: 2, mat_servo: 1, mat_scrap: 3 }, 'drone_matt_hopper_0', 1, 'Drones');
r('r_dmatt_hop_1', 'Ammo Hopper II', { drone_matt_hopper_0: 1, mat_servo: 2, mat_ai: 1, mat_alloy: 2 }, 'drone_matt_hopper_1', 1, 'Drones');
r('r_dmatt_bio_0', 'Bio-Efficiency Core', { mat_circuit: 2, mat_servo: 2, mat_ai: 1, mat_med: 3 }, 'drone_matt_bio_0', 1, 'Drones');
r('r_dmatt_bio_1', 'Bio-Efficiency Core II', { drone_matt_bio_0: 1, mat_ai: 2, mat_relic: 1, quest_heart_seed: 1, mat_med: 3 }, 'drone_matt_bio_1', 1, 'Drones');
r('r_dmatt_cap_0', 'Capacitor Bank', { mat_circuit: 2, mat_servo: 2, mat_ai: 1, mat_crystal: 3 }, 'drone_matt_cap_0', 1, 'Drones');
r('r_dmatt_cap_1', 'Capacitor Bank II', { drone_matt_cap_0: 1, mat_ai: 2, mat_titan: 1, mat_crystal: 3, mat_void: 2 }, 'drone_matt_cap_1', 1, 'Drones');
r('r_dmatt_track', 'Threat Tracker', { mat_circuit: 2, mat_servo: 2, mat_ai: 2, mat_relic: 1, mat_void: 3 }, 'drone_matt_tracker', 1, 'Drones');
r('r_dmatt_chain', 'Arc Chain Coil', { mat_circuit: 2, mat_servo: 2, mat_ai: 2, mat_relic: 1, mat_crystal: 3, mat_void: 3 }, 'drone_matt_chain', 1, 'Drones');
r('r_dmatt_cargo_0', 'Expanded Cargo Bay', { mat_circuit: 2, mat_servo: 1, mat_kevlar: 2 }, 'drone_matt_cargo_0', 1, 'Drones');
r('r_dmatt_cargo_1', 'Expanded Cargo Bay II', { drone_matt_cargo_0: 1, mat_servo: 2, mat_ai: 1, mat_carbon: 2 }, 'drone_matt_cargo_1', 1, 'Drones');

// ===================================================================== Weapons — Guns
r('r_gun_smg', 'Scrap SMG', { mat_scrap_parts: 3, mat_scrap: 4 }, 'gun_scrap_smg', 1, 'Weapons');
r('r_gun_carbine', 'Rusty Carbine', { mat_scrap_parts: 3, mat_scrap: 4 }, 'gun_rusty_carbine', 1, 'Weapons');
r('r_gun_slugger', 'Iron Slugger', { mat_scrap_parts: 3, mat_scrap: 4, mat_powder: 1 }, 'gun_iron_slugger', 1, 'Weapons');
r('r_gun_pistol', 'Service Pistol', { mat_std_parts: 3, mat_scrap: 4, mat_circuit: 1 }, 'gun_service_pistol', 1, 'Weapons');
r('r_gun_repulsor', 'Repulsor Shotgun', { mat_std_parts: 3, mat_scrap: 4, mat_circuit: 1, mat_powder: 2 }, 'gun_repulsor', 1, 'Weapons');
r('r_gun_trench', 'Trench SMG', { mat_std_parts: 3, mat_scrap: 4, mat_circuit: 1 }, 'gun_trench_smg', 1, 'Weapons');
r('r_gun_twin', 'Twin Fang Pistols', { mat_prec_parts: 4, mat_alloy: 3, mat_circuit: 2 }, 'gun_twin_fang', 1, 'Weapons');
r('r_gun_tri', 'Tri-Shot Rifle', { mat_prec_parts: 3, mat_alloy: 3, mat_circuit: 2 }, 'gun_tri_shot', 1, 'Weapons');
r('r_gun_vang', 'Vanguard Rifle', { mat_prec_parts: 3, mat_alloy: 3, mat_circuit: 2 }, 'gun_vanguard', 1, 'Weapons');
r('r_gun_inferno', 'Inferno Torch', { mat_master_parts: 3, mat_alloy: 4, mat_volatile_oil: 4 }, 'gun_inferno', 1, 'Weapons');
r('r_gun_riot', 'Riot Sweeper', { mat_master_parts: 3, mat_alloy: 4, mat_carbon: 2 }, 'gun_riot', 1, 'Weapons');
r('r_gun_thumper', 'Thumper Launcher', { mat_master_parts: 3, mat_alloy: 4, mat_powder: 4 }, 'gun_thumper', 1, 'Weapons');
r('r_gun_vulcan', 'Vulcan Minigun', { mat_master_parts: 4, mat_alloy: 5, mat_servo: 2, mat_titan: 1, mat_volatile_oil: 2 }, 'gun_vulcan', 1, 'Weapons');
r('r_gun_skewer', 'Skewer Railgun', { mat_master_parts: 4, mat_alloy: 5, mat_servo: 2, mat_titan: 1, mat_crystal: 3, mat_circuit: 3 }, 'gun_skewer', 1, 'Weapons');

// Magic
r('r_mag_firebolt', 'Firebolt', { mat_arcane_dust: 4, mat_bone: 2 }, 'magic_firebolt', 1, 'Weapons');
r('r_mag_gust', 'Gust Wand', { mat_arcane_dust: 4, mat_bone: 2 }, 'magic_gust', 1, 'Weapons');
r('r_mag_bog', 'Bog Hex', { mat_arcane_dust: 4, mat_bone: 2, mat_fiber: 2 }, 'magic_bog', 1, 'Weapons');
r('r_mag_fireball', 'Fireball', { mat_rune_stone: 3, mat_arcane_dust: 4, mat_powder: 2 }, 'magic_fireball', 1, 'Weapons');
r('r_mag_arc', 'Arc Bolt', { mat_rune_stone: 3, mat_arcane_dust: 4, mat_circuit: 2 }, 'magic_arc_bolt', 1, 'Weapons');
r('r_mag_aegis', 'Aegis Wall', { mat_rune_stone: 3, mat_arcane_dust: 4, mat_crystal: 3 }, 'magic_aegis', 1, 'Weapons');
r('r_mag_mire', 'Mire Cloud', { mat_crystal: 3, mat_rune_stone: 3, mat_fiber: 3 }, 'magic_mire', 1, 'Weapons');
r('r_mag_jolt', 'Jolt Spark', { mat_crystal: 3, mat_rune_stone: 3, mat_circuit: 2 }, 'magic_jolt', 1, 'Weapons');
r('r_mag_shatter', 'Shatter Ward', { mat_crystal: 3, mat_rune_stone: 3, mat_alloy: 2 }, 'magic_shatter', 1, 'Weapons');
r('r_mag_siphon', 'Siphon Tome', { mat_crystal: 6, mat_void: 3, mat_rune_stone: 5, quest_heart_seed: 2 }, 'magic_siphon', 1, 'Weapons');
r('r_mag_seeker', 'Seeker Staff', { mat_crystal: 6, mat_void: 3, mat_rune_stone: 5, mat_circuit: 3 }, 'magic_seeker', 1, 'Weapons');
r('r_mag_nova', 'Nova Pulse', { mat_crystal: 6, mat_void: 3, mat_rune_stone: 5, mat_powder: 5 }, 'magic_nova', 1, 'Weapons');
r('r_mag_chain', 'Chain Lightning', { mat_crystal: 8, mat_void: 5, mat_rune_stone: 6, mat_relic: 2, mat_circuit: 4 }, 'magic_chain', 1, 'Weapons');
r('r_mag_chrono', 'Chrono Field', { mat_crystal: 8, mat_void: 5, mat_rune_stone: 6, mat_relic: 2, mat_servo: 3 }, 'magic_chrono', 1, 'Weapons');
r('r_mag_veil', 'Veil of Shadows', { mat_crystal: 8, mat_void: 5, mat_rune_stone: 6, mat_relic: 2, mat_carbon: 5 }, 'magic_veil', 1, 'Weapons');

// ===================================================================== Attachments (tiered chains)
function attChain(baseId, nameBase, tiers, flavor = {}) {
  const ids = tiers.map((_, i) => (tiers.length > 1 ? `${baseId}_${i}` : baseId));
  // Common
  if (tiers[0] === 'common') {
    r(`r_${ids[0]}`, nameBase, { mat_scrap_parts: 2, mat_scrap: 2, ...flavor.common }, ids[0], 1, 'Attachments');
  }
  for (let i = 0; i < tiers.length; i++) {
    if (i === 0 && tiers[0] === 'common') continue;
    const tier = tiers[i];
    const prev = i > 0 ? { [ids[i - 1]]: 1 } : {};
    let mats = {};
    if (tier === 'common') mats = { mat_scrap_parts: 2, mat_scrap: 2, ...flavor.common };
    else if (tier === 'uncommon') mats = { ...prev, mat_std_parts: 2, mat_scrap: 2, ...flavor.uncommon };
    else if (tier === 'rare') mats = { ...prev, mat_prec_parts: 2, mat_alloy: 2, ...flavor.rare };
    else if (tier === 'epic') mats = { ...prev, mat_master_parts: 2, mat_alloy: 2, mat_carbon: 1, ...flavor.epic };
    else if (tier === 'legendary') mats = { mat_master_parts: 3, mat_alloy: 3, mat_servo: 2, mat_titan: 1, ...flavor.legendary };
    // If starting at uncommon with no prev
    if (tier === 'uncommon' && i === 0) mats = { mat_std_parts: 2, mat_scrap: 2, mat_scrap_parts: 2, ...flavor.uncommon };
    if (tier === 'epic' && i === 0) mats = { mat_master_parts: 2, mat_alloy: 2, mat_carbon: 1, ...flavor.epic };
    r(`r_${ids[i]}`, `${nameBase}${i ? ` ${'I'.repeat(i + 1)}` : ''}`, mats, ids[i], 1, 'Attachments');
  }
}

attChain('mod_suppressor', 'Suppressor', ['common', 'uncommon', 'rare', 'epic'], { uncommon: { mat_cloth: 2 } });
attChain('mod_compensator', 'Compensator', ['common', 'uncommon', 'rare', 'epic']);
attChain('mod_extended_barrel', 'Extended Barrel', ['common', 'uncommon', 'rare', 'epic']);
r('r_mod_rifled_bore', 'Rifled Bore', { mat_master_parts: 2, mat_alloy: 2, mat_carbon: 1 }, 'mod_rifled_bore', 1, 'Attachments');

attChain('mod_ext_light', 'Extended Light Mag', ['uncommon', 'rare', 'epic']);
attChain('mod_ext_medium', 'Extended Medium Mag', ['uncommon', 'rare', 'epic']);
attChain('mod_speed_light', 'Speed Light Mag', ['uncommon', 'rare', 'epic']);
attChain('mod_speed_medium', 'Speed Medium Mag', ['uncommon', 'rare', 'epic']);
attChain('mod_ext_shell', 'Extended Shell Tube', ['uncommon', 'rare', 'epic']);
attChain('mod_speed_shell', 'Speed Shell Loader', ['uncommon', 'rare', 'epic']);
attChain('mod_ext_fuel', 'Extended Fuel Tank', ['uncommon', 'rare', 'epic'], { uncommon: { mat_volatile_oil: 2 } });
attChain('mod_press_fuel', 'Pressurized Fuel Tank', ['uncommon', 'rare', 'epic'], { uncommon: { mat_volatile_oil: 2 } });
attChain('mod_ext_grenade', 'Extended Grenade Drum', ['uncommon', 'rare', 'epic']);
attChain('mod_speed_grenade', 'Speed Grenade Loader', ['uncommon', 'rare', 'epic']);

attChain('mod_stabilizer', 'Stabilizer Stock', ['common', 'uncommon', 'rare', 'epic']);
attChain('mod_heavy_stock', 'Heavy Stock', ['uncommon', 'rare', 'epic']);
r('r_mod_bump_stock', 'Bump Stock', { mat_master_parts: 3, mat_alloy: 3, mat_servo: 2, mat_titan: 1 }, 'mod_bump_stock', 1, 'Attachments');

attChain('mod_vertical', 'Vertical Foregrip', ['common', 'uncommon', 'rare', 'epic']);
attChain('mod_tactical', 'Tactical Grip', ['uncommon', 'rare', 'epic']);
attChain('mod_angled', 'Angled Grip', ['common', 'uncommon', 'rare', 'epic']);

// ===================================================================== Runes
const CORE_KEYS = ['power', 'efficiency', 'haste', 'reach', 'duration', 'expansion'];
for (const key of CORE_KEYS) {
  r(`r_rune_${key}_0`, `Rune of ${key[0].toUpperCase() + key.slice(1)}`, { mat_arcane_dust: 2, mat_rune_stone: 1 }, `rune_${key}_0`, 1, 'Runes');
  r(`r_rune_${key}_1`, `Greater Rune of ${key[0].toUpperCase() + key.slice(1)}`, { [`rune_${key}_0`]: 1, mat_rune_stone: 2, mat_arcane_dust: 2 }, `rune_${key}_1`, 1, 'Runes');
  r(`r_rune_${key}_2`, `Major Rune of ${key[0].toUpperCase() + key.slice(1)}`, { [`rune_${key}_1`]: 1, mat_crystal: 2, mat_rune_stone: 2 }, `rune_${key}_2`, 1, 'Runes');
  r(`r_rune_${key}_3`, `Prime Rune of ${key[0].toUpperCase() + key.slice(1)}`, { [`rune_${key}_2`]: 1, mat_crystal: 3, mat_void: 2, mat_rune_stone: 2 }, `rune_${key}_3`, 1, 'Runes');
}

for (const id of ['drift', 'blitz', 'patience', 'snap']) {
  r(`r_rune_${id}`, `${id[0].toUpperCase() + id.slice(1)} Rune`, { mat_rune_stone: 3, mat_arcane_dust: 3, mat_bone: 1 }, `rune_${id}`, 1, 'Runes');
}
for (const id of ['nova', 'focus', 'barrage', 'linger']) {
  const name = id === 'nova' ? 'Nova Rune' : id === 'focus' ? 'Focus Rune' : id === 'barrage' ? 'Barrage Rune' : 'Linger Rune';
  r(`r_rune_${id}`, name, { mat_crystal: 3, mat_rune_stone: 3, mat_void: 1 }, `rune_${id}`, 1, 'Runes');
}
for (const [id, name] of [['echo', 'Rune of Echo'], ['overcharge', 'Rune of Overcharge'], ['heavy_spell', 'Heavy Spell Rune'], ['glass', 'Glass Conduit Rune']]) {
  r(`r_rune_${id}`, name, { mat_crystal: 4, mat_void: 3, mat_rune_stone: 4, mat_relic: 1 }, `rune_${id}`, 1, 'Runes');
}

// ===================================================================== Keys (only Hatch is craftable)
r('r_hatch', 'Hatch Key', { mat_alloy: 2, mat_circuit: 3, mat_crystal: 2 }, 'key_hatch', 1, 'Keys');

// ===================================================================== Materials (tier chains + thematic mixes)
// No recipes for Common mats or Heart Seed (loot / quest only).
// Uncommon / Rare / Epic material recipes unlock by default.
// Legendary materials (Titan Core, Arcane Relic) are Blueprint-gated.
r('r_mat_powder', 'Blast Powder', { mat_fiber: 2, mat_bone: 1, mat_arcane_dust: 1 }, 'mat_powder', 1, 'Materials');
r('r_mat_volatile_oil', 'Volatile Oil', { mat_scrap: 2, mat_cloth: 2, mat_fiber: 1 }, 'mat_volatile_oil', 1, 'Materials');
r('r_mat_med', 'Med-Compound', { mat_cloth: 2, mat_fiber: 2, mat_bone: 1 }, 'mat_med', 1, 'Materials');
r('r_mat_kevlar', 'Kevlar Weave', { mat_cloth: 4, mat_fiber: 2 }, 'mat_kevlar', 1, 'Materials');
r('r_mat_std_parts', 'Standard Weapon Parts', { mat_scrap_parts: 2, mat_scrap: 2 }, 'mat_std_parts', 1, 'Materials');
r('r_mat_rune_stone', 'Rune Stone', { mat_arcane_dust: 3, mat_bone: 1 }, 'mat_rune_stone', 1, 'Materials');
r('r_mat_circuit', 'Circuit Core', { mat_scrap: 3, mat_scrap_parts: 1 }, 'mat_circuit', 1, 'Materials');

r('r_mat_crystal', 'Mana Crystal', { mat_rune_stone: 2, mat_arcane_dust: 2 }, 'mat_crystal', 1, 'Materials');
r('r_mat_alloy', 'Reinforced Alloy', { mat_scrap: 4, mat_circuit: 1 }, 'mat_alloy', 1, 'Materials');
r('r_mat_prec_parts', 'Precision Weapon Parts', { mat_std_parts: 2, mat_circuit: 1, mat_scrap: 1 }, 'mat_prec_parts', 1, 'Materials');
r('r_mat_servo', 'Micro-Servo', { mat_circuit: 2, mat_alloy: 1 }, 'mat_servo', 1, 'Materials');

r('r_mat_void', 'Void Essence', { mat_crystal: 2, mat_rune_stone: 2, mat_arcane_dust: 2 }, 'mat_void', 1, 'Materials');
r('r_mat_carbon', 'Carbon Mesh', { mat_kevlar: 3, mat_alloy: 1, mat_fiber: 2 }, 'mat_carbon', 1, 'Materials');
r('r_mat_master_parts', 'Masterwork Weapon Parts', { mat_prec_parts: 2, mat_alloy: 1, mat_volatile_oil: 1 }, 'mat_master_parts', 1, 'Materials');
r('r_mat_ai', 'AI Processor', { mat_servo: 2, mat_circuit: 2, mat_crystal: 1 }, 'mat_ai', 1, 'Materials');

r('r_mat_titan', 'Titan Core', { mat_ai: 2, mat_carbon: 1, mat_alloy: 2, mat_master_parts: 1 }, 'mat_titan', 1, 'Materials');
r('r_mat_relic', 'Arcane Relic', { mat_void: 4, mat_crystal: 2, mat_rune_stone: 2 }, 'mat_relic', 1, 'Materials');

// Validate all recipe outputs exist
for (const recipe of RECIPES) {
  if (!ITEMS[recipe.out.id]) {
    console.warn('[recipes] missing output item', recipe.out.id, recipe.id);
  }
  for (const id of Object.keys(recipe.in)) {
    if (!ITEMS[id]) console.warn('[recipes] missing input item', id, recipe.id);
  }
}

applyEconomyFromRecipes(RECIPES);
registerBlueprints(RECIPES);

/** Recipe ids that require a Blueprint unlock. */
export const BLUEPRINT_GATED_IDS = RECIPES.filter((recipe) => recipeRequiresBlueprint(recipe)).map((recipe) => recipe.id);

/** Grand total of Blueprint-gated recipes (91: 60 Epic + 29 Legendary gear + 2 Legendary mats). */
export const BLUEPRINT_TOTAL = BLUEPRINT_GATED_IDS.length;

export function countUnlockedBlueprints(unlockedBlueprints = []) {
  const set = new Set(Array.isArray(unlockedBlueprints) ? unlockedBlueprints : []);
  let n = 0;
  for (const id of BLUEPRINT_GATED_IDS) if (set.has(id)) n++;
  return n;
}

/** Drop-source hint for locked recipe cards. */
export function blueprintDropHint(recipe) {
  const out = ITEMS[recipe?.out?.id];
  if (out?.tier === 'legendary') return 'Found in vaults, bosses & high-tier containers';
  return 'Found in raid chests, vaults & bosses';
}

/** Field-crafting recipes available inside a raid (worse yield / higher cost than stash crafting). */
export const FIELD_RECIPES = [
  { id: 'fr_bandage', name: 'Bandage ×2', in: { mat_cloth: 3 }, out: { id: 'c_bandage', qty: 2 }, cat: 'Supplies' },
  { id: 'fr_cell', name: 'Shield Cell', in: { mat_scrap: 2, mat_crystal: 1 }, out: { id: 'c_cell_s', qty: 1 }, cat: 'Supplies' },
  { id: 'fr_cell_l', name: 'Heavy Shield Cell', in: { mat_alloy: 3, mat_crystal: 2, mat_circuit: 1 }, out: { id: 'c_cell_l', qty: 1 }, cat: 'Supplies' },
  { id: 'fr_stim', name: 'Stim Shot', in: { mat_med: 2, mat_fiber: 2 }, out: { id: 'c_stim', qty: 1 }, cat: 'Supplies' },
  { id: 'fr_trap', name: 'Spike Trap', in: { mat_scrap: 4, mat_bone: 4 }, out: { id: 'tool_trap', qty: 1 }, cat: 'Tools' },
  { id: 'fr_light', name: 'Light Rounds ×28', in: { mat_scrap: 2, mat_powder: 1 }, out: { id: 'ammo_light', qty: 28 }, cat: 'Ammo' },
  { id: 'fr_rifle', name: 'Rifle Rounds ×20', in: { mat_scrap: 3, mat_powder: 2 }, out: { id: 'ammo_rifle', qty: 20 }, cat: 'Ammo' },
  { id: 'fr_shell', name: 'Shells ×12', in: { mat_scrap: 2, mat_powder: 2 }, out: { id: 'ammo_shell', qty: 12 }, cat: 'Ammo' },
  { id: 'fr_heavy', name: 'Heavy Ammo ×7', in: { mat_scrap: 3, mat_powder: 3, mat_alloy: 1 }, out: { id: 'ammo_heavy', qty: 7 }, cat: 'Ammo' },
  { id: 'fr_fuel', name: 'Fuel Canister ×56', in: { mat_volatile_oil: 2, mat_scrap: 1 }, out: { id: 'ammo_fuel', qty: 56 }, cat: 'Ammo' },
  { id: 'fr_grenade_ammo', name: 'Launcher Shells ×3', in: { mat_scrap: 3, mat_powder: 3, mat_volatile_oil: 1 }, out: { id: 'ammo_grenade', qty: 3 }, cat: 'Ammo' },
  { id: 'fr_mat_med', name: 'Med-Compound', in: { mat_cloth: 3, mat_fiber: 2, mat_bone: 1 }, out: { id: 'mat_med', qty: 1 }, cat: 'Materials' },
  { id: 'fr_medkit', name: 'Medkit', in: { mat_cloth: 4, mat_med: 2 }, out: { id: 'c_medkit', qty: 1 }, cat: 'Supplies' },
  // Same cost as stash Hatch Key (escape extract key — no field surcharge).
  { id: 'fr_hatch', name: 'Hatch Key', in: { mat_alloy: 2, mat_circuit: 3, mat_crystal: 2 }, out: { id: 'key_hatch', qty: 1 }, cat: 'Keys' },
];
