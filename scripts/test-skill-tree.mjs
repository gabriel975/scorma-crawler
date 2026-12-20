import './stub-location.mjs';
import assert from 'assert';
import {
  NODES, EDGES, NEIGHBORS, SKILL_TREE_VER, LEGACY_FULL_TOTALS, STAT_INFO, BRANCHES,
  ACTIVES, KEYSTONES, SLOT_NODES,
  allNodeIds, fullTreeTotals, canUnlock, migrateSkillTree, sumStats, treeBounds,
  nodeStatLabel, describeStats, spentPoints, nodeCost, resetCost,
  activeAbilitySlots, isKeystoneEnabled, nodeIconKey, sumAllEffects,
} from '../src/data/attributes.js';
import {
  ICON_SPEC, ICON_VIEW, renderNodeIconSvg, hasIconDefinition, iconKindFor, iconSvgIsValid,
  svgMarkupHasDuplicateAttrs,
} from '../src/data/skillTreeIcons.js';
import { nodeDrawRadius } from '../src/ui/skillTreeLogic.js';
import { computeStats } from '../src/systems/stats.js';

const ids = allNodeIds();
const byType = { Core: 0, Stat: 0, Active: 0, Keystone: 0, Slot: 0 };
for (const id of ids) byType[NODES[id].type] = (byType[NODES[id].type] || 0) + 1;

assert.strictEqual(ids.length, 284, `expected 284 nodes, got ${ids.length}`);
assert.strictEqual(byType.Stat, 256);
assert.strictEqual(byType.Active, 10);
assert.strictEqual(byType.Keystone, 15);
assert.strictEqual(byType.Slot, 2);
assert.strictEqual(byType.Core, 1);
assert.ok(NODES.core, 'core node required');
assert.strictEqual(SKILL_TREE_VER, 3);
assert.strictEqual(Object.keys(STAT_INFO).length, 79);
assert.ok(!('lockpick' in STAT_INFO), 'lockpick must be removed from STAT_INFO');
assert.ok(LEGACY_FULL_TOTALS.lockpick > 0, 'legacy totals still keep lockpick for old-tree reports');

const totalPts = ids.filter((id) => id !== 'core').reduce((s, id) => s + nodeCost(id), 0);
assert.strictEqual(totalPts, 312, `expected 312 total points, got ${totalPts}`);

// Graph sanity
assert.strictEqual(EDGES.length, 379);
for (const [a, b] of EDGES) {
  assert.ok(NODES[a], `edge missing node ${a}`);
  assert.ok(NODES[b], `edge missing node ${b}`);
}
for (const id of ids) {
  if (id === 'core') continue;
  assert.ok(NEIGHBORS[id]?.size > 0, `${id} isolated`);
  assert.ok(typeof NODES[id].x === 'number' && typeof NODES[id].y === 'number');
  assert.ok(NODES[id].name, `${id} needs name`);
}

// No overlapping nodes (centers at least ~20 apart)
for (let i = 0; i < ids.length; i++) {
  for (let j = i + 1; j < ids.length; j++) {
    const a = NODES[ids[i]];
    const b = NODES[ids[j]];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    assert.ok(d >= 26, `nodes ${a.id} and ${b.id} overlap (${d.toFixed(2)})`);
  }
}

// Direct links and ring neighbors must not share the same stat
for (const [a, b] of EDGES) {
  const na = NODES[a];
  const nb = NODES[b];
  if (na.type === 'Stat' && nb.type === 'Stat') {
    assert.notStrictEqual(na.stat, nb.stat, `same-stat direct link ${a}–${b}`);
  }
}

// Reachable from core
const seen = new Set(['core']);
const q = ['core'];
while (q.length) {
  const cur = q.shift();
  for (const n of NEIGHBORS[cur] || []) {
    if (!seen.has(n)) { seen.add(n); q.push(n); }
  }
}
assert.strictEqual(seen.size, 284, `unreachable nodes: ${ids.filter((id) => !seen.has(id)).join(',')}`);

const start = Object.keys(NODES).find((id) => id !== 'core' && NEIGHBORS[id].has('core') && NODES[id].type === 'Stat');
assert.ok(canUnlock(start, ['core']));

const totals = fullTreeTotals();
assert.ok(!('lockpick' in totals), 'full tree totals must not include lockpick');
assert.ok(Math.abs((totals.xp || 0) - 0.20) < 1e-9, `xp nodes should total +0.20, got ${totals.xp}`);
const xpNodes = ids.filter((id) => NODES[id].stat === 'xp');
assert.ok(xpNodes.length >= 1, 'xp nodes must exist');
assert.strictEqual(xpNodes.length, 4);

for (const b of Object.keys(BRANCHES)) {
  const coreLinks = [...NEIGHBORS.core].filter((id) => NODES[id].branch === b);
  assert.strictEqual(coreLinks.length, 3, `${b} needs 3 Core links`);
}
let bridges = 0;
for (const [a, b] of EDGES) {
  if (NODES[a].branch && NODES[b].branch && NODES[a].branch !== NODES[b].branch) bridges++;
}
assert.strictEqual(bridges, 15, `expected 15 cross-branch bridges, got ${bridges}`);
const statIds = ids.filter((id) => NODES[id].type === 'Stat');
for (let i = 0; i < statIds.length; i++) {
  for (let j = i + 1; j < statIds.length; j++) {
    const a = NODES[statIds[i]];
    const b = NODES[statIds[j]];
    if (a.stat !== b.stat) continue;
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    assert.ok(d >= 42, `same-stat ring neighbors ${a.id} and ${b.id} (${d.toFixed(1)})`);
  }
}

assert.strictEqual(Object.keys(BRANCHES).length, 5);
assert.strictEqual(BRANCHES.combat.angle, -90);
assert.strictEqual(BRANCHES.arcane.angle, -18);
assert.strictEqual(BRANCHES.surv.angle, 54);
assert.strictEqual(BRANCHES.mobility.angle, 126);
assert.strictEqual(BRANCHES.tech.angle, 198);

assert.strictEqual(nodeStatLabel(NODES.core), 'Core');
assert.ok(!nodeStatLabel(NODES[start]).includes('+'));
assert.ok(describeStats({ dmg: 0.025 })[0].includes('Weapon damage'));
assert.ok(describeStats({ dmg: 0.025 })[0].includes('%'));
assert.ok(describeStats({ critDmg: 0.05 })[0].includes('×'));
assert.ok(describeStats({ hp: 4 })[0].includes('HP') || describeStats({ hp: 4 })[0].includes('health'));

const b = treeBounds();
assert.ok(b.width > 200 && b.height > 200);

// Slot gating: slot_2 needs 25 pts spent; slot_3 needs 60
assert.strictEqual(SLOT_NODES.slot_2.requireSpent, 25);
assert.strictEqual(SLOT_NODES.slot_3.requireSpent, 60);
assert.strictEqual(nodeCost(NODES.slot_2), 3);
assert.strictEqual(nodeCost(NODES.slot_3), 3);
assert.ok(!canUnlock('slot_2', ['core']), 'slot_2 locked with 0 pts spent');

const cheap = ids.filter((id) => NODES[id].type === 'Stat');
const spent24 = ['core', ...cheap.slice(0, 24)];
assert.strictEqual(spentPoints(spent24), 24);
assert.ok(!canUnlock('slot_2', spent24), 'slot_2 locked with 24 pts spent');
const spent25 = ['core', ...cheap.slice(0, 25)];
assert.strictEqual(spentPoints(spent25), 25);
assert.ok(canUnlock('slot_2', spent25), 'slot_2 unlocks at 25 pts spent');
assert.ok(!canUnlock('slot_3', spent25), 'slot_3 still locked at 25');
const spent60 = ['core', ...cheap.slice(0, 60)];
assert.strictEqual(spentPoints(spent60), 60);
assert.ok(canUnlock('slot_3', spent60), 'slot_3 unlocks at 60 pts spent');

assert.strictEqual(activeAbilitySlots(['core']), 1);
assert.strictEqual(activeAbilitySlots(['core', 'slot_2']), 2);
assert.strictEqual(activeAbilitySlots(['core', 'slot_2', 'slot_3']), 3);

assert.strictEqual(resetCost(['core']), 0);
assert.strictEqual(resetCost(['core', cheap[0], cheap[1]]), 240, 'resetCost uses 120 * nodes');
assert.strictEqual(resetCost(['core', 'slot_2']), 120, 'reset counts nodes, not weighted cost');

// Migration refunds old 4-branch unlocks (1 pt each on the old tree)
const saveLike = {
  attrPoints: 1,
  attrNodes: ['core', 'agility_1', 'agility_2', 'legacy_gone'],
  skillTreeVer: 1,
};
assert.strictEqual(migrateSkillTree(saveLike), true);
assert.deepStrictEqual(saveLike.attrNodes, ['core']);
assert.strictEqual(saveLike.attrPoints, 1 + 3);
assert.strictEqual(saveLike.skillTreeVer, SKILL_TREE_VER);
assert.strictEqual(migrateSkillTree(saveLike), false);

// Weighted refund on a current-tree save that still needs a version bump
const weighted = {
  attrPoints: 0,
  attrNodes: ['core', cheap[0], 'slot_2', Object.keys(ACTIVES)[0]],
  skillTreeVer: 2,
};
assert.strictEqual(migrateSkillTree(weighted), true);
assert.strictEqual(weighted.attrPoints, 1 + 3 + 2);
assert.deepStrictEqual(weighted.attrNodes, ['core']);

assert.deepStrictEqual(sumStats(['core']), {});
assert.ok(!('lockpick' in sumStats(allNodeIds())));

assert.strictEqual(Object.keys(ACTIVES).length, 10);
assert.strictEqual(Object.keys(KEYSTONES).length, 15);
assert.strictEqual(ACTIVES.combat_active_point_blank_blast.cooldown, 30);
assert.strictEqual(ACTIVES.arcane_active_phase_blink.mana, 15);

const ksSave = { attrNodes: ['core', 'surv_keystone_second_wind'], keystoneToggles: {} };
assert.strictEqual(isKeystoneEnabled(ksSave, 'surv_keystone_second_wind'), true);
ksSave.keystoneToggles.surv_keystone_second_wind = false;
assert.strictEqual(isKeystoneEnabled(ksSave, 'surv_keystone_second_wind'), false);
assert.strictEqual(isKeystoneEnabled({ attrNodes: ['core'] }, 'surv_keystone_second_wind'), false);

assert.strictEqual(nodeIconKey(NODES.core), 'core');
assert.strictEqual(nodeIconKey(NODES.combat_weapon_damage_1), 'Weapon damage');
assert.ok(ICON_SPEC[nodeIconKey(NODES.combat_weapon_damage_1)]);
const svg = renderNodeIconSvg(NODES.combat_weapon_damage_1, { color: '#ff8b5a', bg: '#111', size: 28 });
assert.ok(svg.includes('<svg') && svg.includes('path'));
assert.ok(iconSvgIsValid(svg));
assert.ok(svg.includes(`viewBox="-${ICON_VIEW} -${ICON_VIEW} ${ICON_VIEW * 2} ${ICON_VIEW * 2}"`), 'icons use fixed design viewBox');

// Every node must resolve to a real, non-empty, non-broken icon definition.
const brokenIcons = [];
for (const id of ids) {
  const n = NODES[id];
  const kind = iconKindFor(n);
  if (!hasIconDefinition(n)) {
    brokenIcons.push(`${id} missing ICON_SPEC for kind=${kind}`);
    continue;
  }
  for (const size of [13, 15, 18, 24, 28]) {
    const markup = renderNodeIconSvg(n, { color: '#ffd35a', bg: '#1a1622', size });
    if (!iconSvgIsValid(markup)) brokenIcons.push(`${id} invalid svg at size ${size}`);
    if (svgMarkupHasDuplicateAttrs(markup)) brokenIcons.push(`${id} duplicate XML attrs at size ${size}`);
    if (!markup.includes(`viewBox="-${ICON_VIEW}`)) brokenIcons.push(`${id} clipped viewBox at size ${size}`);
  }
}
assert.strictEqual(brokenIcons.length, 0, `broken icons:\n${brokenIcons.slice(0, 40).join('\n')}`);

// Edge clearance: no edge mid-segment may pass through an unrelated node.
function distPointToSeg(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return { d: Math.hypot(px - x1, py - y1), t: 0 };
  let t = ((px - x1) * dx + (py - y1) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return { d: Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy)), t };
}
const CLEARANCE = 6;
const throughHits = [];
for (const [a, b] of EDGES) {
  const na = NODES[a];
  const nb = NODES[b];
  for (const wid of ids) {
    if (wid === a || wid === b) continue;
    const nw = NODES[wid];
    const { d, t } = distPointToSeg(nw.x, nw.y, na.x, na.y, nb.x, nb.y);
    if (t < 0.08 || t > 0.92) continue;
    const need = nodeDrawRadius(nw) + CLEARANCE;
    if (d < need) throughHits.push(`${a}–${b} through ${wid} (d=${d.toFixed(1)}, need=${need})`);
  }
}
assert.strictEqual(throughHits.length, 0, `edges through nodes:\n${throughHits.join('\n')}`);

const effects = sumAllEffects(['core', cheap[0], 'combat_active_point_blank_blast']);
assert.ok(effects.abilities.includes('combat_active_point_blank_blast'));
assert.strictEqual(effects.activeSlots, 1);

// Stats wiring: all 79 keys, no lockpick / toolSpeed, healUse combines kit + tree
const treeSave = { attrNodes: ['core', 'surv_consumable_heal_use_speed_1', 'tech_ammo_weight_1', 'combat_crit_damage_1'] };
const st = computeStats(treeSave, null);
assert.ok(!('toolSpeed' in st), 'toolSpeed removed');
assert.ok(Math.abs(st.healUseSpeed - Math.max(0.25, 1 + NODES.surv_consumable_heal_use_speed_1.stats.healUse)) < 1e-9);
assert.ok(Math.abs(st.ammoWeight - NODES.tech_ammo_weight_1.stats.ammoWeight) < 1e-9);
assert.ok(Math.abs(st.critMul - 1.65) < 1e-9);
assert.ok(Math.abs(st.castMoveSpeed - 0.55) < 1e-9);
assert.ok(Math.abs(st.reviveHpBonus - 0.4) < 1e-9);
assert.ok(Math.abs(st.sellPriceBonus - 0.5) < 1e-9);
for (const key of [
  'critMul', 'fireRateMul', 'recoilMul', 'magBonus', 'gunNoiseMul', 'armorPierceBonus',
  'gunRangeMul', 'projSpeedMul', 'knockbackMul', 'chargeTimeMul', 'breachNoiseMul',
  'spellCostMul', 'spellRangeMul', 'spellDurationMul', 'spellAoeMul', 'castMoveSpeed',
  'shieldRegenMul', 'shieldRegenDelayBonus', 'aegisDrBonus', 'reactiveShockMul',
  'phaseBreakBonus', 'shieldCellMul', 'healRecvMul', 'bleedOutBonus', 'reviveSpeedMul',
  'reviveHpBonus', 'hazardDmgMul', 'staminaDelayBonus', 'sprintDrainMul', 'dodgeInvulnBonus',
  'walkNoiseMul', 'dodgeNoiseMul', 'overweightMul', 'containerTimeMul', 'extractTimerMul',
  'hatchTimeBonus', 'extractNoiseMul', 'sellPriceBonus', 'offeringMul', 'droneHpMul',
  'droneRepairMul', 'droneSpeedMul', 'droneCdMul', 'droneRangeMul', 'turretDmgMul',
  'turretAmmoMul', 'droneEffMul', 'collectorSlotsBonus',
]) {
  assert.ok(key in st, `computeStats missing ${key}`);
}

const full = computeStats({ attrNodes: allNodeIds() }, null);
assert.ok(Math.abs(full.xpMul - 1.20) < 1e-9);
assert.ok(full.castMoveSpeed <= 0.70 + 1e-9);
assert.ok(!('lockpick' in full));

console.log('test-skill-tree: ok', ids.length, 'nodes', totalPts, 'pts');
console.log('full totals keys', Object.keys(totals).length);
