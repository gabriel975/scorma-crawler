// @ts-check
/**
 * Armorless gothic crawler base + cosmetic overlays.
 * player_side faces LEFT so Avatar flipX (aim right) mirrors correctly.
 * Armor pieces are drawn separately in armorLayers.js and composited in playerLook.js.
 */
import {
  ART_SCALE, INK, INK_WIDTH, DETAIL_WIDTH, GOTHIC, rgba, prepStroke,
  softShadow, rimHighlight, moonRim, emissiveCore, fillGrad, fillRound, strokeInk,
  drawBoot, drawEye, metaBox, detailLine, poly, hatchGrain, dirShadow,
} from './common.js';

/** Simple-clothes palette (armorless). Outfit cosmetics remint these at composite time. */
export const BASE_CLOTHES = {
  tunic: '#8a6a48',
  tunicHi: '#b08858',
  tunicDark: '#4a3828',
  trousers: '#4a4038',
  trousersHi: '#6a5850',
  trousersDark: '#2a2420',
  shoes: '#3a3028',
  // Hair must read against dark dungeon floors — pure near-black looked like a detached gap.
  hair: '#2e241c',
  hairHi: '#5a4638',
  belt: '#2a2018',
};

/**
 * Armorless player in simple clothes: tan tunic, cloth trousers, wrapped shoes, dark hair.
 * No hood, pauldrons, chest plate, or armored boots.
 *
 * Convention: `side` faces LEFT. Runtime flipX when cos(aim) > 0 faces RIGHT.
 * @param {CanvasRenderingContext2D} ctx
 * @param {'down'|'up'|'side'} dir
 * @param {number} [frame]
 * @param {number} [ox]
 * @param {number} [oy]
 * @param {{ tunic?: string, tunicHi?: string, tunicDark?: string, trousers?: string, trousersHi?: string, trousersDark?: string, shoes?: string, hair?: string, hairHi?: string, belt?: string }} [clothes]
 */
export function drawPlayer(ctx, dir, frame = 0, ox = 0, oy = 0, clothes = BASE_CLOTHES) {
  const s = ART_SCALE;
  const bob = frame ? -1 * s * 0.15 : 0;
  const cx = ox + 8 * s;
  const cy = oy + 8.2 * s + bob;
  const C = { ...BASE_CLOTHES, ...clothes };
  softShadow(ctx, ox + 3 * s, oy + 12.5 * s, 10 * s, 3.2 * s);

  // Wrapped cloth shoes (base — boots overlay covers them when equipped)
  const legSpread = frame ? 2.0 * s : 1.2 * s;
  if (dir === 'side') {
    drawBoot(ctx, cx - 2.6 * s, cy + 4.6 * s, 2.4 * s, 2.4 * s, C.shoes);
    drawBoot(ctx, cx + 0.1 * s, cy + 4.7 * s, 2.1 * s, 2.3 * s, C.shoes);
  } else {
    drawBoot(ctx, cx - legSpread - 1.1 * s, cy + 4.6 * s, 2.2 * s, 2.5 * s, C.shoes);
    drawBoot(ctx, cx + legSpread - 1.1 * s, cy + 4.6 * s, 2.2 * s, 2.5 * s, C.shoes);
  }

  // Cloth trousers
  fillGrad(ctx, cx - 2.2 * s, cy + 2.4 * s, cx + 2.2 * s, cy + 5.2 * s, C.trousersHi, C.trousers, C.trousersDark);
  if (dir === 'side') {
    poly(ctx, [
      [cx - 2.4 * s, cy + 2.6 * s],
      [cx - 0.6 * s, cy + 2.6 * s],
      [cx - 0.3 * s, cy + 4.8 * s],
      [cx - 2.2 * s, cy + 4.8 * s],
    ], ctx.fillStyle, INK_WIDTH);
  } else {
    poly(ctx, [
      [cx - legSpread - 0.85 * s, cy + 2.6 * s],
      [cx - legSpread + 0.75 * s, cy + 2.6 * s],
      [cx - legSpread + 0.95 * s, cy + 4.8 * s],
      [cx - legSpread - 1.05 * s, cy + 4.8 * s],
    ], ctx.fillStyle, INK_WIDTH);
    poly(ctx, [
      [cx + legSpread - 0.75 * s, cy + 2.6 * s],
      [cx + legSpread + 0.85 * s, cy + 2.6 * s],
      [cx + legSpread + 1.05 * s, cy + 4.8 * s],
      [cx + legSpread - 0.95 * s, cy + 4.8 * s],
    ], C.trousers, INK_WIDTH);
  }

  // Simple tan tunic — tapered, no iron plate / pauldrons
  if (dir === 'side') {
    fillGrad(ctx, cx - 3.0 * s, cy - 2.2 * s, cx + 2.0 * s, cy + 4 * s, C.tunicHi, C.tunic, C.tunicDark);
    poly(ctx, [
      [cx - 2.8 * s, cy - 1.5 * s],
      [cx - 1.4 * s, cy - 2.0 * s],
      [cx + 1.2 * s, cy - 1.8 * s],
      [cx + 1.9 * s, cy - 1.1 * s],
      [cx + 1.4 * s, cy + 2.0 * s],
      [cx + 1.7 * s, cy + 3.6 * s],
      [cx - 0.2 * s, cy + 3.2 * s],
      [cx - 2.4 * s, cy + 3.7 * s],
      [cx - 2.0 * s, cy + 2.0 * s],
    ], ctx.fillStyle, INK_WIDTH);
    dirShadow(ctx, cx - 2.8 * s, cy - 2.0 * s, 4.8 * s, 5.8 * s, 0.35);
    hatchGrain(ctx, cx - 2.8 * s, cy - 2.0 * s, 4.8 * s, 5.8 * s, 0.09, 2.6);
    fillRound(ctx, cx - 2.2 * s, cy + 2.85 * s, 3.8 * s, 0.65 * s, 0.15 * s, C.belt, INK_WIDTH);
  } else if (dir === 'up') {
    // Tall back collar so the head never detaches from the torso on dark floors.
    fillGrad(ctx, cx - 3.6 * s, cy - 3.6 * s, cx + 3.6 * s, cy + 4 * s, C.tunicHi, C.tunic, C.tunicDark);
    poly(ctx, [
      [cx - 3.4 * s, cy - 1.2 * s],
      [cx - 2.0 * s, cy - 3.45 * s],
      [cx + 2.0 * s, cy - 3.45 * s],
      [cx + 3.4 * s, cy - 1.2 * s],
      [cx + 2.0 * s, cy + 1.6 * s],
      [cx + 2.4 * s, cy + 3.5 * s],
      [cx, cy + 3.2 * s],
      [cx - 2.4 * s, cy + 3.5 * s],
      [cx - 2.0 * s, cy + 1.6 * s],
    ], ctx.fillStyle, INK_WIDTH);
    fillRound(ctx, cx - 2.0 * s, cy - 3.5 * s, 4.0 * s, 1.8 * s, 0.45 * s, C.tunicHi, 0);
    hatchGrain(ctx, cx - 3.4 * s, cy - 3.2 * s, 6.8 * s, 6.2 * s, 0.09, 2.6);
    fillRound(ctx, cx - 2.0 * s, cy + 2.7 * s, 4.0 * s, 0.65 * s, 0.15 * s, C.belt, INK_WIDTH);
  } else {
    fillGrad(ctx, cx - 3.8 * s, cy - 2.9 * s, cx + 3.8 * s, cy + 4 * s, C.tunicHi, C.tunic, C.tunicDark);
    poly(ctx, [
      [cx - 3.6 * s, cy - 1.35 * s],
      [cx - 1.9 * s, cy - 2.8 * s],
      [cx + 1.9 * s, cy - 2.8 * s],
      [cx + 3.6 * s, cy - 1.35 * s],
      [cx + 2.0 * s, cy + 1.5 * s],
      [cx + 2.4 * s, cy + 3.5 * s],
      [cx + 0.8 * s, cy + 3.1 * s],
      [cx, cy + 3.6 * s],
      [cx - 0.8 * s, cy + 3.1 * s],
      [cx - 2.4 * s, cy + 3.5 * s],
      [cx - 2.0 * s, cy + 1.5 * s],
    ], ctx.fillStyle, INK_WIDTH);
    dirShadow(ctx, cx - 3.6 * s, cy - 2.8 * s, 7.2 * s, 5.8 * s, 0.32);
    hatchGrain(ctx, cx - 3.6 * s, cy - 2.8 * s, 7.2 * s, 5.8 * s, 0.08, 2.8);
    // Cloth collar fold
    poly(ctx, [
      [cx - 1.7 * s, cy - 2.65 * s],
      [cx + 1.7 * s, cy - 2.65 * s],
      [cx + 1.25 * s, cy - 1.9 * s],
      [cx - 1.25 * s, cy - 1.9 * s],
    ], C.tunicDark, DETAIL_WIDTH);
    fillRound(ctx, cx - 2.0 * s, cy + 2.7 * s, 4.0 * s, 0.7 * s, 0.15 * s, C.belt, INK_WIDTH);
    fillRound(ctx, cx - 0.55 * s, cy + 2.55 * s, 1.1 * s, 0.9 * s, 0.15 * s, GOTHIC.brassDark, DETAIL_WIDTH);
  }

  // Shoulder joints first (connect arms to torso — no floating limbs)
  if (dir === 'side') {
    fillRound(ctx, cx - 3.4 * s, cy - 1.35 * s, 1.8 * s, 1.5 * s, s * 0.4, C.tunicDark, DETAIL_WIDTH);
  } else if (dir === 'up') {
    fillRound(ctx, cx - 3.6 * s, cy - 1.4 * s, 1.5 * s, 1.4 * s, s * 0.35, C.tunicDark, DETAIL_WIDTH);
    fillRound(ctx, cx + 2.1 * s, cy - 1.4 * s, 1.5 * s, 1.4 * s, s * 0.35, C.tunicDark, DETAIL_WIDTH);
  } else {
    fillRound(ctx, cx - 3.8 * s, cy - 1.5 * s, 1.7 * s, 1.5 * s, s * 0.4, C.tunicDark, DETAIL_WIDTH);
    fillRound(ctx, cx + 2.1 * s, cy - 1.5 * s, 1.7 * s, 1.5 * s, s * 0.4, C.tunicDark, DETAIL_WIDTH);
  }

  // Arms in tunic sleeves — overlap shoulder pads so hands never float free
  if (dir === 'side') {
    fillRound(ctx, cx - 4.35 * s, cy - 1.15 * s, 1.65 * s, 3.9 * s, s * 0.4, C.tunic, INK_WIDTH);
    fillRound(ctx, cx - 4.15 * s, cy - 1.0 * s, 1.25 * s, 1.3 * s, s * 0.35, C.tunicDark, 0);
    ellipseSkin(ctx, cx - 3.7 * s, cy + 3.0 * s, 0.6 * s);
    fillRound(ctx, cx + 1.0 * s, cy - 0.35 * s, 1.2 * s, 2.4 * s, s * 0.3, C.tunicDark, DETAIL_WIDTH);
  } else if (dir !== 'up') {
    fillRound(ctx, cx - 4.25 * s, cy - 1.15 * s, 1.55 * s, 3.9 * s, s * 0.4, C.tunic, INK_WIDTH);
    fillRound(ctx, cx + 2.7 * s, cy - 1.15 * s, 1.55 * s, 3.9 * s, s * 0.4, C.tunic, INK_WIDTH);
    fillRound(ctx, cx - 4.05 * s, cy - 1.0 * s, 1.2 * s, 1.25 * s, s * 0.35, C.tunicDark, 0);
    fillRound(ctx, cx + 2.85 * s, cy - 1.0 * s, 1.2 * s, 1.25 * s, s * 0.35, C.tunicDark, 0);
    ellipseSkin(ctx, cx - 3.55 * s, cy + 3.05 * s, 0.62 * s);
    ellipseSkin(ctx, cx + 3.55 * s, cy + 3.05 * s, 0.62 * s);
  } else {
    fillRound(ctx, cx - 3.7 * s, cy - 0.85 * s, 1.4 * s, 3.2 * s, s * 0.35, C.tunicDark, INK_WIDTH);
    fillRound(ctx, cx + 2.3 * s, cy - 0.85 * s, 1.4 * s, 3.2 * s, s * 0.35, C.tunicDark, INK_WIDTH);
  }

  // Head + dark hair (no hood). Neck bridge closes the torso gap in every facing.
  const headY = cy - 3.55 * s;
  const headR = 2.05 * s;
  // Wide mid-tone collar bridge — must stay visible on dark dungeon floors.
  fillGrad(ctx, cx - 2.2 * s, cy - 3.05 * s, cx + 2.2 * s, cy - 1.25 * s, C.tunicHi, C.tunic, C.tunicDark);
  poly(ctx, [
    [cx - 2.1 * s, cy - 2.9 * s],
    [cx + 2.1 * s, cy - 2.9 * s],
    [cx + 1.55 * s, cy - 1.45 * s],
    [cx - 1.55 * s, cy - 1.45 * s],
  ], ctx.fillStyle, INK_WIDTH);
  // Skin neck disc under the jaw so front/side never show a dark gap
  if (dir !== 'up') {
    const neck = ctx.createRadialGradient(cx - 0.3 * s, cy - 2.7 * s, 0, cx, cy - 2.4 * s, 1.4 * s);
    neck.addColorStop(0, GOTHIC.skinHi);
    neck.addColorStop(1, GOTHIC.skinDark);
    ctx.fillStyle = neck;
    ctx.beginPath();
    ctx.ellipse(cx, cy - 2.45 * s, 1.35 * s, 0.85 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Back-of-neck tunic pad under hair
    fillRound(ctx, cx - 1.7 * s, cy - 2.55 * s, 3.4 * s, 1.2 * s, 0.35 * s, C.tunic, DETAIL_WIDTH);
  }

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
    dirShadow(ctx, cx - headR, headY - headR, headR * 2, headR * 2, 0.35);
  }

  // Dark hair — extends down into the collar so up/back never detaches
  if (dir === 'up') {
    // Continuous back silhouette: hair ↔ bright neck pad ↔ tunic (reads on dark floors).
    fillRound(ctx, cx - 2.2 * s, cy - 2.85 * s, 4.4 * s, 2.1 * s, 0.5 * s, C.tunicHi, 0);
    fillRound(ctx, cx - 1.8 * s, cy - 2.5 * s, 3.6 * s, 1.5 * s, 0.4 * s, C.tunic, 0);
    fillGrad(ctx, cx - 2.7 * s, headY - 2.8 * s, cx + 2.7 * s, cy - 0.7 * s, C.hairHi, C.hair, '#3a3028');
    poly(ctx, [
      [cx - 2.3 * s, cy - 0.75 * s],
      [cx - 2.5 * s, headY - 1.25 * s],
      [cx, headY - 2.65 * s],
      [cx + 2.5 * s, headY - 1.25 * s],
      [cx + 2.3 * s, cy - 0.75 * s],
      [cx + 1.35 * s, cy - 1.45 * s],
      [cx, cy - 1.05 * s],
      [cx - 1.35 * s, cy - 1.45 * s],
    ], ctx.fillStyle, INK_WIDTH);
    // Mid-tone wedge so the join stays visible even if hair reads dark
    poly(ctx, [
      [cx - 1.6 * s, cy - 1.9 * s],
      [cx + 1.6 * s, cy - 1.9 * s],
      [cx + 1.1 * s, cy - 1.05 * s],
      [cx - 1.1 * s, cy - 1.05 * s],
    ], C.tunicHi, 0);
    hatchGrain(ctx, cx - 2.4 * s, headY - 2.6 * s, 4.8 * s, 4.0 * s, 0.08, 2.8);
  } else if (dir === 'side') {
    fillGrad(ctx, cx - 2.4 * s, headY - 2.8 * s, cx + 2.2 * s, cy - 1.6 * s, C.hairHi, C.hair, GOTHIC.obsidian);
    poly(ctx, [
      [cx - 0.2 * s, headY - 1.8 * s],
      [cx - 1.6 * s, headY - 2.6 * s],
      [cx - 2.3 * s, headY - 1.2 * s],
      [cx - 2.1 * s, headY + 0.9 * s],
      [cx - 0.9 * s, cy - 1.85 * s],
      [cx + 0.3 * s, headY + 0.7 * s],
      [cx + 1.5 * s, headY + 0.95 * s],
      [cx + 2.0 * s, headY - 0.4 * s],
      [cx + 1.4 * s, headY - 2.0 * s],
      [cx, headY - 2.5 * s],
    ], ctx.fillStyle, INK_WIDTH);
  } else {
    fillGrad(ctx, cx - 2.8 * s, headY - 3.0 * s, cx + 2.8 * s, cy - 1.5 * s, C.hairHi, C.hair, GOTHIC.obsidian);
    poly(ctx, [
      [cx - 2.45 * s, cy - 1.9 * s],
      [cx - 2.6 * s, headY - 1.8 * s],
      [cx - 1.2 * s, headY - 2.8 * s],
      [cx, headY - 3.0 * s],
      [cx + 1.2 * s, headY - 2.8 * s],
      [cx + 2.6 * s, headY - 1.8 * s],
      [cx + 2.45 * s, cy - 1.9 * s],
      [cx + 1.6 * s, headY + 0.55 * s],
      [cx + 0.7 * s, headY + 0.15 * s],
      [cx, headY + 0.45 * s],
      [cx - 0.7 * s, headY + 0.15 * s],
      [cx - 1.6 * s, headY + 0.55 * s],
    ], ctx.fillStyle, INK_WIDTH);
  }

  // Small natural eyes — muted icy iris (passes facing LEFT cyan bias test)
  const iris = '#5ab0d8';
  if (dir === 'down') {
    drawEye(ctx, cx - 0.65 * s, headY + 0.05 * s, 0.38 * s, iris, 'slit');
    drawEye(ctx, cx + 0.65 * s, headY + 0.05 * s, 0.38 * s, iris, 'slit');
    prepStroke(ctx, DETAIL_WIDTH * 0.7, rgba('#3a2018', 0.65));
    ctx.beginPath();
    ctx.moveTo(cx - 0.4 * s, headY + 0.9 * s);
    ctx.lineTo(cx + 0.4 * s, headY + 0.9 * s);
    ctx.stroke();
  } else if (dir === 'side') {
    // Face LEFT — eye + nose on leading (left) edge
    drawEye(ctx, cx - 1.4 * s, headY + 0.05 * s, 0.36 * s, iris, 'slit');
    prepStroke(ctx, DETAIL_WIDTH * 0.85, rgba('#3a2018', 0.7));
    ctx.beginPath();
    ctx.moveTo(cx - 1.75 * s, headY + 0.4 * s);
    ctx.lineTo(cx - 2.4 * s, headY + 0.65 * s);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 2.05 * s, headY + 0.9 * s);
    ctx.lineTo(cx - 1.15 * s, headY + 0.95 * s);
    ctx.stroke();
  }

  rimHighlight(ctx, cx - 0.8 * s, cy - 0.5 * s, 2.6 * s, 3.5 * s, 0.18);
  moonRim(ctx, cx + 0.5 * s, cy + 0.5 * s, 2.4 * s, 3.2 * s, 0.12);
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

/** Armorless downed pose — recognizable side-lying crawler, not a loose blob. */
export function drawPlayerDowned(ctx, ox = 0, oy = 0, clothes = BASE_CLOTHES) {
  const s = ART_SCALE;
  const C = { ...BASE_CLOTHES, ...clothes };
  softShadow(ctx, ox + 1.0 * s, oy + 11.8 * s, 14 * s, 3.2 * s);

  // Legs + boots (right side)
  fillGrad(ctx, ox + 10.2 * s, oy + 8.0 * s, ox + 15.2 * s, oy + 12.8 * s, C.trousersHi, C.trousers, C.trousersDark);
  poly(ctx, [
    [ox + 10.0 * s, oy + 8.3 * s],
    [ox + 13.6 * s, oy + 7.9 * s],
    [ox + 14.8 * s, oy + 9.2 * s],
    [ox + 14.4 * s, oy + 10.6 * s],
    [ox + 10.4 * s, oy + 10.4 * s],
  ], ctx.fillStyle, INK_WIDTH);
  poly(ctx, [
    [ox + 10.2 * s, oy + 10.2 * s],
    [ox + 14.0 * s, oy + 10.6 * s],
    [ox + 14.6 * s, oy + 12.3 * s],
    [ox + 10.0 * s, oy + 12.0 * s],
  ], C.trousersDark, INK_WIDTH);
  drawBoot(ctx, ox + 13.6 * s, oy + 8.0 * s, 2.0 * s, 1.8 * s, C.shoes);
  drawBoot(ctx, ox + 13.4 * s, oy + 11.1 * s, 2.1 * s, 1.8 * s, C.shoes);

  // Torso — tapered lying figure with belt
  fillGrad(ctx, ox + 4.0 * s, oy + 7.2 * s, ox + 11.5 * s, oy + 12.6 * s, C.tunicHi, C.tunic, C.tunicDark);
  poly(ctx, [
    [ox + 4.6 * s, oy + 8.4 * s],
    [ox + 5.4 * s, oy + 7.5 * s],
    [ox + 10.2 * s, oy + 7.6 * s],
    [ox + 11.0 * s, oy + 8.6 * s],
    [ox + 10.8 * s, oy + 11.8 * s],
    [ox + 9.6 * s, oy + 12.5 * s],
    [ox + 5.2 * s, oy + 12.2 * s],
    [ox + 4.2 * s, oy + 10.6 * s],
  ], ctx.fillStyle, INK_WIDTH);
  hatchGrain(ctx, ox + 4.8 * s, oy + 7.6 * s, 6.2 * s, 4.6 * s, 0.09, 2.8);
  fillRound(ctx, ox + 9.2 * s, oy + 8.0 * s, 0.7 * s, 3.8 * s, 0.15 * s, C.belt, DETAIL_WIDTH);

  // Near arm tucked along the torso
  fillRound(ctx, ox + 5.8 * s, oy + 11.2 * s, 3.8 * s, 1.15 * s, s * 0.4, C.tunicDark, INK_WIDTH);
  ellipseSkin(ctx, ox + 9.8 * s, oy + 11.8 * s, 0.55 * s);

  // Neck + head fused into the torso silhouette (overlap, no floating skull)
  poly(ctx, [
    [ox + 3.2 * s, oy + 8.2 * s],
    [ox + 5.2 * s, oy + 7.8 * s],
    [ox + 5.6 * s, oy + 10.0 * s],
    [ox + 4.8 * s, oy + 11.6 * s],
    [ox + 3.4 * s, oy + 11.2 * s],
  ], C.tunicDark, 0);
  const skin = ctx.createRadialGradient(ox + 2.85 * s, oy + 8.2 * s, 0, ox + 3.5 * s, oy + 9.2 * s, 2.4 * s);
  skin.addColorStop(0, GOTHIC.skinHi);
  skin.addColorStop(1, GOTHIC.skinDark);
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.ellipse(ox + 3.5 * s, oy + 9.2 * s, 2.15 * s, 1.95 * s, -0.15, 0, Math.PI * 2);
  ctx.fill();
  strokeInk(ctx, INK_WIDTH);
  drawEye(ctx, ox + 2.85 * s, oy + 8.85 * s, 0.34 * s, '#5a7080', 'closed');
  drawEye(ctx, ox + 4.05 * s, oy + 8.95 * s, 0.34 * s, '#5a7080', 'closed');
  fillGrad(ctx, ox + 1.5 * s, oy + 6.6 * s, ox + 5.6 * s, oy + 9.8 * s, C.hairHi, C.hair, '#3a3028');
  poly(ctx, [
    [ox + 1.7 * s, oy + 9.2 * s],
    [ox + 1.95 * s, oy + 7.2 * s],
    [ox + 3.5 * s, oy + 6.45 * s],
    [ox + 5.15 * s, oy + 7.3 * s],
    [ox + 5.35 * s, oy + 9.4 * s],
    [ox + 4.3 * s, oy + 8.7 * s],
    [ox + 2.9 * s, oy + 8.8 * s],
  ], ctx.fillStyle, INK_WIDTH);
}

/** Map outfit cosmetic id → clothes color overrides (tint base clothes only). */
export function clothesForOutfit(outfitId) {
  if (!outfitId || outfitId === 'outfit_none') return BASE_CLOTHES;
  if (outfitId.includes('foundry')) {
    return {
      ...BASE_CLOTHES,
      tunic: '#8a4a30',
      tunicHi: '#b06038',
      tunicDark: '#4a2010',
      trousers: '#5a3828',
      trousersHi: '#7a5040',
      trousersDark: '#2a1810',
    };
  }
  if (outfitId.includes('void')) {
    return {
      ...BASE_CLOTHES,
      tunic: '#4a3060',
      tunicHi: '#6a4880',
      tunicDark: '#241838',
      trousers: '#3a2848',
      trousersHi: '#5a4068',
      trousersDark: '#1a1028',
    };
  }
  return BASE_CLOTHES;
}

/**
 * Cosmetics hats — band/brim sits at the BOTTOM of the bake box so Phaser
 * sprites with origin (0.5, 1) rest on the skull instead of floating.
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} hatId
 * @param {number} [ox]
 * @param {number} [oy]
 * @param {number} [size] width of bake; crown may use a taller canvas
 * @param {number} [boxH] optional bake height (defaults to size)
 */
export function drawCosmeticHat(ctx, hatId, ox = 0, oy = 0, size = 16 * ART_SCALE, boxH = 0) {
  const s = size / 16;
  const h = boxH > 0 ? boxH : size;
  const cx = ox + size / 2;
  // Band flush with the bottom edge so Phaser origin (0.5, 1) seats on the skull.
  const bandY = oy + h - 0.55 * s;
  if (hatId === 'hat_archon_crown' || hatId?.includes('archon')) {
    fillGrad(ctx, cx - 3.4 * s, bandY - 4.6 * s, cx + 3.4 * s, bandY + 0.35 * s, GOTHIC.brassHi, GOTHIC.brass, GOTHIC.brassDark);
    poly(ctx, [
      [cx - 3.15 * s, bandY],
      [cx - 2.45 * s, bandY - 2.55 * s],
      [cx - 1.15 * s, bandY - 0.85 * s],
      [cx, bandY - 4.05 * s],
      [cx + 1.15 * s, bandY - 0.85 * s],
      [cx + 2.45 * s, bandY - 2.55 * s],
      [cx + 3.15 * s, bandY],
    ], ctx.fillStyle, INK_WIDTH);
    fillRound(ctx, cx - 3.35 * s, bandY - 0.55 * s, 6.7 * s, 0.7 * s, 0.18 * s, GOTHIC.brassDark, INK_WIDTH);
    hatchGrain(ctx, cx - 3.1 * s, bandY - 3.8 * s, 6.2 * s, 3.6 * s, 0.1, 2.8);
    /** @type {Array<[number, string]>} */
    const gems = [[-1.7, '#6a1820'], [0, '#2a4050'], [1.7, '#3a2048']];
    for (const [dx, col] of gems) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(cx + dx * s, bandY - 0.2 * s, 0.22 * s, 0, Math.PI * 2);
      ctx.fill();
      strokeInk(ctx, DETAIL_WIDTH * 0.8);
    }
  } else {
    // Scout cap — brim flush with texture bottom, crown above (sized to the skull).
    fillGrad(ctx, cx - 3.6 * s, bandY - 2.6 * s, cx + 3.6 * s, bandY + 0.25 * s, GOTHIC.ironHi, GOTHIC.iron, GOTHIC.ironDark);
    fillRound(ctx, cx - 2.9 * s, bandY - 2.15 * s, 5.8 * s, 1.85 * s, s * 0.45, ctx.fillStyle, INK_WIDTH);
    fillRound(ctx, cx - 3.9 * s, bandY - 0.5 * s, 7.8 * s, 0.65 * s, 0.2 * s, GOTHIC.obsidian, INK_WIDTH);
    fillGrad(ctx, cx - 2.1 * s, bandY - 1.25 * s, cx + 2.1 * s, bandY - 0.15 * s, rgba('#2a4050', 0.5), rgba('#1a2838', 0.7), rgba('#0a1018', 0.8));
    fillRound(ctx, cx - 2.1 * s, bandY - 1.2 * s, 4.2 * s, 0.9 * s, 0.2 * s, ctx.fillStyle, DETAIL_WIDTH);
    hatchGrain(ctx, cx - 3.0 * s, bandY - 2.15 * s, 6.0 * s, 1.85 * s, 0.1, 3);
    rimHighlight(ctx, cx - 0.7 * s, bandY - 1.15 * s, 2.0 * s, 0.75 * s, 0.26);
  }
}

export function drawCosmeticAura(ctx, auraId, ox = 0, oy = 0, size = 32 * ART_SCALE) {
  const cx = ox + size / 2;
  const cy = oy + size / 2;
  const wide = auraId === 'aura_rift_wide' || auraId?.includes('rift');
  const col = wide ? '#4a7088' : '#8a4030';
  const r = size * (wide ? 0.28 : 0.22);
  emissiveCore(ctx, cx, cy, r, col, 0.4);
  prepStroke(ctx, DETAIL_WIDTH, rgba(col, 0.55));
  const ticks = wide ? 10 : 7;
  for (let i = 0; i < ticks; i++) {
    const a = (i / ticks) * Math.PI * 2;
    const r0 = r * 0.45;
    const r1 = r * 0.82;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.stroke();
  }
  if (wide) {
    prepStroke(ctx, INK_WIDTH * 0.65, rgba(col, 0.4));
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.58, 0, Math.PI * 2);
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
 * Lobby / stash portrait with layered armor + cosmetics.
 * Prefer `drawLookPortrait` from playerLook.js when armor look fields are available;
 * this path keeps cosmetics-only callers working and paints armor when set ids are passed.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} size
 * @param {{ hat?: string, aura?: string, outfit?: string, weaponSkin?: string, helmetSet?: string|null, vestSet?: string|null, bootsSet?: string|null, helmetDmg?: boolean, vestDmg?: boolean, bootsDmg?: boolean, hideHelmet?: boolean }} [opts]
 */
export function drawPlayerPortrait(ctx, size = 128, opts = {}) {
  if (typeof ctx.clearRect === 'function') ctx.clearRect(0, 0, size, size);
  const scale = size / (16 * ART_SCALE);
  ctx.save();
  ctx.scale(scale, scale);
  const cos = opts;
  if (cos.aura && cos.aura !== 'aura_none') {
    const wide = cos.aura.includes('rift');
    const col = wide ? '#4a7088' : '#8a4030';
    const s = ART_SCALE;
    emissiveCore(ctx, 8 * s, 11.5 * s, wide ? 4.2 * s : 3.2 * s, col, 0.35);
    prepStroke(ctx, DETAIL_WIDTH * 0.8, rgba(col, 0.45));
    const ticks = wide ? 8 : 6;
    for (let i = 0; i < ticks; i++) {
      const a = (i / ticks) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(8 * s + Math.cos(a) * 2.0 * s, 11.5 * s + Math.sin(a) * 1.2 * s);
      ctx.lineTo(8 * s + Math.cos(a) * 3.4 * s, 11.5 * s + Math.sin(a) * 2.0 * s);
      ctx.stroke();
    }
  }
  const clothes = clothesForOutfit(cos.outfit);
  drawPlayer(ctx, 'down', 0, 0, 0, clothes);
  // Lazy armor overlay — armorLayers imports only common.js (no cycle with characters).
  try {
    const armor = portraitArmor();
    const hideHelm = cos.hideHelmet || (cos.hat && cos.hat !== 'hat_none');
    if (armor) {
      if (cos.bootsSet) armor.drawArmorBoots(ctx, cos.bootsSet, 'down', 0, !!cos.bootsDmg, 0, 0);
      if (cos.vestSet) armor.drawArmorVest(ctx, cos.vestSet, 'down', 0, !!cos.vestDmg, 0, 0);
      if (cos.helmetSet && !hideHelm) armor.drawArmorHelmet(ctx, cos.helmetSet, 'down', 0, !!cos.helmetDmg, 0, 0);
    }
  } catch (_) { /* armor module not ready in isolation */ }
  if (cos.hat && cos.hat !== 'hat_none') {
    const s = ART_SCALE;
    const isCrown = String(cos.hat).includes('archon');
    const boxW = 16 * s;
    const boxH = isCrown ? 11 * s : 7 * s;
    const headTopY = (8.2 - 3.55 + 0.85) * s;
    drawCosmeticHat(ctx, cos.hat, 0, headTopY - boxH + 0.55 * s, boxW, boxH);
  }
  ctx.restore();
  if (typeof ctx.getImageData === 'function' && typeof ctx.putImageData === 'function') {
    try {
      const img = ctx.getImageData(0, 0, size, size);
      const d = img.data;
      const margin = Math.max(6, Math.floor(size * 0.08));
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const i = (y * size + x) * 4;
          const a = d[i + 3];
          const edge = x < margin || y < margin || x >= size - margin || y >= size - margin;
          if (edge && a < 90) {
            d[i] = 0; d[i + 1] = 0; d[i + 2] = 0; d[i + 3] = 0;
            continue;
          }
          if (a > 0 && a < 55 && d[i] < 40 && d[i + 1] < 40 && d[i + 2] < 55) {
            d[i] = 0; d[i + 1] = 0; d[i + 2] = 0; d[i + 3] = 0;
          }
        }
      }
      ctx.putImageData(img, 0, 0);
    } catch (_) { /* Node stub may lack putImageData */ }
  }
}

/** @type {null | typeof import('./armorLayers.js')} */
let _portraitArmor = null;
function portraitArmor() {
  if (_portraitArmor) return _portraitArmor;
  // Synchronous dynamic import is unavailable; use a side-channel set by armorLayers.
  return /** @type {any} */ (globalThis).__scormaArmorLayers || null;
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
  cosmetic_hat_scout: (ctx, opts = {}) => {
    const w = (opts.w || 16) * ART_SCALE;
    const h = (opts.h || opts.w || 16) * ART_SCALE;
    drawCosmeticHat(ctx, 'hat_scout', opts.ox || 0, opts.oy || 0, w, h);
  },
  cosmetic_hat_archon_crown: (ctx, opts = {}) => {
    const w = (opts.w || 16) * ART_SCALE;
    const h = (opts.h || 20) * ART_SCALE;
    drawCosmeticHat(ctx, 'hat_archon_crown', opts.ox || 0, opts.oy || 0, w, h);
  },
  cosmetic_aura_ember: (ctx, opts = {}) => drawCosmeticAura(ctx, 'aura_ember', opts.ox || 0, opts.oy || 0, (opts.w || 32) * ART_SCALE),
  cosmetic_aura_rift_wide: (ctx, opts = {}) => drawCosmeticAura(ctx, 'aura_rift_wide', opts.ox || 0, opts.oy || 0, (opts.w || 48) * ART_SCALE),
  cosmetic_outfit_foundry: (ctx, opts = {}) => drawCosmeticOutfit(ctx, 'outfit_foundry', opts.ox || 0, opts.oy || 0, (opts.w || 16) * ART_SCALE),
  cosmetic_outfit_void: (ctx, opts = {}) => drawCosmeticOutfit(ctx, 'outfit_void', opts.ox || 0, opts.oy || 0, (opts.w || 16) * ART_SCALE),
  cosmetic_weaponSkin_gold: (ctx, opts = {}) => drawCosmeticWeaponSkin(ctx, 'weaponSkin_gold', opts.ox || 0, opts.oy || 0, (opts.w || 16) * ART_SCALE),
  cosmetic_weaponSkin_void: (ctx, opts = {}) => drawCosmeticWeaponSkin(ctx, 'weaponSkin_void', opts.ox || 0, opts.oy || 0, (opts.w || 16) * ART_SCALE),
};
