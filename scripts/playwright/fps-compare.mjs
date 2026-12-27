/**
 * Measure raid FPS on origin/main and this branch under identical conditions.
 *
 * Env:
 *   SCORMA_URL / SCORMA_MAIN_URL — optional overrides
 *   SKIP_MAIN_WORKTREE=1 — if main is already served
 *
 * Artifacts: /opt/cursor/artifacts/fps-compare-report.json
 */
import fs from 'fs';
import path from 'path';
import { spawn, execSync } from 'child_process';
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
const BRANCH_PORT = 5173;
const MAIN_PORT = 5174;
const BRANCH_URL = process.env.SCORMA_URL
  || `http://127.0.0.1:${BRANCH_PORT}/scorma-crawler/?debug=1`;
const MAIN_URL = process.env.SCORMA_MAIN_URL
  || `http://127.0.0.1:${MAIN_PORT}/scorma-crawler/?debug=1`;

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

async function ensureVite(port, cwd) {
  if (await portOpen(port)) return null;
  const child = spawn('npm', ['run', 'dev', '--', '--host', '127.0.0.1', '--port', String(port)], {
    cwd,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, BROWSER: 'none' },
  });
  for (let i = 0; i < 90; i++) {
    await sleep(500);
    if (await portOpen(port)) return child;
  }
  child.kill('SIGTERM');
  throw new Error(`vite failed on ${port}`);
}

function ensureMainWorktree() {
  const root = process.cwd();
  if (process.env.SCORMA_MAIN_CWD && fs.existsSync(path.join(process.env.SCORMA_MAIN_CWD, 'package.json'))) {
    return process.env.SCORMA_MAIN_CWD;
  }
  const wt = path.join('/tmp', 'scorma-main-lighting-baseline');
  execSync('git fetch origin main', { cwd: root, stdio: 'pipe' });
  if (fs.existsSync(path.join(wt, 'package.json'))) {
    execSync('git fetch origin main && git reset --hard origin/main', { cwd: wt, stdio: 'pipe' });
  } else {
    try { execSync(`git worktree remove -f "${wt}"`, { cwd: root, stdio: 'pipe' }); } catch { /* */ }
    try { fs.rmSync(wt, { recursive: true, force: true }); } catch { /* */ }
    execSync(`git worktree add --detach "${wt}" origin/main`, { cwd: root, stdio: 'inherit' });
  }
  if (!fs.existsSync(path.join(wt, 'node_modules'))) {
    const branchNm = path.join(root, 'node_modules');
    if (fs.existsSync(branchNm)) {
      try { fs.symlinkSync(branchNm, path.join(wt, 'node_modules'), 'dir'); }
      catch { execSync('npm ci --ignore-scripts', { cwd: wt, stdio: 'inherit' }); }
    } else {
      execSync('npm ci --ignore-scripts', { cwd: wt, stdio: 'inherit' });
    }
  }
  return wt;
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
    const rq = window.__scorma?.getRenderQuality?.();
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
      qualityStep: rq?.qualityStep ?? null,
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

async function runSuite(browser, url, tag) {
  const results = [];
  const cases = [
    { label: `${tag}-1920-auto`, w: 1920, h: 1080, graphics: 'auto' },
    { label: `${tag}-1366-auto`, w: 1366, h: 768, graphics: 'auto' },
    { label: `${tag}-1920-perf`, w: 1920, h: 1080, graphics: 'performance' },
  ];
  for (const c of cases) {
    const ctx = await browser.newContext({ viewport: { width: c.w, height: c.h }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const save = structuredClone(SAVE);
    save.settings.graphics = c.graphics;
    await page.addInitScript((s) => localStorage.setItem('scorma.save.v1', JSON.stringify(s)), save);
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForTimeout(700);
    // Branch only: force graphics mode after boot (main ignores).
    // Freeze Auto at qualityStep 0 so SwiftShader FPS stepping cannot shrink
    // the canvas mid-benchmark (keeps Auto cases comparable across runs).
    if (tag === 'branch') {
      await page.evaluate((m) => {
        const sc = window.__scorma;
        if (sc?.save?.data?.settings) sc.save.data.settings.graphics = m;
        const rq = sc.getRenderQuality?.();
        if (rq) {
          rq.qualityStep = 0;
          rq.updateAutoFps = () => null;
          rq.resetAutoHysteresis?.();
        }
        sc.refreshRenderQuality?.({ reason: 'settings', force: true, qualityStep: 0 });
      }, c.graphics);
      await page.waitForTimeout(400);
    }
    results.push(await measure(page, c.label));
    await ctx.close();
  }
  return results;
}

const repoRoot = process.cwd();
let mainChild = null;
let branchChild = null;
const mainWt = ensureMainWorktree();
if (!mainWt || path.resolve(mainWt) === path.resolve(repoRoot)) {
  throw new Error('main worktree must be a separate checkout');
}
const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--ignore-gpu-blocklist'],
});
let mainResults = [];
let branchResults = [];
try {
  mainChild = await ensureVite(MAIN_PORT, mainWt);
  branchChild = await ensureVite(BRANCH_PORT, repoRoot);
  mainResults = await runSuite(browser, MAIN_URL, 'main');
  branchResults = await runSuite(browser, BRANCH_URL, 'branch');
} finally {
  await browser.close();
  if (branchChild) branchChild.kill('SIGTERM');
  if (mainChild) mainChild.kill('SIGTERM');
}

const env = {
  note: 'Headless Chromium + SwiftShader on Cloud Agent Linux VM — not a school Windows laptop GPU.',
  compareHint: 'main always uses 960×540 backing. This branch Auto uses native CSS×DPR backing (capped 1080p) with a fixed 960×540 darkness mask scaled under camera zoom; Performance matches main at 960×540. Numbers are relative only.',
  mainRef: 'origin/main',
  branchRef: execSync('git rev-parse --short HEAD', { cwd: repoRoot }).toString().trim(),
};
const report = { env, main: mainResults, branch: branchResults };
fs.writeFileSync(path.join(OUT, 'fps-compare-report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
console.log('fps-compare: ok');
