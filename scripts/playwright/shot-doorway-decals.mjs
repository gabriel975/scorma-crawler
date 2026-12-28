/**
 * Screenshots: unified doorway floor markers (horizontal + vertical) across biomes.
 * Env: SCORMA_URL (default vite preview on 4173)
 */
import '../stub-location.mjs';
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { setTimeout as sleep } from 'timers/promises';
import { TILE_IDX } from '../../src/gen/tileIndices.js';
import { DOORWAY_DECAL_INDICES } from '../../src/gen/decals.js';

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch {
  console.log('shot-doorway-decals: skip (playwright not installed)');
  process.exit(0);
}

const PREVIEW_PORT = 4173;
const BASE = process.env.SCORMA_URL || `http://127.0.0.1:${PREVIEW_PORT}/scorma-crawler/?debug=1`;
const ART = '/opt/cursor/artifacts';
fs.mkdirSync(ART, { recursive: true });

const DOORWAY_IDX = new Set(DOORWAY_DECAL_INDICES);

async function portOpen() {
  try {
    const res = await fetch(`http://127.0.0.1:${PREVIEW_PORT}/scorma-crawler/`, { method: 'HEAD' });
    return res.ok || res.status === 200;
  } catch {
    return false;
  }
}

async function ensurePreview() {
  if (await portOpen()) return null;
  const child = spawn('npm', ['run', 'preview', '--', '--host', '127.0.0.1', '--port', String(PREVIEW_PORT)], {
    cwd: process.cwd(),
    stdio: 'ignore',
  });
  for (let i = 0; i < 80; i++) {
    await sleep(500);
    if (await portOpen()) return child;
  }
  child.kill('SIGTERM');
  throw new Error('preview failed');
}

const SAVE = {
  version: 3,
  name: 'DoorwayShot',
  credits: 50000,
  xp: 100,
  raidTiers: { foundry: 2, conservatory: 2, catacombs: 2, observatory: 2 },
  stash: [],
  loadout: { weapon: 'rusty_carbine', armor: null, items: [] },
};

const BIOMES = [
  { id: 'foundry', seeds: [42001, 42017, 42033] },
  { id: 'conservatory', seeds: [42002, 42018] },
  { id: 'catacombs', seeds: [42003, 42019] },
  { id: 'observatory', seeds: [42004, 42020] },
];

function avgLuma(data, w, h) {
  let s = 0;
  let n = 0;
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (a < 8) continue;
    s += data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
    n++;
  }
  return n ? s / n : 0;
}

const preview = await ensurePreview();
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });

await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.evaluate((save) => {
  localStorage.setItem('scorma_save_v3', JSON.stringify(save));
}, SAVE);

const shots = [];

async function waitRaid() {
  for (let i = 0; i < 60; i++) {
    await sleep(400);
    const ok = await page.evaluate(() => !!window.__scorma?.game?.scene?.getScene?.('Raid')?.me);
    if (ok) return true;
  }
  return false;
}

async function frameDoorway(horizontal) {
  return page.evaluate(({ horizontal, doorwayIndices }) => {
    const spawn = window.__scorma?.game?.scene?.getScene?.('Raid')?.level?.spawns?.[0];
    const spawnX = spawn?.x ?? 0;
    const spawnY = spawn?.y ?? 0;
    const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
    const level = raid?.level;
    const layer = raid?.decalsLayer;
    if (!level || !layer || level.genMode !== 'rooms') return null;
    const doorwayIdx = new Set(doorwayIndices);
    const spans = [];
    const seen = new Set();
    const doorwaySpan = (wx, wy, dir, room) => {
      const tiles = [[wx, wy]];
      const along = (dir === 'n' || dir === 's') ? [[1, 0], [-1, 0]] : [[0, 1], [0, -1]];
      const x0 = room.x; const y0 = room.y;
      const x1 = x0 + room.w - 1; const y1 = y0 + room.h - 1;
      for (const [dx, dy] of along) {
        const nx = wx + dx; const ny = wy + dy;
        if (nx >= x0 && nx <= x1 && ny >= y0 && ny <= y1) { tiles.push([nx, ny]); break; }
      }
      return tiles;
    };
    for (const room of level.placedRooms || []) {
      for (const d of room.doors || []) {
        const isH = d.dir === 'n' || d.dir === 's';
        if (isH !== horizontal) continue;
        const tiles = doorwaySpan(d.x, d.y, d.dir || 'n', room);
        const key = tiles.map(([a, b]) => `${a},${b}`).sort().join('|');
        if (seen.has(key)) continue;
        if (!tiles.every(([tx, ty]) => level.grid[ty * level.w + tx] === 0)) continue;
        seen.add(key);
        const tagged = tiles.every(([tx, ty]) => {
          const idx = layer.getTileAt(tx, ty)?.index;
          return idx != null && doorwayIdx.has(idx);
        });
        if (!tagged) continue;
        const cx = tiles.reduce((s, [x]) => s + x, 0) / tiles.length;
        const cy = tiles.reduce((s, [, y]) => s + y, 0) / tiles.length;
        const dist = Math.hypot(cx - spawnX, cy - spawnY);
        spans.push({ cx, cy, tiles, dist });
      }
    }
    if (!spans.length) return null;
    const pick = spans.sort((a, b) => a.dist - b.dist || b.tiles.length - a.tiles.length)[0];
    return { pick, tile: raid.TILE || 32 };
  }, { horizontal, doorwayIndices: [...DOORWAY_IDX] });
}

async function revealAndSnap(px, py, zoom = 2.5) {
  await page.evaluate(({ px, py, zoom }) => {
    const raid = window.__scorma.game.scene.getScene('Raid');
    const me = raid.me;
    if (!me) return;
    me.x = px;
    me.y = py;
    me.body?.reset?.(px, py);
    me.visionRange = 4000;
    me.lightRadius = 4000;
    if (raid.vision?.explored) raid.vision.explored.fill(1);
    const lvl = raid.level;
    if (raid.fogLayer && lvl) {
      for (let y = 0; y < lvl.h; y++) {
        for (let x = 0; x < lvl.w; x++) {
          if (raid.fogLayer.hasTileAt(x, y)) raid.fogLayer.removeTileAt(x, y, false, false);
        }
      }
    }
    raid.updateVision?.();
    if (!raid._shotDoorwayPatched) {
      raid._shotOrigDark = raid.drawDarknessMask?.bind(raid);
      raid.drawDarknessMask = () => {};
      raid._shotDoorwayPatched = true;
    }
    const cam = raid.cameras.main;
    cam.stopFollow?.();
    cam.setZoom(zoom);
    cam.centerOn(px, py);
    cam.setScroll(px - cam.width / (2 * cam.zoom), py - cam.height / (2 * cam.zoom));
  }, { px, py, zoom });
  await sleep(600);
}

async function snapDoorway(biomeId, label, horizontal, seeds) {
  for (const seed of seeds) {
    await page.evaluate(({ biomeId, seed }) => {
      window.__scorma?.app?.soloRaid?.(biomeId, { seed, freeKit: true });
    }, { biomeId, seed });
    if (!await waitRaid()) continue;
    const framed = await frameDoorway(horizontal);
    if (!framed?.pick) continue;
    const px = framed.pick.cx * framed.tile + framed.tile / 2;
    const py = framed.pick.cy * framed.tile + framed.tile / 2;
    await revealAndSnap(px, py);
    const file = path.join(ART, `doorway-${biomeId}-${label}.png`);
    await page.screenshot({ path: file });
    shots.push(file);
    console.log('wrote', file, `seed=${seed} tiles=${framed.pick.tiles.length}`);
    return file;
  }
  return null;
}

for (const { id, seeds } of BIOMES) {
  await snapDoorway(id, 'horizontal', true, seeds);
  await snapDoorway(id, 'vertical', false, seeds);
}

await page.evaluate(() => {
  window.__scorma.app.soloRaid('foundry', { deepDive: true, freeKit: true, seed: 88001 });
});
if (await waitRaid()) {
  const framed = await frameDoorway(true);
  if (framed?.pick) {
    const px = framed.pick.cx * framed.tile + framed.tile / 2;
    const py = framed.pick.cy * framed.tile + framed.tile / 2;
    await revealAndSnap(px, py);
    const deepFile = path.join(ART, 'doorway-foundry-deep-dive.png');
    await page.screenshot({ path: deepFile });
    shots.push(deepFile);
    console.log('wrote', deepFile);
  }
}

await browser.close();
if (preview) preview.kill('SIGTERM');
console.log('shot-doorway-decals: done', shots.length, 'images');