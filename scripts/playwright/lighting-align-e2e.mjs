/**
 * Visual regression: raid lighting + camera alignment vs origin/main.
 *
 * Spins a worktree of origin/main and this branch under identical Training
 * Ground state (same map, spawn, aim, settled camera). Compares full-frame
 * screenshots so a broken overlay/mask approach fails hard.
 *
 * Cases: 1920 Auto, 1366 Auto, intermediate Auto (~1440), Performance,
 * after Perf→Auto, and after leave/re-enter.
 *
 * Env:
 *   SCORMA_URL          branch (default http://127.0.0.1:5173/scorma-crawler/?debug=1)
 *   SCORMA_MAIN_URL     main   (default http://127.0.0.1:5174/scorma-crawler/?debug=1)
 *   SKIP_MAIN_WORKTREE=1  if main is already served at SCORMA_MAIN_URL
 *
 * Artifacts: /opt/cursor/artifacts/lighting-align-*.png + report JSON
 */
import fs from 'fs';
import path from 'path';
import { spawn, execSync } from 'child_process';
import { setTimeout as sleep } from 'timers/promises';
import { createRequire } from 'module';
import { resolveArtifactsDir } from '../artifactsDir.mjs';

const require = createRequire(import.meta.url);
const zlib = require('zlib');

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch {
  console.log('lighting-align-e2e: skip playwright (not installed)');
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
  name: 'LightAlign',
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
    quick1: { uid: 'q1', id: 'c_bandage', qty: 1 },
    quick2: null,
    quick3: null,
    quick4: null,
    quick5: null,
    quick6: null,
    bag: [],
    safe: [],
  },
  settings: { sound: false, shake: false, lowFx: true, graphics: 'auto' },
  journal: {},
  quests: {},
  blueprints: [],
  meta: {},
};

/** Max allowed player screen-position delta vs main (viewport pixels). */
const PLAYER_POS_TOL_PX = 18;
/** Max allowed lit-region midpoint delta vs main (viewport pixels). */
const LIT_MID_TOL_PX = 36;
/** Max mean abs luminance delta in rings around the player (0–255). */
const RING_LUM_TOL = 22;
/** Max fraction of ring samples that disagree lit/dark classification. */
const RING_CLASS_TOL = 0.18;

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
  console.log(`starting vite on ${port} (${cwd})…`);
  const child = spawn('npm', ['run', 'dev', '--', '--host', '127.0.0.1', '--port', String(port)], {
    cwd,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, BROWSER: 'none' },
  });
  for (let i = 0; i < 90; i++) {
    await sleep(500);
    if (await portOpen(port)) {
      console.log(`vite ready :${port}`);
      return child;
    }
  }
  child.kill('SIGTERM');
  throw new Error(`vite failed to start on ${port}`);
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
    try {
      execSync(`git worktree remove -f "${wt}"`, { cwd: root, stdio: 'pipe' });
    } catch { /* not registered */ }
    try { fs.rmSync(wt, { recursive: true, force: true }); } catch { /* ignore */ }
    execSync(`git worktree add --detach "${wt}" origin/main`, { cwd: root, stdio: 'inherit' });
  }
  // Reuse the branch install when possible (same lockfile major).
  const nm = path.join(wt, 'node_modules');
  if (!fs.existsSync(nm)) {
    const branchNm = path.join(root, 'node_modules');
    if (fs.existsSync(branchNm)) {
      try {
        fs.symlinkSync(branchNm, nm, 'dir');
      } catch {
        execSync('npm ci --ignore-scripts', { cwd: wt, stdio: 'inherit' });
      }
    } else {
      execSync('npm ci --ignore-scripts', { cwd: wt, stdio: 'inherit' });
    }
  }
  return wt;
}

async function waitRaid(page) {
  for (let i = 0; i < 80; i++) {
    await page.waitForTimeout(250);
    const ok = await page.evaluate(() => {
      const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
      return !!(raid?.me && raid?.darkRT && raid?.vision?.cone?.length);
    });
    if (ok) return true;
  }
  return false;
}

/** Shared settle: aim up, hard-center camera, wait for mask paint. */
async function settleRaid(page) {
  await page.evaluate(() => {
    const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
    if (!raid?.me) return;
    raid.me.aim = -Math.PI / 2;
    // Pin spawn so main/branch share the same world point (training map is fixed).
    const TILE = 16;
    const midX = 18;
    const midY = 14;
    const ox = -1 * 4;
    const oy = 1 * 6;
    const x = (midX + ox) * TILE + 8 - 7;
    const y = (midY + oy) * TILE + 8 - 7;
    raid.me.x = x;
    raid.me.y = y;
    if (raid.me.sprite) {
      raid.me.sprite.x = x;
      raid.me.sprite.y = y;
    }
    raid.cameras?.main?.stopFollow?.();
    raid.cameras?.main?.centerOn?.(x, y);
    // Force a vision refresh so cone matches the pinned pose.
    raid.updateVisibility?.();
  });
  await page.waitForTimeout(700);
  // Second center after preRender settle.
  await page.evaluate(() => {
    const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
    if (!raid?.me) return;
    raid.me.aim = -Math.PI / 2;
    raid.cameras?.main?.centerOn?.(raid.me.x, raid.me.y);
    raid.updateVisibility?.();
  });
  await page.waitForTimeout(400);
}

/** Freeze Auto quality so SwiftShader FPS stepping cannot shrink the canvas mid-test. */
async function freezeRenderQuality(page, mode) {
  await page.evaluate((m) => {
    const sc = window.__scorma;
    if (sc?.save?.data?.settings) sc.save.data.settings.graphics = m;
    const raw = JSON.parse(localStorage.getItem('scorma.save.v1') || '{}');
    raw.settings = { ...(raw.settings || {}), graphics: m };
    localStorage.setItem('scorma.save.v1', JSON.stringify(raw));
    const rq = sc.getRenderQuality?.();
    if (rq) {
      rq.qualityStep = 0;
      rq.updateAutoFps = () => null;
      rq.resetAutoHysteresis?.();
    }
    sc.refreshRenderQuality?.({ reason: 'settings', force: true, qualityStep: 0 });
  }, mode);
  await page.waitForTimeout(400);
}

async function enterRaid(page, graphics = 'auto') {
  await freezeRenderQuality(page, graphics);
  await page.evaluate(() => {
    const app = window.__scorma?.app;
    if (app?.soloRaid) app.soloRaid('training', { trainingMonsters: false, freeKit: true });
  });
  if (!(await waitRaid(page))) throw new Error('raid did not start');
  await freezeRenderQuality(page, graphics);
  await settleRaid(page);
}

async function leaveRaid(page) {
  await page.evaluate(() => {
    const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
    if (raid?.endTraining) raid.endTraining();
    else if (raid?.scene) raid.scene.stop();
    window.__scorma?.app?.menu?.();
  });
  await page.waitForTimeout(400);
}

async function setGraphics(page, mode) {
  await freezeRenderQuality(page, mode);
  await settleRaid(page);
}

async function sampleState(page) {
  return page.evaluate(() => {
    const sc = window.__scorma;
    const game = sc?.game;
    const raid = game?.scene?.getScene?.('Raid');
    const cam = raid?.cameras?.main;
    const me = raid?.me;
    const rt = raid?.darkRT;
    if (!raid || !cam || !me || !rt) return { ok: false };

    const zoom = cam.zoom || 1;
    const sx = (me.x - cam.worldView.x) * zoom;
    const sy = (me.y - cam.worldView.y) * zoom;
    // Map Phaser canvas pixels → CSS / screenshot pixels (Scale.FIT).
    const canvas = game.canvas;
    const cssW = canvas.clientWidth || canvas.width;
    const cssH = canvas.clientHeight || canvas.height;
    const rect = canvas.getBoundingClientRect();
    const scaleX = cssW / (game.scale?.width || canvas.width);
    const scaleY = cssH / (game.scale?.height || canvas.height);
    const playerScreenX = rect.left + sx * scaleX;
    const playerScreenY = rect.top + sy * scaleY;
    const rq = sc.getRenderQuality?.();
    return {
      ok: true,
      canvasW: game.scale?.width,
      canvasH: game.scale?.height,
      zoom,
      maskZoom: raid._lightMaskScale || 2,
      rtW: rt.width,
      rtH: rt.height,
      rtScaleX: rt.scaleX,
      rtX: rt.x,
      rtY: rt.y,
      camW: cam.width,
      camH: cam.height,
      worldX: me.x,
      worldY: me.y,
      aim: me.aim,
      playerCanvasX: sx,
      playerCanvasY: sy,
      playerScreenX,
      playerScreenY,
      canvasLeft: rect.left,
      canvasTop: rect.top,
      cssW,
      cssH,
      qualityStep: rq?.qualityStep ?? null,
      graphics: sc?.save?.data?.settings?.graphics,
      overlayCam: !!raid._overlayCam,
    };
  });
}

function readPng(pngPath) {
  const data = fs.readFileSync(pngPath);
  let i = 8;
  let w = 0;
  let h = 0;
  let ctype = 2;
  let idat = Buffer.alloc(0);
  while (i < data.length) {
    const ln = data.readUInt32BE(i); i += 4;
    const typ = data.slice(i, i + 4).toString('ascii'); i += 4;
    const chunk = data.slice(i, i + ln); i += ln; i += 4;
    if (typ === 'IHDR') {
      w = chunk.readUInt32BE(0);
      h = chunk.readUInt32BE(4);
      ctype = chunk[9];
    } else if (typ === 'IDAT') {
      idat = Buffer.concat([idat, chunk]);
    } else if (typ === 'IEND') break;
  }
  const raw = zlib.inflateSync(idat);
  const bpp = ctype === 6 ? 4 : 3;
  const stride = w * bpp;
  const rows = [];
  let idx = 0;
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < h; y++) {
    const filt = raw[idx++];
    const row = Buffer.from(raw.slice(idx, idx + stride));
    idx += stride;
    if (filt === 1) {
      for (let x = bpp; x < stride; x++) row[x] = (row[x] + row[x - bpp]) & 255;
    } else if (filt === 2) {
      for (let x = 0; x < stride; x++) row[x] = (row[x] + prev[x]) & 255;
    } else if (filt === 3) {
      for (let x = 0; x < stride; x++) {
        const left = x >= bpp ? row[x - bpp] : 0;
        row[x] = (row[x] + ((left + prev[x]) >> 1)) & 255;
      }
    } else if (filt === 4) {
      for (let x = 0; x < stride; x++) {
        const a = x >= bpp ? row[x - bpp] : 0;
        const b = prev[x];
        const c = x >= bpp ? prev[x - bpp] : 0;
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        const pr = (pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c);
        row[x] = (row[x] + pr) & 255;
      }
    } else if (filt !== 0) {
      throw new Error(`bad filter ${filt}`);
    }
    rows.push(row);
    prev = row;
  }
  return { w, h, bpp, rows };
}

function lumAt(img, x, y) {
  const xx = Math.max(0, Math.min(img.w - 1, x | 0));
  const yy = Math.max(0, Math.min(img.h - 1, y | 0));
  const o = xx * img.bpp;
  const row = img.rows[yy];
  return (row[o] + row[o + 1] + row[o + 2]) / 3;
}

function analyzeAroundPlayer(img, playerX, playerY) {
  const { w, h } = img;
  const px = Math.round(playerX);
  const py = Math.round(playerY);
  // Center-column lit span (ignore HUD bands).
  const y0 = Math.floor(h * 0.08);
  const y1 = Math.floor(h * 0.88);
  const col = Math.max(0, Math.min(w - 1, px));
  const litYs = [];
  for (let y = y0; y < y1; y++) {
    if (lumAt(img, col, y) > 32) litYs.push(y);
  }
  const litMid = litYs.length ? (litYs[0] + litYs[litYs.length - 1]) / 2 : h / 2;

  // Cardinal samples relative to player (viewport space).
  const radii = [40, 80, 120, 160];
  const dirs = [
    ['up', 0, -1],
    ['down', 0, 1],
    ['left', -1, 0],
    ['right', 1, 0],
  ];
  const rings = {};
  for (const [name, dx, dy] of dirs) {
    rings[name] = radii.map((r) => lumAt(img, px + dx * r, py + dy * r));
  }

  // Local mean above / below / left / right of player.
  const band = (x0, x1, yA, yB) => {
    let s = 0;
    let n = 0;
    for (let y = yA; y < yB; y++) {
      for (let x = x0; x < x1; x++) {
        s += lumAt(img, x, y);
        n += 1;
      }
    }
    return n ? s / n : 0;
  };
  const bx = 90;
  const by = 70;
  const above = band(px - bx, px + bx, py - by * 2, py - 10);
  const below = band(px - bx, px + bx, py + 10, py + by * 2);
  const left = band(px - bx * 2, px - 10, py - by, py + by);
  const right = band(px + 10, px + bx * 2, py - by, py + by);

  return {
    w, h, px, py,
    litMid,
    litOffset: litMid - py,
    frameMid: h / 2,
    above, below, left, right,
    rings,
    verticalBias: below - above,
    horizontalBias: right - left,
  };
}

function compareToMain(label, mainSample, branchSample, mainShot, branchShot) {
  const errs = [];
  if (!mainSample?.ok) errs.push(`${label}: main sample failed`);
  if (!branchSample?.ok) errs.push(`${label}: branch sample failed`);
  if (errs.length) return errs;

  const dx = branchSample.playerScreenX - mainSample.playerScreenX;
  const dy = branchSample.playerScreenY - mainSample.playerScreenY;
  if (Math.hypot(dx, dy) > PLAYER_POS_TOL_PX) {
    errs.push(`${label}: player screen delta (${dx.toFixed(1)},${dy.toFixed(1)}) > ${PLAYER_POS_TOL_PX}px`);
  }

  // Mask must stay at main's 960×540 (or Performance canvas == mask when zoom=2).
  if (branchSample.rtW !== 960 || branchSample.rtH !== 540) {
    errs.push(`${label}: branch mask ${branchSample.rtW}x${branchSample.rtH} want 960x540`);
  }
  if (branchSample.overlayCam) {
    errs.push(`${label}: overlay camera still present`);
  }
  if (Math.abs((branchSample.maskZoom || 0) - 2) > 0.01) {
    errs.push(`${label}: maskZoom=${branchSample.maskZoom} want 2`);
  }

  const litDelta = Math.abs(branchShot.litMid - mainShot.litMid);
  if (litDelta > LIT_MID_TOL_PX) {
    errs.push(`${label}: litMid delta ${litDelta.toFixed(0)} (branch ${branchShot.litMid.toFixed(0)} vs main ${mainShot.litMid.toFixed(0)})`);
  }

  // Cardinal ring classification: lit if lum>28.
  let disagree = 0;
  let total = 0;
  let absSum = 0;
  for (const dir of ['up', 'down', 'left', 'right']) {
    const a = mainShot.rings[dir];
    const b = branchShot.rings[dir];
    for (let i = 0; i < a.length; i++) {
      total += 1;
      absSum += Math.abs(a[i] - b[i]);
      const mainLit = a[i] > 28;
      const branchLit = b[i] > 28;
      if (mainLit !== branchLit) disagree += 1;
    }
  }
  const meanAbs = absSum / Math.max(1, total);
  const classFrac = disagree / Math.max(1, total);
  if (meanAbs > RING_LUM_TOL) {
    errs.push(`${label}: ring meanAbsLum=${meanAbs.toFixed(1)} > ${RING_LUM_TOL}`);
  }
  if (classFrac > RING_CLASS_TOL) {
    errs.push(`${label}: ring lit/dark disagree ${(classFrac * 100).toFixed(0)}% > ${RING_CLASS_TOL * 100}%`);
  }

  // Main illuminates above the player; a dark band directly above with a floating
  // lit patch farther up is the classic broken-mask signature.
  if (mainShot.above > 25 && branchShot.above < 12 && branchShot.below > 20) {
    errs.push(`${label}: above-player dark while main is lit (above ${branchShot.above.toFixed(1)} vs main ${mainShot.above.toFixed(1)})`);
  }
  if (mainShot.left > 25 && branchShot.left < 12 && branchShot.right > 20) {
    errs.push(`${label}: left-of-player dark while main is lit (left ${branchShot.left.toFixed(1)} vs main ${mainShot.left.toFixed(1)})`);
  }

  return errs;
}

async function captureCase(browser, url, c, tag) {
  const ctx = await browser.newContext({
    viewport: { width: c.w, height: c.h },
    deviceScaleFactor: c.dpr || 1,
  });
  const page = await ctx.newPage();
  const save = structuredClone(SAVE);
  save.settings.graphics = c.graphics;
  await page.addInitScript((s) => {
    localStorage.setItem('scorma.save.v1', JSON.stringify(s));
  }, save);
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  await enterRaid(page, c.graphics);
  const sample = await sampleState(page);
  const shotPath = path.join(OUT, `lighting-align-${tag}-${c.label}.png`);
  await page.screenshot({ path: shotPath, fullPage: false });
  const img = readPng(shotPath);
  const shot = analyzeAroundPlayer(img, sample.playerScreenX, sample.playerScreenY);
  const result = { sample, shot, shotPath, page, ctx };
  return result;
}

async function closeCapture(cap) {
  try { await cap.ctx.close(); } catch { /* ignore */ }
}

// --- run ---
const repoRoot = process.cwd();
let mainWt = null;
let mainChild = null;
let branchChild = null;
const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--ignore-gpu-blocklist'],
});
const report = [];
const allErrs = [];

try {
  mainWt = ensureMainWorktree();
  if (!mainWt || path.resolve(mainWt) === path.resolve(repoRoot)) {
    throw new Error('main worktree must be a separate checkout — refusing to compare branch to itself');
  }
  // Verify the main server will not serve this branch's sharp-render code.
  if (fs.existsSync(path.join(mainWt, 'src/systems/renderQuality.js'))) {
    throw new Error(`main worktree unexpectedly has renderQuality.js at ${mainWt}`);
  }
  mainChild = await ensureVite(MAIN_PORT, mainWt);
  branchChild = await ensureVite(BRANCH_PORT, repoRoot);

  const cases = [
    { label: '1920-auto', w: 1920, h: 1080, dpr: 1, graphics: 'auto' },
    { label: '1366-auto', w: 1366, h: 768, dpr: 1, graphics: 'auto' },
    { label: '1440-auto', w: 1440, h: 810, dpr: 1, graphics: 'auto' },
    { label: '1920-perf', w: 1920, h: 1080, dpr: 1, graphics: 'performance' },
  ];

  for (const c of cases) {
    const mainCap = await captureCase(browser, MAIN_URL, c, 'main');
    const branchCap = await captureCase(browser, BRANCH_URL, c, 'branch');
    const errs = compareToMain(c.label, mainCap.sample, branchCap.sample, mainCap.shot, branchCap.shot);
    allErrs.push(...errs);
    report.push({
      label: c.label,
      errs,
      main: { sample: mainCap.sample, shot: mainCap.shot, shotPath: mainCap.shotPath },
      branch: { sample: branchCap.sample, shot: branchCap.shot, shotPath: branchCap.shotPath },
    });
    console.log(c.label, errs.length ? `FAIL ${errs.join('; ')}` : 'ok',
      `playerΔ=(${(branchCap.sample.playerScreenX - mainCap.sample.playerScreenX).toFixed(1)},${(branchCap.sample.playerScreenY - mainCap.sample.playerScreenY).toFixed(1)})`,
      `litMidΔ=${(branchCap.shot.litMid - mainCap.shot.litMid).toFixed(0)}`);
    await closeCapture(mainCap);
    await closeCapture(branchCap);
  }

  // Mode switch + re-enter on branch, still compared to a fresh main Auto baseline.
  {
    const c = { label: '1920-after-mode-switch', w: 1920, h: 1080, dpr: 1, graphics: 'auto' };
    const mainCap = await captureCase(browser, MAIN_URL, c, 'main');
    const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const save = structuredClone(SAVE);
    save.settings.graphics = 'auto';
    await page.addInitScript((s) => localStorage.setItem('scorma.save.v1', JSON.stringify(s)), save);
    await page.goto(BRANCH_URL, { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    await enterRaid(page, 'auto');
    await setGraphics(page, 'performance');
    await setGraphics(page, 'auto');
    const sample = await sampleState(page);
    if ((sample.canvasW || 0) < 1800) {
      allErrs.push(`mode-switch: canvasW=${sample.canvasW} want ~1920 after Auto restore`);
    }
    if (sample.qualityStep != null && sample.qualityStep !== 0) {
      allErrs.push(`mode-switch: qualityStep=${sample.qualityStep} want 0`);
    }
    const shotPath = path.join(OUT, 'lighting-align-branch-1920-after-mode-switch.png');
    await page.screenshot({ path: shotPath });
    const shot = analyzeAroundPlayer(readPng(shotPath), sample.playerScreenX, sample.playerScreenY);
    const errs = compareToMain('1920-after-mode-switch', mainCap.sample, sample, mainCap.shot, shot);
    allErrs.push(...errs);
    report.push({ label: '1920-after-mode-switch', errs, main: { sample: mainCap.sample, shot: mainCap.shot, shotPath: mainCap.shotPath }, branch: { sample, shot, shotPath } });
    console.log('1920-after-mode-switch', errs.length ? `FAIL ${errs.join('; ')}` : 'ok');

    await leaveRaid(page);
    await enterRaid(page);
    const sampleR = await sampleState(page);
    const shotRPath = path.join(OUT, 'lighting-align-branch-1920-reenter.png');
    await page.screenshot({ path: shotRPath });
    const shotR = analyzeAroundPlayer(readPng(shotRPath), sampleR.playerScreenX, sampleR.playerScreenY);
    const eR = compareToMain('1920-reenter', mainCap.sample, sampleR, mainCap.shot, shotR);
    allErrs.push(...eR);
    report.push({ label: '1920-reenter', errs: eR, branch: { sample: sampleR, shot: shotR, shotPath: shotRPath } });
    console.log('1920-reenter', eR.length ? `FAIL ${eR.join('; ')}` : 'ok');

    await ctx.close();
    await closeCapture(mainCap);
  }
} finally {
  await browser.close();
  if (branchChild) branchChild.kill('SIGTERM');
  if (mainChild) mainChild.kill('SIGTERM');
}

const reportPath = path.join(OUT, 'lighting-align-report.json');
fs.writeFileSync(reportPath, JSON.stringify({ errs: allErrs, report }, null, 2));
console.log(JSON.stringify({ errs: allErrs, cases: report.map((r) => r.label) }, null, 2));
if (allErrs.length) {
  console.error('lighting-align-e2e FAIL');
  process.exit(1);
}
console.log('lighting-align-e2e: ok');
