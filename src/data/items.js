// @ts-check
import { TIERS, TIER_INDEX } from '../config.js';
import { uid } from '../systems/rng.js';
import {
  ARMOR_PIECES, ARMOR_SETS, GEM_TYPES, GEM_TIERS, emptySockets, normalizeArmorInstance,
  socketsForRarity, classDisplayName,
} from './armor.js';

// Every item definition lives in ITEMS keyed by id. Inventory instances:
// { uid, id, qty, mods?, runes?, modules?, attachments?, durability?, sockets?, loaner?, map?, uses? }

export const ITEMS = {};
function def(d) {
  ITEMS[d.id] = d;
  return d;
}

const T = TIERS;
const CRAFT_MULT = 0.9;
const TRADER_MULT = 1.5;
const SPECIAL_MULT = 1.5;

/** Editor-compatible stubs (weapons are explicit defs, not generated from these). */
export const GUN_TYPES = {};
export const MAGIC_SCHOOLS = {};
export const KIT_TYPES = {
  basic: { name: 'Free Loadout', desc: 'Default free starter loadout with the Common Scrap armor set.' },
  shadow: { name: 'Shadow Loadout', desc: 'Quieter footsteps and casts.' },
  heavy: { name: 'Heavy Loadout', desc: 'More space. Slower and louder.' },
  arcane: { name: 'Arcane Loadout', desc: 'More mana and faster mana regen.' },
  scout: { name: 'Scout Loadout', desc: 'Faster movement and stamina regen.' },
  medic: { name: 'Medic Loadout', desc: 'Faster heal/consumable use.' },
  gunner: { name: 'Gunner Loadout', desc: 'Faster reloads; ammo weighs less.' },
};

export const CROWBAR_ID = 'melee_crowbar';
export const NAKED_BAG_SLOTS = 10;
export const MAP_NAMES = {
  foundry: 'Sunken Foundry',
  conservatory: 'Blighted Conservatory',
  catacombs: 'Obsidian Catacombs',
  observatory: 'Shattered Observatory',
  mines: 'Sunken Foundry',
  roots: 'Blighted Conservatory',
  tombs: 'Obsidian Catacombs',
  training: 'Training Ground',
};
export const MAP_BOSS_KEYS = {
  foundry: 'Drill Colossus Key',
  conservatory: 'Rootmother Key',
  catacombs: 'Tomb Lich Key',
  observatory: 'Archon Key',
  mines: 'Drill Colossus Key',
  roots: 'Rootmother Key',
  tombs: 'Tomb Lich Key',
};

/** Old save ids → new ids (or null to strip). */
export const ITEM_ID_ALIASES = {
  key_vault: 'key_boss',
  mat_crystal: 'mat_crystal',
  mat_void: 'mat_void',
  mat_scrap: 'mat_scrap',
  mat_cloth: 'mat_cloth',
  mat_bone: 'mat_bone',
  mat_fiber: 'mat_fiber',
  mat_powder: 'mat_powder',
  mat_circuit: 'mat_circuit',
  tool_lockpick: null,
  tool_lockpick_2: null,
  tool_torch: null,
  tool_torch_2: null,
  tool_rope: null,
  gun_pistol_0: 'gun_scrap_smg',
  gun_pistol_1: 'gun_service_pistol',
  gun_shotgun_0: 'gun_repulsor',
  gun_shotgun_1: 'gun_repulsor',
  gun_rifle_0: 'gun_rusty_carbine',
  gun_rifle_1: 'gun_trench_smg',
  gun_flamer_0: 'gun_inferno',
  gun_launcher_0: 'gun_thumper',
  magic_storm_1: 'magic_arc_bolt',
  magic_ember_1: 'magic_firebolt',
  magic_rime_1: 'magic_bog',
  magic_void_1: 'magic_seeker',
  magic_tremor_1: 'magic_quake',
  magic_thorn_1: 'magic_mire',
  magic_phase_1: 'magic_dash',
  mod_suppressor: 'mod_suppressor_0',
  mod_compensator: 'mod_compensator_0',
  mod_extmag: 'mod_ext_light_0',
  mod_quickload: 'mod_speed_light_0',
  mod_stock: 'mod_stabilizer_0',
  mod_grip: 'mod_vertical_0',
  mod_scope: null,
  mod_nightscope: null,
  mod_heavybarrel: 'mod_extended_barrel_2',
  mod_choke: 'mod_compensator_2',
  mod_drum: 'mod_ext_light_2',
  mod_ap: 'mod_rifled_bore',
  mod_laser: 'mod_vertical_2',
  rune_amplify: 'rune_power_2',
  rune_conserve: 'rune_efficiency_1',
  rune_haste: 'rune_haste_1',
  rune_reach: 'rune_reach_1',
  rune_hush: null,
  rune_echo: 'rune_echo',
  melee_pickaxe: null,
  melee_machete: null,
  melee_hammer: null,
  melee_voidblade: null,
  // Legacy shields / cells are stripped by v5 save migration (refunded), not aliased.
  c_heartbloom: 'c_heartbloom',
};

// ---------------------------------------------------------------- Materials (exact values from spec)
const MATERIALS = [
  { id: 'mat_scrap', name: 'Scrap Metal', tier: 'common', stack: 40, value: 70, desc: 'Salvaged from machines.' },
  { id: 'mat_cloth', name: 'Tattered Cloth', tier: 'common', stack: 40, value: 50, desc: 'Dry, flammable cloth.' },
  { id: 'mat_bone', name: 'Bone Shard', tier: 'common', stack: 40, value: 90, desc: 'Undead / dungeon remains.' },
  { id: 'mat_fiber', name: 'Root Fiber', tier: 'common', stack: 40, value: 90, desc: 'Tough strands from the Roots.' },
  { id: 'mat_scrap_parts', name: 'Scrap Weapon Parts', tier: 'common', stack: 30, value: 80, desc: 'Tier 1 gun & attachment parts.' },
  { id: 'mat_arcane_dust', name: 'Arcane Dust', tier: 'common', stack: 40, value: 80, desc: 'Low-tier magic reagent.' },
  { id: 'mat_powder', name: 'Blast Powder', tier: 'uncommon', stack: 40, value: 180, desc: 'Explosive powder; ammo & throwables.' },
  { id: 'mat_volatile_oil', name: 'Volatile Oil', tier: 'uncommon', stack: 30, value: 160, desc: 'Fuel canisters & incendiaries.' },
  { id: 'mat_med', name: 'Med-Compound', tier: 'uncommon', stack: 30, value: 180, desc: 'Medical reagent.' },
  { id: 'mat_kevlar', name: 'Kevlar Weave', tier: 'uncommon', stack: 20, value: 200, desc: 'Reinforced fabric for Loadouts.' },
  { id: 'mat_std_parts', name: 'Standard Weapon Parts', tier: 'uncommon', stack: 20, value: 220, desc: 'Tier 2 gun & attachment parts.' },
  { id: 'mat_rune_stone', name: 'Rune Stone', tier: 'uncommon', stack: 25, value: 220, desc: 'Blank carved stone for Magic Runes.' },
  { id: 'mat_circuit', name: 'Circuit Core', tier: 'uncommon', stack: 20, value: 250, desc: 'Electronics salvaged from machines.' },
  { id: 'quest_heart_seed', name: 'Heart Seed', tier: 'rare', stack: 5, value: 400, desc: 'Nest heart seed (Roots quest / Heartbloom).' },
  { id: 'mat_crystal', name: 'Mana Crystal', tier: 'rare', stack: 20, value: 450, desc: 'Arcane crystal; used for magic and armor.' },
  { id: 'mat_alloy', name: 'Reinforced Alloy', tier: 'rare', stack: 20, value: 500, desc: 'High-strength metal.' },
  { id: 'mat_prec_parts', name: 'Precision Weapon Parts', tier: 'rare', stack: 15, value: 550, desc: 'Tier 3 gun & attachment parts.' },
  { id: 'mat_servo', name: 'Micro-Servo', tier: 'rare', stack: 10, value: 750, desc: 'Actuators & rotors for Drones.' },
  { id: 'mat_void', name: 'Void Essence', tier: 'epic', stack: 10, value: 1000, desc: 'High-tier void material.' },
  { id: 'mat_carbon', name: 'Carbon Mesh', tier: 'epic', stack: 10, value: 1100, desc: 'High-tier fabric for Epic/Legendary Loadouts.' },
  { id: 'mat_master_parts', name: 'Masterwork Weapon Parts', tier: 'epic', stack: 10, value: 1200, desc: 'Tier 4 gun & attachment parts.' },
  { id: 'mat_ai', name: 'AI Processor', tier: 'epic', stack: 5, value: 1800, desc: 'Targeting brain for Drones.' },
  { id: 'mat_titan', name: 'Titan Core', tier: 'legendary', stack: 3, value: 5000, desc: 'Ultra-rare power core.' },
  { id: 'mat_relic', name: 'Arcane Relic', tier: 'legendary', stack: 3, value: 5000, desc: 'Ancient magical focus.' },
];
MATERIALS.forEach((m) => def({ type: 'material', icon: `mt_${m.id.replace(/^mat_|^quest_/, '')}`, weight: 0.15, ...m }));

// ---------------------------------------------------------------- Ammo
[
  { id: 'ammo_light', name: 'Light Rounds', ammoType: 'light', value: 2, weight: 0.012, stack: 120 },
  { id: 'ammo_shell', name: 'Shells', ammoType: 'shell', value: 4, weight: 0.03, stack: 40 },
  { id: 'ammo_rifle', name: 'Rifle Rounds', ammoType: 'rifle', value: 3, weight: 0.018, stack: 90 },
  { id: 'ammo_heavy', name: 'Heavy Ammo', ammoType: 'heavy', tier: 'uncommon', value: 12, weight: 0.05, stack: 30 },
  { id: 'ammo_fuel', name: 'Fuel Canister', ammoType: 'fuel', value: 1, weight: 0.01, stack: 200 },
  { id: 'ammo_grenade', name: 'Launcher Shells', ammoType: 'grenade', value: 20, weight: 0.3, stack: 12 },
].forEach((a) => def({ type: 'ammo', tier: a.tier || 'common', icon: `a_${a.ammoType}`, desc: 'Ammunition.', ...a }));

// ---------------------------------------------------------------- Keys
def({ id: 'key_supply', type: 'key', name: 'Supply Locker Key', tier: 'uncommon', icon: 'key', weight: 0.1, value: 600, stack: 3, dropOnly: true, desc: 'Opens locked supply locker rooms (consumables, ammo, materials).' });
def({ id: 'key_hatch', type: 'key', name: 'Hatch Key', tier: 'rare', icon: 'key_hatch', weight: 0.1, value: 2650, stack: 3, desc: 'Opens an escape hatch for 30 seconds; anyone can extract while open. Consumed on use.' });
def({ id: 'key_armory', type: 'key', name: 'Armory Key', tier: 'rare', icon: 'key', weight: 0.1, value: 3500, stack: 1, dropOnly: true, desc: 'Opens unique Armory rooms (guns, attachments, armor, loadouts).' });
def({ id: 'key_arcane', type: 'key', name: 'Arcane Seal Key', tier: 'rare', icon: 'key', weight: 0.1, value: 3500, stack: 1, dropOnly: true, desc: 'Opens unique Arcane Shrine rooms (spells, runes, mana flasks).' });
def({ id: 'key_boss', type: 'key', name: 'Boss Key', tier: 'epic', icon: 'key', weight: 0.1, value: 6500, stack: 1, dropOnly: true, desc: 'Opens that map\'s main Vault room. Map-specific (Drill Colossus / Rootmother / Tomb Lich).' });
def({ id: 'key_master', type: 'key', name: 'Master Skeleton Key', tier: 'legendary', icon: 'key', weight: 0.1, value: 14000, stack: 1, dropOnly: true, uses: 3, desc: 'Opens any locked door, cache, or hatch. 3 uses.' });

// ---------------------------------------------------------------- Crowbar (fixed)
def({
  id: CROWBAR_ID, type: 'melee', name: 'Rusty Crowbar', tier: 'common', icon: 'w_melee', element: 'physical',
  weight: 1.5, value: 0, fixed: true,
  stats: { dmg: 14, swing: 0.45, range: 22, breach: 1.0, knock: 120 },
  desc: 'Always carried. V to wield, F to bash. Breaches jammed doors and sealed caches (hold E).',
});

// ---------------------------------------------------------------- Guns (exact stats)
const GUNS = [
  { id: 'gun_scrap_smg', name: 'Scrap SMG', tier: 'common', gunType: 'smg', role: 'Close-range spray',
    stats: { dmg: 6, pellets: 1, rof: 9, mag: 16, reload: 1.5, spread: 16, range: 150, speed: 400, noise: 140, ammo: 'light', ap: 0, knock: 40 },
    slots: ['barrel', 'magazine', 'stock', 'grip'], sfx: 'pistol', icon: 'w_pistol', weight: 2.2 },
  { id: 'gun_rusty_carbine', name: 'Rusty Carbine', tier: 'common', gunType: 'carbine', role: 'Mid-range workhorse',
    stats: { dmg: 13, pellets: 1, rof: 4.5, mag: 20, reload: 1.8, spread: 5, range: 240, speed: 480, noise: 180, ammo: 'rifle', ap: 0, knock: 50 },
    slots: ['barrel', 'magazine', 'stock', 'grip'], sfx: 'rifle', icon: 'w_rifle', weight: 3.4 },
  { id: 'gun_iron_slugger', name: 'Iron Slugger', tier: 'common', gunType: 'heavy', role: 'Slow, hard-hitting',
    stats: { dmg: 34, pellets: 1, rof: 0.9, mag: 4, reload: 3.2, spread: 4, range: 210, speed: 420, noise: 220, ammo: 'heavy', ap: 0.25, knock: 140 },
    slots: ['barrel', 'stock'], sfx: 'rifle', icon: 'w_rifle', weight: 4.5 },
  { id: 'gun_service_pistol', name: 'Service Pistol', tier: 'uncommon', gunType: 'pistol', role: 'Sidearm',
    stats: { dmg: 14, pellets: 1, rof: 4.0, mag: 12, reload: 1.1, spread: 3.5, range: 200, speed: 450, noise: 120, ammo: 'light', ap: 0, knock: 55 },
    slots: ['barrel', 'magazine', 'grip'], sfx: 'pistol', icon: 'w_pistol', weight: 1.6 },
  { id: 'gun_repulsor', name: 'Repulsor Shotgun', tier: 'uncommon', gunType: 'shotgun', role: 'Control / knockback',
    stats: { dmg: 8, pellets: 4, rof: 0.9, mag: 4, reload: 2.0, spread: 22, range: 110, speed: 360, noise: 200, ammo: 'shell', ap: 0, knock: 280 },
    slots: ['barrel', 'magazine', 'stock', 'grip'], sfx: 'shotgun', icon: 'w_shotgun', weight: 3.6 },
  { id: 'gun_trench_smg', name: 'Trench SMG', tier: 'uncommon', gunType: 'smg', role: 'Controlled automatic',
    stats: { dmg: 10, pellets: 1, rof: 7.0, mag: 24, reload: 1.5, spread: 7, range: 185, speed: 420, noise: 150, ammo: 'light', ap: 0, knock: 45 },
    slots: ['barrel', 'magazine', 'stock', 'grip'], sfx: 'pistol', icon: 'w_pistol', weight: 2.4 },
  { id: 'gun_twin_fang', name: 'Twin Fang Pistols', tier: 'rare', gunType: 'dual_pistol', role: 'Consistent pressure',
    stats: { dmg: 13, pellets: 1, rof: 7, mag: 18, reload: 1.9, spread: 5, range: 195, speed: 440, noise: 130, ammo: 'light', ap: 0, knock: 50 },
    slots: ['barrel_l', 'magazine_l', 'grip_l', 'barrel_r', 'magazine_r', 'grip_r'],
    slotsL: ['barrel', 'magazine', 'grip'], slotsR: ['barrel', 'magazine', 'grip'],
    sfx: 'pistol', icon: 'w_pistol', weight: 2.8 },
  { id: 'gun_tri_shot', name: 'Tri-Shot Rifle', tier: 'rare', gunType: 'burst', role: 'Burst fire',
    stats: { dmg: 14, pellets: 1, burst: 3, rof: 1.8, mag: 24, reload: 1.8, spread: 3, range: 255, speed: 520, noise: 190, ammo: 'rifle', ap: 0.15, knock: 55 },
    slots: ['barrel', 'magazine', 'stock', 'grip'], sfx: 'rifle', icon: 'w_rifle', weight: 3.8 },
  { id: 'gun_vanguard', name: 'Vanguard Rifle', tier: 'rare', gunType: 'marksman', role: 'Precision',
    stats: { dmg: 24, pellets: 1, rof: 3.2, mag: 12, reload: 1.7, spread: 0.5, range: 300, speed: 560, noise: 170, ammo: 'rifle', ap: 0.25, knock: 60 },
    slots: ['barrel', 'magazine', 'stock', 'grip'], sfx: 'rifle', icon: 'w_rifle', weight: 3.6 },
  { id: 'gun_inferno', name: 'Inferno Torch', tier: 'epic', gunType: 'flamer', role: 'Sustained pressure',
    stats: { dmg: 5, pellets: 1, rof: 12, mag: 45, reload: 2.5, spread: 12, range: 95, speed: 170, noise: 110, ammo: 'fuel', ap: 0, knock: 10, burn: true, element: 'fire' },
    slots: ['magazine'], sfx: 'flame', icon: 'w_flamer', weight: 5.5, element: 'fire' },
  { id: 'gun_riot', name: 'Riot Sweeper', tier: 'epic', gunType: 'auto_shotgun', role: 'Close-range clear',
    stats: { dmg: 7, pellets: 5, rof: 3.2, mag: 10, reload: 2.2, spread: 18, range: 115, speed: 380, noise: 210, ammo: 'shell', ap: 0.15, knock: 120 },
    slots: ['barrel', 'magazine', 'stock', 'grip'], sfx: 'shotgun', icon: 'w_shotgun', weight: 4.2 },
  { id: 'gun_thumper', name: 'Thumper Launcher', tier: 'epic', gunType: 'launcher', role: 'Group clear / area denial',
    stats: { dmg: 58, pellets: 1, rof: 0.8, mag: 3, reload: 2.7, spread: 3, range: 220, speed: 260, noise: 280, ammo: 'grenade', ap: 0.25, knock: 220, explosive: 48 },
    slots: ['magazine', 'stock'], sfx: 'launcher', icon: 'w_launcher', weight: 6.0 },
  { id: 'gun_vulcan', name: 'Vulcan Minigun', tier: 'legendary', gunType: 'minigun', role: 'Sustained fire',
    stats: { dmg: 10, pellets: 1, rof: 14, mag: 60, reload: 3.5, spread: 9, range: 230, speed: 500, noise: 240, ammo: 'rifle', ap: 0.15, knock: 40, spinUp: 1.2 },
    slots: ['barrel', 'magazine', 'grip'], sfx: 'rifle', icon: 'w_rifle', weight: 7.5 },
  { id: 'gun_skewer', name: 'Skewer Railgun', tier: 'legendary', gunType: 'railgun', role: 'Line piercing',
    stats: { dmg: 115, pellets: 1, rof: 0.55, mag: 3, reload: 3.0, spread: 0, range: 360, speed: 900, noise: 260, ammo: 'heavy', ap: 0.75, knock: 100, charge: 1.1, pierceEnemies: true },
    slots: ['barrel', 'stock', 'grip'], sfx: 'rifle', icon: 'w_rifle', weight: 6.8 },
  { id: 'gun_ricochet', name: 'Ricochet Rifle', tier: 'special', gunType: 'ricochet', role: 'Ricochet', dropOnly: true,
    stats: { dmg: 32, pellets: 1, rof: 3.5, mag: 12, reload: 1.9, spread: 1, range: 320, speed: 540, noise: 180, ammo: 'rifle', ap: 0.2, knock: 55, bounces: 3 },
    slots: ['barrel', 'magazine', 'stock', 'grip'], sfx: 'rifle', icon: 'w_rifle', weight: 3.9 },
  { id: 'gun_harpoon', name: 'Harpoon Grapple', tier: 'special', gunType: 'harpoon', role: 'Pull / displacement', dropOnly: true,
    stats: { dmg: 36, pellets: 1, rof: 0.8, mag: 4, reload: 2.2, spread: 1, range: 230, speed: 480, noise: 160, ammo: 'heavy', ap: 0.15, knock: 40, pull: true },
    slots: ['barrel', 'stock', 'grip'], sfx: 'rifle', icon: 'w_rifle', weight: 4.0 },
];
GUNS.forEach((g) => def({
  type: 'gun', element: g.element || 'physical', value: 0, desc: g.role,
  ...g,
  stats: { ...g.stats },
}));

// ---------------------------------------------------------------- Magic (exact stats)
const RUNE_SLOTS_BY_TIER = { common: 1, uncommon: 2, rare: 2, epic: 3, legendary: 3, special: 4 };
const SPELLS = [
  { id: 'magic_firebolt', name: 'Firebolt', tier: 'common', spell: 'firebolt', element: 'fire', sfx: 'fire',
    stats: { dmg: 13, mana: 8, cast: 0.2, cooldown: 0.55, range: 200, noise: 80 }, desc: 'Basic firebolt. The only damage spell in Common magic.' },
  { id: 'magic_gust', name: 'Gust Wand', tier: 'common', spell: 'gust', element: 'arcane', sfx: 'cast_charge',
    stats: { dmg: 0, mana: 10, cast: 0.15, cooldown: 1.6, range: 120, noise: 90, knock: 280, slow: 0.35, slowDur: 3 }, desc: 'Pushes enemies back. No damage; slows after.' },
  { id: 'magic_bog', name: 'Bog Hex', tier: 'common', spell: 'bog', element: 'nature', sfx: 'nature',
    stats: { dmg: 0, mana: 14, cast: 0.25, cooldown: 3.5, range: 160, noise: 70, radius: 50, slow: 0.4, slowDur: 4 }, desc: 'Slows enemies in an area.' },
  { id: 'magic_fireball', name: 'Fireball', tier: 'uncommon', spell: 'fireball', element: 'fire', sfx: 'fire',
    stats: { dmg: 22, mana: 14, cast: 0.3, cooldown: 1.2, range: 200, noise: 120, radius: 36 }, desc: 'Bursts into a small explosion on impact.' },
  { id: 'magic_arc_bolt', name: 'Arc Bolt', tier: 'uncommon', spell: 'arc_bolt', element: 'lightning', sfx: 'lightning',
    stats: { dmg: 28, mana: 14, cast: 0.15, cooldown: 1.1, range: 220, noise: 140, instant: true }, desc: 'Instant single-target lightning. Does not chain.' },
  { id: 'magic_aegis', name: 'Aegis Wall', tier: 'uncommon', spell: 'aegis', element: 'arcane', sfx: 'cast_charge',
    stats: { dmg: 0, mana: 16, cast: 0.15, cooldown: 5.5, range: 90, noise: 60, wallTime: 1 }, desc: 'Blocks projectiles for 1s.' },
  { id: 'magic_mire', name: 'Mire Cloud', tier: 'rare', spell: 'mire', element: 'nature', sfx: 'nature',
    stats: { dmg: 6, mana: 18, cast: 0.25, cooldown: 3.5, range: 170, noise: 90, radius: 45, duration: 3, dps: true }, desc: 'Lingers and ticks poison damage.' },
  { id: 'magic_jolt', name: 'Jolt Spark', tier: 'rare', spell: 'jolt', element: 'lightning', sfx: 'lightning',
    stats: { dmg: 12, mana: 16, cast: 0.15, cooldown: 2.8, range: 185, noise: 100, stun: 0.8 }, desc: 'Briefly stuns one enemy.' },
  { id: 'magic_shatter', name: 'Shatter Ward', tier: 'rare', spell: 'shatter', element: 'arcane', sfx: 'cast_charge',
    stats: { dmg: 0, mana: 20, cast: 0.15, cooldown: 7, range: 0, noise: 50, absorbHits: 1, absorbDur: 4 }, desc: 'Absorbs the next attack, then breaks.' },
  { id: 'magic_siphon', name: 'Siphon Tome', tier: 'epic', spell: 'siphon', element: 'void', sfx: 'void',
    stats: { dmg: 36, mana: 24, cast: 0.8, cooldown: 5.5, range: 140, noise: 100, heal: 24, channel: true }, desc: 'Channel life from one enemy into you.' },
  { id: 'magic_seeker', name: 'Seeker Staff', tier: 'epic', spell: 'seeker', element: 'arcane', sfx: 'cast_charge',
    stats: { dmg: 44, mana: 20, cast: 0.3, cooldown: 1.2, range: 220, noise: 110, homing: 1.2 }, desc: 'Slow homing orb.' },
  { id: 'magic_nova', name: 'Nova Pulse', tier: 'epic', spell: 'nova', element: 'arcane', sfx: 'cast_charge',
    stats: { dmg: 32, mana: 22, cast: 0.2, cooldown: 4.5, range: 0, noise: 140, radius: 75, knock: 200 }, desc: 'Ring burst from your feet.' },
  { id: 'magic_chain', name: 'Chain Lightning', tier: 'legendary', spell: 'chain', element: 'lightning', sfx: 'lightning',
    stats: { dmg: 48, mana: 28, cast: 0.25, cooldown: 2.0, range: 210, noise: 160, chain: 4, chainFalloff: 0.2 }, desc: 'Jumps across 4 enemies; -20% damage per jump.' },
  { id: 'magic_chrono', name: 'Chrono Field', tier: 'legendary', spell: 'chrono', element: 'arcane', sfx: 'cast_charge',
    stats: { dmg: 0, mana: 30, cast: 0.2, cooldown: 10, range: 0, noise: 80, radius: 85, duration: 3.5, slow: 0.5 }, desc: 'Halves enemy speed, attack rate, and projectiles in area.' },
  { id: 'magic_veil', name: 'Veil of Shadows', tier: 'legendary', spell: 'veil', element: 'void', sfx: 'blink',
    stats: { dmg: 0, mana: 26, cast: 0.15, cooldown: 12, range: 0, noise: 40, duration: 5, invis: true }, desc: 'Invisible for 5s; cannot attack while active.' },
  { id: 'magic_quake', name: 'Quake', tier: 'special', spell: 'quake', element: 'earth', sfx: 'earth', dropOnly: true,
    stats: { dmg: 48, mana: 34, cast: 0.35, cooldown: 8, range: 0, noise: 180, radius: 90, slow: 0.35, slowDur: 4, roughTerrain: true }, desc: 'Cracks the floor; leaves rough terrain.' },
  { id: 'magic_charm', name: 'Charm', tier: 'special', spell: 'charm', element: 'arcane', sfx: 'cast_charge', dropOnly: true,
    stats: { dmg: 0, mana: 32, cast: 0.25, cooldown: 11, range: 200, noise: 90, duration: 5, charm: true }, desc: 'Forces one enemy to attack allies for 5s.' },
  { id: 'magic_dash', name: 'Dash Trail', tier: 'special', spell: 'dash', element: 'arcane', sfx: 'blink', dropOnly: true,
    stats: { dmg: 0, mana: 24, cast: 0.05, cooldown: 6.5, range: 120, noise: 70, dash: 120, slow: 0.45, slowDur: 3.5 }, desc: 'Dash that leaves a slowing trail.' },
];
SPELLS.forEach((s) => def({
  type: 'magic', school: s.spell, icon: `m_${s.element || 'arcane'}`, weight: 2.2, value: 0, runeSlots: RUNE_SLOTS_BY_TIER[s.tier],
  ...s,
}));

// ---------------------------------------------------------------- Gun attachments
function addMod(id, name, modType, tier, eff, desc, extra = {}) {
  def({
    id, type: 'mod', name, modType, tier, icon: `mod_${modType.replace(/_l$|_r$/, '')}`,
    weight: 0.3, stack: 1, value: 0, eff, desc, ...extra,
  });
}
const TIER_SEQ = ['common', 'uncommon', 'rare', 'epic'];
const SUP_NOISE = [-0.2, -0.4, -0.6, -0.8];
const SUP_RANGE = [-0.05, -0.1, -0.15, -0.2];
TIER_SEQ.forEach((tier, i) => addMod(`mod_suppressor_${i}`, i ? `${['', 'Improved ', 'Advanced ', 'Elite '][i]}Suppressor` : 'Suppressor', 'barrel', tier,
  { noise: SUP_NOISE[i], range: SUP_RANGE[i] }, `${Math.round(SUP_NOISE[i] * -100)}% noise · ${Math.round(SUP_RANGE[i] * -100)}% range`));
const COMP = [-0.2, -0.35, -0.55, -0.75];
TIER_SEQ.forEach((tier, i) => addMod(`mod_compensator_${i}`, i ? `${['', 'Improved ', 'Advanced ', 'Elite '][i]}Compensator` : 'Compensator', 'barrel', tier,
  { spread: COMP[i] }, `${Math.round(COMP[i] * -100)}% spread`));
const EXTB = [0.1, 0.15, 0.2, 0.25];
TIER_SEQ.forEach((tier, i) => addMod(`mod_extended_barrel_${i}`, i ? `${['', 'Improved ', 'Advanced ', 'Elite '][i]}Extended Barrel` : 'Extended Barrel', 'barrel', tier,
  { range: EXTB[i], speed: 0.05 }, `+${Math.round(EXTB[i] * 100)}% range · +5% projectile speed`));
addMod('mod_rifled_bore', 'Rifled Bore', 'barrel', 'epic', { dmg: 0.15, ap: 0.15 }, '+15% damage · +15% armor pierce');

const MAG_TIERS = ['uncommon', 'rare', 'epic'];
[[8, 12, 16], [4, 8, 12]].forEach((vals, kind) => {
  const idBase = kind === 0 ? 'mod_ext_light' : 'mod_ext_medium';
  const nameBase = kind === 0 ? 'Extended Light Mag' : 'Extended Medium Mag';
  const ammo = kind === 0 ? 'light' : 'rifle';
  MAG_TIERS.forEach((tier, i) => addMod(`${idBase}_${i}`, `${['', 'Improved ', 'Advanced '][i]}${nameBase}`.replace(/^ /, '') || nameBase, 'magazine', tier,
    { magFlat: vals[i] }, `+${vals[i]} ammo capacity`, { ammoTypes: [ammo] }));
});
[[0.1, 0.25, 0.4], [0.1, 0.18, 0.25]].forEach((vals, kind) => {
  const idBase = kind === 0 ? 'mod_speed_light' : 'mod_speed_medium';
  const nameBase = kind === 0 ? 'Speed Light Mag' : 'Speed Medium Mag';
  const ammo = kind === 0 ? 'light' : 'rifle';
  MAG_TIERS.forEach((tier, i) => addMod(`${idBase}_${i}`, i ? `${['', 'Improved ', 'Advanced '][i]}${nameBase}` : nameBase, 'magazine', tier,
    { reload: -vals[i] }, `+${Math.round(vals[i] * 100)}% reload speed`, { ammoTypes: [ammo] }));
});
[[2, 4, 6], [0.12, 0.22, 0.35]].forEach((vals, kind) => {
  const idBase = kind === 0 ? 'mod_ext_shell' : 'mod_speed_shell';
  const nameBase = kind === 0 ? 'Extended Shell Tube' : 'Speed Shell Loader';
  MAG_TIERS.forEach((tier, i) => addMod(`${idBase}_${i}`, i ? `${['', 'Improved ', 'Advanced '][i]}${nameBase}` : nameBase, 'magazine', tier,
    kind === 0 ? { magFlat: vals[i] } : { reload: -vals[i] },
    kind === 0 ? `+${vals[i]} shell capacity` : `+${Math.round(vals[i] * 100)}% reload speed`,
    { ammoTypes: ['shell'] }));
});
[[15, 30, 45], [0.15, 0.25, 0.35]].forEach((vals, kind) => {
  const idBase = kind === 0 ? 'mod_ext_fuel' : 'mod_press_fuel';
  const nameBase = kind === 0 ? 'Extended Fuel Tank' : 'Pressurized Fuel Tank';
  MAG_TIERS.forEach((tier, i) => {
    const eff = kind === 0 ? { magFlat: vals[i] } : { reload: -vals[i], range: [0.1, 0.18, 0.25][i] };
    addMod(`${idBase}_${i}`, i ? `${['', 'Improved ', 'Advanced '][i]}${nameBase}` : nameBase, 'magazine', tier, eff,
      kind === 0 ? `+${vals[i]} fuel capacity` : `+${Math.round(vals[i] * 100)}% reload · +${Math.round([0.1, 0.18, 0.25][i] * 100)}% flame range`,
      { ammoTypes: ['fuel'] });
  });
});
[[1, 2, 3], [0.1, 0.2, 0.3]].forEach((vals, kind) => {
  const idBase = kind === 0 ? 'mod_ext_grenade' : 'mod_speed_grenade';
  const nameBase = kind === 0 ? 'Extended Grenade Drum' : 'Speed Grenade Loader';
  MAG_TIERS.forEach((tier, i) => addMod(`${idBase}_${i}`, i ? `${['', 'Improved ', 'Advanced '][i]}${nameBase}` : nameBase, 'magazine', tier,
    kind === 0 ? { magFlat: vals[i] } : { reload: -vals[i] },
    kind === 0 ? `+${vals[i]} grenade capacity` : `+${Math.round(vals[i] * 100)}% reload speed`,
    { ammoTypes: ['grenade'] }));
});

const STAB = [-0.15, -0.25, -0.35, -0.5];
TIER_SEQ.forEach((tier, i) => addMod(`mod_stabilizer_${i}`, i ? `${['', 'Improved ', 'Advanced ', 'Elite '][i]}Stabilizer Stock` : 'Stabilizer Stock', 'stock', tier,
  { recoil: STAB[i] }, `${Math.round(STAB[i] * -100)}% recoil`));
[[-0.2, -0.3, -0.4]].forEach((vals) => {
  MAG_TIERS.forEach((tier, i) => addMod(`mod_heavy_stock_${i}`, i ? `${['', 'Improved ', 'Advanced '][i]}Heavy Stock` : 'Heavy Stock', 'stock', tier,
    { moveSpread: vals[i], moveSpeed: -0.05 }, `${Math.round(vals[i] * -100)}% spread while moving · -5% move speed`));
});
addMod('mod_bump_stock', 'Bump Stock', 'stock', 'legendary', { rof: 0.25, recoil: 0.2 }, '+25% fire rate · +20% recoil');

const VERT = [-0.15, -0.25, -0.35, -0.45];
TIER_SEQ.forEach((tier, i) => addMod(`mod_vertical_${i}`, i ? `${['', 'Improved ', 'Advanced ', 'Elite '][i]}Vertical Foregrip` : 'Vertical Foregrip', 'grip', tier,
  { spread: VERT[i], recoil: VERT[i] }, `${Math.round(VERT[i] * -100)}% spread & recoil`));
[[0.08, 0.14, 0.2]].forEach((vals) => {
  MAG_TIERS.forEach((tier, i) => addMod(`mod_tactical_${i}`, i ? `${['', 'Improved ', 'Advanced '][i]}Tactical Grip` : 'Tactical Grip', 'grip', tier,
    { reload: -vals[i], recoil: -0.1 }, `+${Math.round(vals[i] * 100)}% reload · -10% recoil`));
});
TIER_SEQ.forEach((tier, i) => addMod(`mod_angled_${i}`, i ? `${['', 'Improved ', 'Advanced ', 'Elite '][i]}Angled Grip` : 'Angled Grip', 'grip', tier,
  { recoilRecovery: VERT[i], charge: VERT[i] }, `${Math.round(VERT[i] * -100)}% recoil recovery & charge/spin-up`));

// Special magic-enhanced attachments
addMod('mod_arcane_barrel', 'Arcane Barrel', 'barrel', 'special', { arcaneBurn: 8, speed: 0.15, bounceBonus: 1 }, 'Hits apply arcane burn (+8 over 2s) · +15% projectile speed · +1 bounce on ricochet', { dropOnly: true });
addMod('mod_mana_siphon', 'Mana-Siphon Mag', 'magazine', 'special', { manaOnHit: 3, manaReloadBoost: 0.4, manaReloadCost: 10 }, 'Each hit restores 3 mana · reload spends 10 mana for +40% reload', { dropOnly: true, ammoTypes: ['rifle'] });
addMod('mod_phase_stock', 'Phase Stock', 'stock', 'special', { fireMoveSpeed: 0.15, recoil: -0.25 }, '+15% move speed while firing · -25% recoil', { dropOnly: true });
addMod('mod_runic_grip', 'Runic Grip', 'grip', 'special', { everyNth: 3, empowerDmg: 0.35, empowerSlow: 0.2 }, 'Every 3rd shot empowered (+35% dmg & brief slow)', { dropOnly: true });

// ---------------------------------------------------------------- Magic Runes
function addRune(id, name, tier, eff, desc, kind = 'core', extra = {}) {
  def({ id, type: 'rune', name, tier, icon: 'rune', weight: 0.2, stack: 1, value: 0, eff, desc, runeKind: kind, ...extra });
}
/** @type {Array<[string, string, number[], (v: number) => object, (v: number) => string]>} */
const CORE = [
  ['power', 'Rune of Power', [0.05, 0.1, 0.15, 0.2], (v) => ({ dmg: v }), (v) => `+${Math.round(v * 100)}% spell damage`],
  ['efficiency', 'Rune of Efficiency', [-0.05, -0.1, -0.15, -0.2], (v) => ({ mana: v }), (v) => `${Math.round(v * -100)}% mana cost`],
  ['haste', 'Rune of Haste', [-0.05, -0.09, -0.13, -0.18], (v) => ({ cast: v, cooldown: v }), (v) => `${Math.round(v * -100)}% cooldown & cast`],
  ['reach', 'Rune of Reach', [0.08, 0.14, 0.2, 0.28], (v) => ({ range: v }), (v) => `+${Math.round(v * 100)}% spell range`],
  ['duration', 'Rune of Duration', [0.1, 0.18, 0.26, 0.35], (v) => ({ duration: v }), (v) => `+${Math.round(v * 100)}% effect duration`],
  ['expansion', 'Rune of Expansion', [0.08, 0.14, 0.2, 0.28], (v) => ({ radius: v }), (v) => `+${Math.round(v * 100)}% AoE radius`],
];
CORE.forEach(([key, name, vals, effFn, descFn]) => {
  TIER_SEQ.forEach((tier, i) => addRune(`rune_${key}_${i}`, i ? `${['', 'Greater ', 'Major ', 'Prime '][i]}${name}` : name, tier, effFn(vals[i]), descFn(vals[i])));
});
addRune('rune_echo', 'Rune of Echo', 'legendary', { echo: 0.12 }, '12% chance to double-cast for free', 'chase');
addRune('rune_overcharge', 'Rune of Overcharge', 'legendary', { dmg: 0.25, mana: 0.2 }, '+25% spell damage · +20% mana cost', 'chase');
addRune('rune_siphoning', 'Rune of Siphoning', 'special', { manaRefund: 0.12 }, 'Spell hits refund 12% of mana cost', 'chase', { dropOnly: true });
addRune('rune_splitting', 'Rune of Splitting', 'special', { split: 1, splitDmg: -0.1 }, 'Projectile spells fire +1 extra projectile (-10% dmg each)', 'chase', { dropOnly: true });

addRune('rune_drift', 'Drift Rune', 'uncommon', { range: 0.25, speed: -0.2 }, '+25% range · -20% projectile speed', 'tradeoff');
addRune('rune_blitz', 'Blitz Rune', 'uncommon', { speed: 0.3, range: -0.15 }, '+30% projectile speed · -15% range', 'tradeoff');
addRune('rune_nova', 'Nova Rune', 'rare', { radius: 0.25, dmg: -0.15 }, '+25% AoE radius · -15% spell damage', 'tradeoff');
addRune('rune_focus', 'Focus Rune', 'rare', { dmg: 0.22, radius: -0.2 }, '+22% spell damage · -20% AoE radius', 'tradeoff');
addRune('rune_barrage', 'Barrage Rune', 'rare', { cooldown: -0.2, mana: 0.2 }, '-20% cooldown · +20% mana cost', 'tradeoff');
addRune('rune_patience', 'Patience Rune', 'uncommon', { mana: -0.22, cooldown: 0.2 }, '-22% mana cost · +20% cooldown', 'tradeoff');
addRune('rune_linger', 'Linger Rune', 'rare', { duration: 0.35, cooldown: 0.2 }, '+35% effect duration · +20% cooldown', 'tradeoff');
addRune('rune_snap', 'Snap Rune', 'uncommon', { cast: -0.25, range: -0.12 }, '-25% cast time · -12% range', 'tradeoff');
addRune('rune_heavy_spell', 'Heavy Spell Rune', 'legendary', { dmg: 0.25, knock: 0.25, cast: 0.25 }, '+25% damage & knockback · +25% cast time', 'tradeoff');
addRune('rune_glass', 'Glass Conduit Rune', 'legendary', { dmg: 0.28, mana: -0.12, frailty: 0.15, frailtyDur: 1.5 }, '+28% dmg & -12% mana · take +15% dmg for 1.5s after cast', 'tradeoff');

// ---------------------------------------------------------------- Loadouts
const LOADOUT_BASE = {
  slots: [8, 10, 12, 14, 16],
  weightCap: [16, 21, 26, 31, 36],
  quickUse: [4, 4, 5, 5, 6],
  safeSlots: [1, 1, 1, 2, 2],
};
const ARCHETYPES = {
  shadow: {
    name: 'Shadow Loadout',
    bonusAt: (i) => ({ noise: -[0.1, 0.16, 0.22, 0.28, 0.35][i] }),
    desc: 'Reduced noise radius.',
  },
  heavy: {
    name: 'Heavy Loadout',
    bonusAt: (i) => ({ slots: [2, 3, 4, 5, 6][i], weight: [4, 5, 6, 7, 8][i], speed: -0.1, noise: 0.2 }),
    quickUseBonus: 1,
    desc: 'More slots and weight. Slower and louder. +1 quick-use.',
  },
  arcane: {
    name: 'Arcane Loadout',
    bonusAt: (i) => ({ mana: [10, 18, 26, 34, 45][i], manaRegen: [0.1, 0.16, 0.24, 0.32, 0.4][i] }),
    desc: 'More mana and faster mana regen.',
  },
  scout: {
    name: 'Scout Loadout',
    bonusAt: (i) => ({ speed: [0.03, 0.05, 0.07, 0.09, 0.11][i], stamina: [0.1, 0.16, 0.22, 0.28, 0.35][i] }),
    desc: 'Faster movement and stamina regen.',
  },
  medic: {
    name: 'Medic Loadout',
    bonusAt: (i) => ({ healUse: [0.08, 0.12, 0.16, 0.2, 0.25][i] }),
    quickUseBonus: 1,
    desc: 'Faster heal/consumable use. +1 quick-use.',
  },
  gunner: {
    name: 'Gunner Loadout',
    bonusAt: (i) => ({ reload: [0.04, 0.06, 0.08, 0.1, 0.13][i], ammoWeight: -[0.15, 0.22, 0.3, 0.38, 0.45][i] }),
    desc: 'Faster reloads; ammo weighs less.',
  },
};

def({
  id: 'kit_basic', type: 'kit', kitType: 'basic', kitTierIndex: -1, name: 'Free Loadout', tier: 'common',
  icon: 'k_basic', weight: 0, value: 0, slots: 10, weightCap: 12, bonus: {},
  quickUse: 3, quickUseBonus: 0, safeSlots: 0,
  desc: 'Default free starter loadout. 10 bag slots, 3 quick-use, Scrap armor set.',
});

for (const [kitType, arch] of Object.entries(ARCHETYPES)) {
  T.slice(0, 5).forEach((tier, i) => {
    const bonus = arch.bonusAt(i);
    const slotBonus = bonus.slots || 0;
    const wtBonus = bonus.weight || 0;
    const { slots: _s, weight: _w, ...restBonus } = bonus;
    def({
      id: `kit_${kitType}_${i}`,
      type: 'kit',
      kitType,
      kitTierIndex: i,
      name: `${['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'][i]} ${arch.name}`,
      tier,
      icon: `k_${kitType}`,
      weight: 0.5 + i * 0.1,
      value: 0,
      slots: LOADOUT_BASE.slots[i] + slotBonus,
      weightCap: LOADOUT_BASE.weightCap[i] + wtBonus,
      bonus: restBonus,
      quickUse: LOADOUT_BASE.quickUse[i],
      quickUseBonus: arch.quickUseBonus || 0,
      safeSlots: LOADOUT_BASE.safeSlots[i],
      desc: arch.desc,
    });
  });
}
def({
  id: 'kit_phantom', type: 'kit', kitType: 'phantom', kitTierIndex: 5, name: 'Phantom Loadout', tier: 'special',
  icon: 'k_shadow', weight: 1, value: 0, dropOnly: true,
  slots: 18, weightCap: 40, quickUse: 7, quickUseBonus: 0, safeSlots: 3,
  bonus: { noise: -0.5, speed: 0.12 },
  desc: '-50% noise · +12% move speed.',
});
def({
  id: 'kit_archmage', type: 'kit', kitType: 'archmage', kitTierIndex: 5, name: 'Archmage Loadout', tier: 'special',
  icon: 'k_arcane', weight: 1, value: 0, dropOnly: true,
  slots: 18, weightCap: 40, quickUse: 7, quickUseBonus: 0, safeSlots: 3,
  bonus: { mana: 60, manaRegen: 0.5, spellCd: -0.08 },
  desc: '+60 max mana · +50% mana regen · -8% spell cooldowns.',
});

// ---------------------------------------------------------------- Armor (Helmet / Vest / Boots)
// Dedicated armor/gem art is owned by the sprites pass; reuse existing icons so raids do not crash.
const ARMOR_ICON = { helmet: 'a_helmet', vest: 'a_vest', boots: 'a_boots' };
for (const p of ARMOR_PIECES) {
  const set = ARMOR_SETS[p.set];
  const clsName = classDisplayName(set?.cls);
  const sock = socketsForRarity(p.rarity);
  def({
    id: p.id,
    type: 'armor',
    armorSlot: p.slot,
    set: p.set,
    armorClass: set?.cls || 'starter',
    name: p.name,
    tier: p.rarity,
    icon: ARMOR_ICON[p.slot] || 'a_vest',
    weight: p.weight,
    value: p.value,
    def: p.def,
    durabilityMax: p.durabilityMax,
    sockets: sock,
    stats: p.stats || {},
    dropOnly: !!p.dropOnly,
    stack: 1,
    desc: `${clsName} · ${p.def} DEF · ${p.durabilityMax} durability${sock ? ` · ${sock} socket${sock > 1 ? 's' : ''}` : ''}. Set: ${set?.name || p.set}${set?.bonusText ? ` (${set.bonusText})` : ''}.`,
  });
}

// ---------------------------------------------------------------- Gemstones
const GEM_ICON = {
  ruby: 'gem_ruby', sapphire: 'gem_sapphire', amethyst: 'gem_amethyst',
  onyx: 'gem_onyx', emerald: 'gem_emerald', topaz: 'gem_topaz',
};
for (const [typeId, type] of Object.entries(GEM_TYPES)) {
  for (const [tierId, tier] of Object.entries(GEM_TIERS)) {
    const stats = type[tierId];
    const parts = [];
    if (stats.def) parts.push(`+${stats.def} DEF`);
    if (stats.hp) parts.push(`+${stats.hp} max HP`);
    if (stats.weaponDamage) parts.push(`+${Math.round(stats.weaponDamage * 100)}% weapon damage`);
    if (stats.spellDamage) parts.push(`+${Math.round(stats.spellDamage * 100)}% spell damage`);
    if (stats.mana) parts.push(`+${stats.mana} max mana`);
    if (stats.cooldownReduction) parts.push(`+${Math.round(stats.cooldownReduction * 100)}% CDR`);
    if (stats.critChance) parts.push(`+${Math.round(stats.critChance * 100)}% crit chance`);
    if (stats.critDamage) parts.push(`+${Math.round(stats.critDamage * 100)}% crit damage`);
    if (stats.moveSpeed) parts.push(`+${Math.round(stats.moveSpeed * 100)}% move speed`);
    if (stats.staminaRegen) parts.push(`+${Math.round(stats.staminaRegen * 100)}% stamina regen`);
    def({
      id: `gem_${typeId}_${tierId}`,
      type: 'gem',
      gemType: typeId,
      gemTier: tierId,
      name: `${tier.label} ${type.name}`,
      tier: tier.rarity,
      icon: GEM_ICON[typeId] || 'gem_ruby',
      weight: tier.weight,
      value: tier.value,
      stack: tier.stack,
      stats,
      desc: `Socket into Rare+ armor. ${parts.join(' · ')}.`,
    });
  }
}

// ---------------------------------------------------------------- Consumables
const CONSUMABLES = [
  { id: 'c_bandage', name: 'Bandage', tier: 'common', weight: 0.2, stack: 5, use: { healOverTime: 30, time: 4 }, desc: 'Heals 30 HP over 4s.' },
  { id: 'c_medkit', name: 'Medkit', tier: 'uncommon', weight: 0.6, stack: 3, use: { heal: 100, useTime: 1.5 }, desc: 'Heals 100 HP (1.5s use).' },
  { id: 'c_heartbloom', name: 'Heartbloom', tier: 'legendary', weight: 0.35, stack: 2, use: { healOverTime: 240, time: 60 }, desc: 'Heals 4 HP/s for 60s (240 HP total).' },
  { id: 'c_mana', name: 'Mana Vial', tier: 'uncommon', weight: 0.3, stack: 5, use: { mana: 50 }, desc: 'Restores 50 mana.' },
  { id: 'c_mana_g', name: 'Greater Mana Flask', tier: 'epic', weight: 0.4, stack: 3, use: { mana: 110, manaRegenBoost: 0.3, manaRegenDur: 10 }, desc: 'Restores 110 mana · +30% mana regen for 10s.' },
  { id: 'c_stim', name: 'Stim Shot', tier: 'uncommon', weight: 0.2, stack: 4, use: { stamina: 100, haste: 5, hasteMul: 0.2 }, desc: 'Full stamina · +20% move speed for 5s.' },
  { id: 'c_antidote', name: 'Antidote', tier: 'uncommon', weight: 0.2, stack: 4, use: { antidote: 30 }, desc: 'Poison / miasma immunity for 30s.' },
  { id: 'c_field_dressing', name: 'Field Dressing', tier: 'rare', weight: 0.15, stack: 8, hideoutOnly: true, use: { healOverTime: 60, time: 3 }, desc: 'Workbench · heals 60 HP over 3s.' },
  { id: 'c_restorative_tonic', name: 'Restorative Tonic', tier: 'rare', weight: 0.25, stack: 6, hideoutOnly: true, use: { heal: 40, mana: 40 }, desc: 'Workbench · restores 40 HP and 40 mana.' },
  { id: 'c_emergency_kit', name: 'Emergency Kit', tier: 'rare', weight: 0.35, stack: 5, hideoutOnly: true, use: { heal: 100, useTime: 0.8 }, desc: 'Workbench · heals 100 HP after 0.8s.' },
  { id: 'c_scouts_elixir', name: "Scout's Elixir", tier: 'rare', weight: 0.25, stack: 5, hideoutOnly: true, use: { stamina: 100, mana: 50, antidote: 20 }, desc: 'Workbench · full stamina, 50 mana, 20s poison/miasma immunity.' },
  { id: 'c_flare', name: 'Flare', tier: 'common', weight: 0.2, stack: 6, use: { throw: 'flare' }, tags: ['throwable'], desc: 'Throwable · lights area for 20s; enemies investigate.' },
  { id: 'c_frag', name: 'Frag Grenade', tier: 'uncommon', weight: 0.5, stack: 4, use: { throw: 'frag' }, tags: ['throwable'], desc: 'Throwable · 55 explosive dmg in 55px radius, loud.' },
  { id: 'c_smoke', name: 'Smoke Bomb', tier: 'rare', weight: 0.4, stack: 3, use: { throw: 'smoke' }, tags: ['throwable'], desc: 'Throwable · blocks sight for 10s.' },
  { id: 'c_stun', name: 'Stun Charge', tier: 'rare', weight: 0.4, stack: 3, use: { throw: 'stun' }, tags: ['throwable'], desc: 'Throwable · 1.5s stun in 65px radius.' },
  { id: 'c_incendiary', name: 'Incendiary Flask', tier: 'epic', weight: 0.45, stack: 3, use: { throw: 'incendiary' }, tags: ['throwable'], desc: 'Throwable · burning floor (10 fire dmg/s for 5s, 55px).' },
];
CONSUMABLES.forEach((c) => def({ type: 'consumable', icon: `c_${c.id.slice(2)}`, value: 0, tags: c.tags || ['consumable'], ...c }));

def({
  id: 'tool_trap', type: 'tool', toolType: 'trap', name: 'Spike Trap', tier: 'uncommon', icon: 't_trap',
  weight: 1.0, value: 0, stack: 1, charges: 3, slots: [], tags: ['tool'],
  desc: 'Place on floor; roots & deals 25 dmg to first enemy. 3 charges.',
});

// ---------------------------------------------------------------- Drones
def({
  id: 'drone_epic', type: 'drone', name: 'Epic Drone', tier: 'epic', icon: 'drone', weight: 3.5, value: 0, stack: 1,
  moduleSlots: 1, attachSlots: 1, maxHp: 120, repairRate: 3, tags: ['tool', 'drone'],
  desc: 'Modular drone. 1 module slot · 1 drone attachment slot. Quick-use deploy; dies permanently on destruction.',
});
def({
  id: 'drone_legendary', type: 'drone', name: 'Legendary Drone', tier: 'legendary', icon: 'drone', weight: 4.0, value: 0, stack: 1,
  moduleSlots: 2, attachSlots: 2, maxHp: 180, repairRate: 6, tags: ['tool', 'drone'],
  desc: 'Modular drone. 2 module slots · 2 drone attachment slots.',
});

const DRONE_MODULES = [
  { id: 'drone_mod_turret', name: 'Turret Module', tier: 'rare', ammo: 'rifle', desc: 'Auto-fires using Rifle Rounds in its ammo slot.' },
  { id: 'drone_mod_medic', name: 'Medic Module', tier: 'epic', healCap: 150, desc: 'Heal pulses from loaded healing items; fill bar caps at 150 HP.' },
  { id: 'drone_mod_shield', name: 'Drone Bulwark Module', tier: 'epic', bulwarkDef: 20, desc: 'While the drone is active, owner gains +20 DEF.' },
  { id: 'drone_mod_scout', name: 'Scout Module', tier: 'legendary', fogClear: true, desc: 'Removes fog of war; highlights nearby enemies and loot.' },
  { id: 'drone_mod_collector', name: 'Collector Module', tier: 'rare', storage: 4, desc: 'Auto-picks ground loot into 4 Drone storage slots.' },
  { id: 'drone_mod_zapper', name: 'Arc Zapper Module', tier: 'legendary', manaCost: 20, dmg: 45, cooldown: 3.5, desc: 'Zaps nearest enemy for 45 dmg + brief slow/mini-stun; costs 20 player mana.' },
];
DRONE_MODULES.forEach((m) => def({
  type: 'drone_module', icon: 'mod_grip', weight: 0.8, stack: 1, value: 0, modAttachSlots: 2, ...m,
}));

function addDroneAtt(id, name, tiers, effs, descs) {
  const tierList = Array.isArray(tiers) ? tiers : [tiers];
  tierList.forEach((tier, i) => def({
    id: tierList.length > 1 ? `${id}_${i}` : id,
    type: 'drone_attach', name: tierList.length > 1 && i ? `${name} ${['', 'II'][i] || 'II'}` : name,
    tier, icon: 'mod_stock', weight: 0.4, stack: 1, value: 0, eff: effs[i], desc: descs[i],
  }));
}
addDroneAtt('drone_att_hull', 'Reinforced Hull', ['rare', 'epic'], [{ hp: 0.3 }, { hp: 0.6 }], ['+30% Drone max HP', '+60% Drone max HP']);
addDroneAtt('drone_att_thruster', 'Thruster Pack', ['rare', 'epic'], [{ speed: 0.25 }, { speed: 0.5 }], ['+25% move / tighter follow', '+50% move / tighter follow']);
addDroneAtt('drone_att_stealth', 'Stealth Rotors', ['rare', 'epic'], [{ aggro: -0.4 }, { aggro: -0.75 }], ['-40% enemy aggro on Drone', '-75% enemy aggro on Drone']);
addDroneAtt('drone_att_nano', 'Nano-Repair Frame', ['epic', 'legendary'], [{ regen: 2 }, { regen: 4 }], ['Regen 2 HP/s after 8s OOC', 'Regen 4 HP/s after 8s OOC']);
addDroneAtt('drone_att_shield', 'Drone Armor Plating', ['epic', 'legendary'], [{ def: 40 }, { def: 80 }], ['Drone gains 40 DEF (28.6% DR)', 'Drone gains 80 DEF (44.4% DR)']);
addDroneAtt('drone_att_decoy', 'Decoy Beacon', 'epic', [{ decoy: true }], ['Draws nearby enemy aggro onto the Drone']);
addDroneAtt('drone_att_recall', 'Emergency Recall', 'epic', [{ recall: true }], ['Auto-despawns at 1 HP once per raid']);
addDroneAtt('drone_att_sd', 'Self-Destruct Core', 'legendary', [{ explode: 80, explodeR: 70 }], ['On death: 80 dmg + stun in 70px']);

function addDroneMatt(id, name, tiers, fits, effs, descs) {
  const tierList = Array.isArray(tiers) ? tiers : [tiers];
  tierList.forEach((tier, i) => def({
    id: tierList.length > 1 ? `${id}_${i}` : id,
    type: 'drone_mod_attach', name: tierList.length > 1 && i ? `${name} ${['', 'II'][i] || 'II'}` : name,
    tier, icon: 'mod_grip', weight: 0.25, stack: 1, value: 0, fits, eff: effs[i], desc: descs[i],
  }));
}
addDroneMatt('drone_matt_overclock', 'Overclock Chip', ['rare', 'epic'], 'any', [{ cd: -0.15 }, { cd: -0.3 }], ['-15% module cooldown', '-30% module cooldown']);
addDroneMatt('drone_matt_sensor', 'Extended Sensor', ['rare', 'epic'], 'any', [{ range: 0.2 }, { range: 0.4 }], ['+20% range', '+40% range']);
addDroneMatt('drone_matt_hv', 'High-Velocity Barrel', ['rare', 'epic'], 'drone_mod_turret', [{ dmg: 0.15 }, { dmg: 0.3 }], ['+15% shot damage', '+30% shot damage']);
addDroneMatt('drone_matt_hopper', 'Ammo Hopper', ['rare', 'epic'], 'drone_mod_turret', [{ ammoCap: 0.5 }, { ammoCap: 1.0 }], ['+50% Turret ammo capacity', '+100% Turret ammo capacity']);
addDroneMatt('drone_matt_bio', 'Bio-Efficiency Core', ['epic', 'legendary'], 'drone_mod_medic', [{ healEff: 0.2 }, { healEff: 0.4 }], ['+20% heal value', '+40% heal value']);
addDroneMatt('drone_matt_cap', 'Reinforced Chassis', ['epic', 'legendary'], 'drone_mod_shield', [{ defMul: 0.25, hpMul: 0.10 }, { defMul: 0.50, hpMul: 0.20 }], ['+25% drone DEF, +10% drone max HP', '+50% drone DEF, +20% drone max HP']);
// Alias legendary name for Capacitor Bank II → Servo Matrix
if (ITEMS.drone_matt_cap_1) {
  ITEMS.drone_matt_cap_1.name = 'Servo Matrix';
  ITEMS.drone_matt_cap_1.desc = '+50% drone DEF, +20% drone max HP';
}
addDroneMatt('drone_matt_tracker', 'Threat Tracker', 'legendary', 'drone_mod_scout', [{ wallHack: true }], ['Highlights enemies/loot through walls at wider range']);
addDroneMatt('drone_matt_chain', 'Arc Chain Coil', 'legendary', 'drone_mod_zapper', [{ chain: 1, manaCost: -0.2 }], ['Zap chains +1 · -20% mana cost']);
addDroneMatt('drone_matt_cargo', 'Expanded Cargo Bay', ['rare', 'epic'], 'drone_mod_collector', [{ storage: 2 }, { storage: 4 }], ['+2 Drone storage slots', '+4 Drone storage slots']);

def({ id: 'lore_page', type: 'lore', name: 'Journal Page', tier: 'uncommon', icon: 'lore', weight: 0.05, value: 30, stack: 1, desc: 'A torn page. Reading it adds it to your Field Journal.' });

// ---------------------------------------------------------------- Helpers
export function rebuildDerivedItems() {
  // Explicit item defs — nothing to rebuild. Kept for editor compatibility.
}

export function makeItem(id, qty = 1, extra = {}) {
  const d = ITEMS[id];
  if (!d) throw new Error('Unknown item ' + id);
  const it = { uid: uid(), id, qty: Math.max(1, qty) };
  if (d.type === 'gun') {
    if (d.gunType === 'dual_pistol' || d.id === 'gun_twin_fang') {
      const n = (d.slotsL || ['barrel', 'magazine', 'grip']).length;
      it.mods = Array(n).fill(null);
      it.modsR = Array(n).fill(null);
    } else {
      it.mods = Array((d.slots || []).length).fill(null);
    }
  }
  if (d.type === 'magic') it.runes = Array(d.runeSlots || 1).fill(null);
  if (d.type === 'tool' && d.charges) it.charges = d.charges;
  if (d.type === 'drone') {
    it.modules = Array(d.moduleSlots || 0).fill(null);
    it.attachments = Array(d.attachSlots || 0).fill(null);
    it.moduleAtts = Array(d.moduleSlots || 0).fill(null).map(() => [null, null]);
    it.hp = d.maxHp;
    it.turretAmmo = 0;
    it.medicFill = 0;
    it.collector = [];
  }
  if (d.type === 'drone_module') it.modAttachments = Array(d.modAttachSlots || 2).fill(null);
  if (d.type === 'armor') {
    it.durability = d.durabilityMax;
    it.sockets = emptySockets(d.tier);
  }
  if (d.uses) it.uses = d.uses;
  return Object.assign(it, extra);
}

export function itemDef(item) {
  return item ? ITEMS[item.id] : null;
}

export function isStackable(def) {
  return (def.stack || 1) > 1;
}

export function itemWeight(item, kitBonus = {}) {
  const d = itemDef(item);
  if (!d) return 0;
  let w = d.weight * item.qty;
  if (d.type === 'ammo' && kitBonus.ammoWeight) w *= 1 + kitBonus.ammoWeight;
  if (item.mods) for (const m of item.mods) if (m) w += (ITEMS[m]?.weight || 0) * 0.5;
  if (item.runes) for (const r of item.runes) if (r) w += (ITEMS[r]?.weight || 0) * 0.5;
  return w;
}

export function itemValue(item) {
  const d = itemDef(item);
  if (!d || item.loaner) return 0;
  let v = d.value * item.qty;
  if (item.mods) for (const m of item.mods) if (m) v += (ITEMS[m]?.value || 0) * 0.6;
  if (item.runes) for (const r of item.runes) if (r) v += (ITEMS[r]?.value || 0) * 0.6;
  return Math.round(v);
}

export function itemName(item) {
  const d = itemDef(item);
  if (!d) return '?';
  if (d.id === 'key_boss' && item.map) return MAP_BOSS_KEYS[item.map] || `${d.name} (${MAP_NAMES[item.map]})`;
  if (d.type === 'key' && item.map && d.id !== 'key_boss') return `${d.name} (${MAP_NAMES[item.map]})`;
  return d.name;
}

function slotBaseType(slot) {
  return String(slot).replace(/_l$|_r$/, '');
}

function applyGunModEff(s, m) {
  if (!m?.eff) return;
  for (const [k, v] of Object.entries(m.eff)) {
    if (k === 'ap') s.ap = Math.min(0.95, (s.ap || 0) + v);
    else if (k === 'vision') s.vision += v;
    else if (k === 'magFlat') s.mag = (s.mag || 0) + v;
    else if (k === 'reload') s.reload = s.reload * (1 + v);
    else if (k === 'noise') s.noise = s.noise * (1 + v);
    else if (k === 'bounceBonus' || k === 'arcaneBurn' || k === 'manaOnHit' || k === 'manaReloadBoost'
      || k === 'manaReloadCost' || k === 'fireMoveSpeed' || k === 'everyNth' || k === 'empowerDmg'
      || k === 'empowerSlow' || k === 'recoil') {
      s[k] = (typeof s[k] === 'number' ? s[k] : 0) + (typeof v === 'number' ? v : 0);
      if (typeof v !== 'number') s[k] = v;
    } else if (typeof s[k] === 'number') s[k] = s[k] * (1 + v);
    else s[k] = v;
  }
}

/** @param {'l'|'r'|'L'|'R'|null} side Twin Fang per-pistol side; null merges both for UI. */
export function gunStats(item, side = null) {
  const d = itemDef(item);
  const s = {
    ...d.stats, vision: 0, recoil: 0, bounceBonus: 0, arcaneBurn: 0, manaOnHit: 0,
    manaReloadBoost: 0, manaReloadCost: 0, fireMoveSpeed: 0, everyNth: 0, empowerDmg: 0, empowerSlow: 0,
  };
  const dual = d.gunType === 'dual_pistol' || d.id === 'gun_twin_fang';
  const sideNorm = side === 'R' || side === 'r' ? 'r' : side === 'L' || side === 'l' ? 'l' : null;

  const applyList = (list) => {
    for (const mid of list || []) {
      if (!mid) continue;
      const m = ITEMS[mid];
      if (!m?.eff) continue;
      if (m.ammoTypes && !m.ammoTypes.includes(d.stats.ammo)) continue;
      applyGunModEff(s, m);
    }
  };

  if (dual) {
    if (sideNorm === 'r') applyList(item.modsR);
    else if (sideNorm === 'l') applyList(item.mods);
    else {
      // UI / reload: merge both sides (mag/reload shared); combat should pass side.
      applyList(item.mods);
      applyList(item.modsR);
    }
  } else {
    applyList(item.mods);
  }
  s.mag = Math.round(s.mag);
  s.noise = Math.max(30, s.noise);
  // bounceBonus is ricochet-only (+1 bounce on weapons that already bounce).
  const baseBounces = Number(s.bounces) || (d.gunType === 'ricochet' ? 3 : 0);
  if (!(baseBounces > 0)) s.bounceBonus = 0;
  else if (!(Number(s.bounces) > 0) && d.gunType === 'ricochet') s.bounces = 3;
  return s;
}

export function magicStats(item) {
  const d = itemDef(item);
  const s = { ...d.stats, echo: 0 };
  let manaMul = 1;
  let castMul = 1;
  let cdMul = 1;
  for (const rid of item.runes || []) {
    const r = ITEMS[rid];
    if (!r?.eff) continue;
    for (const [k, v] of Object.entries(r.eff)) {
      if (k === 'echo') s.echo = (s.echo || 0) + v;
      else if (k === 'manaRefund' || k === 'split' || k === 'splitDmg' || k === 'frailty' || k === 'frailtyDur') s[k] = (s[k] || 0) + v;
      else if (k === 'mana') manaMul *= (1 + v);
      else if (k === 'cast') castMul *= (1 + v);
      else if (k === 'cooldown') cdMul *= (1 + v);
      else if (s[k] == null || s[k] === 0) {
        // Incompatible — spell lacks this property; no-op unless it's a pure additive flag
        if (['radius', 'duration', 'range', 'dmg', 'knock', 'speed'].includes(k) && (s[k] == null)) continue;
        if (s[k] == null) continue;
        s[k] = s[k] * (1 + v);
      } else if (typeof s[k] === 'number') s[k] = s[k] * (1 + v);
    }
  }
  s.mana = Math.max(1, Math.round(s.mana * manaMul));
  // Cap efficiency: max -75% mana
  if (manaMul < 0.25) s.mana = Math.max(1, Math.round(d.stats.mana * 0.25));
  s.cast = Math.max(0.03, s.cast * castMul);
  s.cooldown = Math.max(0.1, s.cooldown * cdMul);
  // Cap haste: max -70%
  if (castMul < 0.3) s.cast = Math.max(0.03, d.stats.cast * 0.3);
  if (cdMul < 0.3) s.cooldown = Math.max(0.1, d.stats.cooldown * 0.3);
  s.noise = Math.max(30, s.noise || 80);
  return s;
}

export function toolSpeed(item) {
  return 1;
}

export function canAttachMod(weapon, modItem) {
  const wd = itemDef(weapon);
  const md = itemDef(modItem);
  if (!wd || !md) return false;
  if (wd.type === 'gun' && md.type === 'mod') {
    const base = slotBaseType(md.modType);
    const slotPool = [
      ...(wd.slots || []),
      ...(wd.slotsL || []),
      ...(wd.slotsR || []),
    ];
    const okSlot = slotPool.some((s) => slotBaseType(s) === base || s === md.modType)
      || (wd.gunType === 'dual_pistol' && ['barrel', 'magazine', 'grip'].includes(base));
    if (!okSlot) return false;
    if (md.ammoTypes && !md.ammoTypes.includes(wd.stats?.ammo)) return false;
    return true;
  }
  if (wd.type === 'magic' && md.type === 'rune') return true;
  if (wd.type === 'drone' && md.type === 'drone_attach') return true;
  if (wd.type === 'drone' && md.type === 'drone_module') return true;
  if (wd.type === 'drone_module' && md.type === 'drone_mod_attach') {
    return !md.fits || md.fits === 'any' || md.fits === wd.id;
  }
  return false;
}

export function allItemsOfType(type) {
  return Object.values(ITEMS).filter((d) => d.type === type);
}

/** Every consumable/gadget that can be thrown in a raid (`use.throw`). */
export function throwableDefs() {
  return Object.values(ITEMS).filter((d) => d.use?.throw);
}

/**
 * Flight / pre-detonation Phaser texture key for a throw kind (e.g. 'frag' → 'c_frag').
 * Matches the item's inventory / ground-loot icon key so thrown sprites never fall back
 * to a wrong or missing texture.
 */
export function throwFlightTexture(kind) {
  if (!kind) return null;
  for (const d of Object.values(ITEMS)) {
    if (d.use?.throw === kind && d.icon) return d.icon;
  }
  return null;
}

/** Recipe registry filled by recipes.js via registerRecipes. */
let _recipes = [];
export function registerRecipes(list) {
  _recipes = list;
}

export function getRecipes() {
  return _recipes;
}

/** Full material-chain credit cost for crafting an item (includes prior-tier inputs). */
export function materialChainCost(itemId, seen = new Set()) {
  if (seen.has(itemId)) return 0;
  seen.add(itemId);
  const d = ITEMS[itemId];
  if (!d) return 0;
  if (d.type === 'material') return d.value || 0;
  const recipe = _recipes.find((r) => r.out.id === itemId);
  if (!recipe) return 0;
  let total = 0;
  for (const [id, qty] of Object.entries(recipe.in)) {
    const inp = ITEMS[id];
    if (!inp) continue;
    if (inp.type === 'material') total += (inp.value || 0) * qty;
    else total += materialChainCost(id, seen) * qty;
  }
  return total;
}

/** Whether a recipe requires a Blueprint unlock (Epic/Legendary gear; Legendary materials only). Keys never gated. */
export function recipeRequiresBlueprint(recipe) {
  const out = ITEMS[recipe?.out?.id];
  if (!out) return false;
  if (out.type === 'key') return false;
  if (out.type === 'material') return out.tier === 'legendary';
  return out.tier === 'epic' || out.tier === 'legendary';
}

/** Blueprint item id for a gated recipe. */
export function blueprintIdForRecipe(recipeId) {
  return `bp_${recipeId}`;
}

/**
 * Register one Blueprint item per Blueprint-gated recipe.
 * Sell targets at base 50% trader rate: Epic 3,000 / Legendary 7,500 → value 6,000 / 15,000.
 */
export function registerBlueprints(recipes) {
  for (const recipe of recipes) {
    if (!recipeRequiresBlueprint(recipe)) continue;
    const out = ITEMS[recipe.out.id];
    if (!out) continue;
    const id = blueprintIdForRecipe(recipe.id);
    if (ITEMS[id]) continue;
    const legendary = out.tier === 'legendary';
    def({
      id,
      type: 'blueprint',
      name: `${out.name} Blueprint`,
      tier: legendary ? 'legendary' : 'epic',
      icon: legendary ? 'bp_leg' : 'bp',
      weight: 0.08,
      value: legendary ? 15000 : 6000,
      stack: 10,
      dropOnly: true,
      recipeId: recipe.id,
      unlocks: recipe.out.id,
      desc: `Crafting blueprint for ${out.name}. Extract to your Stash and Learn to unlock the recipe permanently.`,
    });
  }
}

/** Recipe craftable without a Blueprint, or already present in unlockedBlueprints. */
export function recipeIsUnlocked(recipe, unlockedBlueprints = []) {
  if (!recipeRequiresBlueprint(recipe)) return true;
  return Array.isArray(unlockedBlueprints) && unlockedBlueprints.includes(recipe.id);
}

export function applyEconomyFromRecipes(recipes) {
  registerRecipes(recipes);
  for (const r of recipes) {
    const out = ITEMS[r.out.id];
    // Materials keep fixed table values; drop-only / keys handled below.
    if (!out || out.dropOnly || out.type === 'material' || out.type === 'blueprint') continue;
    const chain = materialChainCost(r.out.id);
    if (chain > 0) {
      // Per-unit craft sell value; recipe may output qty > 1
      const per = chain / Math.max(1, r.out.qty || 1);
      out.value = Math.max(1, Math.round(per * CRAFT_MULT));
    }
  }
  // Drop-only Specials ≈ 1.5× Legendary peer
  const legGun = Math.max(ITEMS.gun_vulcan?.value || 0, ITEMS.gun_skewer?.value || 0);
  for (const id of ['gun_ricochet', 'gun_harpoon']) {
    if (ITEMS[id]) ITEMS[id].value = Math.max(1, Math.round(legGun * SPECIAL_MULT));
  }
  const legSpell = Math.max(
    ITEMS.magic_chain?.value || 0,
    ITEMS.magic_chrono?.value || 0,
    ITEMS.magic_veil?.value || 0,
  );
  for (const id of ['magic_quake', 'magic_charm', 'magic_dash']) {
    if (ITEMS[id]) ITEMS[id].value = Math.max(1, Math.round(legSpell * SPECIAL_MULT));
  }
  const legMod = Math.max(
    ...allItemsOfType('mod').filter((m) => m.tier === 'legendary').map((m) => m.value || 0),
    1,
  );
  for (const m of allItemsOfType('mod').filter((x) => x.tier === 'special')) {
    m.value = Math.max(1, Math.round(legMod * SPECIAL_MULT));
  }
  const legRune = Math.max(
    ...allItemsOfType('rune').filter((m) => m.tier === 'legendary').map((m) => m.value || 0),
    1,
  );
  for (const r of allItemsOfType('rune').filter((x) => x.tier === 'special')) {
    r.value = Math.max(1, Math.round(legRune * SPECIAL_MULT));
  }
  const legKit = Math.max(...allItemsOfType('kit').filter((k) => k.tier === 'legendary').map((k) => k.value || 0), 1);
  for (const id of ['kit_phantom', 'kit_archmage']) {
    if (ITEMS[id]) ITEMS[id].value = Math.max(1, Math.round(legKit * SPECIAL_MULT));
  }
  // Phase-Weave Special armor ≈ 1.5× best Legendary armor piece
  const legArmor = Math.max(...allItemsOfType('armor').filter((a) => a.tier === 'legendary').map((a) => a.value || 0), 1);
  for (const a of allItemsOfType('armor').filter((x) => x.tier === 'special')) {
    a.value = Math.max(1, Math.round(legArmor * SPECIAL_MULT));
  }
  // Keys: locked credit values for Offering Altar / economy (Hatch material chain is 2650).
  const KEY_VALUES = {
    key_supply: 600, key_hatch: 2650, key_armory: 3500, key_arcane: 3500, key_boss: 6500, key_master: 14000,
  };
  for (const [id, v] of Object.entries(KEY_VALUES)) {
    if (ITEMS[id]) ITEMS[id].value = v;
  }
}

export function traderBuyPrice(def, qty = 1) {
  return Math.max(1, Math.round((def.value || 0) * TRADER_MULT * qty));
}

export { CRAFT_MULT, TRADER_MULT, SPECIAL_MULT };
