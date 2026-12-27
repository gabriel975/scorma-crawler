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

// Aethelgard / Archon silhouettes must stay distinct from Drill Colossus (same 44×44 bake).
{
  assert.ok(S.AETHELGARD, 'AETHELGARD export required');
  assert.ok(S.OBSERVATORY_ARCHON, 'OBSERVATORY_ARCHON export required');
  assert.equal(S.AETHELGARD.length, S.DRILL_COLOSSUS.length);
  assert.equal(S.AETHELGARD[0].length, S.DRILL_COLOSSUS[0].length);
  assert.equal(S.OBSERVATORY_ARCHON.length, S.DRILL_COLOSSUS.length);
  assert.equal(S.OBSERVATORY_ARCHON[0].length, S.DRILL_COLOSSUS[0].length);
  const diffCount = (a, b) => {
    let n = 0;
    for (let y = 0; y < a.length; y++) {
      for (let x = 0; x < a[y].length; x++) {
        if (a[y][x] !== b[y][x]) n += 1;
      }
    }
    return n;
  };
  const vsColossus = diffCount(S.AETHELGARD, S.DRILL_COLOSSUS);
  const archonVsColossus = diffCount(S.OBSERVATORY_ARCHON, S.DRILL_COLOSSUS);
  const archonVsAeth = diffCount(S.OBSERVATORY_ARCHON, S.AETHELGARD);
  assert.ok(vsColossus > 400, `Aethelgard silhouette must clearly differ from Colossus (diffs=${vsColossus})`);
  assert.ok(archonVsColossus > 400, `Observatory Archon must clearly differ from Colossus (diffs=${archonVsColossus})`);
  assert.ok(archonVsAeth > 200, `Archon must differ from Aethelgard (diffs=${archonVsAeth})`);
  // No lateral drill cone: rightmost 4 columns of Aethelgard should be mostly empty vs Colossus drill tip.
  let aethRight = 0;
  let colRight = 0;
  for (let y = 0; y < 44; y++) {
    for (let x = 40; x < 44; x++) {
      if (S.AETHELGARD[y][x] !== '.') aethRight += 1;
      if (S.DRILL_COLOSSUS[y][x] !== '.') colRight += 1;
    }
  }
  assert.ok(colRight > aethRight, 'Colossus keeps the drill tip; Aethelgard should not mirror it');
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
