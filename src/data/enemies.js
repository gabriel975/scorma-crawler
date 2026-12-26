// @ts-check
// Enemy families, their weaknesses, and every enemy type.
// weak: damage multiplier > 1; resist: < 1. Elements not listed take 1x.
export const FAMILIES = {
  undead: {
    name: 'Undead',
    color: '#9fd3a8',
    weak: { fire: 1.6, nature: 1.5 },
    resist: {},
    blurb: 'Things that should have stayed buried. Fire and living growth undo them.',
  },
  machines: {
    name: 'Machines',
    color: '#ffb469',
    weak: { lightning: 1.7 },
    resist: { fire: 0.5 },
    blurb: 'Old mining automata still following dead orders. Lightning shorts them; armor shrugs off soft rounds.',
  },
  beasts: {
    name: 'Beasts',
    color: '#e8a3ff',
    weak: { ice: 1.5 },
    resist: { nature: 0.5 },
    blurb: 'Cave life that learned to hunt by sound. Ice slows them, shotguns stop them.',
  },
  cultists: {
    name: 'Cultists',
    color: '#ff8b8b',
    weak: {},
    resist: { void: 0.5 },
    blurb: 'Scorma worshippers with guns and borrowed magic. No real weakness; they resist the void they pray to.',
  },
};

// speed px/s, hp, dmg, see: vision range px, fov degrees, hear: hearing multiplier,
// atk: 'melee' | 'ranged' | 'swarm' | 'turret', def: DEF on the shared DR formula
export const ENEMIES = {
  // ---- Undead
  zombie: {
    name: 'Rot Walker', family: 'undead', hp: 60, speed: 42, dmg: 12, size: 16, xp: 14,
    see: 110, fov: 160, hear: 1.0, atk: 'melee', atkRange: 18, atkRate: 1.1, bulletSoak: 0.5, def: 5,
    desc: 'Slow, relentless, and spongy. Bullets lose themselves in the rot; burn it.',
    codex: 'Bullets deal half damage. Fire and nature deal extra.',
    drops: ['mat_bone', 'mat_cloth'],
  },
  skeleton_archer: {
    name: 'Bone Archer', family: 'undead', hp: 34, speed: 55, dmg: 10, size: 16, xp: 18,
    see: 170, fov: 120, hear: 1.0, atk: 'ranged', atkRange: 150, atkRate: 1.6, projSpeed: 210, def: 0,
    desc: 'Keeps its distance and lobs bone arrows. Brittle.',
    codex: 'Fragile at close range. Shatters under shotguns too.',
    drops: ['mat_bone', 'ammo_light', 'ammo_shell'],
  },
  wraith: {
    name: 'Wraith', family: 'undead', hp: 45, speed: 70, dmg: 16, size: 16, xp: 34,
    see: 150, fov: 200, hear: 1.3, atk: 'melee', atkRange: 20, atkRate: 0.9, bulletImmune: true, phase: true, def: 0,
    desc: 'A drifting shroud of cold. Bullets pass through it; only magic and melee bite.',
    codex: 'IMMUNE to bullets. Use magic or melee. Fire and nature are best.',
    drops: ['mat_crystal', 'mat_cloth', 'ammo_light'],
  },
  // ---- Machines
  drone: {
    name: 'Scrap Drone', family: 'machines', hp: 28, speed: 95, dmg: 8, size: 12, xp: 12,
    see: 160, fov: 100, hear: 0.7, atk: 'ranged', atkRange: 120, atkRate: 1.2, projSpeed: 260, def: 10,
    desc: 'Fast flying scrap with a welding laser. Erratic.',
    codex: 'Light armor. Lightning stuns and shorts it out.',
    drops: ['mat_scrap', 'mat_circuit', 'ammo_light'],
  },
  turret: {
    name: 'Sentry Turret', family: 'machines', hp: 90, speed: 0, dmg: 9, size: 16, xp: 26,
    see: 220, fov: 90, hear: 0.3, atk: 'turret', atkRange: 210, atkRate: 3.5, projSpeed: 300, def: 40, turnRate: 1.6,
    desc: 'Bolted down and patient. Sweeps a cone; approach from behind.',
    codex: 'Heavily armored: AP rounds or lightning. Cannot move. Approach from behind its cone.',
    drops: ['mat_scrap', 'mat_scrap', 'mat_circuit', 'ammo_rifle'],
  },
  golem: {
    name: 'Iron Golem', family: 'machines', hp: 200, speed: 38, dmg: 26, size: 22, xp: 65,
    see: 120, fov: 140, hear: 0.8, atk: 'melee', atkRange: 26, atkRate: 0.6, def: 60, knockResist: 0.8,
    desc: 'A walking furnace of riveted plates. Slow swing, long reach.',
    codex: 'Heavy armor soaks bullets. Lightning stuns it. Keep moving.',
    drops: ['mat_scrap', 'mat_circuit', 'mat_circuit', 'ammo_heavy'],
  },
  // ---- Beasts
  crawler: {
    name: 'Cave Crawler', family: 'beasts', hp: 40, speed: 100, dmg: 11, size: 14, xp: 15,
    see: 100, fov: 180, hear: 1.6, atk: 'melee', atkRange: 16, atkRate: 1.4, lunge: true, def: 0,
    desc: 'Pale, fast, blind. Hunts by sound and lunges.',
    codex: 'Nearly blind but hears everything. Ice slows the lunge.',
    drops: ['mat_bone', 'mat_fiber'],
  },
  hound: {
    name: 'Root Hound', family: 'beasts', hp: 70, speed: 115, dmg: 15, size: 16, xp: 24,
    see: 140, fov: 150, hear: 1.4, atk: 'melee', atkRange: 18, atkRate: 1.0, pack: true, def: 0,
    desc: 'Hunts in packs along the root tunnels. Howls bring friends.',
    codex: 'Howls alert the pack. Shotguns and ice break the charge.',
    drops: ['mat_fiber', 'mat_bone'],
  },
  swarm: {
    name: 'Spider Swarm', family: 'beasts', hp: 22, speed: 80, dmg: 5, size: 12, xp: 8,
    see: 80, fov: 220, hear: 1.2, atk: 'swarm', atkRange: 14, atkRate: 2.5, group: 4, def: 0,
    desc: 'A carpet of small bites. Individually nothing; together, death by a thousand cuts.',
    codex: 'Comes in groups. Shotgun pellets and fire clear them fast.',
    drops: ['mat_fiber'],
  },
  // ---- Cultists
  cult_gunner: {
    name: 'Cult Gunner', family: 'cultists', hp: 55, speed: 62, dmg: 9, size: 16, xp: 22, def: 20,
    see: 180, fov: 110, hear: 1.0, atk: 'ranged', atkRange: 170, atkRate: 2.2, projSpeed: 330, burst: 3, cover: true,
    desc: 'Scavenged rifle, borrowed faith. Fires in bursts and backs away.',
    codex: 'Bursts of three. No weakness; resists void. Flank it.',
    drops: ['ammo_rifle', 'mat_powder', 'mat_cloth', 'ammo_light'],
  },
  cult_caster: {
    name: 'Cult Caster', family: 'cultists', hp: 48, speed: 58, dmg: 18, size: 16, xp: 30, def: 25,
    see: 170, fov: 120, hear: 1.0, atk: 'ranged', atkRange: 160, atkRate: 0.7, projSpeed: 170, element: 'void', homing: 0.6,
    desc: 'Hurls slow void bolts that bend toward you.',
    codex: 'Void bolts track you: dodge late. Resists void.',
    drops: ['mat_crystal', 'mat_powder', 'mat_cloth', 'ammo_light'],
  },
  // ---- Bespoke Biome Elites
  foreman_mech: {
    name: 'Foreman Mech', family: 'machines', hp: 260, speed: 55, dmg: 22, size: 22, xp: 95, def: 75,
    see: 185, fov: 130, hear: 0.9, atk: 'ranged', atkRange: 155, atkRate: 1.4, projSpeed: 290, burst: 3,
    knockResist: 0.6, elite: true,
    desc: 'Heavy mining rig retrofitted with a burst autocannon. Armored and shielded.',
    codex: 'Elite machine. Heavy armor and shield; lightning strips both fast.',
    drops: ['mat_alloy', 'mat_circuit', 'ammo_heavy', 'ammo_rifle'],
  },
  sporeweaver: {
    name: 'Sporeweaver', family: 'beasts', hp: 180, speed: 72, dmg: 18, size: 18, xp: 85, def: 0,
    see: 175, fov: 150, hear: 1.3, atk: 'ranged', atkRange: 165, atkRate: 1.1, projSpeed: 210,
    element: 'nature', slow: true, elite: true,
    desc: 'Bloated fungal stalker that lobs toxic slowing spores from cover.',
    codex: 'Elite beast. Nature spores poison and slow; ice shatters it.',
    drops: ['mat_fiber', 'mat_med', 'mat_crystal', 'ammo_shell'],
  },
  dread_knight: {
    name: 'Dread Knight', family: 'undead', hp: 220, speed: 68, dmg: 24, size: 20, xp: 105, def: 70,
    see: 160, fov: 150, hear: 1.1, atk: 'melee', atkRange: 28, atkRate: 0.9,
    bulletSoak: 0.35, knockResist: 0.5, lunge: true, cleave: true, elite: true,
    desc: 'Armored tomb champion with a lunging cleave and runed ward.',
    codex: 'Elite undead. Soaks bullets and lunges with a wide cleave. Fire and nature melt it.',
    drops: ['mat_bone', 'mat_alloy', 'mat_void', 'ammo_heavy'],
  },
  rift_sentinel: {
    name: 'Rift Sentinel', family: 'machines', hp: 300, speed: 48, dmg: 20, size: 22, xp: 120, def: 80,
    see: 200, fov: 140, hear: 0.8, atk: 'ranged', atkRange: 190, atkRate: 0.85, projSpeed: 240,
    element: 'void', burst: 2, knockResist: 0.7, elite: true,
    desc: 'Brass-and-void automaton that fires void lances through fractured space.',
    codex: 'Elite machine. Heavy armor; void lances track briefly. Lightning shorts its core.',
    drops: ['mat_alloy', 'mat_circuit', 'mat_void', 'ammo_rifle'],
  },
  // Stationary practice target for the Training Ground (no XP / drops).
  target_dummy: {
    name: 'Target Dummy', family: 'machines', hp: 500, speed: 0, dmg: 0, size: 16, xp: 0,
    see: 0, fov: 0, hear: 0, atk: 'melee', atkRange: 0, atkRate: 99, def: 0,
    dummy: true, knockResist: 1,
    desc: 'A bolted practice target.',
    codex: 'Does not fight back.',
    drops: [],
  },
};

export const BIOME_ELITES = {
  foundry: ['foreman_mech'],
  conservatory: ['sporeweaver'],
  catacombs: ['dread_knight'],
  observatory: ['rift_sentinel'],
  // Legacy aliases until PR4.
  mines: ['foreman_mech'],
  roots: ['sporeweaver'],
  tombs: ['dread_knight'],
};

export const BOSSES = {
  drill_colossus: {
    name: 'Drill Colossus', family: 'machines', hp: 1400, speed: 55, dmg: 34, size: 44, xp: 600, def: 120, knockResist: 1,
    see: 260, fov: 360, hear: 2, atk: 'boss', atkRange: 40,
    desc: 'The Foundry\'s last excavator, still digging for something that was never ore.',
    codex: 'Charges in straight lines and launches scrap drones. Weak to lightning; shoot the glowing core between charges.',
    phases: ['charge', 'drones', 'spin'],
    flavor: 'foundry_excavator',
  },
  rootmother: {
    name: 'Rootmother', family: 'beasts', hp: 1200, speed: 45, dmg: 28, size: 44, xp: 600, def: 15, knockResist: 1,
    weak: { fire: 2.0 },
    see: 240, fov: 360, hear: 2, atk: 'boss', atkRange: 44,
    desc: 'The Conservatory has a Blight Heart and it is hungry.',
    codex: 'Erupts roots under you and calls hounds. Burn her: fire does double. Keep moving when the ground trembles.',
    phases: ['roots', 'hounds', 'slam'],
    flavor: 'blight_heart',
  },
  tomb_lich: {
    name: 'Tomb Lich', family: 'undead', hp: 1100, speed: 40, dmg: 30, size: 32, xp: 600, def: 90, bulletSoak: 0.5, knockResist: 1,
    see: 280, fov: 360, hear: 2, atk: 'boss', atkRange: 220,
    desc: 'Obsidian-crowned, patient as dust.',
    codex: 'Teleports, hurls void volleys and raises the dead. Fire and nature burn through it; bullets do half.',
    phases: ['volley', 'raise', 'blink'],
    flavor: 'obsidian_lich',
  },
  // Phase 5 PR4 — multi-stage endgame boss (Archon Sanctum).
  aethelgard: {
    name: 'Aethelgard, the Shattered Archon', family: 'machines', hp: 2000, speed: 44, dmg: 38, size: 52, xp: 1200, def: 100, knockResist: 1,
    see: 280, fov: 360, hear: 2, atk: 'boss', atkRange: 52,
    desc: 'A brass colossus shattered across its own sanctum. Starlight bleeds from every crack.',
    codex: 'Three phases. Break LOS behind brass pylons against Starlance. Destroy Shield Conduits in phase 2. Stay on the shrinking safe ring in phase 3. Lightning bites deepest.',
    phases: ['starlance', 'orrery_sweep', 'astrolabe_volley'],
    flavor: 'shattered_archon',
    dropsBossKey: true,
    arena: 'archon_sanctum',
  },
};

export const BOSS_MINIONS = {
  drill_colossus: 'drone',
  rootmother: 'hound',
  tomb_lich: 'zombie',
  aethelgard: 'rift_sentinel',
  observatory_archon: 'rift_sentinel',
};

/** Resolve PR2 placeholder id → aethelgard. */
export function resolveBossType(type) {
  return type === 'observatory_archon' ? 'aethelgard' : type;
}

export function enemyDef(type) {
  const t = resolveBossType(type);
  return ENEMIES[t] || BOSSES[t] || ENEMIES[type] || BOSSES[type];
}

// Damage multiplier for an element against a family (and type-specific rules).
export function damageMultiplier(type, element, isBullet, ap = 0) {
  const d = enemyDef(type);
  if (!d) return 1;
  const fam = FAMILIES[d.family];
  let m = 1;
  const weak = d.weak?.[element] ?? fam.weak[element];
  const resist = d.resist?.[element] ?? fam.resist[element];
  if (weak) m *= weak;
  if (resist) m *= resist;
  if (isBullet) {
    if (d.bulletImmune) return 0;
    if (d.bulletSoak) m *= d.bulletSoak;
  }
  return m;
}

export function enemyDefense(typeOrEnemy) {
  if (typeOrEnemy && typeof typeOrEnemy === 'object') {
    const base = typeOrEnemy.def?.def != null ? typeOrEnemy.def.def : (enemyDef(typeOrEnemy.type)?.def || 0);
    const shred = typeOrEnemy.defShred > 0 ? 0.5 : 1;
    return Math.max(0, (Number(base) || 0) * shred);
  }
  return Math.max(0, Number(enemyDef(typeOrEnemy)?.def) || 0);
}

/** Apply DEF-based DR. isBullet is ignored — DR applies to every damage type. */
export function armorReduce(type, dmg, isBullet, ap = 0, enemy = null) {
  void isBullet;
  const defVal = enemy ? enemyDefense(enemy) : enemyDefense(type);
  // Keep this file free of defense.js/items.js so dungeon gen stays Node-safe.
  const a = Math.max(0, Math.min(1, Number(ap) || 0));
  const eff = Math.max(0, Number(defVal) || 0) * (1 - a);
  const incoming = Math.max(0, Number(dmg) || 0);
  return incoming * (1 - eff / (eff + 100));
}
