// @ts-check
/**
 * Pixel-art layered armor: 17 sets × helmet/vest/boots, aligned to original 16×16 player.
 * Damaged pieces use duller colors + crack pixels. Side faces LEFT.
 */
import { ART_SCALE } from '../../config.js';
import { fillPx, px, dullHex, paint, normalizeRows } from './paint.js';

export const ARMOR_SET_IDS = [
  'scrap', 'ironclad', 'pathfinder', 'scavenger', 'ravager', 'arcanist',
  'fieldmedic', 'shadowstep', 'juggernaut', 'bloodforged', 'nightblade',
  'lifebinder', 'deadeye', 'artificer', 'titan', 'archmage', 'phaseweave',
];

/** @typedef {{ hi: string, mid: string, dark: string, accent: string, glow?: string, helm: string, vest: string, boots: string }} SetPal */

/** @type {Record<string, SetPal>} */
const PAL = {
  scrap: { hi: '#8a6a48', mid: '#5a4830', dark: '#2a2010', accent: '#6a5040', helm: 'bucket', vest: 'scrap', boots: 'wrap' },
  ironclad: { hi: '#c0c4c8', mid: '#6a7078', dark: '#2a3038', accent: '#c9a04a', helm: 'kettle', vest: 'plate', boots: 'greave' },
  pathfinder: { hi: '#6a8a48', mid: '#3a5a30', dark: '#1a2810', accent: '#8a5a30', helm: 'hood', vest: 'jerkin', boots: 'soft' },
  scavenger: { hi: '#a08858', mid: '#6a5840', dark: '#3a3020', accent: '#c9a04a', helm: 'goggles', vest: 'harness', boots: 'work' },
  ravager: { hi: '#8a5040', mid: '#4a2818', dark: '#1a1008', accent: '#e6e4dc', helm: 'horns', vest: 'straps', boots: 'greave' },
  arcanist: { hi: '#4a68a0', mid: '#2a3868', dark: '#101828', accent: '#5ab0d8', helm: 'hood', vest: 'robe', boots: 'wrap' },
  fieldmedic: { hi: '#d0c8b8', mid: '#a09888', dark: '#585048', accent: '#a82830', helm: 'cap', vest: 'medic', boots: 'canvas' },
  shadowstep: { hi: '#4a3060', mid: '#241838', dark: '#0c0814', accent: '#5ab0d8', helm: 'hood', vest: 'wrap', boots: 'soft' },
  juggernaut: { hi: '#6a7078', mid: '#3a4048', dark: '#14181c', accent: '#e03b3b', helm: 'great', vest: 'heavy', boots: 'sabaton' },
  bloodforged: { hi: '#a83840', mid: '#681018', dark: '#280808', accent: '#e05050', glow: '#e05050', helm: 'horns', vest: 'cuirass', boots: 'greave' },
  nightblade: { hi: '#3a3840', mid: '#1a181c', dark: '#08080c', accent: '#40c8d8', helm: 'hood', vest: 'fitted', boots: 'soft' },
  lifebinder: { hi: '#e8d8b0', mid: '#c8b890', dark: '#685840', accent: '#3a8a48', glow: '#50b860', helm: 'circlet', vest: 'vestments', boots: 'wrap' },
  deadeye: { hi: '#8a6840', mid: '#4a3820', dark: '#201808', accent: '#c9a04a', helm: 'visor', vest: 'coat', boots: 'riding' },
  artificer: { hi: '#c9a04a', mid: '#8a6830', dark: '#3a2810', accent: '#40c8d8', glow: '#40c8d8', helm: 'headset', vest: 'rig', boots: 'work' },
  titan: { hi: '#e0c050', mid: '#a88828', dark: '#483810', accent: '#ffd35a', helm: 'crest', vest: 'goldplate', boots: 'greave' },
  archmage: { hi: '#8a60b0', mid: '#4a2870', dark: '#180828', accent: '#ffd35a', glow: '#a070d0', helm: 'crown', vest: 'robe', boots: 'trim' },
  phaseweave: { hi: '#40b8b0', mid: '#287878', dark: '#103030', accent: '#70f0e8', glow: '#70f0e8', helm: 'hood', vest: 'weave', boots: 'glow' },
};

function pal(setId) {
  return PAL[setId] || PAL.scrap;
}

function tones(p, damaged) {
  if (!damaged) return { hi: p.hi, mid: p.mid, dark: p.dark, accent: p.accent, glow: p.glow };
  return {
    hi: dullHex(p.hi, 0.4),
    mid: dullHex(p.mid, 0.5),
    dark: dullHex(p.dark, 0.35),
    accent: dullHex(p.accent, 0.55),
    glow: p.glow ? dullHex(p.glow, 0.6) : undefined,
  };
}

const OUT = '#0e0c10';

/** @param {number} frame */
function bobY(frame) {
  return frame ? -1 : 0;
}

function crack(ctx, pts, ox, oy) {
  for (const [x, y] of pts) px(ctx, x, y, OUT, ox, oy);
}

// ─── Boots ───────────────────────────────────────────────────────────

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} setId
 * @param {'down'|'up'|'side'} dir
 * @param {number} frame
 * @param {boolean} damaged
 * @param {number} [ox]
 * @param {number} [oy]
 */
export function drawArmorBoots(ctx, setId, dir, frame, damaged, ox = 0, oy = 0) {
  if (!setId) return;
  const t = tones(pal(setId), damaged);
  const by = bobY(frame);
  const kind = pal(setId).boots;
  const paintBoot = (x, y, w = 3, h = 3) => {
    fillPx(ctx, x, y + by, w, h, t.dark, ox, oy);
    fillPx(ctx, x, y + by, w, 1, t.hi, ox, oy);
    fillPx(ctx, x + 1, y + 1 + by, Math.max(1, w - 2), 1, t.mid, ox, oy);
    if (kind === 'sabaton') px(ctx, x + 1, y - 1 + by, t.hi, ox, oy);
    if (kind === 'riding' || kind === 'work') fillPx(ctx, x, y + 1 + by, w, 1, t.accent, ox, oy);
    if (kind === 'glow' && t.glow) fillPx(ctx, x, y + 2 + by, w, 1, t.glow, ox, oy);
    if (kind === 'trim') fillPx(ctx, x, y + by, w, 1, t.accent, ox, oy);
    // outline
    fillPx(ctx, x, y + h + by, w, 1, OUT, ox, oy);
  };
  if (dir === 'side') {
    paintBoot(5, 13, 3, 2);
    paintBoot(8, 13, 3, 2);
  } else {
    const spread = frame ? 1 : 0;
    paintBoot(5 - spread, 13, 3, 2);
    paintBoot(8 + spread, 13, 3, 2);
  }
  if (damaged) {
    if (dir === 'side') crack(ctx, [[6, 14], [7, 14]], ox, oy);
    else crack(ctx, [[6, 14], [9, 14]], ox, oy);
  }
}

// ─── Vest ────────────────────────────────────────────────────────────

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} setId
 * @param {'down'|'up'|'side'} dir
 * @param {number} frame
 * @param {boolean} damaged
 * @param {number} [ox]
 * @param {number} [oy]
 */
export function drawArmorVest(ctx, setId, dir, frame, damaged, ox = 0, oy = 0) {
  if (!setId) return;
  const p = pal(setId);
  const t = tones(p, damaged);
  const by = bobY(frame);
  const kind = p.vest;

  if (dir === 'side') {
    fillPx(ctx, 5, 8 + by, 6, 5, t.mid, ox, oy);
    fillPx(ctx, 5, 8 + by, 6, 1, t.hi, ox, oy);
    fillPx(ctx, 5, 12 + by, 6, 1, t.dark, ox, oy);
    // Leading pauldron + sleeve continuous with torso (no black seam).
    fillPx(ctx, 4, 8 + by, 3, 4, t.dark, ox, oy);
    fillPx(ctx, 4, 8 + by, 3, 1, t.hi, ox, oy);
    fillPx(ctx, 3, 10 + by, 2, 3, t.dark, ox, oy);
  } else if (dir === 'up') {
    fillPx(ctx, 4, 8 + by, 8, 5, t.mid, ox, oy);
    fillPx(ctx, 4, 8 + by, 8, 1, t.dark, ox, oy);
    // Pauldrons + sleeves after torso so they stay attached.
    fillPx(ctx, 2, 8 + by, 4, 4, t.dark, ox, oy);
    fillPx(ctx, 10, 8 + by, 4, 4, t.dark, ox, oy);
    fillPx(ctx, 2, 8 + by, 4, 1, t.hi, ox, oy);
    fillPx(ctx, 10, 8 + by, 4, 1, t.hi, ox, oy);
    fillPx(ctx, 2, 11 + by, 2, 2, t.mid, ox, oy);
    fillPx(ctx, 12, 11 + by, 2, 2, t.mid, ox, oy);
  } else {
    // down — continuous plate: torso first, then pauldrons/sleeves on top (no OUT seam).
    fillPx(ctx, 4, 8 + by, 8, 5, t.mid, ox, oy);
    fillPx(ctx, 5, 9 + by, 6, 3, t.dark, ox, oy);
    fillPx(ctx, 6, 9 + by, 4, 2, t.mid, ox, oy);
    // Pauldrons overlap torso by 2px; sleeves run down to the hands.
    fillPx(ctx, 2, 8 + by, 4, 3, t.dark, ox, oy);
    fillPx(ctx, 10, 8 + by, 4, 3, t.dark, ox, oy);
    fillPx(ctx, 2, 8 + by, 4, 1, t.hi, ox, oy);
    fillPx(ctx, 10, 8 + by, 4, 1, t.hi, ox, oy);
    fillPx(ctx, 2, 10 + by, 3, 3, t.dark, ox, oy);
    fillPx(ctx, 11, 10 + by, 3, 3, t.dark, ox, oy);
    // Bridge pixels in torso mid so dark pauldrons never read as floating.
    fillPx(ctx, 4, 9 + by, 1, 2, t.dark, ox, oy);
    fillPx(ctx, 11, 9 + by, 1, 2, t.dark, ox, oy);
    fillPx(ctx, 4, 8 + by, 8, 1, t.hi, ox, oy);
  }

  // Kind accents
  if (kind === 'medic') {
    const cx = dir === 'side' ? 7 : 7;
    fillPx(ctx, cx, 9 + by, 2, 2, t.accent, ox, oy);
  } else if (kind === 'robe' || kind === 'vestments' || kind === 'weave') {
    if (dir !== 'side') {
      fillPx(ctx, 7, 9 + by, 2, 3, t.accent, ox, oy);
    }
  } else if (kind === 'straps' || kind === 'harness' || kind === 'rig') {
    if (dir === 'down') {
      fillPx(ctx, 5, 9 + by, 1, 3, t.accent, ox, oy);
      fillPx(ctx, 10, 9 + by, 1, 3, t.accent, ox, oy);
    }
  } else if (kind === 'heavy' || kind === 'goldplate' || kind === 'cuirass' || kind === 'plate') {
    if (dir === 'down') {
      fillPx(ctx, 6, 9 + by, 4, 1, t.hi, ox, oy);
      fillPx(ctx, 6, 11 + by, 4, 1, t.dark, ox, oy);
    }
  } else if (kind === 'fitted' || kind === 'coat' || kind === 'wrap') {
    if (dir === 'down') fillPx(ctx, 5, 10 + by, 6, 1, t.accent, ox, oy);
  }

  if (t.glow && (kind === 'weave' || kind === 'cuirass')) {
    px(ctx, 7, 10 + by, t.glow, ox, oy);
    px(ctx, 8, 10 + by, t.glow, ox, oy);
  }

  if (damaged) {
    if (dir === 'side') crack(ctx, [[6, 10], [7, 11], [6, 12]], ox, oy);
    else crack(ctx, [[6, 10], [7, 11], [8, 10], [9, 12]], ox, oy);
  }
}

// ─── Helmet ──────────────────────────────────────────────────────────

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} setId
 * @param {'down'|'up'|'side'} dir
 * @param {number} frame
 * @param {boolean} damaged
 * @param {number} [ox]
 * @param {number} [oy]
 */
export function drawArmorHelmet(ctx, setId, dir, frame, damaged, ox = 0, oy = 0) {
  if (!setId) return;
  const p = pal(setId);
  const t = tones(p, damaged);
  const by = bobY(frame);
  const kind = p.helm;

  // Keep face (rows 4–7 center) visible on down/side.
  if (dir === 'up') {
    // Back of head — full coverage ok
    fillPx(ctx, 5, 1 + by, 6, 6, t.mid, ox, oy);
    fillPx(ctx, 5, 1 + by, 6, 1, t.hi, ox, oy);
    fillPx(ctx, 4, 2 + by, 8, 5, t.dark, ox, oy);
  } else if (dir === 'side') {
    fillPx(ctx, 5, 1 + by, 6, 3, t.mid, ox, oy);
    fillPx(ctx, 5, 1 + by, 6, 1, t.hi, ox, oy);
    // cheek / brow — leave face (skin) at left of head
    fillPx(ctx, 8, 4 + by, 3, 3, t.dark, ox, oy);
    if (kind === 'visor' || kind === 'goggles' || kind === 'headset') {
      fillPx(ctx, 5, 4 + by, 3, 2, t.accent, ox, oy);
    }
    if (kind === 'horns') {
      px(ctx, 10, 0 + by, t.hi, ox, oy);
      px(ctx, 11, 1 + by, t.mid, ox, oy);
    }
    if (kind === 'crown' || kind === 'crest' || kind === 'circlet') {
      // Spikes rise from the helm band — no floating gap above hair.
      fillPx(ctx, 5, 1 + by, 6, 1, t.accent, ox, oy);
      px(ctx, 7, 0 + by, t.accent, ox, oy);
      px(ctx, 7, 1 + by, t.hi, ox, oy);
    }
    if (kind === 'great' || kind === 'kettle' || kind === 'bucket') {
      fillPx(ctx, 4, 2 + by, 8, 2, t.dark, ox, oy);
    }
  } else {
    // down — cover hair fully, leave face window
    fillPx(ctx, 4, 1 + by, 8, 3, t.mid, ox, oy);
    fillPx(ctx, 5, 1 + by, 6, 1, t.hi, ox, oy);
    fillPx(ctx, 4, 2 + by, 8, 2, t.dark, ox, oy);
    // brow ridge above eyes (face rows 4–7 stay open)
    fillPx(ctx, 5, 3 + by, 6, 1, t.dark, ox, oy);
    if (kind === 'hood') {
      fillPx(ctx, 3, 2 + by, 2, 4, t.dark, ox, oy);
      fillPx(ctx, 11, 2 + by, 2, 4, t.dark, ox, oy);
      fillPx(ctx, 4, 1 + by, 8, 1, t.mid, ox, oy);
    }
    if (kind === 'horns') {
      px(ctx, 3, 1 + by, t.hi, ox, oy);
      px(ctx, 2, 2 + by, t.mid, ox, oy);
      px(ctx, 12, 1 + by, t.hi, ox, oy);
      px(ctx, 13, 2 + by, t.mid, ox, oy);
    }
    if (kind === 'great' || kind === 'kettle' || kind === 'bucket') {
      fillPx(ctx, 4, 1 + by, 8, 1, OUT, ox, oy);
      fillPx(ctx, 3, 3 + by, 2, 2, t.mid, ox, oy);
      fillPx(ctx, 11, 3 + by, 2, 2, t.mid, ox, oy);
    }
    if (kind === 'visor' || kind === 'goggles' || kind === 'headset') {
      fillPx(ctx, 5, 4 + by, 6, 1, t.accent, ox, oy);
      if (kind === 'goggles') {
        px(ctx, 5, 4 + by, '#7fd0ff', ox, oy);
        px(ctx, 10, 4 + by, '#7fd0ff', ox, oy);
      }
    }
    if (kind === 'crown' || kind === 'crest' || kind === 'circlet' || kind === 'cap') {
      // Cover hair top with helm, then seat a visible accent band (not black).
      fillPx(ctx, 4, 1 + by, 8, 2, t.mid, ox, oy);
      fillPx(ctx, 5, 1 + by, 6, 1, t.accent, ox, oy);
      if (kind === 'crown' || kind === 'crest') {
        for (const x of [5, 7, 9]) {
          px(ctx, x, 0 + by, t.accent, ox, oy);
          px(ctx, x, 1 + by, t.accent, ox, oy);
        }
        px(ctx, 7, 0 + by, t.hi, ox, oy);
      }
    }
    if (kind === 'headset') {
      fillPx(ctx, 3, 3 + by, 2, 3, t.mid, ox, oy);
      fillPx(ctx, 11, 3 + by, 2, 3, t.mid, ox, oy);
      if (t.glow) px(ctx, 3, 4 + by, t.glow, ox, oy);
    }
  }

  if (damaged) {
    if (dir === 'side') crack(ctx, [[7, 2], [8, 3]], ox, oy);
    else crack(ctx, [[6, 2], [7, 3], [9, 2]], ox, oy);
  }
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ helmetSet?: string|null, vestSet?: string|null, bootsSet?: string|null, helmetDmg?: boolean, vestDmg?: boolean, bootsDmg?: boolean }} layers
 * @param {number} [ox]
 * @param {number} [oy]
 */
export function drawArmorLayersDowned(ctx, layers, ox = 0, oy = 0) {
  if (layers.bootsSet) {
    const t = tones(pal(layers.bootsSet), !!layers.bootsDmg);
    fillPx(ctx, 10, 9, 4, 2, t.mid, ox, oy);
    fillPx(ctx, 10, 9, 4, 1, t.hi, ox, oy);
    if (layers.bootsDmg) crack(ctx, [[11, 10]], ox, oy);
  }
  if (layers.vestSet) {
    const t = tones(pal(layers.vestSet), !!layers.vestDmg);
    fillPx(ctx, 6, 6, 5, 4, t.mid, ox, oy);
    fillPx(ctx, 6, 6, 5, 1, t.hi, ox, oy);
    if (layers.vestDmg) crack(ctx, [[7, 8], [8, 9]], ox, oy);
  }
  if (layers.helmetSet) {
    const t = tones(pal(layers.helmetSet), !!layers.helmetDmg);
    // Overlap the head↔torso join so the helm doesn't float off the downed body.
    fillPx(ctx, 2, 6, 5, 3, t.mid, ox, oy);
    fillPx(ctx, 2, 6, 5, 1, t.hi, ox, oy);
    fillPx(ctx, 5, 7, 1, 2, t.dark, ox, oy);
    if (layers.helmetDmg) crack(ctx, [[3, 7]], ox, oy);
  }
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} setId
 * @param {'helmet'|'vest'|'boots'} slot
 * @param {'down'|'up'|'side'} dir
 * @param {number} frame
 * @param {boolean} damaged
 * @param {number} [ox]
 * @param {number} [oy]
 */
export function drawArmorPiece(ctx, setId, slot, dir, frame, damaged, ox = 0, oy = 0) {
  if (slot === 'boots') drawArmorBoots(ctx, setId, dir, frame, damaged, ox, oy);
  else if (slot === 'vest') drawArmorVest(ctx, setId, dir, frame, damaged, ox, oy);
  else if (slot === 'helmet') drawArmorHelmet(ctx, setId, dir, frame, damaged, ox, oy);
}

// Split enemy armor layers — paint dark overlays matching original combined sprites.
// Used by tests / board; bake path uses monolithic sprites from sprites.js.

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} [ox]
 * @param {number} [oy]
 */
export function drawSkeletonArcherArmor(ctx, ox = 0, oy = 0) {
  // Cloak — dark plum over skeleton
  paint(ctx, normalizeRows([
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '.....088880.....',
    '..0a.08888800...',
    '..0a08808880a0..',
    '..0a08888880a0..',
    '..0a.0888800....',
    '................',
    '................',
    '................',
  ]), ox, oy);
}

export function drawCultGunnerArmor(ctx, ox = 0, oy = 0) {
  paint(ctx, normalizeRows([
    '................',
    '................',
    '................',
    '...0888888880...',
    '...0888888880...',
    '................',
    '................',
    '................',
    '...008888800....',
    '..0h0888888000..',
    '..0h0808880.h0..',
    '..0h0888880.h0..',
    '................',
    '................',
    '................',
    '................',
  ]), ox, oy);
}

export function drawCultCasterArmor(ctx, ox = 0, oy = 0) {
  drawCultGunnerArmor(ctx, ox, oy);
}

export function drawDreadKnightArmor(ctx, ox = 0, oy = 0) {
  // Steel plate accents on dread knight silhouette (partial overlay)
  const rows = [
    '...00..........00...',
    '..0ww0........0ww0..',
    '...0w0........0w0...',
    '....................',
    '....................',
    '....................',
    '....................',
    '..0000........0000..',
    '.0vvv0........0vvv0.',
    '.0vuv0........0vuv0.',
    '.0vvv0........0vvv0.',
    '.0w0v0........0v0w0.',
    '.0w0............00..',
    '.0w0................',
    '.0w0................',
    '.0w0................',
    '.00.................',
    '....................',
    '....................',
    '....................',
  ];
  paint(ctx, normalizeRows(rows), ox, oy);
}

export function drawTombLichArmor(ctx, ox = 0, oy = 0) {
  // Crown / robes accents — leave face clear (no fill on eye row center)
  paint(ctx, normalizeRows([
    '................',
    '....0mmmmmm0....',
    '...0m......m0...',
    '................',
    '................',
    '................',
    '................',
    '................',
    '...0oooooooo0...',
    '..0oooooooooo0..',
    '..0oo......oo0..',
    '..0oooooooooo0..',
    '...0oooooooo0...',
    '................',
    '................',
    '................',
  ]), ox, oy);
}
