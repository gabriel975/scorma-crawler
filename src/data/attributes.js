// Attribute / skill tree: a loose web radiating from the core.
// Layout is data-driven (x/y on each node) so a later drawing can re-position without rewriting unlock logic.
// Four pure branches on the cardinal spokes, mixed nodes on the diagonals.
// A node can be bought when any connected neighbor is active.

import { RULES } from './rules.js';

/** Bump when node IDs / layout change enough that old unlocks must be refunded. */
export const SKILL_TREE_VER = 2;

export const BRANCHES = {
  agility: { name: 'Agility', color: '#6be0a0', angle: 270, blurb: 'Mobility: speed, stamina, dodging.' },
  tactics: { name: 'Tactics', color: '#ff8b5a', angle: 0, blurb: 'Combat: damage, reloads, toughness.' },
  arcana: { name: 'Arcana', color: '#b58cff', angle: 90, blurb: 'Magic: mana, casting, spell power.' },
  scavenger: { name: 'Scavenger', color: '#ffd35a', angle: 180, blurb: 'Looting: carry weight, luck, lockpicking.' },
};

// Stat keys and how they are displayed.
// `short` is used on skill-tree node labels (no +X% values); `name` appears in detail/totals.
export const STAT_INFO = {
  speed: { name: 'Move speed', short: 'Move speed', pct: true },
  stamina: { name: 'Max stamina', short: 'Stamina' },
  staminaRegen: { name: 'Stamina regen', short: 'Stamina regen', pct: true },
  dodgeCost: { name: 'Dodge stamina cost', short: 'Dodge cost', pct: true },
  dodgeDist: { name: 'Dodge distance', short: 'Dodge dist', pct: true },
  sprintNoise: { name: 'Sprint noise', short: 'Sprint noise', pct: true },
  dmg: { name: 'Weapon damage', short: 'Damage', pct: true },
  reload: { name: 'Reload time', short: 'Reload', pct: true },
  spread: { name: 'Weapon spread', short: 'Spread', pct: true },
  crit: { name: 'Crit chance', short: 'Crit', pct: true },
  hp: { name: 'Max health', short: 'Max HP' },
  shield: { name: 'Shield capacity', short: 'Shield', pct: true },
  melee: { name: 'Melee damage', short: 'Melee', pct: true },
  mana: { name: 'Max mana', short: 'Mana' },
  manaRegen: { name: 'Mana regen', short: 'Mana regen', pct: true },
  cast: { name: 'Cast time', short: 'Cast time', pct: true },
  spell: { name: 'Spell damage', short: 'Spell dmg', pct: true },
  cooldown: { name: 'Spell cooldown', short: 'Cooldown', pct: true },
  magicNoise: { name: 'Casting noise', short: 'Cast noise', pct: true },
  weight: { name: 'Carry weight', short: 'Carry weight' },
  slots: { name: 'Kit slots', short: 'Kit slots' },
  luck: { name: 'Loot quality', short: 'Luck', pct: true },
  lockpick: { name: 'Tool speed', short: 'Tool speed', pct: true },
  credits: { name: 'Credits found', short: 'Credits', pct: true },
  materials: { name: 'Materials found', short: 'Materials', pct: true },
  vision: { name: 'Vision range', short: 'Vision', pct: true },
  light: { name: 'Light radius', short: 'Light', pct: true },
  xp: { name: 'XP gain', short: 'XP', pct: true },
  breach: { name: 'Breach speed', short: 'Breach', pct: true },
};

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

// Spoke definitions: many small nodes (roughly 2–4× weaker than the old single-node values),
// spread so a full tree stays near the legacy totals.
const SPOKES = [
  { angle: 0, branch: 'tactics', nodes: [
    { name: 'Steady Hands', short: 'Steady', stats: { dmg: 0.02 } },
    { name: 'Firm Grip', short: 'Grip', stats: { dmg: 0.02 } },
    { name: 'Quick Mags', short: 'Mags', stats: { reload: -0.05 } },
    { name: 'Speed Loader', short: 'Loader', stats: { reload: -0.05 } },
    { name: 'Thick Skin', short: 'Skin', stats: { hp: 5 } },
    { name: 'Iron Hide', short: 'Hide', stats: { hp: 5 } },
    { name: 'Tight Group', short: 'Group', stats: { spread: -0.06 } },
    { name: 'Marksman', short: 'Mark', stats: { spread: -0.06, crit: 0.03 } },
    { name: 'Deadeye', short: 'Eye', stats: { crit: 0.03 } },
    { name: 'Hard Plate', short: 'Plate', stats: { shield: 0.05 } },
    { name: 'War Path', short: 'Path', stats: { dmg: 0.03, shield: 0.05 } },
    { name: 'Warlord', short: 'Warlord', stats: { dmg: 0.04, shield: 0.05 }, key: true },
  ] },
  { angle: 45, branch: 'tactics', mix: 'arcana', nodes: [
    { name: 'Battlemage', short: 'Battle', stats: { dmg: 0.015, spell: 0.02 } },
    { name: 'Hex Round', short: 'Hex', stats: { dmg: 0.015 } },
    { name: 'Warded Vest', short: 'Vest', stats: { hp: 4, mana: 5 } },
    { name: 'Rune Plate', short: 'Rune', stats: { hp: 3, mana: 5 } },
    { name: 'Elemental Tip', short: 'Tip', stats: { dmg: 0.02, spell: 0.025 } },
    { name: 'Charged Shot', short: 'Charge', stats: { spell: 0.025 } },
    { name: 'Spellblade', short: 'Blade', stats: { crit: 0.025, cooldown: -0.04 } },
    { name: 'Arc Edge', short: 'Edge', stats: { crit: 0.025, cooldown: -0.04 } },
    { name: 'War Channel', short: 'Channel', stats: { dmg: 0.015, spell: 0.02 } },
    { name: 'Aegis Mind', short: 'Aegis', stats: { mana: 5, shield: 0.03 } },
  ] },
  { angle: 90, branch: 'arcana', nodes: [
    { name: 'Deep Well', short: 'Well', stats: { mana: 8 } },
    { name: 'Wider Well', short: 'Wider', stats: { mana: 8 } },
    { name: 'Flowing Mana', short: 'Flow', stats: { manaRegen: 0.08 } },
    { name: 'Tide', short: 'Tide', stats: { manaRegen: 0.08 } },
    { name: 'Focused Mind', short: 'Focus', stats: { spell: 0.04 } },
    { name: 'Clear Thought', short: 'Clear', stats: { spell: 0.04 } },
    { name: 'Quick Cast', short: 'Cast', stats: { cast: -0.06 } },
    { name: 'Snap Cast', short: 'Snap', stats: { cast: -0.06 } },
    { name: 'Short Cycle', short: 'Cycle', stats: { cooldown: -0.06 } },
    { name: 'Deep Reserve', short: 'Reserve', stats: { mana: 10 } },
    { name: 'High Arcana', short: 'High', stats: { spell: 0.04, mana: 8 } },
    { name: 'Archmage', short: 'Arch', stats: { cooldown: -0.08, mana: 12 }, key: true },
  ] },
  { angle: 135, branch: 'arcana', mix: 'scavenger', nodes: [
    { name: 'Crystal Sense', short: 'Crystal', stats: { mana: 4, weight: 1 } },
    { name: 'Shard Pocket', short: 'Shard', stats: { mana: 4, weight: 1 } },
    { name: 'Attuned Pockets', short: 'Attune', stats: { manaRegen: 0.04, luck: 0.02 } },
    { name: 'Lucky Weave', short: 'Weave', stats: { manaRegen: 0.04, luck: 0.02 } },
    { name: 'Silent Rites', short: 'Rites', stats: { magicNoise: -0.08, materials: 0.05 } },
    { name: 'Mute Glyph', short: 'Mute', stats: { magicNoise: -0.08, materials: 0.05 } },
    { name: 'Lantern Eye', short: 'Lantern', stats: { vision: 0.03, light: 0.06 } },
    { name: 'Far Glow', short: 'Glow', stats: { vision: 0.03, light: 0.06 } },
    { name: 'Gleaner', short: 'Glean', stats: { materials: 0.05, credits: 0.03 } },
    { name: 'Seer Pack', short: 'Seer', stats: { light: 0.06, weight: 1 } },
  ] },
  { angle: 180, branch: 'scavenger', nodes: [
    { name: 'Pack Mule', short: 'Pack', stats: { weight: 2 } },
    { name: 'Deep Pack', short: 'Deep', stats: { weight: 2 } },
    { name: 'Keen Eye', short: 'Keen', stats: { luck: 0.03 } },
    { name: 'Sharper Eye', short: 'Sharp', stats: { luck: 0.03 } },
    { name: 'Extra Pouches', short: 'Pouch', stats: { slots: 1 } },
    { name: 'Side Bag', short: 'Bag', stats: { slots: 1 } },
    { name: 'Nimble Fingers', short: 'Nimble', stats: { lockpick: 0.12, credits: 0.03 } },
    { name: 'Soft Touch', short: 'Soft', stats: { lockpick: 0.12, credits: 0.03 } },
    { name: 'Finder', short: 'Find', stats: { luck: 0.04 } },
    { name: 'Hauler', short: 'Haul', stats: { weight: 2, slots: 1 } },
    { name: 'Fortune', short: 'Fortune', stats: { luck: 0.05, credits: 0.04 } },
    { name: 'Treasure Sense', short: 'Treasure', stats: { luck: 0.06, weight: 3 }, key: true },
  ] },
  { angle: 225, branch: 'scavenger', mix: 'agility', nodes: [
    { name: 'Light Step', short: 'Light', stats: { speed: 0.01, weight: 1 } },
    { name: 'Quiet Sole', short: 'Sole', stats: { speed: 0.01, weight: 1 } },
    { name: 'Cat Burglar', short: 'Cat', stats: { sprintNoise: -0.05, lockpick: 0.06 } },
    { name: 'Shadow Pad', short: 'Pad', stats: { sprintNoise: -0.05, lockpick: 0.06 } },
    { name: 'Long Haul', short: 'Long', stats: { staminaRegen: 0.04, slots: 1 } },
    { name: 'Second Bag', short: '2nd Bag', stats: { staminaRegen: 0.04, slots: 1 } },
    { name: 'Lucky Roll', short: 'Roll', stats: { luck: 0.02, dodgeCost: -0.05 } },
    { name: 'Slip Away', short: 'Slip', stats: { luck: 0.02, dodgeCost: -0.05 } },
    { name: 'Scout Pack', short: 'Scout', stats: { weight: 1, speed: 0.01 } },
    { name: 'Ghost Thief', short: 'Thief', stats: { sprintNoise: -0.05, lockpick: 0.06 } },
  ] },
  { angle: 270, branch: 'agility', nodes: [
    { name: 'Fleet Foot', short: 'Fleet', stats: { speed: 0.02 } },
    { name: 'Quick Step', short: 'Quick', stats: { speed: 0.02 } },
    { name: 'Second Wind', short: 'Wind', stats: { stamina: 6 } },
    { name: 'Third Wind', short: '3rd', stats: { stamina: 6 } },
    { name: "Runner's Lungs", short: 'Lungs', stats: { staminaRegen: 0.08 } },
    { name: 'Deep Breath', short: 'Breath', stats: { staminaRegen: 0.08 } },
    { name: 'Tumbler', short: 'Tumble', stats: { dodgeCost: -0.08, dodgeDist: 0.04 } },
    { name: 'Roll Out', short: 'Roll', stats: { dodgeCost: -0.08, dodgeDist: 0.04 } },
    { name: 'Soft Sprint', short: 'Soft', stats: { sprintNoise: -0.08 } },
    { name: 'Silent Run', short: 'Silent', stats: { sprintNoise: -0.08 } },
    { name: 'Blur', short: 'Blur', stats: { speed: 0.02, dodgeDist: 0.03 } },
    { name: 'Ghost', short: 'Ghost', stats: { speed: 0.03, sprintNoise: -0.08 }, key: true },
  ] },
  { angle: 315, branch: 'agility', mix: 'tactics', nodes: [
    { name: 'Skirmisher', short: 'Skirm', stats: { speed: 0.01, dmg: 0.015 } },
    { name: 'Hit Run', short: 'Hit', stats: { speed: 0.01, dmg: 0.015 } },
    { name: 'Brawler', short: 'Brawl', stats: { melee: 0.05, sprintNoise: -0.03 } },
    { name: 'Heavy Hand', short: 'Hand', stats: { melee: 0.05, sprintNoise: -0.03 } },
    { name: 'Hardened', short: 'Hard', stats: { stamina: 5, hp: 4 } },
    { name: 'Toughen', short: 'Tough', stats: { stamina: 5, hp: 3 } },
    { name: 'Breacher', short: 'Breach', stats: { breach: 0.1, melee: 0.04 } },
    { name: 'Door Kick', short: 'Kick', stats: { breach: 0.1, melee: 0.04 } },
    { name: 'Frontline', short: 'Front', stats: { hp: 3, dmg: 0.015 } },
    { name: 'Raid Rush', short: 'Rush', stats: { breach: 0.1, speed: 0.01 } },
  ] },
];

export const NODES = {};
export const EDGES = [];

function addEdge(a, b) {
  if (a === b) return;
  EDGES.push([a, b]);
}

NODES.core = {
  id: 'core',
  name: 'Core',
  short: 'Core',
  branch: null,
  stats: {},
  x: 0,
  y: 0,
  ring: 0,
  desc: 'Where you start. Every path leads out from here.',
};

// Radial layout — tweak RING_R or per-node x/y later without changing unlock graph shape.
const RING_R = [0, 52, 96, 140, 184, 228, 272, 316, 360, 404, 448, 492, 536];

function pos(angle, ring, jitterSeed) {
  const j = Math.sin(jitterSeed * 12.9898) * 43758.5453;
  const jit = (j - Math.floor(j)) * 2 - 1;
  const a = ((angle + jit * (ring > 1 ? 6 : 3)) * Math.PI) / 180;
  const r = (RING_R[ring] ?? (ring * 44)) + jit * 8;
  return { x: Math.cos(a) * r, y: Math.sin(a) * r };
}

const spokeIds = {};
SPOKES.forEach((spoke, si) => {
  spokeIds[spoke.angle] = [];
  spoke.nodes.forEach((n, i) => {
    const ring = i + 1;
    const id = `${spoke.branch}${spoke.mix ? '_' + spoke.mix : ''}_${ring}`;
    const p = pos(spoke.angle, ring, si * 10 + ring);
    NODES[id] = {
      id,
      name: n.name,
      short: n.short || n.name,
      branch: spoke.branch,
      mix: spoke.mix || null,
      stats: n.stats,
      x: p.x,
      y: p.y,
      ring,
      key: !!n.key,
    };
    spokeIds[spoke.angle].push(id);
    if (i === 0) addEdge('core', id);
    else addEdge(spokeIds[spoke.angle][i - 1], id);
  });
});

// Cross links between neighboring spokes.
const angles = SPOKES.map((s) => s.angle);
for (let i = 0; i < angles.length; i++) {
  const a = angles[i];
  const b = angles[(i + 1) % angles.length];
  const A = spokeIds[a];
  const B = spokeIds[b];
  const links = [
    [1, 1], [3, 3], [5, 5], [7, 7], [9, 9],
  ];
  for (const [ra, rb] of links) {
    if (A[ra] && B[rb]) addEdge(A[ra], B[rb]);
  }
  if (i % 2 === 0) {
    if (A[2] && B[2]) addEdge(A[2], B[2]);
    if (A[6] && B[6]) addEdge(A[6], B[6]);
  } else {
    if (A[2] && B[3]) addEdge(A[2], B[3]);
    if (A[6] && B[7]) addEdge(A[6], B[7]);
  }
}

export const NEIGHBORS = {};
for (const [a, b] of EDGES) {
  (NEIGHBORS[a] ||= new Set()).add(b);
  (NEIGHBORS[b] ||= new Set()).add(a);
}

export function canUnlock(id, active) {
  if (active.includes(id)) return false;
  for (const n of NEIGHBORS[id] || []) if (active.includes(n)) return true;
  return false;
}

export function sumStats(active) {
  const out = {};
  for (const id of active) {
    const n = NODES[id];
    if (!n) continue;
    for (const [k, v] of Object.entries(n.stats)) out[k] = (out[k] || 0) + v;
  }
  return out;
}

export function allNodeIds() {
  return Object.keys(NODES);
}

export function fullTreeTotals() {
  return sumStats(allNodeIds());
}

export function describeStats(stats) {
  return Object.entries(stats || {}).map(([k, v]) => {
    const info = STAT_INFO[k] || { name: k };
    const sign = v > 0 ? '+' : '';
    return info.pct ? `${sign}${Math.round(v * 100)}% ${info.name}` : `${sign}${v} ${info.name}`;
  });
}

/** Short stat name(s) for tree node labels — no +X% values. Core → "Core". */
export function nodeStatLabel(nodeOrStats) {
  const stats = nodeOrStats?.stats != null ? nodeOrStats.stats : nodeOrStats;
  const keys = Object.keys(stats || {});
  if (!keys.length) return 'Core';
  return keys.map((k) => STAT_INFO[k]?.short || STAT_INFO[k]?.name || k).join(' · ');
}

export function xpForLevel(level) {
  return Math.round(RULES.xp.curveBase * Math.pow(level, RULES.xp.curveExponent));
}

export function resetCost(active) {
  return Math.max(0, active.length - 1) * RULES.xp.attrResetPerNode;
}

/**
 * Refund spent points when the tree version changes or unlocked IDs no longer exist.
 * Returns true if a refund was applied.
 */
export function migrateSkillTree(data) {
  if (!data) return false;
  if (!Array.isArray(data.attrNodes) || !data.attrNodes.includes('core')) {
    data.attrNodes = ['core'];
  }
  const ver = data.skillTreeVer || 1;
  const invalid = data.attrNodes.some((id) => !NODES[id]);
  if (ver >= SKILL_TREE_VER && !invalid) return false;
  const spent = data.attrNodes.filter((id) => id !== 'core').length;
  data.attrPoints = (data.attrPoints || 0) + spent;
  data.attrNodes = ['core'];
  data.skillTreeVer = SKILL_TREE_VER;
  return spent > 0 || ver < SKILL_TREE_VER;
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
