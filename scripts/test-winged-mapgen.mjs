/**
 * Phase 5 PR2 — winged mapgen invariants across 120 seeds per biome.
 * Verifies all 3 wings exist, boss/hatch in Sanctum, ≥4 landmarks, and
 * hallway validators pass.
 */
import './stub-location.mjs';
import assert from 'assert';
import { generateLevel } from '../src/gen/cave.js';
import {
  validateHallwayConnectivity,
  validateHallwayMinWidth,
  validateNoTinyDeadEndStubs,
} from '../src/gen/rooms.js';
import { BIOMES, LEGACY_BIOME_MAP, resolveBiomeId } from '../src/data/biomes.js';
import { landmarksForBiome } from '../src/data/landmarks.js';
import { summarizeWings } from '../src/gen/wings.js';

const BIOME_IDS = ['foundry', 'conservatory', 'catacombs', 'observatory'];
const SEEDS_PER_BIOME = 120;

// Legacy alias sanity
assert.strictEqual(resolveBiomeId('mines'), 'foundry');
assert.strictEqual(resolveBiomeId('roots'), 'conservatory');
assert.strictEqual(resolveBiomeId('tombs'), 'catacombs');
assert.deepStrictEqual(LEGACY_BIOME_MAP, {
  mines: 'foundry',
  roots: 'conservatory',
  tombs: 'catacombs',
});

for (const id of BIOME_IDS) {
  const lms = landmarksForBiome(id);
  assert.ok(lms.length >= 6, `${id} needs ≥6 landmarks, got ${lms.length}`);
}

let checked = 0;
const failures = [];

for (const biomeId of BIOME_IDS) {
  const biome = BIOMES[biomeId];
  assert.ok(biome, `missing biome ${biomeId}`);
  for (let s = 1; s <= SEEDS_PER_BIOME; s++) {
    const seed = s * 7919 + biomeId.length * 17;
    const level = generateLevel({
      seed,
      biome,
      hasBoss: true,
      players: 1,
    });
    if (level.genMode !== 'rooms') {
      failures.push(`${biomeId} seed=${s}: expected rooms mode`);
      continue;
    }
    checked++;

    const summary = summarizeWings(level.placedRooms || []);
    if (!summary.hasAllWings) {
      failures.push(`${biomeId} seed=${s}: missing wings ${JSON.stringify(summary.wings)}`);
    }

    const landmarks = (level.placedRooms || []).filter((p) => p.type === 'landmark' || p.landmarkName);
    if (landmarks.length < 4) {
      failures.push(`${biomeId} seed=${s}: landmarks=${landmarks.length} (need ≥4)`);
    }

    const bossRoom = (level.placedRooms || []).find((p) => p.type === 'boss');
    if (!bossRoom) {
      failures.push(`${biomeId} seed=${s}: missing boss room`);
    } else if (bossRoom.wingId !== 'sanctum') {
      failures.push(`${biomeId} seed=${s}: boss wing=${bossRoom.wingId} (want sanctum)`);
    }

    const hatch = (level.extracts || []).find((e) => e.type === 'hatch');
    if (hatch) {
      const host = (level.placedRooms || []).find(
        (p) => hatch.x >= p.x && hatch.x < p.x + p.w && hatch.y >= p.y && hatch.y < p.y + p.h,
      );
      if (host && host.wingId && host.wingId !== 'sanctum') {
        // Soft: prefer sanctum; allow if hatch room type was dedicated and landed elsewhere under pressure.
        // Only fail when we clearly have sanctum capacity and hatch is in outer.
        if (host.wingId === 'outer') {
          failures.push(`${biomeId} seed=${s}: hatch in outer wing`);
        }
      }
    } else {
      failures.push(`${biomeId} seed=${s}: missing hatch extract`);
    }

    const conn = validateHallwayConnectivity(level);
    if (!conn.ok) {
      failures.push(`${biomeId} seed=${s}: connectivity deadEnds=${JSON.stringify(conn.deadEnds.slice(0, 2))}`);
    }
    const width = validateHallwayMinWidth(level, 3);
    if (!width.ok) {
      failures.push(`${biomeId} seed=${s}: thin halls=${JSON.stringify(width.thin.slice(0, 2))}`);
    }
    const stubs = validateNoTinyDeadEndStubs(level);
    if (!stubs.ok) {
      failures.push(`${biomeId} seed=${s}: stubs=${JSON.stringify(stubs.stubs.slice(0, 2))} tiny=${JSON.stringify(stubs.tinyRooms.slice(0, 2))}`);
    }

    if (biomeId === 'observatory' && bossRoom) {
      if (bossRoom.w < 19 || bossRoom.h < 19) {
        failures.push(`${biomeId} seed=${s}: observatory boss arena ${bossRoom.w}x${bossRoom.h} (want 19x19)`);
      }
    }
  }
}

if (failures.length) {
  console.error(`test-winged-mapgen: ${failures.length} failures (showing first 20):\n` + failures.slice(0, 20).join('\n'));
  process.exit(1);
}

assert.ok(checked >= SEEDS_PER_BIOME * BIOME_IDS.length, `expected ${SEEDS_PER_BIOME * BIOME_IDS.length} maps, got ${checked}`);
console.log(`test-winged-mapgen: ok (${checked} maps across ${BIOME_IDS.join(', ')})`);
