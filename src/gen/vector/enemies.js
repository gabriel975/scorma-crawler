// @ts-check
/**
 * Dark-gothic enemies & bosses — natural eye sizes, weathered silhouettes.
 */
import {
  ART_SCALE, INK, INK_WIDTH, DETAIL_WIDTH, GOTHIC, rgba, prepStroke, softShadow,
  rimHighlight, moonRim, emissiveCore, fillGrad, fillRound, strokeInk, detailLine,
  poly, metaBox, ellipseBody, drawEye, drawBoot, hatchGrain, dirShadow,
} from './common.js';

function humanoid(ctx, box, cols, opts = {}) {
  const { cx, cy, s, bob } = box;
  const y = cy + bob * s;
  softShadow(ctx, box.ox + box.W * 0.15, box.oy + box.H * 0.72, box.W * 0.7, box.H * 0.2);
  drawBoot(ctx, cx - 2.0 * s, y + 4.2 * s, 1.85 * s, 2.1 * s, cols.dark);
  drawBoot(ctx, cx + 0.15 * s, y + 4.2 * s, 1.85 * s, 2.1 * s, cols.dark);
  fillGrad(ctx, cx - 3.5 * s, y - 2 * s, cx + 3.5 * s, y + 5 * s, cols.hi, cols.mid, cols.dark);
  fillRound(ctx, cx - 3.1 * s, y - 1.3 * s, 6.2 * s, 5.6 * s, s * 0.7, ctx.fillStyle, INK_WIDTH);
  dirShadow(ctx, cx - 3.1 * s, y - 1.3 * s, 6.2 * s, 5.6 * s, 0.38);
  hatchGrain(ctx, cx - 3.1 * s, y - 1.3 * s, 6.2 * s, 5.6 * s, 0.09, 3);

  // Smaller head under brow/hood shadow
  const skin = cols.skin || GOTHIC.skin;
  const hg = ctx.createRadialGradient(cx - 0.5 * s, y - 4.2 * s, 0, cx, y - 3.5 * s, 2.4 * s);
  hg.addColorStop(0, skin);
  hg.addColorStop(1, cols.dark);
  ctx.fillStyle = hg;
  ctx.beginPath();
  ctx.arc(cx, y - 3.5 * s, 2.2 * s, 0, Math.PI * 2);
  ctx.fill();
  strokeInk(ctx, INK_WIDTH);

  // Brow shadow cavity
  ctx.fillStyle = rgba('#000000', 0.45);
  ctx.beginPath();
  ctx.ellipse(cx, y - 3.55 * s, 1.7 * s, 0.85 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  if (opts.eyes !== false) {
    const eyeKind = opts.eyeKind || 'angry';
    const iris = opts.iris || '#8c1f2e';
    drawEye(ctx, cx - 0.75 * s, y - 3.5 * s, 0.5 * s, iris, eyeKind);
    drawEye(ctx, cx + 0.75 * s, y - 3.5 * s, 0.5 * s, iris, eyeKind);
  }
  if (opts.hat) opts.hat(ctx, cx, y - 5.2 * s, s);
  if (opts.weapon) opts.weapon(ctx, cx, y, s);
  rimHighlight(ctx, cx - 0.6 * s, y, 2.4 * s, 3.0 * s, 0.2);
  moonRim(ctx, cx + 0.5 * s, y + 0.3 * s, 2.2 * s, 2.8 * s, 0.12);
}

function mk(size, draw) {
  return (ctx, opts = {}) => draw(ctx, metaBox(opts, size, size), opts);
}

export function drawAethelgard(ctx, ox = 0, oy = 0, tw = 44, th = 44) {
  const s = ART_SCALE;
  const cx = ox + (tw * s) / 2;
  const cy = oy + (th * s) / 2;
  softShadow(ctx, ox + tw * s * 0.15, oy + th * s * 0.72, tw * s * 0.7, th * s * 0.22);

  // Shattered brass ring halo — annular silhouette (distinct from blocky colossus)
  for (const ring of [
    { r: tw * s * 0.4, w: 2.8 * s },
    { r: tw * s * 0.3, w: 2.2 * s },
    { r: tw * s * 0.2, w: 1.6 * s },
  ]) {
    prepStroke(ctx, ring.w, INK);
    ctx.beginPath();
    ctx.arc(cx, cy, ring.r, 0.25, Math.PI * 1.75);
    ctx.stroke();
    ctx.strokeStyle = rgba(GOTHIC.brass, 0.9);
    ctx.lineWidth = Math.max(1.2, ring.w - s);
    ctx.beginPath();
    ctx.arc(cx, cy, ring.r, 0.25, Math.PI * 1.75);
    ctx.stroke();
  }

  // Radial brass spokes (filled wedges) — unique vs rectangular mech bosses
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    const r0 = tw * s * 0.12;
    const r1 = tw * s * 0.38;
    poly(ctx, [
      [cx + Math.cos(a - 0.08) * r0, cy + Math.sin(a - 0.08) * r0],
      [cx + Math.cos(a) * r1, cy + Math.sin(a) * r1],
      [cx + Math.cos(a + 0.08) * r0, cy + Math.sin(a + 0.08) * r0],
    ], i % 2 ? GOTHIC.brass : GOTHIC.brassDark, DETAIL_WIDTH);
  }

  // Broken mask plate (crescent) — astral void center, not a solid body
  ctx.fillStyle = GOTHIC.obsidian;
  ctx.beginPath();
  ctx.arc(cx, cy, tw * s * 0.16, 0, Math.PI * 2);
  ctx.fill();
  strokeInk(ctx, INK_WIDTH);

  fillGrad(ctx, cx - 6 * s, cy - 6 * s, cx + 6 * s, cy + 4 * s, GOTHIC.brassHi, GOTHIC.brass, GOTHIC.brassDark);
  poly(ctx, [
    [cx - 7 * s, cy - 2 * s],
    [cx - 5 * s, cy - 7 * s],
    [cx + 5 * s, cy - 7 * s],
    [cx + 7 * s, cy - 2 * s],
    [cx + 4 * s, cy + 1 * s],
    [cx - 4 * s, cy + 1 * s],
  ], ctx.fillStyle, INK_WIDTH);
  hatchGrain(ctx, cx - 7 * s, cy - 7 * s, 14 * s, 10 * s, 0.1, 3.5);

  // Astral core — restrained pin
  emissiveCore(ctx, cx, cy + 2 * s, tw * s * 0.1, '#4a7088', 0.8);
  const coreGrad = ctx.createRadialGradient(cx - s, cy + s, 0, cx, cy + 2 * s, tw * s * 0.06);
  coreGrad.addColorStop(0, '#c8dce8');
  coreGrad.addColorStop(0.5, '#4a7088');
  coreGrad.addColorStop(1, '#1a3040');
  ctx.fillStyle = coreGrad;
  ctx.beginPath();
  ctx.arc(cx, cy + 2 * s, tw * s * 0.055, 0, Math.PI * 2);
  ctx.fill();
  strokeInk(ctx, INK_WIDTH);

  // Tiny socket eyes in the shattered mask
  drawEye(ctx, cx - 2.4 * s, cy - 3.5 * s, 0.5 * s, '#7fe3ff', 'socket');
  drawEye(ctx, cx + 2.4 * s, cy - 3.5 * s, 0.5 * s, '#7fe3ff', 'socket');
}

export const ENEMY_DRAWERS = {
  e_zombie: mk(16, (ctx, box) => humanoid(ctx, box, {
    hi: '#6a8a68', mid: '#3a5a3a', dark: '#1a2a1a', skin: '#8aa880',
  }, { iris: '#6a1820', eyeKind: 'socket' })),

  e_skeleton_archer: mk(16, (ctx, box) => {
    humanoid(ctx, box, {
      hi: GOTHIC.bone, mid: GOTHIC.boneDark, dark: '#3a3428', skin: '#d0c8b0',
    }, {
      iris: GOTHIC.brassHi, eyeKind: 'socket',
      weapon: (c, cx, y, s) => {
        fillRound(c, cx + 2.8 * s, y - 3 * s, 0.85 * s, 6.5 * s, 0.25 * s, GOTHIC.leather, INK_WIDTH);
        detailLine(c, cx + 3.2 * s, y - 3 * s, cx + 6.5 * s, y - 4.5 * s, GOTHIC.bone, DETAIL_WIDTH);
      },
    });
  }),

  e_cult_gunner: mk(16, (ctx, box) => humanoid(ctx, box, {
    hi: '#8a4040', mid: '#4a1818', dark: '#1a0808', skin: '#a87858',
  }, {
    hat: (c, cx, y, s) => fillRound(c, cx - 2.6 * s, y, 5.2 * s, 1.7 * s, s * 0.4, GOTHIC.obsidian, INK_WIDTH),
    weapon: (c, cx, y, s) => fillRound(c, cx + 2.2 * s, y - 0.4 * s, 4.5 * s, 1.2 * s, 0.3 * s, GOTHIC.iron, INK_WIDTH),
  })),

  e_cult_caster: mk(16, (ctx, box) => humanoid(ctx, box, {
    hi: '#6a4a7a', mid: '#3a2048', dark: '#140818', skin: '#9878a0',
  }, {
    iris: '#6a3a8a', eyeKind: 'glow',
    weapon: (c, cx, y, s) => { emissiveCore(c, cx + 3.5 * s, y - 1.8 * s, 1.4 * s, '#6a3a8a', 0.7); },
  })),

  e_hound: mk(16, (ctx, box) => {
    const { cx, cy, s, bob } = box;
    const y = cy + bob * s;
    softShadow(ctx, box.ox + box.W * 0.1, box.oy + box.H * 0.74, box.W * 0.8, box.H * 0.18);
    fillGrad(ctx, cx - 5 * s, y - 2 * s, cx + 5 * s, y + 4 * s, '#6a4a70', '#3a2040', '#140818');
    ctx.beginPath();
    ctx.ellipse(cx, y + s, 5.2 * s, 2.9 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, INK_WIDTH);
    hatchGrain(ctx, cx - 5 * s, y - 1 * s, 10 * s, 6 * s, 0.1, 3);
    ctx.beginPath();
    ctx.ellipse(cx + 3.8 * s, y - 0.4 * s, 2.5 * s, 1.9 * s, 0.15, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, INK_WIDTH);
    drawEye(ctx, cx + 4.6 * s, y - 0.7 * s, 0.45 * s, GOTHIC.brassHi, 'angry');
    for (const dx of [-3, -1, 1, 3]) {
      fillRound(ctx, cx + dx * s - 0.4 * s, y + 3.3 * s, 0.85 * s, 2.3 * s, 0.25 * s, '#140818', DETAIL_WIDTH);
    }
  }),

  e_crawler: mk(14, (ctx, box) => {
    const { cx, cy, s, bob } = box;
    const y = cy + bob * s;
    softShadow(ctx, box.ox, box.oy + box.H * 0.72, box.W, box.H * 0.22);
    fillGrad(ctx, cx - 5 * s, y - 2 * s, cx + 5 * s, y + 3 * s, '#a09880', '#6a6050', '#2a2818');
    ctx.beginPath();
    ctx.ellipse(cx, y + 0.4 * s, 4.8 * s, 2.3 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, INK_WIDTH);
    hatchGrain(ctx, cx - 5 * s, y - 1.5 * s, 10 * s, 5 * s, 0.1, 3);
    drawEye(ctx, cx + 2.8 * s, y - 0.35 * s, 0.5 * s, '#6a1820', 'socket');
    for (let i = 0; i < 6; i++) {
      const a = Math.PI * 0.15 + i * 0.35;
      detailLine(ctx, cx, y, cx + Math.cos(a) * 5.5 * s, y + Math.sin(a) * 2.8 * s, '#3a3428', DETAIL_WIDTH);
    }
  }),

  e_wraith: mk(16, (ctx, box) => {
    const { cx, cy, s, bob } = box;
    const y = cy + bob * s;
    emissiveCore(ctx, cx, y, 5 * s, '#4a6a58', 0.35);
    fillGrad(ctx, cx - 4 * s, y - 5 * s, cx + 4 * s, y + 6 * s, rgba('#88a890', 0.75), rgba('#3a5a48', 0.55), rgba('#0a1810', 0.2));
    ctx.beginPath();
    ctx.moveTo(cx, y - 4.5 * s);
    ctx.quadraticCurveTo(cx + 4.5 * s, y, cx + 2.8 * s, y + 5.5 * s);
    ctx.quadraticCurveTo(cx, y + 2.5 * s, cx - 2.8 * s, y + 5.5 * s);
    ctx.quadraticCurveTo(cx - 4.5 * s, y, cx, y - 4.5 * s);
    ctx.fill();
    strokeInk(ctx, INK_WIDTH);
    drawEye(ctx, cx - 0.8 * s, y - 1.3 * s, 0.45 * s, '#7fe3ff', 'glow');
    drawEye(ctx, cx + 0.8 * s, y - 1.3 * s, 0.45 * s, '#7fe3ff', 'glow');
  }),

  e_drone: mk(12, (ctx, box) => {
    const { cx, cy, s, bob } = box;
    const y = cy + bob * s;
    softShadow(ctx, box.ox + 2 * s, box.oy + box.H * 0.72, box.W * 0.7, box.H * 0.18);
    fillGrad(ctx, cx - 4 * s, y - 3 * s, cx + 4 * s, y + 3 * s, GOTHIC.ironHi, GOTHIC.iron, GOTHIC.ironDark);
    ellipseBody(ctx, cx, y, 3.6 * s, 2.5 * s, ctx.fillStyle);
    hatchGrain(ctx, cx - 4 * s, y - 3 * s, 8 * s, 6 * s, 0.1, 3);
    emissiveCore(ctx, cx, y, 1.2 * s, '#4a7088', 0.7);
    // Tiny optic pinprick
    drawEye(ctx, cx + 1.2 * s, y - 0.3 * s, 0.4 * s, '#7fe3ff', 'glow');
    fillRound(ctx, cx - 5.0 * s, y - 0.4 * s, 1.7 * s, 0.85 * s, 0.25 * s, GOTHIC.iron, DETAIL_WIDTH);
    fillRound(ctx, cx + 3.3 * s, y - 0.4 * s, 1.7 * s, 0.85 * s, 0.25 * s, GOTHIC.iron, DETAIL_WIDTH);
  }),

  e_turret: mk(16, (ctx, box) => {
    const { cx, cy, s } = box;
    softShadow(ctx, box.ox + 2 * s, box.oy + box.H * 0.72, box.W * 0.7, box.H * 0.2);
    fillRound(ctx, cx - 4.5 * s, cy + 2 * s, 9 * s, 3.2 * s, 0.5 * s, GOTHIC.ironDark, INK_WIDTH);
    fillGrad(ctx, cx - 4 * s, cy - 3 * s, cx + 4 * s, cy + 3 * s, GOTHIC.ironHi, '#6a4830', GOTHIC.ironDark);
    ellipseBody(ctx, cx, cy, 3.6 * s, 3.1 * s, ctx.fillStyle);
    hatchGrain(ctx, cx - 4 * s, cy - 3 * s, 8 * s, 7 * s, 0.1, 3);
    fillRound(ctx, cx + 1.8 * s, cy - 0.8 * s, 4.5 * s, 1.4 * s, 0.3 * s, GOTHIC.iron, INK_WIDTH);
    drawEye(ctx, cx - 0.8 * s, cy - 0.8 * s, 0.5 * s, '#c45a2e', 'glow');
  }),

  e_target_dummy: mk(16, (ctx, box) => {
    const { cx, cy, s } = box;
    softShadow(ctx, box.ox + 2 * s, box.oy + box.H * 0.76, box.W * 0.7, box.H * 0.16);
    fillRound(ctx, cx - 0.9 * s, cy + 2 * s, 1.8 * s, 3.8 * s, 0.35 * s, GOTHIC.leather, INK_WIDTH);
    fillGrad(ctx, cx - 3.5 * s, cy - 4 * s, cx + 3.5 * s, cy + 2 * s, GOTHIC.bone, GOTHIC.iron, GOTHIC.ironDark);
    ellipseBody(ctx, cx, cy - 1 * s, 3.5 * s, 4.0 * s, ctx.fillStyle);
    prepStroke(ctx, 1.8, GOTHIC.crimson);
    ctx.beginPath();
    ctx.moveTo(cx - 1.6 * s, cy - 2.6 * s);
    ctx.lineTo(cx + 1.6 * s, cy + 0.6 * s);
    ctx.moveTo(cx + 1.6 * s, cy - 2.6 * s);
    ctx.lineTo(cx - 1.6 * s, cy + 0.6 * s);
    ctx.stroke();
  }),

  e_golem: mk(22, (ctx, box) => {
    const { cx, cy, s, bob } = box;
    const y = cy + bob * s;
    softShadow(ctx, box.ox + box.W * 0.1, box.oy + box.H * 0.76, box.W * 0.8, box.H * 0.16);
    fillGrad(ctx, cx - 7 * s, y - 5 * s, cx + 7 * s, y + 7 * s, '#8a6a48', '#4a3020', '#1a1008');
    fillRound(ctx, cx - 5.5 * s, y - 2.8 * s, 11 * s, 9 * s, s, ctx.fillStyle, INK_WIDTH);
    hatchGrain(ctx, cx - 5.5 * s, y - 2.8 * s, 11 * s, 9 * s, 0.1, 3.5);
    fillRound(ctx, cx - 3.5 * s, y - 6.2 * s, 7 * s, 4.2 * s, s * 0.7, '#6a4830', INK_WIDTH);
    drawEye(ctx, cx - 1.2 * s, y - 4.5 * s, 0.55 * s, '#c45a2e', 'socket');
    drawEye(ctx, cx + 1.2 * s, y - 4.5 * s, 0.55 * s, '#c45a2e', 'socket');
    for (const dx of [-3.5, 3.5]) {
      fillRound(ctx, cx + dx * s - 1.3 * s, y + 4.5 * s, 2.6 * s, 3.5 * s, 0.5 * s, '#3a2818', INK_WIDTH);
    }
  }),

  e_swarm: mk(12, (ctx, box) => {
    const { cx, cy, s, bob } = box;
    const y = cy + bob * s;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const x = cx + Math.cos(a) * 2.3 * s;
      const yy = y + Math.sin(a) * 1.8 * s;
      fillGrad(ctx, x - s, yy - s, x + s, yy + s, '#6a4a70', '#3a2040', '#140818');
      ellipseBody(ctx, x, yy, 1.4 * s, 1.05 * s, ctx.fillStyle);
      drawEye(ctx, x + 0.3 * s, yy - 0.15 * s, 0.3 * s, GOTHIC.brassHi, 'glow');
    }
  }),

  e_foreman_mech: mk(22, (ctx, box) => {
    const { cx, cy, s, bob } = box;
    const y = cy + bob * s;
    softShadow(ctx, box.ox + box.W * 0.1, box.oy + box.H * 0.76, box.W * 0.8, box.H * 0.16);
    fillGrad(ctx, cx - 7 * s, y - 6 * s, cx + 7 * s, y + 7 * s, GOTHIC.brassHi, GOTHIC.brassDark, '#1a1008');
    fillRound(ctx, cx - 6 * s, y - 3.5 * s, 12 * s, 10 * s, s * 0.8, ctx.fillStyle, INK_WIDTH);
    hatchGrain(ctx, cx - 6 * s, y - 3.5 * s, 12 * s, 10 * s, 0.1, 3.5);
    fillRound(ctx, cx - 3.5 * s, y - 7.2 * s, 7 * s, 4.5 * s, s * 0.6, GOTHIC.brass, INK_WIDTH);
    fillRound(ctx, cx + 2.8 * s, y - 1.8 * s, 5.5 * s, 1.7 * s, 0.4 * s, GOTHIC.iron, INK_WIDTH);
    drawEye(ctx, cx - 1.0 * s, y - 5.0 * s, 0.5 * s, '#4a7088', 'glow');
    drawEye(ctx, cx + 1.0 * s, y - 5.0 * s, 0.5 * s, '#4a7088', 'glow');
  }),

  e_sporeweaver: mk(18, (ctx, box) => {
    const { cx, cy, s, bob } = box;
    const y = cy + bob * s;
    softShadow(ctx, box.ox + box.W * 0.15, box.oy + box.H * 0.76, box.W * 0.7, box.H * 0.16);
    emissiveCore(ctx, cx, y - 2.5 * s, 4 * s, GOTHIC.moss, 0.4);
    fillGrad(ctx, cx - 5 * s, y - 6.5 * s, cx + 5 * s, y, '#6a8a4a', '#3a5a28', '#1a2810');
    ctx.beginPath();
    ctx.ellipse(cx, y - 2.8 * s, 5.0 * s, 4.0 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, INK_WIDTH);
    hatchGrain(ctx, cx - 5 * s, y - 6 * s, 10 * s, 8 * s, 0.1, 3);
    fillRound(ctx, cx - 1.8 * s, y + 0.8 * s, 3.6 * s, 4.5 * s, s * 0.7, '#2a3a18', INK_WIDTH);
    drawEye(ctx, cx - 1.2 * s, y - 2.8 * s, 0.5 * s, GOTHIC.brassHi, 'socket');
    drawEye(ctx, cx + 1.2 * s, y - 2.8 * s, 0.5 * s, GOTHIC.brassHi, 'socket');
  }),

  e_dread_knight: mk(20, (ctx, box) => {
    humanoid(ctx, box, {
      hi: GOTHIC.ironHi, mid: GOTHIC.iron, dark: GOTHIC.obsidian, skin: '#888890',
    }, {
      iris: '#5a3a7a', eyeKind: 'socket',
      hat: (c, cx, y, s) => poly(c, [
        [cx - 3.5 * s, y + 1.8 * s], [cx, y - 2.6 * s], [cx + 3.5 * s, y + 1.8 * s],
      ], GOTHIC.ironDark, INK_WIDTH),
      weapon: (c, cx, y, s) => fillRound(c, cx + 3.2 * s, y - 4.5 * s, 1.2 * s, 9 * s, 0.3 * s, GOTHIC.iron, INK_WIDTH),
    });
  }),

  e_rift_sentinel: mk(22, (ctx, box) => {
    const { cx, cy, s, bob } = box;
    const y = cy + bob * s;
    softShadow(ctx, box.ox + box.W * 0.1, box.oy + box.H * 0.76, box.W * 0.8, box.H * 0.16);
    fillGrad(ctx, cx - 7 * s, y - 6 * s, cx + 7 * s, y + 7 * s, '#6a4a88', '#2a1840', '#0a0414');
    fillRound(ctx, cx - 5.5 * s, y - 3.5 * s, 11 * s, 9 * s, s * 0.8, ctx.fillStyle, INK_WIDTH);
    hatchGrain(ctx, cx - 5.5 * s, y - 3.5 * s, 11 * s, 9 * s, 0.1, 3.5);
    emissiveCore(ctx, cx, y - 0.8 * s, 2.8 * s, '#4a7088', 0.65);
    drawEye(ctx, cx - 1.3 * s, y - 2.5 * s, 0.5 * s, '#7fe3ff', 'glow');
    drawEye(ctx, cx + 1.3 * s, y - 2.5 * s, 0.5 * s, '#7fe3ff', 'glow');
    prepStroke(ctx, DETAIL_WIDTH, rgba('#4a7088', 0.7));
    ctx.beginPath();
    ctx.arc(cx, y - 0.8 * s, 4 * s, 0.25, Math.PI * 1.55);
    ctx.stroke();
  }),

  e_drill_colossus: mk(44, (ctx, box) => {
    const { cx, cy, s } = box;
    softShadow(ctx, box.ox + box.W * 0.15, box.oy + box.H * 0.8, box.W * 0.7, box.H * 0.14);
    fillGrad(ctx, cx - 14 * s, cy - 12 * s, cx + 14 * s, cy + 14 * s, GOTHIC.ironHi, '#6a4830', '#1a1008');
    fillRound(ctx, cx - 11 * s, cy - 7 * s, 22 * s, 18 * s, 1.8 * s, ctx.fillStyle, INK_WIDTH);
    hatchGrain(ctx, cx - 11 * s, cy - 7 * s, 22 * s, 18 * s, 0.1, 4);
    poly(ctx, [
      [cx - 3.5 * s, cy + 9 * s], [cx + 3.5 * s, cy + 9 * s], [cx, cy + 18 * s],
    ], GOTHIC.iron, INK_WIDTH);
    fillRound(ctx, cx - 5.5 * s, cy - 12 * s, 11 * s, 7 * s, s * 0.7, '#6a4830', INK_WIDTH);
    drawEye(ctx, cx - 2.2 * s, cy - 9 * s, 0.65 * s, '#c45a2e', 'glow');
    drawEye(ctx, cx + 2.2 * s, cy - 9 * s, 0.65 * s, '#c45a2e', 'glow');
  }),

  e_rootmother: mk(44, (ctx, box) => {
    const { cx, cy, s } = box;
    softShadow(ctx, box.ox + box.W * 0.15, box.oy + box.H * 0.8, box.W * 0.7, box.H * 0.14);
    fillGrad(ctx, cx - 14 * s, cy - 14 * s, cx + 14 * s, cy + 14 * s, '#5a7a3a', '#2a4018', '#0a1808');
    ctx.beginPath();
    ctx.ellipse(cx, cy, 13 * s, 15 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, INK_WIDTH);
    hatchGrain(ctx, cx - 13 * s, cy - 14 * s, 26 * s, 28 * s, 0.1, 4);
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i - 2) * 0.4;
      poly(ctx, [
        [cx, cy - 7 * s],
        [cx + Math.cos(a) * 15 * s, cy - 7 * s + Math.sin(a) * 13 * s],
        [cx + Math.cos(a + 0.2) * 9 * s, cy - 3.5 * s],
      ], '#3a5a28', DETAIL_WIDTH);
    }
    // Natural eye size — NOT giant cartoon orbs (was 2*s)
    drawEye(ctx, cx - 3.2 * s, cy - 1.5 * s, 0.7 * s, GOTHIC.brassHi, 'socket');
    drawEye(ctx, cx + 3.2 * s, cy - 1.5 * s, 0.7 * s, GOTHIC.brassHi, 'socket');
  }),

  e_tomb_lich: mk(32, (ctx, box) => {
    const { cx, cy, s, bob } = box;
    const y = cy + bob * s;
    softShadow(ctx, box.ox + box.W * 0.15, box.oy + box.H * 0.76, box.W * 0.7, box.H * 0.16);
    fillGrad(ctx, cx - 8 * s, y - 10 * s, cx + 8 * s, y + 10 * s, '#5a3a70', '#2a1838', '#0a0414');
    fillRound(ctx, cx - 6.2 * s, y - 3.5 * s, 12.4 * s, 11 * s, s * 1.2, ctx.fillStyle, INK_WIDTH);
    hatchGrain(ctx, cx - 6.2 * s, y - 3.5 * s, 12.4 * s, 11 * s, 0.1, 3.5);
    const hg = ctx.createRadialGradient(cx - s, y - 7.5 * s, 0, cx, y - 6.5 * s, 4 * s);
    hg.addColorStop(0, GOTHIC.bone);
    hg.addColorStop(1, GOTHIC.boneDark);
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.arc(cx, y - 6.5 * s, 3.8 * s, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, INK_WIDTH);
    // Brow sockets + tiny violet pinpricks
    drawEye(ctx, cx - 1.3 * s, y - 6.6 * s, 0.55 * s, '#6a3a8a', 'socket');
    drawEye(ctx, cx + 1.3 * s, y - 6.6 * s, 0.55 * s, '#6a3a8a', 'socket');
    poly(ctx, [
      [cx - 4.5 * s, y - 9.2 * s],
      [cx - 2.5 * s, y - 11.5 * s],
      [cx, y - 10 * s],
      [cx + 2.5 * s, y - 11.5 * s],
      [cx + 4.5 * s, y - 9.2 * s],
    ], GOTHIC.brass, INK_WIDTH);
  }),

  e_aethelgard: (ctx, opts = {}) => drawAethelgard(ctx, opts.ox || 0, opts.oy || 0, opts.w || 44, opts.h || 44),
  e_observatory_archon: (ctx, opts = {}) => drawAethelgard(ctx, opts.ox || 0, opts.oy || 0, opts.w || 44, opts.h || 44),
};
