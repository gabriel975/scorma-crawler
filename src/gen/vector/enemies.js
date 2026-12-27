// @ts-check
/**
 * Dark-gothic enemies & bosses — layered painted silhouettes (Darkest Dungeon ink).
 * Organic contours, crushed-black shadow side, cross-hatch, metallic/bone rim, small eyes.
 */
import {
  ART_SCALE, INK, INK_WIDTH, DETAIL_WIDTH, GOTHIC, rgba, prepStroke, softShadow,
  rimHighlight, moonRim, emissiveCore, fillGrad, fillRound, strokeInk, detailLine,
  poly, metaBox, ellipseBody, drawEye, drawBoot, hatchGrain, dirShadow,
} from './common.js';

function mk(size, draw) {
  return (ctx, opts = {}) => draw(ctx, metaBox(opts, size, size), opts);
}

/** Tapered gothic coat body (shoulders > waist) — never a plain rounded box. */
function taperedCoat(ctx, cx, y, s, cols, opts = {}) {
  const shoulder = opts.shoulder ?? 3.4;
  const waist = opts.waist ?? 2.2;
  const hem = opts.hem ?? 3.6;
  const tall = opts.tall ?? 5.8;
  fillGrad(ctx, cx - shoulder * s, y - 2 * s, cx + shoulder * s, y + tall * s, cols.hi, cols.mid, cols.dark);
  poly(ctx, [
    [cx - shoulder * s, y - 1.4 * s],
    [cx - shoulder * 0.55 * s, y - 2.0 * s],
    [cx + shoulder * 0.55 * s, y - 2.0 * s],
    [cx + shoulder * s, y - 1.4 * s],
    [cx + waist * s, y + 2.2 * s],
    [cx + hem * s, y + tall * s],
    [cx + 0.6 * s, y + (tall - 0.6) * s],
    [cx, y + tall * s],
    [cx - 0.6 * s, y + (tall - 0.6) * s],
    [cx - hem * s, y + tall * s],
    [cx - waist * s, y + 2.2 * s],
  ], ctx.fillStyle, INK_WIDTH);
  dirShadow(ctx, cx - shoulder * s, y - 2 * s, shoulder * 2 * s, (tall + 2) * s, 0.4);
  hatchGrain(ctx, cx - shoulder * s, y - 2 * s, shoulder * 2 * s, (tall + 1) * s, 0.1, 3);
}

function skullHead(ctx, cx, hy, s, opts = {}) {
  const skin = opts.skin || GOTHIC.bone;
  const dark = opts.dark || GOTHIC.boneDark;
  const hg = ctx.createRadialGradient(cx - 0.5 * s, hy - 0.8 * s, 0, cx, hy, 2.3 * s);
  hg.addColorStop(0, skin);
  hg.addColorStop(1, dark);
  ctx.fillStyle = hg;
  ctx.beginPath();
  ctx.ellipse(cx, hy, 2.15 * s, 2.35 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  strokeInk(ctx, INK_WIDTH);
  // Cheek hollows
  ctx.fillStyle = rgba('#000000', 0.35);
  ctx.beginPath();
  ctx.ellipse(cx - 1.1 * s, hy + 0.5 * s, 0.7 * s, 0.9 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(cx + 1.1 * s, hy + 0.5 * s, 0.7 * s, 0.9 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  // Nasal cavity
  poly(ctx, [
    [cx - 0.35 * s, hy - 0.15 * s],
    [cx + 0.35 * s, hy - 0.15 * s],
    [cx + 0.2 * s, hy + 0.85 * s],
    [cx - 0.2 * s, hy + 0.85 * s],
  ], rgba('#0a080c', 0.85), 0);
  // Jaw teeth hints
  for (const dx of [-0.9, -0.3, 0.3, 0.9]) {
    detailLine(ctx, cx + dx * s, hy + 1.2 * s, cx + dx * s, hy + 1.7 * s, rgba('#0a080c', 0.7), DETAIL_WIDTH * 0.7);
  }
  drawEye(ctx, cx - 0.85 * s, hy - 0.55 * s, 0.5 * s, opts.iris || GOTHIC.brassHi, 'socket');
  drawEye(ctx, cx + 0.85 * s, hy - 0.55 * s, 0.5 * s, opts.iris || GOTHIC.brassHi, 'socket');
}

function ribCage(ctx, cx, y, s, col = GOTHIC.bone) {
  for (let i = 0; i < 4; i++) {
    const yy = y + i * 0.85 * s;
    prepStroke(ctx, DETAIL_WIDTH, rgba(col, 0.75));
    ctx.beginPath();
    ctx.moveTo(cx - 2.2 * s, yy);
    ctx.quadraticCurveTo(cx - 0.4 * s, yy + 0.55 * s, cx, yy + 0.35 * s);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + 2.2 * s, yy);
    ctx.quadraticCurveTo(cx + 0.4 * s, yy + 0.55 * s, cx, yy + 0.35 * s);
    ctx.stroke();
  }
}

export function drawAethelgard(ctx, ox = 0, oy = 0, tw = 44, th = 44) {
  const s = ART_SCALE;
  const cx = ox + (tw * s) / 2;
  const cy = oy + (th * s) / 2;
  softShadow(ctx, ox + tw * s * 0.15, oy + th * s * 0.72, tw * s * 0.7, th * s * 0.22);

  // Fractured brass / obsidian astrolabe rings
  for (const ring of [
    { r: tw * s * 0.42, w: 2.6 * s, gap: 0.55 },
    { r: tw * s * 0.32, w: 2.0 * s, gap: 0.9 },
    { r: tw * s * 0.22, w: 1.5 * s, gap: 1.3 },
  ]) {
    prepStroke(ctx, ring.w, INK);
    ctx.beginPath();
    ctx.arc(cx, cy, ring.r, ring.gap, Math.PI * 2 - ring.gap * 0.4);
    ctx.stroke();
    ctx.strokeStyle = rgba(GOTHIC.brass, 0.92);
    ctx.lineWidth = Math.max(1.1, ring.w - s * 0.85);
    ctx.beginPath();
    ctx.arc(cx, cy, ring.r, ring.gap, Math.PI * 2 - ring.gap * 0.4);
    ctx.stroke();
    // Etched rune ticks
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + 0.15;
      if (a > ring.gap - 0.2 && a < Math.PI * 2 - ring.gap * 0.4 + 0.2) {
        detailLine(ctx,
          cx + Math.cos(a) * (ring.r - ring.w * 0.35),
          cy + Math.sin(a) * (ring.r - ring.w * 0.35),
          cx + Math.cos(a) * (ring.r + ring.w * 0.2),
          cy + Math.sin(a) * (ring.r + ring.w * 0.2),
          rgba(GOTHIC.brassHi, 0.55), DETAIL_WIDTH * 0.7);
      }
    }
  }

  // Radial spokes
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.18;
    const r0 = tw * s * 0.1;
    const r1 = tw * s * 0.4;
    poly(ctx, [
      [cx + Math.cos(a - 0.07) * r0, cy + Math.sin(a - 0.07) * r0],
      [cx + Math.cos(a) * r1, cy + Math.sin(a) * r1],
      [cx + Math.cos(a + 0.07) * r0, cy + Math.sin(a + 0.07) * r0],
    ], i % 2 ? GOTHIC.brass : GOTHIC.brassDark, DETAIL_WIDTH);
  }

  // Hooded astral core (obsidian void + brass mask shards)
  ctx.fillStyle = GOTHIC.obsidian;
  ctx.beginPath();
  ctx.arc(cx, cy, tw * s * 0.15, 0, Math.PI * 2);
  ctx.fill();
  strokeInk(ctx, INK_WIDTH);

  fillGrad(ctx, cx - 7 * s, cy - 8 * s, cx + 7 * s, cy + 3 * s, GOTHIC.brassHi, GOTHIC.brass, GOTHIC.brassDark);
  poly(ctx, [
    [cx - 7.5 * s, cy - 1.5 * s],
    [cx - 5.5 * s, cy - 7.5 * s],
    [cx - 1.5 * s, cy - 9 * s],
    [cx + 1.5 * s, cy - 9 * s],
    [cx + 5.5 * s, cy - 7.5 * s],
    [cx + 7.5 * s, cy - 1.5 * s],
    [cx + 4.5 * s, cy + 1.5 * s],
    [cx + 2 * s, cy - 0.5 * s],
    [cx - 2 * s, cy - 0.5 * s],
    [cx - 4.5 * s, cy + 1.5 * s],
  ], ctx.fillStyle, INK_WIDTH);
  hatchGrain(ctx, cx - 7.5 * s, cy - 9 * s, 15 * s, 12 * s, 0.1, 3.5);

  // Draped hood shadow over core
  ctx.fillStyle = rgba('#000000', 0.55);
  ctx.beginPath();
  ctx.ellipse(cx, cy + 1.2 * s, 5 * s, 3.2 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  emissiveCore(ctx, cx, cy + 2.2 * s, tw * s * 0.11, '#4a7088', 0.85);
  const coreGrad = ctx.createRadialGradient(cx - s, cy + s, 0, cx, cy + 2.2 * s, tw * s * 0.065);
  coreGrad.addColorStop(0, '#c8dce8');
  coreGrad.addColorStop(0.5, '#4a7088');
  coreGrad.addColorStop(1, '#1a3040');
  ctx.fillStyle = coreGrad;
  ctx.beginPath();
  ctx.arc(cx, cy + 2.2 * s, tw * s * 0.055, 0, Math.PI * 2);
  ctx.fill();
  strokeInk(ctx, INK_WIDTH);

  drawEye(ctx, cx - 2.6 * s, cy - 3.8 * s, 0.5 * s, '#7fe3ff', 'socket');
  drawEye(ctx, cx + 2.6 * s, cy - 3.8 * s, 0.5 * s, '#7fe3ff', 'socket');
  rimHighlight(ctx, cx - 2 * s, cy - 4 * s, 6 * s, 5 * s, 0.25);
}

/** Observatory Archon — same family as Aethelgard but colder violet rings + taller hood. */
export function drawObservatoryArchon(ctx, ox = 0, oy = 0, tw = 44, th = 44) {
  const s = ART_SCALE;
  const cx = ox + (tw * s) / 2;
  const cy = oy + (th * s) / 2;
  softShadow(ctx, ox + tw * s * 0.15, oy + th * s * 0.72, tw * s * 0.7, th * s * 0.22);

  for (const ring of [
    { r: tw * s * 0.4, w: 2.4 * s, col: '#5a3a7a' },
    { r: tw * s * 0.28, w: 1.8 * s, col: GOTHIC.brass },
    { r: tw * s * 0.17, w: 1.3 * s, col: '#3a5080' },
  ]) {
    prepStroke(ctx, ring.w, INK);
    ctx.beginPath();
    ctx.arc(cx, cy - 2 * s, ring.r, 0.4, Math.PI * 1.85);
    ctx.stroke();
    ctx.strokeStyle = rgba(ring.col, 0.9);
    ctx.lineWidth = Math.max(1, ring.w - s);
    ctx.beginPath();
    ctx.arc(cx, cy - 2 * s, ring.r, 0.4, Math.PI * 1.85);
    ctx.stroke();
  }

  // Tall pointed astral hood
  fillGrad(ctx, cx - 6 * s, cy - 14 * s, cx + 6 * s, cy + 6 * s, '#4a3068', '#1a1028', GOTHIC.obsidian);
  poly(ctx, [
    [cx, cy - 16 * s],
    [cx + 6.5 * s, cy - 4 * s],
    [cx + 5 * s, cy + 8 * s],
    [cx + 1.5 * s, cy + 5 * s],
    [cx, cy + 9 * s],
    [cx - 1.5 * s, cy + 5 * s],
    [cx - 5 * s, cy + 8 * s],
    [cx - 6.5 * s, cy - 4 * s],
  ], ctx.fillStyle, INK_WIDTH);
  hatchGrain(ctx, cx - 6.5 * s, cy - 14 * s, 13 * s, 24 * s, 0.1, 3.5);
  dirShadow(ctx, cx - 6 * s, cy - 12 * s, 12 * s, 20 * s, 0.45);

  ctx.fillStyle = rgba('#000000', 0.7);
  ctx.beginPath();
  ctx.ellipse(cx, cy - 1 * s, 3.2 * s, 2.4 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  emissiveCore(ctx, cx, cy - 0.5 * s, 2.2 * s, '#6a3a9a', 0.7);
  drawEye(ctx, cx - 1.1 * s, cy - 1.2 * s, 0.48 * s, '#c8a0ff', 'glow');
  drawEye(ctx, cx + 1.1 * s, cy - 1.2 * s, 0.48 * s, '#c8a0ff', 'glow');
}

// ─── Armored enemies: base body + fixed armor layers (not player sets) ───────

/** Cloak layer for Bone Archer. */
export function drawSkeletonArcherArmor(ctx, box) {
  const { cx, cy, s, bob } = box;
  const y = cy + bob * s;
  fillGrad(ctx, cx - 4 * s, y - 1 * s, cx + 5 * s, y + 6 * s, GOTHIC.ash, '#2a2830', GOTHIC.obsidian);
  poly(ctx, [
    [cx - 2.5 * s, y - 1.5 * s],
    [cx + 2.8 * s, y - 1.2 * s],
    [cx + 4.8 * s, y + 5.2 * s],
    [cx + 2.2 * s, y + 4.4 * s],
    [cx + 0.5 * s, y + 5.6 * s],
    [cx - 1.5 * s, y + 4.2 * s],
    [cx - 4.2 * s, y + 5.0 * s],
  ], ctx.fillStyle, INK_WIDTH);
  hatchGrain(ctx, cx - 4 * s, y - 1.5 * s, 9 * s, 7 * s, 0.11, 2.8);
}

/** Skeleton + bow + quiver (no cloak). */
export function drawSkeletonArcherBase(ctx, box) {
  const { cx, cy, s, bob } = box;
  const y = cy + bob * s;
  softShadow(ctx, box.ox + box.W * 0.15, box.oy + box.H * 0.72, box.W * 0.7, box.H * 0.2);
  drawBoot(ctx, cx - 2.0 * s, y + 4.5 * s, 1.7 * s, 2.0 * s, '#3a3428');
  drawBoot(ctx, cx + 0.3 * s, y + 4.5 * s, 1.7 * s, 2.0 * s, '#3a3428');
  fillGrad(ctx, cx - 2.8 * s, y - 1.5 * s, cx + 2.8 * s, y + 3.5 * s, GOTHIC.bone, GOTHIC.boneDark, '#3a3428');
  poly(ctx, [
    [cx - 2.6 * s, y - 1.2 * s],
    [cx + 2.6 * s, y - 1.2 * s],
    [cx + 2.0 * s, y + 3.2 * s],
    [cx - 2.0 * s, y + 3.2 * s],
  ], ctx.fillStyle, INK_WIDTH);
  ribCage(ctx, cx, y - 0.5 * s, s, GOTHIC.bone);
  detailLine(ctx, cx, y - 1.2 * s, cx, y + 3.0 * s, rgba('#3a3428', 0.8), DETAIL_WIDTH);
  skullHead(ctx, cx, y - 3.7 * s, s, { iris: GOTHIC.brassHi });
  prepStroke(ctx, INK_WIDTH * 1.1, INK);
  ctx.beginPath();
  ctx.moveTo(cx + 2.8 * s, y - 4.2 * s);
  ctx.quadraticCurveTo(cx + 6.2 * s, y - 0.5 * s, cx + 2.8 * s, y + 3.5 * s);
  ctx.stroke();
  prepStroke(ctx, DETAIL_WIDTH * 1.2, GOTHIC.leatherHi);
  ctx.beginPath();
  ctx.moveTo(cx + 2.8 * s, y - 4.2 * s);
  ctx.quadraticCurveTo(cx + 5.6 * s, y - 0.5 * s, cx + 2.8 * s, y + 3.5 * s);
  ctx.stroke();
  detailLine(ctx, cx + 2.8 * s, y - 4.0 * s, cx + 2.8 * s, y + 3.3 * s, rgba(GOTHIC.bone, 0.7), DETAIL_WIDTH);
  fillRound(ctx, cx - 3.6 * s, y - 1.5 * s, 1.2 * s, 3.8 * s, 0.3 * s, GOTHIC.leatherDark, INK_WIDTH);
  for (let i = 0; i < 3; i++) {
    detailLine(ctx, cx - 3.4 * s + i * 0.25 * s, y - 2.2 * s, cx - 3.4 * s + i * 0.25 * s, y - 1.3 * s, GOTHIC.bone, DETAIL_WIDTH * 0.8);
  }
  rimHighlight(ctx, cx - 0.8 * s, y, 2.4 * s, 3 * s, 0.2);
}

/** Coat + crimson hood for Cult Gunner. */
export function drawCultGunnerArmor(ctx, box) {
  const { cx, cy, s, bob } = box;
  const y = cy + bob * s;
  taperedCoat(ctx, cx, y, s, { hi: '#8a4040', mid: '#4a1818', dark: '#1a0808' }, {
    shoulder: 3.5, waist: 2.3, hem: 3.5, tall: 5.6,
  });
  detailLine(ctx, cx - 2.8 * s, y - 0.8 * s, cx + 2.8 * s, y - 0.8 * s, GOTHIC.brass, DETAIL_WIDTH);
  detailLine(ctx, cx - 2.2 * s, y + 2.0 * s, cx + 2.2 * s, y + 2.0 * s, rgba(GOTHIC.brass, 0.6), DETAIL_WIDTH);
  fillRound(ctx, cx - 0.7 * s, y + 1.6 * s, 1.4 * s, 1.2 * s, 0.2 * s, GOTHIC.brass, DETAIL_WIDTH);
  fillGrad(ctx, cx - 3.5 * s, y - 7 * s, cx + 3.5 * s, y - 1 * s, '#6a2028', '#2a080c', GOTHIC.obsidian);
  poly(ctx, [
    [cx, y - 7.2 * s],
    [cx + 3.4 * s, y - 3.2 * s],
    [cx + 2.8 * s, y - 1.0 * s],
    [cx, y - 1.8 * s],
    [cx - 2.8 * s, y - 1.0 * s],
    [cx - 3.4 * s, y - 3.2 * s],
  ], ctx.fillStyle, INK_WIDTH);
  hatchGrain(ctx, cx - 3.4 * s, y - 7 * s, 6.8 * s, 6 * s, 0.1, 2.8);
  ctx.fillStyle = rgba('#000000', 0.65);
  ctx.beginPath();
  ctx.ellipse(cx, y - 3.2 * s, 1.7 * s, 1.1 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  drawEye(ctx, cx - 0.7 * s, y - 3.25 * s, 0.42 * s, '#8c1f2e', 'glow');
  drawEye(ctx, cx + 0.7 * s, y - 3.25 * s, 0.42 * s, '#8c1f2e', 'glow');
}

/** Body + musket + boots for Cult Gunner. */
export function drawCultGunnerBase(ctx, box) {
  const { cx, cy, s, bob } = box;
  const y = cy + bob * s;
  softShadow(ctx, box.ox + box.W * 0.15, box.oy + box.H * 0.72, box.W * 0.7, box.H * 0.2);
  drawBoot(ctx, cx - 2.1 * s, y + 4.5 * s, 1.9 * s, 2.1 * s, '#1a0808');
  drawBoot(ctx, cx + 0.2 * s, y + 4.5 * s, 1.9 * s, 2.1 * s, '#1a0808');
  fillGrad(ctx, cx + 1.5 * s, y - 1 * s, cx + 7 * s, y + 1.5 * s, GOTHIC.ironHi, GOTHIC.iron, GOTHIC.ironDark);
  fillRound(ctx, cx + 1.8 * s, y - 0.55 * s, 5.8 * s, 1.15 * s, 0.25 * s, ctx.fillStyle, INK_WIDTH);
  fillRound(ctx, cx + 1.2 * s, y + 0.3 * s, 1.6 * s, 2.4 * s, 0.25 * s, GOTHIC.leatherDark, DETAIL_WIDTH);
  fillRound(ctx, cx + 6.8 * s, y - 0.75 * s, 1.0 * s, 1.5 * s, 0.2 * s, GOTHIC.brass, DETAIL_WIDTH);
  detailLine(ctx, cx + 2.2 * s, y - 0.05 * s, cx + 6.5 * s, y - 0.05 * s, rgba(GOTHIC.brassHi, 0.5), DETAIL_WIDTH * 0.7);
  rimHighlight(ctx, cx - 0.6 * s, y, 2.4 * s, 3 * s, 0.2);
}

/** Mantle + pointed hood for Cult Caster. */
export function drawCultCasterArmor(ctx, box) {
  const { cx, cy, s, bob } = box;
  const y = cy + bob * s;
  taperedCoat(ctx, cx, y, s, { hi: '#6a4a7a', mid: '#3a2048', dark: '#140818' }, {
    shoulder: 3.6, waist: 2.1, hem: 3.8, tall: 5.8,
  });
  for (const dx of [-2.5, 0, 2.5]) {
    detailLine(ctx, cx + dx * s, y - 1.2 * s, cx + dx * 0.7 * s, y + 4.5 * s, rgba('#1a1020', 0.45), DETAIL_WIDTH);
  }
  fillGrad(ctx, cx - 3.4 * s, y - 7 * s, cx + 3.4 * s, y - 1 * s, '#5a3a70', '#1a1028', GOTHIC.obsidian);
  poly(ctx, [
    [cx, y - 7.4 * s],
    [cx + 3.3 * s, y - 3.0 * s],
    [cx + 2.6 * s, y - 1.0 * s],
    [cx, y - 1.9 * s],
    [cx - 2.6 * s, y - 1.0 * s],
    [cx - 3.3 * s, y - 3.0 * s],
  ], ctx.fillStyle, INK_WIDTH);
  ctx.fillStyle = rgba('#000000', 0.6);
  ctx.beginPath();
  ctx.ellipse(cx, y - 3.3 * s, 1.6 * s, 1.0 * s, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** Body + staff + boots for Cult Caster (eyes drawn with armor for face shadow). */
export function drawCultCasterBase(ctx, box) {
  const { cx, cy, s, bob } = box;
  const y = cy + bob * s;
  softShadow(ctx, box.ox + box.W * 0.15, box.oy + box.H * 0.72, box.W * 0.7, box.H * 0.2);
  drawBoot(ctx, cx - 2.0 * s, y + 4.5 * s, 1.8 * s, 2.0 * s, '#140818');
  drawBoot(ctx, cx + 0.2 * s, y + 4.5 * s, 1.8 * s, 2.0 * s, '#140818');
}

/** Greaves + plate + pauldrons + greathelm for Dread Knight. */
export function drawDreadKnightArmor(ctx, box) {
  const { cx, cy, s, bob } = box;
  const y = cy + bob * s;
  drawBoot(ctx, cx - 2.4 * s, y + 5.0 * s, 2.2 * s, 2.3 * s, GOTHIC.obsidian);
  drawBoot(ctx, cx + 0.2 * s, y + 5.0 * s, 2.2 * s, 2.3 * s, GOTHIC.obsidian);
  taperedCoat(ctx, cx, y, s, { hi: GOTHIC.ironHi, mid: GOTHIC.iron, dark: GOTHIC.obsidian }, {
    shoulder: 4.0, waist: 2.4, hem: 3.4, tall: 6.2,
  });
  // Crimson tabard stripe
  detailLine(ctx, cx, y - 1.5 * s, cx, y + 3.5 * s, GOTHIC.crimson, DETAIL_WIDTH * 1.4);
  for (const side of [-1, 1]) {
    poly(ctx, [
      [cx + side * 2.5 * s, y - 1.8 * s],
      [cx + side * 5.2 * s, y - 2.8 * s],
      [cx + side * 5.8 * s, y - 1.0 * s],
      [cx + side * 4.0 * s, y + 0.5 * s],
      [cx + side * 2.8 * s, y - 0.5 * s],
    ], GOTHIC.ironDark, INK_WIDTH);
    poly(ctx, [
      [cx + side * 4.5 * s, y - 2.5 * s],
      [cx + side * 5.5 * s, y - 4.2 * s],
      [cx + side * 5.0 * s, y - 2.2 * s],
    ], GOTHIC.ironHi, DETAIL_WIDTH);
  }
  fillGrad(ctx, cx - 3 * s, y - 7.5 * s, cx + 3 * s, y - 1 * s, GOTHIC.ironHi, GOTHIC.iron, GOTHIC.obsidian);
  poly(ctx, [
    [cx - 2.8 * s, y - 2.0 * s],
    [cx - 3.0 * s, y - 5.0 * s],
    [cx - 1.2 * s, y - 6.8 * s],
    [cx, y - 7.5 * s],
    [cx + 1.2 * s, y - 6.8 * s],
    [cx + 3.0 * s, y - 5.0 * s],
    [cx + 2.8 * s, y - 2.0 * s],
    [cx, y - 1.2 * s],
  ], ctx.fillStyle, INK_WIDTH);
  fillRound(ctx, cx - 1.6 * s, y - 4.0 * s, 3.2 * s, 0.55 * s, 0.15 * s, rgba('#000', 0.9), 0);
  drawEye(ctx, cx - 0.7 * s, y - 3.95 * s, 0.32 * s, '#5a3a7a', 'glow');
  drawEye(ctx, cx + 0.7 * s, y - 3.95 * s, 0.32 * s, '#5a3a7a', 'glow');
  for (const dx of [-1.8, 0, 1.8]) {
    poly(ctx, [
      [cx + dx * s - 0.4 * s, y - 6.5 * s],
      [cx + dx * s, y - 8.2 * s],
      [cx + dx * s + 0.4 * s, y - 6.5 * s],
    ], GOTHIC.ironDark, DETAIL_WIDTH);
  }
}

/** Skeleton body + shield + halberd for Dread Knight. */
export function drawDreadKnightBase(ctx, box) {
  const { cx, cy, s, bob } = box;
  const y = cy + bob * s;
  softShadow(ctx, box.ox + box.W * 0.15, box.oy + box.H * 0.72, box.W * 0.7, box.H * 0.2);
  // Armorless skeleton under the plate
  fillGrad(ctx, cx - 2.4 * s, y - 1.2 * s, cx + 2.4 * s, y + 4 * s, GOTHIC.bone, GOTHIC.boneDark, '#3a3428');
  poly(ctx, [
    [cx - 2.2 * s, y - 1.0 * s],
    [cx + 2.2 * s, y - 1.0 * s],
    [cx + 1.6 * s, y + 3.6 * s],
    [cx - 1.6 * s, y + 3.6 * s],
  ], ctx.fillStyle, INK_WIDTH);
  ribCage(ctx, cx, y - 0.2 * s, s, GOTHIC.bone);
  skullHead(ctx, cx, y - 3.5 * s, s, { iris: '#c03030' });
  fillRound(ctx, cx - 1.8 * s, y + 3.4 * s, 3.6 * s, 1.2 * s, 0.25 * s, GOTHIC.obsidian, DETAIL_WIDTH);
  // Tower shield
  fillGrad(ctx, cx - 7 * s, y - 3 * s, cx - 2 * s, y + 5 * s, GOTHIC.ironHi, GOTHIC.iron, GOTHIC.obsidian);
  poly(ctx, [
    [cx - 3.2 * s, y - 3.5 * s],
    [cx - 6.5 * s, y - 2.5 * s],
    [cx - 6.8 * s, y + 3.5 * s],
    [cx - 5.0 * s, y + 5.2 * s],
    [cx - 3.0 * s, y + 4.0 * s],
  ], ctx.fillStyle, INK_WIDTH);
  detailLine(ctx, cx - 4.8 * s, y - 2 * s, cx - 4.8 * s, y + 3.5 * s, GOTHIC.crimson, DETAIL_WIDTH);
  // Halberd
  fillRound(ctx, cx + 3.5 * s, y - 6.5 * s, 1.0 * s, 11 * s, 0.25 * s, GOTHIC.iron, INK_WIDTH);
  poly(ctx, [
    [cx + 2.8 * s, y - 6.2 * s],
    [cx + 4.0 * s, y - 9.0 * s],
    [cx + 5.2 * s, y - 6.2 * s],
    [cx + 4.0 * s, y - 5.5 * s],
  ], GOTHIC.ironHi, INK_WIDTH);
  fillRound(ctx, cx + 3.2 * s, y + 3.5 * s, 1.6 * s, 1.4 * s, 0.25 * s, GOTHIC.leatherDark, DETAIL_WIDTH);
}

/** Tall bone-and-gold crown for Tomb Lich. */
export function drawTombLichArmor(ctx, box) {
  const { cx, cy, s, bob } = box;
  const y = cy + bob * s;
  // Skull center at y-6.2s. Band bottom overlaps the brow so no dark seam.
  fillGrad(ctx, cx - 5 * s, y - 9.2 * s, cx + 5 * s, y - 4.5 * s, GOTHIC.brassHi, GOTHIC.brass, GOTHIC.brassDark);
  poly(ctx, [
    [cx - 4.3 * s, y - 5.35 * s],
    [cx - 3.25 * s, y - 7.7 * s],
    [cx - 1.85 * s, y - 6.1 * s],
    [cx - 0.7 * s, y - 8.5 * s],
    [cx, y - 6.5 * s],
    [cx + 0.7 * s, y - 8.5 * s],
    [cx + 1.85 * s, y - 6.1 * s],
    [cx + 3.25 * s, y - 7.7 * s],
    [cx + 4.3 * s, y - 5.35 * s],
    [cx + 3.1 * s, y - 4.85 * s],
    [cx - 3.1 * s, y - 4.85 * s],
  ], ctx.fillStyle, INK_WIDTH);
  // Brow clasp — fills any remaining hairline gap between band and skull.
  fillRound(ctx, cx - 2.6 * s, y - 5.5 * s, 5.2 * s, 1.3 * s, 0.35 * s, GOTHIC.brassDark, 0);
}

/** Robes + skeletal head/hands + staff for Tomb Lich. */
export function drawTombLichBase(ctx, box) {
  const { cx, cy, s, bob } = box;
  const y = cy + bob * s;
  softShadow(ctx, box.ox + box.W * 0.15, box.oy + box.H * 0.76, box.W * 0.7, box.H * 0.16);
  fillGrad(ctx, cx - 9 * s, y - 8 * s, cx + 9 * s, y + 12 * s, '#5a3a70', '#2a1838', '#0a0414');
  poly(ctx, [
    [cx - 4 * s, y - 4 * s],
    [cx + 4 * s, y - 4 * s],
    [cx + 7 * s, y + 4 * s],
    [cx + 8.5 * s, y + 11 * s],
    [cx + 4 * s, y + 9 * s],
    [cx + 1.5 * s, y + 12 * s],
    [cx, y + 10 * s],
    [cx - 1.5 * s, y + 12 * s],
    [cx - 4 * s, y + 9 * s],
    [cx - 8.5 * s, y + 11 * s],
    [cx - 7 * s, y + 4 * s],
  ], ctx.fillStyle, INK_WIDTH);
  hatchGrain(ctx, cx - 8 * s, y - 4 * s, 16 * s, 16 * s, 0.1, 3.5);
  poly(ctx, [
    [cx - 4.5 * s, y - 3.5 * s],
    [cx - 5.5 * s, y - 7.5 * s],
    [cx - 2 * s, y - 5.5 * s],
    [cx, y - 4.5 * s],
    [cx + 2 * s, y - 5.5 * s],
    [cx + 5.5 * s, y - 7.5 * s],
    [cx + 4.5 * s, y - 3.5 * s],
  ], '#3a2048', INK_WIDTH);
  skullHead(ctx, cx, y - 6.2 * s, s * 1.15, { iris: '#6a3a8a', skin: GOTHIC.bone, dark: GOTHIC.boneDark });

  // Arms as one continuous sleeve→wrist→hand shape (no air gap at the cuff).
  for (const side of [-1, 1]) {
    const sx = cx + side * 3.4 * s;
    const sy = y - 0.2 * s;
    const hx = cx + side * 5.4 * s;
    const hy = y + 4.0 * s;
    // Full purple sleeve from robe into the hand (hand drawn on top after).
    poly(ctx, [
      [sx - side * 0.3 * s, sy - 1.0 * s],
      [sx + side * 1.9 * s, sy + 0.3 * s],
      [hx + side * 1.0 * s, hy - 0.8 * s],
      [hx - side * 0.2 * s, hy + 1.6 * s],
      [sx - side * 0.1 * s, sy + 2.2 * s],
    ], '#3a2048', INK_WIDTH);
    hatchGrain(ctx, Math.min(sx, hx) - s, sy - s, 4.5 * s, 6 * s, 0.08, 3);
    // Bone hand overlapping the sleeve tip (starts inside the cloth).
    fillRound(ctx, hx - 0.85 * s, hy - 1.2 * s, 1.7 * s, 3.4 * s, 0.35 * s, GOTHIC.bone, DETAIL_WIDTH);
    for (let f = 0; f < 3; f++) {
      detailLine(ctx,
        hx + (f - 1) * 0.45 * s, hy + 1.8 * s,
        hx + (f - 1) * 0.6 * s, hy + 3.3 * s,
        GOTHIC.bone, DETAIL_WIDTH * 0.85);
    }
  }

  fillRound(ctx, cx + 6.5 * s, y - 10 * s, 0.9 * s, 16 * s, 0.25 * s, GOTHIC.boneDark, INK_WIDTH);
  for (let i = 0; i < 5; i++) {
    detailLine(ctx, cx + 6.1 * s, y - 8 * s + i * 2.5 * s, cx + 7.6 * s, y - 7.2 * s + i * 2.5 * s, rgba('#6a3a8a', 0.75), DETAIL_WIDTH);
  }
  emissiveCore(ctx, cx + 7 * s, y - 10.5 * s, 2.2 * s, '#6a3a8a', 0.8);
  poly(ctx, [
    [cx + 7 * s, y - 12.5 * s],
    [cx + 8.5 * s, y - 10.5 * s],
    [cx + 7 * s, y - 8.5 * s],
    [cx + 5.5 * s, y - 10.5 * s],
  ], '#4a2868', INK_WIDTH);
}

export const ENEMY_DRAWERS = {
  e_zombie: mk(16, (ctx, box) => {
    const { cx, cy, s, bob } = box;
    const y = cy + bob * s;
    softShadow(ctx, box.ox + box.W * 0.15, box.oy + box.H * 0.72, box.W * 0.7, box.H * 0.2);
    drawBoot(ctx, cx - 2.3 * s, y + 4.4 * s, 2.0 * s, 2.2 * s, '#1a2a1a');
    drawBoot(ctx, cx + 0.3 * s, y + 4.5 * s, 1.9 * s, 2.1 * s, '#1a2a1a');
    // Hunched rotting shoulders + torn rags
    taperedCoat(ctx, cx, y, s, { hi: '#6a8a68', mid: '#3a5a3a', dark: '#1a2a1a' }, {
      shoulder: 3.8, waist: 2.4, hem: 3.2, tall: 5.4,
    });
    // Exposed ribs / claws
    ribCage(ctx, cx, y - 0.2 * s, s, '#8aa880');
    poly(ctx, [
      [cx + 3.2 * s, y + 0.5 * s],
      [cx + 5.2 * s, y + 1.8 * s],
      [cx + 4.6 * s, y + 2.2 * s],
      [cx + 3.0 * s, y + 1.2 * s],
    ], '#8aa880', DETAIL_WIDTH);
    poly(ctx, [
      [cx + 3.0 * s, y + 1.4 * s],
      [cx + 4.8 * s, y + 2.8 * s],
      [cx + 4.2 * s, y + 3.1 * s],
      [cx + 2.8 * s, y + 1.9 * s],
    ], '#6a8868', DETAIL_WIDTH);
    // Torn rag flaps
    poly(ctx, [
      [cx - 3.5 * s, y + 2 * s],
      [cx - 4.2 * s, y + 5.2 * s],
      [cx - 2.8 * s, y + 4.5 * s],
    ], '#2a3a28', DETAIL_WIDTH);
    // Sunken face
    const hy = y - 3.6 * s;
    const skin = ctx.createRadialGradient(cx - 0.4 * s, hy - 0.5 * s, 0, cx, hy, 2.1 * s);
    skin.addColorStop(0, '#8aa880');
    skin.addColorStop(1, '#2a3a28');
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.ellipse(cx, hy, 2.0 * s, 2.15 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, INK_WIDTH);
    ctx.fillStyle = rgba('#000000', 0.55);
    ctx.beginPath();
    ctx.ellipse(cx, hy - 0.2 * s, 1.6 * s, 1.0 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    drawEye(ctx, cx - 0.75 * s, hy - 0.25 * s, 0.48 * s, '#6a1820', 'socket');
    drawEye(ctx, cx + 0.75 * s, hy - 0.25 * s, 0.48 * s, '#6a1820', 'socket');
    // Hanging jaw
    prepStroke(ctx, DETAIL_WIDTH, rgba('#3a2018', 0.7));
    ctx.beginPath();
    ctx.moveTo(cx - 0.8 * s, hy + 1.3 * s);
    ctx.quadraticCurveTo(cx, hy + 2.0 * s, cx + 0.9 * s, hy + 1.2 * s);
    ctx.stroke();
    rimHighlight(ctx, cx - 1 * s, y, 2.5 * s, 3 * s, 0.18);
  }),

  e_skeleton_archer: mk(16, (ctx, box) => {
    const { cx, cy, s, bob } = box;
    const y = cy + bob * s;
    softShadow(ctx, box.ox + box.W * 0.15, box.oy + box.H * 0.72, box.W * 0.7, box.H * 0.2);
    drawBoot(ctx, cx - 2.0 * s, y + 4.5 * s, 1.7 * s, 2.0 * s, '#3a3428');
    drawBoot(ctx, cx + 0.3 * s, y + 4.5 * s, 1.7 * s, 2.0 * s, '#3a3428');
    drawSkeletonArcherArmor(ctx, box);
    fillGrad(ctx, cx - 2.8 * s, y - 1.5 * s, cx + 2.8 * s, y + 3.5 * s, GOTHIC.bone, GOTHIC.boneDark, '#3a3428');
    poly(ctx, [
      [cx - 2.6 * s, y - 1.2 * s],
      [cx + 2.6 * s, y - 1.2 * s],
      [cx + 2.0 * s, y + 3.2 * s],
      [cx - 2.0 * s, y + 3.2 * s],
    ], ctx.fillStyle, INK_WIDTH);
    ribCage(ctx, cx, y - 0.5 * s, s, GOTHIC.bone);
    detailLine(ctx, cx, y - 1.2 * s, cx, y + 3.0 * s, rgba('#3a3428', 0.8), DETAIL_WIDTH);
    skullHead(ctx, cx, y - 3.7 * s, s, { iris: GOTHIC.brassHi });
    prepStroke(ctx, INK_WIDTH * 1.1, INK);
    ctx.beginPath();
    ctx.moveTo(cx + 2.8 * s, y - 4.2 * s);
    ctx.quadraticCurveTo(cx + 6.2 * s, y - 0.5 * s, cx + 2.8 * s, y + 3.5 * s);
    ctx.stroke();
    prepStroke(ctx, DETAIL_WIDTH * 1.2, GOTHIC.leatherHi);
    ctx.beginPath();
    ctx.moveTo(cx + 2.8 * s, y - 4.2 * s);
    ctx.quadraticCurveTo(cx + 5.6 * s, y - 0.5 * s, cx + 2.8 * s, y + 3.5 * s);
    ctx.stroke();
    detailLine(ctx, cx + 2.8 * s, y - 4.0 * s, cx + 2.8 * s, y + 3.3 * s, rgba(GOTHIC.bone, 0.7), DETAIL_WIDTH);
    fillRound(ctx, cx - 3.6 * s, y - 1.5 * s, 1.2 * s, 3.8 * s, 0.3 * s, GOTHIC.leatherDark, INK_WIDTH);
    for (let i = 0; i < 3; i++) {
      detailLine(ctx, cx - 3.4 * s + i * 0.25 * s, y - 2.2 * s, cx - 3.4 * s + i * 0.25 * s, y - 1.3 * s, GOTHIC.bone, DETAIL_WIDTH * 0.8);
    }
    rimHighlight(ctx, cx - 0.8 * s, y, 2.4 * s, 3 * s, 0.2);
  }),

  e_cult_gunner: mk(16, (ctx, box) => {
    const { cx, cy, s, bob } = box;
    const y = cy + bob * s;
    softShadow(ctx, box.ox + box.W * 0.15, box.oy + box.H * 0.72, box.W * 0.7, box.H * 0.2);
    drawBoot(ctx, cx - 2.1 * s, y + 4.5 * s, 1.9 * s, 2.1 * s, '#1a0808');
    drawBoot(ctx, cx + 0.2 * s, y + 4.5 * s, 1.9 * s, 2.1 * s, '#1a0808');
    drawCultGunnerArmor(ctx, box);
    fillGrad(ctx, cx + 1.5 * s, y - 1 * s, cx + 7 * s, y + 1.5 * s, GOTHIC.ironHi, GOTHIC.iron, GOTHIC.ironDark);
    fillRound(ctx, cx + 1.8 * s, y - 0.55 * s, 5.8 * s, 1.15 * s, 0.25 * s, ctx.fillStyle, INK_WIDTH);
    fillRound(ctx, cx + 1.2 * s, y + 0.3 * s, 1.6 * s, 2.4 * s, 0.25 * s, GOTHIC.leatherDark, DETAIL_WIDTH);
    fillRound(ctx, cx + 6.8 * s, y - 0.75 * s, 1.0 * s, 1.5 * s, 0.2 * s, GOTHIC.brass, DETAIL_WIDTH);
    detailLine(ctx, cx + 2.2 * s, y - 0.05 * s, cx + 6.5 * s, y - 0.05 * s, rgba(GOTHIC.brassHi, 0.5), DETAIL_WIDTH * 0.7);
    rimHighlight(ctx, cx - 0.6 * s, y, 2.4 * s, 3 * s, 0.2);
  }),

  e_cult_caster: mk(16, (ctx, box) => {
    const { cx, cy, s, bob } = box;
    const y = cy + bob * s;
    softShadow(ctx, box.ox + box.W * 0.15, box.oy + box.H * 0.72, box.W * 0.7, box.H * 0.2);
    drawBoot(ctx, cx - 2.0 * s, y + 4.5 * s, 1.8 * s, 2.0 * s, '#140818');
    drawBoot(ctx, cx + 0.2 * s, y + 4.5 * s, 1.8 * s, 2.0 * s, '#140818');
    drawCultCasterArmor(ctx, box);
    drawEye(ctx, cx - 0.7 * s, y - 3.3 * s, 0.42 * s, '#6a3a8a', 'glow');
    drawEye(ctx, cx + 0.7 * s, y - 3.3 * s, 0.42 * s, '#6a3a8a', 'glow');
    fillRound(ctx, cx + 3.0 * s, y - 5.5 * s, 0.85 * s, 9.5 * s, 0.25 * s, GOTHIC.boneDark, INK_WIDTH);
    for (let i = 0; i < 4; i++) {
      detailLine(ctx, cx + 2.7 * s, y - 4 * s + i * 1.8 * s, cx + 4.0 * s, y - 3.5 * s + i * 1.8 * s, rgba('#6a3a8a', 0.7), DETAIL_WIDTH * 0.8);
    }
    emissiveCore(ctx, cx + 3.4 * s, y - 5.8 * s, 1.6 * s, '#6a3a8a', 0.75);
    ctx.fillStyle = '#c8a0ff';
    ctx.beginPath();
    ctx.arc(cx + 3.4 * s, y - 5.8 * s, 0.55 * s, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, DETAIL_WIDTH);
  }),

  e_hound: mk(16, (ctx, box) => {
    const { cx, cy, s, bob } = box;
    const y = cy + bob * s;
    softShadow(ctx, box.ox + box.W * 0.1, box.oy + box.H * 0.74, box.W * 0.8, box.H * 0.18);
    // Predatory four-legged silhouette — hunched spine
    fillGrad(ctx, cx - 6 * s, y - 3 * s, cx + 6 * s, y + 4 * s, '#6a4a70', '#3a2040', '#140818');
    poly(ctx, [
      [cx - 4.8 * s, y + 1.2 * s],
      [cx - 3.5 * s, y - 0.8 * s],
      [cx - 1.0 * s, y - 2.2 * s],
      [cx + 1.5 * s, y - 1.6 * s],
      [cx + 3.5 * s, y - 0.4 * s],
      [cx + 5.2 * s, y + 0.6 * s],
      [cx + 4.5 * s, y + 2.4 * s],
      [cx + 2.0 * s, y + 2.8 * s],
      [cx - 1.5 * s, y + 2.6 * s],
      [cx - 4.2 * s, y + 2.8 * s],
    ], ctx.fillStyle, INK_WIDTH);
    hatchGrain(ctx, cx - 5 * s, y - 2.2 * s, 10 * s, 5.5 * s, 0.1, 3);
    dirShadow(ctx, cx - 5 * s, y - 2 * s, 10 * s, 5 * s, 0.4);
    // Jagged mane / ribs
    for (let i = 0; i < 5; i++) {
      const px = cx - 3.2 * s + i * 1.3 * s;
      poly(ctx, [
        [px, y - 1.8 * s],
        [px + 0.5 * s, y - 3.2 * s - (i % 2) * 0.4 * s],
        [px + 1.0 * s, y - 1.5 * s],
      ], '#1a1020', DETAIL_WIDTH);
    }
    ribCage(ctx, cx - 0.5 * s, y - 0.3 * s, s * 0.85, '#8a7088');
    // Head + snarling jaw
    fillGrad(ctx, cx + 2 * s, y - 2 * s, cx + 6 * s, y + 2 * s, '#5a3a68', '#2a1838', '#100810');
    poly(ctx, [
      [cx + 3.0 * s, y - 0.2 * s],
      [cx + 4.2 * s, y - 1.8 * s],
      [cx + 5.8 * s, y - 1.0 * s],
      [cx + 6.2 * s, y + 0.3 * s],
      [cx + 5.0 * s, y + 1.4 * s],
      [cx + 3.5 * s, y + 1.0 * s],
    ], ctx.fillStyle, INK_WIDTH);
    // Open snarl
    poly(ctx, [
      [cx + 4.8 * s, y + 0.2 * s],
      [cx + 6.0 * s, y + 0.1 * s],
      [cx + 5.5 * s, y + 1.1 * s],
      [cx + 4.6 * s, y + 0.8 * s],
    ], rgba('#6a1820', 0.85), DETAIL_WIDTH);
    for (const dx of [0, 0.5, 1.0]) {
      detailLine(ctx, cx + 4.9 * s + dx * s, y + 0.25 * s, cx + 4.85 * s + dx * s, y + 0.85 * s, GOTHIC.bone, DETAIL_WIDTH * 0.7);
    }
    drawEye(ctx, cx + 4.8 * s, y - 1.0 * s, 0.42 * s, GOTHIC.brassHi, 'angry');
    // Legs + claws
    for (const [lx, lean] of [[-3.5, -0.3], [-1.2, 0.1], [1.5, -0.2], [3.5, 0.15]]) {
      fillRound(ctx, cx + lx * s - 0.45 * s, y + 2.4 * s, 0.9 * s, 2.6 * s, 0.25 * s, '#140818', DETAIL_WIDTH);
      poly(ctx, [
        [cx + lx * s - 0.5 * s, y + 4.9 * s],
        [cx + lx * s + lean * s - 0.8 * s, y + 5.6 * s],
        [cx + lx * s + 0.5 * s, y + 5.0 * s],
      ], '#0a0608', 0);
    }
    // Tail
    prepStroke(ctx, INK_WIDTH, INK);
    ctx.beginPath();
    ctx.moveTo(cx - 4.5 * s, y + 1.0 * s);
    ctx.quadraticCurveTo(cx - 6.5 * s, y - 0.5 * s, cx - 5.8 * s, y - 2.0 * s);
    ctx.stroke();
  }),

  e_crawler: mk(14, (ctx, box) => {
    const { cx, cy, s, bob } = box;
    const y = cy + bob * s;
    softShadow(ctx, box.ox, box.oy + box.H * 0.72, box.W, box.H * 0.22);
    // Segmented chitinous abdomen
    fillGrad(ctx, cx - 5 * s, y - 2 * s, cx + 5 * s, y + 3 * s, '#a09880', '#6a6050', '#2a2818');
    for (let i = 0; i < 4; i++) {
      const sx = cx - 3.5 * s + i * 1.9 * s;
      ctx.beginPath();
      ctx.ellipse(sx, y + 0.3 * s, 1.5 * s, 1.8 * s, 0, 0, Math.PI * 2);
      ctx.fillStyle = i % 2 ? '#6a6050' : '#8a8070';
      ctx.fill();
      strokeInk(ctx, DETAIL_WIDTH);
    }
    // Carapace plates on thorax
    poly(ctx, [
      [cx - 1.5 * s, y - 1.8 * s],
      [cx + 2.5 * s, y - 2.2 * s],
      [cx + 3.5 * s, y - 0.2 * s],
      [cx + 1.5 * s, y + 1.0 * s],
      [cx - 1.8 * s, y + 0.5 * s],
    ], '#4a4838', INK_WIDTH);
    hatchGrain(ctx, cx - 4 * s, y - 2 * s, 8 * s, 4 * s, 0.1, 2.8);
    // Cephalothorax + mandibles
    ctx.beginPath();
    ctx.ellipse(cx + 3.2 * s, y - 0.6 * s, 2.0 * s, 1.5 * s, 0.1, 0, Math.PI * 2);
    ctx.fillStyle = '#3a3828';
    ctx.fill();
    strokeInk(ctx, INK_WIDTH);
    poly(ctx, [
      [cx + 4.5 * s, y - 0.3 * s],
      [cx + 6.0 * s, y + 0.8 * s],
      [cx + 5.2 * s, y + 1.0 * s],
    ], GOTHIC.boneDark, DETAIL_WIDTH);
    poly(ctx, [
      [cx + 4.3 * s, y + 0.2 * s],
      [cx + 5.8 * s, y + 1.4 * s],
      [cx + 5.0 * s, y + 1.5 * s],
    ], GOTHIC.boneDark, DETAIL_WIDTH);
    drawEye(ctx, cx + 3.5 * s, y - 0.9 * s, 0.45 * s, '#6a1820', 'socket');
    drawEye(ctx, cx + 2.6 * s, y - 0.7 * s, 0.35 * s, '#6a1820', 'socket');
    // Distinct bent arachnid legs
    for (let i = 0; i < 6; i++) {
      const side = i < 3 ? -1 : 1;
      const idx = i % 3;
      const baseX = cx + (idx - 1) * 1.4 * s;
      const baseY = y + 0.5 * s;
      const midX = baseX + side * (3.2 + idx * 0.4) * s;
      const midY = y - 1.2 * s + idx * 0.5 * s;
      const tipX = baseX + side * (4.5 + idx * 0.3) * s;
      const tipY = y + 2.8 * s + idx * 0.3 * s;
      prepStroke(ctx, INK_WIDTH * 0.9, INK);
      ctx.beginPath();
      ctx.moveTo(baseX, baseY);
      ctx.lineTo(midX, midY);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();
      prepStroke(ctx, DETAIL_WIDTH, '#5a5440');
      ctx.beginPath();
      ctx.moveTo(baseX, baseY);
      ctx.lineTo(midX, midY);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();
    }
  }),

  e_wraith: mk(16, (ctx, box) => {
    const { cx, cy, s, bob } = box;
    const y = cy + bob * s;
    emissiveCore(ctx, cx, y + 1 * s, 4.5 * s, '#4a6a58', 0.28);
    // Billowing burial shroud with wispy ragged hem
    fillGrad(ctx, cx - 5 * s, y - 6 * s, cx + 5 * s, y + 7 * s, rgba('#88a890', 0.7), rgba('#3a5a48', 0.5), rgba('#0a1810', 0.15));
    poly(ctx, [
      [cx - 1.5 * s, y - 5.2 * s],
      [cx + 1.5 * s, y - 5.2 * s],
      [cx + 4.2 * s, y - 2.0 * s],
      [cx + 3.8 * s, y + 2.5 * s],
      [cx + 4.5 * s, y + 5.8 * s],
      [cx + 2.5 * s, y + 4.5 * s],
      [cx + 1.2 * s, y + 6.2 * s],
      [cx, y + 4.8 * s],
      [cx - 1.2 * s, y + 6.2 * s],
      [cx - 2.5 * s, y + 4.5 * s],
      [cx - 4.5 * s, y + 5.8 * s],
      [cx - 3.8 * s, y + 2.5 * s],
      [cx - 4.2 * s, y - 2.0 * s],
    ], ctx.fillStyle, INK_WIDTH);
    hatchGrain(ctx, cx - 4.5 * s, y - 5 * s, 9 * s, 11 * s, 0.08, 3);
    // Deep hood void
    ctx.fillStyle = rgba('#000000', 0.75);
    ctx.beginPath();
    ctx.ellipse(cx, y - 2.8 * s, 2.2 * s, 2.0 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    drawEye(ctx, cx - 0.75 * s, y - 2.6 * s, 0.42 * s, '#7fe3ff', 'glow');
    drawEye(ctx, cx + 0.75 * s, y - 2.6 * s, 0.42 * s, '#7fe3ff', 'glow');
    // Spectral chains
    for (const side of [-1, 1]) {
      prepStroke(ctx, DETAIL_WIDTH, rgba('#88a890', 0.65));
      ctx.beginPath();
      ctx.moveTo(cx + side * 2.5 * s, y - 1 * s);
      ctx.quadraticCurveTo(cx + side * 4.5 * s, y + 1.5 * s, cx + side * 3.2 * s, y + 4.5 * s);
      ctx.stroke();
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.ellipse(cx + side * (3.0 + i * 0.2) * s, y + i * 1.5 * s, 0.45 * s, 0.35 * s, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    // Lantern glow
    emissiveCore(ctx, cx + 3.8 * s, y + 1.5 * s, 1.4 * s, '#c9a04a', 0.7);
    fillRound(ctx, cx + 3.4 * s, y + 1.1 * s, 0.9 * s, 1.3 * s, 0.2 * s, rgba('#c9a04a', 0.5), DETAIL_WIDTH);
  }),

  e_drone: mk(12, (ctx, box) => {
    const { cx, cy, s, bob } = box;
    const y = cy + bob * s;
    softShadow(ctx, box.ox + 2 * s, box.oy + box.H * 0.72, box.W * 0.7, box.H * 0.18);
    fillGrad(ctx, cx - 4 * s, y - 3 * s, cx + 4 * s, y + 3 * s, GOTHIC.ironHi, GOTHIC.iron, GOTHIC.ironDark);
    // Beveled chassis with rivets (not plain oval)
    poly(ctx, [
      [cx - 3.8 * s, y - 0.5 * s],
      [cx - 2.5 * s, y - 2.4 * s],
      [cx + 2.5 * s, y - 2.4 * s],
      [cx + 3.8 * s, y - 0.5 * s],
      [cx + 3.2 * s, y + 2.0 * s],
      [cx - 3.2 * s, y + 2.0 * s],
    ], ctx.fillStyle, INK_WIDTH);
    hatchGrain(ctx, cx - 4 * s, y - 2.5 * s, 8 * s, 5 * s, 0.1, 3);
    for (const [dx, dy] of [[-2.5, -1.5], [2.5, -1.5], [-2.8, 1.2], [2.8, 1.2]]) {
      ctx.fillStyle = GOTHIC.brass;
      ctx.beginPath();
      ctx.arc(cx + dx * s, y + dy * s, 0.28 * s, 0, Math.PI * 2);
      ctx.fill();
    }
    emissiveCore(ctx, cx, y, 1.2 * s, '#4a7088', 0.7);
    drawEye(ctx, cx + 1.2 * s, y - 0.4 * s, 0.38 * s, '#7fe3ff', 'glow');
    fillRound(ctx, cx - 5.2 * s, y - 0.45 * s, 1.6 * s, 0.9 * s, 0.25 * s, GOTHIC.iron, DETAIL_WIDTH);
    fillRound(ctx, cx + 3.6 * s, y - 0.45 * s, 1.6 * s, 0.9 * s, 0.25 * s, GOTHIC.iron, DETAIL_WIDTH);
  }),

  e_turret: mk(16, (ctx, box) => {
    const { cx, cy, s } = box;
    softShadow(ctx, box.ox + 2 * s, box.oy + box.H * 0.72, box.W * 0.7, box.H * 0.2);
    fillRound(ctx, cx - 4.8 * s, cy + 2.2 * s, 9.6 * s, 3.0 * s, 0.4 * s, GOTHIC.ironDark, INK_WIDTH);
    fillGrad(ctx, cx - 4 * s, cy - 3 * s, cx + 4 * s, cy + 3 * s, GOTHIC.ironHi, '#6a4830', GOTHIC.ironDark);
    poly(ctx, [
      [cx - 3.8 * s, cy + 1.5 * s],
      [cx - 3.2 * s, cy - 2.5 * s],
      [cx + 3.2 * s, cy - 2.5 * s],
      [cx + 3.8 * s, cy + 1.5 * s],
    ], ctx.fillStyle, INK_WIDTH);
    hatchGrain(ctx, cx - 4 * s, cy - 3 * s, 8 * s, 5 * s, 0.1, 3);
    fillRound(ctx, cx + 1.5 * s, cy - 0.9 * s, 5.0 * s, 1.5 * s, 0.3 * s, GOTHIC.iron, INK_WIDTH);
    drawEye(ctx, cx - 0.9 * s, cy - 0.9 * s, 0.48 * s, '#c45a2e', 'glow');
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
    // Stacked stone slabs
    for (const [dx, dy, w, h] of [
      [-5.5, -1.5, 11, 4], [-4.5, 2.0, 9, 3.5], [-3.5, 5.0, 7, 2.5],
    ]) {
      poly(ctx, [
        [cx + dx * s, y + dy * s],
        [cx + (dx + w) * s, y + dy * s],
        [cx + (dx + w - 0.5) * s, y + (dy + h) * s],
        [cx + (dx + 0.5) * s, y + (dy + h) * s],
      ], dy < 0 ? '#6a4830' : '#4a3020', INK_WIDTH);
    }
    hatchGrain(ctx, cx - 5.5 * s, y - 2 * s, 11 * s, 10 * s, 0.1, 3.5);
    fillRound(ctx, cx - 3.5 * s, y - 6.0 * s, 7 * s, 4.0 * s, s * 0.5, '#6a4830', INK_WIDTH);
    drawEye(ctx, cx - 1.2 * s, y - 4.3 * s, 0.5 * s, '#c45a2e', 'socket');
    drawEye(ctx, cx + 1.2 * s, y - 4.3 * s, 0.5 * s, '#c45a2e', 'socket');
    for (const dx of [-3.8, 3.8]) {
      fillRound(ctx, cx + dx * s - 1.4 * s, y + 4.2 * s, 2.8 * s, 3.8 * s, 0.45 * s, '#3a2818', INK_WIDTH);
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
      poly(ctx, [
        [x - 1.2 * s, yy],
        [x - 0.3 * s, yy - 1.0 * s],
        [x + 1.3 * s, yy - 0.3 * s],
        [x + 0.8 * s, yy + 0.9 * s],
        [x - 0.6 * s, yy + 0.8 * s],
      ], ctx.fillStyle, DETAIL_WIDTH);
      drawEye(ctx, x + 0.35 * s, yy - 0.2 * s, 0.28 * s, GOTHIC.brassHi, 'glow');
    }
  }),

  e_foreman_mech: mk(22, (ctx, box) => {
    const { cx, cy, s, bob } = box;
    const y = cy + bob * s;
    softShadow(ctx, box.ox + box.W * 0.1, box.oy + box.H * 0.76, box.W * 0.8, box.H * 0.16);
    // Riveted cast-iron furnace chassis
    fillGrad(ctx, cx - 7 * s, y - 6 * s, cx + 7 * s, y + 7 * s, GOTHIC.ironHi, '#5a4830', '#1a1008');
    poly(ctx, [
      [cx - 6.2 * s, y - 2.5 * s],
      [cx - 5.0 * s, y - 5.5 * s],
      [cx + 5.0 * s, y - 5.5 * s],
      [cx + 6.2 * s, y - 2.5 * s],
      [cx + 5.5 * s, y + 5.5 * s],
      [cx - 5.5 * s, y + 5.5 * s],
    ], ctx.fillStyle, INK_WIDTH);
    hatchGrain(ctx, cx - 6 * s, y - 5.5 * s, 12 * s, 11 * s, 0.1, 3.5);
    // Beveled iron pauldrons
    poly(ctx, [
      [cx - 6.5 * s, y - 3.5 * s],
      [cx - 7.5 * s, y - 1.5 * s],
      [cx - 5.8 * s, y + 0.5 * s],
      [cx - 4.5 * s, y - 2.0 * s],
    ], GOTHIC.ironDark, INK_WIDTH);
    poly(ctx, [
      [cx + 6.5 * s, y - 3.5 * s],
      [cx + 7.5 * s, y - 1.5 * s],
      [cx + 5.8 * s, y + 0.5 * s],
      [cx + 4.5 * s, y - 2.0 * s],
    ], GOTHIC.ironDark, INK_WIDTH);
    // Furnace grate slit
    fillRound(ctx, cx - 2.8 * s, y - 0.5 * s, 5.6 * s, 2.8 * s, 0.3 * s, '#1a0808', INK_WIDTH);
    for (let i = 0; i < 5; i++) {
      detailLine(ctx, cx - 2.4 * s + i * 1.2 * s, y - 0.3 * s, cx - 2.4 * s + i * 1.2 * s, y + 2.0 * s, '#c45a2e', DETAIL_WIDTH);
    }
    emissiveCore(ctx, cx, y + 0.9 * s, 2.2 * s, '#c45a2e', 0.55);
    // Smokestack / pipes
    fillRound(ctx, cx - 1.0 * s, y - 8.5 * s, 2.0 * s, 3.5 * s, 0.3 * s, GOTHIC.ironDark, INK_WIDTH);
    fillRound(ctx, cx + 2.5 * s, y - 7.2 * s, 1.2 * s, 2.5 * s, 0.25 * s, GOTHIC.iron, DETAIL_WIDTH);
    prepStroke(ctx, DETAIL_WIDTH, GOTHIC.ironHi);
    ctx.beginPath();
    ctx.moveTo(cx + 3.8 * s, y - 5.5 * s);
    ctx.quadraticCurveTo(cx + 6 * s, y - 4 * s, cx + 5.5 * s, y - 1 * s);
    ctx.stroke();
    // Articulated industrial cannon arm
    fillRound(ctx, cx + 4.5 * s, y - 1.5 * s, 5.5 * s, 1.8 * s, 0.35 * s, GOTHIC.iron, INK_WIDTH);
    fillRound(ctx, cx + 9.2 * s, y - 2.0 * s, 2.2 * s, 2.8 * s, 0.3 * s, GOTHIC.brassDark, INK_WIDTH);
    for (const [dx, dy] of [[-4, -4], [4, -4], [-4.5, 3], [4.5, 3], [0, 5]]) {
      ctx.fillStyle = GOTHIC.brass;
      ctx.beginPath();
      ctx.arc(cx + dx * s, y + dy * s, 0.32 * s, 0, Math.PI * 2);
      ctx.fill();
    }
    drawEye(ctx, cx - 1.3 * s, y - 3.8 * s, 0.45 * s, '#4a7088', 'glow');
    drawEye(ctx, cx + 1.3 * s, y - 3.8 * s, 0.45 * s, '#4a7088', 'glow');
  }),

  e_sporeweaver: mk(18, (ctx, box) => {
    const { cx, cy, s, bob } = box;
    const y = cy + bob * s;
    softShadow(ctx, box.ox + box.W * 0.15, box.oy + box.H * 0.76, box.W * 0.7, box.H * 0.16);
    emissiveCore(ctx, cx, y - 2.5 * s, 4 * s, GOTHIC.moss, 0.4);
    fillGrad(ctx, cx - 5 * s, y - 6.5 * s, cx + 5 * s, y, '#6a8a4a', '#3a5a28', '#1a2810');
    poly(ctx, [
      [cx - 4.5 * s, y - 1 * s],
      [cx - 3.5 * s, y - 5.5 * s],
      [cx, y - 6.8 * s],
      [cx + 3.5 * s, y - 5.5 * s],
      [cx + 4.5 * s, y - 1 * s],
      [cx + 2.5 * s, y + 1.5 * s],
      [cx - 2.5 * s, y + 1.5 * s],
    ], ctx.fillStyle, INK_WIDTH);
    hatchGrain(ctx, cx - 5 * s, y - 6.5 * s, 10 * s, 9 * s, 0.1, 3);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      emissiveCore(ctx, cx + Math.cos(a) * 2.8 * s, y - 2.5 * s + Math.sin(a) * 2.2 * s, 0.7 * s, '#8aba40', 0.6);
    }
    fillRound(ctx, cx - 1.8 * s, y + 0.8 * s, 3.6 * s, 4.5 * s, s * 0.7, '#2a3a18', INK_WIDTH);
    drawEye(ctx, cx - 1.2 * s, y - 2.8 * s, 0.48 * s, GOTHIC.brassHi, 'socket');
    drawEye(ctx, cx + 1.2 * s, y - 2.8 * s, 0.48 * s, GOTHIC.brassHi, 'socket');
  }),

  e_dread_knight: mk(20, (ctx, box) => {
    // Base skeleton + weapons, then plate layers, then weapons again on top for readability.
    drawDreadKnightBase(ctx, box);
    drawDreadKnightArmor(ctx, box);
    const { cx, cy, s, bob } = box;
    const y = cy + bob * s;
    fillGrad(ctx, cx - 7 * s, y - 3 * s, cx - 2 * s, y + 5 * s, GOTHIC.ironHi, GOTHIC.iron, GOTHIC.obsidian);
    poly(ctx, [
      [cx - 3.2 * s, y - 3.5 * s],
      [cx - 6.5 * s, y - 2.5 * s],
      [cx - 6.8 * s, y + 3.5 * s],
      [cx - 5.0 * s, y + 5.2 * s],
      [cx - 3.0 * s, y + 4.0 * s],
    ], ctx.fillStyle, INK_WIDTH);
    detailLine(ctx, cx - 4.8 * s, y - 2 * s, cx - 4.8 * s, y + 3.5 * s, GOTHIC.crimson, DETAIL_WIDTH);
    fillRound(ctx, cx + 3.5 * s, y - 6.5 * s, 1.0 * s, 11 * s, 0.25 * s, GOTHIC.iron, INK_WIDTH);
    poly(ctx, [
      [cx + 2.8 * s, y - 6.2 * s],
      [cx + 4.0 * s, y - 9.0 * s],
      [cx + 5.2 * s, y - 6.2 * s],
      [cx + 4.0 * s, y - 5.5 * s],
    ], GOTHIC.ironHi, INK_WIDTH);
    fillRound(ctx, cx + 3.2 * s, y + 3.5 * s, 1.6 * s, 1.4 * s, 0.25 * s, GOTHIC.leatherDark, DETAIL_WIDTH);
  }),

  e_rift_sentinel: mk(22, (ctx, box) => {
    const { cx, cy, s, bob } = box;
    const y = cy + bob * s;
    softShadow(ctx, box.ox + box.W * 0.1, box.oy + box.H * 0.76, box.W * 0.8, box.H * 0.16);
    fillGrad(ctx, cx - 7 * s, y - 6 * s, cx + 7 * s, y + 7 * s, '#6a4a88', '#2a1840', '#0a0414');
    poly(ctx, [
      [cx - 5.5 * s, y - 2 * s],
      [cx - 4 * s, y - 5.5 * s],
      [cx + 4 * s, y - 5.5 * s],
      [cx + 5.5 * s, y - 2 * s],
      [cx + 4.5 * s, y + 5.5 * s],
      [cx - 4.5 * s, y + 5.5 * s],
    ], ctx.fillStyle, INK_WIDTH);
    hatchGrain(ctx, cx - 5.5 * s, y - 5.5 * s, 11 * s, 11 * s, 0.1, 3.5);
    emissiveCore(ctx, cx, y - 0.8 * s, 2.8 * s, '#4a7088', 0.65);
    drawEye(ctx, cx - 1.3 * s, y - 2.5 * s, 0.48 * s, '#7fe3ff', 'glow');
    drawEye(ctx, cx + 1.3 * s, y - 2.5 * s, 0.48 * s, '#7fe3ff', 'glow');
    prepStroke(ctx, DETAIL_WIDTH, rgba('#4a7088', 0.7));
    ctx.beginPath();
    ctx.arc(cx, y - 0.8 * s, 4 * s, 0.25, Math.PI * 1.55);
    ctx.stroke();
  }),

  e_drill_colossus: mk(44, (ctx, box) => {
    const { cx, cy, s } = box;
    softShadow(ctx, box.ox + box.W * 0.15, box.oy + box.H * 0.8, box.W * 0.7, box.H * 0.14);
    // Heavy riveted cast-iron furnace chassis
    fillGrad(ctx, cx - 14 * s, cy - 12 * s, cx + 14 * s, cy + 14 * s, GOTHIC.ironHi, '#6a4830', '#1a1008');
    poly(ctx, [
      [cx - 12 * s, cy - 4 * s],
      [cx - 10 * s, cy - 10 * s],
      [cx + 10 * s, cy - 10 * s],
      [cx + 12 * s, cy - 4 * s],
      [cx + 11 * s, cy + 10 * s],
      [cx - 11 * s, cy + 10 * s],
    ], ctx.fillStyle, INK_WIDTH);
    hatchGrain(ctx, cx - 12 * s, cy - 10 * s, 24 * s, 20 * s, 0.1, 4);
    // Beveled pauldrons
    for (const side of [-1, 1]) {
      poly(ctx, [
        [cx + side * 8 * s, cy - 8 * s],
        [cx + side * 14 * s, cy - 6 * s],
        [cx + side * 13 * s, cy + 2 * s],
        [cx + side * 8 * s, cy - 1 * s],
      ], GOTHIC.ironDark, INK_WIDTH);
    }
    // Furnace grate
    fillRound(ctx, cx - 5 * s, cy - 2 * s, 10 * s, 5 * s, 0.4 * s, '#1a0808', INK_WIDTH);
    for (let i = 0; i < 6; i++) {
      detailLine(ctx, cx - 4.2 * s + i * 1.6 * s, cy - 1.5 * s, cx - 4.2 * s + i * 1.6 * s, cy + 2.5 * s, '#c45a2e', DETAIL_WIDTH);
    }
    emissiveCore(ctx, cx, cy + 0.5 * s, 4 * s, '#c45a2e', 0.5);
    // Smokestacks
    fillRound(ctx, cx - 3 * s, cy - 16 * s, 2.5 * s, 7 * s, 0.4 * s, GOTHIC.ironDark, INK_WIDTH);
    fillRound(ctx, cx + 1.5 * s, cy - 14 * s, 1.8 * s, 5 * s, 0.3 * s, GOTHIC.iron, DETAIL_WIDTH);
    // Spiral iron drill bit
    fillGrad(ctx, cx - 3 * s, cy + 8 * s, cx + 3 * s, cy + 20 * s, GOTHIC.ironHi, GOTHIC.iron, GOTHIC.obsidian);
    poly(ctx, [
      [cx - 3.5 * s, cy + 9 * s],
      [cx + 3.5 * s, cy + 9 * s],
      [cx + 1.2 * s, cy + 16 * s],
      [cx, cy + 20 * s],
      [cx - 1.2 * s, cy + 16 * s],
    ], ctx.fillStyle, INK_WIDTH);
    for (let i = 0; i < 5; i++) {
      const yy = cy + 10 * s + i * 1.6 * s;
      const w = 3.2 * s - i * 0.45 * s;
      detailLine(ctx, cx - w, yy, cx + w, yy + 0.6 * s, rgba(GOTHIC.brass, 0.6), DETAIL_WIDTH);
    }
    // Rivets
    for (const [dx, dy] of [[-8, -7], [8, -7], [-9, 4], [9, 4], [-6, 8], [6, 8]]) {
      ctx.fillStyle = GOTHIC.brass;
      ctx.beginPath();
      ctx.arc(cx + dx * s, cy + dy * s, 0.45 * s, 0, Math.PI * 2);
      ctx.fill();
    }
    // Helm / optic
    fillRound(ctx, cx - 5.5 * s, cy - 13 * s, 11 * s, 5.5 * s, s * 0.5, '#5a4030', INK_WIDTH);
    drawEye(ctx, cx - 2.2 * s, cy - 10.5 * s, 0.6 * s, '#c45a2e', 'glow');
    drawEye(ctx, cx + 2.2 * s, cy - 10.5 * s, 0.6 * s, '#c45a2e', 'glow');
  }),

  e_rootmother: mk(44, (ctx, box) => {
    const { cx, cy, s } = box;
    softShadow(ctx, box.ox + box.W * 0.15, box.oy + box.H * 0.8, box.W * 0.7, box.H * 0.14);
    // Massive twisted gnarled trunk — NOT a plain green circle
    fillGrad(ctx, cx - 14 * s, cy - 14 * s, cx + 14 * s, cy + 14 * s, '#5a7a3a', '#2a4018', '#0a1808');
    poly(ctx, [
      [cx - 8 * s, cy + 12 * s],
      [cx - 11 * s, cy + 4 * s],
      [cx - 13 * s, cy - 4 * s],
      [cx - 9 * s, cy - 12 * s],
      [cx - 3 * s, cy - 15 * s],
      [cx + 2 * s, cy - 14 * s],
      [cx + 8 * s, cy - 11 * s],
      [cx + 12 * s, cy - 3 * s],
      [cx + 11 * s, cy + 5 * s],
      [cx + 8 * s, cy + 12 * s],
      [cx + 3 * s, cy + 10 * s],
      [cx, cy + 14 * s],
      [cx - 3 * s, cy + 10 * s],
    ], ctx.fillStyle, INK_WIDTH);
    hatchGrain(ctx, cx - 13 * s, cy - 15 * s, 26 * s, 28 * s, 0.1, 4);
    dirShadow(ctx, cx - 12 * s, cy - 12 * s, 24 * s, 26 * s, 0.4);
    // Thick knotted roots
    for (const [x0, y0, x1, y1, x2, y2] of [
      [-10, 10, -16, 14, -14, 18],
      [-4, 12, -6, 17, -2, 19],
      [4, 12, 7, 17, 3, 19],
      [10, 10, 16, 13, 14, 18],
    ]) {
      prepStroke(ctx, INK_WIDTH * 1.4, INK);
      ctx.beginPath();
      ctx.moveTo(cx + x0 * s, cy + y0 * s);
      ctx.quadraticCurveTo(cx + x1 * s, cy + y1 * s, cx + x2 * s, cy + y2 * s);
      ctx.stroke();
      prepStroke(ctx, DETAIL_WIDTH * 1.5, '#3a5a28');
      ctx.beginPath();
      ctx.moveTo(cx + x0 * s, cy + y0 * s);
      ctx.quadraticCurveTo(cx + x1 * s, cy + y1 * s, cx + x2 * s, cy + y2 * s);
      ctx.stroke();
    }
    // Jagged bark plates
    for (let i = 0; i < 7; i++) {
      const a = -1.2 + i * 0.4;
      const r0 = 5 * s;
      const r1 = 11 * s + (i % 2) * 2 * s;
      poly(ctx, [
        [cx + Math.cos(a) * r0, cy - 2 * s + Math.sin(a) * r0 * 0.6],
        [cx + Math.cos(a - 0.12) * r1, cy - 4 * s + Math.sin(a) * r1 * 0.7],
        [cx + Math.cos(a + 0.12) * r1, cy - 4 * s + Math.sin(a) * r1 * 0.7],
      ], i % 2 ? '#3a5a28' : '#1a3010', DETAIL_WIDTH);
    }
    // Bioluminescent fungal spores
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const rr = 6 + (i % 3) * 2.5;
      emissiveCore(ctx, cx + Math.cos(a) * rr * s, cy - 2 * s + Math.sin(a) * rr * 0.7 * s, 1.1 * s, '#8aba40', 0.55);
    }
    // Thorns
    for (let i = 0; i < 6; i++) {
      const a = -0.8 + i * 0.35;
      poly(ctx, [
        [cx + Math.cos(a) * 9 * s, cy + Math.sin(a) * 8 * s],
        [cx + Math.cos(a) * 14 * s, cy + Math.sin(a) * 12 * s],
        [cx + Math.cos(a + 0.15) * 9.5 * s, cy + Math.sin(a + 0.1) * 8.5 * s],
      ], '#1a2810', DETAIL_WIDTH);
    }
    // Face hollow in trunk
    ctx.fillStyle = rgba('#000000', 0.55);
    ctx.beginPath();
    ctx.ellipse(cx, cy - 1.5 * s, 4.5 * s, 3.5 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    drawEye(ctx, cx - 2.8 * s, cy - 2.0 * s, 0.65 * s, GOTHIC.brassHi, 'socket');
    drawEye(ctx, cx + 2.8 * s, cy - 2.0 * s, 0.65 * s, GOTHIC.brassHi, 'socket');
    // Gaping maw of bark
    poly(ctx, [
      [cx - 2.5 * s, cy + 0.5 * s],
      [cx + 2.5 * s, cy + 0.5 * s],
      [cx + 1.5 * s, cy + 3.5 * s],
      [cx - 1.5 * s, cy + 3.5 * s],
    ], rgba('#0a1808', 0.85), DETAIL_WIDTH);
  }),

  e_tomb_lich: mk(32, (ctx, box) => {
    drawTombLichBase(ctx, box);
    drawTombLichArmor(ctx, box);
  }),

  e_aethelgard: (ctx, opts = {}) => drawAethelgard(ctx, opts.ox || 0, opts.oy || 0, opts.w || 44, opts.h || 44),
  e_observatory_archon: (ctx, opts = {}) => drawObservatoryArchon(ctx, opts.ox || 0, opts.oy || 0, opts.w || 44, opts.h || 44),
};
