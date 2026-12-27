/**
 * Static checks: stash item context menu (right-click / long-press) wiring.
 */
import './stub-location.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { readStashSource } from './stash-src.mjs';

const stash = readStashSource();
const dom = fs.readFileSync('src/ui/dom.js', 'utf8');
const css = fs.readFileSync('src/ui/style.css', 'utf8');
const menu = fs.readFileSync('src/ui/stash/itemContextMenu.js', 'utf8');

assert.ok(stash.includes('applyItemContextMenu'), 'stash mounts item context menu mixin');
assert.ok(stash.includes('itemContextHandlers'), 'slots get context handlers');
assert.ok(stash.includes('renderItemContextMenu'), 'menu rendered on stash screen');
assert.ok(stash.includes('confirmContextSell'), 'sell-one confirmation path');
assert.ok(stash.includes('executeContextSell'), 'sell execution with lock');
assert.ok(menu.includes('Sell 1 for'), 'sell-one label');
assert.ok(menu.includes('Move to Bag') || menu.includes('Move to Stash'), 'transfer actions');
assert.ok(menu.includes('Manage upgrades'), 'upgrade action');
assert.ok(menu.includes('Learn Blueprint'), 'blueprint learn action');
assert.ok(dom.includes('onContextMenu'), 'itemSlot accepts onContextMenu');
assert.ok(dom.includes('_scormaLongPress'), 'long-press suppression');
assert.ok(css.includes('.item-ctx-menu'), 'context menu CSS');
assert.ok(!css.includes('.free-kit-overlay'), 'free kit overlay CSS gone');

console.log('test-item-context-menu: ok');
