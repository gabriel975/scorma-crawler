// @ts-check
/**
 * Texture bake entry — v3.5.0 pixel art restoration.
 * Sprites from sprites.js painted at ART_SCALE (4× blocks). World tiles at 2× detail.
 */
import { TILE, DEBUG, ART_SCALE } from '../config.js';
import { registerArtTexture } from './artScale.js';
import * as S from './sprites.js';
import { Rng } from '../systems/rng.js';
import { BIOME_LIST, BIOMES } from '../data/biomes.js';
import { ITEMS, throwableDefs, throwFlightTexture } from '../data/items.js';
import { heldTextureFor } from '../entities/Avatar.js';
import {
  normalizeRows,
  walkFrameRows,
  paint as paintRows,
  padHeldTo16,
} from './pixel/paint.js';
import { drawCosmeticTexture, drawPlayerPortrait as drawPixelPortrait, clothesForOutfit } from './pixel/player.js';
import { paintBiomeTileset } from './pixel/tiles.js';
import { drawLookFrame, drawLookPortrait, prewarmLookTextures } from './playerLook.js';

function normalize(rows, w, h) {
  return normalizeRows(rows, w, h);
}

/** Nearest-neighbor paint (sprites → ART_SCALE blocks). */
export function paint(ctx, rows, ox = 0, oy = 0, scale = ART_SCALE) {
  paintRows(ctx, rows, ox, oy, scale);
}

export function bakeSprite(scene, key, rows) {
  if (scene.textures.exists(key)) return scene.textures.get(key);
  const n = normalize(rows);
  const fw = n[0].length * ART_SCALE;
  const fh = n.length * ART_SCALE;
  const tex = scene.textures.createCanvas(key, fw, fh);
  paint(tex.getContext(), n, 0, 0, ART_SCALE);
  tex.refresh();
  registerArtTexture(key);
  return tex;
}

export function bakeSheet(scene, key, frames, fw, fh) {
  if (scene.textures.exists(key)) return scene.textures.get(key);
  const normalized = frames.map((f) => normalize(f, fw, fh));
  const tw = fw * ART_SCALE;
  const th = fh * ART_SCALE;
  const tex = scene.textures.createCanvas(key, tw * frames.length, th);
  const ctx = tex.getContext();
  normalized.forEach((rows, i) => paint(ctx, rows, i * tw, 0, ART_SCALE));
  tex.refresh();
  normalized.forEach((_, i) => tex.add(i, 0, i * tw, 0, tw, th));
  registerArtTexture(key);
  return tex;
}

function walkFrame(rows) {
  return walkFrameRows(rows);
}

function solid(scene, key, w, h, color) {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, w, h);
  const ctx = tex.getContext();
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);
  tex.refresh();
}

/**
 * Soft radial with stepped dither bands (pixel-friendly lighting).
 * @param {*} scene
 * @param {string} key
 * @param {number} size
 * @param {string} [inner]
 * @param {string} [outer]
 */
function radial(scene, key, size, inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, size, size);
  const ctx = tex.getContext();
  const cx = size / 2;
  const cy = size / 2;
  const maxR = size / 2;
  // Stepped rings + fine dither instead of a single smooth gradient
  const steps = 12;
  for (let s = steps; s >= 0; s--) {
    const t = s / steps;
    const r = maxR * t;
    const a = t <= 0.05 ? 1 : t < 0.55 ? 0.85 - (t - 0.05) * 0.5 : Math.max(0, 0.55 - (t - 0.55) * 1.2);
    // Parse inner rgba roughly
    const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(inner);
    const ir = m ? +m[1] : 255;
    const ig = m ? +m[2] : 255;
    const ib = m ? +m[3] : 255;
    ctx.fillStyle = `rgba(${ir},${ig},${ib},${a.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Checker dither on outer ring for pixel feel
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  for (let y = 0; y < size; y += 2) {
    for (let x = (y / 2) % 2; x < size; x += 2) {
      const dx = x - cx;
      const dy = y - cy;
      const d = Math.sqrt(dx * dx + dy * dy) / maxR;
      if (d > 0.55 && d < 0.95) ctx.fillRect(x, y, 1, 1);
    }
  }
  void outer;
  tex.refresh();
}

function ring(scene, key, size, color, width = 2) {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, size, size);
  const ctx = tex.getContext();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2 - width, 0, Math.PI * 2);
  ctx.stroke();
  tex.refresh();
}

export {
  TILE_IDX,
  TILESET_COUNT,
  WATER_FRAMES,
  MIASMA_FRAMES,
  SLAG_FRAMES,
  LAVA_FRAMES,
  VOID_FRAMES,
  ANIM_FRAME_SETS,
  SHADOW_TEX,
  GLOW_TEX,
} from './tileIndices.js';

import {
  TILE_IDX,
  TILESET_COUNT,
  SHADOW_TEX,
  GLOW_TEX,
} from './tileIndices.js';

function bakeTileset(scene, biome) {
  const key = `tiles_${biome.id}`;
  if (scene.textures.exists(key)) return;
  const count = TILESET_COUNT;
  const tilePx = TILE * ART_SCALE;
  const tex = scene.textures.createCanvas(key, tilePx * count, tilePx);
  const ctx = tex.getContext();
  const rng = new Rng(1234 + (biome.id || '').length * 17);
  paintBiomeTileset(ctx, biome, TILE_IDX, TILESET_COUNT, rng);
  tex.refresh();
  registerArtTexture(key);
}

/**
 * Soft contact-shadow strips + additive glow disc — stepped shading + dither.
 * @param {Phaser.Scene} scene
 */
function bakeShadowAndGlowTextures(scene) {
  const S = ART_SCALE;
  if (!scene.textures.exists(SHADOW_TEX.south)) {
    const tex = scene.textures.createCanvas(SHADOW_TEX.south, TILE * S, 8 * S);
    const ctx = tex.getContext();
    const h = 8 * S;
    for (let y = 0; y < h; y++) {
      const a = 0.45 * (1 - y / h);
      ctx.fillStyle = `rgba(0,0,0,${a.toFixed(3)})`;
      ctx.fillRect(0, y, TILE * S, 1);
      if (y % 2 === 1) {
        ctx.fillStyle = `rgba(0,0,0,${(a * 0.5).toFixed(3)})`;
        for (let x = 0; x < TILE * S; x += 2) ctx.fillRect(x, y, 1, 1);
      }
    }
    tex.refresh();
  }
  if (!scene.textures.exists(SHADOW_TEX.east)) {
    const tex = scene.textures.createCanvas(SHADOW_TEX.east, 8 * S, TILE * S);
    const ctx = tex.getContext();
    const w = 8 * S;
    for (let x = 0; x < w; x++) {
      const a = 0.4 * (1 - x / w);
      ctx.fillStyle = `rgba(0,0,0,${a.toFixed(3)})`;
      ctx.fillRect(x, 0, 1, TILE * S);
    }
    tex.refresh();
  }
  if (!scene.textures.exists(SHADOW_TEX.corner)) {
    const tex = scene.textures.createCanvas(SHADOW_TEX.corner, 10 * S, 10 * S);
    const ctx = tex.getContext();
    const size = 10 * S;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const d = Math.sqrt(x * x + y * y) / size;
        const a = Math.max(0, 0.4 * (1 - d));
        if (a < 0.02) continue;
        ctx.fillStyle = `rgba(0,0,0,${a.toFixed(3)})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    tex.refresh();
  }
  if (!scene.textures.exists(SHADOW_TEX.prop)) {
    const tex = scene.textures.createCanvas(SHADOW_TEX.prop, 20 * S, 10 * S);
    const ctx = tex.getContext();
    // Slightly stronger contact shadow under props
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath();
    ctx.ellipse(10 * S, 5 * S, 9 * S, 3.5 * S, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath();
    ctx.ellipse(10 * S, 5 * S, 7 * S, 2.2 * S, 0, 0, Math.PI * 2);
    ctx.fill();
    tex.refresh();
  }
  if (!scene.textures.exists(GLOW_TEX)) {
    const size = 48 * S;
    radial(scene, GLOW_TEX, size, 'rgba(255,220,140,1)', 'rgba(255,160,40,0)');
  }
}

export function bakeAllTextures(scene) {
  // Player: armorless base sheets
  for (const dir of ['down', 'up', 'side']) {
    const base = normalize(S.PLAYER[dir]);
    bakeSheet(scene, `player_${dir}`, [base, walkFrame(base)], 16, 16);
  }
  bakeSprite(scene, 'player_downed', S.PLAYER_DOWNED);

  try {
    prewarmLookTextures(scene);
  } catch (e) {
    console.warn('[textures] look prewarm failed', e);
  }

  const walkers = {
    zombie: S.ZOMBIE,
    skeleton_archer: S.SKELETON,
    cult_gunner: S.CULT_GUNNER,
    cult_caster: S.CULT_CASTER,
    hound: S.HOUND,
    crawler: S.CRAWLER,
  };
  for (const [k, rows] of Object.entries(walkers)) {
    const n = normalize(rows);
    bakeSheet(scene, `e_${k}`, [n, walkFrame(n)], n[0].length, n.length);
  }
  const wn = normalize(S.WRAITH);
  bakeSheet(scene, 'e_wraith', [wn, wn.slice(1).concat(['.'.repeat(16)])], 16, 16);
  const dn = normalize(S.DRONE);
  bakeSheet(scene, 'e_drone', [dn, dn.map((r) => r.replace(/u/g, 'w'))], 12, 12);
  bakeSprite(scene, 'e_turret', S.TURRET);
  bakeSprite(scene, 'e_target_dummy', S.TURRET);
  const gn = normalize(S.GOLEM);
  bakeSheet(scene, 'e_golem', [gn, walkFrame(gn)], gn[0].length, gn.length);
  const sn = normalize(S.SWARM);
  bakeSheet(scene, 'e_swarm', [sn, sn.slice(1).concat(['.'.repeat(12)])], 12, 12);

  const eliteSprites = {
    foreman_mech: [
      '......0000000000......',
      '.....0tttttttttt0.....',
      '....0ttmmmmmmmmtt0....',
      '....0tm0mmmmmm0mt0....',
      '....0tmmkkkkkkmmt0....',
      '....0ttvvvvvvvvtt0....',
      '..0000vvvvvvvvvv0000..',
      '.0uuu0vv0mmmm0vv0ttt0.',
      '.0u0u0vvmllllmvv0t0t0.',
      '.0uuu0vv0mmmm0vv0ttt0.',
      '.0vvv0vvvvvvvvvv0vvv0.',
      '.0vuv0vvvuuuuuvv0vuv0.',
      '.0vvv0vvvvvvvvvv0vvv0.',
      '..000.0vvvvvvvv0.000..',
      '......0vvv00vvv0......',
      '......0svv0.0vvs0.....',
      '.....0ssvv0.0vvss0....',
      '.....0ssvv0.0vvss0....',
      '.....0tttt0.0tttt0....',
      '.....000000.000000....',
      '......................',
      '......................',
    ],
    sporeweaver: [
      '.....00000000.....',
      '...00oooooooo00...',
      '..0oopppoopppoo0..',
      '.0oopiipoopiipoo0.',
      '.0ooopppoopppooo0.',
      '.0oooooooooooooo0.',
      '..00gggggggggg00..',
      '...0gghhhhhhgg0...',
      '..00gh0iiii0hg00..',
      '.0gg0ghhhhhhg0gg0.',
      '.0gh0gghiiigg0hg0.',
      '.00g.0gghhgg0.g00.',
      '..0..0g0gg0g0..0..',
      '.....0g0000g0.....',
      '....0gg0..0gg0....',
      '....0h0....0h0....',
      '....00......00....',
      '..................',
    ],
    dread_knight: [
      '...00..........00...',
      '..0ww0.000000.0ww0..',
      '...0w00vvvvvv00w0...',
      '....00vv1111vv00....',
      '....0vv1zzzz1vv0....',
      '....0vv1z00z1vv0....',
      '.....0vvvvvvvv0.....',
      '..0000vvv00vvv0000..',
      '.0vvv0vvoooovv0vvv0.',
      '.0vuv0vvopppvv0vuv0.',
      '.0vvv0vvoooovv0vvv0.',
      '.0w0v0vvvvvvvv0v0w0.',
      '.0w0..0vvvvvv0..00..',
      '.0w0..0vv00vv0......',
      '.0w0..0vv0.0vv0.....',
      '.0w0..0uu0.0uu0.....',
      '.00...0vv0.0vv0.....',
      '......0000.0000.....',
      '....................',
      '....................',
    ],
    rift_sentinel: [
      '......00000000......',
      '.....0uuuuuuuu0.....',
      '....0uuvvvvvvuu0....',
      '....0uvv1111vvu0....',
      '....0uvv1pp1vvu0....',
      '....0uuvvvvvvuu0....',
      '..0000vvvvvvvv0000..',
      '.0ttt0vv0mmmm0vv0tt0',
      '.0t0t0vvmpppmvv0t0t0',
      '.0ttt0vv0mmmm0vv0tt0',
      '.0vvv0vvvvvvvv0vvv0.',
      '.0vpv0vvvuuuuvv0vpv0',
      '.0vvv0vvvvvvvv0vvv0.',
      '..000.0vvvvvv0.000..',
      '......0vvv00vvv0....',
      '......0pvv0.0vvp0...',
      '.....0ppvv0.0vvpp0..',
      '.....0tttt0.0tttt0..',
      '.....000000.000000..',
      '....................',
    ],
  };
  for (const [k, rows] of Object.entries(eliteSprites)) {
    const en = normalize(rows);
    bakeSheet(scene, `e_${k}`, [en, walkFrame(en)], en[0].length, en.length);
  }

  bakeSprite(scene, 'e_drill_colossus', S.DRILL_COLOSSUS);
  bakeSprite(scene, 'e_rootmother', S.ROOTMOTHER);
  bakeSprite(scene, 'e_tomb_lich', S.TOMB_LICH);

  // Distinct Aethelgard (not Drill Colossus placeholder)
  {
    const aeth = S.AETHELGARD || S.DRILL_COLOSSUS;
    bakeSprite(scene, 'e_aethelgard', aeth);
    bakeSprite(scene, 'e_observatory_archon', S.OBSERVATORY_ARCHON || aeth);
  }

  // Cosmetics — pixel redraws
  const cosmeticBakes = [
    ['cosmetic_hat_scout', 16, 16],
    ['cosmetic_hat_archon_crown', 16, 16],
    ['cosmetic_aura_ember', 32, 32],
    ['cosmetic_aura_rift_wide', 48, 48],
    ['cosmetic_outfit_foundry', 16, 16],
    ['cosmetic_outfit_void', 16, 16],
    ['cosmetic_weaponSkin_gold', 16, 16],
    ['cosmetic_weaponSkin_void', 16, 16],
  ];
  for (const bake of cosmeticBakes) {
    const key = String(bake[0]);
    const w = Number(bake[1]);
    const h = Number(bake[2]);
    if (scene.textures.exists(key)) {
      try { scene.textures.remove(key); } catch (_) { /* ignore */ }
    }
    const tex = scene.textures.createCanvas(key, w * ART_SCALE, h * ART_SCALE);
    drawCosmeticTexture(tex.getContext(), key, 0, 0, w * ART_SCALE, h * ART_SCALE);
    tex.refresh();
    registerArtTexture(key);
  }

  // Projectiles — original square pixels
  bakeSprite(scene, 'bullet', S.BULLET);
  bakeSprite(scene, 'pellet', S.PELLET);
  bakeSprite(scene, 'arrow', S.ARROW);
  bakeSprite(scene, 'laser', S.LASER);
  bakeSprite(scene, 'voidbolt', S.VOIDBOLT);
  bakeSprite(scene, 'fireball', S.FIREBALL);
  bakeSprite(scene, 'iceshard', S.ICESHARD);
  bakeSprite(scene, 'grenade', S.GRENADE);
  bakeSheet(scene, 'burn', S.BURN, 4, 4);

  for (const d of throwableDefs()) {
    const key = throwFlightTexture(d.use.throw);
    if (key && S.ICONS[key]) bakeSprite(scene, key, S.ICONS[key]);
  }

  const props = {
    crate: S.CRATE, barrel: S.BARREL, bones: S.BONES, mushroom: S.MUSHROOM, glowshroom: S.GLOWSHROOM, urn: S.URN, pillar: S.PILLAR,
    candles: S.CANDLES, sarcophagus: S.SARCOPHAGUS, minecart: S.MINECART, scrap: S.SCRAP, root: S.ROOT, pod: S.POD, lamp_post: S.LAMP_POST, rail: S.RAIL,
    generator: S.GENERATOR, lift: S.LIFT, hatch: S.HATCH, gate: S.GATE, vault_door: S.VAULT_DOOR, stone_wall: S.STONE_WALL, trap: S.TRAP, flare: S.FLARE,
    desk: S.DESK, chair: S.CHAIR, papers: S.PAPERS, files: S.FILES, bookshelf: S.BOOKSHELF, office_lamp: S.OFFICE_LAMP,
    office_light_red: S.OFFICE_LIGHT_RED, office_light_green: S.OFFICE_LIGHT_GREEN,
    thorn_zone: S.THORN_ZONE, lorepage: S.LOREPAGE, key_item: S.KEY_ITEM, credit_icon: S.CREDIT_ICON, pickup_bag: S.PICKUP_BAG, cracked_wall: S.CRACKED_WALL,
    raid_supply_crate: S.RAID_SUPPLY_CRATE, raid_merchant: S.RAID_MERCHANT,
    cont_ammo: S.CONT_AMMO, cont_main_small: S.CONT_MAIN_SMALL, cont_main_big: S.CONT_MAIN_BIG,
    cont_breach: S.CONT_BREACH, cont_vault: S.CONT_VAULT, cont_weapon: S.CONT_WEAPON, jammed_door: S.JAMMED_DOOR,
    seed_pod: S.SEED_POD, power_switch_off: S.POWER_SWITCH_OFF, power_switch_on: S.POWER_SWITCH_ON,
    heart_tree: S.HEART_TREE, heart_tree_bloom: S.HEART_TREE_BLOOM,
    seal_plate: S.SEAL_PLATE, seal_plate_lit: S.SEAL_PLATE_LIT, plaque: S.PLAQUE,
    offering_altar: S.OFFERING_ALTAR, waypoint: S.WAYPOINT, ore_elevator: S.ORE_ELEVATOR,
  };
  for (const [k, rows] of Object.entries(props)) bakeSprite(scene, k, rows);
  bakeSheet(scene, 'chest', [S.CHEST_CLOSED, S.CHEST_OPEN, S.CHEST_LOCKED], 16, 16);
  bakeSheet(scene, 'portal', S.PORTAL_FRAMES, 24, 24);
  bakeSheet(scene, 'cont_glint', S.CONT_GLINT, 16, 16);

  // Held weapons — pad stubs into 16×16 with grip near (0.2, 0.5)
  for (const k of Object.keys(S.HELD)) {
    const key = `held_${k}`;
    if (scene.textures.exists(key)) {
      try { scene.textures.remove(key); } catch (_) { /* ignore */ }
    }
    const padded = padHeldTo16(S.HELD[k]);
    const tex = scene.textures.createCanvas(key, 16 * ART_SCALE, 16 * ART_SCALE);
    paint(tex.getContext(), padded, 0, 0, ART_SCALE);
    tex.refresh();
    registerArtTexture(key);
  }
  for (const [k, rows] of Object.entries(S.ICONS)) bakeSprite(scene, `icon_${k}`, rows);

  const iconKeys = Object.keys(S.ICONS);
  bakeSheet(scene, 'icons', iconKeys.map((k) => S.ICONS[k]), 12, 12);
  const iconIndex = Object.fromEntries(iconKeys.map((k, i) => [k, i]));
  scene.registry.set('iconIndex', iconIndex);

  const missing = [];
  for (const d of Object.values(ITEMS)) {
    if (d.icon && iconIndex[d.icon] == null) missing.push(`icon:${d.id}->${d.icon}`);
    const held = heldTextureFor({ id: d.id }, ITEMS);
    if (held && !scene.textures.exists(held)) missing.push(`held:${d.id}->${held}`);
  }
  for (const d of throwableDefs()) {
    const flight = throwFlightTexture(d.use.throw);
    if (!flight) missing.push(`throw:${d.id}->(no flight key)`);
    else if (!scene.textures.exists(flight)) missing.push(`throw:${d.id}->${flight}`);
  }
  if (missing.length) {
    const msg = `[textures] missing art for ${missing.length} item key(s): ${missing.slice(0, 12).join(', ')}${missing.length > 12 ? '…' : ''}`;
    console.error(msg);
    if (DEBUG) throw new Error(msg);
  }

  // Utility — solid pixel motes (not soft vector blobs)
  {
    /** @type {[string, number][]} */
    const solids = [['px', ART_SCALE], ['px4', 4 * ART_SCALE]];
    for (const [key, size] of solids) {
      if (scene.textures.exists(key)) continue;
      solid(scene, key, size, size, '#ffffff');
    }
    /** @type {[string, number][]} */
    const radials = [['light', 128 * ART_SCALE], ['light_soft', 64 * ART_SCALE]];
    for (const [key, size] of radials) {
      if (scene.textures.exists(key)) continue;
      radial(scene, key, size, 'rgba(255,255,255,1)', 'rgba(255,255,255,0)');
    }
    if (!scene.textures.exists('ring')) {
      ring(scene, 'ring', 64 * ART_SCALE, '#ffffff', 2 * ART_SCALE);
    }
    if (!scene.textures.exists('shadow')) {
      const shadowTex = scene.textures.createCanvas('shadow', 16 * ART_SCALE, 6 * ART_SCALE);
      const sctx = shadowTex.getContext();
      sctx.fillStyle = 'rgba(0,0,0,0.4)';
      sctx.beginPath();
      sctx.ellipse(8 * ART_SCALE, 3 * ART_SCALE, 7 * ART_SCALE, 2.5 * ART_SCALE, 0, 0, Math.PI * 2);
      sctx.fill();
      shadowTex.refresh();
    }
  }

  for (const b of BIOME_LIST) bakeTileset(scene, b);
  if (BIOMES.training) bakeTileset(scene, BIOMES.training);
  bakeShadowAndGlowTextures(scene);
  for (const k of ['px', 'px4', 'light', 'light_soft', 'ring', 'shadow', GLOW_TEX, SHADOW_TEX.south, SHADOW_TEX.east, SHADOW_TEX.corner, SHADOW_TEX.prop]) {
    if (scene.textures.exists(k)) registerArtTexture(k);
  }

  const anim = (key, tex, frames, rate, repeat = -1) => {
    if (scene.anims.exists(key)) return;
    scene.anims.create({ key, frames: scene.anims.generateFrameNumbers(tex, { start: 0, end: frames - 1 }), frameRate: rate, repeat });
  };
  anim('portal_spin', 'portal', 3, 8);
  anim('burn_anim', 'burn', 3, 10);
  anim('cont_glint', 'cont_glint', 3, 6);
}

// ---------- DOM icons (data URLs) — nearest-neighbor pixel ----------
const iconCache = new Map();
export function iconUrl(key, scale = 3) {
  const ck = key + ':' + scale + ':v35pix';
  if (iconCache.has(ck)) return iconCache.get(ck);
  if (!S.ICONS[key]) console.warn(`[textures] missing icon key "${key}", falling back to mt_scrap`);
  const rows = S.ICONS[key] ? S.ICONS[key] : S.ICONS.mt_scrap;
  const n = normalize(rows, 12, 12);
  const display = Math.max(1, scale * 12);
  const c = document.createElement('canvas');
  c.width = display;
  c.height = display;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  paint(ctx, n, 0, 0, scale);
  const url = c.toDataURL();
  iconCache.set(ck, url);
  return url;
}

/**
 * DOM sprite URL — pixel portraits / sprites, no smoothing.
 * @param {string[]} rows
 * @param {number} [scale]
 * @param {{ key?: string, cosmetics?: object, look?: object }} [opts]
 */
export function spriteUrl(rows, scale = 3, opts = {}) {
  const n = normalize(rows);
  if (opts.key?.startsWith('player_') || (n.length === 16 && n[0].length === 16 && scale >= 6) || opts.cosmetics || opts.look) {
    const size = Math.max(scale * 16, 64);
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx0 = c.getContext('2d');
    ctx0.imageSmoothingEnabled = false;
    ctx0.clearRect(0, 0, size, size);
    if (opts.look) {
      drawLookPortrait(ctx0, size, opts.look);
    } else if (opts.cosmetics) {
      const c = opts.cosmetics;
      drawLookPortrait(ctx0, size, {
        ...c,
        helmetSet: c.helmetSet || null,
        vestSet: c.vestSet || null,
        bootsSet: c.bootsSet || null,
        helmetDmg: !!c.helmetDmg,
        vestDmg: !!c.vestDmg,
        bootsDmg: !!c.bootsDmg,
        hideHelmet: !!(c.hideHelmet || (c.hat && c.hat !== 'hat_none')),
      });
    } else {
      drawPixelPortrait(ctx0, size, opts.cosmetics || {});
    }
    return c.toDataURL();
  }
  const display = Math.max(scale * Math.max(n[0].length, n.length), 1);
  const c = document.createElement('canvas');
  c.width = display;
  c.height = display;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  paint(ctx, n, 0, 0, scale);
  return c.toDataURL();
}

export const ENEMY_SPRITES = {
  zombie: S.ZOMBIE, skeleton_archer: S.SKELETON, wraith: S.WRAITH, drone: S.DRONE, turret: S.TURRET, golem: S.GOLEM,
  crawler: S.CRAWLER, hound: S.HOUND, swarm: S.SWARM, cult_gunner: S.CULT_GUNNER, cult_caster: S.CULT_CASTER,
  target_dummy: S.TURRET,
  drill_colossus: S.DRILL_COLOSSUS, rootmother: S.ROOTMOTHER, tomb_lich: S.TOMB_LICH,
};

// Re-export for callers that still expect these names
export { clothesForOutfit, drawLookFrame };
