/**
 * Phase 5 PR3 — destructible cover, sight blocking, chain-reaction radius.
 */
import assert from 'assert';
import {
  COVER_BY_BIOME,
  EXPLOSIVE_BY_BIOME,
  applyCoverDamage,
  coverBlocksProjectile,
  coverBlocksSight,
  coverBlocksMove,
  getChainTargets,
  serializeCoverState,
} from '../src/systems/mapInteractivity.js';

// --- HP / break ---
{
  const cover = { hp: COVER_BY_BIOME.foundry.hp, maxHp: 40, broken: false, blocksProj: true, blocksMove: true, blocksSight: false };
  assert.strictEqual(cover.hp, 40);
  let r = applyCoverDamage(cover, 15);
  assert.strictEqual(r.broken, false);
  assert.strictEqual(r.hp, 25);
  assert.ok(coverBlocksProjectile(cover));
  assert.ok(coverBlocksMove(cover));
  assert.strictEqual(coverBlocksSight(cover), false);
  r = applyCoverDamage(cover, 30);
  assert.strictEqual(r.broken, true);
  assert.strictEqual(cover.broken, true);
  assert.strictEqual(coverBlocksProjectile(cover), false);
  assert.strictEqual(coverBlocksMove(cover), false);
}

// --- Basalt pillar blocks sight until broken ---
{
  const pillar = {
    hp: COVER_BY_BIOME.catacombs.hp,
    maxHp: 70,
    broken: false,
    blocksProj: true,
    blocksMove: true,
    blocksSight: COVER_BY_BIOME.catacombs.blocksSight,
  };
  assert.strictEqual(pillar.hp, 70);
  assert.ok(coverBlocksSight(pillar));
  applyCoverDamage(pillar, 70);
  assert.ok(pillar.broken);
  assert.strictEqual(coverBlocksSight(pillar), false, 'broken basalt must not block sight');
}

// --- Per-biome HP table ---
assert.strictEqual(COVER_BY_BIOME.foundry.hp, 40);
assert.strictEqual(COVER_BY_BIOME.conservatory.hp, 30);
assert.strictEqual(COVER_BY_BIOME.catacombs.hp, 70);
assert.strictEqual(COVER_BY_BIOME.observatory.hp, 55);
assert.strictEqual(COVER_BY_BIOME.conservatory.onBreak, 'slow_spores');

// --- Explosive chain radius ---
{
  const drums = [
    { id: 'a', kind: 'slag_drum', x: 10, y: 10, exploded: false },
    { id: 'b', kind: 'slag_drum', x: 11, y: 10, exploded: false }, // 16px away
    { id: 'c', kind: 'slag_drum', x: 20, y: 10, exploded: false }, // 160px away
    { id: 'd', kind: 'rune_crystal', x: 11, y: 10, exploded: false },
  ];
  const chain = getChainTargets(drums, drums[0], EXPLOSIVE_BY_BIOME.foundry.chainRadius, 'slag_drum', 16);
  assert.ok(chain.some((p) => p.id === 'b'), 'nearby slag drum chains');
  assert.ok(!chain.some((p) => p.id === 'c'), 'far drum outside chain radius');
  assert.ok(!chain.some((p) => p.id === 'd'), 'wrong kind excluded');
  assert.strictEqual(EXPLOSIVE_BY_BIOME.foundry.dmg, 30);
  assert.strictEqual(EXPLOSIVE_BY_BIOME.foundry.radius, 48);
  assert.strictEqual(EXPLOSIVE_BY_BIOME.conservatory.cloudRadius, 56);
  assert.strictEqual(EXPLOSIVE_BY_BIOME.conservatory.cloudDuration, 6);
  assert.strictEqual(EXPLOSIVE_BY_BIOME.catacombs.dmg, 24);
  assert.strictEqual(EXPLOSIVE_BY_BIOME.observatory.dmg, 28);
}

// --- Cosmetic debris: broken cover serializes as broken, no move/proj block ---
{
  const map = new Map([
    ['cv0', { id: 'cv0', hp: 0, broken: true, kind: 'foundry_crate' }],
    ['cv1', { id: 'cv1', hp: 20, broken: false, kind: 'foundry_crate' }],
  ]);
  const snap = serializeCoverState(map);
  assert.strictEqual(snap.length, 2);
  assert.ok(snap.find((c) => c.id === 'cv0').broken);
  assert.ok(!snap.find((c) => c.id === 'cv1').broken);
}

console.log('test-destructible-cover ok');
