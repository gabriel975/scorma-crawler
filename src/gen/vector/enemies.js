// @ts-check
import {
  ART_SCALE, INK, INK_WIDTH, DETAIL_WIDTH, rgba, prepStroke, softShadow,
  rimHighlight, emissiveCore, fillGrad, fillRound, strokeInk, detailLine,
  poly, metaBox, ellipseBody, drawEye, drawBoot,
} from './common.js';

function humanoid(ctx, box, cols, opts = {}) {
  const { cx, cy, s, bob } = box;
  const y = cy + bob * s;
  softShadow(ctx, box.ox + box.W * 0.15, box.oy + box.H * 0.7, box.W * 0.7, box.H * 0.22);
  drawBoot(ctx, cx - 2.2 * s, y + 4 * s, 2 * s, 2.2 * s, cols.dark);
  drawBoot(ctx, cx + 0.2 * s, y + 4 * s, 2 * s, 2.2 * s, cols.dark);
  fillGrad(ctx, cx - 4 * s, y - 2 * s, cx + 4 * s, y + 5 * s, cols.hi, cols.mid, cols.dark);
  fillRound(ctx, cx - 3.5 * s, y - 1.2 * s, 7 * s, 6 * s, s, ctx.fillStyle, INK_WIDTH);
  const skin = cols.skin || '#c9875f';
  const hg = ctx.createRadialGradient(cx - s, y - 4 * s, 0, cx, y - 3.5 * s, 3 * s);
  hg.addColorStop(0, skin); hg.addColorStop(1, cols.dark);
  ctx.fillStyle = hg;
  ctx.beginPath(); ctx.arc(cx, y - 3.6 * s, 2.8 * s, 0, Math.PI * 2); ctx.fill(); strokeInk(ctx, INK_WIDTH);
  if (opts.eyes !== false) {
    drawEye(ctx, cx - 1.1 * s, y - 3.7 * s, 0.75 * s, opts.iris || '#ff6b6b', opts.eyeKind || 'angry');
    drawEye(ctx, cx + 1.1 * s, y - 3.7 * s, 0.75 * s, opts.iris || '#ff6b6b', opts.eyeKind || 'angry');
  }
  if (opts.hat) opts.hat(ctx, cx, y - 5.5 * s, s);
  if (opts.weapon) opts.weapon(ctx, cx, y, s);
  rimHighlight(ctx, cx - 0.5 * s, y, 2.8 * s, 3.5 * s, 0.25);
}

function mk(size, draw) {
  return (ctx, opts = {}) => draw(ctx, metaBox(opts, size, size), opts);
}

export function drawAethelgard(ctx, ox = 0, oy = 0, tw = 44, th = 44) {
  const s = ART_SCALE;
  const cx = ox + (tw * s) / 2;
  const cy = oy + (th * s) / 2;
  softShadow(ctx, ox + tw * s * 0.15, oy + th * s * 0.7, tw * s * 0.7, th * s * 0.25);
  const rings = [
    { r: tw * s * 0.42, a: 0.95, w: 2.8 },
    { r: tw * s * 0.32, a: 0.85, w: 2.2 },
    { r: tw * s * 0.22, a: 0.75, w: 1.8 },
  ];
  for (const ring of rings) {
    prepStroke(ctx, ring.w, '#14111c');
    ctx.beginPath(); ctx.arc(cx, cy, ring.r, 0.3, Math.PI * 1.7); ctx.stroke();
    ctx.strokeStyle = rgba('#d8b25a', ring.a); ctx.lineWidth = ring.w - 0.8;
    ctx.beginPath(); ctx.arc(cx, cy, ring.r, 0.3, Math.PI * 1.7); ctx.stroke();
  }
  ctx.fillStyle = '#c9a04a'; prepStroke(ctx, DETAIL_WIDTH);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.4;
    const rr = tw * s * 0.36;
    const x = cx + Math.cos(a) * rr; const y = cy + Math.sin(a) * rr;
    ctx.beginPath();
    ctx.moveTo(x, y - 1.4 * s); ctx.lineTo(x + 1.2 * s, y + 0.8 * s); ctx.lineTo(x - 1.2 * s, y + 0.8 * s);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  emissiveCore(ctx, cx, cy, tw * s * 0.2, '#7fe3ff', 1);
  emissiveCore(ctx, cx, cy, tw * s * 0.1, '#ffffff', 1);
  const coreGrad = ctx.createRadialGradient(cx - 2 * s, cy - 2 * s, 0, cx, cy, tw * s * 0.12);
  coreGrad.addColorStop(0, '#e8f6ff'); coreGrad.addColorStop(0.5, '#7fe3ff'); coreGrad.addColorStop(1, '#3a6a9a');
  ctx.fillStyle = coreGrad;
  ctx.beginPath(); ctx.arc(cx, cy, tw * s * 0.1, 0, Math.PI * 2); ctx.fill(); strokeInk(ctx, INK_WIDTH);
  prepStroke(ctx, DETAIL_WIDTH, rgba('#b06bff', 0.9));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * tw * s * 0.14, cy + Math.sin(a) * tw * s * 0.14);
    ctx.lineTo(cx + Math.cos(a) * tw * s * 0.18, cy + Math.sin(a) * tw * s * 0.18);
    ctx.stroke();
  }
}

export const ENEMY_DRAWERS = {
  e_zombie: mk(16, (ctx, box) => humanoid(ctx, box, { hi: '#9fd3a8', mid: '#5a8a60', dark: '#2a4a30', skin: '#b8d8a0' }, { iris: '#8c1f2e' })),
  e_skeleton_archer: mk(16, (ctx, box) => {
    humanoid(ctx, box, { hi: '#e8e0d0', mid: '#b0a890', dark: '#6a6050', skin: '#d8d0c0' }, {
      iris: '#ffd35a', eyeKind: 'glow',
      weapon: (c, cx, y, s) => { fillRound(c, cx + 3 * s, y - 3 * s, 1 * s, 7 * s, 0.3 * s, '#8a7050', INK_WIDTH); detailLine(c, cx + 3.5 * s, y - 3 * s, cx + 7 * s, y - 5 * s, '#d8dde8', DETAIL_WIDTH); },
    });
  }),
  e_cult_gunner: mk(16, (ctx, box) => humanoid(ctx, box, { hi: '#ff8b8b', mid: '#8a3030', dark: '#3a1515', skin: '#e0a080' }, {
    hat: (c, cx, y, s) => fillRound(c, cx - 3 * s, y, 6 * s, 2 * s, s * 0.5, '#2a1010', INK_WIDTH),
    weapon: (c, cx, y, s) => fillRound(c, cx + 2.5 * s, y - 0.5 * s, 5 * s, 1.4 * s, 0.4 * s, '#6a7080', INK_WIDTH),
  })),
  e_cult_caster: mk(16, (ctx, box) => humanoid(ctx, box, { hi: '#c98cff', mid: '#6a3a8a', dark: '#2a1538', skin: '#d0b0e0' }, {
    iris: '#b06bff', eyeKind: 'glow',
    weapon: (c, cx, y, s) => { emissiveCore(c, cx + 4 * s, y - 2 * s, 2 * s, '#b06bff', 1); },
  })),
  e_hound: mk(16, (ctx, box) => {
    const { cx, cy, s, bob } = box; const y = cy + bob * s;
    softShadow(ctx, box.ox + box.W * 0.1, box.oy + box.H * 0.72, box.W * 0.8, box.H * 0.2);
    fillGrad(ctx, cx - 5 * s, y - 2 * s, cx + 5 * s, y + 4 * s, '#e8a3ff', '#8a4a9a', '#3a2040');
    ctx.beginPath(); ctx.ellipse(cx, y + s, 5.5 * s, 3.2 * s, 0, 0, Math.PI * 2); ctx.fill(); strokeInk(ctx, INK_WIDTH);
    ctx.beginPath(); ctx.ellipse(cx + 4 * s, y - 0.5 * s, 2.8 * s, 2.2 * s, 0.2, 0, Math.PI * 2); ctx.fill(); strokeInk(ctx, INK_WIDTH);
    drawEye(ctx, cx + 5 * s, y - 0.8 * s, 0.7 * s, '#ffd35a', 'angry');
    // legs
    for (const dx of [-3, -1, 1, 3]) fillRound(ctx, cx + dx * s - 0.5 * s, y + 3.5 * s, 1 * s, 2.5 * s, 0.3 * s, '#3a2040', DETAIL_WIDTH);
  }),
  e_crawler: mk(14, (ctx, box) => {
    const { cx, cy, s, bob } = box; const y = cy + bob * s;
    softShadow(ctx, box.ox, box.oy + box.H * 0.7, box.W, box.H * 0.25);
    fillGrad(ctx, cx - 5 * s, y - 2 * s, cx + 5 * s, y + 3 * s, '#f0e8d8', '#c0b090', '#6a6050');
    ctx.beginPath(); ctx.ellipse(cx, y + 0.5 * s, 5 * s, 2.5 * s, 0, 0, Math.PI * 2); ctx.fill(); strokeInk(ctx, INK_WIDTH);
    drawEye(ctx, cx + 3 * s, y - 0.5 * s, 1.1 * s, '#8c1f2e', 'glow');
    for (let i = 0; i < 6; i++) {
      const a = Math.PI * 0.15 + i * 0.35;
      detailLine(ctx, cx, y, cx + Math.cos(a) * 6 * s, y + Math.sin(a) * 3 * s, '#6a6050', DETAIL_WIDTH);
    }
  }),
  e_wraith: mk(16, (ctx, box) => {
    const { cx, cy, s, bob } = box; const y = cy + bob * s;
    emissiveCore(ctx, cx, y, 6 * s, '#9fd3a8', 0.55);
    fillGrad(ctx, cx - 4 * s, y - 5 * s, cx + 4 * s, y + 6 * s, rgba('#c8e8d0', 0.9), rgba('#5a8a70', 0.7), rgba('#1a2a20', 0.3));
    ctx.beginPath();
    ctx.moveTo(cx, y - 5 * s); ctx.quadraticCurveTo(cx + 5 * s, y, cx + 3 * s, y + 6 * s);
    ctx.quadraticCurveTo(cx, y + 3 * s, cx - 3 * s, y + 6 * s); ctx.quadraticCurveTo(cx - 5 * s, y, cx, y - 5 * s);
    ctx.fill(); strokeInk(ctx, INK_WIDTH);
    drawEye(ctx, cx - 1.2 * s, y - 1.5 * s, 0.8 * s, '#7fe3ff', 'glow');
    drawEye(ctx, cx + 1.2 * s, y - 1.5 * s, 0.8 * s, '#7fe3ff', 'glow');
  }),
  e_drone: mk(12, (ctx, box) => {
    const { cx, cy, s, bob } = box; const y = cy + bob * s;
    softShadow(ctx, box.ox + 2 * s, box.oy + box.H * 0.7, box.W * 0.7, box.H * 0.2);
    fillGrad(ctx, cx - 4 * s, y - 3 * s, cx + 4 * s, y + 3 * s, '#ffb469', '#8a5030', '#3a2010');
    ellipseBody(ctx, cx, y, 4 * s, 2.8 * s, ctx.fillStyle);
    emissiveCore(ctx, cx, y, 1.8 * s, '#7fe3ff', 1);
    fillRound(ctx, cx - 5.5 * s, y - 0.5 * s, 2 * s, 1 * s, 0.3 * s, '#6a7080', DETAIL_WIDTH);
    fillRound(ctx, cx + 3.5 * s, y - 0.5 * s, 2 * s, 1 * s, 0.3 * s, '#6a7080', DETAIL_WIDTH);
  }),
  e_turret: mk(16, (ctx, box) => {
    const { cx, cy, s } = box;
    softShadow(ctx, box.ox + 2 * s, box.oy + box.H * 0.7, box.W * 0.7, box.H * 0.22);
    fillRound(ctx, cx - 5 * s, cy + 2 * s, 10 * s, 3.5 * s, 0.6 * s, '#4a4854', INK_WIDTH);
    fillGrad(ctx, cx - 4 * s, cy - 3 * s, cx + 4 * s, cy + 3 * s, '#ffb469', '#8a5030', '#3a2010');
    ellipseBody(ctx, cx, cy, 4 * s, 3.5 * s, ctx.fillStyle);
    fillRound(ctx, cx + 2 * s, cy - 1 * s, 5 * s, 1.6 * s, 0.4 * s, '#6a7080', INK_WIDTH);
    emissiveCore(ctx, cx - 1 * s, cy - 1 * s, 1.5 * s, '#ff6b3a', 0.9);
  }),
  e_target_dummy: mk(16, (ctx, box) => {
    const { cx, cy, s } = box;
    softShadow(ctx, box.ox + 2 * s, box.oy + box.H * 0.75, box.W * 0.7, box.H * 0.18);
    fillRound(ctx, cx - 1 * s, cy + 2 * s, 2 * s, 4 * s, 0.4 * s, '#6a5030', INK_WIDTH);
    fillGrad(ctx, cx - 4 * s, cy - 4 * s, cx + 4 * s, cy + 2 * s, '#d8dde8', '#8a9098', '#4a5060');
    ellipseBody(ctx, cx, cy - 1 * s, 4 * s, 4.5 * s, ctx.fillStyle);
    prepStroke(ctx, 2, '#8c1f2e');
    ctx.beginPath(); ctx.moveTo(cx - 2 * s, cy - 3 * s); ctx.lineTo(cx + 2 * s, cy + 1 * s);
    ctx.moveTo(cx + 2 * s, cy - 3 * s); ctx.lineTo(cx - 2 * s, cy + 1 * s); ctx.stroke();
  }),
  e_golem: mk(22, (ctx, box) => {
    const { cx, cy, s, bob } = box; const y = cy + bob * s;
    softShadow(ctx, box.ox + box.W * 0.1, box.oy + box.H * 0.75, box.W * 0.8, box.H * 0.18);
    fillGrad(ctx, cx - 7 * s, y - 5 * s, cx + 7 * s, y + 7 * s, '#ffb469', '#8a5030', '#3a2010');
    fillRound(ctx, cx - 6 * s, y - 3 * s, 12 * s, 10 * s, s * 1.2, ctx.fillStyle, INK_WIDTH);
    fillRound(ctx, cx - 4 * s, y - 7 * s, 8 * s, 5 * s, s, '#c08050', INK_WIDTH);
    emissiveCore(ctx, cx, y, 3 * s, '#ff8c5a', 0.8);
    for (const dx of [-4, 4]) fillRound(ctx, cx + dx * s - 1.5 * s, y + 5 * s, 3 * s, 4 * s, 0.6 * s, '#5a4030', INK_WIDTH);
  }),
  e_swarm: mk(12, (ctx, box) => {
    const { cx, cy, s, bob } = box; const y = cy + bob * s;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const x = cx + Math.cos(a) * 2.5 * s; const yy = y + Math.sin(a) * 2 * s;
      fillGrad(ctx, x - s, yy - s, x + s, yy + s, '#e8a3ff', '#6a3a7a', '#2a1030');
      ellipseBody(ctx, x, yy, 1.6 * s, 1.2 * s, ctx.fillStyle);
      drawEye(ctx, x + 0.4 * s, yy - 0.2 * s, 0.35 * s, '#ffd35a', 'glow');
    }
  }),
  e_foreman_mech: mk(22, (ctx, box) => {
    const { cx, cy, s, bob } = box; const y = cy + bob * s;
    softShadow(ctx, box.ox + box.W * 0.1, box.oy + box.H * 0.75, box.W * 0.8, box.H * 0.18);
    fillGrad(ctx, cx - 7 * s, y - 6 * s, cx + 7 * s, y + 7 * s, '#d8b25a', '#8a6030', '#3a2010');
    fillRound(ctx, cx - 6.5 * s, y - 4 * s, 13 * s, 11 * s, s, ctx.fillStyle, INK_WIDTH);
    fillRound(ctx, cx - 4 * s, y - 8 * s, 8 * s, 5 * s, s * 0.8, '#c9a04a', INK_WIDTH);
    fillRound(ctx, cx + 3 * s, y - 2 * s, 6 * s, 2 * s, 0.5 * s, '#6a7080', INK_WIDTH);
    emissiveCore(ctx, cx - 1 * s, y - 1 * s, 2.5 * s, '#7fe3ff', 1);
  }),
  e_sporeweaver: mk(18, (ctx, box) => {
    const { cx, cy, s, bob } = box; const y = cy + bob * s;
    softShadow(ctx, box.ox + box.W * 0.15, box.oy + box.H * 0.75, box.W * 0.7, box.H * 0.18);
    emissiveCore(ctx, cx, y - 3 * s, 5 * s, '#7dce6b', 0.6);
    fillGrad(ctx, cx - 5 * s, y - 7 * s, cx + 5 * s, y, '#b8ff7a', '#4a8a3a', '#2a4a20');
    ctx.beginPath(); ctx.ellipse(cx, y - 3 * s, 5.5 * s, 4.5 * s, 0, 0, Math.PI * 2); ctx.fill(); strokeInk(ctx, INK_WIDTH);
    fillRound(ctx, cx - 2 * s, y + 1 * s, 4 * s, 5 * s, s, '#3a5a2a', INK_WIDTH);
    drawEye(ctx, cx - 1.5 * s, y - 3 * s, 0.9 * s, '#ffd35a', 'glow');
    drawEye(ctx, cx + 1.5 * s, y - 3 * s, 0.9 * s, '#ffd35a', 'glow');
  }),
  e_dread_knight: mk(20, (ctx, box) => {
    humanoid(ctx, box, { hi: '#9fa7b3', mid: '#4a5060', dark: '#1a1e28', skin: '#c0c0c8' }, {
      iris: '#b06bff', eyeKind: 'glow',
      hat: (c, cx, y, s) => poly(c, [[cx - 4 * s, y + 2 * s], [cx, y - 3 * s], [cx + 4 * s, y + 2 * s]], '#2a2e38', INK_WIDTH),
      weapon: (c, cx, y, s) => fillRound(c, cx + 3.5 * s, y - 5 * s, 1.4 * s, 10 * s, 0.4 * s, '#6a7080', INK_WIDTH),
    });
  }),
  e_rift_sentinel: mk(22, (ctx, box) => {
    const { cx, cy, s, bob } = box; const y = cy + bob * s;
    softShadow(ctx, box.ox + box.W * 0.1, box.oy + box.H * 0.75, box.W * 0.8, box.H * 0.18);
    fillGrad(ctx, cx - 7 * s, y - 6 * s, cx + 7 * s, y + 7 * s, '#c98cff', '#5a3a8a', '#1a0a2a');
    fillRound(ctx, cx - 6 * s, y - 4 * s, 12 * s, 10 * s, s, ctx.fillStyle, INK_WIDTH);
    emissiveCore(ctx, cx, y - 1 * s, 4 * s, '#7fe3ff', 1);
    prepStroke(ctx, DETAIL_WIDTH, '#7fe3ff');
    ctx.beginPath(); ctx.arc(cx, y - 1 * s, 5 * s, 0.2, Math.PI * 1.6); ctx.stroke();
  }),
  e_drill_colossus: mk(44, (ctx, box) => {
    const { cx, cy, s } = box;
    softShadow(ctx, box.ox + box.W * 0.15, box.oy + box.H * 0.78, box.W * 0.7, box.H * 0.15);
    fillGrad(ctx, cx - 14 * s, cy - 12 * s, cx + 14 * s, cy + 14 * s, '#ffb469', '#8a5030', '#2a1510');
    fillRound(ctx, cx - 12 * s, cy - 8 * s, 24 * s, 20 * s, 2 * s, ctx.fillStyle, INK_WIDTH);
    // Drill cone
    poly(ctx, [[cx - 4 * s, cy + 10 * s], [cx + 4 * s, cy + 10 * s], [cx, cy + 20 * s]], '#6a7080', INK_WIDTH);
    emissiveCore(ctx, cx, cy - 2 * s, 6 * s, '#ff8c5a', 1);
    fillRound(ctx, cx - 6 * s, cy - 14 * s, 12 * s, 8 * s, s, '#c08050', INK_WIDTH);
  }),
  e_rootmother: mk(44, (ctx, box) => {
    const { cx, cy, s } = box;
    softShadow(ctx, box.ox + box.W * 0.15, box.oy + box.H * 0.78, box.W * 0.7, box.H * 0.15);
    fillGrad(ctx, cx - 14 * s, cy - 14 * s, cx + 14 * s, cy + 14 * s, '#7dce6b', '#3a6a2a', '#1a3010');
    ctx.beginPath(); ctx.ellipse(cx, cy, 14 * s, 16 * s, 0, 0, Math.PI * 2); ctx.fill(); strokeInk(ctx, INK_WIDTH);
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i - 2) * 0.4;
      poly(ctx, [
        [cx, cy - 8 * s],
        [cx + Math.cos(a) * 16 * s, cy - 8 * s + Math.sin(a) * 14 * s],
        [cx + Math.cos(a + 0.2) * 10 * s, cy - 4 * s],
      ], '#4a8a3a', DETAIL_WIDTH);
    }
    drawEye(ctx, cx - 4 * s, cy - 2 * s, 2 * s, '#ffd35a', 'glow');
    drawEye(ctx, cx + 4 * s, cy - 2 * s, 2 * s, '#ffd35a', 'glow');
  }),
  e_tomb_lich: mk(32, (ctx, box) => {
    const { cx, cy, s, bob } = box; const y = cy + bob * s;
    softShadow(ctx, box.ox + box.W * 0.15, box.oy + box.H * 0.75, box.W * 0.7, box.H * 0.18);
    fillGrad(ctx, cx - 8 * s, y - 10 * s, cx + 8 * s, y + 10 * s, '#c98cff', '#4a2a6a', '#1a0a28');
    fillRound(ctx, cx - 7 * s, y - 4 * s, 14 * s, 12 * s, s * 1.5, ctx.fillStyle, INK_WIDTH);
    // Skull
    const hg = ctx.createRadialGradient(cx - s, y - 8 * s, 0, cx, y - 7 * s, 5 * s);
    hg.addColorStop(0, '#e8e0d0'); hg.addColorStop(1, '#8a8090');
    ctx.fillStyle = hg;
    ctx.beginPath(); ctx.arc(cx, y - 7 * s, 4.5 * s, 0, Math.PI * 2); ctx.fill(); strokeInk(ctx, INK_WIDTH);
    drawEye(ctx, cx - 1.8 * s, y - 7.2 * s, 1.1 * s, '#b06bff', 'glow');
    drawEye(ctx, cx + 1.8 * s, y - 7.2 * s, 1.1 * s, '#b06bff', 'glow');
    // Crown
    poly(ctx, [[cx - 5 * s, y - 10 * s], [cx - 3 * s, y - 13 * s], [cx, y - 11 * s], [cx + 3 * s, y - 13 * s], [cx + 5 * s, y - 10 * s]], '#d8b25a', INK_WIDTH);
  }),
  e_aethelgard: (ctx, opts = {}) => drawAethelgard(ctx, opts.ox || 0, opts.oy || 0, opts.w || 44, opts.h || 44),
  e_observatory_archon: (ctx, opts = {}) => drawAethelgard(ctx, opts.ox || 0, opts.oy || 0, opts.w || 44, opts.h || 44),
};
