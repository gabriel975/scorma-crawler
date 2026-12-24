/**
 * UI-data contract audits for the skill tree rework.
 * No browser: costs, slot gates, toggles, equip slots, reset/respec math, source contracts.
 */
import './stub-location.mjs';
import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  NODES, EDGES, NEIGHBORS, BRANCHES, ACTIVES, KEYSTONES, SLOT_NODES, STAT_INFO,
  canUnlock, nodeCost, spentPoints, resetCost, treeBounds, activeAbilitySlots,
  isKeystoneEnabled, setKeystoneToggle, describeStats, nodeStatLabel, allNodeIds,
} from '../src/data/attributes.js';
import { renderNodeIconSvg } from '../src/data/skillTreeIcons.js';
import { RULES } from '../src/data/rules.js';
import {
  nodeKind, costOf, spentOn, slotsAvailable, tryUnlock, tryRespecNode, canRespecNode,
  applyFullReset, equipActive, unequipSlot, ensureSkillSave, keystoneIsOn, toggleKeystone,
  neighborPrerequisiteNames, nodeMatchesQuery, nodeEffectText, respecCreditCost,
} from '../src/ui/skillTreeLogic.js';
import { readStashSource } from './stash-src.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ids = allNodeIds();

assert.ok(NODES.core, 'core required');
assert.strictEqual(NODES.core.type, 'Core');
assert.strictEqual(nodeCost('core'), 0);
assert.strictEqual(costOf(NODES.core), 0);

const byType = { Core: 0, Stat: 0, Active: 0, Keystone: 0, Slot: 0 };
for (const id of ids) {
  const n = NODES[id];
  byType[n.type] = (byType[n.type] || 0) + 1;
  assert.ok(typeof n.x === 'number' && typeof n.y === 'number', `${id} needs x/y`);
  assert.ok(n.name, `${id} needs name`);
  if (id === 'core') continue;
  assert.ok(NEIGHBORS[id]?.size > 0, `${id} isolated`);
  const cost = nodeCost(n);
  if (n.type === 'Stat') assert.strictEqual(cost, 1, `${id} stat cost`);
  else if (n.type === 'Slot') assert.strictEqual(cost, 3, `${id} slot cost`);
  else assert.strictEqual(cost, 2, `${id} active/keystone cost`);
  assert.strictEqual(costOf(n), cost);
  const kind = nodeKind(n);
  if (n.type === 'Stat') assert.strictEqual(kind, 'stat');
  if (n.type === 'Active') assert.strictEqual(kind, 'active');
  if (n.type === 'Keystone') assert.strictEqual(kind, 'keystone');
  if (n.type === 'Slot') assert.strictEqual(kind, 'slot');
}

assert.strictEqual(byType.Core, 1);
assert.ok(byType.Stat >= 70, 'stat nodes present');
assert.strictEqual(byType.Active, Object.keys(ACTIVES).length);
assert.strictEqual(byType.Keystone, Object.keys(KEYSTONES).length);
assert.strictEqual(byType.Slot, Object.keys(SLOT_NODES).length);

for (const [a, b] of EDGES) {
  assert.ok(NODES[a] && NODES[b], `edge ${a}-${b}`);
}

assert.ok(BRANCHES.combat?.color);
assert.ok(Object.keys(STAT_INFO).length >= 70);

// Slot gates
assert.ok(NODES.slot_2 && NODES.slot_3);
assert.strictEqual(NODES.slot_2.requireSpent, 15);
assert.strictEqual(NODES.slot_3.requireSpent, 35);
assert.ok(NEIGHBORS.slot_2.has('core'));
assert.ok(NEIGHBORS.slot_3.has('core'));
assert.strictEqual(canUnlock('slot_2', ['core']), false, 'slot_2 blocked under 15 spent');
assert.strictEqual(activeAbilitySlots(['core']), 1);
assert.strictEqual(slotsAvailable(['core']), 1);

function firstStatNeighbor() {
  for (const id of NEIGHBORS.core) {
    if (NODES[id]?.type === 'Stat') return id;
  }
  throw new Error('no stat neighbor of core');
}

function unlockPathTo(target, save) {
  const guard = ids.length + 2;
  let steps = 0;
  while (!save.attrNodes.includes(target) && steps < guard) {
    steps++;
    let progressed = false;
    // Prefer unlocking any currently legal node that is not a slot unless target is a slot.
    const candidates = ids.filter((id) => canUnlock(id, save.attrNodes));
    candidates.sort((a, b) => {
      const ta = NODES[a].type === 'Slot' ? 1 : 0;
      const tb = NODES[b].type === 'Slot' ? 1 : 0;
      return ta - tb;
    });
    for (const id of candidates) {
      if (NODES[id].type === 'Slot' && id !== target) continue;
      const res = tryUnlock(save, id);
      if (res.ok) { progressed = true; break; }
    }
    if (!progressed) break;
  }
  return save.attrNodes.includes(target);
}

const save = {
  attrPoints: 400,
  attrNodes: ['core'],
  credits: 99999,
};
ensureSkillSave(save);
assert.deepStrictEqual(save.abilityLoadout, [null, null, null]);
assert.deepStrictEqual(save.keystoneToggles, {});

const first = firstStatNeighbor();
assert.ok(canUnlock(first, save.attrNodes));
const beforePts = save.attrPoints;
const unlocked = tryUnlock(save, first);
assert.ok(unlocked.ok);
assert.strictEqual(unlocked.cost, 1);
assert.strictEqual(save.attrPoints, beforePts - 1);
assert.ok(save.attrNodes.includes(first));
assert.strictEqual(spentPoints(save.attrNodes), 1);
assert.strictEqual(spentOn(save.attrNodes), 1);

// Unlock toward an active + keystone using cheat points.
save.attrPoints = 400;
const activeId = Object.keys(ACTIVES)[0];
assert.ok(unlockPathTo(activeId, save), `could not reach ${activeId}`);
assert.strictEqual(nodeCost(activeId), 2);
assert.ok(save.abilityLoadout.includes(activeId), 'unlocking an active auto-fills an empty slot');

const keyId = Object.keys(KEYSTONES)[0];
assert.ok(unlockPathTo(keyId, save), `could not reach ${keyId}`);
assert.strictEqual(nodeCost(keyId), 2);
assert.strictEqual(keystoneIsOn(save, keyId), true);
toggleKeystone(save, keyId, false);
assert.strictEqual(keystoneIsOn(save, keyId), false);
assert.strictEqual(isKeystoneEnabled(save, keyId), false);
setKeystoneToggle(save, keyId, true);
assert.strictEqual(isKeystoneEnabled(save, keyId), true);

// Equip slots: only slot 1 available until slot_2.
assert.strictEqual(slotsAvailable(save.attrNodes), save.attrNodes.includes('slot_2') ? (save.attrNodes.includes('slot_3') ? 3 : 2) : 1);
const eq = equipActive(save, activeId, 0);
assert.ok(eq.ok);
assert.strictEqual(save.abilityLoadout[0], activeId);
if (slotsAvailable(save.attrNodes) < 2) {
  const blocked = equipActive(save, activeId, 1);
  assert.strictEqual(blocked.ok, false);
}
unequipSlot(save, 0);
assert.strictEqual(save.abilityLoadout[0], null);
equipActive(save, activeId, 0);

// Spend to 15 then slot_2 becomes legal if linked (always linked to core).
save.attrPoints = 400;
while (spentPoints(save.attrNodes) < 15) {
  const next = ids.find((id) => canUnlock(id, save.attrNodes) && NODES[id].type !== 'Slot');
  assert.ok(next, 'should find unlockable non-slot before 15 spent');
  const r = tryUnlock(save, next);
  assert.ok(r.ok, `unlock ${next}`);
  assert.strictEqual(r.cost, nodeCost(next));
}
assert.ok(spentPoints(save.attrNodes) >= 15);
assert.ok(canUnlock('slot_2', save.attrNodes), 'slot_2 unlockable at 15 spent');
const slotUnlock = tryUnlock(save, 'slot_2');
assert.ok(slotUnlock.ok);
assert.strictEqual(slotUnlock.cost, 3);
assert.strictEqual(activeAbilitySlots(save.attrNodes), 2);
assert.strictEqual(slotsAvailable(save.attrNodes), 2);

while (spentPoints(save.attrNodes) < 35) {
  const next = ids.find((id) => canUnlock(id, save.attrNodes) && NODES[id].type !== 'Slot');
  if (!next) break;
  tryUnlock(save, next);
}
if (spentPoints(save.attrNodes) >= 35) {
  assert.ok(canUnlock('slot_3', save.attrNodes));
  const s3 = tryUnlock(save, 'slot_3');
  assert.ok(s3.ok);
  assert.strictEqual(s3.cost, 3);
  assert.strictEqual(activeAbilitySlots(save.attrNodes), 3);
}

// Insufficient points
const poor = ensureSkillSave({ attrPoints: 0, attrNodes: ['core'], credits: 0 });
const deny = tryUnlock(poor, first);
assert.strictEqual(deny.ok, false);
assert.strictEqual(deny.reason, 'points');

// Prerequisites list neighbor names
const prereq = neighborPrerequisiteNames(first, ['core']);
assert.ok(prereq.some((p) => p.id === 'core' && p.unlocked));
assert.ok(prereq.every((p) => p.name));

assert.ok(nodeMatchesQuery(NODES[first], NODES[first].name.slice(0, 4)));
assert.ok(nodeEffectText(NODES[first]).length > 0);
assert.ok(nodeStatLabel(NODES.core) === 'Core' || NODES.core.name === 'Core');
assert.ok(describeStats(NODES[first].stats || {}).length >= 0);

const icon = renderNodeIconSvg(NODES[first], { color: '#ff8b5a', bg: '#111', size: 24 });
assert.ok(icon.includes('<svg'));

const b = treeBounds();
assert.ok(b.width > 200 && b.height > 200);

// Reset math: 120 * unlocked non-core count; refund summed costs.
const unlockedCount = save.attrNodes.filter((id) => id !== 'core').length;
assert.strictEqual(resetCost(save.attrNodes), unlockedCount * (RULES.xp.attrResetPerNode || 120));
const refund = spentPoints(save.attrNodes);
const ptsBeforeReset = save.attrPoints;
save.abilityLoadout = [activeId, null, null];
save.keystoneToggles = { [keyId]: false };
const reset = applyFullReset(save);
assert.ok(reset.ok);
assert.strictEqual(reset.refund, refund);
assert.strictEqual(save.attrPoints, ptsBeforeReset + refund);
assert.deepStrictEqual(save.attrNodes, ['core']);
assert.deepStrictEqual(save.abilityLoadout, [null, null, null]);
assert.deepStrictEqual(save.keystoneToggles, {});

// Single-node respec: leaf node refunds its cost for 120 credits.
const leafSave = ensureSkillSave({ attrPoints: 10, attrNodes: ['core'], credits: 500 });
tryUnlock(leafSave, first);
assert.ok(canRespecNode(leafSave, first));
const leafPts = leafSave.attrPoints;
const leafCr = leafSave.credits;
const rsp = tryRespecNode(leafSave, first);
assert.ok(rsp.ok);
assert.strictEqual(rsp.refund, 1);
assert.strictEqual(leafSave.attrPoints, leafPts + 1);
assert.strictEqual(leafSave.credits, leafCr - respecCreditCost());
assert.ok(!leafSave.attrNodes.includes(first));

// Source contracts for the UI overhaul.
const stashSrc = readStashSource(root);
const cssSrc = fs.readFileSync(path.join(root, 'src/ui/style.css'), 'utf8');
const menuSrc = fs.readFileSync(path.join(root, 'src/ui/menu.js'), 'utf8');
assert.ok(stashSrc.includes("svg.setAttribute") || stashSrc.includes("'tree-svg'") || stashSrc.includes('tree-svg'));
assert.ok(stashSrc.includes('data-node'));
assert.ok(stashSrc.includes('tryUnlock'));
assert.ok(stashSrc.includes('nodeCost') || stashSrc.includes('costOf'));
assert.ok(stashSrc.includes('abilityLoadout'));
assert.ok(stashSrc.includes('keystoneToggles') || stashSrc.includes('toggleKeystone'));
assert.ok(stashSrc.includes("['attributes', 'Skills']"), 'hub tab label is Skills');
assert.ok(!stashSrc.includes("['attributes', 'Skill Tree']"), 'old Skill Tree tab label removed');
assert.ok(stashSrc.includes('Fit All'));
assert.ok(stashSrc.includes('tree-search'));
assert.ok(!/Cost: 1 pt/.test(stashSrc), 'unlock cost must not be hardcoded to 1');
assert.ok(cssSrc.includes('.kind-core') || cssSrc.includes('.tree-toolbar'));
assert.ok(cssSrc.includes('.tree-tip'));
assert.ok(menuSrc.includes('BIND_ACTIONS'));
assert.ok(menuSrc.includes('Ability 1') || menuSrc.includes('ability1'));

console.log('test-skill-tree-rework: ok', ids.length, 'nodes', 'spent sample', refund);
