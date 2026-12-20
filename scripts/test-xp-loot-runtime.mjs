/**
 * Playwright: live raid container loot XP — awards once, no double-count, 0 in Training, no page errors.
 * Env: SCORMA_URL (default http://127.0.0.1:4173/scorma-crawler/)
 * Screenshots: /opt/cursor/artifacts/xp-loot-*.png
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
  console.log('test-xp-loot-runtime: skip playwright (not installed)');
  process.exit(0);
}

const OUT = resolveArtifactsDir();

const BASE = process.env.SCORMA_URL || 'http://127.0.0.1:4173/scorma-crawler/?debug=1';
const PREVIEW_PORT = 4173;

function isNoise(msg) {
  const s = String(msg || '');
  return /favicon|DevTools|Download the React|CursorBrowser|vite.*hmr|Failed to load resource.*favicon|AudioContext|WebGL|GL_|swiftshader|GroupMarkerNotSet/i.test(s);
}

async function shot(page, name) {
  const p = path.join(OUT, `xp-loot-${name}.png`);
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
    detached: false,
  });
  for (let i = 0; i < 60; i++) {
    await sleep(500);
    if (await portOpen(PREVIEW_PORT)) {
      console.log('preview ready');
      return child;
    }
  }
  child.kill('SIGTERM');
  throw new Error('vite preview failed to start');
}

async function waitRaid(page) {
  for (let i = 0; i < 50; i++) {
    await page.waitForTimeout(400);
    const info = await page.evaluate(() => {
      const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
      const canvases = [...document.querySelectorAll('canvas')];
      const big = canvases.some((c) => (c.offsetWidth || 0) >= 640);
      return { big, hasMe: !!raid?.me };
    });
    if (info.big && info.hasMe) return true;
  }
  return false;
}

const SAVE = {
  version: 3,
  name: 'XpLoot',
  credits: 50000,
  xp: 0,
  level: 1,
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
    quick7: null,
    quick8: null,
    quick9: null,
    safe1: null,
    safe2: null,
    safe3: null,
    bag: [{ uid: 'b1', id: 'ammo_light', qty: 60 }],
  },
  freeKit: false,
  freeLoadout: false,
  lore: [],
  stats: { raids: 0, extractions: 0, deaths: 0, kills: 0, bossKills: 0, creditsEarned: 0 },
  settings: { sound: false, shake: false },
};

async function bootPage(browser, biome, opts = {}) {
  const pageErrors = [];
  const consoleErrors = [];
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => pageErrors.push(String(e?.stack || e)));
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !isNoise(msg.text())) consoleErrors.push(msg.text());
  });
  await page.addInitScript((data) => {
    try { localStorage.setItem('scorma.save.v1', JSON.stringify(data)); } catch (_) {}
  }, SAVE);
  const res = await page.goto(BASE, { waitUntil: 'networkidle', timeout: 90000 });
  console.log('status', res?.status(), biome);
  await page.waitForTimeout(1000);
  const started = await page.evaluate(({ biome, opts }) => {
    const app = window.__scorma?.app;
    if (!app?.soloRaid) return false;
    app.soloRaid(biome, opts);
    return true;
  }, { biome, opts });
  if (!started) throw new Error('soloRaid unavailable');
  if (!(await waitRaid(page))) throw new Error(`failed to enter ${biome} raid`);
  await page.waitForTimeout(600);
  return { page, ctx, pageErrors, consoleErrors };
}

async function main() {
  const preview = await ensurePreview();
  const browser = await chromium.launch({ headless: true });

  // ---- Live mines raid: award once, no double-count ----
  const mines = await bootPage(browser, 'mines');
  await shot(mines.page, 'mines-start');

  const loot = await mines.page.evaluate(() => {
    const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
    const me = raid?.me;
    if (!raid || !me) return { ok: false, error: 'no raid' };
    if (raid.training) return { ok: false, error: 'expected non-training raid' };

    const before = me.xp;
    const all = [...raid.containers.values()];
    const c = all.find((x) => !x.opened && !x.sealed && !x.vineLocked)
      || all.find((x) => !x.opened && !x.sealed);
    if (!c) return { ok: false, error: 'no openable container', count: all.length };

    raid.openContainer(c.id, raid.myId, me.stats?.luck || 0);
    const afterOpen = me.xp;
    const awarded = afterOpen - before;

    raid.openContainer(c.id, raid.myId, me.stats?.luck || 0);
    const afterReopen = me.xp;

    // creditLootXp must no-op while training flag is set.
    const xpBeforeTrain = me.xp;
    const wasTraining = raid.training;
    raid.training = true;
    raid.creditLootXp(99);
    const afterTrainCredit = me.xp;
    raid.training = wasTraining;

    return {
      ok: awarded > 0
        && afterReopen === afterOpen
        && c.opened === true
        && c.xpAwarded === true
        && afterTrainCredit === xpBeforeTrain,
      kind: c.kind,
      before,
      afterOpen,
      afterReopen,
      awarded,
      xpMul: me.stats?.xpMul || 1,
      trainingBlocked: afterTrainCredit === xpBeforeTrain,
      containerCount: all.length,
    };
  });
  console.log('loot', loot);
  if (!loot.ok) throw new Error(`loot XP check failed: ${JSON.stringify(loot)}`);
  await shot(mines.page, 'mines-after-loot');
  if (mines.pageErrors.length) throw new Error(`mines page errors: ${mines.pageErrors.join('\n')}`);
  if (mines.consoleErrors.length) throw new Error(`mines console errors: ${mines.consoleErrors.join('\n')}`);
  await mines.ctx.close();

  // ---- Training Ground: open container grants 0 XP ----
  const train = await bootPage(browser, 'training', { trainingMonsters: false });
  await shot(train.page, 'training-start');

  const training = await train.page.evaluate(() => {
    const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
    const me = raid?.me;
    if (!raid || !me) return { ok: false, error: 'no training raid' };
    if (!raid.training) return { ok: false, error: 'not training' };

    // Training Ground ships with no containers — inject one to exercise openContainer XP guard.
    const id = 'train_loot_probe';
    const wx = me.x + 24;
    const wy = me.y;
    const sprite = raid.add.image(wx, wy, 'cont_vault').setDepth(wy);
    const c = {
      id, x: 0, y: 0, kind: 'vault', wx, wy, sprite,
      opened: false, xpAwarded: false, sealed: false, vineLocked: false, vinesCut: false,
      presetItems: [],
    };
    raid.containers.set(id, c);

    const before = me.xp;
    raid.openContainer(id, raid.myId, me.stats?.luck || 0);
    return {
      ok: me.xp === before && c.opened === true && c.xpAwarded === true,
      before,
      after: me.xp,
      kind: c.kind,
      xpAwarded: c.xpAwarded,
      training: raid.training,
    };
  });
  console.log('training', training);
  if (!training.ok) throw new Error(`training loot XP failed: ${JSON.stringify(training)}`);
  await shot(train.page, 'training-zero');
  if (train.pageErrors.length) throw new Error(`training page errors: ${train.pageErrors.join('\n')}`);
  if (train.consoleErrors.length) throw new Error(`training console errors: ${train.consoleErrors.join('\n')}`);
  await train.ctx.close();

  console.log('test-xp-loot-runtime: ok');
  await browser.close();
  if (preview) {
    try { preview.kill('SIGTERM'); } catch (_) { /* ignore */ }
  }
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
