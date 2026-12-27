// @ts-check
/**
 * Separate armor overlays for the 17 sets (helmet / vest / boots).
 * Drawn over the armorless base; damaged variants use duller colors + cracks.
 * Side faces LEFT (same convention as drawPlayer).
 */
import {
  ART_SCALE, INK, INK_WIDTH, DETAIL_WIDTH, GOTHIC, rgba, prepStroke,
  rimHighlight, fillGrad, fillRound, strokeInk, drawBoot, drawEye,
  poly, hatchGrain, detailLine, emissiveCore,
} from './common.js';

export const ARMOR_SET_IDS = [
  'scrap', 'ironclad', 'pathfinder', 'scavenger', 'ravager', 'arcanist',
  'fieldmedic', 'shadowstep', 'juggernaut', 'bloodforged', 'nightblade',
  'lifebinder', 'deadeye', 'artificer', 'titan', 'archmage', 'phaseweave',
];

/** @typedef {{ hi: string, mid: string, dark: string, accent?: string, glow?: string, helm: string, vest: string, boots: string }} SetPal */

/** @type {Record<string, SetPal>} */
const PAL = {
  scrap: { hi: '#8a6a48', mid: '#5a4830', dark: '#2a2010', accent: '#6a5040', helm: 'bucket', vest: 'scrap', boots: 'wrap' },
  ironclad: { hi: GOTHIC.ironHi, mid: GOTHIC.iron, dark: GOTHIC.ironDark, accent: GOTHIC.brass, helm: 'kettle', vest: 'plate', boots: 'greave' },
  pathfinder: { hi: '#6a8a48', mid: '#3a5a30', dark: '#1a2810', accent: '#8a5a30', helm: 'hood', vest: 'jerkin', boots: 'soft' },
  scavenger: { hi: '#a08858', mid: '#6a5840', dark: '#3a3020', accent: GOTHIC.brass, helm: 'goggles', vest: 'harness', boots: 'work' },
  ravager: { hi: '#8a5040', mid: '#4a2818', dark: '#1a1008', accent: GOTHIC.bone, helm: 'horns', vest: 'straps', boots: 'greave' },
  arcanist: { hi: '#4a68a0', mid: '#2a3868', dark: '#101828', accent: '#5ab0d8', helm: 'hood', vest: 'robe', boots: 'wrap' },
  fieldmedic: { hi: '#d0c8b8', mid: '#a09888', dark: '#585048', accent: '#a82830', helm: 'cap', vest: 'medic', boots: 'canvas' },
  shadowstep: { hi: '#4a3060', mid: '#241838', dark: '#0c0814', accent: '#5ab0d8', helm: 'hood', vest: 'wrap', boots: 'soft' },
  juggernaut: { hi: '#6a7078', mid: '#3a4048', dark: '#14181c', accent: GOTHIC.crimson, helm: 'great', vest: 'heavy', boots: 'sabaton' },
  bloodforged: { hi: '#a83840', mid: '#681018', dark: '#280808', accent: '#e05050', glow: '#e05050', helm: 'horns', vest: 'cuirass', boots: 'greave' },
  nightblade: { hi: '#3a3840', mid: '#1a181c', dark: '#08080c', accent: '#40c8d8', helm: 'hood', vest: 'fitted', boots: 'soft' },
  lifebinder: { hi: '#e8d8b0', mid: '#c8b890', dark: '#685840', accent: '#3a8a48', glow: '#50b860', helm: 'circlet', vest: 'vestments', boots: 'wrap' },
  deadeye: { hi: '#8a6840', mid: '#4a3820', dark: '#201808', accent: GOTHIC.brass, helm: 'visor', vest: 'coat', boots: 'riding' },
  artificer: { hi: '#c9a04a', mid: '#8a6830', dark: '#3a2810', accent: '#40c8d8', glow: '#40c8d8', helm: 'headset', vest: 'rig', boots: 'work' },
  titan: { hi: '#e0c050', mid: '#a88828', dark: '#483810', accent: GOTHIC.brassHi, helm: 'crest', vest: 'goldplate', boots: 'greave' },
  archmage: { hi: '#8a60b0', mid: '#4a2870', dark: '#180828', accent: GOTHIC.brassHi, glow: '#a070d0', helm: 'crown', vest: 'robe', boots: 'trim' },
  phaseweave: { hi: '#40b8b0', mid: '#287878', dark: '#103030', accent: '#70f0e8', glow: '#70f0e8', helm: 'hood', vest: 'weave', boots: 'glow' },
};

function pal(setId) {
  return PAL[setId] || PAL.scrap;
}

/** Mix toward grey for damaged look. */
function dull(hex, amt = 0.45) {
  const h = (hex || '#888').replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.slice(0, 6);
  const n = parseInt(full, 16);
  let r = (n >> 16) & 255;
  let g = (n >> 8) & 255;
  let b = n & 255;
  r = Math.round(r + (90 - r) * amt);
  g = Math.round(g + (90 - g) * amt);
  b = Math.round(b + (95 - b) * amt);
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

function tones(p, damaged) {
  if (!damaged) return { hi: p.hi, mid: p.mid, dark: p.dark, accent: p.accent || p.hi, glow: p.glow };
  return {
    hi: dull(p.hi, 0.4),
    mid: dull(p.mid, 0.5),
    dark: dull(p.dark, 0.35),
    accent: dull(p.accent || p.hi, 0.55),
    glow: p.glow ? dull(p.glow, 0.6) : undefined,
  };
}

/** Jagged crack polyline. */
function crack(ctx, pts, width = DETAIL_WIDTH) {
  if (!pts?.length) return;
  prepStroke(ctx, width, rgba('#0a080c', 0.92));
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.stroke();
}

function anchor(ox, oy, frame) {
  const s = ART_SCALE;
  const bob = frame ? -1 * s * 0.15 : 0;
  // Match drawPlayer headY (cy - 3.55s) so helmets sit flush on the skull / collar.
  return { s, bob, cx: ox + 8 * s, cy: oy + 8.2 * s + bob, headY: oy + 8.2 * s + bob - 3.55 * s };
}

// ─── Boots ───────────────────────────────────────────────────────────

export function drawArmorBoots(ctx, setId, dir, frame, damaged, ox = 0, oy = 0) {
  if (!setId) return;
  const p = pal(setId);
  const t = tones(p, damaged);
  const { s, cx, cy } = anchor(ox, oy, frame);
  const legSpread = frame ? 2.0 * s : 1.2 * s;
  const kind = p.boots;

  const paint = (bx, by, w, h) => {
    if (kind === 'soft' || kind === 'wrap' || kind === 'canvas') {
      drawBoot(ctx, bx, by, w, h, t.mid);
      fillRound(ctx, bx + w * 0.1, by + h * 0.15, w * 0.8, h * 0.25, 0.1 * s, t.dark, 0);
    } else if (kind === 'sabaton' || kind === 'greave' || kind === 'riding') {
      drawBoot(ctx, bx, by, w, h, t.dark);
      fillGrad(ctx, bx, by, bx + w, by + h, t.hi, t.mid, t.dark);
      fillRound(ctx, bx, by, w, h * 0.85, 0.2 * s, ctx.fillStyle, INK_WIDTH);
      if (kind === 'sabaton') {
        poly(ctx, [
          [bx + w * 0.35, by],
          [bx + w * 0.5, by - 0.5 * s],
          [bx + w * 0.65, by],
        ], t.hi, DETAIL_WIDTH);
      }
      if (kind === 'riding') {
        detailLine(ctx, bx, by + h * 0.35, bx + w, by + h * 0.35, t.accent, DETAIL_WIDTH);
      }
    } else if (kind === 'work') {
      drawBoot(ctx, bx, by, w, h, t.mid);
      detailLine(ctx, bx + 0.2 * s, by + h * 0.4, bx + w - 0.2 * s, by + h * 0.4, t.accent, DETAIL_WIDTH);
    } else if (kind === 'glow' || kind === 'trim') {
      drawBoot(ctx, bx, by, w, h, t.mid);
      if (t.glow) detailLine(ctx, bx + 0.15 * s, by + h * 0.5, bx + w - 0.15 * s, by + h * 0.5, rgba(t.glow, 0.7), DETAIL_WIDTH);
      if (kind === 'trim') detailLine(ctx, bx, by + 0.2 * s, bx + w, by + 0.2 * s, t.accent, DETAIL_WIDTH);
    } else {
      drawBoot(ctx, bx, by, w, h, t.mid);
    }
  };

  if (dir === 'side') {
    paint(cx - 2.6 * s, cy + 4.55 * s, 2.5 * s, 2.5 * s);
    paint(cx + 0.05 * s, cy + 4.65 * s, 2.2 * s, 2.4 * s);
  } else {
    paint(cx - legSpread - 1.15 * s, cy + 4.55 * s, 2.3 * s, 2.55 * s);
    paint(cx + legSpread - 1.15 * s, cy + 4.55 * s, 2.3 * s, 2.55 * s);
  }

  if (damaged) {
    if (dir === 'side') {
      crack(ctx, [[cx - 1.5 * s, cy + 5.2 * s], [cx - 1.1 * s, cy + 5.6 * s], [cx - 0.7 * s, cy + 5.3 * s]]);
    } else {
      crack(ctx, [[cx - legSpread, cy + 5.3 * s], [cx - legSpread + 0.4 * s, cy + 5.8 * s], [cx - legSpread + 0.8 * s, cy + 5.4 * s]]);
      crack(ctx, [[cx + legSpread, cy + 5.3 * s], [cx + legSpread + 0.35 * s, cy + 5.7 * s], [cx + legSpread + 0.7 * s, cy + 5.35 * s]]);
    }
  }
}

// ─── Vest ────────────────────────────────────────────────────────────

export function drawArmorVest(ctx, setId, dir, frame, damaged, ox = 0, oy = 0) {
  if (!setId) return;
  const p = pal(setId);
  const t = tones(p, damaged);
  const { s, cx, cy } = anchor(ox, oy, frame);
  const kind = p.vest;

  // Pauldrons cover the shoulder joint so arms never look detached.
  const pauldron = (side, spiked = false, wide = false) => {
    const out = wide ? 5.4 : 4.8;
    poly(ctx, [
      [cx + side * 1.5 * s, cy - 2.45 * s],
      [cx + side * out * s, cy - 2.15 * s],
      [cx + side * (out + 0.55) * s, cy - 0.55 * s],
      [cx + side * 3.6 * s, cy + 0.85 * s],
      [cx + side * 1.7 * s, cy - 0.15 * s],
    ], t.dark, INK_WIDTH);
    fillGrad(ctx, cx + side * 1.6 * s, cy - 2.3 * s, cx + side * out * s, cy + 0.4 * s, t.hi, t.mid, t.dark);
    poly(ctx, [
      [cx + side * 1.7 * s, cy - 2.2 * s],
      [cx + side * (out - 0.2) * s, cy - 1.95 * s],
      [cx + side * (out + 0.2) * s, cy - 0.7 * s],
      [cx + side * 3.4 * s, cy + 0.45 * s],
      [cx + side * 1.85 * s, cy - 0.35 * s],
    ], ctx.fillStyle, DETAIL_WIDTH);
    detailLine(ctx, cx + side * 2.0 * s, cy - 1.6 * s, cx + side * (out - 0.3) * s, cy - 0.5 * s, rgba(t.hi, 0.45), DETAIL_WIDTH);
    if (spiked) {
      poly(ctx, [
        [cx + side * (out - 0.4) * s, cy - 1.85 * s],
        [cx + side * (out + 0.9) * s, cy - 3.1 * s],
        [cx + side * (out + 0.1) * s, cy - 1.35 * s],
      ], t.hi, DETAIL_WIDTH);
    }
  };

  // High collar overlaps helmet chin (closes floating-head gap).
  const collarY = cy - 3.4 * s;

  if (dir === 'side') {
    fillGrad(ctx, cx - 3.0 * s, collarY, cx + 1.8 * s, cy + 3.6 * s, t.hi, t.mid, t.dark);
    poly(ctx, [
      [cx - 2.9 * s, cy - 1.7 * s],
      [cx - 1.5 * s, collarY + 0.15 * s],
      [cx + 1.3 * s, collarY + 0.35 * s],
      [cx + 1.8 * s, cy - 1.0 * s],
      [cx + 1.3 * s, cy + 2.0 * s],
      [cx + 1.5 * s, cy + 3.5 * s],
      [cx - 0.3 * s, cy + 3.1 * s],
      [cx - 2.5 * s, cy + 3.6 * s],
      [cx - 2.1 * s, cy + 1.8 * s],
    ], ctx.fillStyle, INK_WIDTH);
    hatchGrain(ctx, cx - 2.9 * s, collarY, 4.8 * s, 5.6 * s, 0.08, 2.8);
    // Leading pauldron overlaps arm
    poly(ctx, [
      [cx - 3.0 * s, cy - 2.0 * s],
      [cx - 4.7 * s, cy - 1.4 * s],
      [cx - 4.4 * s, cy + 0.7 * s],
      [cx - 2.6 * s, cy - 0.05 * s],
    ], t.dark, INK_WIDTH);
  } else if (dir === 'up') {
    fillGrad(ctx, cx - 3.8 * s, collarY, cx + 3.8 * s, cy + 3.6 * s, t.hi, t.mid, t.dark);
    poly(ctx, [
      [cx - 3.5 * s, cy - 1.25 * s],
      [cx - 1.8 * s, collarY],
      [cx + 1.8 * s, collarY],
      [cx + 3.5 * s, cy - 1.25 * s],
      [cx + 2.2 * s, cy + 1.5 * s],
      [cx + 2.5 * s, cy + 3.4 * s],
      [cx, cy + 3.1 * s],
      [cx - 2.5 * s, cy + 3.4 * s],
      [cx - 2.2 * s, cy + 1.5 * s],
    ], ctx.fillStyle, INK_WIDTH);
    hatchGrain(ctx, cx - 3.5 * s, collarY, 7 * s, 5.5 * s, 0.08, 2.8);
    // High back collar under helmet — mid tone so it reads against dark floors
    fillRound(ctx, cx - 2.3 * s, collarY - 0.2 * s, 4.6 * s, 1.05 * s, 0.22 * s, t.mid, DETAIL_WIDTH);
    fillRound(ctx, cx - 1.6 * s, collarY + 0.15 * s, 3.2 * s, 0.55 * s, 0.15 * s, t.hi, 0);
  } else {
    // Front torso by vest family — collar reaches into helmet overlap zone
    fillGrad(ctx, cx - 4 * s, collarY - 0.2 * s, cx + 4 * s, cy + 4 * s, t.hi, t.mid, t.dark);
    if (kind === 'robe' || kind === 'vestments' || kind === 'coat') {
      poly(ctx, [
        [cx - 3.9 * s, cy - 1.45 * s],
        [cx - 2.1 * s, collarY - 0.05 * s],
        [cx + 2.1 * s, collarY - 0.05 * s],
        [cx + 3.9 * s, cy - 1.45 * s],
        [cx + 3.4 * s, cy + 2.1 * s],
        [cx + 4.0 * s, cy + 4.3 * s],
        [cx + 1.6 * s, cy + 3.7 * s],
        [cx, cy + 4.5 * s],
        [cx - 1.6 * s, cy + 3.7 * s],
        [cx - 4.0 * s, cy + 4.3 * s],
        [cx - 3.4 * s, cy + 2.1 * s],
      ], ctx.fillStyle, INK_WIDTH);
    } else if (kind === 'goldplate' || kind === 'heavy') {
      // Flared / bulky plate silhouette (Titan / Juggernaut)
      poly(ctx, [
        [cx - 4.2 * s, cy - 1.35 * s],
        [cx - 2.2 * s, collarY - 0.1 * s],
        [cx + 2.2 * s, collarY - 0.1 * s],
        [cx + 4.2 * s, cy - 1.35 * s],
        [cx + 3.0 * s, cy + 1.4 * s],
        [cx + 3.4 * s, cy + 3.6 * s],
        [cx, cy + 3.35 * s],
        [cx - 3.4 * s, cy + 3.6 * s],
        [cx - 3.0 * s, cy + 1.4 * s],
      ], ctx.fillStyle, INK_WIDTH);
    } else if (kind === 'wrap' || kind === 'fitted') {
      // Slim stealth silhouette
      poly(ctx, [
        [cx - 3.2 * s, cy - 1.4 * s],
        [cx - 1.7 * s, collarY],
        [cx + 1.7 * s, collarY],
        [cx + 3.2 * s, cy - 1.4 * s],
        [cx + 1.9 * s, cy + 1.6 * s],
        [cx + 2.2 * s, cy + 3.4 * s],
        [cx, cy + 3.15 * s],
        [cx - 2.2 * s, cy + 3.4 * s],
        [cx - 1.9 * s, cy + 1.6 * s],
      ], ctx.fillStyle, INK_WIDTH);
    } else {
      poly(ctx, [
        [cx - 3.8 * s, cy - 1.4 * s],
        [cx - 2.0 * s, collarY],
        [cx + 2.0 * s, collarY],
        [cx + 3.8 * s, cy - 1.4 * s],
        [cx + 2.1 * s, cy + 1.5 * s],
        [cx + 2.6 * s, cy + 3.5 * s],
        [cx, cy + 3.2 * s],
        [cx - 2.6 * s, cy + 3.5 * s],
        [cx - 2.1 * s, cy + 1.5 * s],
      ], ctx.fillStyle, INK_WIDTH);
    }
    hatchGrain(ctx, cx - 3.8 * s, collarY, 7.6 * s, 5.8 * s, 0.08, 2.8);

    // Pauldrons — plate families + fur/hood shoulders for gothic silhouettes
    if (['plate', 'heavy', 'cuirass', 'goldplate', 'scrap'].includes(kind)) {
      for (const side of [-1, 1]) {
        pauldron(side, kind === 'heavy' || kind === 'cuirass' || kind === 'goldplate', kind === 'goldplate' || kind === 'heavy');
      }
    } else if (kind === 'straps') {
      // Ravager fur / layered shoulder pads
      for (const side of [-1, 1]) {
        poly(ctx, [
          [cx + side * 1.4 * s, cy - 2.35 * s],
          [cx + side * 4.6 * s, cy - 2.0 * s],
          [cx + side * 4.9 * s, cy - 0.4 * s],
          [cx + side * 3.2 * s, cy + 0.5 * s],
          [cx + side * 1.6 * s, cy - 0.3 * s],
        ], t.dark, INK_WIDTH);
        for (let i = 0; i < 3; i++) {
          detailLine(ctx, cx + side * (2.0 + i * 0.7) * s, cy - 1.8 * s, cx + side * (2.4 + i * 0.7) * s, cy - 0.2 * s, rgba(t.accent, 0.45), DETAIL_WIDTH);
        }
      }
    } else if (kind === 'jerkin' || kind === 'wrap') {
      // Soft cloak / hood shoulders
      for (const side of [-1, 1]) {
        poly(ctx, [
          [cx + side * 1.3 * s, cy - 2.5 * s],
          [cx + side * 4.2 * s, cy - 1.9 * s],
          [cx + side * 3.8 * s, cy + 0.6 * s],
          [cx + side * 1.5 * s, cy - 0.2 * s],
        ], t.dark, DETAIL_WIDTH);
      }
    }

    // Chest accents by kind — keep silhouettes readable at WORLD_ART_SCALE
    if (kind === 'plate' || kind === 'heavy' || kind === 'goldplate' || kind === 'cuirass' || kind === 'scrap') {
      fillGrad(ctx, cx - 2.0 * s, cy - 0.6 * s, cx + 2.0 * s, cy + 2.0 * s, t.hi, t.mid, t.dark);
      if (kind === 'plate') {
        // Ironclad layered ridges
        for (let i = 0; i < 3; i++) {
          fillRound(ctx, cx - 1.7 * s, cy - 0.35 * s + i * 0.75 * s, 3.4 * s, 0.45 * s, 0.1 * s, i % 2 ? t.dark : t.mid, DETAIL_WIDTH);
        }
      } else {
        poly(ctx, [
          [cx - 1.9 * s, cy - 0.4 * s],
          [cx + 1.9 * s, cy - 0.4 * s],
          [cx + 1.4 * s, cy + 1.9 * s],
          [cx - 1.4 * s, cy + 1.9 * s],
        ], ctx.fillStyle, DETAIL_WIDTH);
      }
      if (kind === 'goldplate') {
        poly(ctx, [
          [cx, cy - 0.2 * s],
          [cx + 1.1 * s, cy + 0.7 * s],
          [cx, cy + 1.7 * s],
          [cx - 1.1 * s, cy + 0.7 * s],
        ], t.accent, DETAIL_WIDTH);
      }
      if (kind === 'cuirass') {
        // Bloodforged diamond quilt
        for (const [dx, dy] of [[0, 0.2], [-1.1, 0.9], [1.1, 0.9], [0, 1.6]]) {
          poly(ctx, [
            [cx + dx * s, cy + dy * s - 0.45 * s],
            [cx + dx * s + 0.55 * s, cy + dy * s],
            [cx + dx * s, cy + dy * s + 0.45 * s],
            [cx + dx * s - 0.55 * s, cy + dy * s],
          ], rgba(t.dark, 0.85), DETAIL_WIDTH);
        }
        if (t.glow) emissiveCore(ctx, cx, cy + 0.5 * s, 0.7 * s, t.glow, 0.5);
      }
      if (kind === 'heavy') {
        fillRound(ctx, cx - 2.8 * s, cy - 2.05 * s, 5.6 * s, 0.7 * s, 0.15 * s, t.accent, INK_WIDTH);
      }
      if (kind === 'scrap') {
        // Riveted patches
        for (const [dx, dy] of [[-1.2, 0.1], [0.9, 0.7], [-0.4, 1.4]]) {
          fillRound(ctx, cx + dx * s, cy + dy * s, 1.3 * s, 1.0 * s, 0.15 * s, t.dark, DETAIL_WIDTH);
          ctx.fillStyle = t.accent;
          ctx.beginPath();
          ctx.arc(cx + dx * s + 0.25 * s, cy + dy * s + 0.25 * s, 0.15 * s, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    if (kind === 'jerkin' || kind === 'harness' || kind === 'straps' || kind === 'rig') {
      prepStroke(ctx, INK_WIDTH * 0.95, t.accent);
      ctx.beginPath();
      ctx.moveTo(cx - 2.8 * s, cy - 1.6 * s);
      ctx.lineTo(cx + 2.4 * s, cy + 2.8 * s);
      ctx.stroke();
      if (kind === 'jerkin') {
        // Pathfinder gem clasp
        ctx.fillStyle = '#a83840';
        ctx.beginPath();
        ctx.arc(cx - 0.4 * s, cy + 0.3 * s, 0.35 * s, 0, Math.PI * 2);
        ctx.fill();
        strokeInk(ctx, DETAIL_WIDTH);
      }
      if (kind === 'harness' || kind === 'rig') {
        fillRound(ctx, cx - 2.6 * s, cy + 0.2 * s, 1.4 * s, 1.6 * s, 0.2 * s, t.dark, DETAIL_WIDTH);
        fillRound(ctx, cx + 1.2 * s, cy + 0.8 * s, 1.4 * s, 1.4 * s, 0.2 * s, t.dark, DETAIL_WIDTH);
        if (kind === 'rig' && t.glow) {
          emissiveCore(ctx, cx + 0.15 * s, cy + 0.25 * s, 0.7 * s, t.glow, 0.7);
        }
      }
      if (kind === 'straps') {
        ctx.fillStyle = t.accent;
        ctx.beginPath();
        ctx.arc(cx, cy + 0.35 * s, 0.4 * s, 0, Math.PI * 2);
        ctx.fill();
        strokeInk(ctx, DETAIL_WIDTH);
      }
    }
    if (kind === 'medic') {
      // Tabard + large red cross
      fillRound(ctx, cx - 2.4 * s, cy - 1.2 * s, 4.8 * s, 4.6 * s, 0.2 * s, rgba('#ffffff', 0.12), DETAIL_WIDTH);
      fillRound(ctx, cx - 0.4 * s, cy - 0.7 * s, 0.8 * s, 2.5 * s, 0.1 * s, t.accent, 0);
      fillRound(ctx, cx - 1.2 * s, cy + 0.1 * s, 2.4 * s, 0.8 * s, 0.1 * s, t.accent, 0);
      // Shoulder cross
      fillRound(ctx, cx + 2.0 * s, cy - 1.6 * s, 0.35 * s, 1.1 * s, 0.05 * s, t.accent, 0);
      fillRound(ctx, cx + 1.65 * s, cy - 1.25 * s, 1.05 * s, 0.35 * s, 0.05 * s, t.accent, 0);
    }
    if (kind === 'wrap' || kind === 'fitted') {
      prepStroke(ctx, DETAIL_WIDTH, rgba(t.accent, 0.7));
      ctx.beginPath();
      ctx.moveTo(cx - 2.6 * s, cy - 1.5 * s);
      ctx.lineTo(cx + 2.2 * s, cy + 2.6 * s);
      ctx.stroke();
      if (kind === 'fitted') {
        emissiveCore(ctx, cx + 0.25 * s, cy + 0.15 * s, 0.55 * s, t.accent, 0.65);
      }
    }
    if (kind === 'robe' || kind === 'vestments') {
      // Vertical trim stripe
      fillRound(ctx, cx - 0.35 * s, cy - 1.4 * s, 0.7 * s, 4.6 * s, 0.15 * s, rgba(t.accent, 0.55), DETAIL_WIDTH);
      if (t.glow || kind === 'vestments') {
        const gem = t.glow || t.accent;
        emissiveCore(ctx, cx, cy + 0.15 * s, 0.65 * s, gem, 0.6);
      }
      if (setId === 'archmage') {
        for (const [dx, dy] of [[-1.4, 0.9], [1.4, 0.9], [0, 1.9]]) {
          poly(ctx, [
            [cx + dx * s, cy + dy * s - 0.4 * s],
            [cx + dx * s + 0.35 * s, cy + dy * s],
            [cx + dx * s, cy + dy * s + 0.4 * s],
            [cx + dx * s - 0.35 * s, cy + dy * s],
          ], rgba(t.glow || t.accent, 0.8), DETAIL_WIDTH);
        }
      }
    }
    if (kind === 'coat') {
      // Deadeye long-coat buttons + hem flare already from robe poly
      for (const dx of [-1.4, 0, 1.4]) {
        ctx.fillStyle = t.accent;
        ctx.beginPath();
        ctx.arc(cx + dx * s, cy + 0.55 * s, 0.24 * s, 0, Math.PI * 2);
        ctx.fill();
      }
      detailLine(ctx, cx - 2.6 * s, cy + 3.0 * s, cx + 2.6 * s, cy + 3.0 * s, rgba(t.accent, 0.5), DETAIL_WIDTH);
    }
    if (kind === 'weave' && t.glow) {
      for (let i = 0; i < 5; i++) {
        detailLine(ctx, cx - 2.3 * s, cy - 1.0 * s + i * 0.85 * s, cx + 2.3 * s, cy - 0.7 * s + i * 0.85 * s, rgba(t.glow, 0.6), DETAIL_WIDTH);
      }
    }
  }

  if (damaged) {
    crack(ctx, [
      [cx - 0.3 * s, cy - 1.5 * s],
      [cx + 0.2 * s, cy - 0.3 * s],
      [cx - 0.5 * s, cy + 0.8 * s],
      [cx + 0.4 * s, cy + 2.0 * s],
    ], DETAIL_WIDTH * 1.15);
  }
  if (dir !== 'up') rimHighlight(ctx, cx - 0.6 * s, cy - 0.3 * s, 2.2 * s, 2.8 * s, 0.16);
}

// ─── Helmet ──────────────────────────────────────────────────────────

export function drawArmorHelmet(ctx, setId, dir, frame, damaged, ox = 0, oy = 0) {
  if (!setId) return;
  const p = pal(setId);
  const t = tones(p, damaged);
  const { s, cx, cy, headY } = anchor(ox, oy, frame);
  const kind = p.helm;
  const iris = setId === 'bloodforged' ? '#e05050' : '#5ab0d8';

  // Helm chin overlaps deep into the vest collar (INK stroke needs >1s overlap).
  const chinY = cy - 3.35 * s;

  if (dir === 'up') {
    // Rear of headgear — extends down onto the collar
    fillGrad(ctx, cx - 3.0 * s, headY - 3.2 * s, cx + 3.0 * s, chinY + 0.4 * s, t.hi, t.mid, t.dark);
    if (kind === 'hood') {
      poly(ctx, [
        [cx - 2.9 * s, chinY],
        [cx - 3.1 * s, headY - 1.8 * s],
        [cx, headY - 3.5 * s],
        [cx + 3.1 * s, headY - 1.8 * s],
        [cx + 2.9 * s, chinY],
        [cx, chinY + 0.55 * s],
      ], ctx.fillStyle, INK_WIDTH);
    } else {
      poly(ctx, [
        [cx - 2.7 * s, chinY],
        [cx - 2.9 * s, headY - 1.6 * s],
        [cx, headY - 3.2 * s],
        [cx + 2.9 * s, headY - 1.6 * s],
        [cx + 2.7 * s, chinY],
        [cx, chinY + 0.45 * s],
      ], ctx.fillStyle, INK_WIDTH);
    }
    hatchGrain(ctx, cx - 3 * s, headY - 3.4 * s, 6 * s, 4.8 * s, 0.1, 2.6);
    if (damaged) crack(ctx, [[cx - 0.5 * s, headY - 2.5 * s], [cx, headY - 1.2 * s], [cx + 0.6 * s, headY - 2.0 * s]]);
    return;
  }

  if (kind === 'hood') {
    fillGrad(ctx, cx - 3.6 * s, headY - 4.0 * s, cx + 3.6 * s, chinY + 0.8 * s, t.hi, t.mid, t.dark);
    if (dir === 'side') {
      poly(ctx, [
        [cx + 1.2 * s, chinY - 0.2 * s],
        [cx + 1.8 * s, headY - 1.5 * s],
        [cx - 0.5 * s, headY - 3.5 * s],
        [cx - 2.8 * s, headY - 2.0 * s],
        [cx - 3.0 * s, chinY - 0.35 * s],
        [cx - 1.5 * s, chinY + 0.55 * s],
        [cx, headY + 0.35 * s],
      ], ctx.fillStyle, INK_WIDTH);
      ctx.fillStyle = rgba('#000', 0.55);
      ctx.beginPath();
      ctx.ellipse(cx - 0.9 * s, headY + 0.15 * s, 1.3 * s, 0.9 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      drawEye(ctx, cx - 1.4 * s, headY + 0.1 * s, 0.32 * s, iris, 'slit');
    } else {
      // Deep cowl — distinct per set via peak / trim
      const peak = setId === 'shadowstep' ? -4.1 : setId === 'nightblade' ? -3.9 : -3.7;
      poly(ctx, [
        [cx - 3.1 * s, chinY - 0.15 * s],
        [cx - 3.4 * s, headY - 2.0 * s],
        [cx - 1.1 * s, headY + peak * s + 0.2 * s],
        [cx, headY + peak * s],
        [cx + 1.1 * s, headY + peak * s + 0.2 * s],
        [cx + 3.4 * s, headY - 2.0 * s],
        [cx + 3.1 * s, chinY - 0.15 * s],
        [cx + 2.3 * s, chinY + 0.65 * s],
        [cx, headY + 0.55 * s],
        [cx - 2.3 * s, chinY + 0.65 * s],
      ], ctx.fillStyle, INK_WIDTH);
      hatchGrain(ctx, cx - 3.3 * s, headY - 3.8 * s, 6.6 * s, 5.4 * s, 0.1, 2.6);
      ctx.fillStyle = rgba('#000', 0.72);
      ctx.beginPath();
      ctx.ellipse(cx, headY + 0.1 * s, 1.65 * s, 0.95 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      drawEye(ctx, cx - 0.6 * s, headY + 0.1 * s, 0.32 * s, iris, 'slit');
      drawEye(ctx, cx + 0.6 * s, headY + 0.1 * s, 0.32 * s, iris, 'slit');
      if (setId === 'arcanist') {
        ctx.fillStyle = t.accent;
        ctx.beginPath();
        ctx.arc(cx, headY - 1.15 * s, 0.38 * s, 0, Math.PI * 2);
        ctx.fill();
        strokeInk(ctx, DETAIL_WIDTH);
      }
      if (setId === 'pathfinder') {
        detailLine(ctx, cx - 2.2 * s, chinY + 0.2 * s, cx + 2.2 * s, chinY + 0.2 * s, rgba(t.accent, 0.55), DETAIL_WIDTH);
      }
    }
  } else if (kind === 'bucket' || kind === 'kettle' || kind === 'great' || kind === 'crest') {
    fillGrad(ctx, cx - 3.2 * s, headY - 3.8 * s, cx + 3.2 * s, chinY + 0.6 * s, t.hi, t.mid, t.dark);
    const peak = kind === 'crest' ? -4.8 : kind === 'great' ? -4.2 : kind === 'kettle' ? -3.7 : -3.4;
    const brim = kind === 'kettle' || kind === 'bucket';
    if (dir === 'side') {
      poly(ctx, [
        [cx + 1.45 * s, chinY],
        [cx + 1.65 * s, headY - 1.2 * s],
        [cx - 0.2 * s, headY + peak * s * 0.85],
        [cx - 2.7 * s, headY - 1.8 * s],
        [cx - 2.9 * s, chinY - 0.25 * s],
        [cx - 1.2 * s, chinY + 0.45 * s],
      ], ctx.fillStyle, INK_WIDTH);
      fillRound(ctx, cx - 2.5 * s, headY - 0.05 * s, 2.7 * s, 0.48 * s, 0.1 * s, rgba('#000', 0.85), 0);
      drawEye(ctx, cx - 1.5 * s, headY, 0.28 * s, iris, 'glow');
      if (brim) fillRound(ctx, cx - 3.15 * s, chinY - 0.15 * s, 4.5 * s, 0.6 * s, 0.15 * s, t.dark, INK_WIDTH);
    } else {
      // Distinct silhouettes: Ironclad wide brim, Scrap riveted bucket, Titan pointed crest, Juggernaut spiked
      const jawW = kind === 'great' ? 3.1 : kind === 'crest' ? 2.9 : 2.85;
      poly(ctx, [
        [cx - jawW * s, chinY],
        [cx - 3.05 * s, headY - 1.55 * s],
        [cx - 1.25 * s, headY + peak * 0.95 * s],
        [cx, headY + peak * s],
        [cx + 1.25 * s, headY + peak * 0.95 * s],
        [cx + 3.05 * s, headY - 1.55 * s],
        [cx + jawW * s, chinY],
        [cx, chinY + 0.55 * s],
      ], ctx.fillStyle, INK_WIDTH);
      hatchGrain(ctx, cx - 2.95 * s, headY + peak * s, 5.9 * s, 5.2 * s, 0.09, 2.6);
      if (brim) fillRound(ctx, cx - 3.55 * s, chinY - 0.2 * s, 7.1 * s, 0.65 * s, 0.15 * s, t.dark, INK_WIDTH);
      fillRound(ctx, cx - 1.55 * s, headY - 0.1 * s, 3.1 * s, 0.52 * s, 0.12 * s, rgba('#000', 0.9), 0);
      drawEye(ctx, cx - 0.65 * s, headY - 0.05 * s, 0.28 * s, iris, 'glow');
      drawEye(ctx, cx + 0.65 * s, headY - 0.05 * s, 0.28 * s, iris, 'glow');
      if (kind === 'crest') {
        poly(ctx, [
          [cx - 0.4 * s, headY + peak * s],
          [cx, headY + peak * s - 1.7 * s],
          [cx + 0.4 * s, headY + peak * s],
        ], t.accent, INK_WIDTH);
        // Side cheek guards
        for (const side of [-1, 1]) {
          poly(ctx, [
            [cx + side * 2.6 * s, headY - 0.8 * s],
            [cx + side * 3.5 * s, headY - 0.4 * s],
            [cx + side * 2.8 * s, chinY],
          ], t.dark, DETAIL_WIDTH);
        }
      }
      if (kind === 'great') {
        for (const dx of [-1.6, 0, 1.6]) {
          poly(ctx, [
            [cx + dx * s - 0.32 * s, headY - 3.3 * s],
            [cx + dx * s, headY - 4.7 * s],
            [cx + dx * s + 0.32 * s, headY - 3.3 * s],
          ], t.dark, DETAIL_WIDTH);
        }
        fillRound(ctx, cx - 2.4 * s, headY - 1.4 * s, 4.8 * s, 0.55 * s, 0.1 * s, rgba(t.accent, 0.55), DETAIL_WIDTH);
      }
      if (kind === 'bucket') {
        // Rivets
        for (const [dx, dy] of [[-1.8, -1.2], [1.8, -1.2], [-2.0, 0.3], [2.0, 0.3]]) {
          ctx.fillStyle = t.accent;
          ctx.beginPath();
          ctx.arc(cx + dx * s, headY + dy * s, 0.22 * s, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (kind === 'kettle') {
        // Flat kettle top
        fillRound(ctx, cx - 2.0 * s, headY + peak * s - 0.15 * s, 4.0 * s, 0.55 * s, 0.12 * s, t.hi, DETAIL_WIDTH);
      }
    }
  } else if (kind === 'horns') {
    fillGrad(ctx, cx - 3 * s, headY - 3.2 * s, cx + 3 * s, chinY + 0.5 * s, t.hi, t.mid, t.dark);
    if (dir === 'side') {
      poly(ctx, [
        [cx + 1.0 * s, chinY - 0.15 * s],
        [cx + 1.2 * s, headY - 1.2 * s],
        [cx - 0.8 * s, headY - 2.8 * s],
        [cx - 2.5 * s, headY - 1.5 * s],
        [cx - 2.6 * s, chinY - 0.3 * s],
        [cx - 1.0 * s, chinY + 0.35 * s],
      ], ctx.fillStyle, INK_WIDTH);
      poly(ctx, [
        [cx - 1.8 * s, headY - 2.5 * s],
        [cx - 3.3 * s, headY - 4.4 * s],
        [cx - 2.2 * s, headY - 2.2 * s],
      ], t.accent, INK_WIDTH);
      drawEye(ctx, cx - 1.4 * s, headY + 0.05 * s, 0.3 * s, iris, 'slit');
    } else {
      poly(ctx, [
        [cx - 2.6 * s, chinY],
        [cx - 2.8 * s, headY - 1.4 * s],
        [cx, headY - 3.05 * s],
        [cx + 2.8 * s, headY - 1.4 * s],
        [cx + 2.6 * s, chinY],
        [cx, chinY + 0.5 * s],
      ], ctx.fillStyle, INK_WIDTH);
      for (const side of [-1, 1]) {
        const tall = setId === 'ravager';
        poly(ctx, [
          [cx + side * 1.85 * s, headY - 2.35 * s],
          [cx + side * (tall ? 3.6 : 3.3) * s, headY - (tall ? 4.6 : 4.2) * s],
          [cx + side * 2.45 * s, headY - 2.0 * s],
        ], t.accent, INK_WIDTH);
      }
      drawEye(ctx, cx - 0.65 * s, headY + 0.05 * s, 0.32 * s, iris, 'slit');
      drawEye(ctx, cx + 0.65 * s, headY + 0.05 * s, 0.32 * s, iris, 'slit');
    }
  } else if (kind === 'goggles' || kind === 'visor' || kind === 'headset' || kind === 'cap') {
    fillGrad(ctx, cx - 2.8 * s, headY - 2.9 * s, cx + 2.8 * s, chinY + 0.4 * s, t.hi, t.mid, t.dark);
    if (dir === 'side') {
      fillRound(ctx, cx - 2.4 * s, headY - 1.9 * s, 3.6 * s, 2.6 * s, 0.4 * s, ctx.fillStyle, INK_WIDTH);
      if (kind === 'goggles' || kind === 'headset') {
        ctx.fillStyle = rgba(t.accent, 0.55);
        ctx.beginPath();
        ctx.arc(cx - 1.5 * s, headY - 0.15 * s, 0.7 * s, 0, Math.PI * 2);
        ctx.fill();
        strokeInk(ctx, DETAIL_WIDTH);
      }
      if (kind === 'visor') fillRound(ctx, cx - 2.6 * s, headY - 0.45 * s, 3.2 * s, 0.7 * s, 0.15 * s, GOTHIC.ironDark, DETAIL_WIDTH);
      if (kind === 'headset' && t.glow) {
        detailLine(ctx, cx - 0.2 * s, headY - 2.5 * s, cx + 0.2 * s, headY - 3.8 * s, t.glow, DETAIL_WIDTH);
        emissiveCore(ctx, cx + 0.2 * s, headY - 3.9 * s, 0.35 * s, t.glow, 0.7);
      }
      if (kind === 'cap') {
        fillRound(ctx, cx - 2.9 * s, chinY - 0.35 * s, 2.5 * s, 0.55 * s, 0.1 * s, t.dark, DETAIL_WIDTH);
        if (setId === 'fieldmedic') {
          fillRound(ctx, cx - 1.7 * s, headY - 1.5 * s, 0.35 * s, 1.0 * s, 0.05 * s, t.accent, 0);
          fillRound(ctx, cx - 2.0 * s, headY - 1.15 * s, 1.0 * s, 0.35 * s, 0.05 * s, t.accent, 0);
        }
      }
      drawEye(ctx, cx - 1.4 * s, headY + 0.2 * s, 0.3 * s, iris, 'slit');
    } else {
      fillRound(ctx, cx - 2.7 * s, headY - 2.35 * s, 5.4 * s, 3.0 * s, 0.5 * s, ctx.fillStyle, INK_WIDTH);
      // Soft chin strap into collar
      fillRound(ctx, cx - 1.8 * s, chinY - 0.25 * s, 3.6 * s, 0.55 * s, 0.15 * s, t.dark, DETAIL_WIDTH);
      if (kind === 'goggles') {
        for (const dx of [-0.95, 0.95]) {
          ctx.fillStyle = rgba(t.accent, 0.5);
          ctx.beginPath();
          ctx.arc(cx + dx * s, headY - 0.25 * s, 0.78 * s, 0, Math.PI * 2);
          ctx.fill();
          strokeInk(ctx, DETAIL_WIDTH);
        }
      }
      if (kind === 'visor') fillRound(ctx, cx - 2.5 * s, headY - 0.5 * s, 5.0 * s, 0.8 * s, 0.15 * s, GOTHIC.ironDark, DETAIL_WIDTH);
      if (kind === 'headset') {
        fillRound(ctx, cx - 3.3 * s, headY - 1.05 * s, 1.05 * s, 1.7 * s, 0.25 * s, t.dark, DETAIL_WIDTH);
        fillRound(ctx, cx + 2.25 * s, headY - 1.05 * s, 1.05 * s, 1.7 * s, 0.25 * s, t.dark, DETAIL_WIDTH);
        if (t.glow) {
          detailLine(ctx, cx + 0.5 * s, headY - 2.4 * s, cx + 0.85 * s, headY - 4.05 * s, t.glow, DETAIL_WIDTH);
          emissiveCore(ctx, cx + 0.9 * s, headY - 4.15 * s, 0.4 * s, t.glow, 0.75);
        }
      }
      if (kind === 'cap') {
        fillRound(ctx, cx - 3.3 * s, chinY - 0.15 * s, 3.8 * s, 0.6 * s, 0.12 * s, t.dark, DETAIL_WIDTH);
        if (setId === 'fieldmedic') {
          fillRound(ctx, cx - 0.3 * s, headY - 1.65 * s, 0.6 * s, 1.65 * s, 0.08 * s, t.accent, 0);
          fillRound(ctx, cx - 0.85 * s, headY - 1.15 * s, 1.7 * s, 0.55 * s, 0.08 * s, t.accent, 0);
        }
      }
      drawEye(ctx, cx - 0.65 * s, headY + 0.2 * s, 0.32 * s, iris, 'slit');
      drawEye(ctx, cx + 0.65 * s, headY + 0.2 * s, 0.32 * s, iris, 'slit');
    }
  } else if (kind === 'circlet' || kind === 'crown') {
    // Hair/skin shows; crown/circlet seats on skull (no gap above torso — base collar holds).
    if (dir === 'side') {
      fillGrad(ctx, cx - 2.2 * s, headY - 2.9 * s, cx + 1.5 * s, headY + 0.2 * s, t.accent, t.mid, t.dark);
      fillRound(ctx, cx - 2.4 * s, headY - 0.85 * s, 3.4 * s, 0.75 * s, 0.2 * s, ctx.fillStyle, INK_WIDTH);
      if (kind === 'crown') {
        for (const dx of [-1.5, -0.3, 0.8]) {
          poly(ctx, [
            [cx + dx * s, headY - 0.85 * s],
            [cx + dx * s + 0.18 * s, headY - 2.9 * s],
            [cx + dx * s + 0.42 * s, headY - 0.85 * s],
          ], t.accent, DETAIL_WIDTH);
        }
      } else if (t.glow) {
        ctx.fillStyle = t.glow;
        ctx.beginPath();
        ctx.arc(cx - 0.8 * s, headY - 1.2 * s, 0.3 * s, 0, Math.PI * 2);
        ctx.fill();
      }
      drawEye(ctx, cx - 1.4 * s, headY + 0.15 * s, 0.32 * s, iris, 'slit');
    } else {
      fillGrad(ctx, cx - 3.2 * s, headY - 3.6 * s, cx + 3.2 * s, headY + 0.2 * s, t.accent, t.mid, t.dark);
      fillRound(ctx, cx - 3.05 * s, headY - 0.95 * s, 6.1 * s, 0.85 * s, 0.2 * s, ctx.fillStyle, INK_WIDTH);
      if (kind === 'crown') {
        for (const dx of [-2.25, -1.1, 0, 1.1, 2.25]) {
          poly(ctx, [
            [cx + dx * s - 0.38 * s, headY - 0.9 * s],
            [cx + dx * s, headY - 3.35 * s - (Math.abs(dx) < 0.1 ? 0.65 * s : 0)],
            [cx + dx * s + 0.38 * s, headY - 0.9 * s],
          ], t.accent, DETAIL_WIDTH);
        }
      } else {
        for (const dx of [-1.65, 0, 1.65]) {
          poly(ctx, [
            [cx + dx * s - 0.22 * s, headY - 0.9 * s],
            [cx + dx * s, headY - 2.25 * s],
            [cx + dx * s + 0.22 * s, headY - 0.9 * s],
          ], t.accent, DETAIL_WIDTH);
        }
        if (t.glow) {
          ctx.fillStyle = t.glow;
          ctx.beginPath();
          ctx.arc(cx, headY - 1.3 * s, 0.36 * s, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      drawEye(ctx, cx - 0.65 * s, headY + 0.15 * s, 0.34 * s, iris, 'slit');
      drawEye(ctx, cx + 0.65 * s, headY + 0.15 * s, 0.34 * s, iris, 'slit');
    }
  } else {
    // Fallback open helm
    fillGrad(ctx, cx - 2.8 * s, headY - 3 * s, cx + 2.8 * s, chinY + 0.3 * s, t.hi, t.mid, t.dark);
    fillRound(ctx, cx - 2.5 * s, headY - 2.3 * s, 5.0 * s, 2.9 * s, 0.5 * s, ctx.fillStyle, INK_WIDTH);
    if (dir !== 'side') {
      drawEye(ctx, cx - 0.65 * s, headY + 0.05 * s, 0.32 * s, iris, 'slit');
      drawEye(ctx, cx + 0.65 * s, headY + 0.05 * s, 0.32 * s, iris, 'slit');
    } else {
      drawEye(ctx, cx - 1.4 * s, headY + 0.05 * s, 0.3 * s, iris, 'slit');
    }
  }

  if (damaged) {
    if (dir === 'side') {
      crack(ctx, [[cx - 1.0 * s, headY - 1.8 * s], [cx - 0.4 * s, headY - 0.6 * s], [cx - 0.9 * s, headY + 0.3 * s]]);
    } else {
      crack(ctx, [[cx + 0.4 * s, headY - 2.2 * s], [cx + 1.0 * s, headY - 0.8 * s], [cx + 0.5 * s, headY + 0.2 * s]]);
    }
  }
}

export function drawArmorPiece(ctx, setId, slot, dir, frame, damaged, ox = 0, oy = 0) {
  if (slot === 'boots') return drawArmorBoots(ctx, setId, dir, frame, damaged, ox, oy);
  if (slot === 'vest') return drawArmorVest(ctx, setId, dir, frame, damaged, ox, oy);
  if (slot === 'helmet') return drawArmorHelmet(ctx, setId, dir, frame, damaged, ox, oy);
}

/**
 * Armor layers on the downed (horizontal) body.
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ helmetSet?: string|null, vestSet?: string|null, bootsSet?: string|null, helmetDmg?: boolean, vestDmg?: boolean, bootsDmg?: boolean }} look
 */
export function drawArmorLayersDowned(ctx, look, ox = 0, oy = 0) {
  const s = ART_SCALE;
  const L = look || {};
  // Body ellipse center ~ (ox+8s, oy+10.5s); head at left
  if (L.bootsSet) {
    const t = tones(pal(L.bootsSet), !!L.bootsDmg);
    drawBoot(ctx, ox + 12.5 * s, oy + 9.5 * s, 2.2 * s, 2.0 * s, t.mid);
    drawBoot(ctx, ox + 12.5 * s, oy + 11.2 * s, 2.2 * s, 2.0 * s, t.dark);
    if (L.bootsDmg) crack(ctx, [[ox + 13 * s, oy + 10 * s], [ox + 13.8 * s, oy + 10.6 * s], [ox + 13.2 * s, oy + 11.2 * s]]);
  }
  if (L.vestSet) {
    const t = tones(pal(L.vestSet), !!L.vestDmg);
    fillGrad(ctx, ox + 5 * s, oy + 8 * s, ox + 13 * s, oy + 13 * s, t.hi, t.mid, t.dark);
    ctx.beginPath();
    ctx.ellipse(ox + 9 * s, oy + 10.4 * s, 4.2 * s, 2.4 * s, -0.12, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, INK_WIDTH);
    if (L.vestDmg) crack(ctx, [[ox + 7 * s, oy + 9.2 * s], [ox + 8.5 * s, oy + 10.5 * s], [ox + 7.2 * s, oy + 11.8 * s]]);
  }
  if (L.helmetSet) {
    const t = tones(pal(L.helmetSet), !!L.helmetDmg);
    fillGrad(ctx, ox + 2 * s, oy + 5.5 * s, ox + 8 * s, oy + 10 * s, t.hi, t.mid, t.dark);
    fillRound(ctx, ox + 2.4 * s, oy + 5.6 * s, 5.0 * s, 2.8 * s, 0.5 * s, ctx.fillStyle, INK_WIDTH);
    if (L.helmetDmg) crack(ctx, [[ox + 4 * s, oy + 6.2 * s], [ox + 5.2 * s, oy + 7.2 * s], [ox + 4.4 * s, oy + 8.0 * s]]);
  }
}

// Register for portrait lazy access without circular imports.
/** @type {any} */
(globalThis).__scormaArmorLayers = {
  drawArmorBoots, drawArmorVest, drawArmorHelmet, drawArmorPiece, drawArmorLayersDowned, ARMOR_SET_IDS,
};

export const ARMOR_LAYER_DRAWERS = {};
