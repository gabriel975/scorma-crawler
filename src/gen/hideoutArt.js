// @ts-check
import { HIDEOUT_WIDTH, HIDEOUT_HEIGHT } from '../data/hideout.js';
import { BOSS_TROPHY_IDS, workbenchLevelFromHideout } from '../data/hideout.js';

const FLOOR_KEY = 'hideout_floor_live';

/** Room rects [x,y,w,h] for walkable floor paint (inside walls). */
function floorRegions(upgrades = {}) {
  const r = [];
  r.push({ x: 128, y: 98, w: 232, h: 120 });
  if (upgrades.wing_left) r.push({ x: 18, y: 98, w: 100, h: 120 });
  if (upgrades.wing_right) r.push({ x: 362, y: 98, w: 100, h: 120 });
  return r;
}

function inFloor(x, y, upgrades) {
  return floorRegions(upgrades).some((f) => x >= f.x && x < f.x + f.w && y >= f.y && y < f.y + f.h);
}

function px(ctx, x, y, c) {
  ctx.fillStyle = c;
  ctx.fillRect(x, y, 1, 1);
}

function rect(ctx, x, y, w, h, c) {
  ctx.fillStyle = c;
  ctx.fillRect(x, y, w, h);
}

/** Warm hideout floorboards inside rooms; void outside. */
export function bakeHideoutFloor(scene, upgrades = {}) {
  if (scene.textures.exists(FLOOR_KEY)) scene.textures.remove(FLOOR_KEY);
  const c = scene.textures.createCanvas(FLOOR_KEY, HIDEOUT_WIDTH, HIDEOUT_HEIGHT);
  const ctx = c.getContext();
  rect(ctx, 0, 0, HIDEOUT_WIDTH, HIDEOUT_HEIGHT, '#0a080c');
  for (let y = 0; y < HIDEOUT_HEIGHT; y++) {
    for (let x = 0; x < HIDEOUT_WIDTH; x++) {
      if (!inFloor(x, y, upgrades)) {
        if (y < 12 || y >= HIDEOUT_HEIGHT - 10) rect(ctx, x, y, 1, 1, '#121018');
        continue;
      }
      const plank = Math.floor(y / 6);
      const base = plank % 2 === 0 ? '#4a3d32' : '#43362c';
      const seam = (x % 8 === 0) ? '#352a22' : base;
      const grain = ((x + plank * 3) % 11 === 0) ? '#5a4a3c' : seam;
      rect(ctx, x, y, 1, 1, grain);
    }
  }
  for (const f of floorRegions(upgrades)) {
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    ctx.fillRect(f.x, f.y + f.h - 2, f.w, 2);
  }
  c.refresh();
  return FLOOR_KEY;
}

function drawWorkbench(ctx, lv) {
  const w = 48; const h = 40;
  rect(ctx, 0, 0, w, h, '#00000000');
  rect(ctx, 4, 18, 40, 14, '#5a4030');
  rect(ctx, 3, 17, 42, 2, '#7a5840');
  rect(ctx, 6, 32, 6, 6, '#3a2a20');
  rect(ctx, 36, 32, 6, 6, '#3a2a20');
  rect(ctx, 14, 10, 20, 10, '#6a5040');
  rect(ctx, 15, 9, 18, 1, '#8a6848');
  rect(ctx, 18, 6, 8, 4, '#5a5a62');
  if (lv >= 2) {
    rect(ctx, 28, 12, 10, 6, '#4a5060');
    rect(ctx, 29, 11, 8, 1, '#7a8aa0');
  }
  if (lv >= 3) {
    rect(ctx, 10, 14, 6, 4, '#c9a227');
    rect(ctx, 11, 13, 4, 1, '#ffe080');
    rect(ctx, 34, 8, 8, 10, '#e8e0d0');
    rect(ctx, 35, 9, 1, 1, '#3a3550');
    rect(ctx, 37, 9, 1, 1, '#3a3550');
  } else {
    rect(ctx, 12, 13, 8, 5, '#d8ccb8');
    rect(ctx, 13, 14, 1, 1, '#5a4030');
  }
  rect(ctx, 22, 20, 4, 3, '#2a2420');
}

function drawStash(ctx) {
  rect(ctx, 0, 0, 44, 40, '#00000000');
  rect(ctx, 6, 8, 32, 26, '#4a4458');
  rect(ctx, 5, 7, 34, 2, '#6a6478');
  rect(ctx, 8, 12, 26, 3, '#3a3548');
  rect(ctx, 8, 18, 26, 3, '#3a3548');
  rect(ctx, 8, 24, 26, 3, '#3a3548');
  rect(ctx, 30, 28, 10, 10, '#5a4030');
  rect(ctx, 31, 29, 8, 6, '#6a5040');
  rect(ctx, 32, 27, 6, 2, '#8a6848');
  rect(ctx, 4, 32, 8, 6, '#4a3828');
  rect(ctx, 5, 31, 6, 2, '#6a5040');
}

function drawUpgradeBoard(ctx) {
  rect(ctx, 0, 0, 44, 40, '#00000000');
  rect(ctx, 8, 6, 28, 30, '#6a5840');
  rect(ctx, 7, 5, 30, 2, '#8a7048');
  rect(ctx, 10, 10, 10, 8, '#e8e0c8');
  rect(ctx, 22, 11, 12, 6, '#d8ccb0');
  rect(ctx, 11, 11, 1, 1, '#3a3550');
  rect(ctx, 14, 14, 6, 1, '#8a7a68');
  rect(ctx, 22, 20, 14, 10, '#c8b898');
  rect(ctx, 23, 21, 1, 1, '#c04040');
  rect(ctx, 26, 24, 8, 1, '#5a5048');
  rect(ctx, 33, 8, 2, 2, '#c9a227');
}

function drawTrophyWallMount(ctx) {
  rect(ctx, 0, 0, 96, 44, '#00000000');
  rect(ctx, 4, 10, 88, 28, '#2a2420');
  rect(ctx, 4, 9, 88, 2, '#4a4038');
  rect(ctx, 2, 8, 4, 6, '#c9a227');
  rect(ctx, 90, 8, 4, 6, '#c9a227');
}

function drawBanner(ctx, colors) {
  const [bg, fg, trim] = colors;
  rect(ctx, 0, 0, 28, 36, '#00000000');
  rect(ctx, 12, 2, 4, 34, '#5a5048');
  rect(ctx, 8, 6, 12, 22, bg);
  rect(ctx, 9, 7, 10, 18, fg);
  for (let i = 0; i < 5; i++) px(ctx, 8 + i * 2, 26 + (i % 2), trim);
  rect(ctx, 10, 28, 8, 2, trim);
}

function drawDecor(id) {
  const w = 28; const h = 28;
  /** @type {CanvasRenderingContext2D} */
  let ctx;
  return /** @param {CanvasRenderingContext2D} c */ (c) => {
    ctx = c;
    rect(ctx, 0, 0, w, h, '#00000000');
    if (id.startsWith('banner_')) {
      const pal = {
        banner_foundry: ['#6a3030', '#a05040', '#c9a227'],
        banner_conservatory: ['#2a5038', '#40a060', '#c9a227'],
        banner_catacombs: ['#3a3550', '#5a5080', '#c9a227'],
        banner_observatory: ['#2a3858', '#5080c0', '#c9a227'],
      }[id] || ['#5a4030', '#8a6040', '#c9a227'];
      drawBanner(ctx, pal);
    } else if (id === 'potted_fern') {
      rect(ctx, 10, 18, 8, 8, '#5a4030');
      rect(ctx, 9, 17, 10, 2, '#6a5040');
      for (let i = 0; i < 6; i++) {
        rect(ctx, 12 + (i % 3), 6 + Math.floor(i / 2) * 4, 4, 6, i % 2 ? '#3a8050' : '#2a6838');
      }
    } else if (id === 'glow_shrooms') {
      rect(ctx, 8, 20, 12, 4, '#3a2a20');
      rect(ctx, 10, 14, 4, 6, '#6090c0');
      rect(ctx, 16, 16, 4, 5, '#80b0e0');
      rect(ctx, 11, 12, 2, 2, '#e0f0ff');
      rect(ctx, 17, 14, 2, 2, '#e0f0ff');
    } else if (id === 'candle_stand') {
      rect(ctx, 12, 16, 4, 10, '#5a5048');
      rect(ctx, 10, 24, 8, 2, '#4a4038');
      rect(ctx, 13, 8, 2, 8, '#e8e0c8');
      px(ctx, 13, 6, '#ffb040');
      px(ctx, 14, 5, '#ffe080');
      px(ctx, 13, 5, '#ff9040');
    } else if (id === 'woven_rug') {
      rect(ctx, 4, 8, 20, 14, '#5a3828');
      rect(ctx, 4, 8, 20, 2, '#8a5840');
      rect(ctx, 4, 20, 20, 2, '#8a5840');
      for (let x = 6; x < 22; x += 4) rect(ctx, x, 11, 2, 8, '#704030');
    } else if (id === 'framed_map') {
      rect(ctx, 4, 4, 20, 20, '#5a4030');
      rect(ctx, 6, 6, 16, 16, '#d8ccb0');
      rect(ctx, 8, 10, 10, 6, '#6a9080');
      rect(ctx, 14, 8, 4, 8, '#508070');
    } else if (id === 'brass_clock') {
      rect(ctx, 4, 2, 20, 24, '#5a4030');
      rect(ctx, 8, 6, 12, 12, '#c9a227');
      rect(ctx, 11, 9, 6, 6, '#2a2420');
      rect(ctx, 13, 10, 2, 4, '#e8e0d0');
    }
    return ctx;
  };
}

function bakeCanvas(scene, key, w, h, draw) {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const c = scene.textures.createCanvas(key, w, h);
  draw(c.getContext());
  c.refresh();
}

/** Base hideout textures (decor catalog + trophy backing). */
export function bakeHideoutTextures(scene) {
  bakeCanvas(scene, 'hideout_trophy_back', 96, 44, (ctx) => drawTrophyWallMount(ctx));
  bakeCanvas(scene, 'hideout_trophy_lamp', 8, 12, (ctx) => {
    rect(ctx, 2, 4, 4, 8, '#5a5048');
    rect(ctx, 1, 2, 6, 3, '#ffe080');
  });
  const decor = [
    'banner_foundry', 'banner_conservatory', 'banner_catacombs', 'banner_observatory',
    'framed_map', 'brass_clock', 'potted_fern', 'glow_shrooms', 'candle_stand', 'woven_rug',
  ];
  for (const id of decor) {
    bakeCanvas(scene, `hideout_decor_${id}`, 28, 28, drawDecor(id));
  }
  for (const lv of [1, 2, 3]) {
    bakeCanvas(scene, `hideout_station_workbench_${lv}`, 48, 40, (ctx) => drawWorkbench(ctx, lv));
  }
  bakeCanvas(scene, 'hideout_station_stash', 44, 40, drawStash);
  bakeCanvas(scene, 'hideout_station_upgrade_board', 44, 40, drawUpgradeBoard);
  bakeCanvas(scene, 'hideout_station_trophy_wall', 96, 44, drawTrophyWallMount);
}

export function stationTextureKey(id, upgrades = {}) {
  if (id === 'workbench') {
    const lv = workbenchLevelFromHideout({ upgrades });
    return `hideout_station_workbench_${lv}`;
  }
  return `hideout_station_${id}`;
}

/** Boss plaque 22×26 — silhouette or tinted sprite stamp area. */
export function bakeTrophyPlaque(scene, bossId, earned) {
  const key = `hideout_trophy_${bossId}_${earned ? 1 : 0}`;
  if (scene.textures.exists(key)) return key;
  bakeCanvas(scene, key, 22, 26, (ctx) => {
    rect(ctx, 0, 0, 22, 26, '#00000000');
    rect(ctx, 1, 1, 20, 24, earned ? '#4a4030' : '#1a1820');
    rect(ctx, 1, 1, 20, 2, earned ? '#c9a227' : '#3a3548');
    const tex = earned && scene.textures.exists(`e_${bossId === 'aethelgard' ? 'aethelgard' : bossId}`);
    if (tex && earned) {
      rect(ctx, 3, 4, 16, 16, '#2a2420');
    } else {
      rect(ctx, 6, 6, 10, 14, '#0e0c14');
      rect(ctx, 7, 8, 8, 10, '#1a1824');
    }
  });
  return key;
}

export function trophyBossTexture(bossId) {
  const map = {
    drill_colossus: 'e_drill_colossus',
    rootmother: 'e_rootmother',
    tomb_lich: 'e_tomb_lich',
    aethelgard: 'e_aethelgard',
  };
  return map[bossId] || null;
}

export { FLOOR_KEY, floorRegions };