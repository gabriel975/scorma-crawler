/**
 * Static checks: Ready Up pre-raid class (no space in h() tag), scroll restore markers, quick-use 3–9.
 */
import './stub-location.mjs';
import assert from 'assert';
import fs from 'fs';
import { Inventory, QUICK_SLOTS } from '../src/systems/inventory.js';
import { makeItem, ITEMS } from '../src/data/items.js';
import { readStashSource } from './stash-src.mjs';

const stash = readStashSource();
const raidInv = fs.readFileSync('src/ui/raidInventory.js', 'utf8');
const css = fs.readFileSync('src/ui/style.css', 'utf8');

assert.ok(stash.includes("h('div.deploy-play.pre-raid')"), 'pre-raid root uses dotted classes');
assert.ok(!stash.includes("slim-top pre-raid"), 'no space-separated class in h() tag');
assert.ok(stash.includes('pre-raid-lobby-btn'), 'Lobby back button on bottom row');
assert.ok(!/deploy-top\.slim[\s\S]*← Lobby/.test(stash), 'Lobby button not in top bar');
assert.ok(stash.includes('onPreRaidSelectFreeKit'), 'pre-raid Free Loadout select handler');
assert.ok(stash.includes("btn('Free Loadout', () => this.onPreRaidSelectFreeKit()"), 'pre-raid Free Loadout select button');
assert.ok(stash.includes('Use Custom Loadout'), 'can clear Free Loadout before launch');
assert.ok(!stash.includes('Free Kit Selected'), 'Free Kit overlay copy removed');
assert.ok(stash.includes('Never auto-select Free Kit'), 'Ready Up keeps player loadout');
assert.ok(!stash.includes("btn('Free Loadout', () => this.takeFreeKit(), 'big')") || stash.includes("renderDeployBottom"), 'standalone Free Loadout stays on deploy bottom only');
const preRaidFn = stash.slice(stash.indexOf('renderPreRaid('), stash.indexOf('onPreRaidSelectFreeKit'));
assert.ok(!/detail[\s\S]*btn\('Free Loadout'/.test(preRaidFn) || preRaidFn.includes('pre-raid-free-ready'), 'Free Loadout is on ready row');
assert.ok(stash.includes('captureScroll'), 'stash scroll capture');
assert.ok(stash.includes('restoreScroll'), 'stash scroll restore');
assert.ok(stash.includes("'data-scroll': 'craft'"), 'crafting scroll key');
assert.ok(raidInv.includes('captureScroll'), 'raid inv scroll capture');
assert.ok(/\.lobby-quests \{[^}]*height:\s*fit-content/s.test(css), 'lobby quests fit 3 cards');
assert.ok(/\.lobby-quests \{[^}]*overflow:\s*visible/s.test(css), 'lobby quests no scroll');
assert.ok(css.includes('.lobby-stage') && /lobby-stage \{[^}]*border:\s*0/s.test(css), 'lobby stage border removed');
assert.ok(/\.lobby-stage \{[^}]*background:\s*transparent/s.test(css), 'lobby stage panel background removed');
assert.ok(/\.lobby-stage \{[^}]*box-shadow:\s*none/s.test(css), 'lobby stage inset frame shadow removed');
assert.ok(/\.lobby-stage \{[^}]*transform:\s*translate\(-50%,\s*-50%\)/s.test(css), 'lobby stage viewport-centered');
assert.ok(!stash.includes('lobby-figure-slot') && !stash.includes('Party slot'), 'solo empty pedestals removed');

assert.strictEqual(QUICK_SLOTS.length, 9);
assert.strictEqual(ITEMS.kit_basic.quickUse, 3);
assert.strictEqual(new Inventory({ kit: makeItem('kit_basic', 1) }).quickSlotCount(), 3);
// Legendary Heavy = base 6 + Heavy bonus 1 → 7 (rework cap; Special loadouts also 7)
assert.strictEqual(new Inventory({ kit: makeItem('kit_heavy_4', 1) }).quickSlotCount(), 7);

console.log('test-lobby-ready-scroll: ok');
