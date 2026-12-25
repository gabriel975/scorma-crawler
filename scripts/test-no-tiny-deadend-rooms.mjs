/**
 * Raid mapgen must not produce tiny ~3×3 dead-end stub rooms/alcoves.
 * Also asserts maps stay connected with spawn, extract, and required rooms.
 */
import './stub-location.mjs';
import assert from 'assert';
import { generateLevel } from '../src/gen/cave.js';
import {
  validateHallwayConnectivity,
  validateNoTinyDeadEndStubs,
  validateRoomsLevelIntegrity,
} from '../src/gen/rooms.js';
import { BIOMES } from '../src/data/biomes.js';

const BIOME_IDS = ['foundry', 'conservatory', 'catacombs', 'observatory'];
const SEEDS_PER_BIOME = 40;

let checked = 0;
for (const biomeId of BIOME_IDS) {
  const biome = BIOMES[biomeId];
  assert.ok(biome, `missing biome ${biomeId}`);
  for (let s = 1; s <= SEEDS_PER_BIOME; s++) {
    const level = generateLevel({
      seed: s * 7919 + biome.id.length * 17,
      biome,
      hasBoss: s % 4 === 0,
      players: 1,
    });
    if (level.genMode !== 'rooms') continue;
    checked++;

    const stubs = validateNoTinyDeadEndStubs(level);
    assert.ok(
      stubs.ok,
      `${biomeId} seed=${s}: tinyRooms=${JSON.stringify(stubs.tinyRooms.slice(0, 3))} `
        + `stubs=${JSON.stringify(stubs.stubs.slice(0, 3))}`,
    );

    const hall = validateHallwayConnectivity(level);
    assert.ok(
      hall.ok,
      `${biomeId} seed=${s}: deadEnds=${JSON.stringify(hall.deadEnds.slice(0, 3))} `
        + `orphans=${JSON.stringify(hall.orphanDoors.slice(0, 3))}`,
    );

    const integ = validateRoomsLevelIntegrity(level);
    assert.ok(
      integ.ok,
      `${biomeId} seed=${s}: connected=${integ.connected} missing=${JSON.stringify(integ.missing)} `
        + `stubN=${integ.stubs.stubs.length} tinyN=${integ.stubs.tinyRooms.length}`,
    );

    assert.ok(level.spawns?.length, `${biomeId} seed=${s}: missing spawns`);
    assert.ok(level.extracts?.length, `${biomeId} seed=${s}: missing extracts`);
    assert.ok(level.placedRooms?.length >= 10, `${biomeId} seed=${s}: too few rooms`);
    const types = new Set(level.placedRooms.map((p) => p.type));
    assert.ok(types.has('spawn'), `${biomeId} seed=${s}: missing spawn room`);
    assert.ok(types.has('waypoint') || types.has('hatch'), `${biomeId} seed=${s}: missing extract room`);
  }
}

assert.ok(checked >= SEEDS_PER_BIOME * BIOME_IDS.length, `expected ${SEEDS_PER_BIOME * BIOME_IDS.length} maps, got ${checked}`);
console.log(`test-no-tiny-deadend-rooms: ok (${checked} maps across ${BIOME_IDS.join(', ')})`);
