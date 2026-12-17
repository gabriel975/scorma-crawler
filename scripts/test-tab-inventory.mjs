/**
 * Simulates the raid inventory Tab capture path: after a button is focused,
 * Tab must preventDefault and still toggle inventory (not move focus).
 */
import assert from 'assert';
import { saveBinds, resetBinds, eventMatchesBind, getBinds } from '../src/systems/keybinds.js';

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => { store.set(k, String(v)); },
  removeItem: (k) => { store.delete(k); },
};

resetBinds();

function makeRaidKeyHandler(raid) {
  return (e) => {
    if (e.repeat) return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (eventMatchesBind(e, 'inventory')) {
      e.preventDefault();
      e.stopPropagation();
      try { e.target?.blur?.(); } catch (_) { /* ignore */ }
      raid.toggled += 1;
    }
  };
}

const raid = { toggled: 0 };
const handler = makeRaidKeyHandler(raid);

let prevented = false;
const focusedBtn = {
  tagName: 'BUTTON',
  blur() { this.blurred = true; },
  blurred: false,
};
const tabEvent = {
  key: 'Tab',
  code: 'Tab',
  repeat: false,
  target: focusedBtn,
  preventDefault() { prevented = true; },
  stopPropagation() {},
};

handler(tabEvent);
assert.strictEqual(raid.toggled, 1, 'Tab toggles inventory while a button is focused');
assert.ok(prevented, 'Tab preventDefault so focus does not advance');
assert.ok(focusedBtn.blurred, 'focused control is blurred');

// Rebound inventory key also works.
saveBinds({ ...getBinds(), inventory: 'I' });
prevented = false;
raid.toggled = 0;
const iEvent = {
  key: 'i',
  code: 'KeyI',
  repeat: false,
  target: focusedBtn,
  preventDefault() { prevented = true; },
  stopPropagation() {},
};
handler(iEvent);
assert.strictEqual(raid.toggled, 1);
assert.ok(prevented);

resetBinds();
console.log('test-tab-inventory: ok');
