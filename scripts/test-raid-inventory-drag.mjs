/**
 * Regression: raid inventory slot drag must move items, not ground-drop when re-rendering.
 */
import './stub-location.mjs';
import assert from 'node:assert/strict';
import fs from 'fs';
import { makeItem } from '../src/data/items.js';
import { Inventory } from '../src/systems/inventory.js';

const domSrc = fs.readFileSync('src/ui/dom.js', 'utf8');
const raidInvSrc = fs.readFileSync('src/ui/raidInventory.js', 'utf8');

const slotDrop = domSrc.slice(domSrc.indexOf('if (opts.onDropPayload)'));
assert.match(slotDrop, /e\.stopPropagation\(\)/, 'item slot drop stops propagation to document');

const docDrop = raidInvSrc.slice(raidInvSrc.indexOf('this._onDocDrop'));
assert.match(docDrop, /e\.defaultPrevented/, 'outside drop ignores handled slot drops');

console.log('Bag move semantics (inventory layer)');
{
  const band1 = makeItem('c_bandage', 5);
  band1.uid = 'b1';
  const band2 = makeItem('mat_scrap', 10);
  band2.uid = 'b2';
  const inv = new Inventory({
    kit: makeItem('kit_basic'),
    weapon1: makeItem('gun_scrap_smg'),
    bag: [band1, band2, null, null],
  });
  const gun = inv.eq.weapon1;
  gun.uid = 'wgun';
  const idx0 = inv.bag.findIndex((x) => x?.uid === 'b1');
  const idx3 = 3;
  inv.moveBag(idx0, idx3);
  assert.strictEqual(inv.bag[3]?.uid, 'b1', 'bag slot swap lands at target index');
  assert.strictEqual(inv.bag[1]?.uid, 'b2', 'unchanged stacks stay put');
  assert.strictEqual(inv.bag[0], null, 'empty target leaves source empty after swap');

  assert.ok(inv.unequip('weapon1'), 'weapon moves from slot to bag');
  assert.ok(inv.bag.some((x) => x?.uid === 'wgun'), 'weapon unequips into bag when space');
}

console.log('test-raid-inventory-drag: ok');