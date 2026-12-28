// @ts-check
/**
 * Pixel-art paint helpers. Original sprites are 1× character maps; bake at ART_SCALE
 * as solid ART_SCALE×ART_SCALE blocks. World detail uses DETAIL_SCALE (2×) blocks.
 */
import { PALETTE } from '../palette.js';
import { ART_SCALE } from '../../config.js';

/** World tiles paint at half ART_SCALE so 32 detail units fill a 16-world / 64-bake tile. */
export const DETAIL_SCALE = ART_SCALE / 2;

/**
 * @param {string[]} rows
 * @param {number} [w]
 * @param {number} [h]
 */
export function normalizeRows(rows, w, h) {
  const width = w || Math.max(...rows.map((r) => r.length));
  const height = h || rows.length;
  const out = [];
  for (let y = 0; y < height; y++) {
    const r = rows[y] || '';
    out.push(r.length >= width ? r.slice(0, width) : r.padEnd(width, '.'));
  }
  return out;
}

/**
 * Nearest-neighbor blit of a character-map sprite.
 * @param {CanvasRenderingContext2D} ctx
 * @param {string[]} rows
 * @param {number} [ox]
 * @param {number} [oy]
 * @param {number} [scale]
 * @param {Record<string, string>|null} [remap] optional char→hex override (or char→char then palette)
 */
export function paint(ctx, rows, ox = 0, oy = 0, scale = ART_SCALE, remap = null) {
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      let ch = row[x];
      if (ch === '.') continue;
      if (remap && remap[ch] != null) {
        const r = remap[ch];
        if (r.startsWith('#')) {
          ctx.fillStyle = r;
          ctx.fillRect(ox + x * scale, oy + y * scale, scale, scale);
          continue;
        }
        ch = r;
      }
      const col = PALETTE[ch];
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect(ox + x * scale, oy + y * scale, scale, scale);
    }
  }
}

/**
 * Fill one logical pixel (source unit) as an ART_SCALE block.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {string} color
 * @param {number} [ox]
 * @param {number} [oy]
 * @param {number} [scale]
 */
export function px(ctx, x, y, color, ox = 0, oy = 0, scale = ART_SCALE) {
  if (!color) return;
  ctx.fillStyle = color;
  ctx.fillRect(ox + Math.round(x) * scale, oy + Math.round(y) * scale, scale, scale);
}

/**
 * Fill a rect in logical pixels.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {string} color
 * @param {number} [ox]
 * @param {number} [oy]
 * @param {number} [scale]
 */
export function fillPx(ctx, x, y, w, h, color, ox = 0, oy = 0, scale = ART_SCALE) {
  if (!color || w <= 0 || h <= 0) return;
  ctx.fillStyle = color;
  ctx.fillRect(
    ox + Math.round(x) * scale,
    oy + Math.round(y) * scale,
    Math.round(w) * scale,
    Math.round(h) * scale,
  );
}

/** Mix hex toward grey for damaged armor. */
export function dullHex(hex, amt = 0.45) {
  const h = (hex || '#888').replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.slice(0, 6);
  const n = parseInt(full, 16);
  let r = (n >> 16) & 255;
  let g = (n >> 8) & 255;
  let b = n & 255;
  r = Math.round(r + (90 - r) * amt);
  g = Math.round(g + (90 - g) * amt);
  b = Math.round(b + (95 - b) * amt);
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

/**
 * Walk frame: lift body one pixel and spread legs (v3.0.0 algorithm).
 * @param {string[]} rows
 */
export function walkFrameRows(rows) {
  const n = normalizeRows(rows);
  const w = n[0].length;
  const out = n.slice(1).concat(['.'.repeat(w)]);
  const h = out.length;
  for (let y = h - 4; y < h; y++) {
    out[y] = out[y]
      .replace(/0(.)00(.)0/, '0$10..0$20')
      .replace(/0(.)0(.)0/, (m, a, b) => `0${a}0.0${b}`);
  }
  return out;
}

/**
 * Pad a small held-weapon sprite into a 16×16 canvas with grip near (3, 8).
 * @param {string[]} rows
 * @returns {string[]}
 */
export function padHeldTo16(rows) {
  const n = normalizeRows(rows);
  const hw = n[0].length;
  const hh = n.length;
  const out = Array.from({ length: 16 }, () => '.'.repeat(16));
  // Grip at ~origin (0.2, 0.5) → (3.2, 8). Place weapon so its left edge is near x=2.
  const ox = Math.max(0, Math.min(16 - hw, 2));
  const oy = Math.max(0, Math.min(16 - hh, 8 - Math.floor(hh / 2)));
  for (let y = 0; y < hh; y++) {
    const row = n[y];
    const chars = out[oy + y].split('');
    for (let x = 0; x < hw; x++) {
      if (row[x] !== '.') chars[ox + x] = row[x];
    }
    out[oy + y] = chars.join('');
  }
  return out;
}

/**
 * Paint pixel art at native block scale on a buffer, then NN-scale into a square dest.
 * Avoids fractional ctx.scale during fillRect (dark seams between same-color pixels).
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} destSize
 * @param {number} srcW
 * @param {number} srcH
 * @param {(octx: CanvasRenderingContext2D) => void} paintNative
 */
export function blitNearestPortrait(ctx, destSize, srcW, srcH, paintNative) {
  /** @type {HTMLCanvasElement|OffscreenCanvas|null} */
  let off = null;
  if (typeof document !== 'undefined' && document.createElement) {
    off = document.createElement('canvas');
    off.width = srcW;
    off.height = srcH;
  } else if (typeof OffscreenCanvas !== 'undefined') {
    off = new OffscreenCanvas(srcW, srcH);
  }
  if (off) {
    const octx = off.getContext('2d');
    if (!octx) return;
    octx.imageSmoothingEnabled = false;
    octx.clearRect(0, 0, srcW, srcH);
    paintNative(/** @type {CanvasRenderingContext2D} */ (octx));
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, destSize, destSize);
    const drawH = destSize;
    const drawW = (srcW * destSize) / srcH;
    const offsetX = (destSize - drawW) / 2;
    ctx.drawImage(/** @type {CanvasImageSource} */ (off), 0, 0, srcW, srcH, offsetX, 0, drawW, drawH);
    return;
  }
  const intScale = Math.max(1, Math.floor(destSize / srcH));
  const drawW = srcW * intScale;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, destSize, destSize);
  ctx.save();
  ctx.translate((destSize - drawW) / 2, 0);
  ctx.scale(intScale, intScale);
  paintNative(ctx);
  ctx.restore();
}
