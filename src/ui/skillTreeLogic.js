// Skill-tree UI helpers: costs, unlock/respec, loadout/toggles, search, connectivity.
// Rendering lives in stash.js; this module is the save-mutation contract tests import.

import {
  NODES, EDGES, NEIGHBORS, BRANCHES, ACTIVES, KEYSTONES, SLOT_NODES,
  canUnlock, nodeCost, spentPoints, resetCost, activeAbilitySlots,
  isKeystoneEnabled, setKeystoneToggle, describeStats, nodeStatLabel,
} from '../data/attributes.js';
import { RULES } from '../data/rules.js';

export const KIND_LABEL = {
  core: 'Core',
  stat: 'Stat',
  active: 'Active',
  keystone: 'Keystone',
  slot: 'Slot',
};

export function nodeKind(node) {
  const n = typeof node === 'string' ? NODES[node] : node;
  if (!n) return 'stat';
  if (n.id === 'core' || n.type === 'Core') return 'core';
  const t = String(n.type || '').toLowerCase();
  if (t === 'slot') return 'slot';
  if (t === 'active') return 'active';
  if (t === 'keystone') return 'keystone';
  if (t === 'stat') return 'stat';
  if (ACTIVES && ACTIVES[n.id]) return 'active';
  if (KEYSTONES && KEYSTONES[n.id]) return 'keystone';
  if (SLOT_NODES && SLOT_NODES[n.id]) return 'slot';
  if (String(n.id || '').startsWith('slot')) return 'slot';
  if (n.key) return 'keystone';
  return 'stat';
}

export function kindLabel(node) {
  return KIND_LABEL[nodeKind(node)] || 'Stat';
}

export function costOf(nodeOrId) {
  if (typeof nodeCost === 'function') return nodeCost(nodeOrId);
  const n = typeof nodeOrId === 'string' ? NODES[nodeOrId] : nodeOrId;
  if (!n || n.id === 'core') return 0;
  if (Number.isFinite(n.cost)) return n.cost;
  const k = nodeKind(n);
  if (k === 'slot') return 3;
  if (k === 'active' || k === 'keystone') return 2;
  return 1;
}

export function spentOn(active) {
  if (typeof spentPoints === 'function') return spentPoints(active);
  let sum = 0;
  for (const id of active || []) {
    if (id === 'core') continue;
    sum += costOf(id);
  }
  return sum;
}

export function slotsAvailable(active) {
  if (typeof activeAbilitySlots === 'function') return activeAbilitySlots(active);
  const set = new Set(active || []);
  if (set.has('slot_3')) return 3;
  if (set.has('slot_2')) return 2;
  return 1;
}

export function branchColor(node) {
  const n = typeof node === 'string' ? NODES[node] : node;
  if (!n || !n.branch) return '#ffd35a';
  return BRANCHES[n.branch]?.color || '#ffd35a';
}

export function branchName(node) {
  const n = typeof node === 'string' ? NODES[node] : node;
  if (!n || !n.branch) return 'Core';
  return BRANCHES[n.branch]?.name || n.branch;
}

export function neighborsOf(id) {
  if (NEIGHBORS && NEIGHBORS[id]) return [...NEIGHBORS[id]];
  const out = [];
  for (const [a, b] of EDGES || []) {
    if (a === id) out.push(b);
    else if (b === id) out.push(a);
  }
  return out;
}

export function neighborPrerequisiteNames(id, active) {
  const names = [];
  for (const nid of neighborsOf(id)) {
    const n = NODES[nid];
    if (!n) continue;
    names.push({
      id: nid,
      name: n.name || nodeStatLabel(n),
      unlocked: (active || []).includes(nid),
    });
  }
  names.sort((a, b) => a.name.localeCompare(b.name));
  return names;
}

export function nodeEffectText(node) {
  const n = typeof node === 'string' ? NODES[node] : node;
  if (!n) return '';
  if (n.effect) return n.effect;
  if (n.desc) return n.desc;
  const kind = nodeKind(n);
  if (kind === 'active' && ACTIVES?.[n.id]?.effect) return ACTIVES[n.id].effect;
  if (kind === 'keystone' && KEYSTONES?.[n.id]?.effect) return KEYSTONES[n.id].effect;
  const lines = describeStats(n.stats || {});
  if (lines.length) return lines.join(' · ');
  return nodeStatLabel(n);
}

export function nodeMatchesQuery(node, query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return true;
  const n = typeof node === 'string' ? NODES[node] : node;
  if (!n) return false;
  const hay = [
    n.id, n.name, n.short, n.type, n.tier, n.rank, n.statName, n.stat,
    n.desc, n.effect, branchName(n), kindLabel(n), nodeStatLabel(n),
  ].filter(Boolean).join(' ').toLowerCase();
  return hay.includes(q);
}

export function ensureSkillSave(data) {
  if (!data) return data;
  if (!Array.isArray(data.attrNodes) || !data.attrNodes.includes('core')) {
    data.attrNodes = ['core'];
  }
  data.attrPoints = Math.max(0, data.attrPoints | 0);
  if (!Array.isArray(data.abilityLoadout) || data.abilityLoadout.length < 3) {
    const prev = Array.isArray(data.abilityLoadout) ? data.abilityLoadout : [];
    data.abilityLoadout = [prev[0] || null, prev[1] || null, prev[2] || null];
  }
  if (!data.keystoneToggles || typeof data.keystoneToggles !== 'object') {
    data.keystoneToggles = {};
  }
  sanitizeLoadout(data);
  return data;
}

export function sanitizeLoadout(data) {
  if (!data) return;
  const active = data.attrNodes || ['core'];
  const slots = slotsAvailable(active);
  const loadout = Array.isArray(data.abilityLoadout) ? data.abilityLoadout : [null, null, null];
  const seen = new Set();
  for (let i = 0; i < 3; i++) {
    const id = loadout[i];
    const ok = id && active.includes(id) && nodeKind(id) === 'active' && i < slots && !seen.has(id);
    loadout[i] = ok ? id : null;
    if (ok) seen.add(id);
  }
  data.abilityLoadout = [loadout[0] || null, loadout[1] || null, loadout[2] || null];
  const toggles = data.keystoneToggles && typeof data.keystoneToggles === 'object' ? data.keystoneToggles : {};
  for (const id of Object.keys(toggles)) {
    if (!active.includes(id) || nodeKind(id) !== 'keystone') delete toggles[id];
  }
  data.keystoneToggles = toggles;
}

export function keystoneIsOn(data, id) {
  if (typeof isKeystoneEnabled === 'function') return isKeystoneEnabled(data, id);
  if (!data || !id) return false;
  if (!(data.attrNodes || []).includes(id)) return false;
  const toggles = data.keystoneToggles || {};
  if (Object.prototype.hasOwnProperty.call(toggles, id)) return toggles[id] !== false;
  return true;
}

export function toggleKeystone(data, id, on) {
  ensureSkillSave(data);
  if (typeof setKeystoneToggle === 'function') setKeystoneToggle(data, id, on);
  else {
    data.keystoneToggles ||= {};
    data.keystoneToggles[id] = !!on;
  }
}

export function nodeUnlockable(id, active) {
  if (typeof canUnlock === 'function') return canUnlock(id, active);
  if (!id || !NODES[id] || (active || []).includes(id)) return false;
  return neighborsOf(id).some((n) => (active || []).includes(n));
}

export function tryUnlock(data, id) {
  ensureSkillSave(data);
  const n = NODES[id];
  if (!n) return { ok: false, reason: 'missing' };
  if (id === 'core' || data.attrNodes.includes(id)) return { ok: false, reason: 'already' };
  if (!nodeUnlockable(id, data.attrNodes)) {
    const need = n.requireSpent ?? SLOT_NODES?.[id]?.requireSpent;
    if (need != null && spentOn(data.attrNodes) < need) {
      return { ok: false, reason: 'spent', need };
    }
    return { ok: false, reason: 'locked' };
  }
  const cost = costOf(n);
  if ((data.attrPoints || 0) < cost) return { ok: false, reason: 'points', cost };
  data.attrPoints -= cost;
  data.attrNodes.push(id);
  if (nodeKind(n) === 'keystone' && data.keystoneToggles[id] == null) {
    data.keystoneToggles[id] = true;
  }
  if (nodeKind(n) === 'active') {
    const slots = slotsAvailable(data.attrNodes);
    const empty = data.abilityLoadout.findIndex((v, i) => i < slots && !v);
    if (empty >= 0) data.abilityLoadout[empty] = id;
  }
  sanitizeLoadout(data);
  return { ok: true, cost };
}

function remainingConnected(active) {
  const set = new Set(active || []);
  if (!set.has('core')) return false;
  const seen = new Set(['core']);
  const q = ['core'];
  while (q.length) {
    const cur = q.pop();
    for (const n of neighborsOf(cur)) {
      if (!set.has(n) || seen.has(n)) continue;
      seen.add(n);
      q.push(n);
    }
  }
  for (const id of set) if (!seen.has(id)) return false;
  return true;
}

export function canRespecNode(data, id) {
  if (!data || !id || id === 'core') return false;
  const active = data.attrNodes || [];
  if (!active.includes(id)) return false;
  return remainingConnected(active.filter((x) => x !== id));
}

export function respecCreditCost() {
  return RULES.xp?.attrResetPerNode || 120;
}

export function tryRespecNode(data, id) {
  ensureSkillSave(data);
  if (!canRespecNode(data, id)) return { ok: false, reason: 'blocked' };
  const credits = respecCreditCost();
  if ((data.credits || 0) < credits) return { ok: false, reason: 'credits', credits };
  const refund = costOf(id);
  data.credits -= credits;
  data.attrPoints += refund;
  data.attrNodes = data.attrNodes.filter((x) => x !== id);
  sanitizeLoadout(data);
  return { ok: true, refund, credits };
}

export function applyFullReset(data) {
  ensureSkillSave(data);
  const creditCost = typeof resetCost === 'function' ? resetCost(data.attrNodes) : Math.max(0, (data.attrNodes.length - 1)) * 120;
  if (creditCost <= 0) return { ok: false, reason: 'empty' };
  if ((data.credits || 0) < creditCost) return { ok: false, reason: 'credits', credits: creditCost };
  const refund = spentOn(data.attrNodes);
  data.credits -= creditCost;
  data.attrPoints += refund;
  data.attrNodes = ['core'];
  data.abilityLoadout = [null, null, null];
  data.keystoneToggles = {};
  return { ok: true, refund, credits: creditCost };
}

export function equipActive(data, abilityId, slotIndex) {
  ensureSkillSave(data);
  const slots = slotsAvailable(data.attrNodes);
  const i = slotIndex | 0;
  if (i < 0 || i >= slots) return { ok: false, reason: 'slot' };
  if (!abilityId || !data.attrNodes.includes(abilityId) || nodeKind(abilityId) !== 'active') {
    return { ok: false, reason: 'ability' };
  }
  for (let s = 0; s < 3; s++) {
    if (data.abilityLoadout[s] === abilityId) data.abilityLoadout[s] = null;
  }
  data.abilityLoadout[i] = abilityId;
  return { ok: true };
}

export function unequipSlot(data, slotIndex) {
  ensureSkillSave(data);
  const i = slotIndex | 0;
  if (i < 0 || i > 2) return { ok: false, reason: 'slot' };
  data.abilityLoadout[i] = null;
  return { ok: true };
}

export function unlockedActives(data) {
  return (data?.attrNodes || []).filter((id) => nodeKind(id) === 'active');
}

export function nodeHitRadius(node) {
  const k = nodeKind(node);
  if (k === 'core') return 18;
  if (k === 'keystone' || k === 'active' || k === 'slot') return 14;
  return 11;
}

/** Visual radius of the node shape (for edge trimming / clearance audits). */
export function nodeDrawRadius(node) {
  const k = nodeKind(node);
  if (k === 'core') return 16;
  if (k === 'keystone' || k === 'active') return 12;
  if (k === 'slot') return 11;
  return 10;
}

/**
 * Shorten a center-to-center edge so the stroke stops at each node's rim
 * instead of painting through the circle/diamond/square.
 */
export function edgeEndpoints(na, nb, gap = 1.5) {
  const dx = nb.x - na.x;
  const dy = nb.y - na.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const ra = nodeDrawRadius(na) + gap;
  const rb = nodeDrawRadius(nb) + gap;
  if (ra + rb >= len) {
    // Degenerate: keep a tiny mid segment so the link still reads.
    const mx = (na.x + nb.x) / 2;
    const my = (na.y + nb.y) / 2;
    return { x1: mx - ux * 2, y1: my - uy * 2, x2: mx + ux * 2, y2: my + uy * 2 };
  }
  return {
    x1: na.x + ux * ra,
    y1: na.y + uy * ra,
    x2: nb.x - ux * rb,
    y2: nb.y - uy * rb,
  };
}
