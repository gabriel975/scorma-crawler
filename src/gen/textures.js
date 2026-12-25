import { PALETTE } from './palette.js';
import { TILE, DEBUG } from '../config.js';
import * as S from './sprites.js';
import { Rng } from '../systems/rng.js';
import { BIOME_LIST, BIOMES } from '../data/biomes.js';
import { ITEMS, throwableDefs, throwFlightTexture } from '../data/items.js';
import { heldTextureFor } from '../entities/Avatar.js';

function normalize(rows, w, h) {
  const width = w || Math.max(...rows.map((r) => r.length));
  const height = h || rows.length;
  const out = [];
  for (let y = 0; y < height; y++) {
    const r = rows[y] || '';
    out.push(r.length >= width ? r.slice(0, width) : r.padEnd(width, '.'));
  }
  return out;
}

export function paint(ctx, rows, ox, oy, scale = 1) {
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const col = PALETTE[row[x]];
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect(ox + x * scale, oy + y * scale, scale, scale);
    }
  }
}

export function bakeSprite(scene, key, rows) {
  if (scene.textures.exists(key)) return scene.textures.get(key);
  const n = normalize(rows);
  const tex = scene.textures.createCanvas(key, n[0].length, n.length);
  paint(tex.getContext(), n, 0, 0);
  tex.refresh();
  return tex;
}

export function bakeSheet(scene, key, frames, fw, fh) {
  if (scene.textures.exists(key)) return scene.textures.get(key);
  const normalized = frames.map((f) => normalize(f, fw, fh));
  const tex = scene.textures.createCanvas(key, fw * frames.length, fh);
  const ctx = tex.getContext();
  normalized.forEach((rows, i) => paint(ctx, rows, i * fw, 0));
  tex.refresh();
  normalized.forEach((_, i) => tex.add(i, 0, i * fw, 0, fw, fh));
  return tex;
}

// Walk frame: lift the body one pixel and spread the legs.
function walkFrame(rows) {
  const n = normalize(rows);
  const w = n[0].length;
  const out = n.slice(1).concat(['.'.repeat(w)]);
  const h = out.length;
  for (let y = h - 4; y < h; y++) {
    out[y] = out[y].replace(/0(.)00(.)0/, '0$10..0$20').replace(/0(.)0(.)0/, (m, a, b) => `0${a}0.0${b}`);
  }
  return out;
}

function solid(scene, key, w, h, color) {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, w, h);
  const ctx = tex.getContext();
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);
  tex.refresh();
}

function radial(scene, key, size, inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, size, size);
  const ctx = tex.getContext();
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(0.55, inner.replace(/,1\)$/, ',0.8)'));
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  tex.refresh();
}

function ring(scene, key, size, color, width = 2) {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, size, size);
  const ctx = tex.getContext();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2 - width, 0, Math.PI * 2);
  ctx.stroke();
  tex.refresh();
}

export {
  TILE_IDX,
  TILESET_COUNT,
  WATER_FRAMES,
  MIASMA_FRAMES,
  SLAG_FRAMES,
  LAVA_FRAMES,
  VOID_FRAMES,
  ANIM_FRAME_SETS,
  SHADOW_TEX,
  GLOW_TEX,
} from './tileIndices.js';

import {
  TILE_IDX,
  TILESET_COUNT,
  SHADOW_TEX,
  GLOW_TEX,
} from './tileIndices.js';

/**
 * Hex color + optional alpha suffix helpers for canvas fills.
 * @param {string} hex
 * @param {string} [alphaHex]
 */
function withAlpha(hex, alphaHex = 'ff') {
  if (!hex) return `#000000${alphaHex}`;
  if (hex.length === 9) return hex;
  return `${hex}${alphaHex}`;
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} i
 * @param {object} p
 * @param {import('../systems/rng.js').Rng} rng
 * @param {string} biomeId
 */
function paintRockTop(ctx, i, p, rng, biomeId) {
  ctx.fillStyle = p.wallTop;
  ctx.fillRect(i * TILE, 0, TILE, TILE);
  // Subtle material grain — brick / root / sandstone by biome.
  if (biomeId === 'foundry' || biomeId === 'mines' || biomeId === 'training') {
    ctx.fillStyle = withAlpha(p.wall, '40');
    for (let row = 0; row < 4; row++) {
      const y = 2 + row * 4;
      ctx.fillRect(i * TILE + (row % 2) * 4, y, 7, 1);
      ctx.fillRect(i * TILE + 8 + (row % 2) * 3, y, 6, 1);
    }
  } else if (biomeId === 'conservatory' || biomeId === 'roots') {
    ctx.fillStyle = withAlpha(p.wallEdge, '55');
    for (let k = 0; k < 5; k++) {
      const x = rng.int(2, 12);
      ctx.fillRect(i * TILE + x, rng.int(1, 12), 1, rng.int(3, 6));
      ctx.fillRect(i * TILE + x + 1, rng.int(2, 10), 1, rng.int(2, 4));
    }
  } else if (biomeId === 'observatory') {
    // brass / panel rivets
    ctx.fillStyle = withAlpha(p.accent || p.wallEdge, '44');
    for (let k = 0; k < 8; k++) {
      ctx.fillRect(i * TILE + rng.int(1, 13), rng.int(1, 13), 2, 1);
    }
    ctx.fillStyle = withAlpha(p.wallEdge, '55');
    for (let k = 0; k < 4; k++) {
      ctx.fillRect(i * TILE + rng.int(2, 12), rng.int(2, 12), 1, 1);
    }
  } else {
    // catacombs / tombs: stone flecks
    ctx.fillStyle = withAlpha(p.wallEdge, '33');
    for (let k = 0; k < 10; k++) {
      ctx.fillRect(i * TILE + rng.int(0, 14), rng.int(0, 14), rng.int(1, 3), 1);
    }
  }
  ctx.fillStyle = withAlpha(p.wall, '55');
  for (let k = 0; k < 6; k++) {
    const x = rng.int(0, 13);
    const y = rng.int(0, 13);
    ctx.fillRect(i * TILE + x, y, rng.int(1, 3), 1);
    ctx.fillRect(i * TILE + x, y + 1, 1, rng.int(1, 2));
  }
  for (let k = 0; k < 3; k++) {
    ctx.fillStyle = withAlpha(p.wallEdge, '44');
    ctx.fillRect(i * TILE + rng.int(0, 15), rng.int(0, 15), 1, 1);
  }
}

/**
 * Taller bevelled 2.5D wall face: top cap + lit riser + bottom contact line.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} i
 * @param {object} p
 * @param {import('../systems/rng.js').Rng} rng
 * @param {string} biomeId
 */
function paintWallFace(ctx, i, p, rng, biomeId) {
  paintRockTop(ctx, i, p, rng, biomeId);
  // Cap stays on rows 0–3; face riser 4–14; contact shadow on 15.
  ctx.fillStyle = p.wall;
  ctx.fillRect(i * TILE, 4, TILE, 11);
  // Top highlight bevel
  ctx.fillStyle = withAlpha(p.wallEdge, 'cc');
  ctx.fillRect(i * TILE, 4, TILE, 1);
  ctx.fillStyle = withAlpha(p.wallEdge, '66');
  ctx.fillRect(i * TILE, 5, TILE, 1);
  // Material streaks on the face
  if (biomeId === 'foundry' || biomeId === 'mines' || biomeId === 'training') {
    ctx.fillStyle = withAlpha(p.wallTop, '66');
    for (let row = 0; row < 3; row++) {
      ctx.fillRect(i * TILE + 1, 7 + row * 3, 6, 1);
      ctx.fillRect(i * TILE + 9, 8 + row * 3, 5, 1);
    }
  } else if (biomeId === 'conservatory' || biomeId === 'roots') {
    ctx.fillStyle = withAlpha(p.accent, '55');
    for (let k = 0; k < 4; k++) {
      ctx.fillRect(i * TILE + rng.int(2, 12), rng.int(6, 13), 1, rng.int(2, 4));
    }
  } else if (biomeId === 'observatory') {
    ctx.fillStyle = withAlpha(p.accent || '#d8b25a', '66');
    for (let k = 0; k < 5; k++) {
      ctx.fillRect(i * TILE + rng.int(1, 13), rng.int(6, 13), rng.int(2, 3), 1);
    }
  } else {
    ctx.fillStyle = withAlpha(p.wallTop, '55');
    for (let k = 0; k < 5; k++) {
      ctx.fillRect(i * TILE + rng.int(1, 13), rng.int(6, 13), rng.int(2, 4), 1);
    }
  }
  // Bottom contact / undercut
  ctx.fillStyle = '#0e0c10';
  ctx.fillRect(i * TILE, 15, TILE, 1);
  ctx.fillStyle = withAlpha('#000000', '55');
  ctx.fillRect(i * TILE, 14, TILE, 1);
}

/**
 * Paint a liquid animation frame into tileset slot i.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} i
 * @param {string} base
 * @param {number} frame
 * @param {string} [sparkle]
 */
function paintLiquidFrame(ctx, i, base, frame, sparkle = '#ffffff22') {
  ctx.fillStyle = base;
  ctx.fillRect(i * TILE, 0, TILE, TILE);
  const offsets = [
    [[2, 3], [3, 3], [9, 8], [10, 8], [11, 8], [5, 12], [6, 12]],
    [[4, 2], [5, 2], [1, 9], [2, 9], [3, 9], [8, 13], [9, 13]],
    [[7, 4], [8, 4], [12, 7], [13, 7], [3, 11], [4, 11], [5, 11]],
    [[1, 5], [2, 5], [6, 6], [10, 10], [11, 10], [13, 3], [14, 3]],
  ];
  const pts = offsets[frame % offsets.length];
  ctx.fillStyle = sparkle;
  for (const [x, y] of pts) ctx.fillRect(i * TILE + x, y, 1, 1);
  // Soft ripple band
  ctx.fillStyle = withAlpha('#ffffff', '18');
  const bandY = 4 + ((frame * 3) % 8);
  ctx.fillRect(i * TILE + 1, bandY, 14, 1);
}

/**
 * Transparent decal tile — only motif pixels, no floor fill.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} i
 * @param {string} kind
 * @param {object} p
 */
function paintDecalTile(ctx, i, kind, p) {
  // Leave transparent; draw motif only.
  const ox = i * TILE;
  const accent = p.accent || '#c08a3a';
  const edge = p.wallEdge || '#8a8c90';
  if (kind === 'border') {
    ctx.fillStyle = withAlpha(accent, 'aa');
    ctx.fillRect(ox, 0, TILE, 1);
    ctx.fillRect(ox, 15, TILE, 1);
    ctx.fillRect(ox, 0, 1, TILE);
    ctx.fillRect(ox + 15, 0, 1, TILE);
  } else if (kind === 'corner') {
    ctx.fillStyle = withAlpha(accent, 'cc');
    ctx.fillRect(ox, 0, 4, 1);
    ctx.fillRect(ox, 0, 1, 4);
    ctx.fillRect(ox + 12, 15, 4, 1);
    ctx.fillRect(ox + 15, 12, 1, 4);
  } else if (kind === 'motif_a') {
    ctx.fillStyle = withAlpha(edge, '88');
    ctx.fillRect(ox + 3, 3, 10, 1);
    ctx.fillRect(ox + 3, 12, 10, 1);
    ctx.fillRect(ox + 3, 3, 1, 10);
    ctx.fillRect(ox + 12, 3, 1, 10);
    ctx.fillStyle = withAlpha(accent, '66');
    ctx.fillRect(ox + 7, 7, 2, 2);
  } else if (kind === 'motif_b') {
    ctx.fillStyle = withAlpha(accent, '77');
    [[4, 4], [11, 4], [4, 11], [11, 11], [7, 7], [8, 7], [7, 8], [8, 8]].forEach(([x, y]) => {
      ctx.fillRect(ox + x, y, 1, 1);
    });
  } else if (kind === 'hazard') {
    ctx.fillStyle = withAlpha('#d4a02a', '99');
    for (let y = 0; y < TILE; y++) {
      for (let x = 0; x < TILE; x++) {
        if (((x + y) % 4) < 2) ctx.fillRect(ox + x, y, 1, 1);
      }
    }
  } else if (kind === 'grate') {
    ctx.fillStyle = withAlpha('#2a2c30', 'aa');
    for (let x = 2; x < 14; x += 3) ctx.fillRect(ox + x, 2, 1, 12);
    for (let y = 2; y < 14; y += 3) ctx.fillRect(ox + 2, y, 12, 1);
  } else if (kind === 'rune') {
    ctx.fillStyle = withAlpha(accent, 'bb');
    [[7, 2], [8, 2], [6, 4], [9, 4], [5, 6], [10, 6], [4, 8], [11, 8], [6, 10], [9, 10], [7, 12], [8, 12]].forEach(([x, y]) => {
      ctx.fillRect(ox + x, y, 1, 1);
    });
    ctx.fillStyle = withAlpha('#f0e6ff', '66');
    ctx.fillRect(ox + 7, 7, 2, 2);
  } else if (kind === 'gold') {
    ctx.fillStyle = withAlpha('#d4a05a', 'bb');
    ctx.fillRect(ox + 1, 1, 14, 1);
    ctx.fillRect(ox + 1, 14, 14, 1);
    ctx.fillRect(ox + 1, 1, 1, 14);
    ctx.fillRect(ox + 14, 1, 1, 14);
    ctx.fillStyle = withAlpha('#ffe08a', '88');
    ctx.fillRect(ox + 6, 6, 4, 4);
  } else if (kind === 'ring') {
    ctx.strokeStyle = withAlpha(accent, 'cc');
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(ox + 8, 8, 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(ox + 8, 8, 3, 0, Math.PI * 2);
    ctx.stroke();
  } else if (kind === 'organic') {
    ctx.fillStyle = withAlpha(p.floorDetail || accent, '99');
    [[3, 5], [4, 4], [5, 3], [6, 4], [7, 5], [8, 6], [9, 7], [10, 8], [11, 9], [5, 8], [6, 9], [7, 10]].forEach(([x, y]) => {
      ctx.fillRect(ox + x, y, 1, 1);
    });
  }
}

function bakeTileset(scene, biome) {
  const key = `tiles_${biome.id}`;
  if (scene.textures.exists(key)) return;
  const p = biome.palette;
  const count = TILESET_COUNT;
  const tex = scene.textures.createCanvas(key, TILE * count, TILE);
  const ctx = tex.getContext();
  const rng = new Rng(1234);
  const fill = (i, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(i * TILE, 0, TILE, TILE);
  };
  const px = (i, x, y, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(i * TILE + x, y, 1, 1);
  };
  // floors
  for (let i = 0; i < 4; i++) {
    fill(i, p.floor[i]);
    for (let k = 0; k < 6; k++) px(i, rng.int(0, 15), rng.int(0, 15), rng.chance(0.5) ? p.floor[(i + 1) % 4] : p.floor[(i + 2) % 4]);
    if (i > 0) for (let k = 0; k < 2; k++) px(i, rng.int(0, 15), rng.int(0, 15), p.floorDetail);
  }
  paintRockTop(ctx, 4, p, rng, biome.id);
  paintWallFace(ctx, 5, p, rng, biome.id);
  // wall edge left / right (vertical highlight on rock top)
  paintRockTop(ctx, 6, p, rng, biome.id);
  ctx.fillStyle = withAlpha(p.wallEdge, 'aa');
  ctx.fillRect(6 * TILE + 15, 0, 1, TILE);
  ctx.fillStyle = withAlpha(p.wall, '88');
  ctx.fillRect(6 * TILE + 14, 4, 1, 11);
  paintRockTop(ctx, 7, p, rng, biome.id);
  ctx.fillStyle = withAlpha(p.wallEdge, 'aa');
  ctx.fillRect(7 * TILE, 0, 1, TILE);
  ctx.fillStyle = withAlpha(p.wall, '88');
  ctx.fillRect(7 * TILE + 1, 4, 1, 11);
  // floor details
  fill(8, p.floor[0]);
  ctx.fillStyle = p.floorDetail;
  [[3, 4], [4, 4], [5, 5], [10, 9], [11, 10], [12, 10], [6, 12]].forEach(([x, y]) => ctx.fillRect(8 * TILE + x, y, 1, 1));
  fill(9, p.floor[1]);
  ctx.fillStyle = p.wallTop;
  [[2, 3], [3, 4], [4, 5], [5, 5], [6, 6], [7, 7], [8, 7], [9, 8], [10, 9]].forEach(([x, y]) => ctx.fillRect(9 * TILE + x, y, 1, 1));
  // water + anim frames
  paintLiquidFrame(ctx, TILE_IDX.WATER, p.water, 0);
  paintLiquidFrame(ctx, TILE_IDX.WATER_1, p.water, 1);
  paintLiquidFrame(ctx, TILE_IDX.WATER_2, p.water, 2);
  paintLiquidFrame(ctx, TILE_IDX.WATER_3, p.water, 3);
  // cracked wall (face style + fracture)
  paintWallFace(ctx, 11, p, rng, biome.id);
  ctx.fillStyle = '#0e0c10';
  [[7, 2], [8, 3], [7, 4], [8, 5], [9, 6], [8, 7], [7, 8], [8, 9], [9, 10], [8, 11], [7, 12], [8, 13], [9, 14], [4, 9], [5, 9], [6, 9], [11, 7], [12, 7]].forEach(([x, y]) => ctx.fillRect(11 * TILE + x, y, 1, 1));
  ctx.fillStyle = withAlpha(p.accent, '88');
  [[8, 8], [8, 10]].forEach(([x, y]) => ctx.fillRect(11 * TILE + x, y, 1, 1));
  // rubble
  fill(12, p.floor[2]);
  ctx.fillStyle = p.wall;
  [[2, 2], [3, 2], [6, 5], [7, 5], [8, 5], [11, 3], [4, 10], [5, 10], [9, 12], [10, 12], [12, 9], [13, 10]].forEach(([x, y]) => ctx.fillRect(12 * TILE + x, y, 1, 1));
  // vault floor
  fill(13, '#2a2634');
  ctx.strokeStyle = '#4a4660';
  ctx.strokeRect(13 * TILE + 0.5, 0.5, 7, 7);
  ctx.strokeRect(13 * TILE + 8.5, 8.5, 7, 7);
  ctx.fillStyle = '#6a6080';
  ctx.fillRect(13 * TILE + 3, 3, 2, 2);
  ctx.fillRect(13 * TILE + 11, 11, 2, 2);
  // fog
  fill(14, '#000000');
  // entry pad
  fill(15, p.floor[0]);
  ctx.strokeStyle = p.accent;
  ctx.strokeRect(15 * TILE + 1.5, 1.5, 13, 13);
  // miasma liquid frames
  const miasma = p.miasma || '#7a4ac0';
  paintLiquidFrame(ctx, TILE_IDX.MIASMA_0, miasma, 0, '#e0c0ff33');
  paintLiquidFrame(ctx, TILE_IDX.MIASMA_1, miasma, 1, '#e0c0ff33');
  paintLiquidFrame(ctx, TILE_IDX.MIASMA_2, miasma, 2, '#e0c0ff33');
  paintLiquidFrame(ctx, TILE_IDX.MIASMA_3, miasma, 3, '#e0c0ff33');
  // Biome liquid hooks (slag / lava / void) — prefer palette accents.
  const slag = p.slag || p.miasma || '#c2410c';
  const lava = p.lava || '#ff4d1a';
  const voidC = p.void || p.miasma || '#6a3cff';
  paintLiquidFrame(ctx, TILE_IDX.SLAG_0, '#3a3428', 0, withAlpha(slag, '33'));
  paintLiquidFrame(ctx, TILE_IDX.SLAG_1, '#3a3428', 1, withAlpha(slag, '33'));
  paintLiquidFrame(ctx, TILE_IDX.LAVA_0, '#5a1810', 0, withAlpha(lava, '33'));
  paintLiquidFrame(ctx, TILE_IDX.LAVA_1, '#5a1810', 1, withAlpha(lava, '33'));
  paintLiquidFrame(ctx, TILE_IDX.VOID_0, '#12101a', 0, withAlpha(voidC, '33'));
  paintLiquidFrame(ctx, TILE_IDX.VOID_1, '#12101a', 1, withAlpha(voidC, '33'));
  // decal motifs (transparent bg)
  paintDecalTile(ctx, TILE_IDX.DECAL_BORDER, 'border', p);
  paintDecalTile(ctx, TILE_IDX.DECAL_CORNER, 'corner', p);
  paintDecalTile(ctx, TILE_IDX.DECAL_MOTIF_A, 'motif_a', p);
  paintDecalTile(ctx, TILE_IDX.DECAL_MOTIF_B, 'motif_b', p);
  paintDecalTile(ctx, TILE_IDX.DECAL_HAZARD, 'hazard', p);
  paintDecalTile(ctx, TILE_IDX.DECAL_GRATE, 'grate', p);
  paintDecalTile(ctx, TILE_IDX.DECAL_RUNE, 'rune', p);
  paintDecalTile(ctx, TILE_IDX.DECAL_GOLD, 'gold', p);
  paintDecalTile(ctx, TILE_IDX.DECAL_RING, 'ring', p);
  paintDecalTile(ctx, TILE_IDX.DECAL_ORGANIC, 'organic', p);
  tex.refresh();
}

/**
 * Soft contact-shadow strips + additive glow disc — baked once, reused every raid.
 * @param {Phaser.Scene} scene
 */
function bakeShadowAndGlowTextures(scene) {
  if (!scene.textures.exists(SHADOW_TEX.south)) {
    const tex = scene.textures.createCanvas(SHADOW_TEX.south, TILE, 8);
    const ctx = tex.getContext();
    const g = ctx.createLinearGradient(0, 0, 0, 8);
    g.addColorStop(0, 'rgba(0,0,0,0.45)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, TILE, 8);
    tex.refresh();
  }
  if (!scene.textures.exists(SHADOW_TEX.east)) {
    const tex = scene.textures.createCanvas(SHADOW_TEX.east, 8, TILE);
    const ctx = tex.getContext();
    const g = ctx.createLinearGradient(0, 0, 8, 0);
    g.addColorStop(0, 'rgba(0,0,0,0.4)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 8, TILE);
    tex.refresh();
  }
  if (!scene.textures.exists(SHADOW_TEX.corner)) {
    const tex = scene.textures.createCanvas(SHADOW_TEX.corner, 10, 10);
    const ctx = tex.getContext();
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 10);
    g.addColorStop(0, 'rgba(0,0,0,0.4)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 10, 10);
    tex.refresh();
  }
  if (!scene.textures.exists(SHADOW_TEX.prop)) {
    const tex = scene.textures.createCanvas(SHADOW_TEX.prop, 20, 10);
    const ctx = tex.getContext();
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(10, 5, 9, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    tex.refresh();
  }
  if (!scene.textures.exists(GLOW_TEX)) {
    const size = 48;
    const tex = scene.textures.createCanvas(GLOW_TEX, size, size);
    const ctx = tex.getContext();
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,220,140,0.55)');
    g.addColorStop(0.45, 'rgba(255,180,80,0.22)');
    g.addColorStop(1, 'rgba(255,160,40,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    tex.refresh();
  }
}

export function bakeAllTextures(scene) {
  // Player: down/up/side with 2-frame walk
  for (const dir of ['down', 'up', 'side']) {
    const base = normalize(S.PLAYER[dir]);
    bakeSheet(scene, `player_${dir}`, [base, walkFrame(base)], 16, 16);
  }
  bakeSprite(scene, 'player_downed', S.PLAYER_DOWNED);

  const walkers = { zombie: S.ZOMBIE, skeleton_archer: S.SKELETON, cult_gunner: S.CULT_GUNNER, cult_caster: S.CULT_CASTER, hound: S.HOUND, crawler: S.CRAWLER };
  for (const [k, rows] of Object.entries(walkers)) {
    const n = normalize(rows);
    bakeSheet(scene, `e_${k}`, [n, walkFrame(n)], n[0].length, n.length);
  }
  const wn = normalize(S.WRAITH);
  bakeSheet(scene, 'e_wraith', [wn, wn.slice(1).concat(['.'.repeat(16)])], 16, 16);
  const dn = normalize(S.DRONE);
  bakeSheet(scene, 'e_drone', [dn, dn.map((r) => r.replace(/u/g, 'w'))], 12, 12);
  bakeSprite(scene, 'e_turret', S.TURRET);
  bakeSprite(scene, 'e_target_dummy', S.TURRET);
  const gn = normalize(S.GOLEM);
  bakeSheet(scene, 'e_golem', [gn, walkFrame(gn)], gn[0].length, gn.length);
  const sn = normalize(S.SWARM);
  bakeSheet(scene, 'e_swarm', [sn, sn.slice(1).concat(['.'.repeat(12)])], 12, 12);

  // Bespoke biome elites (2-frame walk sheets matching existing enemy sprites)
  const eliteSprites = {
    foreman_mech: [
      '......0000000000......',
      '.....0tttttttttt0.....',
      '....0ttmmmmmmmmtt0....',
      '....0tm0mmmmmm0mt0....',
      '....0tmmkkkkkkmmt0....',
      '....0ttvvvvvvvvtt0....',
      '..0000vvvvvvvvvv0000..',
      '.0uuu0vv0mmmm0vv0ttt0.',
      '.0u0u0vvmllllmvv0t0t0.',
      '.0uuu0vv0mmmm0vv0ttt0.',
      '.0vvv0vvvvvvvvvv0vvv0.',
      '.0vuv0vvvuuuuuvv0vuv0.',
      '.0vvv0vvvvvvvvvv0vvv0.',
      '..000.0vvvvvvvv0.000..',
      '......0vvv00vvv0......',
      '......0svv0.0vvs0.....',
      '.....0ssvv0.0vvss0....',
      '.....0ssvv0.0vvss0....',
      '.....0tttt0.0tttt0....',
      '.....000000.000000....',
      '......................',
      '......................',
    ],
    sporeweaver: [
      '.....00000000.....',
      '...00oooooooo00...',
      '..0oopppoopppoo0..',
      '.0oopiipoopiipoo0.',
      '.0ooopppoopppooo0.',
      '.0oooooooooooooo0.',
      '..00gggggggggg00..',
      '...0gghhhhhhgg0...',
      '..00gh0iiii0hg00..',
      '.0gg0ghhhhhhg0gg0.',
      '.0gh0gghiiigg0hg0.',
      '.00g.0gghhgg0.g00.',
      '..0..0g0gg0g0..0..',
      '.....0g0000g0.....',
      '....0gg0..0gg0....',
      '....0h0....0h0....',
      '....00......00....',
      '..................',
    ],
    dread_knight: [
      '...00..........00...',
      '..0ww0.000000.0ww0..',
      '...0w00vvvvvv00w0...',
      '....00vv1111vv00....',
      '....0vv1zzzz1vv0....',
      '....0vv1z00z1vv0....',
      '.....0vvvvvvvv0.....',
      '..0000vvv00vvv0000..',
      '.0vvv0vvoooovv0vvv0.',
      '.0vuv0vvopppvv0vuv0.',
      '.0vvv0vvoooovv0vvv0.',
      '.0w0v0vvvvvvvv0v0w0.',
      '.0w0..0vvvvvv0..00..',
      '.0w0..0vv00vv0......',
      '.0w0..0vv0.0vv0.....',
      '.0w0..0uu0.0uu0.....',
      '.00...0vv0.0vv0.....',
      '......0000.0000.....',
      '....................',
      '....................',
    ],
    rift_sentinel: [
      '......00000000......',
      '.....0uuuuuuuu0.....',
      '....0uuvvvvvvuu0....',
      '....0uvv1111vvu0....',
      '....0uvv1pp1vvu0....',
      '....0uuvvvvvvuu0....',
      '..0000vvvvvvvv0000..',
      '.0ttt0vv0mmmm0vv0tt0',
      '.0t0t0vvmpppmvv0t0t0',
      '.0ttt0vv0mmmm0vv0tt0',
      '.0vvv0vvvvvvvv0vvv0.',
      '.0vpv0vvvuuuuvv0vpv0',
      '.0vvv0vvvvvvvv0vvv0.',
      '..000.0vvvvvv0.000..',
      '......0vvv00vvv0....',
      '......0pvv0.0vvp0...',
      '.....0ppvv0.0vvpp0..',
      '.....0tttt0.0tttt0..',
      '.....000000.000000..',
      '....................',
    ],
  };
  for (const [k, rows] of Object.entries(eliteSprites)) {
    const en = normalize(rows);
    bakeSheet(scene, `e_${k}`, [en, walkFrame(en)], en[0].length, en.length);
  }

  bakeSprite(scene, 'e_drill_colossus', S.DRILL_COLOSSUS);
  bakeSprite(scene, 'e_rootmother', S.ROOTMOTHER);
  bakeSprite(scene, 'e_tomb_lich', S.TOMB_LICH);
  // Observatory Archon placeholder reuses drill colossus silhouette until PR4 art.
  bakeSprite(scene, 'e_aethelgard', S.DRILL_COLOSSUS);
  bakeSprite(scene, 'e_observatory_archon', S.DRILL_COLOSSUS);

  // Projectiles
  bakeSprite(scene, 'bullet', S.BULLET);
  bakeSprite(scene, 'pellet', S.PELLET);
  bakeSprite(scene, 'arrow', S.ARROW);
  bakeSprite(scene, 'laser', S.LASER);
  bakeSprite(scene, 'voidbolt', S.VOIDBOLT);
  bakeSprite(scene, 'fireball', S.FIREBALL);
  bakeSprite(scene, 'iceshard', S.ICESHARD);
  bakeSprite(scene, 'grenade', S.GRENADE);
  bakeSheet(scene, 'burn', S.BURN, 4, 4);

  // Throwable flight sprites: standalone textures keyed by item icon (same art as inventory/loot).
  // Required so RaidScene.throwItem can `add.image(..., 'c_stun')` without hitting Phaser __MISSING
  // (icon frames live in the 'icons' sheet and are not valid standalone texture keys).
  for (const d of throwableDefs()) {
    const key = throwFlightTexture(d.use.throw);
    if (key && S.ICONS[key]) bakeSprite(scene, key, S.ICONS[key]);
  }

  // Props
  const props = {
    crate: S.CRATE, barrel: S.BARREL, bones: S.BONES, mushroom: S.MUSHROOM, glowshroom: S.GLOWSHROOM, urn: S.URN, pillar: S.PILLAR,
    candles: S.CANDLES, sarcophagus: S.SARCOPHAGUS, minecart: S.MINECART, scrap: S.SCRAP, root: S.ROOT, pod: S.POD, lamp_post: S.LAMP_POST, rail: S.RAIL,
    generator: S.GENERATOR, lift: S.LIFT, hatch: S.HATCH, gate: S.GATE, vault_door: S.VAULT_DOOR, stone_wall: S.STONE_WALL, trap: S.TRAP, flare: S.FLARE,
    thorn_zone: S.THORN_ZONE, lorepage: S.LOREPAGE, key_item: S.KEY_ITEM, credit_icon: S.CREDIT_ICON, pickup_bag: S.PICKUP_BAG, cracked_wall: S.CRACKED_WALL,
    cont_ammo: S.CONT_AMMO, cont_main_small: S.CONT_MAIN_SMALL, cont_main_big: S.CONT_MAIN_BIG,
    cont_breach: S.CONT_BREACH, cont_vault: S.CONT_VAULT, cont_weapon: S.CONT_WEAPON, jammed_door: S.JAMMED_DOOR,
    seed_pod: S.SEED_POD, power_switch_off: S.POWER_SWITCH_OFF, power_switch_on: S.POWER_SWITCH_ON,
    heart_tree: S.HEART_TREE, heart_tree_bloom: S.HEART_TREE_BLOOM,
    seal_plate: S.SEAL_PLATE, seal_plate_lit: S.SEAL_PLATE_LIT, plaque: S.PLAQUE,
    offering_altar: S.OFFERING_ALTAR, waypoint: S.WAYPOINT, ore_elevator: S.ORE_ELEVATOR,
  };
  for (const [k, rows] of Object.entries(props)) bakeSprite(scene, k, rows);
  bakeSheet(scene, 'chest', [S.CHEST_CLOSED, S.CHEST_OPEN, S.CHEST_LOCKED], 16, 16);
  bakeSheet(scene, 'portal', S.PORTAL_FRAMES, 24, 24);
  bakeSheet(scene, 'cont_glint', S.CONT_GLINT, 16, 16);

  // Held weapons
  for (const [k, rows] of Object.entries(S.HELD)) bakeSprite(scene, `held_${k}`, rows);
  for (const [k, rows] of Object.entries(S.ICONS)) bakeSprite(scene, `icon_${k}`, rows);

  // Icons as a sheet for in-world pickups
  const iconKeys = Object.keys(S.ICONS);
  bakeSheet(scene, 'icons', iconKeys.map((k) => S.ICONS[k]), 12, 12);
  const iconIndex = Object.fromEntries(iconKeys.map((k, i) => [k, i]));
  scene.registry.set('iconIndex', iconIndex);

  // Guard: every ITEMS icon / held sprite / throwable flight texture must resolve
  // to a baked texture (never Phaser __MISSING).
  const missing = [];
  for (const d of Object.values(ITEMS)) {
    if (d.icon && iconIndex[d.icon] == null) missing.push(`icon:${d.id}->${d.icon}`);
    const held = heldTextureFor({ id: d.id }, ITEMS);
    if (held && !scene.textures.exists(held)) missing.push(`held:${d.id}->${held}`);
  }
  for (const d of throwableDefs()) {
    const flight = throwFlightTexture(d.use.throw);
    if (!flight) missing.push(`throw:${d.id}->(no flight key)`);
    else if (!scene.textures.exists(flight)) missing.push(`throw:${d.id}->${flight}`);
  }
  if (missing.length) {
    const msg = `[textures] missing art for ${missing.length} item key(s): ${missing.slice(0, 12).join(', ')}${missing.length > 12 ? '…' : ''}`;
    console.error(msg);
    if (DEBUG) throw new Error(msg);
  }

  // Utility textures
  solid(scene, 'px', 1, 1, '#ffffff');
  solid(scene, 'px4', 4, 4, '#ffffff');
  radial(scene, 'light', 128);
  radial(scene, 'light_soft', 64);
  ring(scene, 'ring', 64, '#ffffff', 2);
  const shadowTex = scene.textures.createCanvas('shadow', 16, 6);
  const sctx = shadowTex.getContext();
  sctx.fillStyle = 'rgba(0,0,0,0.4)';
  sctx.beginPath();
  sctx.ellipse(8, 3, 7, 2.5, 0, 0, Math.PI * 2);
  sctx.fill();
  shadowTex.refresh();

  for (const b of BIOME_LIST) bakeTileset(scene, b);
  // Training reuses mines tiles at runtime; bake its own sheet so TILESET_COUNT stays consistent.
  if (BIOMES.training) bakeTileset(scene, BIOMES.training);
  bakeShadowAndGlowTextures(scene);

  // Animations
  const anim = (key, tex, frames, rate, repeat = -1) => {
    if (scene.anims.exists(key)) return;
    scene.anims.create({ key, frames: scene.anims.generateFrameNumbers(tex, { start: 0, end: frames - 1 }), frameRate: rate, repeat });
  };
  anim('portal_spin', 'portal', 3, 8);
  anim('burn_anim', 'burn', 3, 10);
  anim('cont_glint', 'cont_glint', 3, 6);
}

// ---------- DOM icons (data URLs) ----------
const iconCache = new Map();
export function iconUrl(key, scale = 3) {
  const ck = key + ':' + scale;
  if (iconCache.has(ck)) return iconCache.get(ck);
  if (!S.ICONS[key]) console.warn(`[textures] missing icon key "${key}", falling back to mt_scrap`);
  const rows = S.ICONS[key] || S.ICONS.mt_scrap;
  const n = normalize(rows);
  const c = document.createElement('canvas');
  c.width = n[0].length * scale;
  c.height = n.length * scale;
  paint(c.getContext('2d'), n, 0, 0, scale);
  const url = c.toDataURL();
  iconCache.set(ck, url);
  return url;
}

export function spriteUrl(rows, scale = 3) {
  const n = normalize(rows);
  const c = document.createElement('canvas');
  c.width = n[0].length * scale;
  c.height = n.length * scale;
  paint(c.getContext('2d'), n, 0, 0, scale);
  return c.toDataURL();
}

export const ENEMY_SPRITES = {
  zombie: S.ZOMBIE, skeleton_archer: S.SKELETON, wraith: S.WRAITH, drone: S.DRONE, turret: S.TURRET, golem: S.GOLEM,
  crawler: S.CRAWLER, hound: S.HOUND, swarm: S.SWARM, cult_gunner: S.CULT_GUNNER, cult_caster: S.CULT_CASTER,
  target_dummy: S.TURRET,
  drill_colossus: S.DRILL_COLOSSUS, rootmother: S.ROOTMOTHER, tomb_lich: S.TOMB_LICH,
};
