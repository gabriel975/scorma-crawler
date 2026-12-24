/**
 * Armor balance + co-op class-bonus sync invariants.
 */
import './stub-location.mjs';
import assert from 'node:assert/strict';
import { makeItem } from '../src/data/items.js';
import {
  damageReduction, MAX_DAMAGE_REDUCTION, wearForHit, WEAR_TAKEN_BLEND,
  computeArmorTotals, applyArmorDr,
} from '../src/systems/defense.js';
import {
  MENDING_PULSE_CD, MENDING_PULSE_RECV_CD, BOSS_LIFESTEAL_MUL, BOSS_LIFESTEAL_HIT_CAP,
  canStartMendingPulse, startMendingPulseState, applyMendingHotToTarget,
  tickMendingTimers, lifestealHealAmount, consumeShadowStrike, shouldArcaneEcho,
  mendingPulseNetPayload,
} from '../src/systems/armorHooks.js';

console.log('test-armor-balance-coop…');

// ---- DR hard cap (Titan + Perfect Topaz cannot exceed 65%)
{
  assert.equal(MAX_DAMAGE_REDUCTION, 0.65);
  assert.ok(Math.abs(damageReduction(0) - 0) < 1e-9);
  assert.ok(Math.abs(damageReduction(100) - 0.5) < 1e-9);
  // Uncapped formula at DEF=300 would be 75%; must clamp
  assert.equal(damageReduction(300), MAX_DAMAGE_REDUCTION);
  assert.equal(damageReduction(10000), MAX_DAMAGE_REDUCTION);

  const eq = {
    helmet: makeItem('armor_titan_helmet'),
    vest: makeItem('armor_titan_vest'),
    boots: makeItem('armor_titan_boots'),
  };
  eq.helmet.sockets = ['gem_topaz_perfect', 'gem_topaz_perfect'];
  eq.vest.sockets = ['gem_topaz_perfect', 'gem_topaz_perfect'];
  eq.boots.sockets = ['gem_topaz_perfect', 'gem_topaz_perfect'];
  const t = computeArmorTotals(eq, { skillDef: 40 });
  assert.ok(t.totals.def > 185, `expected high DEF, got ${t.totals.def}`);
  assert.ok(t.dr <= MAX_DAMAGE_REDUCTION + 1e-12);
  assert.equal(t.dr, damageReduction(t.totals.def));
  // 100 raw → at most 35 taken
  const taken = applyArmorDr(100, t.totals.def, 0);
  assert.ok(taken >= 35 - 1e-6 && taken <= 35 + 1e-6);
}

// ---- Glass-cannon DEF floor (piece DEF totals after buff)
{
  const sets = {
    pathfinder: 5 + 8 + 4, // was 13
    shadowstep: 5 + 8 + 4, // was 12
    ravager: 5 + 9 + 4, // was 14
    nightblade: 5 + 9 + 4, // was 14
    arcanist: 6 + 10 + 5, // was 17
    bloodforged: 6 + 10 + 5, // was 17
    phaseweave: 6 + 10 + 5, // was 17
  };
  for (const [setId, expect] of Object.entries(sets)) {
    const eq = {
      helmet: makeItem(`armor_${setId}_helmet`),
      vest: makeItem(`armor_${setId}_vest`),
      boots: makeItem(`armor_${setId}_boots`),
    };
    const t = computeArmorTotals(eq);
    assert.equal(t.pieceDef, expect, setId);
    assert.ok(t.pieceDef >= 17, `${setId} glass DEF floor`);
  }
}

// ---- Tank durability pools increased
{
  assert.equal(makeItem('armor_ironclad_vest').durability, 100); // was 80
  assert.equal(makeItem('armor_juggernaut_vest').durability, 155); // was 125
  assert.equal(makeItem('armor_titan_vest').durability, 185); // was 150
}

// ---- Wear blends post-DR taken (tanks pay less on mitigated hits)
{
  assert.equal(WEAR_TAKEN_BLEND, 0.6);
  const raw = wearForHit(100); // no taken → same as raw
  assert.ok(Math.abs(raw - 8) < 1e-9);
  const mitigated = wearForHit(100, 35); // 65% DR
  const expected = (100 * 0.4 + 35 * 0.6) * 0.08;
  assert.ok(Math.abs(mitigated - expected) < 1e-9);
  assert.ok(mitigated < raw, 'mitigated hits wear less');
}

// ---- Mending Pulse ICD + non-stack across healers
{
  assert.equal(MENDING_PULSE_CD, 7);
  assert.equal(MENDING_PULSE_RECV_CD, 7);

  const healer = { stats: { armorHook: 'mendingPulse', hp: 100 }, mendingPulseCd: 0, mendingRecvCd: 0 };
  assert.equal(canStartMendingPulse(healer), true);
  const s1 = startMendingPulseState(healer);
  assert.equal(s1.ok, true);
  assert.equal(healer.mendingPulseCd, 7);
  assert.equal(canStartMendingPulse(healer), false);
  // Second start while on CD is a no-op (non-double-fire)
  assert.equal(startMendingPulseState(healer).ok, false);

  const ally = { dead: false, extracted: false, mendingHot: 0, mendingRecvCd: 0 };
  const a1 = applyMendingHotToTarget(ally, 100);
  assert.equal(a1.applied, true);
  const a2 = applyMendingHotToTarget(ally, 100); // second healer pulse
  assert.equal(a2.applied, false);
  assert.equal(a2.diminished, true);
  // After recv ICD expires, can accept again
  tickMendingTimers(ally, 7.01);
  ally.mendingHot = 0;
  const a3 = applyMendingHotToTarget(ally, 100);
  assert.equal(a3.applied, true);

  const payload = mendingPulseNetPayload({ id: 'p1', x: 10, y: 20, stats: { hp: 120 } });
  assert.equal(payload.t, 'mending');
  assert.equal(payload.hp, 120);
  assert.equal(payload.x, 10);
}

// ---- Shadow Strike consume-once (sync: crit flag sent once)
{
  const p = { stats: { armorHook: 'shadowStrike' }, shadowStrikeT: 2 };
  assert.equal(consumeShadowStrike(p), true);
  assert.equal(p.shadowStrikeT, 0);
  assert.equal(consumeShadowStrike(p), false); // cannot double-consume
  const other = { stats: { armorHook: 'scrap' }, shadowStrikeT: 2 };
  assert.equal(consumeShadowStrike(other), false);
}

// ---- Arcane Echo every 4th only
{
  const mage = { stats: { armorHook: 'arcaneEcho' } };
  assert.equal(shouldArcaneEcho(mage, 1), false);
  assert.equal(shouldArcaneEcho(mage, 3), false);
  assert.equal(shouldArcaneEcho(mage, 4), true);
  assert.equal(shouldArcaneEcho(mage, 8), true);
  assert.equal(shouldArcaneEcho({ stats: { armorHook: 'arcanist' } }, 4), false);
}

// ---- Boss lifesteal tuning (Bloodforged vs bosses)
{
  assert.equal(BOSS_LIFESTEAL_MUL, 0.4);
  assert.equal(BOSS_LIFESTEAL_HIT_CAP, 8);
  const ls = 0.12; // bloodforged-ish
  const normal = lifestealHealAmount(100, ls, false);
  assert.ok(Math.abs(normal - 12) < 1e-9);
  const boss = lifestealHealAmount(100, ls, true);
  assert.ok(Math.abs(boss - Math.min(100 * ls * 0.4, 8)) < 1e-9);
  assert.ok(boss < normal);
  // Cap bites on huge hits
  assert.equal(lifestealHealAmount(500, 0.2, true), 8);
}

console.log('test-armor-balance-coop: ok');
