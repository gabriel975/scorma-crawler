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
  cameraWorldViewOrigin,
  worldToViewport,
} from '../src/ui/raidNameLabel.js';

assert.equal(RAID_NAME_RENDER_MODE, 'dom-overlay');
assert.equal(PHASER_TEXTURE_FILTER_LINEAR, 0);
assert.match(RAID_NAME_FONT_STACK, /system-ui/i);
assert.ok(raidNameFontSizeCss(720) >= 10 && raidNameFontSizeCss(720) <= 14);

const cam = {
  zoom: 2,
  width: 960,
  height: 540,
  scrollX: 0,
  scrollY: 0,
  shakeEffect: { isRunning: false },
};
const origin = cameraWorldViewOrigin(cam);
assert.equal(origin.x, 240);
assert.equal(origin.z, 2);
const fromWv = cameraWorldViewOrigin({
  zoom: 2,
  width: 960,
  height: 540,
  worldView: { x: 88, y: 44, width: 400, height: 225 },
});
assert.equal(fromWv.x, 88);
assert.equal(fromWv.y, 44);
const scene = {
  cameras: { main: cam },
  game: {
    canvas: {},
    scale: {
      width: 960,
      height: 540,
      displaySize: { width: 960, height: 540 },
    },
  },
};
// world (280, 170) → canvas (80, 70) at zoom 2 with origin (240, 135)
const vp = worldToViewport(scene, 280, 170);
assert.ok(vp.inView);
assert.equal(vp.x, 80);
assert.equal(vp.y, 70);

const off = worldToViewport(scene, -200, 40);
assert.equal(off.inView, false);

console.log('test-raid-name-label: ok');