/**
 * Raid overhead name label helpers (smooth font, linear filter hook).
 */
import './stub-location.mjs';
import assert from 'node:assert/strict';
import { RAID_NAME_FONT_STACK, raidNameLabelResolution } from '../src/ui/raidNameLabel.js';

assert.match(RAID_NAME_FONT_STACK, /system-ui/i);
assert.match(RAID_NAME_FONT_STACK, /Arial/i);

assert.equal(raidNameLabelResolution({ game: { scale: { width: 960 } } }), 2);
assert.equal(raidNameLabelResolution({ game: { scale: { width: 1920 } } }), 4);

console.log('test-raid-name-label: ok');