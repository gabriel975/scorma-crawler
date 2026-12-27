import './stub-location.mjs';
import assert from 'node:assert/strict';
import { migrateSave, save } from '../src/systems/save.js';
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

class FakeAC {
  get sampleRate() { return 44100; }
  get destination() { return {}; }
  createGain() { return { gain: { value: 0, setValueAtTime() {}, setTargetAtTime() {} }, connect() { return this; } }; }
  createBuffer(ch, len) {
    const b = { length: len, getChannelData: () => new Float32Array(len) };
    return b;
  }
  createBufferSource() {
    return { buffer: null, loop: false, connect() {}, start() {}, stop() {} };
  }
  createStereoPanner() { return { pan: { value: 0 }, connect() { return this; } }; }
  createBiquadFilter() { return { type: 'lowpass', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, Q: { value: 1 }, connect() { return this; } }; }
  createOscillator() {
    return {
      type: 'sine', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {}, setTargetAtTime() {} },
      connect() {}, start() {}, stop() {}, disconnect() {},
    };
  }
}
globalThis.window = globalThis;
globalThis.AudioContext = FakeAC;
globalThis.webkitAudioContext = FakeAC;
sfx.init();
save.data.settings.volumeMaster = 0.5;
save.data.settings.volumeSfx = 0.5;
save.data.settings.volumeMusic = 0.5;
sfx.applyVolumeSettings();
assert.ok(Math.abs(sfx.sfxBus.gain.value - 0.5) < 0.001, `sfx bus should be 0.5, got ${sfx.sfxBus.gain.value}`);
assert.ok(Math.abs(sfx.master.gain.value - 0.19) < 0.02, `master should be ~0.19, got ${sfx.master.gain.value}`);

console.log('test-audio-settings: ALL CHECKS PASSED');