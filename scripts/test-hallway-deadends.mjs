/**
 * Generator must not leave hallway dead ends or orphan doorways.
 */
import './stub-location.mjs';
import assert from 'assert';
import { generateLevel } from '../src/gen/cave.js';
import { validateHallwayConnectivity } from '../src/gen/rooms.js';
import { BIOMES } from '../src/data/biomes.js';

let checked = 0;
for (const biome of Object.values(BIOMES).filter((b) => b.id !== 'training')) {
  for (let s = 1; s <= 12; s++) {
    const level = generateLevel({
      seed: s * 7919 + biome.id.length * 17,
      biome,
      hasBoss: s % 4 === 0,
      players: 1,
    });
    if (level.genMode !== 'rooms') continue;
    const v = validateHallwayConnectivity(level);
    assert.ok(v.ok, `${biome.id} seed=${s}: deadEnds=${JSON.stringify(v.deadEnds.slice(0, 5))} orphans=${JSON.stringify(v.orphanDoors.slice(0, 5))}`);
    checked++;
  }
}
assert.ok(checked >= 30, `expected enough rooms-mode maps, got ${checked}`);
console.log(`test-hallway-deadends: ok (${checked} maps)`);
