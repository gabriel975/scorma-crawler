/**
 * Screenshots: unified doorway floor markers (horizontal + vertical) across biomes.
 * Env: SCORMA_URL (default vite preview on 4173)
 */
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { setTimeout as sleep } from 'timers/promises';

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
  { id: 'foundry', seed: 42001 },
  { id: 'conservatory', seed: 42002 },
  { id: 'catacombs', seed: 42003 },
  { id: 'observatory', seed: 42004 },
];

const preview = await ensurePreview();
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });

await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.evaluate((save) => {
  localStorage.setItem('scorma_save_v3', JSON.stringify(save));
}, SAVE);

const shots = [];

for (const { id, seed } of BIOMES) {
  await page.evaluate(({ biomeId, raidSeed }) => {
    window.__scorma?.app?.soloRaid?.(biomeId, { seed: raidSeed, freeKit: true });
  }, { biomeId: id, raidSeed: seed });

  for (let i = 0; i < 50; i++) {
    await sleep(400);
    const ok = await page.evaluate(() => !!window.__scorma?.game?.scene?.getScene?.('Raid')?.me);
    if (ok) break;
  }

  const framed = await page.evaluate(() => {
    const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
    const level = raid?.level;
    const layer = raid?.decalsLayer;
    if (!level || !layer || level.genMode !== 'rooms') return null;
    const { TILE_IDX } = window.__scorma?.gen?.tileIndices || {};
    const doorwayIdx = new Set([39, 40, 41, 42, 31]);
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
        const tiles = doorwaySpan(d.x, d.y, d.dir || 'n', room);
        const key = tiles.map(([a, b]) => `${a},${b}`).sort().join('|');
        if (seen.has(key)) continue;
        if (!tiles.every(([tx, ty]) => level.grid[ty * level.w + tx] === 0)) continue;
        seen.add(key);
        const tagged = tiles.every(([tx, ty]) => {
          const t = layer.getTileAt(tx, ty);
          return t && doorwayIdx.has(t.index);
        });
        if (!tagged) continue;
        const cx = tiles.reduce((s, [x]) => s + x, 0) / tiles.length;
        const cy = tiles.reduce((s, [, y]) => s + y, 0) / tiles.length;
        const horizontal = (d.dir === 'n' || d.dir === 's');
        spans.push({ cx, cy, horizontal, dir: d.dir || 'n' });
      }
    }
  if (!spans.length) return null;
    let hPick = spans.find((s) => s.horizontal);
    let vPick = spans.find((s) => !s.horizontal);
    if (!hPick) hPick = spans[0];
    if (!vPick) vPick = spans.find((s) => !s.horizontal) || spans[0];
    return { hPick, vPick, TILE: raid.TILE || 32 };
  });

  if (!framed) {
    console.warn(`no doorway frames for ${id}`);
    continue;
  }

  const snapAt = async (pick, label) => {
    if (!pick) return;
    const px = pick.cx * framed.TILE + framed.TILE / 2;
    const py = pick.cy * framed.TILE + framed.TILE / 2;
    await page.evaluate(({ px, py }) => {
      const raid = window.__scorma.game.scene.getScene('Raid');
      raid.cameras.main.centerOn(px, py);
      if (raid.me) {
        raid.me.x = px;
        raid.me.y = py;
        raid.me.body?.reset?.(px, py);
      }
    }, { px, py });
    await sleep(500);
    const file = path.join(ART, `doorway-${id}-${label}.png`);
    await page.screenshot({ path: file });
    shots.push(file);
    console.log('wrote', file);
  };

  await snapAt(framed.hPick, 'horizontal');
  await snapAt(framed.vPick, 'vertical');
}

// Deep dive (foundry)
await page.evaluate(() => {
  window.__scorma.app.soloRaid('foundry', { deepDive: true, freeKit: true, seed: 88001 });
});
for (let i = 0; i < 50; i++) {
  await sleep(400);
  const ok = await page.evaluate(() => !!window.__scorma?.game?.scene?.getScene?.('Raid')?.deepDive?.active);
  if (ok) break;
}
const deepFile = path.join(ART, 'doorway-foundry-deep-dive.png');
await page.evaluate(() => {
  const raid = window.__scorma.game.scene.getScene('Raid');
  const level = raid.level;
  for (const room of level.placedRooms || []) {
    for (const d of room.doors || []) {
      const tx = d.x; const ty = d.y;
      if (level.grid[ty * level.w + tx] === 0) {
        const px = tx * 32 + 16; const py = ty * 32 + 16;
        raid.cameras.main.centerOn(px, py);
        raid.me.x = px; raid.me.y = py;
        return true;
      }
    }
  }
  return false;
});
await sleep(500);
await page.screenshot({ path: deepFile });
shots.push(deepFile);
console.log('wrote', deepFile);

await browser.close();
if (preview) preview.kill('SIGTERM');
console.log('shot-doorway-decals: done', shots.length, 'images');