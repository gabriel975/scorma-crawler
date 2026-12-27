/**
 * v3.5.0 — pixel art coverage: icons, held weapons, player facing, Aethelgard distinct.
 * Replaces vector-only assertions from test-vector-textures.mjs.
 *
 * Run: node scripts/test-pixel-textures.mjs
 */
import './stub-location.mjs';
import assert from 'node:assert/strict';
import { createCanvas } from './_canvasStub.mjs';
import { ART_SCALE } from '../src/config.js';
import * as S from '../src/gen/sprites.js';
import { paint, normalizeRows, padHeldTo16 } from '../src/gen/pixel/paint.js';
import { ICON_KEYS } from '../src/gen/vector/icons.js';

assert.equal(ART_SCALE, 4);

function opaqueCount(canvas) {
  const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
  let n = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] > 20) n += 1;
  return n;
}

// All inventory icons exist and paint
{
  const keys = Object.keys(S.ICONS);
  assert.ok(keys.length >= 97, `expected ≥97 icons, got ${keys.length}`);
  assert.equal(ICON_KEYS.length, 97, 'ICON_KEYS registry stays at 97');
  for (const k of keys) {
    const rows = normalizeRows(S.ICONS[k], 12, 12);
    assert.equal(rows.length, 12, `icon ${k} height`);
    assert.equal(rows[0].length, 12, `icon ${k} width`);
    const c = createCanvas(12 * ART_SCALE, 12 * ART_SCALE);
    paint(c.getContext('2d'), rows, 0, 0, ART_SCALE);
    assert.ok(opaqueCount(c) > 4, `icon ${k} should paint pixels`);
  }
}

// Held weapons pad into 16×16 and paint
{
  for (const k of Object.keys(S.HELD)) {
    const padded = padHeldTo16(S.HELD[k]);
    assert.equal(padded.length, 16);
    assert.equal(padded[0].length, 16);
    const c = createCanvas(16 * ART_SCALE, 16 * ART_SCALE);
    paint(c.getContext('2d'), padded, 0, 0, ART_SCALE);
    assert.ok(opaqueCount(c) > 4, `held_${k} should paint`);
  }
}

// Player sprites paint; side faces left (skin bias)
{
  for (const dir of ['down', 'up', 'side']) {
    const c = createCanvas(16 * ART_SCALE, 16 * ART_SCALE);
    paint(c.getContext('2d'), normalizeRows(S.PLAYER[dir]), 0, 0, ART_SCALE);
    assert.ok(opaqueCount(c) > 40, `player_${dir} paints`);
  }
  const rows = S.PLAYER.side;
  let faceL = 0;
  let faceR = 0;
  for (const row of rows) {
    const mid = Math.floor(row.length / 2);
    for (let x = 0; x < row.length; x++) {
      if (row[x] !== '6') continue;
      if (x < mid) faceL += 1;
      else faceR += 1;
    }
  }
  assert.ok(faceL > faceR, `PLAYER.side face pixels lean left (L=${faceL} R=${faceR})`);
}

// Aethelgard distinct from Drill Colossus
{
  assert.ok(S.AETHELGARD, 'AETHELGARD export required');
  assert.ok(S.OBSERVATORY_ARCHON, 'OBSERVATORY_ARCHON export required');
  assert.equal(S.AETHELGARD.length, S.DRILL_COLOSSUS.length);
  assert.equal(S.AETHELGARD[0].length, S.DRILL_COLOSSUS[0].length);
  let diffs = 0;
  for (let y = 0; y < S.AETHELGARD.length; y++) {
    for (let x = 0; x < S.AETHELGARD[y].length; x++) {
      if (S.AETHELGARD[y][x] !== S.DRILL_COLOSSUS[y][x]) diffs += 1;
    }
  }
  assert.ok(diffs > 80, `Aethelgard must differ from Drill Colossus (diffs=${diffs})`);
}

// Bosses / enemies paint
{
  for (const [name, rows] of [
    ['zombie', S.ZOMBIE],
    ['drill', S.DRILL_COLOSSUS],
    ['rootmother', S.ROOTMOTHER],
    ['lich', S.TOMB_LICH],
    ['aethelgard', S.AETHELGARD],
  ]) {
    const n = normalizeRows(rows);
    const c = createCanvas(n[0].length * ART_SCALE, n.length * ART_SCALE);
    paint(c.getContext('2d'), n, 0, 0, ART_SCALE);
    assert.ok(opaqueCount(c) > 20, `${name} paints`);
  }
}

console.log('test-pixel-textures: ok');
