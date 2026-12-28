/**
 * Open doorways use unified floor markers (not per-room border squares).
 * Run: node scripts/test-doorway-decals.mjs
 */
import './stub-location.mjs';
import assert from 'node:assert/strict';
import { generateLevel } from '../src/gen/cave.js';
import { BIOMES } from '../src/data/biomes.js';
import { TILE_IDX } from '../src/gen/tileIndices.js';
import {
  stampRoomDecals,
  collectOpenDoorwaySpans,
  collectOpenDoorwaySpansRaw,
  mergeDoorwaySpans,
  DOORWAY_DECAL_INDICES,
} from '../src/gen/decals.js';
import { doorwayTileIndexForSlot } from '../src/gen/doorwayDecalArt.js';
import { T } from '../src/gen/cave.js';

const BIOME_IDS = ['foundry', 'conservatory', 'catacombs', 'observatory'];
const FORBIDDEN_ON_DOORWAY = new Set([
  TILE_IDX.DECAL_BORDER,
  TILE_IDX.DECAL_CORNER,
  TILE_IDX.DECAL_HAZARD,
  TILE_IDX.DECAL_GRATE,
  TILE_IDX.DECAL_RUNE,
  TILE_IDX.DECAL_GOLD,
  TILE_IDX.DECAL_ORGANIC,
  TILE_IDX.DECAL_MOTIF_A,
  TILE_IDX.DECAL_MOTIF_B,
  TILE_IDX.DECAL_RING,
]);
const ALLOWED_ON_DOORWAY = new Set(DOORWAY_DECAL_INDICES);

class MockDecalLayer {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.tiles = new Int32Array(w * h);
    this.tiles.fill(-1);
  }

  putTileAt(idx, x, y) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.tiles[y * this.w + x] = idx;
  }

  getIndex(x, y) {
    const v = this.tiles[y * this.w + x];
    return v < 0 ? null : v;
  }
}

{
  const merged = mergeDoorwaySpans([
    { tiles: [[4, 46], [5, 46]], dir: 's', roomId: '2,38' },
    { tiles: [[6, 46], [7, 46]], dir: 's', roomId: '2,38' },
  ]);
  assert.equal(merged.length, 1, 'adjacent same-room south doors merge');
  assert.equal(merged[0].tiles.length, 4);
  assert.equal(merged[0].horizontal, true);
  assert.deepEqual(
    merged[0].tiles,
    [[4, 46], [5, 46], [6, 46], [7, 46]],
    'merged span tiles sorted',
  );
}

function rawSpansTouch(a, b) {
  if (a.roomId !== b.roomId || a.dir !== b.dir) return false;
  const horiz = a.dir === 'n' || a.dir === 's';
  const tilesA = a.tiles;
  const tilesB = b.tiles;
  const keyA = horiz ? tilesA[0][1] : tilesA[0][0];
  const keyB = horiz ? tilesB[0][1] : tilesB[0][0];
  if (keyA !== keyB) return false;
  const ax = tilesA.map((t) => t[0]).sort((x, y) => x - y);
  const bx = tilesB.map((t) => t[0]).sort((x, y) => x - y);
  const ay = tilesA.map((t) => t[1]).sort((x, y) => x - y);
  const by = tilesB.map((t) => t[1]).sort((x, y) => x - y);
  if (horiz) {
    return ax[ax.length - 1] + 1 >= bx[0] && bx[bx.length - 1] + 1 >= ax[0];
  }
  return ay[ay.length - 1] + 1 >= by[0] && by[by.length - 1] + 1 >= ay[0];
}

let adjacentRawPairs = 0;
for (let seed = 1; seed <= 32; seed++) {
  const level = generateLevel({ seed: seed * 1000 + 7, biome: BIOMES.foundry, hasBoss: true, players: 1 });
  const raw = collectOpenDoorwaySpansRaw(level);
  const merged = collectOpenDoorwaySpans(level);
  for (let i = 0; i < raw.length; i++) {
    for (let j = i + 1; j < raw.length; j++) {
      if (!rawSpansTouch(raw[i], raw[j])) continue;
      const union = new Set([
        ...raw[i].tiles.map((t) => t.join(',')),
        ...raw[j].tiles.map((t) => t.join(',')),
      ]);
      adjacentRawPairs++;
      const hit = merged.some((m) => {
        const keys = new Set(m.tiles.map((t) => t.join(',')));
        for (const k of union) if (!keys.has(k)) return false;
        return true;
      });
      assert.ok(hit, `foundry seed ${seed}: adjacent raw spans not merged`);
    }
  }
}
assert.ok(adjacentRawPairs >= 90, `expected ~102 adjacent doorway pairs in 32 foundry maps, got ${adjacentRawPairs}`);

let spansChecked = 0;
for (const biomeId of BIOME_IDS) {
  const biome = BIOMES[biomeId];
  for (let seed = 1; seed <= 12; seed++) {
    const level = generateLevel({ seed: seed * 1000 + 7, biome, hasBoss: true, players: 1 });
    assert.equal(level.genMode, 'rooms', `${biomeId} seed ${seed}`);
    const layer = new MockDecalLayer(level.w, level.h);
    stampRoomDecals(layer, level);
    for (const { tiles, horizontal } of collectOpenDoorwaySpans(level)) {
      spansChecked++;
      assert.ok(tiles.length >= 1, `${biomeId} seed ${seed}: empty doorway span`);
      for (let i = 0; i < tiles.length; i++) {
        const [tx, ty] = tiles[i];
        const idx = layer.getIndex(tx, ty);
        const expect = doorwayTileIndexForSlot(i, tiles.length, horizontal);
        assert.equal(idx, expect, `${biomeId} doorway slot ${i}/${tiles.length} at ${tx},${ty}`);
        assert.ok(!FORBIDDEN_ON_DOORWAY.has(idx), `${biomeId} doorway ${tx},${ty} forbidden idx ${idx}`);
        assert.ok(ALLOWED_ON_DOORWAY.has(idx), `${biomeId} doorway ${tx},${ty} unexpected idx ${idx}`);
        assert.equal(level.grid[ty * level.w + tx], T.FLOOR, 'doorway tile must stay floor');
      }
    }
  }
}

assert.ok(spansChecked > 40, `expected many doorway spans, got ${spansChecked}`);
console.log(`doorway spans checked: ${spansChecked}`);
console.log('test-doorway-decals: PASS');