/**
 * Measure raid FPS with and without an active supply-drop event (same graphics settings).
 */
import '../stub-location.mjs';
import { execSync, spawn } from 'child_process';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'timers/promises';
import { SAVE_KEY } from '../../src/config.js';
import { resolveArtifactsDir } from '../artifactsDir.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = Number(process.env.SCORMA_PORT || 4175);
const BASE = `http://127.0.0.1:${PORT}/scorma-crawler/`;
const OUT = resolveArtifactsDir();

async function waitServer(url, ms = 90000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    try {
      const r = await fetch(url, { redirect: 'manual' });
      if (r.ok || r.status === 304) return;
    } catch (_) { /* retry */ }
    await sleep(250);
  }
  throw new Error(`server not up: ${url}`);
}

async function ensurePreview() {
  try {
    await waitServer(BASE, 2000);
    return null;
  } catch {
    const child = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], {
      cwd: ROOT, stdio: 'ignore', detached: true,
    });
    await waitServer(BASE);
    return child;
  }
}

async function measure(page, withEvent) {
  await page.goto(`${BASE}?debug=1`, { waitUntil: 'load' });
  await page.evaluate((key) => {
    localStorage.setItem(key, JSON.stringify({
      version: 6,
      name: 'FpsRaidEvent',
      nameSet: true,
      settings: { sound: false, shake: false, lowFx: true, graphics: 'auto' },
      selectedMap: 'foundry',
      loadout: {
        bag: [],
        primary: { uid: 'w1', id: 'gun_scrap_smg', qty: 1, mag: 16, mods: [null, null, null, null] },
        kit: { uid: 'k1', id: 'kit_basic', qty: 1 },
      },
    }));
  }, SAVE_KEY);
  await page.reload();
  await page.waitForFunction(() => !!window.__scorma?.app?.soloRaid);
  await page.evaluate(() => window.__scorma.app.soloRaid('foundry', { freeKit: true, tier: 'standard' }));
  await page.waitForFunction(() => !!window.__scorma?.game?.scene?.getScene?.('Raid')?.me);
  if (withEvent) {
    await page.evaluate(() => {
      const raid = window.__scorma.game.scene.getScene('Raid');
      const TILE = 16;
      const tx = Math.floor(raid.me.x / TILE) + 3;
      const ty = Math.floor(raid.me.y / TILE);
      raid.raidEvent = {
        id: 'fps_ev',
        type: 'supply_drop',
        phase: 'active',
        tx, ty,
        wx: tx * TILE + 8,
        wy: ty * TILE + 8,
        startSec: 10,
        endSec: 160,
        warnSec: 130,
        announced: true,
        bundles: {},
        trades: {},
        playerUsed: {},
      };
      raid.time_ = 20;
      raid.spawnRaidEventVisuals?.();
    });
  }
  await page.waitForTimeout(2000);
  return page.evaluate(async (ms) => {
    const game = window.__scorma?.game;
    let frames = 0;
    const start = performance.now();
    await new Promise((resolve) => {
      const tick = () => {
        frames += 1;
        if (performance.now() - start >= ms) resolve();
        else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    const wall = performance.now() - start;
    return {
      rafFps: (frames / wall) * 1000,
      phaserFps: game?.loop?.actualFps || 0,
    };
  }, 2000);
}

async function main() {
  let chromium;
  try {
    ({ chromium } = await import('playwright'));
  } catch {
    console.log('raid-event-fps: skip (no playwright)');
    process.exit(0);
  }
  execSync('npm run build', { cwd: ROOT, stdio: 'inherit' });
  const vite = await ensurePreview();
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  try {
    const baseline = await measure(page, false);
    const withEvent = await measure(page, true);
    const report = {
      baseline,
      withEvent,
      deltaFps: withEvent.rafFps - baseline.rafFps,
    };
    const outPath = path.join(OUT, 'raid-event-fps-report.json');
    fs.mkdirSync(OUT, { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
    console.log('raid-event-fps:', JSON.stringify(report));
  } finally {
    await browser.close();
    if (vite) try { process.kill(-vite.pid, 'SIGTERM'); } catch (_) { /* */ }
  }
}

main().catch((e) => { console.error(e); process.exit(1); });