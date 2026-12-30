/**
 * Consumables at full HP — instant and HoT pure heals blocked; combo items allowed.
 */
import './stub-location.mjs';
import assert from 'assert';
import { ITEMS } from '../src/data/items.js';
import { consumableBlockedAtFullHealth } from '../src/entities/Player.js';

const full = { hp: 105, max: 105 };
const hurt = { hp: 80, max: 105 };

function blocked(id, hp, max) {
  return consumableBlockedAtFullHealth(ITEMS[id].use, hp, max);
}

assert.strictEqual(blocked('c_bandage', full.hp, full.max), true, 'bandage blocked at full HP');
assert.strictEqual(blocked('c_medkit', full.hp, full.max), true, 'medkit blocked at full HP');
assert.strictEqual(blocked('c_heartbloom', full.hp, full.max), true, 'heartbloom blocked at full HP');
assert.strictEqual(blocked('c_field_dressing', full.hp, full.max), true, 'field dressing blocked at full HP');
assert.strictEqual(blocked('c_emergency_kit', full.hp, full.max), true, 'emergency kit blocked at full HP');

assert.strictEqual(blocked('c_bandage', hurt.hp, hurt.max), false, 'bandage allowed when hurt');
assert.strictEqual(blocked('c_medkit', hurt.hp, hurt.max), false, 'medkit allowed when hurt');

assert.strictEqual(blocked('c_stim', full.hp, full.max), false, 'stim allowed at full HP (stamina/haste)');
assert.strictEqual(blocked('c_mana', full.hp, full.max), false, 'mana vial allowed at full HP');
assert.strictEqual(blocked('c_restorative_tonic', full.hp, full.max), false, 'tonic allowed (heal+mana)');

console.log('test-consumable-full-hp ok');