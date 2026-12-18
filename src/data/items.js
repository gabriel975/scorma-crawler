import { TIERS, TIER_INDEX } from '../config.js';
import { uid } from '../systems/rng.js';

// Every item definition lives in ITEMS keyed by id. Items in inventories are instances:
// { uid, id, qty, mods: [], runes: [], toolMod: null, loaner?: true, map?: 'mines' }

export const ITEMS = {};
function def(d) {
  ITEMS[d.id] = d;
  return d;
}

const T = TIERS;
const tierMul = (t) => [1, 1.25, 1.55, 1.95, 2.5][TIER_INDEX[t]];
const tierVal = (t) => [1, 2.2, 4.5, 9, 18][TIER_INDEX[t]];

// ---------------------------------------------------------------- Tech weapons (guns)
export const GUN_TYPES = {
  pistol: {
    names: ['Scrap Pistol', 'Service Pistol', 'Marksman Pistol', 'Hand Cannon', 'Starfire Revolver'],
    icon: 'w_pistol',
    base: { dmg: 11, pellets: 1, spread: 4, rof: 4, mag: 10, reload: 1.1, range: 190, speed: 420, noise: 150, ammo: 'light', ap: 0, knock: 60, weight: 1.6, value: 90 },
    slots: ['barrel', 'magazine', 'grip'],
    sfx: 'pistol',
  },
  shotgun: {
    names: ['Pipe Shotgun', 'Coach Gun', 'Trench Breaker', 'Riot Hammer', 'Hellmouth'],
    icon: 'w_shotgun',
    base: { dmg: 7, pellets: 6, spread: 16, rof: 1.1, mag: 5, reload: 1.9, range: 120, speed: 380, noise: 220, ammo: 'shell', ap: 0, knock: 160, weight: 3.4, value: 160 },
    slots: ['barrel', 'magazine', 'stock'],
    sfx: 'shotgun',
  },
  rifle: {
    names: ['Bolt Carbine', 'Ranger Rifle', 'Auto Rifle', 'Lancer', 'Judgement'],
    icon: 'w_rifle',
    base: { dmg: 16, pellets: 1, spread: 2.5, rof: 5.5, mag: 24, reload: 1.7, range: 280, speed: 520, noise: 200, ammo: 'rifle', ap: 0.2, knock: 50, weight: 3.8, value: 210 },
    slots: ['scope', 'barrel', 'magazine'],
    sfx: 'rifle',
  },
  flamer: {
    names: ['Drip Torch', 'Scorcher', 'Inferno Pack', 'Dragon Maw', 'Sunspitter'],
    icon: 'w_flamer',
    base: { dmg: 4, pellets: 1, spread: 10, rof: 14, mag: 60, reload: 2.4, range: 85, speed: 170, noise: 110, ammo: 'fuel', ap: 0, knock: 10, weight: 5.5, value: 240, element: 'fire', burn: true },
    slots: ['barrel', 'magazine', 'stock'],
    sfx: 'flame',
  },
  launcher: {
    names: ['Pipe Lobber', 'Grenadier', 'Thumper', 'Siegebreaker', 'Cataclysm'],
    icon: 'w_launcher',
    base: { dmg: 55, pellets: 1, spread: 3, rof: 0.8, mag: 3, reload: 2.6, range: 220, speed: 260, noise: 260, ammo: 'grenade', ap: 0.3, knock: 220, weight: 6, value: 320, explosive: 44 },
    slots: ['scope', 'magazine', 'stock'],
    sfx: 'launcher',
  },
};

function buildGunItems() {
  for (const [gunType, g] of Object.entries(GUN_TYPES)) {
    T.forEach((tier, i) => {
      const m = tierMul(tier);
      def({
        id: `gun_${gunType}_${i}`,
        type: 'gun',
        gunType,
        name: g.names[i],
        tier,
        icon: g.icon,
        weight: g.base.weight,
        value: Math.round(g.base.value * tierVal(tier)),
        slots: g.slots,
        sfx: g.sfx,
        element: g.base.element || 'physical',
        stats: {
          ...g.base,
          dmg: Math.round(g.base.dmg * m),
          mag: Math.round(g.base.mag * (1 + i * 0.12)),
          reload: +(g.base.reload * (1 - i * 0.06)).toFixed(2),
          spread: +(g.base.spread * (1 - i * 0.08)).toFixed(1),
          ap: Math.min(0.9, g.base.ap + i * 0.08),
          explosive: g.base.explosive ? Math.round(g.base.explosive * m) : 0,
        },
        desc: {
          pistol: 'Light, quick sidearm. Quiet-ish with a suppressor.',
          shotgun: 'Devastating up close. Beasts hate it.',
          rifle: 'Accurate at range, mild armor piercing.',
          flamer: 'Continuous fire cone. Burns undead, reveals you.',
          launcher: 'Lobbed explosives. Loud. Mind your feet.',
        }[gunType],
      });
    });
  }
}
buildGunItems();

// ---------------------------------------------------------------- Magic weapons
export const MAGIC_SCHOOLS = {
  storm: {
    name: 'Stormcaller', element: 'lightning', icon: 'm_storm', sfx: 'lightning',
    base: { dmg: 22, mana: 16, cast: 0.35, cooldown: 0.9, range: 200, noise: 200, chain: 3, stun: 0.6 },
    desc: 'Lightning arcs to up to 3 enemies and briefly stuns. Weak against a single tough target.',
  },
  ember: {
    name: 'Emberbrand', element: 'fire', icon: 'm_ember', sfx: 'fire',
    base: { dmg: 6, mana: 5, cast: 0.1, cooldown: 0.08, range: 95, noise: 130, burn: 3, cone: 32 },
    desc: 'Flame cone that leaves burning ground and lights dark areas. Everyone can see where you are.',
  },
  rime: {
    name: 'Rimeheart', element: 'ice', icon: 'm_rime', sfx: 'ice',
    base: { dmg: 9, mana: 9, cast: 0.2, cooldown: 0.35, range: 190, noise: 120, slow: 0.45, freezeStacks: 4, shatter: 45 },
    desc: 'Slows on hit; stacks into a freeze. Frozen enemies shatter for bonus damage.',
  },
  void: {
    name: 'Voidglass', element: 'void', icon: 'm_void', sfx: 'void',
    base: { dmg: 48, mana: 30, cast: 0.75, cooldown: 1.2, range: 320, noise: 90, pierce: true },
    desc: 'Shots pass straight through walls. Slow cast, heavy mana.',
  },
  tremor: {
    name: 'Tremor Stone', element: 'earth', icon: 'm_tremor', sfx: 'earth',
    base: { dmg: 18, mana: 24, cast: 0.3, cooldown: 2.5, range: 70, noise: 240, wallTime: 8, knock: 260 },
    desc: 'Raises a temporary stone wall in front of you and knocks enemies back.',
  },
  thorn: {
    name: 'Thornseed', element: 'nature', icon: 'm_thorn', sfx: 'nature',
    base: { dmg: 8, mana: 28, cast: 0.4, cooldown: 4, range: 150, noise: 110, heal: 6, zoneTime: 6, radius: 44, root: 2.5 },
    desc: 'Plants a zone that heals your squad and roots enemies in place.',
  },
  phase: {
    name: 'Phase Charm', element: 'arcane', icon: 'm_phase', sfx: 'blink',
    base: { dmg: 10, mana: 20, cast: 0.05, cooldown: 2.2, range: 64, noise: 80, blink: true },
    desc: 'Short blink toward the cursor, even through thin walls.',
  },
};
const MAGIC_PREFIX = ['', 'Cracked ', '', 'Greater ', 'Ancient '];
function buildMagicItems() {
  for (const [school, s] of Object.entries(MAGIC_SCHOOLS)) {
    for (let i = 1; i < 5; i++) {
      const tier = T[i];
      const m = [1, 1, 1.3, 1.65, 2.1][i];
      def({
        id: `magic_${school}_${i}`,
        type: 'magic',
        school,
        name: MAGIC_PREFIX[i] + s.name,
        tier,
        icon: s.icon,
        element: s.element,
        sfx: s.sfx,
        weight: 2.2,
        value: Math.round(260 * tierVal(tier) * 0.6),
        runeSlots: 2,
        stats: {
          ...s.base,
          dmg: Math.round(s.base.dmg * m),
          mana: Math.round(s.base.mana * (1 - (i - 1) * 0.08)),
          cooldown: +(s.base.cooldown * (1 - (i - 1) * 0.1)).toFixed(2),
          range: Math.round(s.base.range * (1 + (i - 1) * 0.08)),
        },
        desc: s.desc,
      });
    }
  }
}
buildMagicItems();

// ---------------------------------------------------------------- Melee tools
// Crowbar is fixed player gear (never stash/loot/sell). Other melees remain as loot value only.
export const CROWBAR_ID = 'melee_crowbar';
const MELEE = [
  { id: CROWBAR_ID, name: 'Rusty Crowbar', tier: 'common', dmg: 14, swing: 0.45, range: 22, breach: 1.0, knock: 120, weight: 1.5, value: 0, fixed: true },
  { id: 'melee_pickaxe', name: 'Mining Pickaxe', tier: 'uncommon', dmg: 22, swing: 0.6, range: 24, breach: 1.8, knock: 160, weight: 2.4, value: 110 },
  { id: 'melee_machete', name: 'Cave Machete', tier: 'rare', dmg: 26, swing: 0.32, range: 24, breach: 1.3, knock: 110, weight: 1.4, value: 260 },
  { id: 'melee_hammer', name: 'Breaker Maul', tier: 'epic', dmg: 44, swing: 0.7, range: 26, breach: 3.0, knock: 280, weight: 3.6, value: 620 },
  { id: 'melee_voidblade', name: 'Voidglass Edge', tier: 'legendary', dmg: 48, swing: 0.3, range: 28, breach: 2.4, knock: 180, weight: 1.2, value: 1400, element: 'void' },
];
MELEE.forEach((m) => def({
  type: 'melee',
  icon: 'w_melee',
  element: 'physical',
  desc: m.id === CROWBAR_ID
    ? 'Always carried. V to wield, F to bash. Breaches jammed doors and sealed caches (hold E).'
    : 'Legacy melee tool. Crowbar is always equipped instead — sell for scrap.',
  ...m,
  stats: { dmg: m.dmg, swing: m.swing, range: m.range, breach: m.breach, knock: m.knock },
}));

// ---------------------------------------------------------------- Tools (1 upgrade slot)
const TOOLS = [
  { id: 'tool_lockpick', name: 'Lockpick Set', tier: 'common', toolType: 'lockpick', weight: 0.4, value: 60, desc: 'Opens locked chests and gates (not vaults). Quiet.' },
  { id: 'tool_lockpick_2', name: 'Master Lockpicks', tier: 'rare', toolType: 'lockpick', weight: 0.4, value: 240, desc: 'Opens locked chests and gates in half the time.' },
  { id: 'tool_torch', name: 'Oil Torch', tier: 'common', toolType: 'torch', weight: 0.8, value: 45, desc: 'Wider, brighter light. Enemies see the glow too.' },
  { id: 'tool_torch_2', name: 'Arc Lantern', tier: 'rare', toolType: 'torch', weight: 0.9, value: 220, desc: 'Much wider light and a longer vision cone.' },
  { id: 'tool_rope', name: 'Climbing Rope', tier: 'common', toolType: 'rope', weight: 1.2, value: 70, desc: 'Needed for shaft exits. Also lets you drop down ledges.' },
  { id: 'tool_trap', name: 'Spike Trap', tier: 'uncommon', toolType: 'trap', weight: 1.0, value: 120, desc: 'Place with the quick wheel. Roots and wounds the first enemy to step on it. 3 charges.', charges: 3 },
];
TOOLS.forEach((t) => def({ type: 'tool', icon: `t_${t.toolType}`, slots: ['toolmod'], tags: ['tool'], ...t }));

// ---------------------------------------------------------------- Kits (backpacks)
// Bag slots:
//   Naked (no kit equipped): 10 — see Inventory.slots()
//   Free Kit / kit_basic: 8
//   Worn…Mythic kits: 12 + tier*3 (+ Heavy bonus.slots)
// quickUseBonus / safeSlotsBonus are kit-type modifiers on top of tier bases:
//   Pockets/Free Kit: quick 3, safe 0
//   Worn/Sturdy/Fine/Master/Mythic: quick 4–8, safe 1/1/1/2/2
//   Heavy +1 quick-use (up to 9)
export const NAKED_BAG_SLOTS = 10;
export const KIT_TYPES = {
  basic: { name: 'Pockets', desc: 'Just your pockets.', bonus: {}, quickUseBonus: 0, safeSlotsBonus: 0 },
  shadow: { name: 'Shadow Kit', desc: 'Quieter footsteps and casts, smaller noise rings.', bonus: { noise: -0.3 }, quickUseBonus: 0, safeSlotsBonus: 0 },
  heavy: { name: 'Heavy Kit', desc: 'Lots of space. Slower and louder. +1 quick-use slot.', bonus: { noise: 0.25, speed: -0.1, slots: 6, weight: 10 }, quickUseBonus: 1, safeSlotsBonus: 0 },
  arcane: { name: 'Arcane Kit', desc: 'More mana and faster mana regen.', bonus: { mana: 40, manaRegen: 0.5 }, quickUseBonus: 0, safeSlotsBonus: 0 },
  scout: { name: 'Scout Kit', desc: 'Faster movement and stamina regen.', bonus: { speed: 0.12, stamina: 0.3 }, quickUseBonus: 0, safeSlotsBonus: 0 },
};
const KIT_TIER_NAMES = ['Worn ', 'Sturdy ', 'Fine ', 'Master ', 'Mythic '];
function kitQuickUseForTier(i) {
  // Pockets handled separately; Worn=0 → 4 … Mythic=4 → 8
  return 4 + i;
}
function kitSafeSlotsForTier(i) {
  return i >= 3 ? 2 : 1; // Master/Mythic 2, else 1
}
function buildKitItems() {
  def({
    id: 'kit_basic', type: 'kit', kitType: 'basic', kitTierIndex: -1, name: 'Pockets', tier: 'common',
    icon: 'k_basic', weight: 0, value: 0, slots: 8, weightCap: 12, maxShieldTier: 0, bonus: {},
    quickUse: 3, quickUseBonus: 0, safeSlots: 0,
    desc: 'Free Kit pockets: 8 bag slots, 3 quick-use, no safe pocket. Going in with no kit equipped still gets 10 bag slots and 1 Safe Pocket.',
  });
  for (const [kitType, k] of Object.entries(KIT_TYPES)) {
    if (kitType === 'basic') continue;
    T.forEach((tier, i) => {
      const qBonus = k.quickUseBonus || 0;
      const sBonus = k.safeSlotsBonus || 0;
      def({
        id: `kit_${kitType}_${i}`,
        type: 'kit',
        kitType,
        kitTierIndex: i,
        name: KIT_TIER_NAMES[i] + k.name,
        tier,
        icon: `k_${kitType}`,
        weight: 0.5 + i * 0.1,
        value: Math.round(120 * tierVal(tier)),
        slots: 12 + i * 3 + (k.bonus.slots || 0),
        weightCap: 18 + i * 6 + (k.bonus.weight || 0),
        maxShieldTier: i + 1,
        bonus: k.bonus,
        quickUse: kitQuickUseForTier(i),
        quickUseBonus: qBonus,
        safeSlots: kitSafeSlotsForTier(i) + sBonus,
        desc: k.desc,
      });
    });
  }
}
buildKitItems();

/** Rebuild gun/magic/kit ITEMS from live GUN_TYPES / MAGIC_SCHOOLS / KIT_TYPES (editor patches). */
export function rebuildDerivedItems() {
  for (const id of Object.keys(ITEMS)) {
    if (id.startsWith('gun_') || id.startsWith('magic_') || id.startsWith('kit_')) delete ITEMS[id];
  }
  buildGunItems();
  buildMagicItems();
  buildKitItems();
}

// ---------------------------------------------------------------- Shields
['Scrap Shield', 'Riveted Shield', 'Crystal Shield', 'Warded Shield', 'Aegis Core'].forEach((name, i) =>
  def({ id: `shield_${i}`, type: 'shield', name, tier: T[i], icon: 's_shield', weight: 1 + i * 0.5, value: Math.round(80 * tierVal(T[i])), capacity: [25, 50, 75, 100, 150][i], shieldTier: i + 1, desc: 'Absorbs damage before health. Does not regenerate: refill with shield cells.' }),
);

// ---------------------------------------------------------------- Consumables (quick-use)
const CONSUMABLES = [
  { id: 'c_bandage', name: 'Bandage', tier: 'common', weight: 0.2, value: 25, stack: 5, use: { healOverTime: 30, time: 4 }, tags: ['consumable'], desc: 'Heals 30 over 4 seconds.' },
  { id: 'c_medkit', name: 'Medkit', tier: 'uncommon', weight: 0.6, value: 90, stack: 3, use: { heal: 70 }, tags: ['consumable'], desc: 'Heals 70 instantly.' },
  { id: 'c_cell_s', name: 'Shield Cell', tier: 'common', weight: 0.3, value: 45, stack: 5, use: { shield: 40 }, tags: ['consumable'], desc: 'Refills 40 shield.' },
  { id: 'c_cell_l', name: 'Heavy Shield Cell', tier: 'rare', weight: 0.5, value: 130, stack: 3, use: { shield: 100 }, tags: ['consumable'], desc: 'Refills 100 shield.' },
  { id: 'c_stim', name: 'Stim Shot', tier: 'uncommon', weight: 0.2, value: 60, stack: 4, use: { stamina: 100, haste: 6 }, tags: ['consumable'], desc: 'Full stamina and +25% speed for 6 seconds.' },
  { id: 'c_mana', name: 'Mana Vial', tier: 'uncommon', weight: 0.3, value: 55, stack: 5, use: { mana: 60 }, tags: ['consumable'], desc: 'Restores 60 mana.' },
  { id: 'c_frag', name: 'Frag Grenade', tier: 'uncommon', weight: 0.5, value: 70, stack: 4, use: { throw: 'frag' }, tags: ['throwable'], desc: 'Throw toward the cursor. Big boom, very loud.' },
  { id: 'c_flare', name: 'Flare', tier: 'common', weight: 0.2, value: 20, stack: 6, use: { throw: 'flare' }, tags: ['throwable'], desc: 'Lights an area for 20s. Enemies investigate it.' },
  { id: 'c_antidote', name: 'Antidote', tier: 'uncommon', weight: 0.2, value: 50, stack: 4, use: { antidote: 30 }, tags: ['consumable'], desc: 'Immune to miasma for 30 seconds.' },
  { id: 'c_smoke', name: 'Smoke Bomb', tier: 'rare', weight: 0.4, value: 95, stack: 3, use: { throw: 'smoke' }, tags: ['throwable'], desc: 'Cloud that blocks sight for 10s.' },
  { id: 'c_heartbloom', name: 'Heartbloom', tier: 'rare', weight: 0.35, value: 160, stack: 2, use: { healOverTime: 120, time: 60 }, tags: ['consumable'], desc: 'Blooming root nectar. Heals 2 HP per second for 60 seconds.' },
];
CONSUMABLES.forEach((c) => def({ type: 'consumable', icon: `c_${c.id.slice(2)}`, ...c }));

// ---------------------------------------------------------------- Materials
const MATERIALS = [
  { id: 'mat_scrap', name: 'Scrap Metal', tier: 'common', value: 8, desc: 'Bent plates and springs. Machines are full of it.' },
  { id: 'mat_cloth', name: 'Tattered Cloth', tier: 'common', value: 6, desc: 'Dry, dusty, flammable.' },
  { id: 'mat_bone', name: 'Bone Shard', tier: 'common', value: 7, desc: 'Something died here. A lot of somethings.' },
  { id: 'mat_fiber', name: 'Root Fiber', tier: 'common', value: 7, desc: 'Tough, flexible strands from the Roots.' },
  { id: 'mat_powder', name: 'Blast Powder', tier: 'uncommon', value: 18, desc: 'Cultists stockpile it.' },
  { id: 'mat_circuit', name: 'Circuit Core', tier: 'uncommon', value: 24, desc: 'Still warm. Salvaged from machines.' },
  { id: 'mat_crystal', name: 'Mana Crystal', tier: 'rare', value: 45, desc: 'Hums faintly in the dark.' },
  { id: 'mat_void', name: 'Void Essence', tier: 'epic', value: 120, desc: 'Looking at it for too long is not recommended.' },
];
MATERIALS.forEach((m) => def({ type: 'material', icon: `mt_${m.id.slice(4)}`, weight: 0.15, stack: 20, ...m }));
def({
  id: 'quest_heart_seed',
  type: 'material',
  name: 'Heart Seed',
  tier: 'rare',
  icon: 'mt_heart_seed',
  weight: 0.1,
  value: 40,
  stack: 3,
  desc: 'A warm seed from a nest heart. Needed for Root rites — or crushed into Heartbloom nectar.',
});

// ---------------------------------------------------------------- Ammo
const AMMO = [
  { id: 'ammo_light', name: 'Light Rounds', ammoType: 'light', value: 1, weight: 0.012, stack: 120 },
  { id: 'ammo_shell', name: 'Shells', ammoType: 'shell', value: 2, weight: 0.03, stack: 40 },
  { id: 'ammo_rifle', name: 'Rifle Rounds', ammoType: 'rifle', value: 1.5, weight: 0.018, stack: 90 },
  { id: 'ammo_fuel', name: 'Fuel Canister', ammoType: 'fuel', value: 0.6, weight: 0.01, stack: 200 },
  { id: 'ammo_grenade', name: 'Launcher Shells', ammoType: 'grenade', value: 12, weight: 0.3, stack: 12 },
];
AMMO.forEach((a) => def({ type: 'ammo', tier: 'common', icon: `a_${a.ammoType}`, desc: 'Ammunition.', ...a }));

// ---------------------------------------------------------------- Keys
export const MAP_NAMES = { mines: 'Collapsing Mines', roots: 'Overgrown Roots', tombs: 'Ancient Tombs' };
def({ id: 'key_vault', type: 'key', name: 'Vault Key', tier: 'epic', icon: 'key', weight: 0.1, value: 400, stack: 1, desc: 'Opens one vault room on its map. Keys are map-specific. Lost if you die carrying it.' });
def({ id: 'key_hatch', type: 'key', name: 'Hatch Key', tier: 'uncommon', icon: 'key_hatch', weight: 0.1, value: 120, stack: 3, desc: 'Opens an escape hatch for 30 seconds; anyone can use it while open. Consumed on use.' });

// ---------------------------------------------------------------- Gun mods
const MODS = [
  { id: 'mod_suppressor', name: 'Suppressor', modType: 'barrel', tier: 'uncommon', value: 140, eff: { noise: -0.6, dmg: -0.05 }, desc: 'Much quieter shots. Slightly less damage.' },
  { id: 'mod_compensator', name: 'Compensator', modType: 'barrel', tier: 'uncommon', value: 110, eff: { spread: -0.35 }, desc: 'Tighter spread.' },
  { id: 'mod_heavybarrel', name: 'Heavy Barrel', modType: 'barrel', tier: 'rare', value: 220, eff: { dmg: 0.15, range: 0.2, noise: 0.1 }, desc: 'More damage and range. Louder.' },
  { id: 'mod_choke', name: 'Choke', modType: 'barrel', tier: 'rare', value: 180, eff: { spread: -0.45, range: 0.3 }, desc: 'Tight pattern at range.' },
  { id: 'mod_extmag', name: 'Extended Mag', modType: 'magazine', tier: 'uncommon', value: 120, eff: { mag: 0.5 }, desc: '+50% magazine.' },
  { id: 'mod_drum', name: 'Drum Mag', modType: 'magazine', tier: 'rare', value: 260, eff: { mag: 1.0, reload: 0.25 }, desc: 'Double magazine, slower reload.' },
  { id: 'mod_ap', name: 'AP Rounds', modType: 'magazine', tier: 'rare', value: 240, eff: { ap: 0.4 }, desc: 'Armor piercing. Machines and golems feel it.' },
  { id: 'mod_quickload', name: 'Speed Loader', modType: 'magazine', tier: 'uncommon', value: 100, eff: { reload: -0.3 }, desc: 'Faster reload.' },
  { id: 'mod_scope', name: 'Scope', modType: 'scope', tier: 'uncommon', value: 130, eff: { range: 0.35, spread: -0.3 }, desc: 'Longer effective range.' },
  { id: 'mod_nightscope', name: 'Night Optic', modType: 'scope', tier: 'epic', value: 420, eff: { range: 0.5, vision: 0.25 }, desc: 'Extends range and your vision cone.' },
  { id: 'mod_stock', name: 'Padded Stock', modType: 'stock', tier: 'uncommon', value: 110, eff: { spread: -0.25, knock: 0.2 }, desc: 'Steadier aim, heavier hits.' },
  { id: 'mod_grip', name: 'Combat Grip', modType: 'grip', tier: 'uncommon', value: 100, eff: { rof: 0.15, reload: -0.15 }, desc: 'Faster firing and reload.' },
  { id: 'mod_laser', name: 'Laser Sight', modType: 'grip', tier: 'rare', value: 200, eff: { spread: -0.5 }, desc: 'Pinpoint accuracy.' },
];
MODS.forEach((m) => def({ type: 'mod', icon: `mod_${m.modType}`, weight: 0.3, stack: 1, ...m }));

// ---------------------------------------------------------------- Runes (magic)
const RUNES = [
  { id: 'rune_amplify', name: 'Rune of Amplify', tier: 'rare', value: 260, eff: { dmg: 0.25 }, desc: '+25% spell damage.' },
  { id: 'rune_conserve', name: 'Rune of Conserve', tier: 'uncommon', value: 160, eff: { mana: -0.3 }, desc: '-30% mana cost.' },
  { id: 'rune_haste', name: 'Rune of Haste', tier: 'uncommon', value: 170, eff: { cast: -0.35, cooldown: -0.2 }, desc: 'Faster casts and cooldowns.' },
  { id: 'rune_reach', name: 'Rune of Reach', tier: 'uncommon', value: 150, eff: { range: 0.35 }, desc: '+35% range.' },
  { id: 'rune_hush', name: 'Rune of Hush', tier: 'rare', value: 240, eff: { noise: -0.5 }, desc: 'Casting is far quieter.' },
  { id: 'rune_echo', name: 'Rune of Echo', tier: 'epic', value: 480, eff: { echo: 1 }, desc: 'Chain/zone effects hit one more target or last longer.' },
];
RUNES.forEach((r) => def({ type: 'rune', icon: 'rune', weight: 0.2, stack: 1, ...r }));

// Tool mod
def({ id: 'toolmod_reinforced', type: 'mod', modType: 'toolmod', name: 'Reinforced Fitting', tier: 'uncommon', icon: 'mod_toolmod', weight: 0.2, value: 90, stack: 1, eff: { toolSpeed: 0.4 }, desc: 'Tools work 40% faster / shine brighter.' });

// Lore pages
def({ id: 'lore_page', type: 'lore', name: 'Journal Page', tier: 'uncommon', icon: 'lore', weight: 0.05, value: 30, stack: 1, desc: 'A torn page. Reading it adds it to your Field Journal.' });

// ---------------------------------------------------------------- Helpers
export function makeItem(id, qty = 1, extra = {}) {
  const d = ITEMS[id];
  if (!d) throw new Error('Unknown item ' + id);
  const it = { uid: uid(), id, qty: Math.max(1, qty) };
  if (d.type === 'gun') it.mods = [];
  if (d.type === 'magic') it.runes = [];
  if (d.type === 'tool') it.toolMod = null;
  if (d.type === 'tool' && d.charges) it.charges = d.charges;
  return Object.assign(it, extra);
}

export function itemDef(item) {
  return item ? ITEMS[item.id] : null;
}

export function isStackable(def) {
  return (def.stack || 1) > 1;
}

export function itemWeight(item) {
  const d = itemDef(item);
  if (!d) return 0;
  let w = d.weight * item.qty;
  if (item.mods) for (const m of item.mods) if (m) w += (ITEMS[m]?.weight || 0) * 0.5;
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
  if (d.type === 'key' && item.map) return `${d.name} (${MAP_NAMES[item.map]})`;
  return d.name;
}

// Effective gun stats with mods applied.
export function gunStats(item) {
  const d = itemDef(item);
  const s = { ...d.stats, vision: 0 };
  for (const mid of item.mods || []) {
    const m = ITEMS[mid];
    if (!m) continue;
    for (const [k, v] of Object.entries(m.eff)) {
      if (k === 'ap') s.ap = Math.min(0.95, s.ap + v);
      else if (k === 'vision') s.vision += v;
      else if (k === 'reload') s.reload = s.reload * (1 + v);
      else s[k] = s[k] * (1 + v);
    }
  }
  s.mag = Math.round(s.mag);
  s.noise = Math.max(30, s.noise);
  return s;
}

export function magicStats(item) {
  const d = itemDef(item);
  const s = { ...d.stats, echo: 0 };
  for (const rid of item.runes || []) {
    const r = ITEMS[rid];
    if (!r) continue;
    for (const [k, v] of Object.entries(r.eff)) {
      if (k === 'echo') s.echo += v;
      else s[k] = s[k] * (1 + v);
    }
  }
  s.noise = Math.max(30, s.noise);
  return s;
}

export function toolSpeed(item) {
  const m = item?.toolMod ? ITEMS[item.toolMod] : null;
  return 1 + (m?.eff?.toolSpeed || 0);
}

export function canAttachMod(weapon, modItem) {
  const wd = itemDef(weapon);
  const md = itemDef(modItem);
  if (!wd || !md) return false;
  if (wd.type === 'gun' && md.type === 'mod') return wd.slots.includes(md.modType);
  if (wd.type === 'magic' && md.type === 'rune') return true;
  if (wd.type === 'tool' && md.type === 'mod' && md.modType === 'toolmod') return true;
  return false;
}

export function allItemsOfType(type) {
  return Object.values(ITEMS).filter((d) => d.type === type);
}
