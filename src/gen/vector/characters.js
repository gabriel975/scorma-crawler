// @ts-check
/**
 * High-detail stylized vector player + cosmetic overlays.
 */
import {
  ART_SCALE, INK, INK_WIDTH, DETAIL_WIDTH, rgba, prepStroke, roundRectPath,
  softShadow, rimHighlight, emissiveCore, fillGrad, fillRound, strokeInk,
  drawBoot, drawEye, metaBox, detailLine, poly,
} from './common.js';

/**
 * Compact stylized crawler facing a direction. Canvas is 16*ART_SCALE square.
 *
 * Convention (matches original PLAYER.side pixel art + Avatar.setVisual):
 * `side` faces LEFT. Runtime flipX when cos(aim) > 0 makes the character face RIGHT.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {'down'|'up'|'side'} dir
 */
export function drawPlayer(ctx, dir, frame = 0, ox = 0, oy = 0) {
  const s = ART_SCALE;
  const bob = frame ? -1 * s * 0.18 : 0;
  const cx = ox + 8 * s;
  const cy = oy + 8 * s + bob;
  softShadow(ctx, ox + 2 * s, oy + 11 * s, 12 * s, 5 * s);

  // Boots
  const legSpread = frame ? 2.4 * s : 1.5 * s;
  drawBoot(ctx, cx - legSpread - 1.3 * s, cy + 4.2 * s, 2.6 * s, 2.8 * s, '#2a1830');
  drawBoot(ctx, cx + legSpread - 1.3 * s, cy + 4.2 * s, 2.6 * s, 2.8 * s, '#2a1830');

  // Legs
  fillGrad(ctx, cx - 3 * s, cy + 2 * s, cx + 3 * s, cy + 6 * s, '#4a3058', '#3a2448', '#2a1838');
  fillRound(ctx, cx - legSpread - 1.0 * s, cy + 2.6 * s, 2.0 * s, 2.4 * s, s * 0.5, ctx.fillStyle, INK_WIDTH);
  fillRound(ctx, cx + legSpread - 1.0 * s, cy + 2.6 * s, 2.0 * s, 2.4 * s, s * 0.5, '#3a2448', INK_WIDTH);

  // Torso / layered jacket + chestplate
  fillGrad(ctx, cx - 5 * s, cy - 2 * s, cx + 5 * s, cy + 5 * s, '#7a5588', '#5a3a6a', '#3e2a4a');
  fillRound(ctx, cx - 4.4 * s, cy - 1.6 * s, 8.8 * s, 7.2 * s, s * 1.3, ctx.fillStyle, INK_WIDTH);
  // Chestplate plate
  fillGrad(ctx, cx - 3 * s, cy - 0.6 * s, cx + 3 * s, cy + 3 * s, '#9a7aaa', '#6a4a7a', '#4a3058');
  fillRound(ctx, cx - 3.0 * s, cy - 0.4 * s, 6.0 * s, 3.8 * s, s * 0.7, ctx.fillStyle, DETAIL_WIDTH);
  // Scarf / collar
  fillRound(ctx, cx - 3.6 * s, cy - 2.0 * s, 7.2 * s, 1.6 * s, s * 0.6, '#c45a5a', INK_WIDTH);
  detailLine(ctx, cx - 2.5 * s, cy - 1.2 * s, cx + 2.5 * s, cy - 1.2 * s, rgba('#ffd0d0', 0.5), 1);
  // Belt + buckle
  fillRound(ctx, cx - 4.0 * s, cy + 3.6 * s, 8.0 * s, 1.1 * s, 0.3 * s, '#2a1a20', INK_WIDTH);
  fillRound(ctx, cx - 1.0 * s, cy + 3.4 * s, 2.0 * s, 1.5 * s, 0.3 * s, '#d8b25a', DETAIL_WIDTH);

  // Arms / hands
  if (dir !== 'up') {
    fillRound(ctx, cx - 5.6 * s, cy + 0.2 * s, 1.8 * s, 3.6 * s, s * 0.6, '#5a3a6a', INK_WIDTH);
    fillRound(ctx, cx + 3.8 * s, cy + 0.2 * s, 1.8 * s, 3.6 * s, s * 0.6, '#5a3a6a', INK_WIDTH);
    // Hands
    ellipseBodySkin(ctx, cx - 4.7 * s, cy + 4.0 * s, 1.0 * s);
    ellipseBodySkin(ctx, cx + 4.7 * s, cy + 4.0 * s, 1.0 * s);
  } else {
    fillRound(ctx, cx - 5.2 * s, cy + 0.4 * s, 1.6 * s, 3.2 * s, s * 0.5, '#4a3058', INK_WIDTH);
    fillRound(ctx, cx + 3.6 * s, cy + 0.4 * s, 1.6 * s, 3.2 * s, s * 0.5, '#4a3058', INK_WIDTH);
  }

  // Head
  const headY = cy - 4.6 * s;
  const skin = ctx.createRadialGradient(cx - s, headY - s, 0, cx, headY, 3.6 * s);
  skin.addColorStop(0, '#f6b78d');
  skin.addColorStop(1, '#c9875f');
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(cx, headY, 3.5 * s, 0, Math.PI * 2);
  ctx.fill();
  strokeInk(ctx, INK_WIDTH);

  // Hair / hood
  if (dir === 'up') {
    fillRound(ctx, cx - 3.4 * s, headY - 3.4 * s, 6.8 * s, 4.0 * s, s, '#2a1a32', INK_WIDTH);
  } else {
    // Hood rim
    fillGrad(ctx, cx - 4 * s, headY - 4 * s, cx + 4 * s, headY, '#6a4a7a', '#4a3058', '#2a1a32');
    roundRectPath(ctx, cx - 3.8 * s, headY - 3.8 * s, 7.6 * s, 2.6 * s, s * 0.9);
    ctx.fill();
    strokeInk(ctx, INK_WIDTH);
    // Side hair tufts
    poly(ctx, [
      [cx - 3.6 * s, headY - 1.5 * s],
      [cx - 4.4 * s, headY + 0.5 * s],
      [cx - 3.0 * s, headY + 0.2 * s],
    ], '#3a2448', DETAIL_WIDTH);
    poly(ctx, [
      [cx + 3.6 * s, headY - 1.5 * s],
      [cx + 4.4 * s, headY + 0.5 * s],
      [cx + 3.0 * s, headY + 0.2 * s],
    ], '#3a2448', DETAIL_WIDTH);
  }

  // Face
  if (dir === 'down') {
    drawEye(ctx, cx - 1.25 * s, headY - 0.15 * s, 0.95 * s, '#7fd0ff');
    drawEye(ctx, cx + 1.25 * s, headY - 0.15 * s, 0.95 * s, '#7fd0ff');
    // Soft smile
    prepStroke(ctx, DETAIL_WIDTH, rgba('#8a4050', 0.85));
    ctx.beginPath();
    ctx.arc(cx, headY + 1.3 * s, 1.1 * s, 0.15, Math.PI - 0.15);
    ctx.stroke();
  } else if (dir === 'side') {
    // Face LEFT (eye + smile on the left half) — Avatar flips for RIGHT.
    drawEye(ctx, cx - 1.5 * s, headY - 0.15 * s, 1.0 * s, '#7fd0ff');
    prepStroke(ctx, DETAIL_WIDTH, rgba('#8a4050', 0.85));
    ctx.beginPath();
    ctx.arc(cx - 1.6 * s, headY + 1.2 * s, 0.7 * s, 0.2, Math.PI - 0.2);
    ctx.stroke();
  }

  rimHighlight(ctx, cx - 0.6 * s, cy, 3.2 * s, 4.2 * s, 0.28);
}

function ellipseBodySkin(ctx, cx, cy, r) {
  const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, 0, cx, cy, r);
  g.addColorStop(0, '#f6b78d');
  g.addColorStop(1, '#c9875f');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  strokeInk(ctx, DETAIL_WIDTH);
}

/** @param {CanvasRenderingContext2D} ctx */
export function drawPlayerDowned(ctx, ox = 0, oy = 0) {
  const s = ART_SCALE;
  softShadow(ctx, ox + 1 * s, oy + 10 * s, 14 * s, 5 * s);
  fillGrad(ctx, ox, oy, ox + 16 * s, oy + 16 * s, '#7a5588', '#5a3a6a', '#3e2a4a');
  ctx.beginPath();
  ctx.ellipse(ox + 8 * s, oy + 10 * s, 6.8 * s, 3.4 * s, -0.18, 0, Math.PI * 2);
  ctx.fill();
  strokeInk(ctx, INK_WIDTH);
  // Head
  const skin = ctx.createRadialGradient(ox + 4 * s, oy + 7 * s, 0, ox + 5 * s, oy + 8 * s, 3 * s);
  skin.addColorStop(0, '#f6b78d');
  skin.addColorStop(1, '#c9875f');
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(ox + 5 * s, oy + 8 * s, 2.9 * s, 0, Math.PI * 2);
  ctx.fill();
  strokeInk(ctx, INK_WIDTH);
  drawEye(ctx, ox + 4.2 * s, oy + 7.6 * s, 0.7 * s, '#7fd0ff', 'closed');
  drawEye(ctx, ox + 6.0 * s, oy + 7.6 * s, 0.7 * s, '#7fd0ff', 'closed');
  // Hood drapes
  fillRound(ctx, ox + 2 * s, oy + 5.2 * s, 6 * s, 1.6 * s, s * 0.5, '#4a3058', DETAIL_WIDTH);
}

/** Cosmetics — never a tinted px4 circle. */
export function drawCosmeticHat(ctx, hatId, ox = 0, oy = 0, size = 16 * ART_SCALE) {
  const s = size / 16;
  const cx = ox + size / 2;
  const cy = oy + size * 0.55;
  softShadow(ctx, ox + size * 0.2, oy + size * 0.7, size * 0.6, size * 0.2);
  if (hatId === 'hat_archon_crown' || hatId?.includes('archon')) {
    // Jewelled golden crown
    fillGrad(ctx, cx - 5 * s, cy - 6 * s, cx + 5 * s, cy + 2 * s, '#ffe08a', '#d8b25a', '#8a6020');
    poly(ctx, [
      [cx - 5.2 * s, cy + 1.2 * s],
      [cx - 4.5 * s, cy - 4.5 * s],
      [cx - 2.2 * s, cy - 1.5 * s],
      [cx, cy - 6.5 * s],
      [cx + 2.2 * s, cy - 1.5 * s],
      [cx + 4.5 * s, cy - 4.5 * s],
      [cx + 5.2 * s, cy + 1.2 * s],
    ], ctx.fillStyle, INK_WIDTH);
    fillRound(ctx, cx - 5.4 * s, cy + 0.6 * s, 10.8 * s, 1.6 * s, 0.4 * s, '#c9a04a', INK_WIDTH);
    /** @type {Array<[number, string]>} */
    const gems = [[-3, '#ff6b8a'], [0, '#7fe3ff'], [3, '#b06bff']];
    for (const [dx, col] of gems) {
      emissiveCore(ctx, cx + dx * s, cy - 0.2 * s, 0.9 * s, col, 1);
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(cx + dx * s, cy - 0.2 * s, 0.55 * s, 0, Math.PI * 2);
      ctx.fill();
      strokeInk(ctx, DETAIL_WIDTH);
    }
  } else {
    // Scout tactical visor/cap
    fillGrad(ctx, cx - 5 * s, cy - 3 * s, cx + 5 * s, cy + 2 * s, '#5a5568', '#3a3546', '#1e1a28');
    fillRound(ctx, cx - 4.5 * s, cy - 2.2 * s, 9 * s, 3.2 * s, s * 0.8, ctx.fillStyle, INK_WIDTH);
    // Brim
    fillRound(ctx, cx - 5.5 * s, cy + 0.6 * s, 11 * s, 1.2 * s, 0.4 * s, '#2a2634', INK_WIDTH);
    // Visor glass
    fillGrad(ctx, cx - 3 * s, cy - 1.2 * s, cx + 3 * s, cy + 0.8 * s, rgba('#7fe3ff', 0.55), rgba('#3a6a9a', 0.7), rgba('#1a3048', 0.8));
    fillRound(ctx, cx - 3.2 * s, cy - 1.0 * s, 6.4 * s, 1.8 * s, 0.4 * s, ctx.fillStyle, DETAIL_WIDTH);
    rimHighlight(ctx, cx - 1 * s, cy - 0.5 * s, 3 * s, 1.2 * s, 0.4);
  }
}

export function drawCosmeticAura(ctx, auraId, ox = 0, oy = 0, size = 32 * ART_SCALE) {
  const cx = ox + size / 2;
  const cy = oy + size / 2;
  const wide = auraId === 'aura_rift_wide' || auraId?.includes('rift');
  const col = wide ? '#7fe3ff' : '#ff8c5a';
  const r = size * (wide ? 0.42 : 0.32);
  emissiveCore(ctx, cx, cy, r, col, 0.85);
  prepStroke(ctx, DETAIL_WIDTH, rgba(col, 0.9));
  const ticks = wide ? 12 : 8;
  for (let i = 0; i < ticks; i++) {
    const a = (i / ticks) * Math.PI * 2;
    const r0 = r * 0.55;
    const r1 = r * 0.92;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.stroke();
  }
  if (wide) {
    prepStroke(ctx, INK_WIDTH * 0.8, rgba(col, 0.7));
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.7, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      emissiveCore(ctx, cx + Math.cos(a) * r * 0.7, cy + Math.sin(a) * r * 0.7, size * 0.04, col, 1);
    }
  }
}

export function drawCosmeticOutfit(ctx, outfitId, ox = 0, oy = 0, size = 16 * ART_SCALE) {
  const s = size / 16;
  const cx = ox + size / 2;
  const cy = oy + size / 2;
  const foundry = outfitId?.includes('foundry');
  const c0 = foundry ? '#ff8c5a' : '#b06bff';
  const c1 = foundry ? '#c45a2e' : '#6b4aff';
  softShadow(ctx, ox + 2 * s, oy + 10 * s, 12 * s, 5 * s);
  fillGrad(ctx, cx - 4 * s, cy - 3 * s, cx + 4 * s, cy + 5 * s, c0, c1, '#2a1a32');
  fillRound(ctx, cx - 4 * s, cy - 2 * s, 8 * s, 7 * s, s * 1.2, ctx.fillStyle, INK_WIDTH);
  // Accent plates
  fillRound(ctx, cx - 2.8 * s, cy - 0.5 * s, 5.6 * s, 3 * s, s * 0.5, rgba('#ffffff', 0.15), DETAIL_WIDTH);
  rimHighlight(ctx, cx - 0.5 * s, cy, 3 * s, 3.5 * s, 0.3);
}

export function drawCosmeticWeaponSkin(ctx, skinId, ox = 0, oy = 0, size = 16 * ART_SCALE) {
  const s = size / 16;
  const cx = ox + size / 2;
  const cy = oy + size / 2;
  const gold = !skinId || skinId.includes('gold');
  const accent = gold ? '#ffd35a' : '#b06bff';
  softShadow(ctx, ox + 3 * s, oy + 10 * s, 10 * s, 4 * s);
  // Blade / barrel with finish
  fillGrad(ctx, cx - 1 * s, cy - 6 * s, cx + 1 * s, cy + 5 * s, '#ffffff', accent, '#3a3040');
  fillRound(ctx, cx - 1.1 * s, cy - 5.5 * s, 2.2 * s, 9 * s, 0.5 * s, ctx.fillStyle, INK_WIDTH);
  fillRound(ctx, cx - 1.8 * s, cy + 2.5 * s, 3.6 * s, 2.2 * s, 0.4 * s, '#3a3040', INK_WIDTH);
  emissiveCore(ctx, cx, cy - 2 * s, 1.4 * s, accent, 0.7);
  detailLine(ctx, cx, cy - 5 * s, cx, cy + 2 * s, rgba(accent, 0.8), DETAIL_WIDTH);
}

/**
 * Crisp lobby portrait at arbitrary pixel size with optional cosmetics.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} size
 * @param {{ hat?: string, aura?: string, outfit?: string, weaponSkin?: string }} [cosmetics]
 */
export function drawPlayerPortrait(ctx, size = 128, cosmetics = {}) {
  // Draw into a virtual 16*ART_SCALE box then the caller sizes the canvas.
  // Prefer drawing at ART_SCALE coords scaled into `size`.
  const scale = size / (16 * ART_SCALE);
  ctx.save();
  ctx.scale(scale, scale);
  if (cosmetics.aura && cosmetics.aura !== 'aura_none') {
    drawCosmeticAura(ctx, cosmetics.aura, -8 * ART_SCALE, -4 * ART_SCALE, 32 * ART_SCALE);
  }
  drawPlayer(ctx, 'down', 0, 0, 0);
  if (cosmetics.outfit && cosmetics.outfit !== 'outfit_none') {
    // Accent scarf strip matching outfit theme
    const foundry = cosmetics.outfit.includes('foundry');
    const col = foundry ? '#c45a2e' : '#6b4aff';
    fillRound(ctx, 8 * ART_SCALE - 3.6 * ART_SCALE, 8 * ART_SCALE - 2.0 * ART_SCALE, 7.2 * ART_SCALE, 1.4 * ART_SCALE, ART_SCALE * 0.5, col, DETAIL_WIDTH);
  }
  if (cosmetics.hat && cosmetics.hat !== 'hat_none') {
    drawCosmeticHat(ctx, cosmetics.hat, 0, -6 * ART_SCALE, 16 * ART_SCALE);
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
