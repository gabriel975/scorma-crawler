/**
 * Measure raid FPS / frame time at several resolutions on this branch.
 * Also notes Phaser loop FPS vs wall-clock frame pacing (headless SwiftShader).
 *
 * Env: SCORMA_URL (default http://127.0.0.1:5173/scorma-crawler/?debug=1)
 * Artifacts: /opt/cursor/artifacts/fps-compare-report.json
 */
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { setTimeout as sleep } from 'timers/promises';
import { resolveArtifactsDir } from '../artifactsDir.mjs';

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch {
  console.log('fps-compare: skip playwright');
  process.exit(0);
}

const OUT = resolveArtifactsDir();
const BASE = process.env.SCORMA_URL || 'http://127.0.0.1:5173/scorma-crawler/?debug=1';
const DEV_PORT = Number(new URL(BASE).port || 5173);

const SAVE = {
  version: 3,
  name: 'FpsProbe',
  credits: 50000,
  xp: 100,
  level: 5,
  attrPoints: 0,
  attrNodes: ['core'],
  stash: [],
  loadout: {
    weapon1: { uid: 'w1', id: 'gun_scrap_smg', qty: 1, mods: [null, null, null, null], mag: 16 },
    weapon2: null,
    weapon3: null,
    kit: { uid: 'k1', id: 'kit_basic', qty: 1 },
    shield: null,
    quick1: null,
    quick2: null,
    quick3: null,
    quick4: null,
    quick5: null,
    quick6: null,
    bag: [],
    safe: [],
  },
  settings: { sound: false, shake: false, lowFx: false, graphics: 'auto' },
  journal: {},
  quests: {},
  blueprints: [],
  meta: {},
};

async function portOpen(port) {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/scorma-crawler/`, { method: 'HEAD' });
    return res.ok || res.status === 200 || res.status === 304;
  } catch {
    return false;
  }
}

async function ensureDev() {
  if (await portOpen(DEV_PORT)) return null;
  const child = spawn('npm', ['run', 'dev', '--', '--host', '127.0.0.1', '--port', String(DEV_PORT)], {
    cwd: process.cwd(),
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  for (let i = 0; i < 60; i++) {
    await sleep(500);
    if (await portOpen(DEV_PORT)) return child;
  }
  child.kill('SIGTERM');
  throw new Error('vite failed');
}

async function measure(page, label, settleMs = 2500) {
  await page.evaluate(() => {
    const app = window.__scorma?.app;
    app?.soloRaid?.('training', { trainingMonsters: false, freeKit: true });
  });
  for (let i = 0; i < 50; i++) {
    await page.waitForTimeout(200);
    const ok = await page.evaluate(() => !!window.__scorma?.game?.scene?.getScene?.('Raid')?.me);
    if (ok) break;
  }
  await page.waitForTimeout(settleMs);
  const stats = await page.evaluate(async (ms) => {
    const game = window.__scorma?.game;
    const raid = game?.scene?.getScene?.('Raid');
    const rqMod = await import('/scorma-crawler/src/systems/renderQuality.js');
    const rq = rqMod.getRenderQuality();
    const t0 = performance.now();
    let frames = 0;
    let phaserFps = 0;
    let gameTime0 = raid?.time_ || 0;
    await new Promise((resolve) => {
      const start = performance.now();
      const tick = () => {
        frames += 1;
        phaserFps = game?.loop?.actualFps || 0;
        if (performance.now() - start >= ms) resolve();
        else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    const wall = performance.now() - t0;
    const gameTime1 = raid?.time_ || 0;
    return {
      wallMs: wall,
      rafFrames: frames,
      rafFps: (frames / wall) * 1000,
      phaserFps,
      gameTimeDelta: gameTime1 - gameTime0,
      gameTimeRatio: wall > 0 ? ((gameTime1 - gameTime0) * 1000) / wall : 0,
      canvasW: game?.scale?.width,
      canvasH: game?.scale?.height,
      zoom: raid?.cameras?.main?.zoom,
      rtW: raid?.darkRT?.width,
      rtH: raid?.darkRT?.height,
      qualityStep: rq?.qualityStep,
      graphics: window.__scorma?.save?.data?.settings?.graphics,
      ua: navigator.userAgent,
    };
  }, 2000);

  await page.evaluate(() => {
    const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
    raid?.endTraining?.();
    window.__scorma?.app?.menu?.();
  });
  await page.waitForTimeout(400);
  return { label, ...stats };
}

const child = await ensureDev();
const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--ignore-gpu-blocklist'],
});
const results = [];
try {
  const cases = [
    { label: '1920-auto', w: 1920, h: 1080, graphics: 'auto' },
    { label: '1366-auto', w: 1366, h: 768, graphics: 'auto' },
    { label: '1920-perf', w: 1920, h: 1080, graphics: 'performance' },
  ];
  for (const c of cases) {
    const ctx = await browser.newContext({ viewport: { width: c.w, height: c.h }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const save = structuredClone(SAVE);
    save.settings.graphics = c.graphics;
    await page.addInitScript((s) => localStorage.setItem('scorma.save.v1', JSON.stringify(s)), save);
    await page.goto(BASE, { waitUntil: 'networkidle' });
    await page.waitForTimeout(700);
    results.push(await measure(page, c.label));
    await ctx.close();
  }
} finally {
  await browser.close();
  if (child) child.kill('SIGTERM');
}

const env = {
  note: 'Headless Chromium + SwiftShader on Cloud Agent Linux VM — not a school Windows laptop GPU.',
  compareHint: 'main (v3.4.2) always used 960×540 backing. This branch Auto uses native CSS×DPR backing (capped 1080p); darkness mask matches the live canvas on a zoom=1 overlay camera. Auto FPS steps shrink both when Phaser FPS stays low. Headless SwiftShader is not representative of school-laptop GPUs — expect far higher FPS on real hardware; use these numbers only relatively.',
};
const report = { env, results };
fs.writeFileSync(path.join(OUT, 'fps-compare-report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
console.log('fps-compare: ok');
