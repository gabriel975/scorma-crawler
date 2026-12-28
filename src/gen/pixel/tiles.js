// @ts-check
/**
 * World tiles — v3.0.0 originals scaled to DETAIL_SCALE (2×), plus light wall grain.
 * Floors stay sparse/low-contrast (no hard grid). Walls/props keep a bit more detail.
 */
import { TILE, ART_SCALE } from '../../config.js';
import { DETAIL_SCALE } from './paint.js';

/**
 * @param {string} hex
 * @param {string} [alphaHex]
 */
export function withAlpha(hex, alphaHex = 'ff') {
  if (!hex) return `#000000${alphaHex}`;
  if (hex.length === 9) return hex;
  return `${hex}${alphaHex}`;
}

/** Logical detail units per tile (2× original 16). */
const D = 32;
/** Scale factor from v3.0.0 16×16 coords → detail units. */
const S = 2;

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} i
 * @param {number} x
 * @param {number} y
 * @param {string} color
 */
function dpx(ctx, i, x, y, color) {
  ctx.fillStyle = color;
  ctx.fillRect(i * TILE * ART_SCALE + x * DETAIL_SCALE, y * DETAIL_SCALE, DETAIL_SCALE, DETAIL_SCALE);
}

function dfill(ctx, i, color) {
  ctx.fillStyle = color;
  ctx.fillRect(i * TILE * ART_SCALE, 0, TILE * ART_SCALE, TILE * ART_SCALE);
}

function drect(ctx, i, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(
    i * TILE * ART_SCALE + x * DETAIL_SCALE,
    y * DETAIL_SCALE,
    w * DETAIL_SCALE,
    h * DETAIL_SCALE,
  );
}

/** Map a v3.0.0 16-space rect into detail space. */
function orect(ctx, i, x, y, w, h, color) {
  drect(ctx, i, x * S, y * S, w * S, h * S, color);
}

function opx(ctx, i, x, y, color) {
  dpx(ctx, i, x * S, y * S, color);
}

/**
 * v3.0.0 rock top + a little extra grain (still soft).
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} i
 * @param {object} p
 * @param {import('../../systems/rng.js').Rng} rng
 * @param {string} biomeId
 */
export function paintRockTop(ctx, i, p, rng, biomeId) {
  dfill(ctx, i, p.wallTop);
  if (biomeId === 'foundry' || biomeId === 'mines' || biomeId === 'training') {
    for (let row = 0; row < 4; row++) {
      const y = 2 + row * 4;
      orect(ctx, i, (row % 2) * 4, y, 7, 1, withAlpha(p.wall, '40'));
      orect(ctx, i, 8 + (row % 2) * 3, y, 6, 1, withAlpha(p.wall, '40'));
    }
  } else if (biomeId === 'conservatory' || biomeId === 'roots') {
    for (let k = 0; k < 5; k++) {
      const x = rng.int(2, 12);
      orect(ctx, i, x, rng.int(1, 12), 1, rng.int(3, 6), withAlpha(p.wallEdge, '55'));
      orect(ctx, i, x + 1, rng.int(2, 10), 1, rng.int(2, 4), withAlpha(p.wallEdge, '55'));
    }
  } else if (biomeId === 'observatory') {
    for (let k = 0; k < 8; k++) {
      orect(ctx, i, rng.int(1, 13), rng.int(1, 13), 2, 1, withAlpha(p.accent || p.wallEdge, '44'));
    }
    for (let k = 0; k < 4; k++) {
      opx(ctx, i, rng.int(2, 12), rng.int(2, 12), withAlpha(p.wallEdge, '55'));
    }
  } else {
    for (let k = 0; k < 10; k++) {
      orect(ctx, i, rng.int(0, 14), rng.int(0, 14), rng.int(1, 3), 1, withAlpha(p.wallEdge, '33'));
    }
  }
  for (let k = 0; k < 6; k++) {
    const x = rng.int(0, 13);
    const y = rng.int(0, 13);
    orect(ctx, i, x, y, rng.int(1, 3), 1, withAlpha(p.wall, '55'));
    orect(ctx, i, x, y + 1, 1, rng.int(1, 2), withAlpha(p.wall, '55'));
  }
  // Small extra grit (higher-quality walls without a grid).
  for (let k = 0; k < 4; k++) {
    opx(ctx, i, rng.int(0, 15), rng.int(0, 15), withAlpha(p.wallEdge, '44'));
  }
}

/**
 * v3.0.0 bevelled wall face + light material streaks.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} i
 * @param {object} p
 * @param {import('../../systems/rng.js').Rng} rng
 * @param {string} biomeId
 */
export function paintWallFace(ctx, i, p, rng, biomeId) {
  paintRockTop(ctx, i, p, rng, biomeId);
  orect(ctx, i, 0, 4, 16, 11, p.wall);
  orect(ctx, i, 0, 4, 16, 1, withAlpha(p.wallEdge, 'cc'));
  orect(ctx, i, 0, 5, 16, 1, withAlpha(p.wallEdge, '66'));
  if (biomeId === 'foundry' || biomeId === 'mines' || biomeId === 'training') {
    for (let row = 0; row < 3; row++) {
      orect(ctx, i, 1, 7 + row * 3, 6, 1, withAlpha(p.wallTop, '66'));
      orect(ctx, i, 9, 8 + row * 3, 5, 1, withAlpha(p.wallTop, '66'));
    }
  } else if (biomeId === 'conservatory' || biomeId === 'roots') {
    for (let k = 0; k < 4; k++) {
      orect(ctx, i, rng.int(2, 12), rng.int(6, 13), 1, rng.int(2, 4), withAlpha(p.accent, '55'));
    }
  } else if (biomeId === 'observatory') {
    for (let k = 0; k < 5; k++) {
      orect(ctx, i, rng.int(1, 13), rng.int(6, 13), rng.int(2, 3), 1, withAlpha(p.accent || '#d8b25a', '66'));
    }
  } else {
    for (let k = 0; k < 5; k++) {
      orect(ctx, i, rng.int(1, 13), rng.int(6, 13), rng.int(2, 4), 1, withAlpha(p.wallTop, '55'));
    }
  }
  orect(ctx, i, 0, 15, 16, 1, '#0e0c10');
  orect(ctx, i, 0, 14, 16, 1, withAlpha('#000000', '55'));
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} i
 * @param {string} base
 * @param {number} frame
 * @param {string} [sparkle]
 */
/** Molten slag: hot orange flow, irregular crust, bright cracks, and bubbles. */
export function paintSlagFrame(ctx, i, frame) {
  dfill(ctx, i, frame ? '#f06a14' : '#e24e0c');
  const flow = frame ? '#ffb024' : '#ff8c1a';
  const hot = frame ? '#ffe27a' : '#ffd24a';
  for (let y = 0; y < 32; y++) {
    const wave = Math.round(5 * Math.sin((y + frame * 5) * 0.31) + 2 * Math.sin(y * 0.19 + frame * 1.7));
    const x0 = ((wave % 32) + 32) % 32;
    drect(ctx, i, x0, y, 10, 1, flow);
    if (x0 > 21) drect(ctx, i, 0, y, x0 - 21, 1, flow);
    if ((y + frame * 2) % 5 === 0) drect(ctx, i, (x0 + 11) % 26, y, 6, 1, hot);
  }
  const plates = frame
    ? [[1, 3, 8, 5], [19, 2, 9, 4], [7, 16, 10, 5], [22, 20, 8, 6], [2, 25, 7, 4]]
    : [[3, 1, 7, 4], [17, 5, 10, 5], [1, 14, 8, 6], [15, 19, 9, 4], [24, 11, 6, 5], [6, 26, 8, 3]];
  for (const [x, y, w, h] of plates) drect(ctx, i, x, y, w, h, frame ? '#3a1608' : '#2c1006');
  drect(ctx, i, frame ? 10 : 6, frame ? 10 : 8, 7, 1, '#fff1a8');
  drect(ctx, i, frame ? 18 : 21, frame ? 22 : 15, 1, 6, '#ffe27a');
  drect(ctx, i, frame ? 12 : 8, frame ? 11 : 9, 3, 2, hot);
  drect(ctx, i, frame ? 20 : 23, frame ? 23 : 14, 2, 2, '#fff6c4');
}

export function paintLiquidFrame(ctx, i, base, frame, sparkle = '#ffffff22') {
  dfill(ctx, i, base);
  const offsets = [
    [[2, 3], [3, 3], [9, 8], [10, 8], [11, 8], [5, 12], [6, 12]],
    [[4, 2], [5, 2], [1, 9], [2, 9], [3, 9], [8, 13], [9, 13]],
    [[7, 4], [8, 4], [12, 7], [13, 7], [3, 11], [4, 11], [5, 11]],
    [[1, 5], [2, 5], [6, 6], [10, 10], [11, 10], [13, 3], [14, 3]],
  ];
  const pts = offsets[frame % offsets.length];
  for (const [x, y] of pts) opx(ctx, i, x, y, sparkle);
  const bandY = 4 + ((frame * 3) % 8);
  orect(ctx, i, 1, bandY, 14, 1, withAlpha('#ffffff', '18'));
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} i
 * @param {string} kind
 * @param {object} p
 */
export function paintDecalTile(ctx, i, kind, p) {
  const accent = p.accent || '#c08a3a';
  const edge = p.wallEdge || '#8a8c90';
  if (kind === 'border') {
    orect(ctx, i, 0, 0, 16, 1, withAlpha(accent, 'aa'));
    orect(ctx, i, 0, 15, 16, 1, withAlpha(accent, 'aa'));
    orect(ctx, i, 0, 0, 1, 16, withAlpha(accent, 'aa'));
    orect(ctx, i, 15, 0, 1, 16, withAlpha(accent, 'aa'));
  } else if (kind === 'corner') {
    orect(ctx, i, 0, 0, 4, 1, withAlpha(accent, 'cc'));
    orect(ctx, i, 0, 0, 1, 4, withAlpha(accent, 'cc'));
    orect(ctx, i, 12, 15, 4, 1, withAlpha(accent, 'cc'));
    orect(ctx, i, 15, 12, 1, 4, withAlpha(accent, 'cc'));
  } else if (kind === 'motif_a') {
    orect(ctx, i, 3, 3, 10, 1, withAlpha(edge, '88'));
    orect(ctx, i, 3, 12, 10, 1, withAlpha(edge, '88'));
    orect(ctx, i, 3, 3, 1, 10, withAlpha(edge, '88'));
    orect(ctx, i, 12, 3, 1, 10, withAlpha(edge, '88'));
    orect(ctx, i, 7, 7, 2, 2, withAlpha(accent, '66'));
  } else if (kind === 'motif_b') {
    for (const [x, y] of [[4, 4], [11, 4], [4, 11], [11, 11], [7, 7], [8, 7], [7, 8], [8, 8]]) {
      opx(ctx, i, x, y, withAlpha(accent, '77'));
    }
  } else if (kind === 'hazard') {
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        if (((x + y) % 4) < 2) opx(ctx, i, x, y, withAlpha('#d4a02a', '99'));
      }
    }
  } else if (kind === 'grate') {
    for (let x = 2; x < 14; x += 3) orect(ctx, i, x, 2, 1, 12, withAlpha('#2a2c30', 'aa'));
    for (let y = 2; y < 14; y += 3) orect(ctx, i, 2, y, 12, 1, withAlpha('#2a2c30', 'aa'));
  } else if (kind === 'rune') {
    for (const [x, y] of [[7, 2], [8, 2], [6, 4], [9, 4], [5, 6], [10, 6], [4, 8], [11, 8], [6, 10], [9, 10], [7, 12], [8, 12]]) {
      opx(ctx, i, x, y, withAlpha(accent, 'bb'));
    }
    orect(ctx, i, 7, 7, 2, 2, withAlpha('#f0e6ff', '66'));
  } else if (kind === 'gold') {
    orect(ctx, i, 1, 1, 14, 1, withAlpha('#d4a05a', 'bb'));
    orect(ctx, i, 1, 14, 14, 1, withAlpha('#d4a05a', 'bb'));
    orect(ctx, i, 1, 1, 1, 14, withAlpha('#d4a05a', 'bb'));
    orect(ctx, i, 14, 1, 1, 14, withAlpha('#d4a05a', 'bb'));
    orect(ctx, i, 6, 6, 4, 4, withAlpha('#ffe08a', '88'));
  } else if (kind === 'ring') {
    for (let a = 0; a < 32; a++) {
      const ang = (a / 32) * Math.PI * 2;
      opx(ctx, i, Math.round(8 + Math.cos(ang) * 6), Math.round(8 + Math.sin(ang) * 6), withAlpha(accent, 'cc'));
      opx(ctx, i, Math.round(8 + Math.cos(ang) * 3), Math.round(8 + Math.sin(ang) * 3), withAlpha(accent, 'aa'));
    }
  } else if (kind === 'organic') {
    for (const [x, y] of [[3, 5], [4, 4], [5, 3], [6, 4], [7, 5], [8, 6], [9, 7], [10, 8], [11, 9], [5, 8], [6, 9], [7, 10]]) {
      opx(ctx, i, x, y, withAlpha(p.floorDetail || accent, '99'));
    }
  } else if (kind === 'doorway_h0') {
    const c = withAlpha(edge, '99');
    orect(ctx, i, 3, 3, 1, 10, c);
    orect(ctx, i, 3, 3, 13, 1, c);
    orect(ctx, i, 3, 12, 13, 1, c);
    orect(ctx, i, 14, 3, 2, 1, c);
    orect(ctx, i, 14, 12, 2, 1, c);
  } else if (kind === 'doorway_h1') {
    const c = withAlpha(edge, '99');
    orect(ctx, i, 12, 3, 1, 10, c);
    orect(ctx, i, 0, 3, 13, 1, c);
    orect(ctx, i, 0, 12, 13, 1, c);
    orect(ctx, i, 0, 3, 2, 1, c);
    orect(ctx, i, 0, 12, 2, 1, c);
  } else if (kind === 'doorway_h_mid') {
    const c = withAlpha(edge, '99');
    orect(ctx, i, 0, 3, 16, 1, c);
    orect(ctx, i, 0, 12, 16, 1, c);
  } else if (kind === 'doorway_v0') {
    const c = withAlpha(edge, '99');
    orect(ctx, i, 3, 3, 10, 1, c);
    orect(ctx, i, 3, 3, 1, 13, c);
    orect(ctx, i, 12, 3, 1, 13, c);
    orect(ctx, i, 3, 14, 10, 1, c);
    orect(ctx, i, 12, 14, 2, 1, c);
  } else if (kind === 'doorway_v1') {
    const c = withAlpha(edge, '99');
    orect(ctx, i, 3, 12, 10, 1, c);
    orect(ctx, i, 3, 0, 1, 13, c);
    orect(ctx, i, 12, 0, 1, 13, c);
    orect(ctx, i, 3, 0, 10, 1, c);
    orect(ctx, i, 12, 0, 2, 1, c);
  } else if (kind === 'doorway_v_mid') {
    const c = withAlpha(edge, '99');
    orect(ctx, i, 3, 0, 1, 16, c);
    orect(ctx, i, 12, 0, 1, 16, c);
  } else if (kind === 'doorway_single') {
    const c = withAlpha(edge, '99');
    orect(ctx, i, 3, 3, 10, 1, c);
    orect(ctx, i, 3, 12, 10, 1, c);
    orect(ctx, i, 3, 3, 1, 10, c);
    orect(ctx, i, 12, 3, 1, 10, c);
  }
}

/**
 * Paint a full biome tileset — v3.0.0 floors (sparse grit, no grid) + original walls.
 * @param {CanvasRenderingContext2D} ctx
 * @param {object} biome
 * @param {object} TILE_IDX
 * @param {number} TILESET_COUNT
 * @param {import('../../systems/rng.js').Rng} rng
 */
export function paintBiomeTileset(ctx, biome, TILE_IDX, TILESET_COUNT, rng) {
  const p = biome.palette;
  const fillFloor = (i, color) => dfill(ctx, i, color);

  // floors — exact v3.0.0 density (6 alt pixels + occasional detail)
  for (let i = 0; i < 4; i++) {
    fillFloor(i, p.floor[i]);
    for (let k = 0; k < 6; k++) {
      opx(
        ctx,
        i,
        rng.int(0, 15),
        rng.int(0, 15),
        rng.chance(0.5) ? p.floor[(i + 1) % 4] : p.floor[(i + 2) % 4],
      );
    }
    if (i > 0) {
      for (let k = 0; k < 2; k++) {
        opx(ctx, i, rng.int(0, 15), rng.int(0, 15), p.floorDetail);
      }
    }
  }

  paintRockTop(ctx, 4, p, rng, biome.id);
  paintWallFace(ctx, 5, p, rng, biome.id);

  paintRockTop(ctx, 6, p, rng, biome.id);
  orect(ctx, 6, 15, 0, 1, 16, withAlpha(p.wallEdge, 'aa'));
  orect(ctx, 6, 14, 4, 1, 11, withAlpha(p.wall, '88'));

  paintRockTop(ctx, 7, p, rng, biome.id);
  orect(ctx, 7, 0, 0, 1, 16, withAlpha(p.wallEdge, 'aa'));
  orect(ctx, 7, 1, 4, 1, 11, withAlpha(p.wall, '88'));

  fillFloor(8, p.floor[0]);
  for (const [x, y] of [[3, 4], [4, 4], [5, 5], [10, 9], [11, 10], [12, 10], [6, 12]]) {
    opx(ctx, 8, x, y, p.floorDetail);
  }
  fillFloor(9, p.floor[1]);
  for (const [x, y] of [[2, 3], [3, 4], [4, 5], [5, 5], [6, 6], [7, 7], [8, 7], [9, 8], [10, 9]]) {
    opx(ctx, 9, x, y, p.wallTop);
  }

  paintLiquidFrame(ctx, TILE_IDX.WATER, p.water, 0);
  paintLiquidFrame(ctx, TILE_IDX.WATER_1, p.water, 1);
  paintLiquidFrame(ctx, TILE_IDX.WATER_2, p.water, 2);
  paintLiquidFrame(ctx, TILE_IDX.WATER_3, p.water, 3);

  paintWallFace(ctx, 11, p, rng, biome.id);
  for (const [x, y] of [[7, 2], [8, 3], [7, 4], [8, 5], [9, 6], [8, 7], [7, 8], [8, 9], [9, 10], [8, 11], [7, 12], [8, 13], [9, 14], [4, 9], [5, 9], [6, 9], [11, 7], [12, 7]]) {
    opx(ctx, 11, x, y, '#0e0c10');
  }
  for (const [x, y] of [[8, 8], [8, 10]]) opx(ctx, 11, x, y, withAlpha(p.accent, '88'));

  fillFloor(12, p.floor[2]);
  for (const [x, y] of [[2, 2], [3, 2], [6, 5], [7, 5], [8, 5], [11, 3], [4, 10], [5, 10], [9, 12], [10, 12], [12, 9], [13, 10]]) {
    opx(ctx, 12, x, y, withAlpha(p.wall, 'aa'));
  }

  fillFloor(13, '#2a2634');
  orect(ctx, 13, 1, 1, 7, 1, '#4a4660');
  orect(ctx, 13, 1, 1, 1, 7, '#4a4660');
  orect(ctx, 13, 8, 8, 7, 1, '#4a4660');
  orect(ctx, 13, 8, 8, 1, 7, '#4a4660');
  orect(ctx, 13, 3, 3, 2, 2, '#6a6080');
  orect(ctx, 13, 11, 11, 2, 2, '#6a6080');

  fillFloor(14, '#000000');

  fillFloor(15, p.floor[0]);
  orect(ctx, 15, 1, 1, 14, 1, p.accent);
  orect(ctx, 15, 1, 14, 14, 1, p.accent);
  orect(ctx, 15, 1, 1, 1, 14, p.accent);
  orect(ctx, 15, 14, 1, 1, 14, p.accent);

  const miasma = p.miasma || '#7a4ac0';
  paintLiquidFrame(ctx, TILE_IDX.MIASMA_0, miasma, 0, '#e0c0ff33');
  paintLiquidFrame(ctx, TILE_IDX.MIASMA_1, miasma, 1, '#e0c0ff33');
  paintLiquidFrame(ctx, TILE_IDX.MIASMA_2, miasma, 2, '#e0c0ff33');
  paintLiquidFrame(ctx, TILE_IDX.MIASMA_3, miasma, 3, '#e0c0ff33');

  paintSlagFrame(ctx, TILE_IDX.SLAG_0, 0);
  paintSlagFrame(ctx, TILE_IDX.SLAG_1, 1);

  const lava = p.lava || '#c04018';
  paintLiquidFrame(ctx, TILE_IDX.LAVA_0, lava, 0, '#ffe08044');
  paintLiquidFrame(ctx, TILE_IDX.LAVA_1, lava, 1, '#ffe08044');

  const voidC = p.void || p.accent || '#7a4ac0';
  paintLiquidFrame(ctx, TILE_IDX.VOID_0, '#12101a', 0, withAlpha(voidC, '33'));
  paintLiquidFrame(ctx, TILE_IDX.VOID_1, '#12101a', 1, withAlpha(voidC, '33'));

  // Transparent decal motifs (indices from tileIndices.js)
  const decals = [
    [TILE_IDX.DECAL_BORDER, 'border'],
    [TILE_IDX.DECAL_CORNER, 'corner'],
    [TILE_IDX.DECAL_MOTIF_A, 'motif_a'],
    [TILE_IDX.DECAL_MOTIF_B, 'motif_b'],
    [TILE_IDX.DECAL_HAZARD, 'hazard'],
    [TILE_IDX.DECAL_GRATE, 'grate'],
    [TILE_IDX.DECAL_RUNE, 'rune'],
    [TILE_IDX.DECAL_GOLD, 'gold'],
    [TILE_IDX.DECAL_RING, 'ring'],
    [TILE_IDX.DECAL_ORGANIC, 'organic'],
    [TILE_IDX.DECAL_DOORWAY_H0, 'doorway_h0'],
    [TILE_IDX.DECAL_DOORWAY_H1, 'doorway_h1'],
    [TILE_IDX.DECAL_DOORWAY_H_MID, 'doorway_h_mid'],
    [TILE_IDX.DECAL_DOORWAY_V0, 'doorway_v0'],
    [TILE_IDX.DECAL_DOORWAY_V1, 'doorway_v1'],
    [TILE_IDX.DECAL_DOORWAY_V_MID, 'doorway_v_mid'],
    [TILE_IDX.DECAL_DOORWAY_SINGLE, 'doorway_single'],
  ];
  for (const [slot, kind] of decals) {
    if (slot >= TILESET_COUNT) break;
    ctx.clearRect(slot * TILE * ART_SCALE, 0, TILE * ART_SCALE, TILE * ART_SCALE);
    paintDecalTile(ctx, slot, kind, p);
  }

  void D;
}
