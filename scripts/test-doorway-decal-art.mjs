/**
 * Doorway decal pixels form one continuous rectangle across 1..N tiles (pixel + vector).
 * Run: node scripts/test-doorway-decal-art.mjs
 */
import './stub-location.mjs';
import assert from 'node:assert/strict';
import { createCanvas } from './_canvasStub.mjs';
import { ART_SCALE, TILE } from '../src/config.js';
import { paintDecalTile } from '../src/gen/pixel/tiles.js';
import { drawDecalMotif } from '../src/gen/vector/tiles.js';
import { doorwayKindsForSpan } from '../src/gen/doorwayDecalArt.js';
import { BIOMES } from '../src/data/biomes.js';

const palette = BIOMES.foundry.palette;

function paintPixelSpan(kinds) {
  const tilePx = TILE * ART_SCALE;
  const c = createCanvas(kinds.length * tilePx, tilePx);
  const ctx = c.getContext('2d');
  for (let i = 0; i < kinds.length; i++) {
    paintDecalTile(ctx, i, kinds[i], palette);
  }
  const inset = 3 * 2 * 2;
  const innerR = 12 * 2 * 2;
  return { canvas: c, tilePx, inset, innerR };
}

function paintVectorSpan(kinds) {
  const T = TILE * ART_SCALE;
  const c = createCanvas(kinds.length * T, T);
  const ctx = c.getContext('2d');
  const accent = palette.accent || '#c08a3a';
  for (let i = 0; i < kinds.length; i++) {
    drawDecalMotif(ctx, kinds[i], i * T, 0, T, accent, palette);
  }
  return { canvas: c, tilePx: T, inset: 12, innerR: T - 12 };
}

function lineAlphaAt(data, w, h, x, y) {
  const ix = Math.min(w - 1, Math.max(0, Math.floor(x)));
  const iy = Math.min(h - 1, Math.max(0, Math.floor(y)));
  const o = (iy * w + ix) * 4;
  return data[o + 3];
}

function assertSingleTile(label, { canvas, inset, innerR }) {
  const ctx = canvas.getContext('2d');
  const { width, height, data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const yTop = inset;
  const yBot = innerR;
  const xL = inset;
  const xR = innerR;
  const minA = label.startsWith('vector') ? 18 : 40;
  const edgeHit = (pickX, pickY) => {
    let best = 0;
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        best = Math.max(best, lineAlphaAt(data, width, height, pickX + dx, pickY + dy));
      }
    }
    return best;
  };
  for (let x = xL; x <= xR; x++) {
    assert.ok(edgeHit(x, yTop) > minA, `${label} top @${x}`);
    assert.ok(edgeHit(x, yBot) > minA, `${label} bottom @${x}`);
  }
  for (let y = yTop; y <= yBot; y++) {
    assert.ok(edgeHit(xL, y) > minA, `${label} left @${y}`);
    assert.ok(edgeHit(xR, y) > minA, `${label} right @${y}`);
  }
}

function edgeStrength(data, w, h, x, y) {
  let best = 0;
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      best = Math.max(best, lineAlphaAt(data, w, h, x + dx, y + dy));
    }
  }
  return best;
}

/** Top and bottom outline rows must stay opaque across every tile seam. */
function assertContinuousHorizontalSpan(label, { canvas, tilePx, inset, innerR }) {
  const ctx = canvas.getContext('2d');
  const { width, height, data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const yTop = inset;
  const yBot = innerR;
  const minA = label.startsWith('vector') ? 18 : 40;
  for (let x = inset; x < width - inset; x++) {
    assert.ok(edgeStrength(data, width, height, x, yTop) > minA, `${label} top gap at x=${x}`);
    assert.ok(edgeStrength(data, width, height, x, yBot) > minA, `${label} bottom gap at x=${x}`);
  }
  for (let s = 1; s < Math.floor(width / tilePx); s++) {
    const seam = s * tilePx;
    for (const y of [yTop, yBot]) {
      assert.ok(edgeStrength(data, width, height, seam - 1, y) > minA, `${label} seam-${seam} left`);
      assert.ok(edgeStrength(data, width, height, seam, y) > minA, `${label} seam-${seam} right`);
    }
  }
  if (width / tilePx >= 3 && label.startsWith('pixel')) {
    const mid = Math.floor(width / 2);
    const yMid = Math.floor((yTop + yBot) / 2);
    assert.ok(edgeStrength(data, width, height, mid, yMid) < 20, `${label} internal vertical at (${mid},${yMid})`);
  }
}

function assertContinuousVerticalSpan(label, { canvas, tilePx, inset, innerR }) {
  const ctx = canvas.getContext('2d');
  const { width, height, data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const xL = inset;
  const xR = innerR;
  const minA = label.startsWith('vector') ? 18 : 40;
  for (let y = inset; y < height - inset; y++) {
    assert.ok(edgeStrength(data, width, height, xL, y) > minA, `${label} left gap at y=${y}`);
    assert.ok(edgeStrength(data, width, height, xR, y) > minA, `${label} right gap at y=${y}`);
  }
  for (let s = 1; s < Math.floor(height / tilePx); s++) {
    const seam = s * tilePx;
    for (const x of [xL, xR]) {
      assert.ok(edgeStrength(data, width, height, x, seam - 1) > minA, `${label} v-seam-${seam} above`);
      assert.ok(edgeStrength(data, width, height, x, seam) > minA, `${label} v-seam-${seam} below`);
    }
  }
  if (height / tilePx >= 3 && label.startsWith('pixel')) {
    const mid = Math.floor(height / 2);
    const xMid = Math.floor((xL + xR) / 2);
    assert.ok(edgeStrength(data, width, height, xMid, mid) < 20, `${label} internal horizontal at (${xMid},${mid})`);
  }
}

function runRenderer(name, paintFn) {
  for (const count of [1, 2, 3, 4]) {
    for (const horizontal of [true, false]) {
      const kinds = doorwayKindsForSpan(count, horizontal);
      const painted = paintFn(kinds);
      if (count === 1) {
        assertSingleTile(`${name} n=1`, painted);
        continue;
      }
      if (horizontal) assertContinuousHorizontalSpan(`${name} n=${count} h`, painted);
      else assertContinuousVerticalSpan(`${name} n=${count} v`, painted);
    }
  }
}

runRenderer('pixel', paintPixelSpan);
runRenderer('vector', paintVectorSpan);

console.log('test-doorway-decal-art: PASS');