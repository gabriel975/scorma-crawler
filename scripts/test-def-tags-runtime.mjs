/**
 * Runtime regression: overhead DEF labels are gone; consecutive raids must not
 * crash on drawBars / stale display pools (drawImage / setTexture / sys).
 *
 * Covers: armored enemies, drones, bosses, deaths, lobby return, several raids
 * without reload. Asserts no "DEF N" Phaser Texts and that HP bars still draw.
 *
 * Env: SCORMA_URL (default http://127.0.0.1:4173/scorma-crawler/)
 * Screenshots: /opt/cursor/artifacts/def-tags-*.png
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
  console.log('test-def-tags-runtime: skip playwright (not installed)');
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
  const p = path.join(OUT, `def-tags-${name}.png`);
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
  for (let i = 0; i < 60; i++) {
    await page.waitForTimeout(400);
    const info = await page.evaluate(() => {
      const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
      const canvases = [...document.querySelectorAll('canvas')];
      const big = canvases.some((c) => (c.offsetWidth || 0) >= 640);
      return { big, hasMe: !!raid?.me, finished: !!raid?.finished };
    });
    if (info.big && info.hasMe) return info;
  }
  return null;
}

const SAVE = {
  version: 3,
  name: 'DefTagFix',
  credits: 12000,
  xp: 80,
  level: 6,
  attrPoints: 0,
  attrNodes: ['core'],
  stash: [],
  loadout: {
    weapon1: { uid: 'smg1', id: 'gun_scrap_smg', qty: 1, mods: [null, null, null, null], mag: 20 },
    weapon2: null,
    weapon3: null,
    kit: { uid: 'k1', id: 'kit_basic', qty: 1 },
    shield: null,
    quick1: {
      uid: 'drone1', id: 'drone_epic', qty: 1,
      modules: ['drone_mod_shield'],
      attachments: ['drone_att_shield_0'],
      moduleAtts: [[null, null]],
      hp: 120, turretAmmo: 0, medicFill: 0, shieldFill: 0, collector: [],
    },
    quick2: null, quick3: null, quick4: null, quick5: null, quick6: null,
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

/** Inject armored enemies / drone / boss and hammer drawBars. */
async function stressHpBars(page, label) {
  return page.evaluate((tag) => {
    const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
    const me = raid?.me;
    if (!raid || !me) return { ok: false, error: 'missing raid', tag };

    try {
      const q = me.inv?.eq?.quick1;
      if (q?.id?.startsWith?.('drone_') && !me.drone && typeof me.deployDrone === 'function') {
        me.deployDrone(q);
      }
      if (!me.drone) {
        me.drone = { x: me.x + 20, y: me.y, hp: 80, maxHp: 120, def: 40, dead: false };
      } else {
        me.drone.x = me.x + 20;
        me.drone.y = me.y;
        me.drone.hp = Math.max(1, me.drone.hp || me.drone.maxHp || 20);
        me.drone.maxHp = me.drone.maxHp || 120;
        if (typeof me.drone.def !== 'number' || me.drone.def <= 0) me.drone.def = 40;
      }
    } catch (_) {
      me.drone = { x: me.x + 20, y: me.y, hp: 80, maxHp: 120, def: 40, dead: false };
    }

    const kinds = [
      { id: 'turret', defense: 40, size: 16 },
      { id: 'dread_knight', defense: 70, size: 20 },
      { id: 'cult_gunner', defense: 20, size: 16 },
      { id: 'drill_colossus', defense: 120, size: 44, boss: true },
    ];
    const injectedIds = [];
    let injected = 0;
    const prevBoss = raid.boss;
    for (let i = 0; i < kinds.length; i++) {
      const k = kinds[i];
      const id = `def_test_${tag}_${i}`;
      const e = {
        id,
        x: me.x + 30 + i * 18,
        y: me.y - 10,
        hp: 20,
        maxHp: 100,
        lastHit: raid.time_,
        dead: false,
        visible: true,
        frozen: 0,
        defense: k.defense,
        def: { size: k.size, name: k.id, def: k.defense },
        boss: !!k.boss,
        // Stubs so the live Phaser update loop never crashes on harness objects.
        update() {},
        destroy() {},
      };
      raid.enemies.set(id, e);
      injectedIds.push(id);
      if (k.boss) raid.boss = e;
      injected += 1;
    }

    let drawErr = null;
    let enemyDefenseStillSet = false;
    try {
      enemyDefenseStillSet = [...raid.enemies.values()].some((e) => (e.defense || 0) > 0);
      for (let f = 0; f < 12; f++) raid.drawBars();
    } catch (e) {
      drawErr = String(e?.stack || e?.message || e);
    }

    // Scan display list for leftover overhead DEF Texts.
    let defTexts = 0;
    try {
      const list = raid.children?.list || [];
      for (const obj of list) {
        const txt = obj?.text;
        if (typeof txt === 'string' && /^DEF\s+\d+/i.test(txt)) defTexts += 1;
      }
    } catch (_) { /* ignore */ }

    // Remove harness enemies so the live update loop stays clean.
    for (const id of injectedIds) raid.enemies.delete(id);
    raid.boss = prevBoss;

    return {
      ok: !drawErr,
      error: drawErr,
      tag,
      injected,
      defTexts,
      hasDefTagsPool: raid._defTags != null,
      droneDef: me.drone ? (me.drone.def ?? 0) : 0,
      hasBoss: !!prevBoss || kinds.some((k) => k.boss),
      barsGfxLive: !!(raid.barsGfx && raid.barsGfx.scene && raid.barsGfx.scene.sys && !raid.barsGfx.destroyed),
      enemyDefenseStillSet,
    };
  }, label);
}

async function killLocalAndReturnLobby(page) {
  return page.evaluate(() => {
    const app = window.__scorma?.app;
    const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
    try {
      if (raid?.me && !raid.me.dead) {
        raid.me.hp = 0;
        raid.onLocalDeath?.('def-tags-test');
      }
    } catch (e) {
      return { ok: false, stage: 'death', error: String(e?.message || e) };
    }
    try {
      raid?.teardownVisualEngine?.();
      raid?.shutdownRaid?.();
    } catch (e) {
      return { ok: false, stage: 'shutdown', error: String(e?.message || e) };
    }
    try {
      app?.stopRaid?.();
      app?.stash?.('lobby');
    } catch (e) {
      return { ok: false, stage: 'lobby', error: String(e?.message || e) };
    }
    return { ok: true, juiceNull: raid ? raid.animJuice == null : true };
  });
}

async function stopRaidClean(page) {
  return page.evaluate(() => {
    const app = window.__scorma?.app;
    const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
    try {
      raid?.teardownVisualEngine?.();
      raid?.shutdownRaid?.();
      app?.stopRaid?.();
      app?.stash?.('lobby');
    } catch (e) {
      return { ok: false, error: String(e?.message || e) };
    }
    return { ok: true };
  });
}

async function startTraining(page, monsters) {
  return page.evaluate((withMonsters) => {
    const app = window.__scorma?.app;
    if (!app?.soloRaid) return false;
    app.soloRaid('training', { trainingMonsters: !!withMonsters });
    return true;
  }, monsters);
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
  if (!(await startTraining(page, true))) throw new Error('soloRaid unavailable');
  if (!(await waitRaid(page))) throw new Error('failed to enter raid 1');
  const stress1 = await stressHpBars(page, 'raid1');
  console.log('stress1', stress1);
  if (!stress1.ok) throw new Error(`raid1 drawBars failed: ${JSON.stringify(stress1)}`);
  if (stress1.defTexts > 0) throw new Error(`raid1 still has DEF Texts: ${stress1.defTexts}`);
  if (stress1.hasDefTagsPool) throw new Error('raid1 still has _defTags pool');
  if (!stress1.enemyDefenseStillSet) throw new Error('raid1 lost enemy defense values');
  await shot(page, 'raid1-bars');

  const deathLobby = await killLocalAndReturnLobby(page);
  console.log('deathLobby', deathLobby);
  if (!deathLobby.ok) throw new Error(`death/lobby failed: ${JSON.stringify(deathLobby)}`);
  await page.waitForTimeout(700);
  await shot(page, 'after-death-lobby');

  // --- Raid 2 (consecutive — former crash path) ---
  if (!(await startTraining(page, true))) throw new Error('soloRaid 2 unavailable');
  if (!(await waitRaid(page))) throw new Error('failed to enter raid 2');
  const stress2 = await stressHpBars(page, 'raid2');
  console.log('stress2', stress2);
  if (!stress2.ok) throw new Error(`raid2 drawBars failed: ${JSON.stringify(stress2)}`);
  if (stress2.defTexts > 0) throw new Error(`raid2 still has DEF Texts: ${stress2.defTexts}`);
  await shot(page, 'raid2-bars');

  const stop2 = await stopRaidClean(page);
  console.log('stop2', stop2);
  if (!stop2.ok) throw new Error(`stop2 failed: ${JSON.stringify(stop2)}`);
  await page.waitForTimeout(500);

  // --- Raid 3: foundry / boss path ---
  const started3 = await page.evaluate(() => {
    const app = window.__scorma?.app;
    if (!app?.soloRaid) return false;
    app.soloRaid('foundry');
    return true;
  });
  if (!started3) throw new Error('soloRaid foundry unavailable');
  if (!(await waitRaid(page))) throw new Error('failed to enter raid 3');
  const stress3 = await stressHpBars(page, 'raid3-boss');
  console.log('stress3', stress3);
  if (!stress3.ok) throw new Error(`raid3 drawBars failed: ${JSON.stringify(stress3)}`);
  if (stress3.defTexts > 0) throw new Error(`raid3 still has DEF Texts: ${stress3.defTexts}`);
  await shot(page, 'raid3-boss');

  const stop3 = await stopRaidClean(page);
  console.log('stop3', stop3);
  if (!stop3.ok) throw new Error(`stop3 failed: ${JSON.stringify(stop3)}`);

  // --- Raid 4 ---
  if (!(await startTraining(page, false))) throw new Error('soloRaid 4 unavailable');
  if (!(await waitRaid(page))) throw new Error('failed to enter raid 4');
  const stress4 = await stressHpBars(page, 'raid4');
  console.log('stress4', stress4);
  if (!stress4.ok) throw new Error(`raid4 drawBars failed: ${JSON.stringify(stress4)}`);
  if (stress4.defTexts > 0) throw new Error(`raid4 still has DEF Texts: ${stress4.defTexts}`);
  await shot(page, 'raid4-bars');

  await browser.close();

  const crashHit = [...pageErrors, ...consoleErrors].find((e) =>
    /drawImage|setText|updateText|drawBars|overheadDefTag|_defTags|reading ['"]sys['"]/i.test(e));
  if (crashHit) throw new Error(`regression crash: ${crashHit}`);
  if (pageErrors.length) {
    console.warn('pageErrors', pageErrors.slice(0, 5));
    throw new Error(`pageerrors: ${pageErrors[0]}`);
  }
  console.log('test-def-tags-runtime: PASS');
  stopPreview(preview);
  process.exit(0);
}

main().catch((e) => {
  console.error('test-def-tags-runtime: FAIL', e);
  process.exit(1);
});
