/**
 * Death-screen cause labels: enemy/boss names, traps, hazards, PvP, bleed-out.
 */
import assert from 'node:assert/strict';
import {
  humanizeId,
  deathCauseLabel,
  formatDeathCause,
} from '../src/systems/deathCause.js';

// --- humanize ---
assert.equal(humanizeId('steam_vent'), 'Steam Vent');
assert.equal(humanizeId('toxic-air'), 'Toxic Air');
assert.equal(humanizeId(''), '');

// --- enemy / boss display names (not raw ids) ---
assert.equal(deathCauseLabel('dread_knight'), 'Dread Knight');
assert.equal(deathCauseLabel('zombie'), 'Rot Walker');
assert.equal(deathCauseLabel('skeleton_archer'), 'Bone Archer');
assert.equal(deathCauseLabel('drill_colossus'), 'Drill Colossus');
assert.equal(deathCauseLabel('aethelgard'), 'Aethelgard, the Shattered Archon');
assert.equal(deathCauseLabel('observatory_archon'), 'Aethelgard, the Shattered Archon');
assert.equal(formatDeathCause('dread_knight'), 'Dread Knight');
assert.equal(formatDeathCause('tomb_lich'), 'Tomb Lich');

// --- generic / environmental / status ---
assert.equal(formatDeathCause('enemy'), 'Enemy');
assert.equal(formatDeathCause('explosion'), 'Explosion');
assert.equal(formatDeathCause('prop'), 'Explosive prop');
assert.equal(formatDeathCause('volatile'), 'Volatile blast');
assert.equal(formatDeathCause('miasma'), 'Miasma');
assert.equal(formatDeathCause('toxic_air'), 'Toxic air');
assert.equal(formatDeathCause('collapsed shaft'), 'Collapsed shaft');
assert.equal(formatDeathCause('cave-in'), 'Cave-in');
assert.equal(formatDeathCause('slag_surge'), 'Slag Surge');
assert.equal(formatDeathCause('spore_bloom'), 'Spore Bloom');
assert.equal(formatDeathCause('magma_tremors'), 'Magma Tremors');
assert.equal(formatDeathCause('astral_rift'), 'Astral Rift');
assert.equal(formatDeathCause('archon_fissure'), 'Archon fissure');
assert.equal(formatDeathCause('burn'), 'Burn');
assert.equal(formatDeathCause('poison'), 'Poison');

// --- traps ---
assert.equal(formatDeathCause('steam_vent'), 'Steam vent');
assert.equal(formatDeathCause('spore_trip'), 'Spore trip');
assert.equal(formatDeathCause('flame_glyph'), 'Flame glyph');
assert.equal(formatDeathCause('void_pulse'), 'Void pulse');

// --- player / rival names stay readable ---
assert.equal(formatDeathCause('rival'), 'Rival');
assert.equal(formatDeathCause('Alice'), 'Alice');
assert.equal(formatDeathCause('BobTheBrave'), 'BobTheBrave');

// --- bleed-out keeps the downer ---
assert.equal(formatDeathCause('dread_knight', { bledOut: true }), 'Bled out (Dread Knight)');
assert.equal(
  formatDeathCause(null, { bledOut: true, downedBy: 'dread_knight' }),
  'Bled out (Dread Knight)',
);
assert.equal(
  formatDeathCause('bled out', { downedBy: 'dread_knight' }),
  'Bled out (Dread Knight)',
);
assert.equal(
  formatDeathCause('bled out', { bledOut: true, downedBy: 'Alice' }),
  'Bled out (Alice)',
);
assert.equal(
  formatDeathCause('explosion', { bledOut: true }),
  'Bled out (Explosion)',
);
assert.equal(formatDeathCause('bled out'), 'Bled out');
assert.equal(formatDeathCause(null, { bledOut: true }), 'Bled out');
assert.equal(formatDeathCause('', { bledOut: true }), 'Bled out');

// --- narrative causes ---
assert.equal(formatDeathCause('abandoned the raid'), 'Abandoned the raid');
assert.equal(formatDeathCause('squad wiped'), 'Squad wiped');
assert.equal(formatDeathCause('lost to the dark'), 'Lost to the dark');

// --- already-formatted phrases pass through ---
assert.equal(formatDeathCause('Bled out (Dread Knight)'), 'Bled out (Dread Knight)');
assert.equal(formatDeathCause('Dread Knight'), 'Dread Knight');

// --- empty ---
assert.equal(formatDeathCause(null), '');
assert.equal(formatDeathCause(''), '');
assert.equal(formatDeathCause(undefined), '');

console.log('test-death-cause: ok');
