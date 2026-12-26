// @ts-check
/**
 * Dark-gothic props, traps, containers — weathered iron, stone, brass.
 */
import {
  ART_SCALE, INK, INK_WIDTH, DETAIL_WIDTH, GOTHIC, rgba, prepStroke, softShadow,
  rimHighlight, emissiveCore, fillGrad, fillRound, strokeInk, detailLine,
  poly, metaBox, ellipseBody, hatchGrain,
} from './common.js';

const mk = (w, h, draw) => (ctx, opts = {}) => draw(ctx, metaBox(opts, w, h), opts);

function crateLike(ctx, box, col) {
  const { cx, cy, s, W, H, ox, oy } = box;
  softShadow(ctx, ox + W * 0.1, oy + H * 0.7, W * 0.8, H * 0.22);
  fillGrad(ctx, ox, oy, ox + W, oy + H, col[0], col[1], col[2]);
  fillRound(ctx, cx - 5 * s, cy - 4.5 * s, 10 * s, 10 * s, s * 0.45, ctx.fillStyle, INK_WIDTH);
  hatchGrain(ctx, cx - 5 * s, cy - 4.5 * s, 10 * s, 10 * s, 0.1, 3);
  detailLine(ctx, cx - 5 * s, cy, cx + 5 * s, cy, rgba('#000', 0.4), DETAIL_WIDTH);
  detailLine(ctx, cx, cy - 4.5 * s, cx, cy + 5.5 * s, rgba('#000', 0.4), DETAIL_WIDTH);
  rimHighlight(ctx, cx - s, cy - s, 4 * s, 4 * s, 0.2);
}

export const PROP_DRAWERS = {
  crate: mk(16, 16, (ctx, b) => crateLike(ctx, b, ['#c9a06a', '#8a6030', '#3a2010'])),
  barrel: mk(16, 16, (ctx, b) => {
    const { cx, cy, s, ox, oy, W, H } = b;
    softShadow(ctx, ox + W * 0.15, oy + H * 0.72, W * 0.7, H * 0.2);
    fillGrad(ctx, cx - 4 * s, cy - 6 * s, cx + 4 * s, cy + 6 * s, '#c45a2e', '#6a3018', '#2a1008');
    fillRound(ctx, cx - 4 * s, cy - 5.5 * s, 8 * s, 11 * s, s, ctx.fillStyle, INK_WIDTH);
    for (const yy of [-2, 1, 4]) detailLine(ctx, cx - 3.5 * s, cy + yy * s, cx + 3.5 * s, cy + yy * s, rgba('#000', 0.4), DETAIL_WIDTH);
  }),
  bones: mk(16, 16, (ctx, b) => {
    const { cx, cy, s, ox, oy, W, H } = b;
    softShadow(ctx, ox + W * 0.15, oy + H * 0.75, W * 0.7, H * 0.18);
    fillRound(ctx, cx - 5 * s, cy - s, 10 * s, 2 * s, 0.6 * s, '#e8e0d0', INK_WIDTH);
    fillRound(ctx, cx - s, cy - 4 * s, 2 * s, 8 * s, 0.5 * s, '#d8d0c0', INK_WIDTH);
    ellipseBody(ctx, cx + 3 * s, cy - 3 * s, 2.2 * s, 1.8 * s, '#e8e0d0');
  }),
  candles: mk(16, 16, (ctx, b) => {
    const { cx, cy, s, ox, oy, W, H } = b;
    softShadow(ctx, ox + W * 0.2, oy + H * 0.75, W * 0.6, H * 0.18);
    for (const dx of [-3, 0, 3]) {
      fillRound(ctx, cx + dx * s - 0.8 * s, cy - 1 * s, 1.6 * s, 5 * s, 0.4 * s, '#e8e0d0', INK_WIDTH);
      emissiveCore(ctx, cx + dx * s, cy - 2.5 * s, 1.6 * s, '#ff8c5a', 1);
    }
  }),
  chest: mk(16, 16, (ctx, b) => {
    const { cx, cy, s, ox, oy, W, H, frame } = b;
    softShadow(ctx, ox + W * 0.1, oy + H * 0.72, W * 0.8, H * 0.2);
    const locked = frame === 2; const open = frame === 1;
    fillGrad(ctx, cx - 6 * s, cy - 3 * s, cx + 6 * s, cy + 5 * s, '#d8b25a', '#8a6020', '#3a2008');
    fillRound(ctx, cx - 5.5 * s, cy - (open ? 1 : 2) * s, 11 * s, 7 * s, s * 0.5, ctx.fillStyle, INK_WIDTH);
    if (open) {
      fillRound(ctx, cx - 5.5 * s, cy - 5 * s, 11 * s, 3.5 * s, s * 0.4, '#c9a04a', INK_WIDTH);
      emissiveCore(ctx, cx, cy + s, 2 * s, '#ffd35a', 0.7);
    } else {
      fillRound(ctx, cx - 1 * s, cy, 2 * s, 2 * s, 0.3 * s, locked ? '#8c1f2e' : '#ffd35a', DETAIL_WIDTH);
    }
  }),
  mushroom: mk(16, 16, (ctx, b) => {
    const { cx, cy, s, ox, oy, W, H } = b;
    softShadow(ctx, ox + W * 0.2, oy + H * 0.75, W * 0.6, H * 0.18);
    fillRound(ctx, cx - 1.2 * s, cy, 2.4 * s, 5 * s, 0.6 * s, '#e8e0d0', INK_WIDTH);
    fillGrad(ctx, cx - 5 * s, cy - 5 * s, cx + 5 * s, cy, '#ff6b8a', '#8c1f2e', '#4a1018');
    ctx.beginPath(); ctx.ellipse(cx, cy - 2 * s, 5 * s, 3.2 * s, 0, 0, Math.PI * 2); ctx.fill(); strokeInk(ctx, INK_WIDTH);
  }),
  glowshroom: mk(16, 16, (ctx, b) => {
    const { cx, cy, s } = b;
    emissiveCore(ctx, cx, cy - 2 * s, 5 * s, '#7fe3ff', 0.7);
    fillRound(ctx, cx - 1 * s, cy, 2 * s, 5 * s, 0.5 * s, '#c8e8f0', INK_WIDTH);
    ellipseBody(ctx, cx, cy - 2 * s, 4.5 * s, 3 * s, '#7fe3ff');
  }),
  urn: mk(16, 16, (ctx, b) => {
    const { cx, cy, s, ox, oy, W, H } = b;
    softShadow(ctx, ox + W * 0.2, oy + H * 0.75, W * 0.6, H * 0.18);
    fillGrad(ctx, cx - 4 * s, cy - 5 * s, cx + 4 * s, cy + 5 * s, '#c9a06a', '#6a4030', '#2a1810');
    ctx.beginPath(); ctx.moveTo(cx - 2 * s, cy - 5 * s); ctx.lineTo(cx + 2 * s, cy - 5 * s);
    ctx.lineTo(cx + 3.5 * s, cy + 5 * s); ctx.lineTo(cx - 3.5 * s, cy + 5 * s); ctx.closePath();
    ctx.fill(); strokeInk(ctx, INK_WIDTH);
  }),
  pillar: mk(16, 16, (ctx, b) => {
    const { cx, cy, s, ox, oy, W, H } = b;
    softShadow(ctx, ox + W * 0.2, oy + H * 0.8, W * 0.6, H * 0.15);
    fillGrad(ctx, cx - 3 * s, cy - 7 * s, cx + 3 * s, cy + 7 * s, '#b0b0b8', '#6a6a70', '#2a2a30');
    fillRound(ctx, cx - 2.5 * s, cy - 6 * s, 5 * s, 12 * s, 0.4 * s, ctx.fillStyle, INK_WIDTH);
    fillRound(ctx, cx - 3.5 * s, cy - 7 * s, 7 * s, 2 * s, 0.3 * s, '#8a8a90', INK_WIDTH);
    fillRound(ctx, cx - 3.5 * s, cy + 5 * s, 7 * s, 2 * s, 0.3 * s, '#8a8a90', INK_WIDTH);
  }),
  sarcophagus: mk(16, 16, (ctx, b) => {
    const { cx, cy, s, ox, oy, W, H } = b;
    softShadow(ctx, ox + W * 0.1, oy + H * 0.75, W * 0.8, H * 0.18);
    fillGrad(ctx, cx - 6 * s, cy - 3 * s, cx + 6 * s, cy + 4 * s, '#8a8090', '#4a4050', '#1a1520');
    fillRound(ctx, cx - 6 * s, cy - 2.5 * s, 12 * s, 6 * s, s * 0.5, ctx.fillStyle, INK_WIDTH);
    emissiveCore(ctx, cx, cy, 1.5 * s, '#b06bff', 0.5);
  }),
  minecart: mk(16, 16, (ctx, b) => {
    const { cx, cy, s, ox, oy, W, H } = b;
    softShadow(ctx, ox + W * 0.1, oy + H * 0.75, W * 0.8, H * 0.18);
    fillRound(ctx, cx - 5.5 * s, cy - 2 * s, 11 * s, 5 * s, 0.5 * s, '#6a7080', INK_WIDTH);
    ellipseBody(ctx, cx - 3.5 * s, cy + 4 * s, 1.5 * s, 1.5 * s, '#3a3a40');
    ellipseBody(ctx, cx + 3.5 * s, cy + 4 * s, 1.5 * s, 1.5 * s, '#3a3a40');
  }),
  scrap: mk(16, 16, (ctx, b) => {
    const { cx, cy, s } = b;
    softShadow(ctx, b.ox + b.W * 0.2, b.oy + b.H * 0.75, b.W * 0.6, b.H * 0.18);
    for (let i = 0; i < 4; i++) {
      const a = i * 0.9;
      fillRound(ctx, cx + Math.cos(a) * 2 * s - 1.5 * s, cy + Math.sin(a) * 2 * s - s, 3 * s, 2 * s, 0.3 * s, '#8a9098', DETAIL_WIDTH);
    }
  }),
  root: mk(16, 16, (ctx, b) => {
    const { cx, cy, s } = b;
    prepStroke(ctx, 2.5, '#3a5a2a');
    ctx.beginPath(); ctx.moveTo(cx, cy + 6 * s);
    ctx.bezierCurveTo(cx - 4 * s, cy + 2 * s, cx + 3 * s, cy - 2 * s, cx - 2 * s, cy - 6 * s); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx, cy + 4 * s);
    ctx.bezierCurveTo(cx + 5 * s, cy, cx - 1 * s, cy - 3 * s, cx + 4 * s, cy - 5 * s); ctx.stroke();
  }),
  pod: mk(16, 16, (ctx, b) => {
    const { cx, cy, s } = b;
    softShadow(ctx, b.ox + b.W * 0.2, b.oy + b.H * 0.75, b.W * 0.6, b.H * 0.18);
    fillGrad(ctx, cx - 4 * s, cy - 5 * s, cx + 4 * s, cy + 5 * s, '#7dce6b', '#3a6a2a', '#1a3010');
    ellipseBody(ctx, cx, cy, 4 * s, 5 * s, ctx.fillStyle);
    emissiveCore(ctx, cx, cy - s, 1.5 * s, '#b8ff7a', 0.6);
  }),
  lamp_post: mk(16, 16, (ctx, b) => {
    // Wrought-iron lantern
    const { cx, cy, s } = b;
    fillRound(ctx, cx - 0.65 * s, cy - 1.5 * s, 1.3 * s, 7.5 * s, 0.25 * s, GOTHIC.ironDark, INK_WIDTH);
    fillRound(ctx, cx - 2.2 * s, cy - 5.2 * s, 4.4 * s, 3.2 * s, 0.35 * s, GOTHIC.iron, INK_WIDTH);
    emissiveCore(ctx, cx, cy - 3.6 * s, 2.4 * s, GOTHIC.brassHi, 0.75);
    ellipseBody(ctx, cx, cy - 3.6 * s, 1.4 * s, 1.4 * s, '#c9a04a');
    hatchGrain(ctx, cx - 2.2 * s, cy - 5.2 * s, 4.4 * s, 8 * s, 0.1, 2.8);
  }),
  rail: mk(16, 16, (ctx, b) => {
    const { cy, s, ox, W } = b;
    fillRound(ctx, ox + s, cy - s, W - 2 * s, 2 * s, 0.3 * s, '#6a7080', INK_WIDTH);
    for (let i = 0; i < 4; i++) fillRound(ctx, ox + 2 * s + i * 3.5 * s, cy - 2.5 * s, 1 * s, 5 * s, 0.2 * s, '#4a4854', DETAIL_WIDTH);
  }),
  generator: mk(24, 24, (ctx, b) => {
    const { cx, cy, s } = b;
    softShadow(ctx, b.ox + b.W * 0.1, b.oy + b.H * 0.75, b.W * 0.8, b.H * 0.18);
    fillGrad(ctx, cx - 8 * s, cy - 7 * s, cx + 8 * s, cy + 7 * s, '#ffb469', '#8a5030', '#3a2010');
    fillRound(ctx, cx - 8 * s, cy - 6 * s, 16 * s, 12 * s, s, ctx.fillStyle, INK_WIDTH);
    emissiveCore(ctx, cx, cy - s, 3 * s, '#7fe3ff', 1);
  }),
  lift: mk(32, 32, (ctx, b) => {
    const { cx, cy, s, W, H, ox, oy } = b;
    softShadow(ctx, ox + W * 0.1, oy + H * 0.8, W * 0.8, H * 0.12);
    fillRound(ctx, cx - 12 * s, cy - 10 * s, 24 * s, 20 * s, s, '#5a5864', INK_WIDTH);
    fillRound(ctx, cx - 10 * s, cy - 8 * s, 20 * s, 14 * s, s * 0.5, '#3a3844', DETAIL_WIDTH);
    emissiveCore(ctx, cx, cy, 4 * s, '#ffd35a', 0.4);
  }),
  hatch: mk(16, 16, (ctx, b) => {
    const { cx, cy, s } = b;
    softShadow(ctx, b.ox + b.W * 0.15, b.oy + b.H * 0.7, b.W * 0.7, b.H * 0.2);
    fillRound(ctx, cx - 6 * s, cy - 5 * s, 12 * s, 10 * s, s * 0.5, '#4a4854', INK_WIDTH);
    prepStroke(ctx, 2, '#2a2834');
    ctx.beginPath(); ctx.arc(cx, cy, 3 * s, 0, Math.PI * 2); ctx.stroke();
  }),
  gate: mk(32, 24, (ctx, b) => {
    const { cx, cy, s, W, H, ox, oy } = b;
    softShadow(ctx, ox + W * 0.1, oy + H * 0.8, W * 0.8, H * 0.15);
    fillGrad(ctx, ox, oy, ox + W, oy + H, '#8a8090', '#4a4050', '#1a1520');
    fillRound(ctx, cx - 14 * s, cy - 10 * s, 28 * s, 20 * s, s, ctx.fillStyle, INK_WIDTH);
    for (let i = 0; i < 5; i++) detailLine(ctx, cx - 12 * s + i * 6 * s, cy - 8 * s, cx - 12 * s + i * 6 * s, cy + 8 * s, rgba('#000', 0.4), DETAIL_WIDTH);
  }),
  vault_door: mk(16, 16, (ctx, b) => {
    const { cx, cy, s } = b;
    softShadow(ctx, b.ox + b.W * 0.15, b.oy + b.H * 0.75, b.W * 0.7, b.H * 0.18);
    fillGrad(ctx, cx - 6 * s, cy - 6 * s, cx + 6 * s, cy + 6 * s, '#d8b25a', '#8a6020', '#3a2008');
    fillRound(ctx, cx - 6 * s, cy - 6 * s, 12 * s, 12 * s, s * 0.5, ctx.fillStyle, INK_WIDTH);
    prepStroke(ctx, 2, '#2a1810'); ctx.beginPath(); ctx.arc(cx, cy, 3 * s, 0, Math.PI * 2); ctx.stroke();
    emissiveCore(ctx, cx, cy, 1.5 * s, '#ffd35a', 0.6);
  }),
  stone_wall: mk(16, 16, (ctx, b) => {
    const { cx, cy, s } = b;
    fillGrad(ctx, b.ox, b.oy, b.ox + b.W, b.oy + b.H, '#8a8490', '#4a4854', '#2a2834');
    fillRound(ctx, cx - 6 * s, cy - 6 * s, 12 * s, 12 * s, 0.5 * s, ctx.fillStyle, INK_WIDTH);
  }),
  cracked_wall: mk(16, 16, (ctx, b) => {
    const { cx, cy, s } = b;
    fillGrad(ctx, b.ox, b.oy, b.ox + b.W, b.oy + b.H, '#8a8490', '#4a4854', '#2a2834');
    fillRound(ctx, cx - 6 * s, cy - 6 * s, 12 * s, 12 * s, 0.5 * s, ctx.fillStyle, INK_WIDTH);
    prepStroke(ctx, DETAIL_WIDTH, rgba('#000', 0.55));
    ctx.beginPath(); ctx.moveTo(cx - 3 * s, cy - 4 * s); ctx.lineTo(cx + 2 * s, cy + 4 * s); ctx.stroke();
  }),
  trap: mk(12, 12, (ctx, b) => {
    // High-contrast readable trap jaws (clear at gameplay zoom)
    const { cx, cy, s } = b;
    softShadow(ctx, b.ox + b.W * 0.15, b.oy + b.H * 0.7, b.W * 0.7, b.H * 0.22);
    fillRound(ctx, cx - 4.5 * s, cy - 0.6 * s, 9 * s, 2.2 * s, 0.35 * s, GOTHIC.ironDark, INK_WIDTH);
    hatchGrain(ctx, cx - 4.5 * s, cy - 3.5 * s, 9 * s, 5 * s, 0.1, 2.5);
    poly(ctx, [[cx - 3.5 * s, cy - 0.5 * s], [cx - 2.2 * s, cy - 4.2 * s], [cx - 0.8 * s, cy - 0.5 * s]], GOTHIC.bone, INK_WIDTH);
    poly(ctx, [[cx + 0.8 * s, cy - 0.5 * s], [cx + 2.2 * s, cy - 4.2 * s], [cx + 3.5 * s, cy - 0.5 * s]], GOTHIC.bone, INK_WIDTH);
    // Crimson danger glint
    emissiveCore(ctx, cx, cy + 0.3 * s, 1.2 * s, GOTHIC.crimsonHi, 0.55);
  }),
  flare: mk(5, 6, (ctx, b) => {
    fillRound(ctx, b.cx - b.W * 0.2, b.cy - b.H * 0.3, b.W * 0.4, b.H * 0.7, b.W * 0.1, '#d8dde8', DETAIL_WIDTH);
    emissiveCore(ctx, b.cx, b.cy - b.H * 0.3, b.W * 0.4, '#ff8c5a', 1);
  }),
  thorn_zone: mk(24, 24, (ctx, b) => {
    const { cx, cy, s } = b;
    emissiveCore(ctx, cx, cy, 10 * s, '#7dce6b', 0.45);
    prepStroke(ctx, 2, rgba('#4a8a3a', 0.8));
    ctx.beginPath(); ctx.arc(cx, cy, 9 * s, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      poly(ctx, [
        [cx + Math.cos(a) * 4 * s, cy + Math.sin(a) * 4 * s],
        [cx + Math.cos(a) * 10 * s, cy + Math.sin(a) * 10 * s],
        [cx + Math.cos(a + 0.15) * 5 * s, cy + Math.sin(a + 0.15) * 5 * s],
      ], '#5a9a3a', DETAIL_WIDTH);
    }
  }),
  lorepage: mk(7, 8, (ctx, b) => {
    fillRound(ctx, b.ox + b.s * 0.5, b.oy + b.s * 0.5, b.W - b.s, b.H - b.s, 0.3 * b.s, '#e8e0d0', DETAIL_WIDTH);
    detailLine(ctx, b.cx - b.W * 0.25, b.cy - b.H * 0.15, b.cx + b.W * 0.25, b.cy - b.H * 0.15, '#8a8090', 1);
    detailLine(ctx, b.cx - b.W * 0.25, b.cy, b.cx + b.W * 0.2, b.cy, '#8a8090', 1);
  }),
  key_item: mk(8, 8, (ctx, b) => {
    fillRound(ctx, b.cx - b.W * 0.15, b.cy - b.H * 0.1, b.W * 0.55, b.H * 0.25, b.H * 0.08, '#d8b25a', DETAIL_WIDTH);
    ctx.beginPath(); ctx.arc(b.cx - b.W * 0.15, b.cy, b.W * 0.22, 0, Math.PI * 2);
    ctx.fillStyle = '#d8b25a'; ctx.fill(); strokeInk(ctx, DETAIL_WIDTH);
  }),
  credit_icon: mk(8, 8, (ctx, b) => {
    ellipseBody(ctx, b.cx, b.cy, b.W * 0.35, b.H * 0.35, '#d8b25a');
    prepStroke(ctx, DETAIL_WIDTH, '#8a6020');
    ctx.beginPath(); ctx.arc(b.cx, b.cy, b.W * 0.18, 0, Math.PI * 2); ctx.stroke();
  }),
  pickup_bag: mk(16, 16, (ctx, b) => {
    const { cx, cy, s } = b;
    softShadow(ctx, b.ox + b.W * 0.2, b.oy + b.H * 0.75, b.W * 0.6, b.H * 0.18);
    fillGrad(ctx, cx - 4 * s, cy - 4 * s, cx + 4 * s, cy + 5 * s, '#c9a06a', '#6a4030', '#2a1810');
    fillRound(ctx, cx - 4 * s, cy - 2 * s, 8 * s, 7 * s, s, ctx.fillStyle, INK_WIDTH);
    fillRound(ctx, cx - 1.5 * s, cy - 4 * s, 3 * s, 2 * s, 0.4 * s, '#8a6030', DETAIL_WIDTH);
  }),
  jammed_door: mk(16, 16, (ctx, b) => {
    const { cx, cy, s } = b;
    fillGrad(ctx, cx - 6 * s, cy - 7 * s, cx + 6 * s, cy + 7 * s, '#8a6a4a', '#4a3020', '#1a1008');
    fillRound(ctx, cx - 5.5 * s, cy - 6.5 * s, 11 * s, 13 * s, 0.5 * s, ctx.fillStyle, INK_WIDTH);
    fillRound(ctx, cx + 2 * s, cy, 1.5 * s, 1.5 * s, 0.3 * s, '#d8b25a', DETAIL_WIDTH);
    prepStroke(ctx, DETAIL_WIDTH, rgba('#ff8c5a', 0.8));
    ctx.beginPath(); ctx.moveTo(cx - 3 * s, cy - 2 * s); ctx.lineTo(cx + 1 * s, cy + 3 * s); ctx.stroke();
  }),
  seed_pod: mk(16, 16, (ctx, b) => {
    const { cx, cy, s } = b;
    fillGrad(ctx, cx - 4 * s, cy - 4 * s, cx + 4 * s, cy + 4 * s, '#b8ff7a', '#4a8a3a', '#1a3010');
    ellipseBody(ctx, cx, cy, 4 * s, 4.5 * s, ctx.fillStyle);
  }),
  power_switch_off: mk(16, 16, (ctx, b) => {
    const { cx, cy, s } = b;
    fillRound(ctx, cx - 4 * s, cy - 5 * s, 8 * s, 10 * s, 0.5 * s, '#4a4854', INK_WIDTH);
    fillRound(ctx, cx - 1.5 * s, cy - 1 * s, 3 * s, 4 * s, 0.4 * s, '#8c1f2e', INK_WIDTH);
  }),
  power_switch_on: mk(16, 16, (ctx, b) => {
    const { cx, cy, s } = b;
    fillRound(ctx, cx - 4 * s, cy - 5 * s, 8 * s, 10 * s, 0.5 * s, '#4a4854', INK_WIDTH);
    fillRound(ctx, cx - 1.5 * s, cy - 3 * s, 3 * s, 4 * s, 0.4 * s, '#58c45e', INK_WIDTH);
    emissiveCore(ctx, cx, cy - 1 * s, 2 * s, '#7dce6b', 0.7);
  }),
  heart_tree: mk(16, 16, (ctx, b) => {
    const { cx, cy, s } = b;
    fillRound(ctx, cx - 1.2 * s, cy, 2.4 * s, 6 * s, 0.5 * s, '#5a4030', INK_WIDTH);
    fillGrad(ctx, cx - 5 * s, cy - 6 * s, cx + 5 * s, cy, '#7dce6b', '#3a6a2a', '#1a3010');
    ctx.beginPath(); ctx.ellipse(cx, cy - 3 * s, 5 * s, 4 * s, 0, 0, Math.PI * 2); ctx.fill(); strokeInk(ctx, INK_WIDTH);
  }),
  heart_tree_bloom: mk(16, 16, (ctx, b) => {
    const { cx, cy, s } = b;
    fillRound(ctx, cx - 1.2 * s, cy, 2.4 * s, 6 * s, 0.5 * s, '#5a4030', INK_WIDTH);
    fillGrad(ctx, cx - 5 * s, cy - 6 * s, cx + 5 * s, cy, '#7dce6b', '#3a6a2a', '#1a3010');
    ctx.beginPath(); ctx.ellipse(cx, cy - 3 * s, 5 * s, 4 * s, 0, 0, Math.PI * 2); ctx.fill(); strokeInk(ctx, INK_WIDTH);
    emissiveCore(ctx, cx, cy - 3 * s, 3 * s, '#ff6b8a', 0.8);
  }),
  seal_plate: mk(16, 16, (ctx, b) => {
    const { cx, cy, s } = b;
    fillRound(ctx, cx - 6 * s, cy - 6 * s, 12 * s, 12 * s, s, '#4a4854', INK_WIDTH);
    prepStroke(ctx, 2, '#6a7080'); ctx.beginPath(); ctx.arc(cx, cy, 4 * s, 0, Math.PI * 2); ctx.stroke();
  }),
  seal_plate_lit: mk(16, 16, (ctx, b) => {
    const { cx, cy, s } = b;
    fillRound(ctx, cx - 6 * s, cy - 6 * s, 12 * s, 12 * s, s, '#4a4854', INK_WIDTH);
    prepStroke(ctx, 2, '#6a7080'); ctx.beginPath(); ctx.arc(cx, cy, 4 * s, 0, Math.PI * 2); ctx.stroke();
    emissiveCore(ctx, cx, cy, 4 * s, '#7fe3ff', 0.85);
  }),
  plaque: mk(16, 16, (ctx, b) => {
    const { cx, cy, s } = b;
    fillRound(ctx, cx - 5 * s, cy - 4 * s, 10 * s, 8 * s, 0.5 * s, '#8a6a4a', INK_WIDTH);
    detailLine(ctx, cx - 3 * s, cy - s, cx + 3 * s, cy - s, '#d8b25a', DETAIL_WIDTH);
    detailLine(ctx, cx - 3 * s, cy + s, cx + 2 * s, cy + s, '#d8b25a', DETAIL_WIDTH);
  }),
  offering_altar: mk(16, 16, (ctx, b) => {
    const { cx, cy, s } = b;
    softShadow(ctx, b.ox + b.W * 0.15, b.oy + b.H * 0.75, b.W * 0.7, b.H * 0.18);
    fillRound(ctx, cx - 6 * s, cy + 2 * s, 12 * s, 3 * s, 0.4 * s, '#5a4854', INK_WIDTH);
    fillRound(ctx, cx - 4 * s, cy - 3 * s, 8 * s, 6 * s, 0.5 * s, '#8a8090', INK_WIDTH);
    emissiveCore(ctx, cx, cy - 1 * s, 2 * s, '#b06bff', 0.7);
  }),
  waypoint: mk(16, 16, (ctx, b) => {
    const { cx, cy, s } = b;
    emissiveCore(ctx, cx, cy, 6 * s, '#7fe3ff', 0.55);
    fillRound(ctx, cx - 1 * s, cy - 5 * s, 2 * s, 10 * s, 0.4 * s, '#6a7080', INK_WIDTH);
    poly(ctx, [[cx, cy - 6 * s], [cx + 4 * s, cy - 3 * s], [cx, cy - 2 * s]], '#7fe3ff', INK_WIDTH);
  }),
  ore_elevator: mk(16, 16, (ctx, b) => {
    const { cx, cy, s } = b;
    fillRound(ctx, cx - 5 * s, cy - 6 * s, 10 * s, 12 * s, 0.5 * s, '#6a7080', INK_WIDTH);
    fillRound(ctx, cx - 3.5 * s, cy - 3 * s, 7 * s, 6 * s, 0.4 * s, '#4a4854', DETAIL_WIDTH);
    detailLine(ctx, cx, cy - 6 * s, cx, cy - 8 * s, '#8a9098', DETAIL_WIDTH);
  }),
  portal: mk(24, 24, (ctx, b) => {
    const { cx, cy, s, frame } = b;
    const col = ['#7fe3ff', '#b06bff', '#ff8c5a'][frame % 3];
    emissiveCore(ctx, cx, cy, 10 * s, col, 0.85);
    prepStroke(ctx, 2.5, INK); ctx.beginPath(); ctx.arc(cx, cy, 8 * s, 0, Math.PI * 2); ctx.stroke();
    prepStroke(ctx, 2, col); ctx.beginPath(); ctx.arc(cx, cy, 8 * s, 0, Math.PI * 2); ctx.stroke();
    prepStroke(ctx, 1.5, rgba(col, 0.7)); ctx.beginPath(); ctx.arc(cx, cy, 5 * s, frame * 0.5, frame * 0.5 + Math.PI * 1.4); ctx.stroke();
  }),
  cont_glint: mk(16, 16, (ctx, b) => {
    const { cx, cy, s, frame } = b;
    emissiveCore(ctx, cx, cy, (3 + frame) * s, '#ffd35a', 0.5 + frame * 0.15);
  }),
};

// Containers share a chest-like language with color accents
const CONT = {
  cont_ammo: ['#d8b25a', '#6a5020', '#2a1808'],
  cont_main_small: ['#8a9aaa', '#3a4450', '#1a2028'],
  cont_main_big: ['#8a9aaa', '#3a4450', '#1a2028'],
  cont_breach: ['#c45a2e', '#6a2010', '#2a0c08'],
  cont_vault: ['#d8b25a', '#8a6020', '#3a2008'],
  cont_weapon: ['#6a8a5a', '#3a4a30', '#1a2010'],
};
for (const [k, col] of Object.entries(CONT)) {
  PROP_DRAWERS[k] = mk(16, 16, (ctx, b) => {
    crateLike(ctx, b, col);
    if (k === 'cont_main_big') fillRound(ctx, b.cx - 6 * b.s, b.cy - 5 * b.s, 12 * b.s, 11 * b.s, b.s * 0.6, rgba(col[0], 0.15), DETAIL_WIDTH);
  });
}
