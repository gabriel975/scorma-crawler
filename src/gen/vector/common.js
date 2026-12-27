// @ts-check
/**
 * Shared dark-gothic painterly helpers (Darkest Dungeon / Diablo ink).
 * Coordinates are canvas pixels at ART_SCALE (4× source art).
 * All ink/grain/hatching is pre-baked into offscreen textures — no per-frame shaders.
 */
import { ART_SCALE } from '../../config.js';
import { TILE_IDX, TILESET_COUNT } from '../tileIndices.js';

export { ART_SCALE, TILE_IDX, TILESET_COUNT };

/** Crushed black ink contour. */
export const INK = '#0a080c';
export const INK_WIDTH = 2.5;
export const DETAIL_WIDTH = 1.35;

/** Weathered gothic palette tokens. */
export const GOTHIC = {
  iron: '#4a4e56',
  ironDark: '#1e2026',
  ironHi: '#7a8088',
  leather: '#5a3a28',
  leatherDark: '#2a1810',
  leatherHi: '#8a5a3a',
  brass: '#9a7a3a',
  brassDark: '#4a3818',
  brassHi: '#c9a04a',
  crimson: '#6a1820',
  crimsonHi: '#a82830',
  bone: '#c8bca8',
  boneDark: '#7a7060',
  ash: '#3a3840',
  moss: '#3a5a30',
  stone: '#5a5860',
  stoneDark: '#2a2830',
  obsidian: '#121018',
  skin: '#a87858',
  skinDark: '#6a4838',
  skinHi: '#c89870',
  cloak: '#2a2430',
  cloakHi: '#4a4050',
};

/** Soft cap so oversized call-sites still render natural eyes. */
export const EYE_MAX_R = 2.15;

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
 * Contact shadow under a silhouette AABB (crushed, not soft cartoon blob).
 * @param {CanvasRenderingContext2D} ctx
 */
export function softShadow(ctx, x, y, w, h) {
  const g = ctx.createRadialGradient(x + w * 0.5, y + h * 0.75, 0, x + w * 0.5, y + h * 0.85, Math.max(w, h) * 0.55);
  g.addColorStop(0, 'rgba(0,0,0,0.42)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.18)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(x + w * 0.5, y + h * 0.88, w * 0.4, h * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Heavy directional ink shadow (light from upper-left / torch).
 * Soft elliptical overlay — never a hard rectangular fill (avoids lobby "square box").
 */
export function dirShadow(ctx, x, y, w, h, strength = 0.45) {
  const g = ctx.createLinearGradient(x, y, x + w * 0.85, y + h);
  g.addColorStop(0, rgba('#ffffff', 0.06));
  g.addColorStop(0.35, rgba('#000000', 0));
  g.addColorStop(1, rgba('#000000', strength));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(x + w * 0.5, y + h * 0.52, w * 0.48, h * 0.48, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** Warm torch / cold moonlight rim (baked highlight arc). */
export function rimHighlight(ctx, cx, cy, rx, ry, alpha = 0.28) {
  ctx.save();
  ctx.strokeStyle = rgba('#e8d0a8', alpha);
  ctx.lineWidth = DETAIL_WIDTH;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx * 0.7, ry * 0.7, -0.55, -2.35, -0.45);
  ctx.stroke();
  ctx.restore();
}

/** Cold moonlight rim variant. */
export function moonRim(ctx, cx, cy, rx, ry, alpha = 0.22) {
  ctx.save();
  ctx.strokeStyle = rgba('#a8c0d8', alpha);
  ctx.lineWidth = DETAIL_WIDTH * 0.9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx * 0.68, ry * 0.68, 0.4, 0.2, 1.6);
  ctx.stroke();
  ctx.restore();
}

/** @param {CanvasRenderingContext2D} ctx */
export function emissiveCore(ctx, cx, cy, r, color, intensity = 0.85) {
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  g.addColorStop(0, rgba(color, intensity));
  g.addColorStop(0.4, rgba(color, intensity * 0.45));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Subtle baked cross-hatch / dry-brush grain inside an AABB.
 * Pre-baked only — never call from the render loop.
 */
export function hatchGrain(ctx, x, y, w, h, alpha = 0.12, step = 3.5) {
  if (typeof ctx.save === 'function') ctx.save();
  // Inset clip — never stroke on the AABB edge (that painted a 1px vertical seam).
  const inset = 1.25;
  const ix = x + inset;
  const iy = y + inset;
  const iw = Math.max(1, w - inset * 2);
  const ih = Math.max(1, h - inset * 2);
  if (typeof ctx.clip === 'function') {
    ctx.beginPath();
    ctx.rect(ix, iy, iw, ih);
    ctx.clip();
  }
  ctx.strokeStyle = rgba('#000000', alpha);
  ctx.lineWidth = 0.65;
  ctx.lineCap = 'butt';
  for (let i = -ih; i < iw + ih; i += step) {
    ctx.beginPath();
    ctx.moveTo(ix + i, iy);
    ctx.lineTo(ix + i + ih, iy + ih);
    ctx.stroke();
  }
  ctx.strokeStyle = rgba('#000000', alpha * 0.5);
  for (let i = -ih; i < iw + ih; i += step * 1.7) {
    ctx.beginPath();
    ctx.moveTo(ix + i + ih, iy);
    ctx.lineTo(ix + i, iy + ih);
    ctx.stroke();
  }
  // Dry-brush speckles (further inset)
  ctx.fillStyle = rgba('#000000', alpha * 0.85);
  const speckInset = 2;
  const sw = Math.max(1, w - speckInset * 2);
  const sh = Math.max(1, h - speckInset * 2);
  for (let i = 0; i < Math.max(4, (w * h) / 180); i++) {
    const px = x + speckInset + ((i * 37) % sw);
    const py = y + speckInset + ((i * 53) % sh);
    ctx.fillRect(px, py, 0.7, 0.7);
  }
  if (typeof ctx.restore === 'function') ctx.restore();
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

/** Filled + inked ellipse with directional shade. */
export function ellipseBody(ctx, cx, cy, rx, ry, fill, inkW = INK_WIDTH) {
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  // Crushed shadow on lower-right
  const g = ctx.createRadialGradient(cx - rx * 0.35, cy - ry * 0.4, 0, cx, cy, Math.max(rx, ry));
  g.addColorStop(0, rgba('#ffffff', 0.08));
  g.addColorStop(0.45, rgba('#000000', 0));
  g.addColorStop(1, rgba('#000000', 0.35));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  strokeInk(ctx, inkW);
  rimHighlight(ctx, cx - rx * 0.2, cy - ry * 0.25, rx, ry, 0.22);
}

/** Rounded capsule. */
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

/** Weathered boot silhouette. */
export function drawBoot(ctx, x, y, w, h, fill = GOTHIC.leatherDark) {
  fillRound(ctx, x, y, w, h, h * 0.28, fill, INK_WIDTH);
  ctx.fillStyle = rgba('#000000', 0.25);
  ctx.fillRect(x + w * 0.05, y + h * 0.55, w * 0.9, h * 0.35);
  ctx.fillStyle = rgba('#c9a06a', 0.12);
  ctx.fillRect(x + w * 0.15, y + h * 0.1, w * 0.45, h * 0.15);
}

/**
 * Natural-proportion eyes — small, subtle, never cartoon orbs.
 * Oversized `r` is soft-capped so legacy call sites stay restrained.
 * @param {'open'|'closed'|'angry'|'glow'|'socket'|'slit'} [kind]
 */
export function drawEye(ctx, cx, cy, r, iris = '#6a8a9a', kind = 'open') {
  const er = Math.min(Math.max(r * 0.42, 0.7), EYE_MAX_R);

  if (kind === 'closed') {
    prepStroke(ctx, DETAIL_WIDTH * 0.9, INK);
    ctx.beginPath();
    ctx.moveTo(cx - er * 1.1, cy);
    ctx.quadraticCurveTo(cx, cy + er * 0.25, cx + er * 1.1, cy);
    ctx.stroke();
    return;
  }

  if (kind === 'socket') {
    // Empty shadowed brow socket (undead / construct)
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, er * 1.4);
    g.addColorStop(0, rgba('#000000', 0.85));
    g.addColorStop(0.55, rgba('#1a1018', 0.55));
    g.addColorStop(1, rgba('#000000', 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(cx, cy, er * 1.15, er * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();
    // Tiny restrained pinprick
    emissiveCore(ctx, cx + er * 0.05, cy, er * 0.35, iris, 0.75);
    ctx.fillStyle = iris;
    ctx.beginPath();
    ctx.arc(cx + er * 0.05, cy, Math.max(0.45, er * 0.22), 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  if (kind === 'glow' || kind === 'slit') {
    // Delicate slit + tiny pinprick glint — never a giant glowing orb
    prepStroke(ctx, DETAIL_WIDTH * 0.85, rgba(INK, 0.9));
    ctx.beginPath();
    ctx.moveTo(cx - er * 1.2, cy);
    ctx.quadraticCurveTo(cx, cy - er * 0.35, cx + er * 1.2, cy);
    ctx.quadraticCurveTo(cx, cy + er * 0.35, cx - er * 1.2, cy);
    ctx.stroke();
    ctx.fillStyle = rgba('#0a080c', 0.7);
    ctx.beginPath();
    ctx.ellipse(cx, cy, er * 0.95, er * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    emissiveCore(ctx, cx, cy, er * 0.55, iris, 0.55);
    ctx.fillStyle = iris;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(0.4, er * 0.2), 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  // open / angry — small almond with shadowed brow, tiny iris
  const squash = kind === 'angry' ? 0.55 : 0.7;
  // Brow socket shadow
  ctx.fillStyle = rgba('#000000', 0.35);
  ctx.beginPath();
  ctx.ellipse(cx, cy - er * 0.15, er * 1.25, er * 0.7, kind === 'angry' ? -0.25 : 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#c8bca8';
  ctx.beginPath();
  ctx.ellipse(cx, cy, er * 1.05, er * squash, kind === 'angry' ? -0.2 : 0, 0, Math.PI * 2);
  ctx.fill();
  strokeInk(ctx, DETAIL_WIDTH * 0.85);

  // Iris — restrained
  ctx.fillStyle = iris;
  ctx.beginPath();
  ctx.ellipse(cx + er * 0.05, cy + er * 0.02, er * 0.42, er * squash * 0.55, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(cx + er * 0.08, cy + er * 0.04, Math.max(0.45, er * 0.22), 0, Math.PI * 2);
  ctx.fill();
  // Specular pinprick
  ctx.fillStyle = rgba('#ffffff', 0.75);
  ctx.beginPath();
  ctx.arc(cx - er * 0.15, cy - er * 0.18, Math.max(0.3, er * 0.12), 0, Math.PI * 2);
  ctx.fill();

  if (kind === 'angry') {
    prepStroke(ctx, DETAIL_WIDTH, INK);
    ctx.beginPath();
    ctx.moveTo(cx - er * 1.2, cy - er * 0.7);
    ctx.lineTo(cx + er * 0.9, cy - er * 0.35);
    ctx.stroke();
  }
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
