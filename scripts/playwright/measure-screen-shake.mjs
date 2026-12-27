/**
 * Measure on-screen camera shake amplitude across graphics modes / viewports.
 *
 * Samples Phaser shakeEffect._offsetX/Y during a controlled fx.shake(), converts
 * canvas offsets to CSS pixels via Scale.FIT, and reports peak |offset|.
 *
 * Also probes mid-shake Auto→Performance resolution switch.
 *
 * Env:
 *   SCORMA_URL — default http://127.0.0.1:5173/scorma-crawler/?debug=1
 *
 * Artifacts: /opt/cursor/artifacts/shake-measure-report.json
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
  console.log('measure-screen-shake: skip playwright (not installed)');
  process.exit(0);
}

const OUT = resolveArtifactsDir();
const PORT = 5173;
const URL = process.env.SCORMA_URL
  || `http://127.0.0.1:${PORT}/scorma-crawler/?debug=1`;

const INTENSITY = 0.012;
const DURATION_MS = 400;

const SAVE = {
  version: 3,
  name: 'ShakeProbe',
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
  settings: { sound: false, shake: true, lowFx: false, graphics: 'auto' },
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

async function waitRaid(page) {
  for (let i = 0; i < 80; i++) {
    await page.waitForTimeout(250);
    const ok = await page.evaluate(() => {
      const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
      return !!(raid?.me && raid?.fx);
    });
    if (ok) return true;
  }
  return false;
}

async function freezeRenderQuality(page, mode) {
  await page.evaluate((m) => {
    const sc = window.__scorma;
    if (sc?.save?.data?.settings) sc.save.data.settings.graphics = m;
    const raw = JSON.parse(localStorage.getItem('scorma.save.v1') || '{}');
    raw.settings = { ...(raw.settings || {}), graphics: m, shake: true, lowFx: false };
    localStorage.setItem('scorma.save.v1', JSON.stringify(raw));
    const rq = sc.getRenderQuality?.();
    if (rq) {
      rq.qualityStep = 0;
      rq.updateAutoFps = () => null;
      rq.resetAutoHysteresis?.();
    }
    sc.refreshRenderQuality?.({ reason: 'settings', force: true, qualityStep: 0 });
  }, mode);
  await page.waitForTimeout(300);
}

async function enterRaid(page, graphics) {
  await freezeRenderQuality(page, graphics);
  await page.evaluate(() => {
    window.__scorma?.app?.soloRaid?.('training', { trainingMonsters: false, freeKit: true });
  });
  if (!(await waitRaid(page))) throw new Error('raid did not start');
  await freezeRenderQuality(page, graphics);
  await page.evaluate(() => {
    const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
    if (!raid?.me) return;
    raid.cameras?.main?.stopFollow?.();
    raid.cameras?.main?.centerOn?.(raid.me.x, raid.me.y);
  });
  await page.waitForTimeout(200);
}

/**
 * Sample peak canvas + CSS shake offsets during fx.shake.
 * Optionally flip graphics mid-shake.
 */
async function measureShake(page, { graphics, switchTo = null, intensity = INTENSITY, durationMs = DURATION_MS }) {
  await freezeRenderQuality(page, graphics);
  return page.evaluate(async ({ intensity, durationMs, switchTo }) => {
    const sc = window.__scorma;
    const game = sc.game;
    const raid = game.scene.getScene('Raid');
    const cam = raid.cameras.main;
    const fx = raid.fx;
    const canvas = game.canvas;
    const cssW = canvas.clientWidth || canvas.width;
    const cssScale = cssW / (game.scale?.width || canvas.width);

    // Deterministic peak: temporarily force max offset each frame via intensity path.
    // We still sample real _offsetX/_offsetY Phaser writes.
    const samples = [];
    const t0 = performance.now();
    fx.shake(intensity, durationMs);

    const sampleOnce = () => {
      const se = cam.shakeEffect;
      const ox = se?._offsetX || 0;
      const oy = se?._offsetY || 0;
      samples.push({
        t: performance.now() - t0,
        ox,
        oy,
        cssOx: ox * cssScale,
        cssOy: oy * cssScale,
        zoom: cam.zoom,
        width: cam.width,
        intensityX: se?.intensity?.x,
        running: !!se?.isRunning,
      });
    };

    sampleOnce();
    let switched = false;
    await new Promise((resolve) => {
      const tick = () => {
        sampleOnce();
        const elapsed = performance.now() - t0;
        if (switchTo && !switched && elapsed > durationMs * 0.25) {
          switched = true;
          if (sc.save?.data?.settings) sc.save.data.settings.graphics = switchTo;
          const rq = sc.getRenderQuality?.();
          if (rq) {
            rq.qualityStep = 0;
            rq.updateAutoFps = () => null;
          }
          sc.refreshRenderQuality?.({ reason: 'settings', force: true, qualityStep: 0 });
        }
        if (elapsed < durationMs + 80) requestAnimationFrame(tick);
        else resolve();
      };
      requestAnimationFrame(tick);
    });

    const peakCanvas = samples.reduce((m, s) => Math.max(m, Math.hypot(s.ox, s.oy)), 0);
    const peakCss = samples.reduce((m, s) => Math.max(m, Math.hypot(s.cssOx, s.cssOy)), 0);
    const meanCss = samples.length
      ? samples.reduce((a, s) => a + Math.hypot(s.cssOx, s.cssOy), 0) / samples.length
      : 0;
    const mid = samples.find((s) => s.t >= durationMs * 0.2) || samples[0];
    const late = samples[samples.length - 1];

    // Theoretical max CSS amp for uniform random: intensity * width * zoom * cssScale
    // = intensity_eff * zoom * cssW
    const eff = mid?.intensityX ?? intensity;
    const theoryCss = Math.abs(eff) * (mid?.zoom || cam.zoom) * cssW;

    return {
      graphics: sc.save?.data?.settings?.graphics,
      zoom: cam.zoom,
      camW: cam.width,
      scaleW: game.scale.width,
      cssW,
      cssScale,
      peakCanvas,
      peakCss,
      meanCss,
      theoryCss,
      intensityStart: samples[0]?.intensityX,
      intensityMid: mid?.intensityX,
      intensityEnd: late?.intensityX,
      zoomStart: samples[0]?.zoom,
      zoomEnd: late?.zoom,
      switched,
      sampleCount: samples.length,
    };
  }, { intensity, durationMs, switchTo });
}

const CASES = [
  { label: '1920-auto', w: 1920, h: 1080, graphics: 'auto' },
  { label: '1920-perf', w: 1920, h: 1080, graphics: 'performance' },
  { label: '1366-auto', w: 1366, h: 768, graphics: 'auto' },
  { label: '1366-perf', w: 1366, h: 768, graphics: 'performance' },
];

const vite = await ensureVite(PORT, process.cwd());
const browser = await chromium.launch({
  headless: true,
  args: ['--use-gl=swiftshader', '--ignore-gpu-blocklist'],
});

const report = {
  intensity: INTENSITY,
  durationMs: DURATION_MS,
  // v3.5.0 baseline at zoom=2, unnormalized: peakCss ≈ I * zoom * cssW (FIT full-bleed)
  v350TheoryCssAt1920: INTENSITY * 2 * 1920,
  halfV350TheoryCssAt1920: INTENSITY * 2 * 1920 * 0.5,
  cases: [],
  modeSwitch: null,
};

try {
  for (const c of CASES) {
    const page = await browser.newPage({
      viewport: { width: c.w, height: c.h },
      deviceScaleFactor: 1,
    });
    const save = structuredClone(SAVE);
    save.settings.graphics = c.graphics;
    await page.addInitScript((s) => localStorage.setItem('scorma.save.v1', JSON.stringify(s)), save);
    await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => !!window.__scorma?.game, null, { timeout: 30000 });
    await enterRaid(page, c.graphics);
    const m = await measureShake(page, { graphics: c.graphics });
    report.cases.push({ label: c.label, viewport: { w: c.w, h: c.h }, ...m });
    console.log(
      `${c.label}: peakCss=${m.peakCss.toFixed(2)} theoryCss=${m.theoryCss.toFixed(2)} `
      + `zoom=${m.zoom.toFixed(3)} intensity=${m.intensityMid?.toFixed(5)}`,
    );
    await page.close();
  }

  // Mid-shake Auto → Performance at 1920
  {
    const page = await browser.newPage({
      viewport: { width: 1920, height: 1080 },
      deviceScaleFactor: 1,
    });
    const save = structuredClone(SAVE);
    save.settings.graphics = 'auto';
    await page.addInitScript((s) => localStorage.setItem('scorma.save.v1', JSON.stringify(s)), save);
    await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => !!window.__scorma?.game, null, { timeout: 30000 });
    await enterRaid(page, 'auto');
    const m = await measureShake(page, {
      graphics: 'auto',
      switchTo: 'performance',
      durationMs: 800,
    });
    report.modeSwitch = m;
    console.log(
      `mode-switch auto→perf: peakCss=${m.peakCss.toFixed(2)} `
      + `zoom ${m.zoomStart?.toFixed(2)}→${m.zoomEnd?.toFixed(2)} `
      + `I ${m.intensityStart?.toFixed(5)}→${m.intensityEnd?.toFixed(5)}`,
    );
    await page.close();
  }
} finally {
  await browser.close();
  if (vite) vite.kill('SIGTERM');
}

const outPath = path.join(OUT, 'shake-measure-report.json');
fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
console.log('wrote', outPath);

// Consistency checks (on-screen peak should be similar across modes at same CSS width)
const by1920 = report.cases.filter((c) => c.viewport.w === 1920);
if (by1920.length === 2) {
  const [a, b] = by1920;
  const ratio = a.theoryCss / b.theoryCss;
  console.log(`1920 theoryCss ratio ${a.label}/${b.label} = ${ratio.toFixed(3)} (want ~1)`);
}
const target = report.halfV350TheoryCssAt1920;
for (const c of report.cases.filter((x) => x.viewport.w === 1920)) {
  const r = c.theoryCss / target;
  console.log(`${c.label} vs half-v3.5.0 theory: ${r.toFixed(3)}×`);
}
