/**
 * Static checks: Ready Up pre-raid class (no space in h() tag), scroll restore markers, quick-use 3–9.
 */
import './stub-location.mjs';
import assert from 'assert';
import fs from 'fs';
import { Inventory, QUICK_SLOTS } from '../src/systems/inventory.js';
import { makeItem, ITEMS } from '../src/data/items.js';

const stash = fs.readFileSync('src/ui/stash.js', 'utf8');
const raidInv = fs.readFileSync('src/ui/raidInventory.js', 'utf8');
const css = fs.readFileSync('src/ui/style.css', 'utf8');

assert.ok(stash.includes("h('div.deploy-play.pre-raid')"), 'pre-raid root uses dotted classes');
assert.ok(!stash.includes("slim-top pre-raid"), 'no space-separated class in h() tag');
assert.ok(stash.includes('pre-raid-lobby-btn'), 'Lobby back button on bottom row');
assert.ok(!/deploy-top\.slim[\s\S]*← Lobby/.test(stash), 'Lobby button not in top bar');
assert.ok(stash.includes('captureScroll'), 'stash scroll capture');
assert.ok(stash.includes('restoreScroll'), 'stash scroll restore');
assert.ok(stash.includes("'data-scroll': 'craft'"), 'crafting scroll key');
assert.ok(raidInv.includes('captureScroll'), 'raid inv scroll capture');
assert.ok(css.includes('max-height: min(280px, 38vh)'), 'shorter lobby quests');
assert.ok(css.includes('.lobby-stage') && /lobby-stage \{[^}]*border:\s*0/s.test(css), 'lobby stage border removed');

assert.strictEqual(QUICK_SLOTS.length, 9);
assert.strictEqual(ITEMS.kit_basic.quickUse, 3);
assert.strictEqual(new Inventory({ kit: makeItem('kit_basic', 1) }).quickSlotCount(), 3);
assert.strictEqual(new Inventory({ kit: makeItem('kit_heavy_4', 1) }).quickSlotCount(), 9);

console.log('test-lobby-ready-scroll: ok');
