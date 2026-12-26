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
import { drawTextureKey } from '../src/gen/vectorArt.js';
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

// --- Vector player_side iris (#7fd0ff) must lean LEFT ---
{
  const w = 16 * ART_SCALE;
  const h = 16 * ART_SCALE;
  const c = createCanvas(w, h);
  const ok = drawTextureKey(c.getContext('2d'), 'player_side', { w: 16, h: 16, frame: 0 });
  assert.equal(ok, true, 'player_side drawer must succeed');
  const data = c.getContext('2d').getImageData(0, 0, w, h).data;
  const mid = w / 2;
  let cyanL = 0;
  let cyanR = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const a = data[i + 3];
      if (a < 40) continue;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      // Iris / emissive cyan (~#7fd0ff): strong blue-green, not skin/jacket.
      const isCyan = b > 180 && g > 140 && r < 160 && b >= g && g > r;
      if (!isCyan) continue;
      if (x < mid) cyanL += 1;
      else cyanR += 1;
    }
  }
  assert.ok(
    cyanL > cyanR,
    `player_side eye/iris must face LEFT (cyanL=${cyanL} cyanR=${cyanR}). ` +
      'Drawer was likely drawn facing right while Avatar expects left-facing art.',
  );
  assert.ok(cyanL + cyanR > 0, 'expected some cyan iris pixels on player_side');
}

// --- Source comment documents the convention ---
{
  const src = readFileSync(new URL('../src/gen/vector/characters.js', import.meta.url), 'utf8');
  assert.ok(/side.*faces LEFT|faces LEFT.*side/i.test(src), 'characters.js must document side faces LEFT');
}

console.log('test-player-facing: PASS');
