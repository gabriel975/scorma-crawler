/**
 * Visual regression: raid darkness mask must stay centered on the player
 * across backing sizes (Performance 960, Auto 1366, Auto 1920), after resize,
 * graphics mode switches, and re-entry.
 *
 * Env: SCORMA_URL (default http://127.0.0.1:5173/scorma-crawler/?debug=1)
 * Artifacts: /opt/cursor/artifacts/lighting-align-*.png + report JSON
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
  console.log('lighting-align-e2e: skip playwright (not installed)');
  process.exit(0);
}

const OUT = resolveArtifactsDir();
const BASE = process.env.SCORMA_URL || 'http://127.0.0.1:5173/scorma-crawler/?debug=1';
const DEV_PORT = Number(new URL(BASE).port || 5173);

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
  console.log('starting vite…');
  const child = spawn('npm', ['run', 'dev', '--', '--host', '127.0.0.1', '--port', String(DEV_PORT)], {
    cwd: process.cwd(),
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  for (let i = 0; i < 60; i++) {
    await sleep(500);
    if (await portOpen(DEV_PORT)) {
      console.log('vite ready');
      return child;
    }
  }
  child.kill('SIGTERM');
  throw new Error('vite failed to start');
}

async function waitRaid(page) {
  for (let i = 0; i < 60; i++) {
    await page.waitForTimeout(250);
    const ok = await page.evaluate(() => {
      const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
      return !!(raid?.me && raid?.darkRT && raid?.vision?.cone?.length);
    });
    if (ok) return true;
  }
  return false;
}

async function enterRaid(page) {
  await page.evaluate(() => {
    const app = window.__scorma?.app;
    if (app?.soloRaid) app.soloRaid('training', { trainingMonsters: false, freeKit: true });
  });
  if (!(await waitRaid(page))) throw new Error('raid did not start');
  // Aim up + snap camera so follow-lerp settle doesn't skew lighting samples.
  await page.evaluate(() => {
    const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
    if (raid?.me) {
      raid.me.aim = -Math.PI / 2;
      raid.cameras?.main?.centerOn?.(raid.me.x, raid.me.y);
    }
  });
  await page.waitForTimeout(500);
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
  await page.evaluate((m) => {
    const sc = window.__scorma;
    if (sc?.save?.data?.settings) sc.save.data.settings.graphics = m;
    const raw = JSON.parse(localStorage.getItem('scorma.save.v1') || '{}');
    raw.settings = { ...(raw.settings || {}), graphics: m };
    localStorage.setItem('scorma.save.v1', JSON.stringify(raw));
    // Must use the bundled singleton (dynamic import would be a separate module).
    sc.refreshRenderQuality?.({ reason: 'settings', force: true });
  }, mode);
  await page.waitForTimeout(600);
}

async function sampleLighting(page) {
  return page.evaluate(() => {
    const sc = window.__scorma;
    const game = sc?.game;
    const raid = game?.scene?.getScene?.('Raid');
    const cam = raid?.cameras?.main;
    const me = raid?.me;
    const rt = raid?.darkRT;
    if (!raid || !cam || !me || !rt) return { ok: false };

    const zoom = cam.zoom || 1;
    const maskZoom = raid._lightMaskScale || 2;
    const wvx = cam.worldView?.x ?? 0;
    const wvy = cam.worldView?.y ?? 0;
    const mx = (me.x - wvx) * maskZoom;
    const my = (me.y - wvy) * maskZoom;
    const maskCx = (rt.width || 960) / 2;
    const maskCy = (rt.height || 540) / 2;
    const maskErrX = mx - maskCx;
    const maskErrY = my - maskCy;

    const canvas = game.canvas;
    const cssW = canvas.clientWidth || canvas.width;
    const cssH = canvas.clientHeight || canvas.height;
    const rq = sc.getRenderQuality?.();
    return {
      ok: true,
      canvasW: game.scale?.width,
      canvasH: game.scale?.height,
      zoom,
      maskZoom,
      rtW: rt.width,
      rtH: rt.height,
      rtScaleX: rt.scaleX,
      rtX: rt.x,
      rtY: rt.y,
      camW: cam.width,
      camH: cam.height,
      maskErrX,
      maskErrY,
      // World-space error (mask pixels / maskZoom) — ~1 tile of follow/floor bias is OK.
      worldErrX: maskErrX / maskZoom,
      worldErrY: maskErrY / maskZoom,
      qualityStep: rq?.qualityStep,
      graphics: sc?.save?.data?.settings?.graphics,
      cssW,
      cssH,
    };
  });
}

/** Read PNG and compare upper/lower luminance around frame center. */
async function analyzeShot(pngPath) {
  const data = fs.readFileSync(pngPath);
  // Minimal PNG reader (RGBA/RGB, non-interlaced)
  const zlib = await import('zlib');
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
  const cx0 = Math.floor(w * 0.35);
  const cx1 = Math.floor(w * 0.65);
  const cy0 = Math.floor(h * 0.2);
  const cy1 = Math.floor(h * 0.8);
  const mid = Math.floor((cy0 + cy1) / 2);
  const mean = (y0, y1) => {
    let s = 0;
    let n = 0;
    for (let y = y0; y < y1; y++) {
      const row = rows[y];
      for (let x = cx0; x < cx1; x++) {
        const o = x * bpp;
        s += (row[o] + row[o + 1] + row[o + 2]) / 3;
        n += 1;
      }
    }
    return s / n;
  };
  const upper = mean(cy0, mid);
  const lower = mean(mid, cy1);
  // Center-column lit mid
  const lums = [];
  for (let y = 0; y < h; y++) {
    const row = rows[y];
    const o = Math.floor(w / 2) * bpp;
    lums.push((row[o] + row[o + 1] + row[o + 2]) / 3);
  }
  const lit = lums.map((v, yi) => (v > 30 ? yi : -1)).filter((yi) => yi >= 0);
  const litMid = lit.length ? (lit[0] + lit[lit.length - 1]) / 2 : h / 2;
  return {
    w, h, upper, lower, ratio: lower / Math.max(upper, 1),
    litMid, frameMid: h / 2, litOffset: litMid - h / 2,
  };
}

function assertAlign(label, sample, shot) {
  const errs = [];
  if (!sample?.ok) errs.push(`${label}: sample failed`);
  // Camera follow lerp + worldView floor: allow ~1.5 tiles in world space.
  if (Math.abs(sample.worldErrX) > 24) errs.push(`${label}: worldErrX=${sample.worldErrX.toFixed(1)}`);
  if (Math.abs(sample.worldErrY) > 24) errs.push(`${label}: worldErrY=${sample.worldErrY.toFixed(1)}`);
  // Overlay cam zoom=1: mask is 1:1 with the Phaser canvas.
  if (Math.abs(sample.rtW - sample.canvasW) > 2 || Math.abs(sample.rtH - sample.canvasH) > 2) {
    errs.push(`${label}: mask ${sample.rtW}x${sample.rtH} vs canvas ${sample.canvasW}x${sample.canvasH}`);
  }
  if (Math.abs(sample.rtScaleX - 1) > 0.05) {
    errs.push(`${label}: rtScaleX=${sample.rtScaleX} want 1`);
  }
  // Only judge litOffset when the game canvas fills the screenshot (no letterbox).
  const fillsFrame = Math.abs((sample.cssW || 0) - shot.w) < 8
    && Math.abs((sample.canvasW || 0) - shot.w) < 8;
  if (fillsFrame && shot.litOffset > shot.h * 0.18) {
    errs.push(`${label}: litOffset=${shot.litOffset.toFixed(0)} downward (frame ${shot.h})`);
  }
  if (fillsFrame && shot.upper < 8 && shot.lower > 25) {
    errs.push(`${label}: upper too dark (${shot.upper.toFixed(1)}) vs lower ${shot.lower.toFixed(1)}`);
  }
  return errs;
}

const child = await ensureDev();
const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--ignore-gpu-blocklist'],
});
const report = [];
const allErrs = [];

try {
  const cases = [
    { label: '1920-auto', w: 1920, h: 1080, dpr: 1, graphics: 'auto' },
    { label: '1366-auto', w: 1366, h: 768, dpr: 1, graphics: 'auto' },
    { label: '1920-perf', w: 1920, h: 1080, dpr: 1, graphics: 'performance' },
  ];

  for (const c of cases) {
    const ctx = await browser.newContext({
      viewport: { width: c.w, height: c.h },
      deviceScaleFactor: c.dpr,
    });
    const page = await ctx.newPage();
    const save = structuredClone(SAVE);
    save.settings.graphics = c.graphics;
    await page.addInitScript((s) => {
      localStorage.setItem('scorma.save.v1', JSON.stringify(s));
    }, save);
    await page.goto(BASE, { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    await enterRaid(page);

    const sample = await sampleLighting(page);
    const shotPath = path.join(OUT, `lighting-align-${c.label}.png`);
    await page.screenshot({ path: shotPath });
    const shot = await analyzeShot(shotPath);
    const errs = assertAlign(c.label, sample, shot);
    allErrs.push(...errs);
    report.push({ ...c, sample, shot, errs, shotPath });

    if (c.label === '1920-auto') {
      // Resize down then up, then force Auto sharp (clears any FPS step from the shrink).
      await page.setViewportSize({ width: 1280, height: 720 });
      await page.waitForTimeout(500);
      await page.setViewportSize({ width: 1920, height: 1080 });
      await page.waitForTimeout(400);
      await setGraphics(page, 'auto');
      await page.evaluate(() => {
        const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
        if (raid?.me) {
          raid.me.aim = -Math.PI / 2;
          raid.cameras?.main?.centerOn?.(raid.me.x, raid.me.y);
        }
      });
      await page.waitForTimeout(500);
      const sampleR = await sampleLighting(page);
      const shotRPath = path.join(OUT, 'lighting-align-1920-after-resize.png');
      await page.screenshot({ path: shotRPath });
      const shotR = await analyzeShot(shotRPath);
      const eR = assertAlign('1920-after-resize', sampleR, shotR);
      allErrs.push(...eR);
      report.push({ label: '1920-after-resize', sample: sampleR, shot: shotR, errs: eR, shotPath: shotRPath });

      // Performance then back to Auto — canvas must return to sharp width
      await setGraphics(page, 'performance');
      const sampleP = await sampleLighting(page);
      if (sampleP.canvasW !== 960) {
        allErrs.push(`perf switch: canvasW=${sampleP.canvasW} want 960`);
      }
      await setGraphics(page, 'auto');
      await page.evaluate(() => {
        const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
        if (raid?.me) {
          raid.me.aim = -Math.PI / 2;
          raid.cameras?.main?.centerOn?.(raid.me.x, raid.me.y);
        }
      });
      await page.waitForTimeout(400);
      const sampleA = await sampleLighting(page);
      if (sampleA.canvasW < 1800) {
        allErrs.push(`auto restore: canvasW=${sampleA.canvasW} want ~1920`);
      }
      if (sampleA.qualityStep !== 0) {
        allErrs.push(`auto restore: qualityStep=${sampleA.qualityStep} want 0`);
      }
      const shotAPath = path.join(OUT, 'lighting-align-1920-after-auto-restore.png');
      await page.screenshot({ path: shotAPath });
      const shotA = await analyzeShot(shotAPath);
      const eA = assertAlign('1920-after-auto-restore', sampleA, shotA);
      allErrs.push(...eA);
      report.push({
        label: '1920-perf-then-auto',
        samplePerf: sampleP,
        sampleAuto: sampleA,
        shot: shotA,
        errs: eA,
        shotPath: shotAPath,
      });

      // Leave + re-enter
      await leaveRaid(page);
      await enterRaid(page);
      const sampleE = await sampleLighting(page);
      const shotEPath = path.join(OUT, 'lighting-align-1920-reenter.png');
      await page.screenshot({ path: shotEPath });
      const shotE = await analyzeShot(shotEPath);
      const eE = assertAlign('1920-reenter', sampleE, shotE);
      allErrs.push(...eE);
      report.push({ label: '1920-reenter', sample: sampleE, shot: shotE, errs: eE, shotPath: shotEPath });
    }

    await ctx.close();
  }
} finally {
  await browser.close();
  if (child) child.kill('SIGTERM');
}

const reportPath = path.join(OUT, 'lighting-align-report.json');
fs.writeFileSync(reportPath, JSON.stringify({ errs: allErrs, report }, null, 2));
console.log(JSON.stringify({ errs: allErrs, cases: report.map((r) => r.label) }, null, 2));
if (allErrs.length) {
  console.error('lighting-align-e2e FAIL');
  process.exit(1);
}
console.log('lighting-align-e2e: ok');
