/**
 * Unit tests for preset-room marker overwrite / erase helpers.
 * Run: node scripts/test-room-markers.mjs
 */
import assert from 'node:assert/strict';
import {
  clearMarkersAt, eraseMarkerAt, placeMarker, paintBrushAt,
  edgeDir, propKindsForBiome, propGlyph, tileColorsFromPalette, T, ROOM_EMPTY,
} from '../src/editor/roomMarkers.js';
import { BIOMES } from '../src/data/biomes.js';

function blank(w = 8, h = 6) {
  const grid = new Array(w * h).fill(T.FLOOR);
  for (let x = 0; x < w; x++) { grid[x] = T.WALL; grid[(h - 1) * w + x] = T.WALL; }
  for (let y = 0; y < h; y++) { grid[y * w] = T.WALL; grid[y * w + w - 1] = T.WALL; }
  return {
    w, h, grid,
    doors: [], containers: [], props: [], enemies: [], spawns: [], exits: [],
  };
}

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log('ok', name);
}

test('edgeDir only on perimeter', () => {
  assert.equal(edgeDir(0, 2, 8, 6), 'w');
  assert.equal(edgeDir(3, 0, 8, 6), 'n');
  assert.equal(edgeDir(3, 3, 8, 6), null);
});

test('doorway rejects interior with note', () => {
  const room = blank();
  const res = placeMarker(room, 3, 3, 'door');
  assert.equal(res.ok, false);
  assert.match(res.note, /edge/i);
  assert.equal(room.doors.length, 0);
});

test('doorway places on edge', () => {
  const room = blank();
  const res = placeMarker(room, 3, 0, 'door');
  assert.equal(res.ok, true);
  assert.equal(room.doors.length, 1);
  assert.equal(room.doors[0].dir, 'n');
});

test('placing marker clears other types on same tile', () => {
  const room = blank();
  placeMarker(room, 2, 2, 'spawn');
  placeMarker(room, 2, 2, 'prop', { propKind: 'rail' });
  placeMarker(room, 2, 2, 'enemy', { enemyType: 'drone' });
  placeMarker(room, 2, 2, 'weapon');
  assert.equal(room.spawns.length, 0);
  assert.equal(room.props.length, 0);
  assert.equal(room.enemies.length, 0);
  assert.equal(room.containers.length, 1);
  assert.equal(room.containers[0].kind, 'weapon');
  assert.equal(room.grid[2 * room.w + 2], T.FLOOR);
});

test('spawn under newer marker is removed from room.spawns', () => {
  const room = blank();
  placeMarker(room, 4, 2, 'spawn');
  assert.equal(room.spawns.length, 1);
  placeMarker(room, 4, 2, 'ammo');
  assert.equal(room.spawns.length, 0);
  assert.equal(room.containers.length, 1);
});

test('brush paint clears markers', () => {
  const room = blank();
  placeMarker(room, 3, 2, 'prop', { propKind: 'barrel' });
  paintBrushAt(room, 3, 2, T.WALL);
  assert.equal(room.props.length, 0);
  assert.equal(room.grid[2 * room.w + 3], T.WALL);
});

test('marker erase restores floor without ROOM_EMPTY', () => {
  const room = blank();
  placeMarker(room, 3, 2, 'enemy', { enemyType: 'zombie' });
  placeMarker(room, 3, 2, 'spawn');
  eraseMarkerAt(room, 3, 2);
  assert.equal(room.spawns.length, 0);
  assert.equal(room.enemies.length, 0);
  assert.equal(room.grid[2 * room.w + 3], T.FLOOR);
  assert.notEqual(room.grid[2 * room.w + 3], ROOM_EMPTY);
});

test('clearMarkersAt also clears exits / quest', () => {
  const room = blank();
  room.exits = [{ x: 2, y: 2, type: 'hatch' }];
  room.quest = [{ x: 2, y: 2, tag: 'desk' }];
  clearMarkersAt(room, 2, 2);
  assert.equal(room.exits.length, 0);
  assert.equal(room.quest.length, 0);
});

test('propKindsForBiome uses biome propSet', () => {
  assert.deepEqual(propKindsForBiome('foundry'), BIOMES.foundry.propSet);
  assert.deepEqual(propKindsForBiome('mines'), BIOMES.foundry.propSet); // legacy alias
  assert.ok(propKindsForBiome(null).includes('barrel'));
  assert.ok(propKindsForBiome(null).includes('mushroom'));
});

test('propGlyph returns letter', () => {
  assert.equal(propGlyph('barrel'), 'B');
  assert.equal(propGlyph('rail'), '=');
});

test('tileColorsFromPalette uses biome floors', () => {
  const c = tileColorsFromPalette(BIOMES.mines.palette);
  assert.equal(c[T.FLOOR], BIOMES.mines.palette.floor[0]);
  assert.equal(c[T.WALL], BIOMES.mines.palette.wallTop);
  const tombs = tileColorsFromPalette(BIOMES.tombs.palette);
  assert.equal(tombs[T.FLOOR], BIOMES.tombs.palette.floor[0]);
});

test('palette themes match brief', () => {
  // Foundry / legacy mines — dark industrial
  assert.match(BIOMES.foundry.palette.floor[0], /^#[23]/i);
  assert.equal(BIOMES.mines.palette.accent, BIOMES.foundry.palette.accent);
  // Conservatory / legacy roots — greenish
  assert.match(BIOMES.conservatory.palette.floor[0], /^#[23]/i);
  assert.ok(BIOMES.conservatory.palette.floorDetail.toLowerCase().includes('a') || BIOMES.conservatory.palette.accent.startsWith('#7'));
  // Catacombs / legacy tombs — purple-stone
  assert.match(BIOMES.catacombs.palette.floor[0], /^#[23]/i);
  assert.match(BIOMES.catacombs.palette.accent, /^#c/i);
});

console.log(`\n${passed} tests passed`);
