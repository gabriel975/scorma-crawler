/**
 * Runtime regression: second-raid Scrap SMG trails must not throw
 *   Cannot read properties of undefined (reading 'sys')
 * from AnimJuice.spawnTrail → Phaser setTexture.
 *
 * Env: SCORMA_URL (default http://127.0.0.1:4173/scorma-crawler/)
 * Screenshots: /opt/cursor/artifacts/anim-juice-*.png
 */
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { setTimeout as sleep } from 'timers/promises';
import { resolveArtifactsDir } from './artifactsDir.mjs';

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch (_) {
  console.log('test-anim-juice-runtime: skip playwright (not installed)');
  process.exit(0);
}

const OUT = resolveArtifactsDir();
const BASE = process.env.SCORMA_URL || 'http://127.0.0.1:4173/scorma-crawler/?debug=1';
const PREVIEW_PORT = 4173;

function isNoise(msg) {
  const s = String(msg || '');
  return /favicon|DevTools|Download the React|CursorBrowser|vite.*hmr|Failed to load resource.*favicon|AudioContext|WebGL|GL_|swiftshader|GroupMarkerNotSet|Autoplay|WebSocket connection/i.test(s);
}

async function shot(page, name) {
  const p = path.join(OUT, `anim-juice-${name}.png`);
  await page.screenshot({ path: p, fullPage: false });
  console.log('screenshot', p);
  return p;
}

async function portOpen(port) {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/scorma-crawler/`, { method: 'HEAD' });
    return res.ok || res.status === 200 || res.status === 304;
  } catch {
    return false;
  }
}

async function ensurePreview() {
  if (await portOpen(PREVIEW_PORT)) return null;
  console.log('starting vite preview…');
  const child = spawn('npm', ['run', 'preview', '--', '--host', '127.0.0.1', '--port', String(PREVIEW_PORT)], {
    cwd: process.cwd(),
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: true,
  });
  for (let i = 0; i < 60; i++) {
    await sleep(500);
    if (await portOpen(PREVIEW_PORT)) {
      console.log('preview ready');
      return child;
    }
  }
  try { process.kill(-child.pid, 'SIGTERM'); } catch (_) { child.kill('SIGTERM'); }
  throw new Error('vite preview failed to start');
}

function stopPreview(child) {
  if (!child?.pid) return;
  try { process.kill(-child.pid, 'SIGTERM'); } catch (_) {
    try { child.kill('SIGTERM'); } catch (__) { /* ignore */ }
  }
}

async function waitRaid(page) {
  for (let i = 0; i < 50; i++) {
    await page.waitForTimeout(400);
    const info = await page.evaluate(() => {
      const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
      const canvases = [...document.querySelectorAll('canvas')];
      const big = canvases.some((c) => (c.offsetWidth || 0) >= 640);
      return { big, hasMe: !!raid?.me, juice: !!raid?.animJuice, destroyed: !!raid?.animJuice?.destroyed };
    });
    if (info.big && info.hasMe) return info;
  }
  return null;
}

const SAVE = {
  version: 3,
  name: 'TrailFix',
  credits: 8000,
  xp: 40,
  level: 4,
  attrPoints: 0,
  attrNodes: ['core'],
  stash: [],
  loadout: {
    weapon1: { uid: 'smg1', id: 'gun_scrap_smg', qty: 1, mods: [null, null, null, null], mag: 20 },
    weapon2: null,
    weapon3: null,
    kit: { uid: 'k1', id: 'kit_basic', qty: 1 },
    shield: null,
    quick1: null, quick2: null, quick3: null, quick4: null, quick5: null, quick6: null,
    safe1: null, safe2: null,
    bag: [
      { uid: 'a1', id: 'ammo_light', qty: 120 },
      { uid: 'a2', id: 'ammo_light', qty: 120 },
    ],
  },
  freeKit: false,
  freeLoadout: false,
  lore: [],
  stats: { raids: 0, extractions: 0, deaths: 0, kills: 0, bossKills: 0, creditsEarned: 0 },
  settings: { sound: false, shake: false, lowFx: false },
};

/** Force many trail spawns + recycle like Scrap SMG spray. */
async function stressTrails(page, label) {
  return page.evaluate((tag) => {
    const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
    const juice = raid?.animJuice;
    const me = raid?.me;
    if (!raid || !juice || !me) return { ok: false, error: 'missing raid/juice', tag };

    // Equip Scrap SMG and fire several shots through the real projectile path.
    me.inv.eq.weapon1 = {
      uid: 'smg1', id: 'gun_scrap_smg', qty: 1,
      mods: [null, null, null, null], mag: 30,
    };
    me.activeSlot = 'weapon1';
    me.onEquipChanged?.();
    me.aim = 0;

    let fireErr = null;
    try {
      for (let i = 0; i < 18; i++) {
        me.fireGun?.();
        // Advance projectile updates so trails spawn + age/recycle.
        for (let f = 0; f < 4; f++) {
          for (const p of raid.projectiles || []) p.update?.(1 / 60);
          raid.animJuice?.update?.(1 / 60);
        }
      }
      // Extra direct trail spam to guarantee pool recycle.
      for (let i = 0; i < 80; i++) {
        juice.spawnTrail(me.x + i, me.y, { color: 0xb06bff, scale: 0.55, life: 0.16 });
      }
      juice.update(1);
      for (let i = 0; i < 40; i++) {
        juice.spawnTrail(me.x + i * 2, me.y + 4, { color: 0xffd35a, scale: 0.55, life: 0.16 });
      }
    } catch (e) {
      fireErr = String(e?.stack || e?.message || e);
    }

    return {
      ok: !fireErr,
      error: fireErr,
      tag,
      trails: juice.trailCount,
      pool: juice.trailPool.length,
      projectiles: raid.projectiles?.length ?? 0,
      destroyed: !!juice.destroyed,
      sceneOk: !!(juice.scene && juice.scene.sys),
    };
  }, label);
}

async function stopRaid(page) {
  return page.evaluate(() => {
    const app = window.__scorma?.app;
    const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
    try {
      raid?.teardownVisualEngine?.();
      raid?.shutdownRaid?.();
    } catch (e) {
      return { ok: false, error: String(e?.message || e) };
    }
    try {
      app?.stopRaid?.();
    } catch (e) {
      return { ok: false, error: String(e?.message || e) };
    }
    return {
      ok: true,
      juiceNull: raid ? raid.animJuice == null : true,
    };
  });
}

async function main() {
  const preview = await ensurePreview();
  fs.mkdirSync(OUT, { recursive: true });

  const browser = await chromium.launch({ headless: true });
  const pageErrors = [];
  const consoleErrors = [];
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => {
    const s = String(e?.stack || e);
    if (!isNoise(s)) pageErrors.push(s);
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !isNoise(msg.text())) consoleErrors.push(msg.text());
  });

  await page.addInitScript((data) => {
    try { localStorage.setItem('scorma.save.v1', JSON.stringify(data)); } catch (_) { /* ignore */ }
  }, SAVE);

  const res = await page.goto(BASE, { waitUntil: 'networkidle', timeout: 90000 });
  console.log('status', res?.status());
  await page.waitForTimeout(1200);

  // --- Raid 1 ---
  const started1 = await page.evaluate(() => {
    const app = window.__scorma?.app;
    if (!app?.soloRaid) return false;
    app.soloRaid('training', { trainingMonsters: false });
    return true;
  });
  if (!started1) throw new Error('soloRaid unavailable — need window.__scorma.app');
  if (!(await waitRaid(page))) throw new Error('failed to enter raid 1');
  await page.waitForTimeout(400);
  const spray1 = await stressTrails(page, 'raid1');
  console.log('spray1', spray1);
  if (!spray1.ok) throw new Error(`raid1 trail stress failed: ${JSON.stringify(spray1)}`);
  await shot(page, 'raid1-spray');

  // --- Tear down (simulates extract / abandon / scene.stop) ---
  const stopped = await stopRaid(page);
  console.log('stopped', stopped);
  if (!stopped.ok) throw new Error(`stopRaid failed: ${JSON.stringify(stopped)}`);
  await page.waitForTimeout(600);

  // --- Raid 2 (pre-fix: stale pool → setTexture reading undefined.sys) ---
  const started2 = await page.evaluate(() => {
    const app = window.__scorma?.app;
    if (!app?.soloRaid) return false;
    app.soloRaid('training', { trainingMonsters: false });
    return true;
  });
  if (!started2) throw new Error('soloRaid 2 unavailable');
  const raid2Info = await waitRaid(page);
  if (!raid2Info) throw new Error('failed to enter raid 2');
  console.log('raid2', raid2Info);

  const juiceState = await page.evaluate(() => {
    const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
    const j = raid?.animJuice;
    return {
      hasJuice: !!j,
      destroyed: !!j?.destroyed,
      sceneOk: !!(j?.scene?.sys),
      pool: j?.trailPool?.length ?? -1,
      trails: j?.trailCount ?? -1,
    };
  });
  console.log('juiceState', juiceState);
  if (!juiceState.hasJuice || !juiceState.sceneOk || juiceState.destroyed) {
    throw new Error(`animJuice not live after second raid: ${JSON.stringify(juiceState)}`);
  }

  const spray2 = await stressTrails(page, 'raid2');
  console.log('spray2', spray2);
  if (!spray2.ok) throw new Error(`raid2 trail stress failed: ${JSON.stringify(spray2)}`);
  await shot(page, 'raid2-spray');

  await browser.close();

  const sysHit = [...pageErrors, ...consoleErrors].find((e) => /reading ['"]sys['"]|setTexture|spawnTrail/i.test(e));
  if (sysHit) throw new Error(`regression crash: ${sysHit}`);
  if (pageErrors.length) {
    console.warn('pageErrors', pageErrors.slice(0, 5));
    throw new Error(`pageerrors: ${pageErrors[0]}`);
  }
  console.log('test-anim-juice-runtime: PASS');
  stopPreview(preview);
  process.exit(0);
}

main().catch((e) => {
  console.error('test-anim-juice-runtime: FAIL', e);
  process.exit(1);
});
