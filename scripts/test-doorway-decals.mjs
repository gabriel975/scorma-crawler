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