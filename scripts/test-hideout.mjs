/**
 * Unit checks for hideout save, upgrades, and layout.
 */
import './stub-location.mjs';
import assert from 'assert';
import fs from 'fs';
import { save } from '../src/systems/save.js';
import { ensureHideout, purchaseHideoutUpgrade } from '../src/systems/hideout.js';
import { hideoutSlotKeys, maxBatchCraftQty, workbenchLevelFromHideout } from '../src/data/hideout.js';
import { buildHideoutCollision, pointInWalls } from '../src/scenes/hideout/hideoutLayout.js';

const saveSrc = fs.readFileSync('src/systems/save.js', 'utf8');
const mainSrc = fs.readFileSync('src/main.js', 'utf8');
const lobbySrc = fs.readFileSync('src/ui/stash/lobby.js', 'utf8');

assert.ok(saveSrc.includes('ensureHideout'), 'save migrates hideout');
assert.ok(mainSrc.includes('HideoutScene'), 'HideoutScene registered');
assert.ok(lobbySrc.includes('onLobbyRender'), 'lobby wires hideout bridge');
assert.ok(lobbySrc.includes('Hideout'), 'hideout panel button');
assert.ok(lobbySrc.includes('onLobbyRender'), 'hideout bridge on lobby render');
assert.ok(lobbySrc.includes('lobby-hideout-viewport'), 'hideout viewport slot');
assert.ok(fs.readFileSync('src/config.js', 'utf8').includes('PROTOCOL_VERSION = 2'));

const data = {
  credits: 5000,
  stash: [
    { id: 'mat_scrap', qty: 20 },
    { id: 'mat_cloth', qty: 20 },
  ],
  questClaimed: [],
};
ensureHideout(data);
assert.ok(data.hideout.upgrades.wing_left === false);

data.credits = 2000;
data.stash = [
  { id: 'mat_scrap', qty: 12 },
  { id: 'mat_cloth', qty: 8 },
];
save.data = data;
const buy = purchaseHideoutUpgrade('wing_left');
assert.equal(buy.ok, true);
assert.equal(save.data.hideout.upgrades.wing_left, true);

const slots = hideoutSlotKeys(data.hideout);
assert.equal(slots.length, 8, 'center slots before right wing');

assert.equal(maxBatchCraftQty(1), 1);
assert.equal(maxBatchCraftQty(2), 5);
assert.equal(maxBatchCraftQty(3), 10);

const walls = buildHideoutCollision({ wing_left: false });
assert.ok(walls.length > 5);
assert.ok(pointInWalls(8, 8, walls), 'outer top wall blocks');
assert.ok(pointInWalls(240, 94, walls), 'center top wall blocks');
assert.ok(pointInWalls(5, 200, walls), 'left outer wall blocks');

const wingsOpen = buildHideoutCollision({ wing_left: true, wing_right: true });
assert.ok(!pointInWalls(70, 185, wingsOpen), 'left wing doorway open');
assert.ok(!pointInWalls(410, 185, wingsOpen), 'right wing doorway open');
assert.ok(pointInWalls(124, 100, wingsOpen), 'center divider top segment blocks');
assert.ok(pointInWalls(70, 94, wingsOpen), 'left wing ceiling blocks');
assert.ok(pointInWalls(400, 94, wingsOpen), 'right wing ceiling blocks');

console.log('test-hideout: ok');