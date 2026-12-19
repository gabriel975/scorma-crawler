import './stub-location.mjs';
import assert from 'assert';
import {
  NODES, EDGES, NEIGHBORS, SKILL_TREE_VER, LEGACY_FULL_TOTALS,
  allNodeIds, fullTreeTotals, canUnlock, migrateSkillTree, sumStats, treeBounds,
  nodeStatLabel, describeStats,
} from '../src/data/attributes.js';
import { Inventory } from '../src/systems/inventory.js';
import { makeItem, ITEMS } from '../src/data/items.js';

const ids = allNodeIds();
assert.ok(ids.length >= 80, `expected a much bigger tree, got ${ids.length}`);
assert.ok(NODES.core, 'core node required');
assert.strictEqual(SKILL_TREE_VER, 2);

// Graph sanity
for (const [a, b] of EDGES) {
  assert.ok(NODES[a], `edge missing node ${a}`);
  assert.ok(NODES[b], `edge missing node ${b}`);
}
for (const id of ids) {
  if (id === 'core') continue;
  assert.ok(NEIGHBORS[id]?.size > 0, `${id} isolated`);
  assert.ok(typeof NODES[id].x === 'number' && typeof NODES[id].y === 'number');
  assert.ok(NODES[id].short, `${id} needs short label`);
}

assert.ok(canUnlock(Object.keys(NODES).find((id) => id !== 'core' && NEIGHBORS[id].has('core')), ['core']));

const totals = fullTreeTotals();
for (const k of Object.keys(LEGACY_FULL_TOTALS)) {
  assert.ok(k in totals || LEGACY_FULL_TOTALS[k] === 0, `missing stat ${k} in new full tree`);
}
// Per-node examples must be smaller than the old Fleet Foot / Pack Mule single-node hits.
assert.ok(NODES.agility_1.stats.speed <= 0.03, 'Fleet Foot-class node should be ~2–4× smaller than +6%');
assert.ok(NODES.scavenger_1.stats.weight <= 3, 'Pack Mule-class node should be ~2–4× smaller than +8');
assert.strictEqual(nodeStatLabel(NODES.agility_1), 'Move speed');
assert.strictEqual(nodeStatLabel(NODES.scavenger_1), 'Carry weight');
assert.strictEqual(nodeStatLabel(NODES.core), 'Core');
assert.ok(!nodeStatLabel(NODES.agility_1).includes('+'));
assert.ok(!nodeStatLabel(NODES.agility_1).includes('Fleet'));
assert.ok(describeStats(NODES.agility_1.stats).some((l) => l.includes('%')));
assert.ok(describeStats(NODES.tactics_1.stats)[0].includes('Weapon damage'));

const b = treeBounds();
assert.ok(b.width > 200 && b.height > 200);

// Migration refunds old unlocks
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

assert.deepStrictEqual(sumStats(['core']), {});

// Deploy weapon check: equipped weapon slots only (crowbar does not count)
const empty = new Inventory({});
assert.ok(!empty.hasEquippedWeapon());
const gunId = ITEMS.gun_scrap_smg ? 'gun_scrap_smg' : 'gun_pistol_0';
const bagOnly = new Inventory({ bag: [makeItem(gunId)] });
assert.ok(!bagOnly.hasEquippedWeapon(), 'bag weapon must not satisfy deploy guard');
const eq = new Inventory({ weapon1: makeItem(gunId) });
assert.ok(eq.hasEquippedWeapon());
const noGun = new Inventory({ kit: makeItem('kit_basic') });
assert.ok(!noGun.hasEquippedWeapon(), 'crowbar alone must not satisfy deploy guard');

console.log('test-skill-tree: ok', ids.length, 'nodes');
console.log('full totals', totals);
