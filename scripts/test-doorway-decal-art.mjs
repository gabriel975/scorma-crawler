/**
 * Doorway decal art: one closed rectangle, no interior divider pixels (pixel + vector).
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
const PIXEL_INSET = 3 * 2 * 2;
const PIXEL_INNER_R = 12 * 2 * 2;
/** One logical orect row in canvas pixels (1× S × DETAIL_SCALE). */
const PIXEL_BAR = 4;
const PIXEL_FRAME_MAX = PIXEL_INNER_R + PIXEL_BAR - 1;
const VECTOR_INSET = 12;

function paintPixelSpan(kinds, horizontal) {
  const tilePx = TILE * ART_SCALE;
  const w = horizontal ? kinds.length * tilePx : tilePx;
  const h = horizontal ? tilePx : kinds.length * tilePx;
  const c = createCanvas(w, h);
  const ctx = c.getContext('2d');
  for (let i = 0; i < kinds.length; i++) {
    if (horizontal) {
      paintDecalTile(ctx, i, kinds[i], palette);
    } else {
      ctx.save();
      ctx.translate(0, i * tilePx);
      paintDecalTile(ctx, 0, kinds[i], palette);
      ctx.restore();
    }
  }
  return { canvas: c, tilePx, inset: PIXEL_INSET, innerR: PIXEL_INNER_R, horizontal };
}

function paintVectorSpan(kinds, horizontal) {
  const T = TILE * ART_SCALE;
  const w = horizontal ? kinds.length * T : T;
  const h = horizontal ? T : kinds.length * T;
  const c = createCanvas(w, h);
  const ctx = c.getContext('2d');
  const accent = palette.accent || '#c08a3a';
  for (let i = 0; i < kinds.length; i++) {
    const ox = horizontal ? i * T : 0;
    const oy = horizontal ? 0 : i * T;
    drawDecalMotif(ctx, kinds[i], ox, oy, T, accent, palette);
  }
  return { canvas: c, tilePx: T, inset: 12, innerR: T - 12, horizontal };
}

function lineAlphaAt(data, w, h, x, y) {
  const ix = Math.min(w - 1, Math.max(0, Math.floor(x)));
  const iy = Math.min(h - 1, Math.max(0, Math.floor(y)));
  return data[(iy * w + ix) * 4 + 3];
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

function outerFrameRect(label, painted) {
  const { canvas, tilePx, inset, horizontal } = painted;
  const { width, height } = canvas;
  if (label.startsWith('vector')) {
    const xL = VECTOR_INSET - 1;
    const yT = VECTOR_INSET - 1;
    const xR = horizontal ? width - VECTOR_INSET : tilePx - VECTOR_INSET;
    const yB = horizontal ? tilePx - VECTOR_INSET : height - VECTOR_INSET;
    return { xL, xR, yT, yB };
  }
  const trail = tilePx - PIXEL_FRAME_MAX;
  const xL = inset;
  const yT = inset;
  const xR = horizontal ? width - trail : PIXEL_FRAME_MAX;
  const yB = horizontal ? PIXEL_FRAME_MAX : height - trail;
  return { xL, xR, yT, yB };
}

/** No decal ink outside the closed rectangle (border included). */
function assertWithinOuterBounds(label, painted) {
  const { canvas } = painted;
  const ctx = canvas.getContext('2d');
  const { width, height, data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const minInk = label.startsWith('vector') ? 12 : 16;
  const { xL, xR, yT, yB } = outerFrameRect(label, painted);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const inside = x >= xL && x <= xR && y >= yT && y <= yB;
      if (inside) continue;
      if (lineAlphaAt(data, width, height, x, y) >= minInk) {
        assert.fail(`${label} ink outside bounds at (${x},${y}) box=[${xL}-${xR},${yT}-${yB}]`);
      }
    }
  }
}

/** Every pixel strictly inside the frame must stay clear (no divider strokes). */
function assertEmptyInterior(label, painted) {
  const { canvas, inset, innerR, horizontal } = painted;
  const pad = 5;
  const ctx = canvas.getContext('2d');
  const { width, height, data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const maxA = label.startsWith('vector') ? 14 : 18;
  const x0 = horizontal ? inset + pad : inset + pad;
  const x1 = horizontal ? width - inset - pad : innerR - pad;
  const y0 = inset + pad;
  const y1 = horizontal ? innerR - pad : height - inset - pad;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (lineAlphaAt(data, width, height, x, y) >= maxA) {
        assert.fail(`${label} interior marker at (${x},${y}) alpha=${lineAlphaAt(data, width, height, x, y)}`);
      }
    }
  }
}

function assertClosedFrame(label, painted) {
  const { canvas, inset, innerR, horizontal, tilePx } = painted;
  const ctx = canvas.getContext('2d');
  const { width, height, data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const minA = label.startsWith('vector') ? 18 : 40;
  if (horizontal) {
    const yTop = inset;
    const yBot = innerR;
    for (let x = inset; x < width - inset; x++) {
      assert.ok(edgeStrength(data, width, height, x, yTop) > minA, `${label} top gap x=${x}`);
      assert.ok(edgeStrength(data, width, height, x, yBot) > minA, `${label} bottom gap x=${x}`);
    }
    for (let s = 1; s < Math.floor(width / tilePx); s++) {
      const seam = s * tilePx;
      for (const y of [yTop, yBot]) {
        assert.ok(edgeStrength(data, width, height, seam - 1, y) > minA, `${label} h-seam ${seam}`);
        assert.ok(edgeStrength(data, width, height, seam, y) > minA, `${label} h-seam ${seam}`);
      }
    }
    const xRight = width - inset;
    for (let y = yTop; y <= yBot; y++) {
      assert.ok(edgeStrength(data, width, height, inset, y) > minA, `${label} left edge y=${y}`);
      assert.ok(edgeStrength(data, width, height, xRight, y) > minA, `${label} right edge y=${y}`);
    }
  } else {
    const xL = inset;
    const xR = innerR;
    for (let y = inset; y < height - inset; y++) {
      assert.ok(edgeStrength(data, width, height, xL, y) > minA, `${label} left gap y=${y}`);
      assert.ok(edgeStrength(data, width, height, xR, y) > minA, `${label} right gap y=${y}`);
    }
    for (let s = 1; s < Math.floor(height / tilePx); s++) {
      const seam = s * tilePx;
      for (const x of [xL, xR]) {
        assert.ok(edgeStrength(data, width, height, x, seam - 1) > minA, `${label} v-seam ${seam}`);
        assert.ok(edgeStrength(data, width, height, x, seam) > minA, `${label} v-seam ${seam}`);
      }
    }
    for (let x = xL; x <= xR; x++) {
      assert.ok(edgeStrength(data, width, height, x, inset) > minA, `${label} top edge x=${x}`);
      assert.ok(edgeStrength(data, width, height, x, height - inset) > minA, `${label} bottom edge x=${x}`);
    }
  }
}

function runRenderer(name, paintFn) {
  for (let count = 1; count <= 6; count++) {
    for (const horizontal of [true, false]) {
      const kinds = doorwayKindsForSpan(count, horizontal);
      const painted = paintFn(kinds, horizontal);
      const tag = `${name} n=${count} ${horizontal ? 'h' : 'v'}`;
      assertClosedFrame(tag, painted);
      assertEmptyInterior(tag, painted);
      assertWithinOuterBounds(tag, painted);
    }
  }
}

runRenderer('pixel', paintPixelSpan);
runRenderer('vector', paintVectorSpan);

console.log('test-doorway-decal-art: PASS');