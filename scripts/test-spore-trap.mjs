/**
 * Conservatory spore trap — player slow/poison status application and ticking.
 */
import assert from 'node:assert/strict';
import { TRAP_BY_BIOME } from '../src/systems/mapInteractivity.js';
import {
  applySporeTrapEffects,
  tickPlayerStatus,
  clearPlayerStatus,
} from '../src/systems/playerStatus.js';

const def = TRAP_BY_BIOME.conservatory;
assert.equal(def.kind, 'spore_trip');
assert.ok(def.poison);
assert.ok(def.slow > 0);

/** @type {any} */
const player = {
  dead: false,
  extracted: false,
  antidote: 0,
  slow: 0,
  slowMul: 1,
  poison: 0,
  poisonTick: 0,
  poisonSource: '',
  hp: 100,
  lastDamageSource: '',
  takeDamage(amount, { source = '', silent = false } = {}) {
    this.hp -= amount;
    if (source) this.lastDamageSource = source;
    void silent;
  },
};

applySporeTrapEffects(player, def, 'spore_trip');
assert.equal(player.slow, def.slowDuration);
assert.ok(player.slowMul < 1);
assert.equal(player.poison, def.slowDuration);
assert.equal(player.poisonSource, 'spore_trip');

const hp0 = player.hp;
tickPlayerStatus(player, 0.55);
assert.ok(player.hp < hp0);
assert.equal(player.lastDamageSource, 'spore_trip');

applySporeTrapEffects(player, { slow: 0.4, slowDuration: 5, poison: true }, 'spore_trip');
assert.equal(player.slow, 5);
assert.equal(player.poison, 5);

clearPlayerStatus(player);
assert.equal(player.slow, 0);
assert.equal(player.slowMul, 1);
assert.equal(player.poison, 0);

player.antidote = 2;
player.poison = 3;
tickPlayerStatus(player, 0.1);
assert.equal(player.poison, 0);

console.log('test-spore-trap: PASS');