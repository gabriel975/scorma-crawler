// Attribute tree: a loose web radiating from the core. Four pure branches on the cardinal
// spokes, mixed nodes on the diagonals. A node can be bought when any connected neighbor is active.

import { RULES } from './rules.js';

export const BRANCHES = {
  agility: { name: 'Agility', color: '#6be0a0', angle: 270, blurb: 'Mobility: speed, stamina, dodging.' },
  tactics: { name: 'Tactics', color: '#ff8b5a', angle: 0, blurb: 'Combat: damage, reloads, toughness.' },
  arcana: { name: 'Arcana', color: '#b58cff', angle: 90, blurb: 'Magic: mana, casting, spell power.' },
  scavenger: { name: 'Scavenger', color: '#ffd35a', angle: 180, blurb: 'Looting: carry weight, luck, lockpicking.' },
};

// Stat keys and how they are displayed.
export const STAT_INFO = {
  speed: { name: 'Move speed', pct: true },
  stamina: { name: 'Max stamina' },
  staminaRegen: { name: 'Stamina regen', pct: true },
  dodgeCost: { name: 'Dodge stamina cost', pct: true },
  dodgeDist: { name: 'Dodge distance', pct: true },
  sprintNoise: { name: 'Sprint noise', pct: true },
  dmg: { name: 'Weapon damage', pct: true },
  reload: { name: 'Reload time', pct: true },
  spread: { name: 'Weapon spread', pct: true },
  crit: { name: 'Crit chance', pct: true },
  hp: { name: 'Max health' },
  shield: { name: 'Shield capacity', pct: true },
  melee: { name: 'Melee damage', pct: true },
  mana: { name: 'Max mana' },
  manaRegen: { name: 'Mana regen', pct: true },
  cast: { name: 'Cast time', pct: true },
  spell: { name: 'Spell damage', pct: true },
  cooldown: { name: 'Spell cooldown', pct: true },
  magicNoise: { name: 'Casting noise', pct: true },
  weight: { name: 'Carry weight' },
  slots: { name: 'Kit slots' },
  luck: { name: 'Loot quality', pct: true },
  lockpick: { name: 'Tool speed', pct: true },
  credits: { name: 'Credits found', pct: true },
  materials: { name: 'Materials found', pct: true },
  vision: { name: 'Vision range', pct: true },
  light: { name: 'Light radius', pct: true },
  xp: { name: 'XP gain', pct: true },
  breach: { name: 'Breach speed', pct: true },
};

const SPOKES = [
  { angle: 0, branch: 'tactics', nodes: [
    { name: 'Steady Hands', stats: { dmg: 0.08 } },
    { name: 'Quick Mags', stats: { reload: -0.2 } },
    { name: 'Thick Skin', stats: { hp: 20 } },
    { name: 'Marksman', stats: { spread: -0.25, crit: 0.1 } },
    { name: 'Warlord', stats: { dmg: 0.15, shield: 0.2 }, key: true },
  ] },
  { angle: 45, branch: 'tactics', mix: 'arcana', nodes: [
    { name: 'Battlemage', stats: { dmg: 0.04, spell: 0.06 } },
    { name: 'Warded Vest', stats: { hp: 10, mana: 15 } },
    { name: 'Elemental Rounds', stats: { dmg: 0.06, spell: 0.08 } },
    { name: 'Spellblade', stats: { crit: 0.08, cooldown: -0.12 } },
  ] },
  { angle: 90, branch: 'arcana', nodes: [
    { name: 'Deep Well', stats: { mana: 25 } },
    { name: 'Flowing Mana', stats: { manaRegen: 0.35 } },
    { name: 'Focused Mind', stats: { spell: 0.15 } },
    { name: 'Quick Cast', stats: { cast: -0.25 } },
    { name: 'Archmage', stats: { cooldown: -0.25, mana: 40 }, key: true },
  ] },
  { angle: 135, branch: 'arcana', mix: 'scavenger', nodes: [
    { name: 'Crystal Sense', stats: { mana: 12, weight: 4 } },
    { name: 'Attuned Pockets', stats: { manaRegen: 0.15, luck: 0.06 } },
    { name: 'Silent Rites', stats: { magicNoise: -0.3, materials: 0.2 } },
    { name: 'Lantern Eye', stats: { vision: 0.12, light: 0.25 } },
  ] },
  { angle: 180, branch: 'scavenger', nodes: [
    { name: 'Pack Mule', stats: { weight: 8 } },
    { name: 'Keen Eye', stats: { luck: 0.12 } },
    { name: 'Extra Pouches', stats: { slots: 2 } },
    { name: 'Nimble Fingers', stats: { lockpick: 0.5, credits: 0.15 } },
    { name: 'Treasure Sense', stats: { luck: 0.2, weight: 8 }, key: true },
  ] },
  { angle: 225, branch: 'scavenger', mix: 'agility', nodes: [
    { name: 'Light Step', stats: { speed: 0.03, weight: 4 } },
    { name: 'Cat Burglar', stats: { sprintNoise: -0.2, lockpick: 0.25 } },
    { name: 'Long Haul', stats: { staminaRegen: 0.15, slots: 1 } },
    { name: 'Lucky Roll', stats: { luck: 0.08, dodgeCost: -0.2 } },
  ] },
  { angle: 270, branch: 'agility', nodes: [
    { name: 'Fleet Foot', stats: { speed: 0.06 } },
    { name: 'Second Wind', stats: { stamina: 25 } },
    { name: 'Runner\'s Lungs', stats: { staminaRegen: 0.3 } },
    { name: 'Tumbler', stats: { dodgeCost: -0.3, dodgeDist: 0.15 } },
    { name: 'Ghost', stats: { speed: 0.1, sprintNoise: -0.3 }, key: true },
  ] },
  { angle: 315, branch: 'agility', mix: 'tactics', nodes: [
    { name: 'Skirmisher', stats: { speed: 0.03, dmg: 0.04 } },
    { name: 'Brawler', stats: { melee: 0.2, sprintNoise: -0.1 } },
    { name: 'Hardened', stats: { stamina: 15, hp: 10 } },
    { name: 'Breacher', stats: { breach: 0.4, melee: 0.15 } },
  ] },
];

export const NODES = {};
export const EDGES = [];

function addEdge(a, b) {
  EDGES.push([a, b]);
}

NODES.core = { id: 'core', name: 'Core', branch: null, stats: {}, x: 0, y: 0, ring: 0, desc: 'Where you start. Every path leads out from here.' };

const RING_R = [0, 62, 118, 172, 226, 282];
function pos(angle, ring, jitterSeed) {
  // Deterministic jitter so the web looks organic but stays identical between sessions.
  const j = Math.sin(jitterSeed * 12.9898) * 43758.5453;
  const jit = (j - Math.floor(j)) * 2 - 1;
  const a = ((angle + jit * (ring > 1 ? 9 : 4)) * Math.PI) / 180;
  const r = RING_R[ring] + jit * 10;
  return { x: Math.cos(a) * r, y: Math.sin(a) * r };
}

const spokeIds = {};
SPOKES.forEach((spoke, si) => {
  spokeIds[spoke.angle] = [];
  spoke.nodes.forEach((n, i) => {
    const ring = i + 1;
    const id = `${spoke.branch}${spoke.mix ? '_' + spoke.mix : ''}_${ring}`;
    const p = pos(spoke.angle, ring, si * 10 + ring);
    NODES[id] = { id, name: n.name, branch: spoke.branch, mix: spoke.mix || null, stats: n.stats, x: p.x, y: p.y, ring, key: !!n.key };
    spokeIds[spoke.angle].push(id);
    if (i === 0) addEdge('core', id);
    else addEdge(spokeIds[spoke.angle][i - 1], id);
  });
});

// Cross links between neighboring spokes to make the web.
const angles = SPOKES.map((s) => s.angle);
for (let i = 0; i < angles.length; i++) {
  const a = angles[i];
  const b = angles[(i + 1) % angles.length];
  // ring 2 ring, ring 3 (only some), ring 4 ring
  addEdge(spokeIds[a][1], spokeIds[b][1]);
  addEdge(spokeIds[a][3], spokeIds[b][3]);
  if (i % 2 === 0) addEdge(spokeIds[a][2], spokeIds[b][2]);
  else addEdge(spokeIds[a][2], spokeIds[b][3]);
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

export function describeStats(stats) {
  return Object.entries(stats).map(([k, v]) => {
    const info = STAT_INFO[k] || { name: k };
    const sign = v > 0 ? '+' : '';
    return info.pct ? `${sign}${Math.round(v * 100)}% ${info.name}` : `${sign}${v} ${info.name}`;
  });
}

export function xpForLevel(level) {
  return Math.round(RULES.xp.curveBase * Math.pow(level, RULES.xp.curveExponent));
}

export function resetCost(active) {
  return Math.max(0, active.length - 1) * RULES.xp.attrResetPerNode;
}
