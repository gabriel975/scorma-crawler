// @ts-check
/**
 * Shared stylized-vector helpers (Hades / Brawl Stars).
 * Coordinates are canvas pixels at ART_SCALE (4× source art).
 */
import { ART_SCALE } from '../../config.js';
import { TILE_IDX, TILESET_COUNT } from '../tileIndices.js';

export { ART_SCALE, TILE_IDX, TILESET_COUNT };

export const INK = '#14111c';
export const INK_WIDTH = 2.35;
export const DETAIL_WIDTH = 1.4;

/** @param {string} hex @param {number} a 0–1 */
export function rgba(hex, a = 1) {
  const h = (hex || '#000000').replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.slice(0, 6);
  const n = parseInt(full, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r},${g},${b},${a})`;
}

/** @param {CanvasRenderingContext2D} ctx */
export function prepStroke(ctx, width = INK_WIDTH, color = INK) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x @param {number} y @param {number} w @param {number} h
 * @param {number} [r]
 */
export function roundRectPath(ctx, x, y, w, h, r = 2) {
  const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/**
 * Soft lower-right drop shadow under a silhouette AABB.
 * @param {CanvasRenderingContext2D} ctx
 */
export function softShadow(ctx, x, y, w, h) {
  const g = ctx.createRadialGradient(x + w * 0.55, y + h * 0.85, 0, x + w * 0.55, y + h * 0.9, Math.max(w, h) * 0.55);
  g.addColorStop(0, 'rgba(0,0,0,0.28)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(x + w * 0.55, y + h * 0.92, w * 0.42, h * 0.18, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** Top-left rim highlight arc inside a circle/ellipse. */
export function rimHighlight(ctx, cx, cy, rx, ry, alpha = 0.35) {
  ctx.save();
  ctx.strokeStyle = rgba('#ffffff', alpha);
  ctx.lineWidth = DETAIL_WIDTH;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx * 0.72, ry * 0.72, -0.6, -2.4, -0.4);
  ctx.stroke();
  ctx.restore();
}

/** @param {CanvasRenderingContext2D} ctx */
export function emissiveCore(ctx, cx, cy, r, color, intensity = 0.9) {
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  g.addColorStop(0, rgba(color, intensity));
  g.addColorStop(0.45, rgba(color, intensity * 0.55));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Normalize sprite rows to a rectangular grid.
 * @param {string[]} rows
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

/** Walk frame: lift body one source pixel (same as textures.walkFrame). */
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

/** Linear 2–3 tone fill. */
export function fillGrad(ctx, x0, y0, x1, y1, c0, c1, c2) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, c0);
  g.addColorStop(0.5, c1 || c0);
  g.addColorStop(1, c2 || c1 || c0);
  ctx.fillStyle = g;
}

/** Stroke current path with ink. */
export function strokeInk(ctx, width = INK_WIDTH, color = INK) {
  prepStroke(ctx, width, color);
  ctx.stroke();
}

/** Filled + inked ellipse. */
export function ellipseBody(ctx, cx, cy, rx, ry, fill, inkW = INK_WIDTH) {
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  strokeInk(ctx, inkW);
  rimHighlight(ctx, cx - rx * 0.15, cy - ry * 0.2, rx, ry, 0.28);
}

/** Rounded capsule (horizontal or vertical via rx/ry). */
export function capsule(ctx, x, y, w, h, fill, inkW = INK_WIDTH) {
  roundRectPath(ctx, x, y, w, h, Math.min(w, h) / 2);
  ctx.fillStyle = fill;
  ctx.fill();
  strokeInk(ctx, inkW);
}

/** Closed polygon fill + optional ink. */
export function poly(ctx, pts, fill, inkW = INK_WIDTH) {
  if (!pts.length) return;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (inkW) strokeInk(ctx, inkW);
}

/** Fill + stroke a round-rect body. */
export function fillRound(ctx, x, y, w, h, r, fill, inkW = INK_WIDTH) {
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (inkW) strokeInk(ctx, inkW);
}

/** Boot silhouette. */
export function drawBoot(ctx, x, y, w, h, fill = '#2a1a32') {
  fillRound(ctx, x, y, w, h, h * 0.35, fill, INK_WIDTH);
  ctx.fillStyle = rgba('#ffffff', 0.12);
  ctx.fillRect(x + w * 0.12, y + h * 0.12, w * 0.55, h * 0.18);
}

/**
 * Stylized eye with iris glow.
 * @param {'open'|'closed'|'angry'|'glow'} [kind]
 */
export function drawEye(ctx, cx, cy, r, iris = '#7fd0ff', kind = 'open') {
  if (kind === 'closed') {
    prepStroke(ctx, DETAIL_WIDTH, INK);
    ctx.beginPath();
    ctx.moveTo(cx - r, cy);
    ctx.quadraticCurveTo(cx, cy + r * 0.35, cx + r, cy);
    ctx.stroke();
    return;
  }
  ctx.fillStyle = '#f4f0ea';
  ctx.beginPath();
  ctx.ellipse(cx, cy, r, r * (kind === 'angry' ? 0.72 : 0.95), 0, 0, Math.PI * 2);
  ctx.fill();
  strokeInk(ctx, DETAIL_WIDTH);
  emissiveCore(ctx, cx, cy, r * 0.85, iris, kind === 'glow' ? 1 : 0.7);
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(cx + r * 0.08, cy + r * 0.05, r * 0.38, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx - r * 0.22, cy - r * 0.22, r * 0.18, 0, Math.PI * 2);
  ctx.fill();
}

/** Resolve bake meta into canvas-space box. */
export function metaBox(opts = {}, dw = 16, dh = 16) {
  const ox = opts.ox || 0;
  const oy = opts.oy || 0;
  const w = opts.w || dw;
  const h = opts.h || dh;
  const s = ART_SCALE;
  const frame = opts.frame || 0;
  return {
    ox, oy, w, h, s, frame,
    W: w * s,
    H: h * s,
    cx: ox + (w * s) / 2,
    cy: oy + (h * s) / 2,
    bob: frame ? -0.55 : 0,
  };
}

/** Thin inner detail stroke. */
export function detailLine(ctx, x0, y0, x1, y1, color = INK, width = DETAIL_WIDTH) {
  prepStroke(ctx, width, color);
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}

/** Soft round vector mote (replaces solid px / px4). */
export function drawMote(ctx, size) {
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.85)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
  ctx.fill();
}

/** Anti-aliased ring. */
export function drawRing(ctx, size, color = '#ffffff', width = 2 * ART_SCALE / 2) {
  prepStroke(ctx, width, color);
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2 - width, 0, Math.PI * 2);
  ctx.stroke();
}

/** Soft radial glow. */
export function drawGlow(ctx, size) {
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,0.85)');
  g.addColorStop(0.4, 'rgba(255,255,255,0.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
}

/** Linear contact shadow strip. */
export function drawShadowStrip(ctx, w, h, vertical = false) {
  const g = vertical
    ? ctx.createLinearGradient(0, 0, w, 0)
    : ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, vertical ? 'rgba(0,0,0,0.4)' : 'rgba(0,0,0,0.45)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}
