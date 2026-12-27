// @ts-check
/**
 * Layered player look compositor (pixel art).
 * Bake base + armor into one cached texture per look / direction / frame so
 * Avatar still draws a single body sprite (60 fps on school laptops).
 */
import { ART_SCALE } from '../config.js';
import { registerArtTexture } from './artScale.js';
import {
  drawPlayer, drawPlayerDowned, clothesForOutfit, drawCosmeticHat, drawAura, drawCosmeticTexture,
} from './pixel/player.js';
import { drawArmorBoots, drawArmorVest, drawArmorHelmet, drawArmorLayersDowned } from './pixel/armorLayers.js';
import { pieceById, isArmorBroken } from '../data/armor.js';
import { sanitizeCosmetics, getCosmetic, DEFAULT_COSMETICS } from '../data/cosmetics.js';

const PORTRAIT_PAD_TOP_ROWS = 5;
const PORTRAIT_BODY_ROWS = 16;
const PORTRAIT_PAD_BOTTOM_ROWS = 2;

const MAX_CACHE = 48;
/** @type {Map<string, { keys: string[], lastUsed: number }>} */
const cache = new Map();
let lookSeq = 0;

/**
 * @typedef {object} PlayerLook
 * @property {string|null} helmetSet
 * @property {string|null} vestSet
 * @property {string|null} bootsSet
 * @property {boolean} helmetDmg
 * @property {boolean} vestDmg
 * @property {boolean} bootsDmg
 * @property {string} outfit
 * @property {string} hat
 * @property {boolean} hideHelmet  true when a cosmetic hat is equipped
 */

/** @returns {PlayerLook} */
export function emptyLook() {
  return {
    helmetSet: null, vestSet: null, bootsSet: null,
    helmetDmg: false, vestDmg: false, bootsDmg: false,
    outfit: 'outfit_none', hat: 'hat_none', hideHelmet: false,
  };
}

/**
 * Build a look from equipped armor instances + cosmetics.
 * @param {{ helmet?: any, vest?: any, boots?: any }|null|undefined} eq
 * @param {object|null|undefined} cosmetics
 * @returns {PlayerLook}
 */
export function lookFromEquipment(eq, cosmetics) {
  const cos = sanitizeCosmetics(cosmetics || DEFAULT_COSMETICS);
  const hat = getCosmetic(cos.hat, 'hat');
  const slot = (inst) => {
    if (!inst?.id) return { set: null, dmg: false };
    const def = pieceById(inst.id);
    if (!def) return { set: null, dmg: false };
    const armorDef = { ...def, type: 'armor' };
    return { set: def.set || null, dmg: isArmorBroken(inst, armorDef) };
  };
  const h = slot(eq?.helmet);
  const v = slot(eq?.vest);
  const b = slot(eq?.boots);
  return {
    helmetSet: h.set,
    vestSet: v.set,
    bootsSet: b.set,
    helmetDmg: h.dmg,
    vestDmg: v.dmg,
    bootsDmg: b.dmg,
    outfit: cos.outfit || 'outfit_none',
    hat: cos.hat || 'hat_none',
    hideHelmet: !hat.none,
  };
}

/**
 * Build a look from network / lobby appearance fields.
 * @param {{ ih?: string|null, iv?: string|null, ib?: string|null, dh?: number, dv?: number, db?: number, cos?: object }|null|undefined} m
 */
export function lookFromNet(m) {
  const cos = sanitizeCosmetics(m?.cos || DEFAULT_COSMETICS);
  const hat = getCosmetic(cos.hat, 'hat');
  const setOf = (pieceId) => {
    if (!pieceId) return null;
    return pieceById(pieceId)?.set || null;
  };
  return {
    helmetSet: setOf(m?.ih),
    vestSet: setOf(m?.iv),
    bootsSet: setOf(m?.ib),
    helmetDmg: (m?.dh ?? 1) <= 0 && !!m?.ih,
    vestDmg: (m?.dv ?? 1) <= 0 && !!m?.iv,
    bootsDmg: (m?.db ?? 1) <= 0 && !!m?.ib,
    outfit: cos.outfit || 'outfit_none',
    hat: cos.hat || 'hat_none',
    hideHelmet: !hat.none,
  };
}

/** Stable cache key for a look (excludes hat art — hat is a separate Avatar overlay). */
export function lookCacheKey(look) {
  const L = look || emptyLook();
  return [
    L.helmetSet || '-',
    L.vestSet || '-',
    L.bootsSet || '-',
    L.helmetDmg ? 1 : 0,
    L.vestDmg ? 1 : 0,
    L.bootsDmg ? 1 : 0,
    L.outfit || 'outfit_none',
    L.hideHelmet ? 1 : 0,
  ].join('|');
}

/**
 * Composite one frame onto a 16×16 (source) canvas context at ART_SCALE.
 * @param {CanvasRenderingContext2D} ctx
 * @param {PlayerLook} look
 * @param {'down'|'up'|'side'|'downed'} pose
 * @param {number} [frame]
 */
export function drawLookFrame(ctx, look, pose, frame = 0) {
  const L = look || emptyLook();
  const clothes = clothesForOutfit(L.outfit);
  if (pose === 'downed') {
    drawPlayerDowned(ctx, 0, 0, clothes);
    drawArmorLayersDowned(ctx, {
      helmetSet: L.hideHelmet ? null : L.helmetSet,
      vestSet: L.vestSet,
      bootsSet: L.bootsSet,
      helmetDmg: L.helmetDmg,
      vestDmg: L.vestDmg,
      bootsDmg: L.bootsDmg,
    }, 0, 0);
    return;
  }
  /** @type {'down'|'up'|'side'} */
  const dir = pose;
  drawPlayer(ctx, dir, frame, 0, 0, clothes);
  if (L.bootsSet) drawArmorBoots(ctx, L.bootsSet, dir, frame, L.bootsDmg, 0, 0);
  if (L.vestSet) drawArmorVest(ctx, L.vestSet, dir, frame, L.vestDmg, 0, 0);
  if (L.helmetSet && !L.hideHelmet) drawArmorHelmet(ctx, L.helmetSet, dir, frame, L.helmetDmg, 0, 0);
}

/**
 * DOM / Node portrait (lobby). Includes hat when equipped.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} size
 * @param {PlayerLook & { aura?: string, weaponSkin?: string }} look
 */
export function drawLookPortrait(ctx, size, look) {
  if (typeof ctx.clearRect === 'function') ctx.clearRect(0, 0, size, size);
  const s = ART_SCALE;
  const srcW = 16 * s;
  const srcH = (PORTRAIT_PAD_TOP_ROWS + PORTRAIT_BODY_ROWS + PORTRAIT_PAD_BOTTOM_ROWS) * s;
  const scale = size / srcH;
  const offsetX = (size - srcW * scale) / 2;
  const offsetY = 0;
  ctx.save();
  ctx.translate(offsetX, offsetY);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#0f0d12';
  ctx.fillRect(0, 0, srcW, srcH);
  const bodyY = PORTRAIT_PAD_TOP_ROWS * s;
  const auraId = look?.aura;
  if (auraId && auraId !== 'aura_none') {
    const def = getCosmetic(auraId, 'aura');
    const kind = String(auraId).includes('rift') ? 'rift' : 'ember';
    const wide = (def.scale ?? 1) > 1.4;
    const pad = wide ? 4 * s : 2 * s;
    const ah = (PORTRAIT_BODY_ROWS + 4) * s;
    const ay = bodyY - 2 * s;
    drawAura(ctx, kind, -pad, ay, srcW + pad * 2, ah);
  }
  ctx.save();
  ctx.translate(0, bodyY);
  drawLookFrame(ctx, look, 'down', 0);
  const skinId = look?.weaponSkin;
  if (skinId && skinId !== 'weaponSkin_none') {
    drawCosmeticTexture(ctx, `cosmetic_${skinId}`, 5 * s, 10 * s, 7 * s, 4 * s);
  }
  if (look?.hat && look.hat !== 'hat_none') {
    const isCrown = look.hat.includes('archon');
    const boxW = 16 * s;
    const boxH = isCrown ? 10 * s : 6 * s;
    const seatY = isCrown ? 5 * s : 3 * s;
    drawCosmeticHat(ctx, look.hat, 0, seatY - boxH, boxW, boxH);
  }
  ctx.restore();
  ctx.restore();
}

/**
 * Ensure Phaser textures exist for this look. Returns texture key prefix.
 * @param {any} scene
 * @param {PlayerLook} look
 * @returns {string} prefix
 */
export function ensureLookTextures(scene, look) {
  const key = lookCacheKey(look);
  const existing = cache.get(key);
  if (existing) {
    existing.lastUsed = Date.now();
    const prefix = existing.keys[0]?.replace(/_down$/, '') || existing.keys[0];
    if (scene.textures?.exists?.(`${prefix}_down`)) return prefix;
    cache.delete(key);
  }

  lookSeq += 1;
  const prefix = `plook_${lookSeq}`;
  const fw = 16;
  const fh = 16;
  const tw = fw * ART_SCALE;
  const th = fh * ART_SCALE;

  for (const dir of /** @type {const} */ (['down', 'up', 'side'])) {
    const texKey = `${prefix}_${dir}`;
    if (scene.textures.exists(texKey)) scene.textures.remove(texKey);
    const tex = scene.textures.createCanvas(texKey, tw * 2, th);
    const ctx = tex.getContext();
    ctx.clearRect(0, 0, tw * 2, th);
    ctx.save();
    drawLookFrame(ctx, look, dir, 0);
    ctx.restore();
    ctx.save();
    ctx.translate(tw, 0);
    drawLookFrame(ctx, look, dir, 1);
    ctx.restore();
    tex.refresh();
    tex.add(0, 0, 0, 0, tw, th);
    tex.add(1, 0, tw, 0, tw, th);
    registerArtTexture(texKey);
  }

  {
    const texKey = `${prefix}_downed`;
    if (scene.textures.exists(texKey)) scene.textures.remove(texKey);
    const tex = scene.textures.createCanvas(texKey, tw, th);
    const ctx = tex.getContext();
    ctx.clearRect(0, 0, tw, th);
    drawLookFrame(ctx, look, 'downed', 0);
    tex.refresh();
    registerArtTexture(texKey);
  }

  for (const dir of ['down', 'up', 'side']) {
    const animKey = `${prefix}_${dir}_walk`;
    if (scene.anims?.exists?.(animKey)) scene.anims.remove(animKey);
    scene.anims?.create?.({
      key: animKey,
      frames: scene.anims.generateFrameNumbers(`${prefix}_${dir}`, { start: 0, end: 1 }),
      frameRate: 9,
      repeat: -1,
    });
  }

  const keys = [`${prefix}_down`, `${prefix}_up`, `${prefix}_side`, `${prefix}_downed`];
  cache.set(key, { keys, lastUsed: Date.now() });
  trimCache(scene);
  return prefix;
}

/** Pre-warm common looks (armorless + all 17 full intact sets). */
export function prewarmLookTextures(scene) {
  ensureLookTextures(scene, emptyLook());
  const sets = [
    'scrap', 'ironclad', 'pathfinder', 'scavenger', 'ravager', 'arcanist',
    'fieldmedic', 'shadowstep', 'juggernaut', 'bloodforged', 'nightblade',
    'lifebinder', 'deadeye', 'artificer', 'titan', 'archmage', 'phaseweave',
  ];
  for (const set of sets) {
    ensureLookTextures(scene, {
      helmetSet: set, vestSet: set, bootsSet: set,
      helmetDmg: false, vestDmg: false, bootsDmg: false,
      outfit: 'outfit_none', hat: 'hat_none', hideHelmet: false,
    });
  }
}

function trimCache(scene) {
  if (cache.size <= MAX_CACHE) return;
  const entries = [...cache.entries()].sort((a, b) => a[1].lastUsed - b[1].lastUsed);
  while (cache.size > MAX_CACHE - 8 && entries.length) {
    const [k, v] = entries.shift();
    cache.delete(k);
    for (const texKey of v.keys) {
      if (scene.textures?.exists?.(texKey)) {
        try { scene.textures.remove(texKey); } catch (_) { /* ignore */ }
      }
      for (const dir of ['down', 'up', 'side']) {
        const animKey = `${texKey.replace(/_downed$/, '').replace(/_(down|up|side)$/, '')}_${dir}_walk`;
        if (scene.anims?.exists?.(animKey)) {
          try { scene.anims.remove(animKey); } catch (_) { /* ignore */ }
        }
      }
    }
  }
}

/** Clear look cache (tests / scene shutdown). */
export function clearLookCache() {
  cache.clear();
  lookSeq = 0;
}
