import { PALETTE } from './palette.js';
import { TILE, DEBUG } from '../config.js';
import * as S from './sprites.js';
import { Rng } from '../systems/rng.js';
import { BIOME_LIST } from '../data/biomes.js';
import { ITEMS, throwableDefs, throwFlightTexture } from '../data/items.js';
import { heldTextureFor } from '../entities/Avatar.js';

function normalize(rows, w, h) {
  const width = w || Math.max(...rows.map((r) => r.length));
  const height = h || rows.length;
  const out = [];
  for (let y = 0; y < height; y++) {
    const r = rows[y] || '';
    out.push(r.length >= width ? r.slice(0, width) : r.padEnd(width, '.'));
  }
  return out;
}

export function paint(ctx, rows, ox, oy, scale = 1) {
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const col = PALETTE[row[x]];
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect(ox + x * scale, oy + y * scale, scale, scale);
    }
  }
}

export function bakeSprite(scene, key, rows) {
  if (scene.textures.exists(key)) return scene.textures.get(key);
  const n = normalize(rows);
  const tex = scene.textures.createCanvas(key, n[0].length, n.length);
  paint(tex.getContext(), n, 0, 0);
  tex.refresh();
  return tex;
}

export function bakeSheet(scene, key, frames, fw, fh) {
  if (scene.textures.exists(key)) return scene.textures.get(key);
  const normalized = frames.map((f) => normalize(f, fw, fh));
  const tex = scene.textures.createCanvas(key, fw * frames.length, fh);
  const ctx = tex.getContext();
  normalized.forEach((rows, i) => paint(ctx, rows, i * fw, 0));
  tex.refresh();
  normalized.forEach((_, i) => tex.add(i, 0, i * fw, 0, fw, fh));
  return tex;
}

// Walk frame: lift the body one pixel and spread the legs.
function walkFrame(rows) {
  const n = normalize(rows);
  const w = n[0].length;
  const out = n.slice(1).concat(['.'.repeat(w)]);
  const h = out.length;
  for (let y = h - 4; y < h; y++) {
    out[y] = out[y].replace(/0(.)00(.)0/, '0$10..0$20').replace(/0(.)0(.)0/, (m, a, b) => `0${a}0.0${b}`);
  }
  return out;
}

function solid(scene, key, w, h, color) {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, w, h);
  const ctx = tex.getContext();
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);
  tex.refresh();
}

function radial(scene, key, size, inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, size, size);
  const ctx = tex.getContext();
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(0.55, inner.replace(/,1\)$/, ',0.8)'));
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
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

// Tileset per biome: index layout
// 0-3 floor variants, 4 wall (solid), 5 wall face (floor below), 6 wall edge-left, 7 wall edge-right,
// 8-9 floor details, 10 water, 11 cracked wall, 12 rubble floor, 13 vault floor (tiled), 14 fog, 15 entry pad
export const TILE_IDX = { FLOOR: 0, WALL: 4, WALL_FACE: 5, WALL_L: 6, WALL_R: 7, DETAIL_A: 8, DETAIL_B: 9, WATER: 10, CRACKED: 11, RUBBLE: 12, VAULT_FLOOR: 13, FOG: 14, PAD: 15 };

function bakeTileset(scene, biome) {
  const key = `tiles_${biome.id}`;
  if (scene.textures.exists(key)) return;
  const p = biome.palette;
  const count = 16;
  const tex = scene.textures.createCanvas(key, TILE * count, TILE);
  const ctx = tex.getContext();
  const rng = new Rng(1234);
  const fill = (i, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(i * TILE, 0, TILE, TILE);
  };
  const px = (i, x, y, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(i * TILE + x, y, 1, 1);
  };
  // floors
  for (let i = 0; i < 4; i++) {
    fill(i, p.floor[i]);
    for (let k = 0; k < 6; k++) px(i, rng.int(0, 15), rng.int(0, 15), rng.chance(0.5) ? p.floor[(i + 1) % 4] : p.floor[(i + 2) % 4]);
    if (i > 0) for (let k = 0; k < 2; k++) px(i, rng.int(0, 15), rng.int(0, 15), p.floorDetail);
  }
  // wall solid (top surface): dark rock with lighter cracks
  const rockTop = (i) => {
    fill(i, p.wallTop);
    ctx.fillStyle = p.wall + '55';
    for (let k = 0; k < 7; k++) {
      const x = rng.int(0, 13);
      const y = rng.int(0, 13);
      ctx.fillRect(i * TILE + x, y, rng.int(1, 3), 1);
      ctx.fillRect(i * TILE + x, y + 1, 1, rng.int(1, 2));
    }
    ctx.fillStyle = p.wallEdge + '33';
    for (let k = 0; k < 3; k++) px(i, rng.int(0, 15), rng.int(0, 15), p.wallEdge + '44');
  };
  rockTop(4);
  // wall face: top part is wall top, lower part the lit face
  rockTop(5);
  ctx.fillStyle = p.wall;
  ctx.fillRect(5 * TILE, 5, TILE, 11);
  ctx.fillStyle = p.wallEdge;
  ctx.fillRect(5 * TILE, 5, TILE, 1);
  ctx.fillStyle = p.wallTop;
  for (let k = 0; k < 6; k++) ctx.fillRect(5 * TILE + rng.int(0, 14), rng.int(7, 14), rng.int(1, 3), 1);
  ctx.fillStyle = '#0e0c10';
  ctx.fillRect(5 * TILE, 15, TILE, 1);
  // wall edge left / right (vertical highlight)
  rockTop(6);
  ctx.fillStyle = p.wallEdge + 'aa';
  ctx.fillRect(6 * TILE + 15, 0, 1, TILE);
  rockTop(7);
  ctx.fillStyle = p.wallEdge + 'aa';
  ctx.fillRect(7 * TILE, 0, 1, TILE);
  // floor details
  fill(8, p.floor[0]);
  ctx.fillStyle = p.floorDetail;
  [[3, 4], [4, 4], [5, 5], [10, 9], [11, 10], [12, 10], [6, 12]].forEach(([x, y]) => ctx.fillRect(8 * TILE + x, y, 1, 1));
  fill(9, p.floor[1]);
  ctx.fillStyle = p.wallTop;
  [[2, 3], [3, 4], [4, 5], [5, 5], [6, 6], [7, 7], [8, 7], [9, 8], [10, 9]].forEach(([x, y]) => ctx.fillRect(9 * TILE + x, y, 1, 1));
  // water
  fill(10, p.water);
  ctx.fillStyle = '#ffffff22';
  [[2, 3], [3, 3], [9, 8], [10, 8], [11, 8], [5, 12], [6, 12]].forEach(([x, y]) => ctx.fillRect(10 * TILE + x, y, 1, 1));
  // cracked wall
  rockTop(11);
  ctx.fillStyle = p.wall;
  ctx.fillRect(11 * TILE, 5, TILE, 11);
  ctx.fillStyle = '#0e0c10';
  [[7, 2], [8, 3], [7, 4], [8, 5], [9, 6], [8, 7], [7, 8], [8, 9], [9, 10], [8, 11], [7, 12], [8, 13], [9, 14], [4, 9], [5, 9], [6, 9], [11, 7], [12, 7]].forEach(([x, y]) => ctx.fillRect(11 * TILE + x, y, 1, 1));
  ctx.fillStyle = p.accent + '88';
  [[8, 8], [8, 10]].forEach(([x, y]) => ctx.fillRect(11 * TILE + x, y, 1, 1));
  // rubble
  fill(12, p.floor[2]);
  ctx.fillStyle = p.wall;
  [[2, 2], [3, 2], [6, 5], [7, 5], [8, 5], [11, 3], [4, 10], [5, 10], [9, 12], [10, 12], [12, 9], [13, 10]].forEach(([x, y]) => ctx.fillRect(12 * TILE + x, y, 1, 1));
  // vault floor
  fill(13, '#2a2634');
  ctx.strokeStyle = '#4a4660';
  ctx.strokeRect(13 * TILE + 0.5, 0.5, 7, 7);
  ctx.strokeRect(13 * TILE + 8.5, 8.5, 7, 7);
  ctx.fillStyle = '#6a6080';
  ctx.fillRect(13 * TILE + 3, 3, 2, 2);
  ctx.fillRect(13 * TILE + 11, 11, 2, 2);
  // fog
  fill(14, '#000000');
  // entry pad
  fill(15, p.floor[0]);
  ctx.strokeStyle = p.accent;
  ctx.strokeRect(15 * TILE + 1.5, 1.5, 13, 13);
  tex.refresh();
}

export function bakeAllTextures(scene) {
  // Player: down/up/side with 2-frame walk
  for (const dir of ['down', 'up', 'side']) {
    const base = normalize(S.PLAYER[dir]);
    bakeSheet(scene, `player_${dir}`, [base, walkFrame(base)], 16, 16);
  }
  bakeSprite(scene, 'player_downed', S.PLAYER_DOWNED);

  const walkers = { zombie: S.ZOMBIE, skeleton_archer: S.SKELETON, cult_gunner: S.CULT_GUNNER, cult_caster: S.CULT_CASTER, hound: S.HOUND, crawler: S.CRAWLER };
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

  // Bespoke biome elites (2-frame walk sheets matching existing enemy sprites)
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
  };
  for (const [k, rows] of Object.entries(eliteSprites)) {
    const en = normalize(rows);
    bakeSheet(scene, `e_${k}`, [en, walkFrame(en)], en[0].length, en.length);
  }

  bakeSprite(scene, 'e_drill_colossus', S.DRILL_COLOSSUS);
  bakeSprite(scene, 'e_rootmother', S.ROOTMOTHER);
  bakeSprite(scene, 'e_tomb_lich', S.TOMB_LICH);

  // Projectiles
  bakeSprite(scene, 'bullet', S.BULLET);
  bakeSprite(scene, 'pellet', S.PELLET);
  bakeSprite(scene, 'arrow', S.ARROW);
  bakeSprite(scene, 'laser', S.LASER);
  bakeSprite(scene, 'voidbolt', S.VOIDBOLT);
  bakeSprite(scene, 'fireball', S.FIREBALL);
  bakeSprite(scene, 'iceshard', S.ICESHARD);
  bakeSprite(scene, 'grenade', S.GRENADE);
  bakeSheet(scene, 'burn', S.BURN, 4, 4);

  // Throwable flight sprites: standalone textures keyed by item icon (same art as inventory/loot).
  // Required so RaidScene.throwItem can `add.image(..., 'c_stun')` without hitting Phaser __MISSING
  // (icon frames live in the 'icons' sheet and are not valid standalone texture keys).
  for (const d of throwableDefs()) {
    const key = throwFlightTexture(d.use.throw);
    if (key && S.ICONS[key]) bakeSprite(scene, key, S.ICONS[key]);
  }

  // Props
  const props = {
    crate: S.CRATE, barrel: S.BARREL, bones: S.BONES, mushroom: S.MUSHROOM, glowshroom: S.GLOWSHROOM, urn: S.URN, pillar: S.PILLAR,
    candles: S.CANDLES, sarcophagus: S.SARCOPHAGUS, minecart: S.MINECART, scrap: S.SCRAP, root: S.ROOT, pod: S.POD, lamp_post: S.LAMP_POST, rail: S.RAIL,
    generator: S.GENERATOR, lift: S.LIFT, hatch: S.HATCH, gate: S.GATE, vault_door: S.VAULT_DOOR, stone_wall: S.STONE_WALL, trap: S.TRAP, flare: S.FLARE,
    thorn_zone: S.THORN_ZONE, lorepage: S.LOREPAGE, key_item: S.KEY_ITEM, credit_icon: S.CREDIT_ICON, pickup_bag: S.PICKUP_BAG, cracked_wall: S.CRACKED_WALL,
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

  // Held weapons
  for (const [k, rows] of Object.entries(S.HELD)) bakeSprite(scene, `held_${k}`, rows);
  for (const [k, rows] of Object.entries(S.ICONS)) bakeSprite(scene, `icon_${k}`, rows);

  // Icons as a sheet for in-world pickups
  const iconKeys = Object.keys(S.ICONS);
  bakeSheet(scene, 'icons', iconKeys.map((k) => S.ICONS[k]), 12, 12);
  const iconIndex = Object.fromEntries(iconKeys.map((k, i) => [k, i]));
  scene.registry.set('iconIndex', iconIndex);

  // Guard: every ITEMS icon / held sprite / throwable flight texture must resolve
  // to a baked texture (never Phaser __MISSING).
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

  // Utility textures
  solid(scene, 'px', 1, 1, '#ffffff');
  solid(scene, 'px4', 4, 4, '#ffffff');
  radial(scene, 'light', 128);
  radial(scene, 'light_soft', 64);
  ring(scene, 'ring', 64, '#ffffff', 2);
  const shadowTex = scene.textures.createCanvas('shadow', 16, 6);
  const sctx = shadowTex.getContext();
  sctx.fillStyle = 'rgba(0,0,0,0.4)';
  sctx.beginPath();
  sctx.ellipse(8, 3, 7, 2.5, 0, 0, Math.PI * 2);
  sctx.fill();
  shadowTex.refresh();

  for (const b of BIOME_LIST) bakeTileset(scene, b);

  // Animations
  const anim = (key, tex, frames, rate, repeat = -1) => {
    if (scene.anims.exists(key)) return;
    scene.anims.create({ key, frames: scene.anims.generateFrameNumbers(tex, { start: 0, end: frames - 1 }), frameRate: rate, repeat });
  };
  anim('portal_spin', 'portal', 3, 8);
  anim('burn_anim', 'burn', 3, 10);
  anim('cont_glint', 'cont_glint', 3, 6);
}

// ---------- DOM icons (data URLs) ----------
const iconCache = new Map();
export function iconUrl(key, scale = 3) {
  const ck = key + ':' + scale;
  if (iconCache.has(ck)) return iconCache.get(ck);
  if (!S.ICONS[key]) console.warn(`[textures] missing icon key "${key}", falling back to mt_scrap`);
  const rows = S.ICONS[key] || S.ICONS.mt_scrap;
  const n = normalize(rows);
  const c = document.createElement('canvas');
  c.width = n[0].length * scale;
  c.height = n.length * scale;
  paint(c.getContext('2d'), n, 0, 0, scale);
  const url = c.toDataURL();
  iconCache.set(ck, url);
  return url;
}

export function spriteUrl(rows, scale = 3) {
  const n = normalize(rows);
  const c = document.createElement('canvas');
  c.width = n[0].length * scale;
  c.height = n.length * scale;
  paint(c.getContext('2d'), n, 0, 0, scale);
  return c.toDataURL();
}

export const ENEMY_SPRITES = {
  zombie: S.ZOMBIE, skeleton_archer: S.SKELETON, wraith: S.WRAITH, drone: S.DRONE, turret: S.TURRET, golem: S.GOLEM,
  crawler: S.CRAWLER, hound: S.HOUND, swarm: S.SWARM, cult_gunner: S.CULT_GUNNER, cult_caster: S.CULT_CASTER,
  target_dummy: S.TURRET,
  drill_colossus: S.DRILL_COLOSSUS, rootmother: S.ROOTMOTHER, tomb_lich: S.TOMB_LICH,
};
