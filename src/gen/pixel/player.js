// @ts-check
/**
 * Pixel player: original 16×16 sprites with outfit remapping.
 * Side faces LEFT; Avatar flipX when aiming right.
 */
import { ART_SCALE } from '../../config.js';
import * as S from '../sprites.js';
import { paint, normalizeRows, walkFrameRows, fillPx, px } from './paint.js';

export { walkFrameRows };

/** Armorless base clothes (matches original blue shirt / dark pants palette). */
export const BASE_CLOTHES = {
  shirt: '#2b3f5c', // palette d
  shirtHi: '#3f6fa8', // e
  pants: '#5a3a24', // a
  shoes: '#5a3a24',
  hair: '#5a3a24',
};

/**
 * Outfit cosmetics: char→hex remap for paint() plus tunic fields for callers/tests.
 * @param {string} outfitId
 * @returns {{ tunic: string, tunicHi?: string, remap: Record<string, string>|null }}
 */
export function clothesForOutfit(outfitId) {
  if (!outfitId || outfitId === 'outfit_none') {
    return { tunic: BASE_CLOTHES.shirt, tunicHi: BASE_CLOTHES.shirtHi, remap: null };
  }
  if (outfitId === 'outfit_foundry') {
    return {
      tunic: '#7c5a3c',
      tunicHi: '#c9a26a',
      remap: { d: '#7c5a3c', e: '#c9a26a', c: '#8c6239' },
    };
  }
  if (outfitId === 'outfit_void') {
    return {
      tunic: '#3e2a4a',
      tunicHi: '#6b4a7a',
      remap: { d: '#3e2a4a', e: '#6b4a7a', c: '#8f3fb0', a: '#2a2622' },
    };
  }
  return { tunic: BASE_CLOTHES.shirt, tunicHi: BASE_CLOTHES.shirtHi, remap: null };
}

/**
 * Draw original player sprite at ART_SCALE into ctx.
 * @param {CanvasRenderingContext2D} ctx
 * @param {'down'|'up'|'side'} dir
 * @param {number} [frame]
 * @param {number} [ox]
 * @param {number} [oy]
 * @param {Record<string, string>|{ remap?: Record<string, string>|null }|null} [clothes]
 */
export function drawPlayer(ctx, dir, frame = 0, ox = 0, oy = 0, clothes = null) {
  let rows = normalizeRows(S.PLAYER[dir] || S.PLAYER.down);
  if (frame) rows = walkFrameRows(rows);
  paint(ctx, rows, ox, oy, ART_SCALE, clothesRemap(clothes));
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} [ox]
 * @param {number} [oy]
 * @param {Record<string, string>|{ remap?: Record<string, string>|null }|null} [clothes]
 */
export function drawPlayerDowned(ctx, ox = 0, oy = 0, clothes = null) {
  paint(ctx, normalizeRows(S.PLAYER_DOWNED), ox, oy, ART_SCALE, clothesRemap(clothes));
}

/**
 * @param {any} clothes
 * @returns {Record<string, string>|null}
 */
function clothesRemap(clothes) {
  if (!clothes || typeof clothes !== 'object') return null;
  if (clothes.remap && typeof clothes.remap === 'object') return clothes.remap;
  if (clothes.remap === null) return null;
  if (clothes.tunic && !clothes.d) return clothes.remap ?? null;
  // Direct char→hex map (no tunic helper fields)
  if (clothes.d || clothes.e || clothes.a) return clothes;
  return clothes.remap ?? null;
}

/**
 * Pixel cosmetic hat seated on the skull (band at bottom of bake).
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} hatId
 * @param {number} [ox]
 * @param {number} [oy]
 * @param {number} [boxW]
 * @param {number} [boxH]
 */
export function drawCosmeticHat(ctx, hatId, ox = 0, oy = 0, boxW = 16 * ART_SCALE, boxH = 0) {
  const s = ART_SCALE;
  const isCrown = hatId?.includes('archon');
  // Band sits on the last row — no empty bottom padding (that caused floating crowns).
  if (isCrown) {
    // Bottom rows are bright brass that overlaps hair. Do not end on dark brown
    // (`a`) — on black backgrounds that band vanishes and the crown looks floating.
    const rows = [
      '......n.......',
      '.....mnm......',
      '....mnmnm.....',
      '...mmnmmmm....',
      '..mmmmmmmmm...',
      '..mmmmmmmmm...',
      '...mmmmmmm....',
      '...mcccccm....',
      '...ccccccc....',
      '...bccbccb....',
    ];
    const h = boxH || rows.length * s;
    const scaleY = h / (rows.length * s);
    const scaleX = boxW / (16 * s);
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(scaleX, scaleY);
    paint(ctx, normalizeRows(rows, 16, rows.length), 0, 0, s);
    ctx.restore();
    return;
  }
  // Scout cap — tan brim is the seating band (visible on dark backgrounds).
  const rows = [
    '....0aaaaaa0....',
    '...0aaaaaaaa0...',
    '..0aabbbbbaa0...',
    '..0aaaaaaaaa0...',
    '..0aaaaaaaaa0...',
    '.0ccccccccccc0..',
  ];
  const h = boxH || rows.length * s;
  const scaleY = h / (rows.length * s);
  const scaleX = boxW / (16 * s);
  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(scaleX, scaleY);
  paint(ctx, normalizeRows(rows, 16, rows.length), 0, 0, s);
  ctx.restore();
}

/**
 * Bake a standalone cosmetic preview texture (editor / stash chips).
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} key
 * @param {number} [ox]
 * @param {number} [oy]
 * @param {number} [w]
 * @param {number} [h]
 */
export function drawCosmeticTexture(ctx, key, ox = 0, oy = 0, w = 16 * ART_SCALE, h = 16 * ART_SCALE) {
  if (key === 'cosmetic_hat_scout') {
    drawCosmeticHat(ctx, 'hat_scout', ox, oy, w, h);
    return;
  }
  if (key === 'cosmetic_hat_archon_crown') {
    drawCosmeticHat(ctx, 'hat_archon_crown', ox, oy, w, h);
    return;
  }
  if (key === 'cosmetic_aura_ember') {
    drawAura(ctx, 'ember', ox, oy, w, h);
    return;
  }
  if (key === 'cosmetic_aura_rift_wide') {
    drawAura(ctx, 'rift', ox, oy, w, h);
    return;
  }
  if (key === 'cosmetic_outfit_foundry') {
    drawPlayer(ctx, 'down', 0, ox, oy, clothesForOutfit('outfit_foundry'));
    return;
  }
  if (key === 'cosmetic_outfit_void') {
    drawPlayer(ctx, 'down', 0, ox, oy, clothesForOutfit('outfit_void'));
    return;
  }
  if (key === 'cosmetic_weaponSkin_gold') {
    // Gold pistol preview
    paint(ctx, normalizeRows([
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '..0000000.......',
      '..0mmmmmm0......',
      '..00m0m000......',
      '....000.........',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ]), ox, oy, ART_SCALE);
    return;
  }
  if (key === 'cosmetic_weaponSkin_void') {
    paint(ctx, normalizeRows([
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '..0000000.......',
      '..0oooooo0......',
      '..00o0o000......',
      '....000.........',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ]), ox, oy, ART_SCALE);
  }
}

/**
 * Soft pixel ring aura.
 * @param {CanvasRenderingContext2D} ctx
 * @param {'ember'|'rift'} kind
 * @param {number} ox
 * @param {number} oy
 * @param {number} w
 * @param {number} h
 */
export function drawAura(ctx, kind, ox, oy, w, h) {
  const cols = kind === 'ember'
    ? ['#ff8c5a', '#ffd35a', '#e03b3b']
    : ['#8f3fb0', '#7fe3d8', '#c98cff'];
  const cx = ox + w / 2;
  const cy = oy + h / 2;
  const rMax = Math.min(w, h) / 2 - ART_SCALE;
  // Stepped rings (no smooth gradient — pixel dither bands)
  for (let ring = 0; ring < 4; ring++) {
    const r = rMax - ring * ART_SCALE * 1.2;
    if (r < ART_SCALE) break;
    ctx.fillStyle = cols[ring % cols.length];
    ctx.globalAlpha = 0.35 - ring * 0.06;
    // Approximate circle with pixel blocks
    const steps = Math.max(16, Math.floor((2 * Math.PI * r) / ART_SCALE));
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const x = Math.round((cx + Math.cos(a) * r) / ART_SCALE) * ART_SCALE;
      const y = Math.round((cy + Math.sin(a) * r) / ART_SCALE) * ART_SCALE;
      ctx.fillRect(x, y, ART_SCALE, ART_SCALE);
    }
  }
  ctx.globalAlpha = 1;
}

/**
 * DOM / lobby portrait from pixel look.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} size
 * @param {object} opts cosmetics + optional look fields
 * @param {(ctx: CanvasRenderingContext2D, look: any, pose: string, frame: number) => void} [drawLook]
 */
export function drawPlayerPortrait(ctx, size, opts = {}, drawLook = null) {
  if (typeof ctx.clearRect === 'function') ctx.clearRect(0, 0, size, size);
  const scale = size / (16 * ART_SCALE);
  ctx.save();
  ctx.scale(scale, scale);
  if (drawLook) {
    drawLook(ctx, opts, 'down', 0);
  } else {
    drawPlayer(ctx, 'down', 0, 0, 0, clothesForOutfit(opts.outfit || 'outfit_none'));
  }
  if (opts.hat && opts.hat !== 'hat_none') {
    const s = ART_SCALE;
    const isCrown = String(opts.hat).includes('archon');
    const boxW = 16 * s;
    const boxH = isCrown ? 10 * s : 6 * s;
    // Band bottom overlaps into hair (rows 3–4); was 3*s and still read as floating.
    const seatY = isCrown ? 5 * s : 3 * s;
    drawCosmeticHat(ctx, opts.hat, 0, seatY - boxH, boxW, boxH);
  }
  ctx.restore();
}

// silence unused in some builds
void fillPx;
void px;
