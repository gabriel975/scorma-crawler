import assert from 'assert';
import {
  DEFAULT_BINDS, loadBinds, saveBinds, resetBinds, getBinds, formatBind,
  eventToBindName, eventMatchesBind, phaserKeyCode, isValidBind,
} from '../src/systems/keybinds.js';

// Minimal localStorage stub for Node.
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => { store.set(k, String(v)); },
  removeItem: (k) => { store.delete(k); },
};

resetBinds();
assert.deepStrictEqual(getBinds(), { ...DEFAULT_BINDS });
assert.strictEqual(formatBind('TAB'), 'Tab');
assert.strictEqual(formatBind('SPACE'), 'Space');
assert.strictEqual(formatBind('ONE'), '1');
assert.strictEqual(phaserKeyCode('W'), 87);
assert.strictEqual(phaserKeyCode('TAB'), 9);
assert.ok(isValidBind('E'));
assert.ok(!isValidBind('NOT_A_KEY'));

saveBinds({ ...DEFAULT_BINDS, inventory: 'I', interact: 'F', melee: 'E' });
const b = loadBinds();
assert.strictEqual(b.inventory, 'I');
assert.strictEqual(b.interact, 'F');
assert.strictEqual(b.melee, 'E');

const tabEvent = { code: 'Tab', key: 'Tab' };
const iEvent = { code: 'KeyI', key: 'i' };
assert.ok(eventMatchesBind(iEvent, 'inventory'));
assert.ok(!eventMatchesBind(tabEvent, 'inventory'));
assert.strictEqual(eventToBindName({ code: 'Digit2', key: '2' }), 'TWO');
assert.strictEqual(eventToBindName({ code: 'ShiftLeft', key: 'Shift' }), 'SHIFT');

// Invalid saved values fall back to defaults.
store.set('scorma.keybinds', JSON.stringify({ inventory: 'NOTREAL', up: 'Q' }));
const fixed = loadBinds();
assert.strictEqual(fixed.inventory, DEFAULT_BINDS.inventory);
assert.strictEqual(fixed.up, 'Q');

resetBinds();
console.log('test-keybinds: ok');
