/**
 * Regression: player_side art faces LEFT; Avatar flips for RIGHT aim.
 * Matches original PLAYER.side pixel convention ("side(left). Right is flipped.").
 *
 * Run: node scripts/test-player-facing.mjs
 */
import './stub-location.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCanvas } from './_canvasStub.mjs';
import { ART_SCALE } from '../src/config.js';
import * as S from '../src/gen/sprites.js';
import { paint, normalizeRows } from '../src/gen/pixel/paint.js';
import { playerSideNeedsFlipX } from '../src/entities/Avatar.js';

assert.equal(ART_SCALE, 4);

// --- Flip helper (runtime) ---
assert.equal(playerSideNeedsFlipX(1), true, 'aim right (cos>0) must flipX');
assert.equal(playerSideNeedsFlipX(0.1), true, 'aim slightly right must flipX');
assert.equal(playerSideNeedsFlipX(0), false, 'aim straight up/down (cos=0) no flip');
assert.equal(playerSideNeedsFlipX(-0.1), false, 'aim slightly left must NOT flipX');
assert.equal(playerSideNeedsFlipX(-1), false, 'aim left (cos<0) must NOT flipX');

// --- Avatar.setVisual must keep the shared helper ---
{
  const src = readFileSync(new URL('../src/entities/Avatar.js', import.meta.url), 'utf8');
  assert.ok(src.includes('playerSideNeedsFlipX(cx)'), 'Avatar.setVisual must use playerSideNeedsFlipX');
  assert.ok(
    /export function playerSideNeedsFlipX\(aimCos\)\s*\{\s*return aimCos > 0;/.test(src),
    'playerSideNeedsFlipX must be aimCos > 0 (side art faces left)',
  );
}

// --- Original PLAYER.side pixel face is LEFT-biased ---
{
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
  assert.ok(faceL > faceR, `PLAYER.side face pixels should lean left (L=${faceL} R=${faceR})`);
}

// --- Baked player_side skin pixels lean LEFT ---
{
  const w = 16 * ART_SCALE;
  const h = 16 * ART_SCALE;
  const c = createCanvas(w, h);
  paint(c.getContext('2d'), normalizeRows(S.PLAYER.side), 0, 0, ART_SCALE);
  const data = c.getContext('2d').getImageData(0, 0, w, h).data;
  const mid = w / 2;
  // Skin #f6b78d
  let skinL = 0;
  let skinR = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (data[i + 3] < 200) continue;
      if (Math.abs(data[i] - 0xf6) > 20 || Math.abs(data[i + 1] - 0xb7) > 20) continue;
      if (x < mid) skinL += 1;
      else skinR += 1;
    }
  }
  assert.ok(skinL > skinR, `baked player_side skin should lean left (L=${skinL} R=${skinR})`);
}

console.log('test-player-facing: ok');
