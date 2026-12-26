// @ts-check
/**
 * Stylized vector art bake (v3.1) — Hades / Brawl Stars vibe.
 * Textures are drawn once at ART_SCALE (4×) then displayed at WORLD_ART_SCALE.
 */
import { ART_SCALE } from '../config.js';
import { PALETTE } from './palette.js';
import * as S from './sprites.js';
import { TILE_IDX, TILESET_COUNT } from './tileIndices.js';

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
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} [r]
 */
export function roundRectPath(ctx, x, y, w, h, r = 2) {
  const rr = Math.min(r, w / 2, h / 2);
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
 * @param {number} x @param {number} y @param {number} w @param {number} h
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

/**
 * Top-left rim highlight arc inside a circle/ellipse.
 * @param {CanvasRenderingContext2D} ctx
 */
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
 * Stylized 4× bake from palette pixel rows: rounded cells, ink silhouette, rim + shade.
 * This is the universal fallback so every texture key resolves.
 * @param {CanvasRenderingContext2D} ctx
 * @param {string[]} rows
 * @param {number} ox
 * @param {number} oy
 * @param {number} [scale]
 */
export function paintStylizedPixels(ctx, rows, ox = 0, oy = 0, scale = ART_SCALE) {
  const n = normalizeRows(rows);
  const H = n.length;
  const W = n[0].length;
  const s = scale;

  // Soft ground contact shadow
  softShadow(ctx, ox, oy, W * s, H * s);

  // Pass 1: fill rounded cells with slight inset for AA
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const ch = n[y][x];
      if (ch === '.' || !PALETTE[ch]) continue;
      const col = PALETTE[ch];
      const px = ox + x * s;
      const py = oy + y * s;
      // Subtle lower-right shade + top-left lift via two fills
      ctx.fillStyle = col;
      roundRectPath(ctx, px + 0.15, py + 0.15, s - 0.3, s - 0.3, s * 0.28);
      ctx.fill();
    }
  }

  // Pass 2: soft shading gradient overlay on opaque AABB
  let minX = W; let minY = H; let maxX = 0; let maxY = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (n[y][x] === '.' || !PALETTE[n[y][x]]) continue;
      minX = Math.min(minX, x); minY = Math.min(minY, y);
      maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
    }
  }
  if (minX <= maxX) {
    const gx0 = ox + minX * s;
    const gy0 = oy + minY * s;
    const gw = (maxX - minX + 1) * s;
    const gh = (maxY - minY + 1) * s;
    const shade = ctx.createLinearGradient(gx0, gy0, gx0 + gw, gy0 + gh);
    shade.addColorStop(0, 'rgba(255,255,255,0.12)');
    shade.addColorStop(0.45, 'rgba(255,255,255,0)');
    shade.addColorStop(1, 'rgba(0,0,0,0.18)');
    ctx.fillStyle = shade;
    roundRectPath(ctx, gx0, gy0, gw, gh, s * 0.35);
    ctx.fill();
    rimHighlight(ctx, gx0 + gw * 0.38, gy0 + gh * 0.32, gw * 0.35, gh * 0.3, 0.22);
  }

  // Pass 3: ink outline along opaque↔transparent edges
  prepStroke(ctx, Math.max(1.6, s * 0.55), INK);
  ctx.beginPath();
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const solid = n[y][x] !== '.' && PALETTE[n[y][x]];
      if (!solid) continue;
      const px = ox + x * s;
      const py = oy + y * s;
      const up = y === 0 || n[y - 1][x] === '.' || !PALETTE[n[y - 1][x]];
      const dn = y === H - 1 || n[y + 1][x] === '.' || !PALETTE[n[y + 1][x]];
      const lf = x === 0 || n[y][x - 1] === '.' || !PALETTE[n[y][x - 1]];
      const rt = x === W - 1 || n[y][x + 1] === '.' || !PALETTE[n[y][x + 1]];
      if (up) { ctx.moveTo(px, py + 0.5); ctx.lineTo(px + s, py + 0.5); }
      if (dn) { ctx.moveTo(px, py + s - 0.5); ctx.lineTo(px + s, py + s - 0.5); }
      if (lf) { ctx.moveTo(px + 0.5, py); ctx.lineTo(px + 0.5, py + s); }
      if (rt) { ctx.moveTo(px + s - 0.5, py); ctx.lineTo(px + s - 0.5, py + s); }
    }
  }
  ctx.stroke();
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

// ---------------------------------------------------------------------------
// Explicit character / boss drawers (world-space coords inside ART_SCALE canvas)
// ---------------------------------------------------------------------------

/**
 * Draw a compact stylized crawler (player) facing a direction.
 * Canvas is 16*ART_SCALE square.
 * @param {CanvasRenderingContext2D} ctx
 * @param {'down'|'up'|'side'} dir
 * @param {number} [frame] 0 idle / 1 walk
 * @param {number} [ox]
 * @param {number} [oy]
 */
export function drawPlayer(ctx, dir, frame = 0, ox = 0, oy = 0) {
  const s = ART_SCALE;
  const bob = frame ? -1 * s * 0.15 : 0;
  const cx = ox + 8 * s;
  const cy = oy + 8 * s + bob;
  softShadow(ctx, ox + 2 * s, oy + 10 * s, 12 * s, 6 * s);

  // Legs
  const legSpread = frame ? 2.2 * s : 1.4 * s;
  prepStroke(ctx, INK_WIDTH);
  ctx.fillStyle = '#3e2a4a';
  roundRectPath(ctx, cx - legSpread - 1.2 * s, cy + 3.2 * s, 2.4 * s, 3.5 * s, s * 0.6);
  ctx.fill(); ctx.stroke();
  roundRectPath(ctx, cx + legSpread - 1.2 * s, cy + 3.2 * s, 2.4 * s, 3.5 * s, s * 0.6);
  ctx.fill(); ctx.stroke();

  // Body tunic
  const bodyGrad = ctx.createLinearGradient(cx - 4 * s, cy - 2 * s, cx + 4 * s, cy + 5 * s);
  bodyGrad.addColorStop(0, '#6b4a7a');
  bodyGrad.addColorStop(1, '#3e2a4a');
  ctx.fillStyle = bodyGrad;
  roundRectPath(ctx, cx - 4.2 * s, cy - 1.5 * s, 8.4 * s, 7 * s, s * 1.2);
  ctx.fill();
  prepStroke(ctx, INK_WIDTH);
  ctx.stroke();

  // Head
  const headY = cy - 4.5 * s;
  const skin = ctx.createRadialGradient(cx - s, headY - s, 0, cx, headY, 3.6 * s);
  skin.addColorStop(0, '#f6b78d');
  skin.addColorStop(1, '#c9875f');
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(cx, headY, 3.4 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Eyes / face by direction
  if (dir === 'down') {
    emissiveCore(ctx, cx - 1.2 * s, headY - 0.2 * s, 0.9 * s, '#7fd0ff', 1);
    emissiveCore(ctx, cx + 1.2 * s, headY - 0.2 * s, 0.9 * s, '#7fd0ff', 1);
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(cx - 1.2 * s, headY - 0.2 * s, 0.45 * s, 0, Math.PI * 2);
    ctx.arc(cx + 1.2 * s, headY - 0.2 * s, 0.45 * s, 0, Math.PI * 2);
    ctx.fill();
  } else if (dir === 'up') {
    // hair / hood back
    ctx.fillStyle = '#2a1a32';
    roundRectPath(ctx, cx - 3.2 * s, headY - 3.2 * s, 6.4 * s, 3.2 * s, s);
    ctx.fill();
    ctx.stroke();
  } else {
    // side — one eye
    const flip = 1;
    emissiveCore(ctx, cx + flip * 1.4 * s, headY - 0.2 * s, 0.95 * s, '#7fd0ff', 1);
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(cx + flip * 1.4 * s, headY - 0.2 * s, 0.45 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  // Hood rim
  ctx.fillStyle = '#5a3a6a';
  roundRectPath(ctx, cx - 3.6 * s, headY - 3.6 * s, 7.2 * s, 2.2 * s, s * 0.8);
  ctx.fill();
  prepStroke(ctx, DETAIL_WIDTH);
  ctx.stroke();
  rimHighlight(ctx, cx - 0.5 * s, cy, 3 * s, 4 * s, 0.25);
}

/** @param {CanvasRenderingContext2D} ctx */
export function drawPlayerDowned(ctx, ox = 0, oy = 0) {
  const s = ART_SCALE;
  softShadow(ctx, ox + 1 * s, oy + 10 * s, 14 * s, 5 * s);
  const bodyGrad = ctx.createLinearGradient(ox, oy, ox + 16 * s, oy + 16 * s);
  bodyGrad.addColorStop(0, '#6b4a7a');
  bodyGrad.addColorStop(1, '#3e2a4a');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.ellipse(ox + 8 * s, oy + 10 * s, 6.5 * s, 3.2 * s, -0.15, 0, Math.PI * 2);
  ctx.fill();
  prepStroke(ctx, INK_WIDTH);
  ctx.stroke();
  // Head
  const skin = ctx.createRadialGradient(ox + 4 * s, oy + 7 * s, 0, ox + 5 * s, oy + 8 * s, 3 * s);
  skin.addColorStop(0, '#f6b78d');
  skin.addColorStop(1, '#c9875f');
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(ox + 5 * s, oy + 8 * s, 2.8 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Closed eyes
  prepStroke(ctx, DETAIL_WIDTH, INK);
  ctx.beginPath();
  ctx.moveTo(ox + 3.5 * s, oy + 7.5 * s);
  ctx.lineTo(ox + 5 * s, oy + 7.8 * s);
  ctx.moveTo(ox + 5.5 * s, oy + 7.5 * s);
  ctx.lineTo(ox + 7 * s, oy + 7.8 * s);
  ctx.stroke();
}

/**
 * Aethelgard / Observatory Archon — shattered brass rings + astral core.
 * Distinct from Drill Colossus. Canvas sized to source sprite footprint × ART_SCALE.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} [ox]
 * @param {number} [oy]
 * @param {number} [tw] target width in source px
 * @param {number} [th]
 */
export function drawAethelgard(ctx, ox = 0, oy = 0, tw = 44, th = 44) {
  const s = ART_SCALE;
  const cx = ox + (tw * s) / 2;
  const cy = oy + (th * s) / 2;
  softShadow(ctx, ox + tw * s * 0.15, oy + th * s * 0.7, tw * s * 0.7, th * s * 0.25);

  // Outer shattered brass rings
  const rings = [
    { r: tw * s * 0.42, a: 0.95, w: 2.8 },
    { r: tw * s * 0.32, a: 0.85, w: 2.2 },
    { r: tw * s * 0.22, a: 0.75, w: 1.8 },
  ];
  for (const ring of rings) {
    prepStroke(ctx, ring.w, '#14111c');
    ctx.strokeStyle = '#14111c';
    ctx.beginPath();
    ctx.arc(cx, cy, ring.r, 0.3, Math.PI * 1.7);
    ctx.stroke();
    // Brass fill stroke
    ctx.strokeStyle = rgba('#d8b25a', ring.a);
    ctx.lineWidth = ring.w - 0.8;
    ctx.beginPath();
    ctx.arc(cx, cy, ring.r, 0.3, Math.PI * 1.7);
    ctx.stroke();
    // Shattered gaps — dark chips
    ctx.strokeStyle = INK;
    ctx.lineWidth = ring.w + 0.5;
    for (let i = 0; i < 3; i++) {
      const a0 = 0.5 + i * 1.7 + ring.r * 0.01;
      ctx.beginPath();
      ctx.arc(cx, cy, ring.r, a0, a0 + 0.25);
      ctx.stroke();
    }
  }

  // Floating brass shards
  ctx.fillStyle = '#c9a04a';
  prepStroke(ctx, DETAIL_WIDTH);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.4;
    const rr = tw * s * 0.36;
    const x = cx + Math.cos(a) * rr;
    const y = cy + Math.sin(a) * rr;
    ctx.beginPath();
    ctx.moveTo(x, y - 1.4 * s);
    ctx.lineTo(x + 1.2 * s, y + 0.8 * s);
    ctx.lineTo(x - 1.2 * s, y + 0.8 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Astral core
  emissiveCore(ctx, cx, cy, tw * s * 0.2, '#7fe3ff', 1);
  emissiveCore(ctx, cx, cy, tw * s * 0.1, '#ffffff', 1);
  const coreGrad = ctx.createRadialGradient(cx - 2 * s, cy - 2 * s, 0, cx, cy, tw * s * 0.12);
  coreGrad.addColorStop(0, '#e8f6ff');
  coreGrad.addColorStop(0.5, '#7fe3ff');
  coreGrad.addColorStop(1, '#3a6a9a');
  ctx.fillStyle = coreGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, tw * s * 0.1, 0, Math.PI * 2);
  ctx.fill();
  prepStroke(ctx, INK_WIDTH);
  ctx.stroke();

  // Rune ticks
  prepStroke(ctx, DETAIL_WIDTH, rgba('#b06bff', 0.9));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const r0 = tw * s * 0.14;
    const r1 = tw * s * 0.18;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.stroke();
  }
}

/**
 * Biome floor / wall / liquid / decal tile at ART_SCALE.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} index tile index 0..TILESET_COUNT-1
 * @param {object} palette biome.palette
 * @param {string} biomeId
 * @param {number} ox
 * @param {number} oy
 * @param {() => number} [rand] returns 0–1
 */
export function drawTile(ctx, index, palette, biomeId, ox, oy, rand = Math.random) {
  const s = ART_SCALE;
  const T = 16 * s; // 64
  const p = palette;
  const fill = (c) => { ctx.fillStyle = c; ctx.fillRect(ox, oy, T, T); };

  const liquid = (base, frame, sparkle) => {
    const g = ctx.createLinearGradient(ox, oy, ox + T, oy + T);
    g.addColorStop(0, base);
    g.addColorStop(0.5, rgba(base, 0.95));
    g.addColorStop(1, rgba('#000000', 0.25));
    ctx.fillStyle = g;
    ctx.fillRect(ox, oy, T, T);
    // Smooth ripple bands
    ctx.strokeStyle = sparkle || rgba('#ffffff', 0.25);
    ctx.lineWidth = 1.4;
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const yy = oy + ((frame * 7 + i * 18) % 50) + 6;
      ctx.beginPath();
      ctx.moveTo(ox + 6, yy);
      ctx.bezierCurveTo(ox + 20, yy - 4, ox + 40, yy + 4, ox + T - 6, yy);
      ctx.stroke();
    }
    emissiveCore(ctx, ox + 20 + frame * 3, oy + 28, 6, sparkle || '#ffffff', 0.35);
  };

  const floor0 = Array.isArray(p.floor) ? p.floor[0] : (p.floor || '#2a2830');
  if (index === TILE_IDX.FLOOR || index === TILE_IDX.DETAIL_A || index === TILE_IDX.DETAIL_B || index === TILE_IDX.RUBBLE || index === TILE_IDX.PAD) {
    fill(floor0);
    const g = ctx.createLinearGradient(ox, oy, ox + T, oy + T);
    g.addColorStop(0, rgba('#ffffff', 0.06));
    g.addColorStop(1, rgba('#000000', 0.12));
    ctx.fillStyle = g;
    ctx.fillRect(ox, oy, T, T);
    ctx.fillStyle = rgba(p.floorDetail || p.wallEdge || '#888', 0.35);
    for (let i = 0; i < 8; i++) {
      const x = ox + 4 + (rand() * (T - 8));
      const y = oy + 4 + (rand() * (T - 8));
      ctx.beginPath();
      ctx.arc(x, y, 1.2 + rand() * 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
    if (index === TILE_IDX.PAD) {
      prepStroke(ctx, 2, p.accent || '#c08a3a');
      roundRectPath(ctx, ox + 8, oy + 8, T - 16, T - 16, 6);
      ctx.stroke();
    }
  } else if (index === TILE_IDX.VAULT_FLOOR) {
    fill(floor0 || '#1a1820');
    prepStroke(ctx, 2, p.accent || '#d4a05a');
    roundRectPath(ctx, ox + 6, oy + 6, T - 12, T - 12, 4);
    ctx.stroke();
    emissiveCore(ctx, ox + T / 2, oy + T / 2, 8, p.accent || '#d4a05a', 0.4);
  } else if (index === TILE_IDX.WALL || index === TILE_IDX.CRACKED) {
    fill(p.wallTop || p.wall || '#3a3844');
    const g = ctx.createLinearGradient(ox, oy, ox, oy + T);
    g.addColorStop(0, rgba('#ffffff', 0.1));
    g.addColorStop(1, rgba('#000000', 0.25));
    ctx.fillStyle = g;
    ctx.fillRect(ox, oy, T, T);
    prepStroke(ctx, INK_WIDTH);
    roundRectPath(ctx, ox + 1, oy + 1, T - 2, T - 2, 4);
    ctx.stroke();
    if (index === TILE_IDX.CRACKED) {
      prepStroke(ctx, DETAIL_WIDTH, rgba('#000000', 0.55));
      ctx.beginPath();
      ctx.moveTo(ox + 12, oy + 8);
      ctx.lineTo(ox + 28, oy + 30);
      ctx.lineTo(ox + 48, oy + 22);
      ctx.stroke();
    }
  } else if (index === TILE_IDX.WALL_FACE || index === TILE_IDX.WALL_L || index === TILE_IDX.WALL_R) {
    // Bevelled 2.5D face
    fill(p.wallTop || '#4a4854');
    ctx.fillStyle = p.wall || '#2a2834';
    ctx.fillRect(ox, oy + T * 0.25, T, T * 0.75);
    const hi = ctx.createLinearGradient(ox, oy + T * 0.25, ox, oy + T * 0.4);
    hi.addColorStop(0, rgba(p.wallEdge || '#fff', 0.55));
    hi.addColorStop(1, rgba(p.wallEdge || '#fff', 0));
    ctx.fillStyle = hi;
    ctx.fillRect(ox, oy + T * 0.25, T, T * 0.12);
    ctx.fillStyle = '#0e0c10';
    ctx.fillRect(ox, oy + T - 4, T, 4);
    prepStroke(ctx, INK_WIDTH);
    ctx.strokeRect(ox + 0.5, oy + 0.5, T - 1, T - 1);
  } else if (index === TILE_IDX.FOG) {
    fill('#05040a');
  } else if (index >= TILE_IDX.WATER && index <= TILE_IDX.WATER_3) {
    liquid(p.water || '#2f5f8a', index - TILE_IDX.WATER, rgba('#a8e8ff', 0.5));
  } else if (index >= TILE_IDX.MIASMA_0 && index <= TILE_IDX.MIASMA_3) {
    liquid(p.miasma || '#3a5a2a', index - TILE_IDX.MIASMA_0, rgba('#b8ff7a', 0.4));
  } else if (index === TILE_IDX.SLAG_0 || index === TILE_IDX.SLAG_1) {
    liquid('#5a3a1a', index - TILE_IDX.SLAG_0, rgba('#ff8c5a', 0.45));
  } else if (index === TILE_IDX.LAVA_0 || index === TILE_IDX.LAVA_1) {
    liquid('#8c1f2e', index - TILE_IDX.LAVA_0, rgba('#ffd35a', 0.55));
    emissiveCore(ctx, ox + T / 2, oy + T / 2, 14, '#ff8c5a', 0.5);
  } else if (index === TILE_IDX.VOID_0 || index === TILE_IDX.VOID_1) {
    liquid('#1a0a2a', index - TILE_IDX.VOID_0, rgba('#b06bff', 0.5));
    emissiveCore(ctx, ox + T / 2, oy + T / 2, 16, '#c98cff', 0.45);
  } else if (index >= TILE_IDX.DECAL_BORDER && index <= TILE_IDX.DECAL_ORGANIC) {
    // Transparent decals — motif only
    const accent = p.accent || '#c08a3a';
    const kinds = ['border', 'corner', 'motif_a', 'motif_b', 'hazard', 'grate', 'rune', 'gold', 'ring', 'organic'];
    const kind = kinds[index - TILE_IDX.DECAL_BORDER] || 'border';
    drawDecalMotif(ctx, kind, ox, oy, T, accent, p);
  } else {
    fill(floor0);
  }
}

function drawDecalMotif(ctx, kind, ox, oy, T, accent, p) {
  prepStroke(ctx, 2, accent);
  if (kind === 'border') {
    roundRectPath(ctx, ox + 3, oy + 3, T - 6, T - 6, 4);
    ctx.stroke();
  } else if (kind === 'corner') {
    ctx.beginPath();
    ctx.moveTo(ox + 4, oy + 18); ctx.lineTo(ox + 4, oy + 4); ctx.lineTo(ox + 18, oy + 4);
    ctx.moveTo(ox + T - 4, oy + T - 18); ctx.lineTo(ox + T - 4, oy + T - 4); ctx.lineTo(ox + T - 18, oy + T - 4);
    ctx.stroke();
  } else if (kind === 'motif_a') {
    roundRectPath(ctx, ox + 12, oy + 12, T - 24, T - 24, 4);
    ctx.stroke();
    emissiveCore(ctx, ox + T / 2, oy + T / 2, 5, accent, 0.5);
  } else if (kind === 'motif_b') {
    for (const [x, y] of [[0.3, 0.3], [0.7, 0.3], [0.3, 0.7], [0.7, 0.7], [0.5, 0.5]]) {
      ctx.fillStyle = rgba(accent, 0.7);
      ctx.beginPath();
      ctx.arc(ox + T * x, oy + T * y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'hazard') {
    ctx.fillStyle = rgba('#d4a02a', 0.55);
    for (let y = 0; y < T; y += 8) {
      for (let x = (y / 8) % 2 === 0 ? 0 : 4; x < T; x += 8) {
        ctx.fillRect(ox + x, oy + y, 4, 4);
      }
    }
  } else if (kind === 'grate') {
    prepStroke(ctx, 1.5, rgba('#2a2c30', 0.85));
    for (let x = 10; x < T - 8; x += 10) {
      ctx.beginPath(); ctx.moveTo(ox + x, oy + 8); ctx.lineTo(ox + x, oy + T - 8); ctx.stroke();
    }
    for (let y = 10; y < T - 8; y += 10) {
      ctx.beginPath(); ctx.moveTo(ox + 8, oy + y); ctx.lineTo(ox + T - 8, oy + y); ctx.stroke();
    }
  } else if (kind === 'rune') {
    emissiveCore(ctx, ox + T / 2, oy + T / 2, 10, accent, 0.55);
    prepStroke(ctx, DETAIL_WIDTH, accent);
    ctx.beginPath();
    ctx.moveTo(ox + T / 2, oy + 12);
    ctx.lineTo(ox + T / 2 - 10, oy + T / 2);
    ctx.lineTo(ox + T / 2, oy + T - 12);
    ctx.lineTo(ox + T / 2 + 10, oy + T / 2);
    ctx.closePath();
    ctx.stroke();
  } else if (kind === 'gold') {
    prepStroke(ctx, 2.2, '#d4a05a');
    roundRectPath(ctx, ox + 6, oy + 6, T - 12, T - 12, 5);
    ctx.stroke();
    emissiveCore(ctx, ox + T / 2, oy + T / 2, 8, '#ffe08a', 0.5);
  } else if (kind === 'ring') {
    prepStroke(ctx, 2, accent);
    ctx.beginPath(); ctx.arc(ox + T / 2, oy + T / 2, 18, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(ox + T / 2, oy + T / 2, 9, 0, Math.PI * 2); ctx.stroke();
  } else if (kind === 'organic') {
    ctx.fillStyle = rgba(p.floorDetail || accent, 0.7);
    ctx.beginPath();
    ctx.moveTo(ox + 16, oy + 28);
    ctx.bezierCurveTo(ox + 20, oy + 12, ox + 36, oy + 14, ox + 40, oy + 30);
    ctx.bezierCurveTo(ox + 36, oy + 44, ox + 22, oy + 42, ox + 16, oy + 28);
    ctx.fill();
    prepStroke(ctx, DETAIL_WIDTH, INK);
    ctx.stroke();
  }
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

/**
 * Explicit drawer registry. Keys match Phaser texture keys.
 * Values: (ctx, meta) => void where meta may include frame, ox, oy, biome, etc.
 */
export const VECTOR_DRAWERS = {
  player_down: (ctx, { frame = 0, ox = 0, oy = 0 } = {}) => drawPlayer(ctx, 'down', frame, ox, oy),
  player_up: (ctx, { frame = 0, ox = 0, oy = 0 } = {}) => drawPlayer(ctx, 'up', frame, ox, oy),
  player_side: (ctx, { frame = 0, ox = 0, oy = 0 } = {}) => drawPlayer(ctx, 'side', frame, ox, oy),
  player_downed: (ctx, { ox = 0, oy = 0 } = {}) => drawPlayerDowned(ctx, ox, oy),
  e_aethelgard: (ctx, { ox = 0, oy = 0, w = 44, h = 44 } = {}) => drawAethelgard(ctx, ox, oy, w, h),
  e_observatory_archon: (ctx, { ox = 0, oy = 0, w = 44, h = 44 } = {}) => drawAethelgard(ctx, ox, oy, w, h),
};

/**
 * Paint a texture key into ctx. Uses explicit drawer when present, else stylized sprites.js fallback.
 * @returns {boolean} true if something was drawn
 */
export function drawTextureKey(ctx, key, opts = {}) {
  const drawer = VECTOR_DRAWERS[key];
  if (drawer) {
    drawer(ctx, opts);
    return true;
  }
  // Fallback via sprites rows if provided
  if (opts.rows) {
    paintStylizedPixels(ctx, opts.rows, opts.ox || 0, opts.oy || 0, opts.scale || ART_SCALE);
    return true;
  }
  return false;
}

/**
 * Compare two canvases roughly — used by tests to ensure Aethelgard ≠ Drill Colossus.
 * @param {HTMLCanvasElement|OffscreenCanvas} a
 * @param {HTMLCanvasElement|OffscreenCanvas} b
 */
export function canvasPixelDiffRatio(a, b) {
  const wa = a.width; const ha = a.height;
  if (wa !== b.width || ha !== b.height) return 1;
  const ca = a.getContext('2d').getImageData(0, 0, wa, ha).data;
  const cb = b.getContext('2d').getImageData(0, 0, wa, ha).data;
  let diff = 0;
  const step = 4 * 8; // sample every 8th pixel
  for (let i = 0; i < ca.length; i += step) {
    if (Math.abs(ca[i] - cb[i]) + Math.abs(ca[i + 1] - cb[i + 1]) + Math.abs(ca[i + 2] - cb[i + 2]) > 30) diff += 1;
  }
  return diff / (ca.length / step);
}

export { S, TILESET_COUNT, TILE_IDX, ART_SCALE };
