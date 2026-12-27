/**
 * Raid overhead name overlay — projection + render mode regression.
 */
import './stub-location.mjs';
import assert from 'node:assert/strict';
import {
  RAID_NAME_FONT_STACK,
  RAID_NAME_RENDER_MODE,
  PHASER_TEXTURE_FILTER_LINEAR,
  raidNameFontSizeCss,
  worldToViewport,
} from '../src/ui/raidNameLabel.js';

assert.equal(RAID_NAME_RENDER_MODE, 'dom-overlay');
assert.equal(PHASER_TEXTURE_FILTER_LINEAR, 0);
assert.match(RAID_NAME_FONT_STACK, /system-ui/i);
assert.ok(raidNameFontSizeCss(720) >= 10 && raidNameFontSizeCss(720) <= 14);

const fakeMatrix = {
  getX: (x, y) => x * 2 + y * 0,
  getY: (x, y) => y * 2,
};
const scene = {
  cameras: { main: { matrix: fakeMatrix } },
  game: {
    canvas: {
      getBoundingClientRect: () => ({ left: 100, top: 50, width: 960, height: 540 }),
    },
    scale: {
      width: 960,
      height: 540,
      displaySize: { width: 960, height: 540 },
    },
  },
};
const vp = worldToViewport(scene, 50, 40);
assert.ok(vp.inView);
assert.equal(vp.x, 100 + (100 / 960) * 960);
assert.equal(vp.y, 50 + (80 / 540) * 540);

const off = worldToViewport(scene, -200, 40);
assert.equal(off.inView, false);

console.log('test-raid-name-label: ok');