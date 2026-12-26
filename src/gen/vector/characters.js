// @ts-check
/**
 * Dark-gothic explorer + cosmetic overlays (realistic dark-fantasy proportions).
 * player_side faces LEFT so Avatar flipX (aim right) mirrors correctly.
 */
import {
  ART_SCALE, INK, INK_WIDTH, DETAIL_WIDTH, GOTHIC, rgba, prepStroke, roundRectPath,
  softShadow, rimHighlight, moonRim, emissiveCore, fillGrad, fillRound, strokeInk,
  drawBoot, drawEye, metaBox, detailLine, poly, hatchGrain, dirShadow,
} from './common.js';

/**
 * Hooded gothic explorer. Canvas is 16*ART_SCALE square.
 * Proportions: taller torso, smaller head, cloak — no cartoony smile.
 * @param {CanvasRenderingContext2D} ctx
 * @param {'down'|'up'|'side'} dir
 */
export function drawPlayer(ctx, dir, frame = 0, ox = 0, oy = 0) {
  const s = ART_SCALE;
  const bob = frame ? -1 * s * 0.15 : 0;
  const cx = ox + 8 * s;
  const cy = oy + 8.2 * s + bob;
  softShadow(ctx, ox + 2.5 * s, oy + 12 * s, 11 * s, 4 * s);

  // Cloak / coat silhouette (behind legs for down/side)
  if (dir === 'side') {
    // Trailing cloak billows RIGHT while figure faces LEFT
    fillGrad(ctx, cx - 3 * s, cy - 1 * s, cx + 6 * s, cy + 6 * s, GOTHIC.cloakHi, GOTHIC.cloak, GOTHIC.obsidian);
    poly(ctx, [
      [cx - 2.8 * s, cy - 0.6 * s],
      [cx + 2.2 * s, cy - 0.4 * s],
      [cx + 5.8 * s, cy + 4.8 * s],
      [cx + 3.2 * s, cy + 5.6 * s],
      [cx + 0.5 * s, cy + 4.0 * s],
      [cx - 2.2 * s, cy + 5.2 * s],
      [cx - 3.5 * s, cy + 3.5 * s],
    ], ctx.fillStyle, INK_WIDTH);
    hatchGrain(ctx, cx - 3.5 * s, cy - 0.6 * s, 9.5 * s, 6.5 * s, 0.12, 2.8);
  } else if (dir !== 'up') {
    fillGrad(ctx, cx - 5 * s, cy - 1 * s, cx + 5 * s, cy + 6 * s, GOTHIC.cloakHi, GOTHIC.cloak, GOTHIC.obsidian);
    poly(ctx, [
      [cx - 4.8 * s, cy - 0.5 * s],
      [cx + 4.8 * s, cy - 0.5 * s],
      [cx + 5.5 * s, cy + 5.5 * s],
      [cx + 1.5 * s, cy + 4.2 * s],
      [cx, cy + 5.8 * s],
      [cx - 1.5 * s, cy + 4.2 * s],
      [cx - 5.5 * s, cy + 5.5 * s],
    ], ctx.fillStyle, INK_WIDTH);
    hatchGrain(ctx, cx - 5.5 * s, cy - 0.5 * s, 11 * s, 7 * s, 0.1, 3.2);
  }

  // Boots — weathered leather
  const legSpread = frame ? 2.2 * s : 1.35 * s;
  if (dir === 'side') {
    drawBoot(ctx, cx - 2.4 * s, cy + 4.5 * s, 2.5 * s, 2.5 * s, GOTHIC.leatherDark);
    drawBoot(ctx, cx + 0.2 * s, cy + 4.6 * s, 2.2 * s, 2.4 * s, GOTHIC.leatherDark);
  } else {
    drawBoot(ctx, cx - legSpread - 1.15 * s, cy + 4.5 * s, 2.4 * s, 2.6 * s, GOTHIC.leatherDark);
    drawBoot(ctx, cx + legSpread - 1.15 * s, cy + 4.5 * s, 2.4 * s, 2.6 * s, GOTHIC.leatherDark);
  }

  // Legs
  fillGrad(ctx, cx - 2.5 * s, cy + 2.2 * s, cx + 2.5 * s, cy + 5.5 * s, GOTHIC.leatherHi, GOTHIC.leather, GOTHIC.leatherDark);
  fillRound(ctx, cx - legSpread - 0.9 * s, cy + 2.8 * s, 1.8 * s, 2.5 * s, s * 0.35, ctx.fillStyle, INK_WIDTH);
  fillRound(ctx, cx + legSpread - 0.9 * s, cy + 2.8 * s, 1.8 * s, 2.5 * s, s * 0.35, GOTHIC.leather, INK_WIDTH);

  // Torso — weathered leather + iron plates
  if (dir === 'side') {
    // Narrower profile torso facing LEFT
    fillGrad(ctx, cx - 3.2 * s, cy - 2.0 * s, cx + 2.4 * s, cy + 4 * s, GOTHIC.leatherHi, GOTHIC.leather, GOTHIC.leatherDark);
    poly(ctx, [
      [cx - 2.8 * s, cy - 1.8 * s],
      [cx + 2.0 * s, cy - 1.6 * s],
      [cx + 2.4 * s, cy + 3.6 * s],
      [cx - 3.0 * s, cy + 3.8 * s],
    ], ctx.fillStyle, INK_WIDTH);
    dirShadow(ctx, cx - 3.0 * s, cy - 1.8 * s, 5.4 * s, 5.8 * s, 0.42);
    hatchGrain(ctx, cx - 3.0 * s, cy - 1.8 * s, 5.4 * s, 5.8 * s, 0.1, 2.8);
    fillGrad(ctx, cx - 2.2 * s, cy - 0.6 * s, cx + 1.2 * s, cy + 2.6 * s, GOTHIC.ironHi, GOTHIC.iron, GOTHIC.ironDark);
    fillRound(ctx, cx - 2.0 * s, cy - 0.5 * s, 3.4 * s, 3.0 * s, s * 0.3, ctx.fillStyle, DETAIL_WIDTH);
    fillRound(ctx, cx - 2.6 * s, cy - 2.0 * s, 4.4 * s, 1.05 * s, s * 0.3, GOTHIC.crimson, INK_WIDTH);
    fillRound(ctx, cx - 2.8 * s, cy + 3.1 * s, 5.0 * s, 0.9 * s, 0.2 * s, GOTHIC.obsidian, INK_WIDTH);
    fillRound(ctx, cx - 1.4 * s, cy + 2.95 * s, 1.4 * s, 1.15 * s, 0.2 * s, GOTHIC.brass, DETAIL_WIDTH);
  } else {
    fillGrad(ctx, cx - 4 * s, cy - 2.2 * s, cx + 4 * s, cy + 4 * s, GOTHIC.leatherHi, GOTHIC.leather, GOTHIC.leatherDark);
    fillRound(ctx, cx - 3.6 * s, cy - 1.8 * s, 7.2 * s, 6.4 * s, s * 0.7, ctx.fillStyle, INK_WIDTH);
    dirShadow(ctx, cx - 3.6 * s, cy - 1.8 * s, 7.2 * s, 6.4 * s, 0.4);
    hatchGrain(ctx, cx - 3.6 * s, cy - 1.8 * s, 7.2 * s, 6.4 * s, 0.09, 3);

    // Iron chest plate
    fillGrad(ctx, cx - 2.6 * s, cy - 0.8 * s, cx + 2.6 * s, cy + 2.8 * s, GOTHIC.ironHi, GOTHIC.iron, GOTHIC.ironDark);
    fillRound(ctx, cx - 2.5 * s, cy - 0.6 * s, 5.0 * s, 3.4 * s, s * 0.35, ctx.fillStyle, DETAIL_WIDTH);
    detailLine(ctx, cx - 1.8 * s, cy + 0.4 * s, cx + 1.8 * s, cy + 0.4 * s, rgba('#000', 0.4), 1);
    detailLine(ctx, cx, cy - 0.4 * s, cx, cy + 2.4 * s, rgba('#000', 0.35), 1);
    for (const dx of [-1.6, 1.6]) {
      ctx.fillStyle = GOTHIC.brass;
      ctx.beginPath();
      ctx.arc(cx + dx * s, cy + 0.2 * s, 0.35 * s, 0, Math.PI * 2);
      ctx.fill();
    }

    fillRound(ctx, cx - 3.0 * s, cy - 2.1 * s, 6.0 * s, 1.2 * s, s * 0.35, GOTHIC.crimson, INK_WIDTH);
    detailLine(ctx, cx - 2.2 * s, cy - 1.5 * s, cx + 2.2 * s, cy - 1.5 * s, rgba('#a82830', 0.45), 1);

    fillRound(ctx, cx - 3.4 * s, cy + 3.2 * s, 6.8 * s, 0.95 * s, 0.2 * s, GOTHIC.obsidian, INK_WIDTH);
    fillRound(ctx, cx - 0.85 * s, cy + 3.05 * s, 1.7 * s, 1.25 * s, 0.2 * s, GOTHIC.brass, DETAIL_WIDTH);
  }

  // Arms
  if (dir === 'side') {
    // Clear LEFT profile: leading arm + shoulder forward, trailing arm tucked behind cloak
    fillRound(ctx, cx - 5.2 * s, cy - 0.4 * s, 1.7 * s, 3.6 * s, s * 0.4, GOTHIC.leather, INK_WIDTH);
    ellipseSkin(ctx, cx - 4.5 * s, cy + 3.5 * s, 0.7 * s);
    // Far shoulder hint only
    fillRound(ctx, cx + 1.6 * s, cy + 0.1 * s, 1.2 * s, 2.4 * s, s * 0.3, GOTHIC.leatherDark, DETAIL_WIDTH);
  } else if (dir !== 'up') {
    fillRound(ctx, cx - 4.8 * s, cy + 0.1 * s, 1.55 * s, 3.3 * s, s * 0.4, GOTHIC.leather, INK_WIDTH);
    fillRound(ctx, cx + 3.25 * s, cy + 0.1 * s, 1.55 * s, 3.3 * s, s * 0.4, GOTHIC.leather, INK_WIDTH);
    ellipseSkin(ctx, cx - 4.0 * s, cy + 3.5 * s, 0.75 * s);
    ellipseSkin(ctx, cx + 4.0 * s, cy + 3.5 * s, 0.75 * s);
  } else {
    fillRound(ctx, cx - 4.4 * s, cy + 0.3 * s, 1.4 * s, 2.9 * s, s * 0.35, GOTHIC.leatherDark, INK_WIDTH);
    fillRound(ctx, cx + 3.0 * s, cy + 0.3 * s, 1.4 * s, 2.9 * s, s * 0.35, GOTHIC.leatherDark, INK_WIDTH);
  }

  // Head — compact under deep hood (realistic dark-fantasy, not big-headed cartoon)
  const headY = cy - 3.85 * s;
  const headR = 2.15 * s;
  if (dir !== 'up') {
    const skin = ctx.createRadialGradient(cx - 0.5 * s, headY - 0.6 * s, 0, cx, headY, headR);
    skin.addColorStop(0, GOTHIC.skinHi);
    skin.addColorStop(0.55, GOTHIC.skin);
    skin.addColorStop(1, GOTHIC.skinDark);
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(cx, headY, headR, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, INK_WIDTH);
    dirShadow(ctx, cx - headR, headY - headR, headR * 2, headR * 2, 0.4);
  }

  // Deep hood / shadowed visor — most of the face sits in crushed black
  if (dir === 'up') {
    fillGrad(ctx, cx - 3.4 * s, headY - 3.0 * s, cx + 3.4 * s, headY + 1 * s, GOTHIC.cloakHi, GOTHIC.cloak, GOTHIC.obsidian);
    poly(ctx, [
      [cx - 3.2 * s, headY + 0.8 * s],
      [cx - 3.5 * s, headY - 2.2 * s],
      [cx, headY - 3.5 * s],
      [cx + 3.5 * s, headY - 2.2 * s],
      [cx + 3.2 * s, headY + 0.8 * s],
      [cx, headY + 1.4 * s],
    ], ctx.fillStyle, INK_WIDTH);
    hatchGrain(ctx, cx - 3.5 * s, headY - 3.5 * s, 7 * s, 5.5 * s, 0.12, 2.8);
  } else {
    fillGrad(ctx, cx - 4 * s, headY - 3.6 * s, cx + 4 * s, headY + 1.8 * s, GOTHIC.cloakHi, GOTHIC.cloak, GOTHIC.obsidian);
    poly(ctx, [
      [cx - 3.4 * s, headY + 0.3 * s],
      [cx - 3.7 * s, headY - 2.4 * s],
      [cx - 1.4 * s, headY - 3.4 * s],
      [cx, headY - 3.7 * s],
      [cx + 1.4 * s, headY - 3.4 * s],
      [cx + 3.7 * s, headY - 2.4 * s],
      [cx + 3.4 * s, headY + 0.3 * s],
      [cx + 2.6 * s, headY + 1.5 * s],
      [cx, headY + 0.6 * s],
      [cx - 2.6 * s, headY + 1.5 * s],
    ], ctx.fillStyle, INK_WIDTH);
    hatchGrain(ctx, cx - 3.8 * s, headY - 3.8 * s, 7.6 * s, 5.5 * s, 0.12, 2.8);
    // Visor cavity — deep crushed black over brow
    ctx.fillStyle = rgba('#000000', 0.72);
    ctx.beginPath();
    ctx.ellipse(cx, headY + 0.05 * s, 1.85 * s, 1.05 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Face — tiny natural eyes in the shadowed socket (never cartoon orbs)
  if (dir === 'down') {
    drawEye(ctx, cx - 0.7 * s, headY + 0.05 * s, 0.4 * s, '#6a7888', 'slit');
    drawEye(ctx, cx + 0.7 * s, headY + 0.05 * s, 0.4 * s, '#6a7888', 'slit');
    prepStroke(ctx, DETAIL_WIDTH * 0.7, rgba('#3a2018', 0.65));
    ctx.beginPath();
    ctx.moveTo(cx - 0.45 * s, headY + 0.95 * s);
    ctx.lineTo(cx + 0.45 * s, headY + 0.95 * s);
    ctx.stroke();
  } else if (dir === 'side') {
    // CRITICAL: face LEFT — hood peak + single eye + nose all on the leading (left) edge
    // Shift head mass left so flipX is unmistakable
    ctx.fillStyle = rgba('#000000', 0.55);
    ctx.beginPath();
    ctx.ellipse(cx - 0.6 * s, headY + 0.1 * s, 1.5 * s, 1.0 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    drawEye(ctx, cx - 1.35 * s, headY + 0.08 * s, 0.38 * s, '#6a7888', 'slit');
    prepStroke(ctx, DETAIL_WIDTH * 0.85, rgba('#3a2018', 0.7));
    ctx.beginPath();
    ctx.moveTo(cx - 1.7 * s, headY + 0.45 * s);
    ctx.lineTo(cx - 2.35 * s, headY + 0.7 * s);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 2.0 * s, headY + 0.95 * s);
    ctx.lineTo(cx - 1.1 * s, headY + 1.0 * s);
    ctx.stroke();
  }

  rimHighlight(ctx, cx - 0.8 * s, cy - 0.5 * s, 2.8 * s, 3.8 * s, 0.22);
  moonRim(ctx, cx + 0.6 * s, cy + 0.5 * s, 2.6 * s, 3.5 * s, 0.14);
}

function ellipseSkin(ctx, cx, cy, r) {
  const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, 0, cx, cy, r);
  g.addColorStop(0, GOTHIC.skinHi);
  g.addColorStop(1, GOTHIC.skinDark);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  strokeInk(ctx, DETAIL_WIDTH);
}

/** @param {CanvasRenderingContext2D} ctx */
export function drawPlayerDowned(ctx, ox = 0, oy = 0) {
  const s = ART_SCALE;
  softShadow(ctx, ox + 1.5 * s, oy + 11 * s, 13 * s, 4.5 * s);
  fillGrad(ctx, ox, oy, ox + 16 * s, oy + 16 * s, GOTHIC.cloakHi, GOTHIC.cloak, GOTHIC.obsidian);
  ctx.beginPath();
  ctx.ellipse(ox + 8 * s, oy + 10.5 * s, 6.5 * s, 3.0 * s, -0.15, 0, Math.PI * 2);
  ctx.fill();
  strokeInk(ctx, INK_WIDTH);
  hatchGrain(ctx, ox + 2 * s, oy + 8 * s, 12 * s, 5 * s, 0.1, 3);
  // Head
  const skin = ctx.createRadialGradient(ox + 4 * s, oy + 7 * s, 0, ox + 5 * s, oy + 8 * s, 2.6 * s);
  skin.addColorStop(0, GOTHIC.skinHi);
  skin.addColorStop(1, GOTHIC.skinDark);
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(ox + 5 * s, oy + 8 * s, 2.4 * s, 0, Math.PI * 2);
  ctx.fill();
  strokeInk(ctx, INK_WIDTH);
  drawEye(ctx, ox + 4.3 * s, oy + 7.7 * s, 0.45 * s, '#5a7080', 'closed');
  drawEye(ctx, ox + 5.8 * s, oy + 7.7 * s, 0.45 * s, '#5a7080', 'closed');
  fillRound(ctx, ox + 2.2 * s, oy + 5.4 * s, 5.4 * s, 1.4 * s, s * 0.4, GOTHIC.cloak, DETAIL_WIDTH);
}

/** Cosmetics — dark gothic finishes. */
export function drawCosmeticHat(ctx, hatId, ox = 0, oy = 0, size = 16 * ART_SCALE) {
  const s = size / 16;
  const cx = ox + size / 2;
  const cy = oy + size * 0.55;
  softShadow(ctx, ox + size * 0.2, oy + size * 0.7, size * 0.6, size * 0.2);
  if (hatId === 'hat_archon_crown' || hatId?.includes('archon')) {
    // Compact tarnished crown — must not read as giant glowing eye orbs
    fillGrad(ctx, cx - 4 * s, cy - 4.5 * s, cx + 4 * s, cy + 1.5 * s, GOTHIC.brassHi, GOTHIC.brass, GOTHIC.brassDark);
    poly(ctx, [
      [cx - 4.0 * s, cy + 0.6 * s],
      [cx - 3.2 * s, cy - 2.8 * s],
      [cx - 1.5 * s, cy - 0.8 * s],
      [cx, cy - 4.2 * s],
      [cx + 1.5 * s, cy - 0.8 * s],
      [cx + 3.2 * s, cy - 2.8 * s],
      [cx + 4.0 * s, cy + 0.6 * s],
    ], ctx.fillStyle, INK_WIDTH);
    fillRound(ctx, cx - 4.2 * s, cy + 0.3 * s, 8.4 * s, 1.1 * s, 0.25 * s, GOTHIC.brassDark, INK_WIDTH);
    hatchGrain(ctx, cx - 4 * s, cy - 4 * s, 8 * s, 5.5 * s, 0.1, 2.8);
    /** @type {Array<[number, string]>} */
    const gems = [[-2.2, '#6a1820'], [0, '#2a4050'], [2.2, '#3a2048']];
    for (const [dx, col] of gems) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(cx + dx * s, cy - 0.05 * s, 0.28 * s, 0, Math.PI * 2);
      ctx.fill();
      strokeInk(ctx, DETAIL_WIDTH * 0.8);
    }
  } else {
    // Scout iron visor / helm
    fillGrad(ctx, cx - 5 * s, cy - 3 * s, cx + 5 * s, cy + 2 * s, GOTHIC.ironHi, GOTHIC.iron, GOTHIC.ironDark);
    fillRound(ctx, cx - 4.2 * s, cy - 2.0 * s, 8.4 * s, 3.0 * s, s * 0.55, ctx.fillStyle, INK_WIDTH);
    fillRound(ctx, cx - 5.2 * s, cy + 0.5 * s, 10.4 * s, 1.1 * s, 0.3 * s, GOTHIC.obsidian, INK_WIDTH);
    fillGrad(ctx, cx - 3 * s, cy - 1.0 * s, cx + 3 * s, cy + 0.6 * s, rgba('#2a4050', 0.55), rgba('#1a2838', 0.75), rgba('#0a1018', 0.85));
    fillRound(ctx, cx - 3.0 * s, cy - 0.85 * s, 6.0 * s, 1.5 * s, 0.3 * s, ctx.fillStyle, DETAIL_WIDTH);
    hatchGrain(ctx, cx - 4.5 * s, cy - 2.2 * s, 9 * s, 4 * s, 0.1, 3);
    rimHighlight(ctx, cx - 1 * s, cy - 0.6 * s, 2.8 * s, 1.1 * s, 0.28);
  }
}

export function drawCosmeticAura(ctx, auraId, ox = 0, oy = 0, size = 32 * ART_SCALE) {
  const cx = ox + size / 2;
  const cy = oy + size / 2;
  const wide = auraId === 'aura_rift_wide' || auraId?.includes('rift');
  const col = wide ? '#4a7088' : '#8a4030';
  const r = size * (wide ? 0.4 : 0.3);
  emissiveCore(ctx, cx, cy, r, col, 0.55);
  prepStroke(ctx, DETAIL_WIDTH, rgba(col, 0.7));
  const ticks = wide ? 10 : 7;
  for (let i = 0; i < ticks; i++) {
    const a = (i / ticks) * Math.PI * 2;
    const r0 = r * 0.5;
    const r1 = r * 0.88;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.stroke();
  }
  if (wide) {
    prepStroke(ctx, INK_WIDTH * 0.7, rgba(col, 0.55));
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.65, 0, Math.PI * 2);
    ctx.stroke();
  }
}

export function drawCosmeticOutfit(ctx, outfitId, ox = 0, oy = 0, size = 16 * ART_SCALE) {
  const s = size / 16;
  const cx = ox + size / 2;
  const cy = oy + size / 2;
  const foundry = outfitId?.includes('foundry');
  const c0 = foundry ? '#8a4a30' : '#4a3060';
  const c1 = foundry ? '#5a2818' : '#2a1840';
  softShadow(ctx, ox + 2 * s, oy + 10 * s, 12 * s, 5 * s);
  fillGrad(ctx, cx - 4 * s, cy - 3 * s, cx + 4 * s, cy + 5 * s, c0, c1, GOTHIC.obsidian);
  fillRound(ctx, cx - 3.6 * s, cy - 2 * s, 7.2 * s, 6.5 * s, s * 0.8, ctx.fillStyle, INK_WIDTH);
  hatchGrain(ctx, cx - 3.6 * s, cy - 2 * s, 7.2 * s, 6.5 * s, 0.1, 3);
  fillRound(ctx, cx - 2.4 * s, cy - 0.4 * s, 4.8 * s, 2.6 * s, s * 0.35, rgba('#ffffff', 0.08), DETAIL_WIDTH);
  rimHighlight(ctx, cx - 0.5 * s, cy, 2.6 * s, 3.0 * s, 0.22);
}

export function drawCosmeticWeaponSkin(ctx, skinId, ox = 0, oy = 0, size = 16 * ART_SCALE) {
  const s = size / 16;
  const cx = ox + size / 2;
  const cy = oy + size / 2;
  const gold = !skinId || skinId.includes('gold');
  const accent = gold ? GOTHIC.brassHi : '#5a3a7a';
  softShadow(ctx, ox + 3 * s, oy + 10 * s, 10 * s, 4 * s);
  fillGrad(ctx, cx - 1 * s, cy - 6 * s, cx + 1 * s, cy + 5 * s, GOTHIC.ironHi, accent, GOTHIC.ironDark);
  fillRound(ctx, cx - 0.95 * s, cy - 5.2 * s, 1.9 * s, 8.5 * s, 0.35 * s, ctx.fillStyle, INK_WIDTH);
  fillRound(ctx, cx - 1.6 * s, cy + 2.3 * s, 3.2 * s, 2.0 * s, 0.3 * s, GOTHIC.leatherDark, INK_WIDTH);
  hatchGrain(ctx, cx - 1.5 * s, cy - 5 * s, 3 * s, 10 * s, 0.1, 2.8);
  detailLine(ctx, cx, cy - 4.5 * s, cx, cy + 1.5 * s, rgba(accent, 0.55), DETAIL_WIDTH);
}

/**
 * Crisp lobby portrait at arbitrary pixel size with optional cosmetics.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} size
 * @param {{ hat?: string, aura?: string, outfit?: string, weaponSkin?: string }} [cosmetics]
 */
export function drawPlayerPortrait(ctx, size = 128, cosmetics = {}) {
  const scale = size / (16 * ART_SCALE);
  ctx.save();
  ctx.scale(scale, scale);
  if (cosmetics.aura && cosmetics.aura !== 'aura_none') {
    drawCosmeticAura(ctx, cosmetics.aura, -8 * ART_SCALE, -4 * ART_SCALE, 32 * ART_SCALE);
  }
  drawPlayer(ctx, 'down', 0, 0, 0);
  if (cosmetics.outfit && cosmetics.outfit !== 'outfit_none') {
    const foundry = cosmetics.outfit.includes('foundry');
    const col = foundry ? '#6a3020' : '#3a2050';
    fillRound(ctx, 8 * ART_SCALE - 3.0 * ART_SCALE, 8 * ART_SCALE - 2.1 * ART_SCALE, 6.0 * ART_SCALE, 1.15 * ART_SCALE, ART_SCALE * 0.35, col, DETAIL_WIDTH);
  }
  if (cosmetics.hat && cosmetics.hat !== 'hat_none') {
    drawCosmeticHat(ctx, cosmetics.hat, 0, -5.5 * ART_SCALE, 16 * ART_SCALE);
  }
  ctx.restore();
}

function drawerPlayer(dir) {
  return (ctx, opts = {}) => {
    const { ox, oy, frame } = metaBox(opts, 16, 16);
    drawPlayer(ctx, dir, frame, ox, oy);
  };
}

export const CHARACTER_DRAWERS = {
  player_down: drawerPlayer('down'),
  player_up: drawerPlayer('up'),
  player_side: drawerPlayer('side'),
  player_downed: (ctx, opts = {}) => drawPlayerDowned(ctx, opts.ox || 0, opts.oy || 0),
  cosmetic_hat_scout: (ctx, opts = {}) => drawCosmeticHat(ctx, 'hat_scout', opts.ox || 0, opts.oy || 0, (opts.w || 16) * ART_SCALE),
  cosmetic_hat_archon_crown: (ctx, opts = {}) => drawCosmeticHat(ctx, 'hat_archon_crown', opts.ox || 0, opts.oy || 0, (opts.w || 16) * ART_SCALE),
  cosmetic_aura_ember: (ctx, opts = {}) => drawCosmeticAura(ctx, 'aura_ember', opts.ox || 0, opts.oy || 0, (opts.w || 32) * ART_SCALE),
  cosmetic_aura_rift_wide: (ctx, opts = {}) => drawCosmeticAura(ctx, 'aura_rift_wide', opts.ox || 0, opts.oy || 0, (opts.w || 48) * ART_SCALE),
  cosmetic_outfit_foundry: (ctx, opts = {}) => drawCosmeticOutfit(ctx, 'outfit_foundry', opts.ox || 0, opts.oy || 0, (opts.w || 16) * ART_SCALE),
  cosmetic_outfit_void: (ctx, opts = {}) => drawCosmeticOutfit(ctx, 'outfit_void', opts.ox || 0, opts.oy || 0, (opts.w || 16) * ART_SCALE),
  cosmetic_weaponSkin_gold: (ctx, opts = {}) => drawCosmeticWeaponSkin(ctx, 'weaponSkin_gold', opts.ox || 0, opts.oy || 0, (opts.w || 16) * ART_SCALE),
  cosmetic_weaponSkin_void: (ctx, opts = {}) => drawCosmeticWeaponSkin(ctx, 'weaponSkin_void', opts.ox || 0, opts.oy || 0, (opts.w || 16) * ART_SCALE),
};
