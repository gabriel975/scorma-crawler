// @ts-check
/**
 * Enhanced pixel tiles at 2× detail (32 units → 64 bake px via DETAIL_SCALE).
 * Keeps original shapes, biome colors, and dark outlines; richer grain / edges.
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

/**
 * Fill one detail-pixel in tile slot i (i is tileset index).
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

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} i
 * @param {object} p
 * @param {import('../../systems/rng.js').Rng} rng
 * @param {string} biomeId
 */
export function paintRockTop(ctx, i, p, rng, biomeId) {
  dfill(ctx, i, p.wallTop);
  if (biomeId === 'foundry' || biomeId === 'mines' || biomeId === 'training') {
    // Clear brick courses — readable at WORLD_ART_SCALE.
    for (let row = 0; row < 8; row++) {
      const y = 2 + row * 4;
      drect(ctx, i, (row % 2) * 4, y, 14, 2, withAlpha(p.wall, '88'));
      drect(ctx, i, 16 + (row % 2) * 3, y, 12, 2, withAlpha(p.wall, '77'));
      drect(ctx, i, (row % 2) * 4, y, 14, 1, withAlpha('#0e0c10', '55'));
    }
    for (let col = 0; col < 4; col++) {
      drect(ctx, i, 4 + col * 8, 2, 1, 28, withAlpha('#0e0c10', '44'));
    }
  } else if (biomeId === 'conservatory' || biomeId === 'roots') {
    for (let k = 0; k < 14; k++) {
      const x = rng.int(2, 28);
      drect(ctx, i, x, rng.int(1, 26), 2, rng.int(5, 12), withAlpha(p.wallEdge, '99'));
      drect(ctx, i, x + 1, rng.int(2, 22), 1, rng.int(3, 8), withAlpha(p.accent || p.wallEdge, '77'));
    }
  } else if (biomeId === 'observatory') {
    for (let k = 0; k < 18; k++) {
      drect(ctx, i, rng.int(1, 28), rng.int(1, 28), 4, 1, withAlpha(p.accent || p.wallEdge, '88'));
    }
    for (let k = 0; k < 12; k++) dpx(ctx, i, rng.int(2, 28), rng.int(2, 28), withAlpha(p.wallEdge, 'aa'));
    // Brass inlay cross
    drect(ctx, i, 14, 4, 4, 24, withAlpha(p.accent || '#d8b25a', '66'));
    drect(ctx, i, 4, 14, 24, 4, withAlpha(p.accent || '#d8b25a', '66'));
  } else {
    // Tombs / catacombs — cracked stone blocks
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 2; col++) {
        const x = col * 16 + (row % 2) * 4;
        const y = row * 8;
        drect(ctx, i, x, y, 14, 7, withAlpha(p.wall, '55'));
        drect(ctx, i, x, y, 14, 1, withAlpha('#0e0c10', '77'));
        drect(ctx, i, x, y, 1, 7, withAlpha('#0e0c10', '66'));
      }
    }
    for (let k = 0; k < 10; k++) {
      drect(ctx, i, rng.int(0, 30), rng.int(0, 30), rng.int(2, 5), 1, withAlpha(p.wallEdge, '88'));
    }
  }
  for (let k = 0; k < 16; k++) {
    const x = rng.int(0, 28);
    const y = rng.int(0, 28);
    drect(ctx, i, x, y, rng.int(1, 4), 1, withAlpha(p.wall, '88'));
    drect(ctx, i, x, y + 1, 1, rng.int(1, 3), withAlpha(p.wall, '77'));
  }
  // Dark outline rim
  drect(ctx, i, 0, 0, D, 1, withAlpha('#0e0c10', 'bb'));
  drect(ctx, i, 0, D - 1, D, 1, withAlpha('#0e0c10', 'cc'));
  drect(ctx, i, 0, 0, 1, D, withAlpha('#0e0c10', '88'));
  drect(ctx, i, D - 1, 0, 1, D, withAlpha('#0e0c10', '88'));
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} i
 * @param {object} p
 * @param {import('../../systems/rng.js').Rng} rng
 * @param {string} biomeId
 */
export function paintWallFace(ctx, i, p, rng, biomeId) {
  dfill(ctx, i, p.wall);
  // Top ledge
  drect(ctx, i, 0, 0, D, 8, p.wallTop);
  drect(ctx, i, 0, 8, D, 2, withAlpha(p.wallEdge, 'cc'));
  drect(ctx, i, 0, 10, D, 1, withAlpha('#0e0c10', '88'));
  if (biomeId === 'foundry' || biomeId === 'mines' || biomeId === 'training') {
    for (let row = 0; row < 5; row++) {
      drect(ctx, i, 2, 12 + row * 4, 12, 2, withAlpha(p.wallTop, '99'));
      drect(ctx, i, 18, 14 + row * 4, 10, 2, withAlpha(p.wallTop, '88'));
      drect(ctx, i, 2, 12 + row * 4, 12, 1, withAlpha('#0e0c10', '55'));
    }
    // Rivets
    for (const [x, y] of [[4, 14], [14, 18], [22, 14], [28, 20], [8, 24]]) {
      dpx(ctx, i, x, y, withAlpha(p.wallTop, 'cc'));
    }
  } else if (biomeId === 'conservatory' || biomeId === 'roots') {
    for (let k = 0; k < 12; k++) {
      drect(ctx, i, rng.int(2, 28), rng.int(12, 28), 2, rng.int(4, 9), withAlpha(p.accent, '88'));
    }
  } else if (biomeId === 'observatory') {
    for (let k = 0; k < 12; k++) {
      drect(ctx, i, rng.int(1, 28), rng.int(12, 28), rng.int(3, 6), 2, withAlpha(p.accent || '#d8b25a', '99'));
    }
    drect(ctx, i, 12, 14, 8, 12, withAlpha(p.accent || '#d8b25a', '55'));
  } else {
    // Catacombs bone niches / cracked courses
    for (let row = 0; row < 4; row++) {
      drect(ctx, i, 2, 12 + row * 5, 28, 1, withAlpha('#0e0c10', '88'));
      drect(ctx, i, 4 + (row % 2) * 4, 13 + row * 5, 10, 3, withAlpha(p.wallTop, '77'));
      drect(ctx, i, 18 + (row % 2) * 3, 13 + row * 5, 10, 3, withAlpha(p.wallTop, '66'));
    }
  }
  drect(ctx, i, 0, 30, D, 2, '#0e0c10');
  drect(ctx, i, 0, 28, D, 2, withAlpha('#000000', '77'));
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} i
 * @param {string} base
 * @param {number} frame
 * @param {string} [sparkle]
 */
export function paintLiquidFrame(ctx, i, base, frame, sparkle = '#ffffff22') {
  dfill(ctx, i, base);
  const offsets = [
    [[4, 6], [5, 6], [6, 6], [18, 16], [19, 16], [20, 16], [21, 16], [10, 24], [11, 24], [12, 24]],
    [[8, 4], [9, 4], [10, 4], [2, 18], [3, 18], [4, 18], [5, 18], [16, 26], [17, 26], [18, 26]],
    [[14, 8], [15, 8], [16, 8], [24, 14], [25, 14], [26, 14], [6, 22], [7, 22], [8, 22], [9, 22]],
    [[2, 10], [3, 10], [4, 10], [12, 12], [13, 12], [20, 20], [21, 20], [22, 20], [26, 6], [27, 6]],
  ];
  const pts = offsets[frame % offsets.length];
  for (const [x, y] of pts) dpx(ctx, i, x, y, sparkle);
  const bandY = 8 + ((frame * 5) % 14);
  drect(ctx, i, 2, bandY, 28, 1, withAlpha('#ffffff', '18'));
  // Soft dither checker near edges
  for (let x = 0; x < D; x += 2) {
    dpx(ctx, i, x, 0, withAlpha('#000000', '22'));
    dpx(ctx, i, x + 1, D - 1, withAlpha('#000000', '22'));
  }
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
    drect(ctx, i, 0, 0, D, 2, withAlpha(accent, 'aa'));
    drect(ctx, i, 0, D - 2, D, 2, withAlpha(accent, 'aa'));
    drect(ctx, i, 0, 0, 2, D, withAlpha(accent, 'aa'));
    drect(ctx, i, D - 2, 0, 2, D, withAlpha(accent, 'aa'));
  } else if (kind === 'corner') {
    drect(ctx, i, 0, 0, 8, 2, withAlpha(accent, 'cc'));
    drect(ctx, i, 0, 0, 2, 8, withAlpha(accent, 'cc'));
    drect(ctx, i, 24, 30, 8, 2, withAlpha(accent, 'cc'));
    drect(ctx, i, 30, 24, 2, 8, withAlpha(accent, 'cc'));
  } else if (kind === 'motif_a') {
    drect(ctx, i, 6, 6, 20, 2, withAlpha(edge, '88'));
    drect(ctx, i, 6, 24, 20, 2, withAlpha(edge, '88'));
    drect(ctx, i, 6, 6, 2, 20, withAlpha(edge, '88'));
    drect(ctx, i, 24, 6, 2, 20, withAlpha(edge, '88'));
    drect(ctx, i, 14, 14, 4, 4, withAlpha(accent, '66'));
  } else if (kind === 'motif_b') {
    for (const [x, y] of [[8, 8], [22, 8], [8, 22], [22, 22], [14, 14], [16, 14], [14, 16], [16, 16]]) {
      dpx(ctx, i, x, y, withAlpha(accent, '77'));
    }
  } else if (kind === 'hazard') {
    for (let y = 0; y < D; y++) {
      for (let x = 0; x < D; x++) {
        if (((x + y) % 8) < 4) dpx(ctx, i, x, y, withAlpha('#d4a02a', '99'));
      }
    }
  } else if (kind === 'grate') {
    for (let x = 4; x < 28; x += 5) drect(ctx, i, x, 4, 2, 24, withAlpha('#2a2c30', 'aa'));
    for (let y = 4; y < 28; y += 5) drect(ctx, i, 4, y, 24, 2, withAlpha('#2a2c30', 'aa'));
  } else if (kind === 'rune') {
    for (const [x, y] of [[14, 4], [16, 4], [12, 8], [18, 8], [10, 12], [20, 12], [8, 16], [22, 16], [12, 20], [18, 20], [14, 24], [16, 24]]) {
      dpx(ctx, i, x, y, withAlpha(accent, 'bb'));
    }
    drect(ctx, i, 14, 14, 4, 4, withAlpha('#f0e6ff', '66'));
  } else if (kind === 'gold') {
    drect(ctx, i, 2, 2, 28, 2, withAlpha('#d4a05a', 'bb'));
    drect(ctx, i, 2, 28, 28, 2, withAlpha('#d4a05a', 'bb'));
    drect(ctx, i, 2, 2, 2, 28, withAlpha('#d4a05a', 'bb'));
    drect(ctx, i, 28, 2, 2, 28, withAlpha('#d4a05a', 'bb'));
    drect(ctx, i, 12, 12, 8, 8, withAlpha('#ffe08a', '88'));
  } else if (kind === 'ring') {
    // Pixel ring (no stroke arc)
    for (let a = 0; a < 64; a++) {
      const ang = (a / 64) * Math.PI * 2;
      dpx(ctx, i, Math.round(16 + Math.cos(ang) * 12), Math.round(16 + Math.sin(ang) * 12), withAlpha(accent, 'cc'));
      dpx(ctx, i, Math.round(16 + Math.cos(ang) * 6), Math.round(16 + Math.sin(ang) * 6), withAlpha(accent, 'aa'));
    }
  } else if (kind === 'organic') {
    for (const [x, y] of [[6, 10], [8, 8], [10, 6], [12, 8], [14, 10], [16, 12], [18, 14], [20, 16], [22, 18], [10, 16], [12, 18], [14, 20]]) {
      dpx(ctx, i, x, y, withAlpha(p.floorDetail || accent, '99'));
    }
  }
}

/**
 * Paint a full biome tileset into an already-sized canvas (TILE*ART_SCALE × count).
 * @param {CanvasRenderingContext2D} ctx
 * @param {object} biome
 * @param {object} TILE_IDX
 * @param {number} TILESET_COUNT
 * @param {import('../../systems/rng.js').Rng} rng
 */
export function paintBiomeTileset(ctx, biome, TILE_IDX, TILESET_COUNT, rng) {
  const p = biome.palette;
  const fillFloor = (i, color) => dfill(ctx, i, color);
  const floorPx = (i, x, y, color) => dpx(ctx, i, x, y, color);

  for (let i = 0; i < 4; i++) {
    fillFloor(i, p.floor[i]);
    // Low-contrast natural grit — no hard tile grid (keeps loot/hazards readable).
    const alt = p.floor[(i + 1) % 4];
    const alt2 = p.floor[(i + 2) % 4];
    const detail = p.floorDetail || alt;
    for (let k = 0; k < 22; k++) {
      floorPx(i, rng.int(0, 31), rng.int(0, 31), withAlpha(rng.chance(0.5) ? alt : alt2, '44'));
    }
    for (let k = 0; k < 6; k++) {
      drect(ctx, i, rng.int(1, 26), rng.int(1, 26), rng.int(2, 5), 1, withAlpha(alt, '33'));
    }
    if (i > 0) {
      for (let k = 0; k < 5; k++) floorPx(i, rng.int(0, 31), rng.int(0, 31), withAlpha(detail, '40'));
    }
    // Biome-flavored soft mottling (irregular, not a lattice)
    if (biome.id === 'conservatory' || biome.id === 'roots') {
      for (let k = 0; k < 8; k++) {
        drect(ctx, i, rng.int(2, 28), rng.int(2, 28), 1, rng.int(2, 5), withAlpha(detail, '38'));
      }
    } else if (biome.id === 'foundry' || biome.id === 'mines' || biome.id === 'training') {
      for (let k = 0; k < 5; k++) {
        drect(ctx, i, rng.int(3, 24), rng.int(4, 26), rng.int(3, 6), 1, withAlpha(alt, '2e'));
      }
    } else if (biome.id === 'observatory') {
      for (let k = 0; k < 6; k++) {
        floorPx(i, rng.int(2, 29), rng.int(2, 29), withAlpha(p.accent || detail, '36'));
      }
    } else {
      // catacombs / tombs — faint cracks, not seams
      for (let k = 0; k < 4; k++) {
        drect(ctx, i, rng.int(3, 22), rng.int(5, 24), rng.int(4, 8), 1, withAlpha('#000000', '22'));
      }
    }
  }

  paintRockTop(ctx, 4, p, rng, biome.id);
  paintWallFace(ctx, 5, p, rng, biome.id);

  paintRockTop(ctx, 6, p, rng, biome.id);
  drect(ctx, 6, 30, 0, 2, D, withAlpha(p.wallEdge, 'aa'));
  drect(ctx, 6, 28, 8, 2, 22, withAlpha(p.wall, '88'));

  paintRockTop(ctx, 7, p, rng, biome.id);
  drect(ctx, 7, 0, 0, 2, D, withAlpha(p.wallEdge, 'aa'));
  drect(ctx, 7, 2, 8, 2, 22, withAlpha(p.wall, '88'));

  fillFloor(8, p.floor[0]);
  for (const [x, y] of [[6, 8], [8, 8], [10, 10], [20, 18], [22, 20], [24, 20], [12, 24]]) {
    dpx(ctx, 8, x, y, withAlpha(p.floorDetail, '66'));
  }
  fillFloor(9, p.floor[1]);
  for (const [x, y] of [[4, 6], [6, 8], [8, 10], [10, 10], [12, 12], [14, 14], [16, 14], [18, 16], [20, 18]]) {
    dpx(ctx, 9, x, y, withAlpha(p.wallTop, '55'));
  }

  paintLiquidFrame(ctx, TILE_IDX.WATER, p.water, 0);
  paintLiquidFrame(ctx, TILE_IDX.WATER_1, p.water, 1);
  paintLiquidFrame(ctx, TILE_IDX.WATER_2, p.water, 2);
  paintLiquidFrame(ctx, TILE_IDX.WATER_3, p.water, 3);

  paintWallFace(ctx, 11, p, rng, biome.id);
  for (const [x, y] of [[14, 4], [16, 6], [14, 8], [16, 10], [18, 12], [16, 14], [14, 16], [16, 18], [18, 20], [16, 22], [14, 24], [16, 26], [18, 28], [8, 18], [10, 18], [12, 18], [22, 14], [24, 14]]) {
    dpx(ctx, 11, x, y, '#0e0c10');
  }
  for (const [x, y] of [[16, 16], [16, 20]]) dpx(ctx, 11, x, y, withAlpha(p.accent, '88'));

  fillFloor(12, p.floor[2]);
  for (const [x, y] of [[4, 4], [6, 4], [12, 10], [14, 10], [16, 10], [22, 6], [8, 20], [10, 20], [18, 24], [20, 24], [24, 18], [26, 20]]) {
    dpx(ctx, 12, x, y, withAlpha(p.wall, 'aa'));
  }

  fillFloor(13, '#2a2634');
  drect(ctx, 13, 1, 1, 14, 1, '#4a4660');
  drect(ctx, 13, 1, 1, 1, 14, '#4a4660');
  drect(ctx, 13, 17, 17, 14, 1, '#4a4660');
  drect(ctx, 13, 17, 17, 1, 14, '#4a4660');
  drect(ctx, 13, 6, 6, 4, 4, '#6a6080');
  drect(ctx, 13, 22, 22, 4, 4, '#6a6080');

  fillFloor(14, '#000000');

  fillFloor(15, p.floor[0]);
  drect(ctx, 15, 3, 3, 26, 2, p.accent);
  drect(ctx, 15, 3, 27, 26, 2, p.accent);
  drect(ctx, 15, 3, 3, 2, 26, p.accent);
  drect(ctx, 15, 27, 3, 2, 26, p.accent);

  const miasma = p.miasma || '#7a4ac0';
  paintLiquidFrame(ctx, TILE_IDX.MIASMA_0, miasma, 0, '#e0c0ff33');
  paintLiquidFrame(ctx, TILE_IDX.MIASMA_1, miasma, 1, '#e0c0ff33');
  paintLiquidFrame(ctx, TILE_IDX.MIASMA_2, miasma, 2, '#e0c0ff33');
  paintLiquidFrame(ctx, TILE_IDX.MIASMA_3, miasma, 3, '#e0c0ff33');

  const slag = p.slag || p.miasma || '#c2410c';
  const lava = p.lava || '#ff4d1a';
  const voidC = p.void || p.miasma || '#6a3cff';
  paintLiquidFrame(ctx, TILE_IDX.SLAG_0, '#3a3428', 0, withAlpha(slag, '33'));
  paintLiquidFrame(ctx, TILE_IDX.SLAG_1, '#3a3428', 1, withAlpha(slag, '33'));
  paintLiquidFrame(ctx, TILE_IDX.LAVA_0, '#5a1810', 0, withAlpha(lava, '33'));
  paintLiquidFrame(ctx, TILE_IDX.LAVA_1, '#5a1810', 1, withAlpha(lava, '33'));
  paintLiquidFrame(ctx, TILE_IDX.VOID_0, '#12101a', 0, withAlpha(voidC, '33'));
  paintLiquidFrame(ctx, TILE_IDX.VOID_1, '#12101a', 1, withAlpha(voidC, '33'));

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

  void TILESET_COUNT;
}
