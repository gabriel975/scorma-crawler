// @ts-check
/**
 * Dark-gothic biome tiles — cracked stone, soot, moss, bone, obsidian.
 * Strong figure-ground contrast so entities pop at WORLD_ART_SCALE.
 */
import {
  ART_SCALE, INK, INK_WIDTH, DETAIL_WIDTH, TILE_IDX, rgba, prepStroke,
  roundRectPath, rimHighlight, emissiveCore, fillRound, strokeInk, detailLine,
  hatchGrain,
} from './common.js';

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} index
 * @param {object} palette
 * @param {string} biomeId
 * @param {number} ox
 * @param {number} oy
 * @param {() => number} [rand]
 */
export function drawTile(ctx, index, palette, biomeId, ox, oy, rand = Math.random) {
  const s = ART_SCALE;
  const T = 16 * s;
  const p = palette;
  const fill = (c) => { ctx.fillStyle = c; ctx.fillRect(ox, oy, T, T); };

  const liquid = (base, frame, sparkle) => {
    const g = ctx.createLinearGradient(ox, oy, ox + T, oy + T);
    g.addColorStop(0, base);
    g.addColorStop(0.45, rgba(base, 0.92));
    g.addColorStop(1, rgba('#000000', 0.28));
    ctx.fillStyle = g;
    ctx.fillRect(ox, oy, T, T);
    // Soft depth vignette (no hard box seam)
    const vg = ctx.createRadialGradient(ox + T * 0.5, oy + T * 0.45, T * 0.1, ox + T * 0.5, oy + T * 0.5, T * 0.7);
    vg.addColorStop(0, rgba('#ffffff', 0.06));
    vg.addColorStop(1, rgba('#000000', 0.18));
    ctx.fillStyle = vg;
    ctx.fillRect(ox, oy, T, T);
    ctx.strokeStyle = sparkle || rgba('#ffffff', 0.28);
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      const yy = oy + ((frame * 9 + i * 14) % 52) + 6;
      ctx.beginPath();
      ctx.moveTo(ox + 5, yy);
      ctx.bezierCurveTo(ox + 22, yy - 5, ox + 42, yy + 5, ox + T - 5, yy);
      ctx.stroke();
    }
    emissiveCore(ctx, ox + 18 + frame * 4, oy + 26, 7, sparkle || '#ffffff', 0.32);
  };

  const floor0 = Array.isArray(p.floor) ? p.floor[0] : (p.floor || '#2a2830');
  const isFloor = index === TILE_IDX.FLOOR || index === TILE_IDX.DETAIL_A
    || index === TILE_IDX.DETAIL_B || index === TILE_IDX.RUBBLE || index === TILE_IDX.PAD;

  if (isFloor) {
    // Darken floors slightly for figure-ground contrast against painted actors
    fill(floor0);
    ctx.fillStyle = rgba('#000000', 0.18);
    ctx.fillRect(ox, oy, T, T);
    // Soft inset bevel — no grid seams
    const g = ctx.createLinearGradient(ox, oy, ox + T, oy + T);
    g.addColorStop(0, rgba('#c9a06a', 0.05));
    g.addColorStop(0.5, rgba('#ffffff', 0));
    g.addColorStop(1, rgba('#000000', 0.22));
    ctx.fillStyle = g;
    ctx.fillRect(ox, oy, T, T);
    hatchGrain(ctx, ox, oy, T, T, 0.06, 5);

    // Biome-flavored detail
    const accent = p.floorDetail || p.accent || p.wallEdge || '#888';
    if (biomeId === 'foundry' || biomeId === 'mines' || biomeId === 'training') {
      // Rivets
      ctx.fillStyle = rgba(accent, 0.45);
      for (const [x, y] of [[10, 10], [T - 12, 10], [10, T - 12], [T - 12, T - 12]]) {
        ctx.beginPath();
        ctx.arc(ox + x, oy + y, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
      // Brass inlay line
      prepStroke(ctx, 1.2, rgba(p.accent || '#c08a3a', 0.35));
      ctx.beginPath();
      ctx.moveTo(ox + 8, oy + T * 0.5);
      ctx.lineTo(ox + T - 8, oy + T * 0.5);
      ctx.stroke();
    } else if (biomeId === 'conservatory' || biomeId === 'roots') {
      // Moss / vine speckles
      ctx.fillStyle = rgba(p.floorDetail || '#4a7a3a', 0.4);
      for (let i = 0; i < 10; i++) {
        const x = ox + 6 + rand() * (T - 12);
        const y = oy + 6 + rand() * (T - 12);
        ctx.beginPath();
        ctx.ellipse(x, y, 1.5 + rand() * 2, 1 + rand() * 1.5, rand(), 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (biomeId === 'catacombs' || biomeId === 'tombs') {
      // Cracks / stone grit
      prepStroke(ctx, 1.2, rgba('#000000', 0.35));
      ctx.beginPath();
      ctx.moveTo(ox + 12 + rand() * 8, oy + 10);
      ctx.lineTo(ox + 28, oy + 30);
      ctx.lineTo(ox + 48, oy + 22 + rand() * 8);
      ctx.stroke();
    } else if (biomeId === 'observatory') {
      // Rune ticks
      prepStroke(ctx, 1.3, rgba(p.accent || '#7fe3ff', 0.4));
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(ox + T / 2 + Math.cos(a) * 10, oy + T / 2 + Math.sin(a) * 10);
        ctx.lineTo(ox + T / 2 + Math.cos(a) * 18, oy + T / 2 + Math.sin(a) * 18);
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = rgba(accent, 0.3);
      for (let i = 0; i < 7; i++) {
        ctx.beginPath();
        ctx.arc(ox + 5 + rand() * (T - 10), oy + 5 + rand() * (T - 10), 1.2 + rand() * 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (index === TILE_IDX.PAD) {
      prepStroke(ctx, 2, p.accent || '#c08a3a');
      roundRectPath(ctx, ox + 8, oy + 8, T - 16, T - 16, 6);
      ctx.stroke();
      emissiveCore(ctx, ox + T / 2, oy + T / 2, 6, p.accent || '#c08a3a', 0.35);
    }
    if (index === TILE_IDX.RUBBLE) {
      ctx.fillStyle = rgba('#000000', 0.25);
      for (let i = 0; i < 5; i++) {
        roundRectPath(ctx, ox + 8 + rand() * 36, oy + 10 + rand() * 36, 6 + rand() * 8, 4 + rand() * 5, 1.5);
        ctx.fill();
      }
    }
  } else if (index === TILE_IDX.VAULT_FLOOR) {
    fill(floor0 || '#1a1820');
    prepStroke(ctx, 2, p.accent || '#d4a05a');
    roundRectPath(ctx, ox + 6, oy + 6, T - 12, T - 12, 4);
    ctx.stroke();
    emissiveCore(ctx, ox + T / 2, oy + T / 2, 9, p.accent || '#d4a05a', 0.4);
  } else if (index === TILE_IDX.WALL || index === TILE_IDX.CRACKED) {
    fill(p.wallTop || p.wall || '#3a3844');
    const g = ctx.createLinearGradient(ox, oy, ox, oy + T);
    g.addColorStop(0, rgba('#c9a06a', 0.08));
    g.addColorStop(1, rgba('#000000', 0.38));
    ctx.fillStyle = g;
    ctx.fillRect(ox, oy, T, T);
    hatchGrain(ctx, ox, oy, T, T, 0.08, 4.5);
    // Soft edge only — avoid hard per-tile box seams
    prepStroke(ctx, 1.2, rgba('#000000', 0.3));
    ctx.strokeRect(ox + 0.5, oy + 0.5, T - 1, T - 1);
    if (index === TILE_IDX.CRACKED) {
      prepStroke(ctx, DETAIL_WIDTH, rgba('#000000', 0.55));
      ctx.beginPath();
      ctx.moveTo(ox + 12, oy + 8);
      ctx.lineTo(ox + 28, oy + 30);
      ctx.lineTo(ox + 48, oy + 22);
      ctx.stroke();
    }
  } else if (index === TILE_IDX.WALL_FACE || index === TILE_IDX.WALL_L || index === TILE_IDX.WALL_R) {
    // Bevelled 2.5D face — continuous top lip, no boxy grid
    fill(p.wallTop || '#4a4854');
    ctx.fillStyle = p.wall || '#2a2834';
    ctx.fillRect(ox, oy + T * 0.22, T, T * 0.78);
    const hi = ctx.createLinearGradient(ox, oy + T * 0.22, ox, oy + T * 0.38);
    hi.addColorStop(0, rgba(p.wallEdge || '#fff', 0.55));
    hi.addColorStop(1, rgba(p.wallEdge || '#fff', 0));
    ctx.fillStyle = hi;
    ctx.fillRect(ox, oy + T * 0.22, T, T * 0.12);
    ctx.fillStyle = '#0e0c10';
    ctx.fillRect(ox, oy + T - 3, T, 3);
    if (index === TILE_IDX.WALL_L) {
      ctx.fillStyle = rgba('#000000', 0.25);
      ctx.fillRect(ox, oy, 4, T);
    } else if (index === TILE_IDX.WALL_R) {
      ctx.fillStyle = rgba('#000000', 0.25);
      ctx.fillRect(ox + T - 4, oy, 4, T);
    }
  } else if (index === TILE_IDX.FOG) {
    fill('#05040a');
  } else if (index >= TILE_IDX.WATER && index <= TILE_IDX.WATER_3) {
    liquid(p.water || '#2f5f8a', index - TILE_IDX.WATER, rgba('#a8e8ff', 0.5));
  } else if (index >= TILE_IDX.MIASMA_0 && index <= TILE_IDX.MIASMA_3) {
    liquid(p.miasma || '#3a5a2a', index - TILE_IDX.MIASMA_0, rgba('#b8ff7a', 0.4));
  } else if (index === TILE_IDX.SLAG_0 || index === TILE_IDX.SLAG_1) {
    liquid('#e24e0c', index - TILE_IDX.SLAG_0, rgba('#ffe27a', 0.55));
  } else if (index === TILE_IDX.LAVA_0 || index === TILE_IDX.LAVA_1) {
    liquid('#8c1f2e', index - TILE_IDX.LAVA_0, rgba('#ffd35a', 0.55));
    emissiveCore(ctx, ox + T / 2, oy + T / 2, 14, '#ff8c5a', 0.5);
  } else if (index === TILE_IDX.VOID_0 || index === TILE_IDX.VOID_1) {
    liquid('#1a0a2a', index - TILE_IDX.VOID_0, rgba('#b06bff', 0.5));
    emissiveCore(ctx, ox + T / 2, oy + T / 2, 16, '#c98cff', 0.45);
  } else if (index >= TILE_IDX.DECAL_BORDER && index <= TILE_IDX.DECAL_DOORWAY_SINGLE) {
    const accent = p.accent || '#c08a3a';
    const kinds = [
      'border', 'corner', 'motif_a', 'motif_b', 'hazard', 'grate', 'rune', 'gold', 'ring', 'organic',
      'doorway_h0', 'doorway_h1', 'doorway_h_mid', 'doorway_v0', 'doorway_v1', 'doorway_v_mid', 'doorway_single',
    ];
    const kind = kinds[index - TILE_IDX.DECAL_BORDER] || 'border';
    drawDecalMotif(ctx, kind, ox, oy, T, accent, p);
  } else {
    fill(floor0);
  }
}

export function drawDecalMotif(ctx, kind, ox, oy, T, accent, p) {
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
    strokeInk(ctx, DETAIL_WIDTH);
  } else if (kind === 'doorway_h0') {
    ctx.beginPath();
    ctx.moveTo(ox + 12, oy + 12); ctx.lineTo(ox + 12, oy + T - 12);
    ctx.moveTo(ox + 12, oy + 12); ctx.lineTo(ox + T, oy + 12);
    ctx.moveTo(ox + 12, oy + T - 12); ctx.lineTo(ox + T, oy + T - 12);
    ctx.stroke();
  } else if (kind === 'doorway_h1') {
    ctx.beginPath();
    ctx.moveTo(ox + T - 12, oy + 12); ctx.lineTo(ox + T - 12, oy + T - 12);
    ctx.moveTo(ox, oy + 12); ctx.lineTo(ox + T - 12, oy + 12);
    ctx.moveTo(ox, oy + T - 12); ctx.lineTo(ox + T - 12, oy + T - 12);
    ctx.stroke();
  } else if (kind === 'doorway_h_mid') {
    ctx.beginPath();
    ctx.moveTo(ox, oy + 12); ctx.lineTo(ox + T, oy + 12);
    ctx.moveTo(ox, oy + T - 12); ctx.lineTo(ox + T, oy + T - 12);
    ctx.stroke();
  } else if (kind === 'doorway_v0') {
    ctx.beginPath();
    ctx.moveTo(ox + 12, oy + 12); ctx.lineTo(ox + T - 12, oy + 12);
    ctx.moveTo(ox + 12, oy + 12); ctx.lineTo(ox + 12, oy + T);
    ctx.moveTo(ox + T - 12, oy + 12); ctx.lineTo(ox + T - 12, oy + T);
    ctx.stroke();
  } else if (kind === 'doorway_v1') {
    ctx.beginPath();
    ctx.moveTo(ox + 12, oy + T - 12); ctx.lineTo(ox + T - 12, oy + T - 12);
    ctx.moveTo(ox + 12, oy); ctx.lineTo(ox + 12, oy + T - 12);
    ctx.moveTo(ox + T - 12, oy); ctx.lineTo(ox + T - 12, oy + T - 12);
    ctx.stroke();
  } else if (kind === 'doorway_v_mid') {
    ctx.beginPath();
    ctx.moveTo(ox + 12, oy); ctx.lineTo(ox + 12, oy + T);
    ctx.moveTo(ox + T - 12, oy); ctx.lineTo(ox + T - 12, oy + T);
    ctx.stroke();
  } else if (kind === 'doorway_single') {
    roundRectPath(ctx, ox + 12, oy + 12, T - 24, T - 24, 4);
    ctx.stroke();
  }
}
