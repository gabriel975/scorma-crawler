import './stub-location.mjs';
import assert from 'node:assert/strict';
import { migrateSave } from '../src/systems/save.js';
import { sfx } from '../src/systems/sfx.js';

const d = migrateSave({ version: 6, settings: { sound: true } });
assert.equal(d.settings.volumeMaster, 1);
assert.equal(d.settings.volumeSfx, 1);
assert.equal(d.settings.volumeMusic, 1);

d.settings.volumeMaster = 2;
migrateSave(d);
assert.equal(d.settings.volumeMaster, 1);

assert.ok(typeof sfx.playAt === 'function');
assert.ok(typeof sfx.applyVolumeSettings === 'function');

console.log('test-audio-settings: ALL CHECKS PASSED');