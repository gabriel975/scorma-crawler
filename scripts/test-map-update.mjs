/**
 * Rooms-mode map update: prop clearance, unique room rates, wall shapes,
 * trap serialization, and slag / wing map data.
 */
import './stub-location.mjs';
import assert from 'node:assert/strict';
import { generateLevel } from '../src/gen/cave.js';
import { BIOMES } from '../src/data/biomes.js';
import { GEN_DEFAULTS } from '../src/data/genParams.js';
import { RULES_DEFAULTS } from '../src/data/rules.js';
import { buildWallShape, floodPassableCenters, chunkRects, WALL_CHUNK_MAX } from '../src/gen/wallShape.js';
import { serializeTrapState } from '../src/systems/mapInteractivity.js';
import { ROOM_TEMPLATES } from '../src/data/roomTemplates.js';
import { placeMapLabels, mapLabelsOverlap } from '../src/ui/mapLabels.js';
import { foremanLightLayout } from '../src/gen/foremanOffice.js';

const BIOME_IDS = ['foundry', 'conservatory', 'catacombs', 'observatory'];

assert.equal(GEN_DEFAULTS.uniqueRooms.armoryChance, 0.5);
assert.equal(GEN_DEFAULTS.uniqueRooms.arcaneChance, 0.5);
assert.equal(RULES_DEFAULTS.specialRooms.chanceEach, 0.5);

const office = ROOM_TEMPLATES.find((t) => t.roomType === 'foreman_office' || t.id === 'foreman_office');
assert.ok(office, 'foreman office template');
const officeKinds = new Set((office.spots?.props || []).map((p) => p.kind));
for (const kind of ['desk', 'chair', 'papers', 'files', 'bookshelf', 'office_lamp']) {
  assert.ok(officeKinds.has(kind), `foreman office missing ${kind}`);
}
assert.equal(office.grid[3 * 9 + 4], 1, 'foreman office keeps the desk block');
assert.equal(office.grid[3 * 9 + 5], 1, 'foreman office keeps the desk block');
assert.deepEqual(
  (office.spots?.containers || []).map((c) => `${c.x},${c.y},${c.kind}`),
  ['2,2,chest', '6,5,crate'],
);
assert.equal((office.spots?.lights || []).length, 3, 'foreman office keeps three indicator lights');

function doorAndHallSets(level) {
  const room = new Set();
  const doors = new Set();
  for (const p of level.placedRooms || []) {
    for (let y = p.y; y < p.y + p.h; y++) {
      for (let x = p.x; x < p.x + p.w; x++) room.add(`${x},${y}`);
    }
    for (const d of p.doors || []) doors.add(`${d.x},${d.y}`);
  }
  const beside = new Set(doors);
  for (const key of doors) {
    const [x, y] = key.split(',').map(Number);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      beside.add(`${x + dx},${y + dy}`);
    }
  }
  return { room, doors, beside };
}

let armory = 0;
let shrine = 0;
let maps = 0;
const seeds = 40;

for (const biomeId of BIOME_IDS) {
  const biome = BIOMES[biomeId];
  for (let s = 1; s <= seeds; s++) {
    const seed = s * 104729 + biomeId.length * 13;
    const level = generateLevel({ seed, biome, hasBoss: true, players: 1 });
    assert.equal(level.genMode, 'rooms');
    maps++;
    if ((level.placedRooms || []).some((r) => r.type === 'armory')) armory++;
    if ((level.placedRooms || []).some((r) => r.type === 'arcane_shrine')) shrine++;

    const { room, beside } = doorAndHallSets(level);
    for (const p of level.props || []) {
      const key = `${p.x},${p.y}`;
      assert.ok(room.has(key), `${biomeId} seed ${s}: prop in hallway at ${key}`);
      assert.ok(!beside.has(key), `${biomeId} seed ${s}: prop beside doorway at ${key}`);
    }
    for (const p of [...(level.cover || []), ...(level.explosives || [])]) {
      const key = `${p.x},${p.y}`;
      assert.ok(room.has(key), `${biomeId} seed ${s}: biome prop in hallway at ${key}`);
      assert.ok(!beside.has(key), `${biomeId} seed ${s}: biome prop beside doorway at ${key}`);
    }

    const keepOpen = [];
    for (const room of level.placedRooms || []) {
      for (const d of room.doors || []) {
        const t = level.grid[d.y * level.w + d.x];
        if (t === 1 || t === 3 || t === 4) continue;
        keepOpen.push([d.x, d.y]);
      }
    }
    const shapeA = buildWallShape({ grid: level.grid, W: level.w, H: level.h, seed, keepOpen });
    let vaultTiles = 0;
    for (let y = 0; y < level.h; y++) {
      for (let x = 0; x < level.w; x++) {
        if (level.grid[y * level.w + x] !== 4) continue;
        vaultTiles++;
        assert.ok(shapeA.occupied(x * 16 + 8, y * 16 + 8), `${biomeId} seed ${s}: closed vault door open at ${x},${y}`);
      }
    }
    if (biomeId === 'foundry' && seed === 12345) {
      assert.ok(vaultTiles > 0, 'foundry seed 12345 should have vault doors');
    }
    const shapeB = buildWallShape({ grid: level.grid, W: level.w, H: level.h, seed, keepOpen });
    assert.equal(shapeA.occ.length, shapeB.occ.length);
    for (let i = 0; i < shapeA.occ.length; i++) {
      if (shapeA.occ[i] !== shapeB.occ[i]) {
        assert.fail(`${biomeId} seed ${s}: wall shape not deterministic`);
      }
    }
    const [sx, sy] = level.spawns[0];
    const seen = floodPassableCenters(shapeA, level.grid, level.w, level.h, sx, sy);
    const tileSeen = new Uint8Array(level.w * level.h);
    const stack = [[sx, sy]];
    tileSeen[sy * level.w + sx] = 1;
    while (stack.length) {
      const [x, y] = stack.pop();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= level.w || ny >= level.h) continue;
        const i = ny * level.w + nx;
        const t = level.grid[i];
        if (tileSeen[i] || t === 1 || t === 3 || t === 4) continue;
        tileSeen[i] = 1;
        stack.push([nx, ny]);
      }
    }
    for (let i = 0; i < tileSeen.length; i++) {
      if (tileSeen[i] && !seen[i]) {
        assert.fail(`${biomeId} seed ${s}: rounded walls sealed a previously open tile`);
      }
    }
    for (const e of level.extracts || []) {
      const i = e.y * level.w + e.x;
      if (!tileSeen[i]) continue;
      assert.ok(seen[i], `${biomeId} seed ${s}: extract blocked by rounded walls`);
    }
    const chunks = chunkRects(level.w * 16, level.h * 16, WALL_CHUNK_MAX);
    for (const c of chunks) {
      assert.ok(c.w <= 1024 && c.h <= 1024, 'wall chunk exceeds 1024');
    }
  }
}

const armoryRate = armory / maps;
const shrineRate = shrine / maps;
assert.ok(armoryRate > 0.32 && armoryRate < 0.68, `armory rate ${armoryRate} not near 50%`);
assert.ok(shrineRate > 0.32 && shrineRate < 0.68, `shrine rate ${shrineRate} not near 50%`);

const snap = serializeTrapState([{
  id: 'bt0', kind: 'steam_vent', armed: false, coolingUntil: 0, telegraphUntil: 0,
  triggered: true, spent: true, revealed: true,
}]);
assert.equal(snap[0].spent, true);
assert.equal(snap[0].revealed, true);

// Foundry seed 12345: closed vault doors block, and open after the tiles become floor.
{
  const level = generateLevel({ seed: 12345, biome: BIOMES.foundry, hasBoss: true, players: 1 });
  const doors = [];
  for (let y = 0; y < level.h; y++) {
    for (let x = 0; x < level.w; x++) {
      if (level.grid[y * level.w + x] === 4) doors.push([x, y]);
    }
  }
  assert.ok(doors.length > 0, 'seed 12345 vault doors');
  const closed = buildWallShape({ grid: level.grid, W: level.w, H: level.h, seed: 12345 });
  for (const [x, y] of doors) {
    assert.ok(closed.circleHits(x * 16 + 8, y * 16 + 8, 5), `closed vault ${x},${y} must block`);
  }
  const opened = level.grid.slice();
  for (const [x, y] of doors) opened[y * level.w + x] = 5;
  const openShape = buildWallShape({ grid: opened, W: level.w, H: level.h, seed: 12345 });
  for (const [x, y] of doors) {
    assert.ok(!openShape.occupied(x * 16 + 8, y * 16 + 8), `opened vault ${x},${y} must be passable`);
  }
  // Listing a closed vault door as keepOpen must not punch a hole through it.
  const forced = buildWallShape({
    grid: level.grid, W: level.w, H: level.h, seed: 12345, keepOpen: doors,
  });
  for (const [x, y] of doors) {
    assert.ok(forced.occupied(x * 16 + 8, y * 16 + 8), `keepOpen must not open closed vault ${x},${y}`);
  }
  const cracks = [];
  for (let y = 0; y < level.h; y++) {
    for (let x = 0; x < level.w; x++) {
      if (level.grid[y * level.w + x] === 3) cracks.push([x, y]);
    }
  }
  for (const [x, y] of cracks) {
    assert.ok(closed.circleHits(x * 16 + 8, y * 16 + 8, 5), `closed crack ${x},${y} must block`);
  }
  const breached = level.grid.slice();
  for (const [x, y] of cracks) breached[y * level.w + x] = 6;
  const breachShape = buildWallShape({ grid: breached, W: level.w, H: level.h, seed: 12345 });
  for (const [x, y] of cracks) {
    assert.ok(!breachShape.occupied(x * 16 + 8, y * 16 + 8), `broken crack ${x},${y} must be passable`);
  }
}

// Generated Foreman Offices keep the desk block, containers, and a full furniture set.
for (const seed of [12345, 28, 7]) {
  const level = generateLevel({ seed, biome: BIOMES.foundry, hasBoss: true, players: 1 });
  const room = (level.placedRooms || []).find((r) => r.roomType === 'foreman_office' || r.type === 'foreman_office');
  assert.ok(room, `seed ${seed} foreman office`);
  let deskWalls = 0;
  for (let y = room.y + 1; y < room.y + room.h - 1; y++) {
    for (let x = room.x + 1; x < room.x + room.w - 1; x++) {
      if (level.grid[y * level.w + x] === 1) deskWalls++;
    }
  }
  assert.ok(deskWalls >= 2, `seed ${seed} office lost the desk block`);
  const officeContainers = (level.containers || []).filter((c) => c.x >= room.x && c.x < room.x + room.w && c.y >= room.y && c.y < room.y + room.h);
  assert.ok(officeContainers.length >= 2, `seed ${seed} office lost its containers`);
  const kinds = new Set((level.props || [])
    .filter((p) => p.x >= room.x && p.x < room.x + room.w && p.y >= room.y && p.y < room.y + room.h)
    .map((p) => p.kind));
  for (const kind of ['desk', 'chair', 'bookshelf', 'files', 'papers', 'office_lamp']) {
    assert.ok(kinds.has(kind), `seed ${seed} office missing ${kind}`);
  }
}

function officeProps(level, room) {
  return (level.props || []).filter((p) => p.x >= room.x && p.x < room.x + room.w && p.y >= room.y && p.y < room.y + room.h);
}

function adjacent(a, b) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;
}

// Lights stay on a continuous solid wall, and the workstation stays grouped, across rotations.
for (let seed = 1; seed <= 40; seed++) {
  const level = generateLevel({ seed, biome: BIOMES.foundry, hasBoss: true, players: 1 });
  const room = (level.placedRooms || []).find((r) => r.roomType === 'foreman_office' || r.type === 'foreman_office');
  assert.ok(room, `seed ${seed} foreman office`);
  const props = officeProps(level, room);
  const desks = props.filter((p) => p.kind === 'desk');
  const chair = props.find((p) => p.kind === 'chair');
  const papers = props.find((p) => p.kind === 'papers');
  const lamp = props.find((p) => p.kind === 'office_lamp');
  assert.equal(desks.length, 2, `seed ${seed} office desks`);
  const onOrBeside = (item) => item && (item.onDesk || desks.some((d) => adjacent(item, d) || (item.x === d.x && item.y === d.y)));
  assert.ok(chair && desks.some((d) => adjacent(chair, d)), `seed ${seed} chair is not beside a desk`);
  assert.ok(onOrBeside(papers), `seed ${seed} papers are not on or beside a desk`);
  assert.ok(onOrBeside(lamp), `seed ${seed} lamp is not on or beside a desk`);
  const target = desks.slice().sort((a, b) => Math.hypot(a.x - chair.x, a.y - chair.y) - Math.hypot(b.x - chair.x, b.y - chair.y))[0];
  const dx = target.x - chair.x;
  const dy = target.y - chair.y;
  const facing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'e' : 'w') : (dy > 0 ? 's' : 'n');
  assert.equal(chair.facing, facing, `seed ${seed} chair does not face the desk`);

  const lights = foremanLightLayout(room, level.grid, level.w, desks);
  assert.equal(lights.length, 3, `seed ${seed} office lights`);
  const wallTiles = lights.map((l) => `${l.tx},${l.ty}`);
  assert.equal(new Set(wallTiles).size, 3, `seed ${seed} lights share a tile`);
  for (const light of lights) {
    assert.equal(level.grid[light.ty * level.w + light.tx], 1, `seed ${seed} light at ${light.tx},${light.ty} is not solid wall`);
    const onEdge = light.tx === room.x || light.ty === room.y || light.tx === room.x + room.w - 1 || light.ty === room.y + room.h - 1;
    assert.ok(onEdge, `seed ${seed} light left the office wall`);
  }
  const sameRow = lights.every((l) => l.ty === lights[0].ty);
  const sameCol = lights.every((l) => l.tx === lights[0].tx);
  assert.ok(sameRow || sameCol, `seed ${seed} lights are not on one wall`);
  const coords = lights.map((l) => (sameRow ? l.tx : l.ty)).sort((a, b) => a - b);
  assert.equal(coords[2] - coords[0], 2, `seed ${seed} lights are not a continuous run`);
  for (const n of coords) {
    const tx = sameRow ? n : lights[0].tx;
    const ty = sameRow ? lights[0].ty : n;
    assert.equal(level.grid[ty * level.w + tx], 1, `seed ${seed} light run crosses a doorway`);
  }
}

// Landmark labels stay present and non-overlapping, including a phone-sized canvas.
for (const seed of [28, 12345, 7]) {
  const level = generateLevel({ seed, biome: BIOMES.foundry, hasBoss: true, players: 1 });
  const labels = (level.placedRooms || [])
    .filter((r) => r.landmarkName)
    .map((r) => ({ name: r.landmarkName, cx: (r.x + r.w / 2) * 4, cy: (r.y + r.h / 2) * 4 }));
  assert.ok(labels.length > 0, `seed ${seed} landmarks`);
  for (const size of [480, 320]) {
    const scale = size / 480;
    const fontSize = size === 480 ? 18 : 12;
    const placed = placeMapLabels(
      labels.map((l) => ({ ...l, cx: l.cx * scale, cy: l.cy * scale })),
      { width: size, height: size, fontSize, measure: (name) => name.length * Math.ceil(fontSize * 0.58) },
    );
    assert.equal(placed.length, labels.length, `seed ${seed} kept every landmark name`);
    assert.equal(mapLabelsOverlap(placed), false, `seed ${seed} labels overlap at ${size}px`);
    for (const box of placed) {
      assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.w <= size && box.y + box.h <= size, `seed ${seed} label outside map`);
    }
  }
}

// Caves mode still generates.
const caves = generateLevel({
  seed: 99,
  biome: BIOMES.foundry,
  hasBoss: false,
  players: 1,
  genOverrides: { mode: 'caves' },
});
assert.equal(caves.genMode, 'caves');

console.log(`test-map-update: ${maps} rooms maps, armory ${(armoryRate * 100).toFixed(1)}%, shrine ${(shrineRate * 100).toFixed(1)}%`);
