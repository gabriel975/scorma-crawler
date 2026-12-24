/**
 * Gem socket before→after stat-delta preview unit tests.
 */
import './stub-location.mjs';
import assert from 'node:assert/strict';
import { makeItem } from '../src/data/items.js';
import { normalizeArmorInstance } from '../src/data/armor.js';
import { computeArmorTotals, damageReduction } from '../src/systems/defense.js';
import {
  previewGemSocketDelta, previewGemOntoArmor, formatDeltaList, diffArmorTotals,
} from '../src/systems/gemDelta.js';

console.log('test-gem-delta…');

// Empty socket on a solo rare piece — Topaz fine adds DEF + HP.
{
  const armor = makeItem('armor_ravager_vest');
  normalizeArmorInstance(armor, { type: 'armor', tier: 'rare', durabilityMax: armor.durability });
  assert.deepEqual(armor.sockets, [null]);

  const preview = previewGemSocketDelta({
    armor,
    socketIndex: 0,
    gemId: 'gem_topaz_fine',
  });
  assert.equal(preview.ok, true);
  assert.equal(preview.replaced, null);
  assert.ok(preview.deltas.def, 'expected DEF delta');
  assert.ok(preview.deltas.def.delta > 0, 'DEF should increase');
  assert.ok(preview.deltas.hp?.delta > 0, 'HP should increase');
  assert.ok(preview.deltas.dr?.delta > 0, 'DR should rise with DEF');
  const lines = formatDeltaList(preview.deltas);
  assert.ok(lines.some((l) => l.sign === 'up' && /DEF/.test(l.text)));
  assert.ok(lines.some((l) => /Max HP/.test(l.text)));
}

// Replacing an existing gem — Onyx → Sapphire can lose DEF / gain other stats.
{
  const armor = makeItem('armor_nightblade_vest');
  normalizeArmorInstance(armor, { type: 'armor', tier: 'epic', durabilityMax: 100 });
  armor.sockets[0] = 'gem_topaz_perfect'; // +12 DEF, +10 HP
  armor.sockets[1] = null;

  const preview = previewGemSocketDelta({
    armor,
    socketIndex: 0,
    gemId: 'gem_ruby_perfect', // weapon damage focused, less/no flat DEF
  });
  assert.equal(preview.ok, true);
  assert.equal(preview.replaced, 'gem_topaz_perfect');
  // Topaz perfect has more DEF than ruby perfect (ruby has no def) → DEF loss.
  assert.ok(preview.deltas.def, 'DEF should change when swapping topaz→ruby');
  assert.ok(preview.deltas.def.delta < 0, 'DEF should drop when removing topaz');
  const down = formatDeltaList(preview.deltas).filter((l) => l.sign === 'down');
  assert.ok(down.length >= 1, 'expected at least one red/muted loss line');
}

// Equipped full set — set %DEF multiplies gem DEF (Titan legendary).
{
  const eq = {
    helmet: makeItem('armor_titan_helmet'),
    vest: makeItem('armor_titan_vest'),
    boots: makeItem('armor_titan_boots'),
  };
  for (const slot of Object.keys(eq)) {
    normalizeArmorInstance(eq[slot], { type: 'armor', tier: 'legendary', durabilityMax: 200 });
  }
  const before = computeArmorTotals(eq);
  assert.equal(before.setId, 'titan');
  assert.ok(before.setPct > 0);

  const preview = previewGemSocketDelta({
    armor: eq.vest,
    socketIndex: 0,
    gemId: 'gem_topaz_fine', // +8 DEF
    equipped: eq,
  });
  assert.equal(preview.ok, true);
  assert.equal(preview.equippedContext, true);
  // Live formula: gem DEF is multiplied by (1 + setPct).
  const expectedGemDef = 8 * (1 + before.setPct);
  assert.ok(Math.abs(preview.deltas.def.delta - expectedGemDef) < 1e-6,
    `DEF delta ${preview.deltas.def.delta} != expected ${expectedGemDef}`);
  const expectedDr = damageReduction(preview.after.def) - damageReduction(preview.before.def);
  assert.ok(Math.abs((preview.deltas.dr?.delta || 0) - expectedDr) < 1e-9);
}

// Drag-onto helper picks empty socket first.
{
  const armor = makeItem('armor_nightblade_helmet');
  normalizeArmorInstance(armor, { type: 'armor', tier: 'epic', durabilityMax: 80 });
  armor.sockets[0] = 'gem_onyx_flawed';
  armor.sockets[1] = null;
  const preview = previewGemOntoArmor(armor, 'gem_emerald_fine');
  assert.equal(preview.ok, true);
  // Should fill empty socket 1, not replace socket 0.
  assert.equal(preview.replaced, null);
}

// diffArmorTotals skips zeroes
{
  const d = diffArmorTotals({ def: 10, hp: 5 }, { def: 10, hp: 8 });
  assert.equal(d.def, undefined);
  assert.equal(d.hp.delta, 3);
}

console.log('test-gem-delta OK');
