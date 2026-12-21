/**
 * Full Playwright + WebGL audit for Antigravity PRs #75–#84 regressions.
 * Captures screenshots, console/page errors, Lobby tabs, 3D Raid layering,
 * pointer-lock wiring, and clean Raid→Lobby teardown.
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
  console.log('audit-antigravity-regressions: skip playwright (not installed)');
  process.exit(0);
}

const OUT = resolveArtifactsDir('antigravity-audit');
const BASE = process.env.SCORMA_URL || 'http://127.0.0.1:4173/scorma-crawler/?debug=1';
const PREVIEW_PORT = 4173;

const pageErrors = [];
const consoleErrors = [];
const consoleWarnings = [];
const findings = [];

function note(msg) {
  findings.push(msg);
  console.log('FINDING:', msg);
}

function isNoise(msg) {
  const s = String(msg || '');
  return /favicon|DevTools|Download the React|CursorBrowser|vite.*hmr|Failed to load resource.*favicon|AudioContext|WebGL|GL_|swiftshader|GroupMarkerNotSet|Automatic fallback to software WebGL|crbug|Failed to create WebGL context|THREE\.WebGLRenderer/i.test(s);
}

async function shot(page, name) {
  const p = path.join(OUT, `${name}.png`);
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

const RICH_SAVE = {
  version: 4,
  name: 'Audit',
  nameSet: true,
  credits: 50000,
  xp: 500,
  level: 12,
  attrPoints: 5,
  attrNodes: ['core'],
  skillTreeVer: 2,
  abilityLoadout: [null, null, null],
  keystoneToggles: {},
  stash: [
    { uid: 's1', id: 'gun_twin_fang', qty: 1, mods: [null, null, null], modsR: [null, null, null] },
    { uid: 's2', id: 'mat_scrap', qty: 40 },
    { uid: 's3', id: 'c_bandage', qty: 8 },
    { uid: 's4', id: 'bp_gun_scrap_smg', qty: 1 },
  ],
  loadout: {
    weapon1: { uid: 'lw1', id: 'gun_service_pistol', qty: 1, mods: [null, null, null] },
    weapon2: null, weapon3: null,
    kit: { uid: 'lk1', id: 'kit_basic', qty: 1 },
    shield: null,
    quick1: { uid: 'lq1', id: 'c_bandage', qty: 3 },
    quick2: null, quick3: null, quick4: null, quick5: null, quick6: null,
    safe1: null, safe2: null,
    bag: [{ uid: 'la1', id: 'ammo_light', qty: 60 }],
  },
  freeKit: true,
  freeLoadout: true,
  stashOrder: 'auto',
  lore: [],
  unlockedBlueprints: ['bp_gun_scrap_smg'],
  raidTiers: { mines: 1 },
  bestScores: {},
  stats: { raids: 3, extractions: 1, deaths: 1, kills: 12, bossKills: 0, creditsEarned: 4000 },
  settings: { sound: false, shake: false, graphicsQuality: 'standard' },
  selectedMap: 'mines',
  traderDay: -1,
  traderStock: null,
};

const LEGACY_V2 = {
  version: 2,
  name: 'LegacyV2',
  credits: 2000,
  xp: 10,
  level: 2,
  attrPoints: 0,
  attrNodes: ['core'],
  stash: [{ uid: 'old1', id: 'gun_pistol_0', qty: 1 }],
  loadout: {
    weapon1: { uid: 'lw1', id: 'gun_pistol_0', qty: 1 },
    weapon2: null, weapon3: null,
    kit: { uid: 'lk1', id: 'kit_basic', qty: 1 },
    shield: null,
    quick1: null, quick2: null, quick3: null, quick4: null, quick5: null, quick6: null,
    safe1: null, safe2: null,
    bag: [{ uid: 'la1', id: 'ammo_light', qty: 20 }],
  },
  freeKit: false,
  lore: [],
  stats: { raids: 1, extractions: 0, deaths: 0, kills: 0, bossKills: 0, creditsEarned: 0 },
  settings: { sound: false, shake: false },
};

async function injectSave(page, data) {
  await page.addInitScript((save) => {
    try {
      localStorage.setItem('scorma.save.v1', JSON.stringify(save));
    } catch (_) { /* ignore */ }
  }, data);
}

async function clickBtn(page, re, label, { timeout = 8000, force = false } = {}) {
  const buttons = page.locator('button');
  const n = await buttons.count();
  for (let i = 0; i < n; i++) {
    const b = buttons.nth(i);
    if (!(await b.isVisible().catch(() => false))) continue;
    const text = ((await b.innerText().catch(() => '')) || '').replace(/\s+/g, ' ').trim();
    if (re.test(text)) {
      console.log('click', label, JSON.stringify(text));
      try {
        await b.click({ timeout, force });
      } catch (err) {
        console.log('click-fail', label, err.message?.split('\n')[0]);
        return false;
      }
      await page.waitForTimeout(400);
      return true;
    }
  }
  console.log('miss', label, String(re));
  return false;
}

async function clickTab(page, name) {
  const tabs = page.locator('.nav button, .topnav button, .tabs button, [data-tab], .lobby-nav button, .stash-nav button, button');
  const n = await tabs.count();
  for (let i = 0; i < n; i++) {
    const t = tabs.nth(i);
    if (!(await t.isVisible().catch(() => false))) continue;
    const text = ((await t.innerText().catch(() => '')) || '').replace(/\s+/g, ' ').trim();
    if (new RegExp(`^${name}$`, 'i').test(text) || new RegExp(name, 'i').test(text)) {
      console.log('tab', text);
      await t.click();
      await page.waitForTimeout(500);
      return true;
    }
  }
  return false;
}

async function waitLobby(page) {
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(250);
    const ok = await page.evaluate(() => /LOBBY|PLAY|STASH|TRADER|CRAFTING|SKILLS/i.test(document.body?.innerText || ''));
    if (ok) return true;
  }
  return false;
}

async function waitRaid(page) {
  for (let i = 0; i < 50; i++) {
    await page.waitForTimeout(400);
    const info = await page.evaluate(() => {
      const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
      const three = document.querySelector('#game-3d, .game-3d-layer, canvas.three-canvas');
      return {
        hasMe: !!raid?.me,
        rendererId: raid?.renderer?.id || null,
        threeReady: !!raid?.renderer?.ready,
        hasThreeDom: !!three,
        lobby: /LOBBY|TRADER|CRAFTING/i.test(document.body?.innerText || ''),
      };
    });
    if (info.hasMe && !info.lobby) return info;
  }
  return null;
}

async function inspectLayers(page) {
  return page.evaluate(() => {
    const ui = document.getElementById('ui');
    const game = document.getElementById('game');
    const threeLayer = document.querySelector('.game-3d-layer, #game-3d');
    const threeCanvas = document.querySelector('canvas.three-canvas');
    const phaserCanvas = game?.querySelector('canvas:not(.three-canvas)');
    const cs = (el) => el ? getComputedStyle(el) : null;
    const uiCs = cs(ui);
    const threeCs = cs(threeLayer);
    const phaserCs = cs(phaserCanvas);
    const threeCanvasCs = cs(threeCanvas);
    const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
    const r = raid?.renderer;
    const cam = r?.camera;
    const controls = r?.controls;
    return {
      uiZ: uiCs?.zIndex,
      uiPointer: uiCs?.pointerEvents,
      threeZ: threeCs?.zIndex,
      threePointer: threeCs?.pointerEvents,
      threeDisplay: threeCs?.display,
      threeVisible: threeLayer ? threeLayer.offsetWidth > 0 && threeLayer.offsetHeight > 0 : false,
      threeCanvasPresent: !!threeCanvas,
      threeCanvasSize: threeCanvas ? { w: threeCanvas.width, h: threeCanvas.height } : null,
      phaserPresent: !!phaserCanvas,
      phaserOpacity: phaserCs?.opacity,
      phaserVisibility: phaserCs?.visibility,
      phaserDisplay: phaserCs?.display,
      phaserPointer: phaserCs?.pointerEvents,
      phaserSize: phaserCanvas ? { w: phaserCanvas.width, h: phaserCanvas.height, ow: phaserCanvas.offsetWidth } : null,
      rendererId: r?.id || null,
      threeReady: !!r?.ready,
      instanceCounts: r?.instanceCounts || null,
      camPos: cam ? { x: cam.position.x, y: cam.position.y, z: cam.position.z } : null,
      camRot: cam ? { x: cam.rotation.x, y: cam.rotation.y, z: cam.rotation.z } : null,
      controlsLocked: !!controls?.locked,
      hasAttach: typeof controls?.attachPointerLock === 'function',
      hasDetach: typeof controls?.detachPointerLock === 'function',
      hasDetachAlias: typeof controls?.detach === 'function',
      me: raid?.me ? { x: raid.me.x, y: raid.me.y, aim: raid.me.aim, hp: raid.me.hp } : null,
      fog: r?.scene?.fog ? { near: r.scene.fog.near, far: r.scene.fog.far, color: r.scene.fog.color?.getHex?.() } : null,
      ambient: r?.ambientLight ? { intensity: r.ambientLight.intensity, color: r.ambientLight.color?.getHex?.() } : null,
      children: r?.scene?.children?.length ?? null,
      pointerLockEl: document.pointerLockElement?.tagName || null,
      hudVisible: !!document.querySelector('#ui .hud, #ui .raid-hud, .hud'),
      inventoryOpen: !!raid?.raidInv?.open,
      paused: !!raid?.paused,
    };
  });
}

async function sampleCanvasPixels(page) {
  return page.evaluate(() => {
    const three = document.querySelector('canvas.three-canvas');
    const phaser = document.querySelector('#game canvas:not(.three-canvas)');
    function sample(c) {
      if (!c) return null;
      try {
        const gl = c.getContext('webgl2') || c.getContext('webgl') || c.getContext('webgl', { preserveDrawingBuffer: true });
        if (gl) {
          const w = Math.min(c.width, 64);
          const h = Math.min(c.height, 64);
          const pixels = new Uint8Array(w * h * 4);
          // read centerish region via full buffer when possible
          const px = new Uint8Array(4);
          let nonBlack = 0;
          let samples = 0;
          for (let y = 0; y < 8; y++) {
            for (let x = 0; x < 8; x++) {
              const sx = Math.floor((x / 8) * c.width);
              const sy = Math.floor((y / 8) * c.height);
              gl.readPixels(sx, sy, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
              samples++;
              if (px[0] + px[1] + px[2] > 12) nonBlack++;
            }
          }
          return { kind: 'webgl', w: c.width, h: c.height, nonBlack, samples, ratio: nonBlack / samples };
        }
        const ctx = c.getContext('2d');
        if (ctx) {
          const img = ctx.getImageData(0, 0, Math.min(32, c.width), Math.min(32, c.height));
          let nonBlack = 0;
          for (let i = 0; i < img.data.length; i += 4) {
            if (img.data[i] + img.data[i + 1] + img.data[i + 2] > 12) nonBlack++;
          }
          const samples = img.data.length / 4;
          return { kind: '2d', w: c.width, h: c.height, nonBlack, samples, ratio: nonBlack / samples };
        }
      } catch (e) {
        return { error: String(e) };
      }
      return { kind: 'none' };
    }
    return { three: sample(three), phaser: sample(phaser) };
  });
}

async function tryEnterRaid(page) {
  // Prefer Training Ground for fast deterministic entry.
  const clickedPlay = await clickBtn(page, /PLAY|DEPLOY|TRAINING|SOLO/i, 'play-ish');
  if (!clickedPlay) {
    // Maybe already on lobby play tab — try map / training buttons
    await clickTab(page, 'Play');
  }
  // Look for training or deploy
  let started = await clickBtn(page, /TRAINING|Training Ground/i, 'training');
  if (!started) started = await clickBtn(page, /DEPLOY|DESCEND|START RAID|ENTER/i, 'deploy');
  if (!started) {
    // Try selecting mines then deploy
    await clickBtn(page, /MINES/i, 'mines');
    started = await clickBtn(page, /DEPLOY|DESCEND|START|READY/i, 'deploy2');
  }
  return started;
}

async function run() {
  fs.mkdirSync(OUT, { recursive: true });
  const preview = await ensurePreview();
  const browser = await chromium.launch({
    headless: true,
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
      '--disable-web-security',
    ],
  });

  try {
    // -------- Fresh boot / name entry --------
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
      const page = await ctx.newPage();
      page.on('pageerror', (e) => pageErrors.push(`fresh: ${e.message}`));
      page.on('console', (msg) => {
        if (msg.type() === 'error' && !isNoise(msg.text())) consoleErrors.push(`fresh: ${msg.text()}`);
        if (msg.type() === 'warning' && !isNoise(msg.text())) consoleWarnings.push(`fresh: ${msg.text()}`);
      });
      await page.goto(BASE, { waitUntil: 'networkidle', timeout: 60000 });
      await page.waitForTimeout(1500);
      await shot(page, '01-fresh-boot');
      const body = await page.evaluate(() => document.body?.innerText || '');
      const hasName = /name|callsign|who are you|enter.*name/i.test(body);
      const stuck = await page.evaluate(() => {
        const inp = document.querySelector('input');
        return { inputVisible: !!(inp && inp.offsetParent !== null), bodyLen: (document.body?.innerText || '').length };
      });
      console.log('fresh boot', { hasName, stuck, bodySnippet: body.slice(0, 200) });
      if (stuck.bodyLen < 20) note('Fresh boot appears blank (almost no body text)');
      // If name screen, fill and continue
      const nameInput = page.locator('input').first();
      if (await nameInput.isVisible().catch(() => false)) {
        await nameInput.fill('Auditor');
        await clickBtn(page, /CONTINUE|START|OK|ENTER|CONFIRM|PLAY/i, 'name-continue');
        await page.waitForTimeout(800);
      }
      await shot(page, '02-after-name');
      // Settings from title (includes 3D quality)
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);
      await clickBtn(page, /^SETTINGS$/i, 'title-settings');
      await page.waitForTimeout(400);
      await shot(page, '02b-settings');
      const settingsText = await page.evaluate(() => document.body?.innerText || '');
      if (!/3D quality|Sound/i.test(settingsText)) note('Settings panel missing expected 3D quality / sound controls');
      if (!/View mode|3D first-person|2D top-down/i.test(settingsText)) {
        note('Settings missing 2D/3D View mode toggle');
      }
      await page.keyboard.press('Escape');
      await clickBtn(page, /Cancel|Close/i, 'close-settings');
      await ctx.close();
    }

    // -------- Legacy v2 save --------
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
      const page = await ctx.newPage();
      page.on('pageerror', (e) => pageErrors.push(`legacy: ${e.message}`));
      page.on('console', (msg) => {
        if (msg.type() === 'error' && !isNoise(msg.text())) consoleErrors.push(`legacy: ${msg.text()}`);
      });
      await injectSave(page, LEGACY_V2);
      await page.goto(BASE, { waitUntil: 'networkidle', timeout: 60000 });
      await page.waitForTimeout(1500);
      await clickBtn(page, /^START$/i, 'start-legacy');
      await page.waitForTimeout(800);
      // Legacy may show name screen if nameSet missing
      const nameInput = page.locator('input').first();
      if (await nameInput.isVisible().catch(() => false)) {
        await nameInput.fill('LegacyV2');
        await clickBtn(page, /CONTINUE|START|OK|ENTER|CONFIRM|PLAY/i, 'name-continue-legacy');
        await page.waitForTimeout(500);
        await clickBtn(page, /^START$/i, 'start-after-name');
      }
      await shot(page, '03-legacy-v2');
      const ok = await waitLobby(page);
      if (!ok) note('Legacy v2 save did not reach lobby');
      await ctx.close();
    }

    // -------- Rich save: Lobby tabs + Settings + Raid --------
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
      const page = await ctx.newPage();
      page.on('pageerror', (e) => {
        pageErrors.push(`main: ${e.message}`);
        console.log('PAGEERROR', e.message);
      });
      page.on('console', (msg) => {
        const t = msg.text();
        if (msg.type() === 'error' && !isNoise(t)) {
          consoleErrors.push(`main: ${t}`);
          console.log('CONSOLE_ERROR', t);
        }
        if (msg.type() === 'warning' && !isNoise(t)) consoleWarnings.push(`main: ${t}`);
      });
      await injectSave(page, RICH_SAVE);
      await page.goto(BASE, { waitUntil: 'networkidle', timeout: 60000 });
      await page.waitForTimeout(1200);

      if (!(await clickBtn(page, /^START$/i, 'start'))) note('START button missing on title');
      await page.waitForTimeout(800);
      if (!(await waitLobby(page))) note('Rich save did not reach lobby after START');
      await shot(page, '04-lobby');

      // Lobby tabs (exact labels used in stash nav)
      for (const tab of ['STASH', 'TRADER', 'CRAFTING', 'SKILLS', 'LOBBY']) {
        const ok = await clickBtn(page, new RegExp(`^${tab}$`, 'i'), `tab-${tab}`);
        if (!ok) note(`Lobby tab not found/clickable: ${tab}`);
        await page.waitForTimeout(400);
        await shot(page, `05-tab-${tab.toLowerCase()}`);
      }

      // Settings from title requires leaving lobby — open via menu if available, else skip to in-lobby checks
      // Return to title isn't needed; Settings is on title. Check Settings from a fresh navigate later.
      await clickBtn(page, /^LOBBY$/i, 'back-lobby');
      await page.waitForTimeout(400);
      const lobbyText = await page.evaluate(() => document.body?.innerText || '');
      if (!/tier|mutator|modifier|difficulty|Ready Up/i.test(lobbyText)) {
        note('Lobby missing Phase 7 Raid Tiers / Mutators / Ready Up UI text');
      }
      await shot(page, '07-play-tiers');

      // Enter raid via Ready Up flow (matches production lobby)
      await clickBtn(page, /^Ready Up$/i, 'ready-up');
      await page.waitForTimeout(500);
      await shot(page, '07b-preraid');
      const free = await clickBtn(page, /^Free Loadout$/i, 'free-loadout');
      if (!free) await clickBtn(page, /Ready Up with Free Loadout/i, 'free-legacy');
      await clickBtn(page, /Take Free Loadout|Take it|Deploy anyway/i, 'confirm-free');
      if (!(await clickBtn(page, /^Ready Up$/i, 'ready-preraid'))) {
        await clickBtn(page, /^Ready Up$/i, 'ready-retry');
      }
      const raidInfo = await waitRaid(page);
      console.log('raidInfo', raidInfo);
      if (!raidInfo) {
        note('Failed to enter raid');
        await shot(page, '08-raid-fail');
      } else {
        await page.waitForTimeout(1500);
        await shot(page, '08-raid-live');
        const layers = await inspectLayers(page);
        console.log('layers', JSON.stringify(layers, null, 2));
        fs.writeFileSync(path.join(OUT, 'layers.json'), JSON.stringify(layers, null, 2));

        if (layers.rendererId !== 'three') note(`Expected three renderer, got ${layers.rendererId}`);
        if (!layers.threeCanvasPresent) note('3D canvas missing in DOM');
        if (!layers.threeVisible) note('3D layer not visible (zero size)');
        if (Number(layers.uiZ) <= Number(layers.threeZ || 0)) note(`#ui z-index (${layers.uiZ}) not above 3D layer (${layers.threeZ})`);
        if (layers.instanceCounts && layers.instanceCounts.floors === 0) note('3D world has 0 floor instances');
        if (layers.camPos && (Number.isNaN(layers.camPos.x) || Number.isNaN(layers.camPos.y))) note('Camera position is NaN');
        const raid3dClass = await page.evaluate(() => document.getElementById('app')?.classList.contains('raid-3d'));
        if (!raid3dClass) note('#app missing raid-3d class during 3D raid');
        const phaserVis = await page.evaluate(() => {
          const phaser = document.querySelector('#game canvas:not(.three-canvas)');
          if (!phaser) return null;
          const pcs = getComputedStyle(phaser);
          return { opacity: pcs.opacity, visibility: pcs.visibility };
        });
        console.log('phaserVis', phaserVis);
        if (phaserVis && Number(phaserVis.opacity) > 0.05 && phaserVis.visibility !== 'hidden') {
          note('Phaser canvas not visually hidden during 3D raid');
        }

        // Note: WebGL readPixels often returns zeros without preserveDrawingBuffer —
        // visual verification is via screenshots, not GPU buffer sampling.
        const pixels = await sampleCanvasPixels(page);
        console.log('pixels', pixels);
        fs.writeFileSync(path.join(OUT, 'pixels.json'), JSON.stringify(pixels, null, 2));
        if (layers.instanceCounts && (layers.instanceCounts.floors || 0) > 0 && layers.camPos) {
          console.log('3d world built + camera positioned (visual check via screenshots)');
        } else {
          note('3D world/camera not ready for visual render');
        }

        // Pointer lock wiring
        const pl = await page.evaluate(() => {
          const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
          const c = raid?.renderer?.controls;
          return {
            locked: !!c?.locked,
            el: !!c?._el,
            hasRequest: typeof c?.requestPointerLock === 'function',
            hasDetach: typeof c?.detach === 'function',
            yaw: c?.yaw,
            pitch: c?.pitch,
          };
        });
        console.log('pointerLock state', pl);
        if (!pl.el) note('FirstPersonControls never attached to an element (pointer lock not wired)');
        if (!pl.hasDetach) note('FirstPersonControls missing detach() alias for dispose');

        // Try clicking canvas to request lock + move
        await page.mouse.click(640, 360);
        await page.waitForTimeout(200);
        await page.keyboard.down('w');
        await page.waitForTimeout(800);
        await page.keyboard.up('w');
        const afterMove = await page.evaluate(() => {
          const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
          return {
            me: raid?.me ? { x: raid.me.x, y: raid.me.y, aim: raid.me.aim } : null,
            cam: raid?.renderer?.camera ? {
              x: raid.renderer.camera.position.x,
              y: raid.renderer.camera.position.y,
              z: raid.renderer.camera.position.z,
              ry: raid.renderer.camera.rotation.y,
            } : null,
          };
        });
        console.log('afterMove', afterMove);
        await shot(page, '09-raid-after-wasd');

        // Open inventory (Tab)
        await page.keyboard.press('Tab');
        await page.waitForTimeout(500);
        const inv = await inspectLayers(page);
        console.log('inventory layers', { inventoryOpen: inv.inventoryOpen, pointerLockEl: inv.pointerLockEl, controlsLocked: inv.controlsLocked });
        if (!inv.inventoryOpen) note('Tab did not open raid inventory');
        await shot(page, '10-raid-inventory-over-3d');
        // Check inventory is clickable above 3D
        const invClick = await page.evaluate(() => {
          const invEl = document.querySelector('.raid-inv, .raid-inventory, #ui .inventory, .panel');
          if (!invEl) return { found: false };
          const r = invEl.getBoundingClientRect();
          const el = document.elementFromPoint(r.left + Math.min(40, r.width / 2), r.top + Math.min(40, r.height / 2));
          return {
            found: true,
            hit: el?.className || el?.tagName || null,
            inUi: !!el?.closest?.('#ui'),
            pointerEvents: getComputedStyle(invEl).pointerEvents,
          };
        });
        console.log('invClick', invClick);
        if (invClick.found && !invClick.inUi) note('Inventory click hit element outside #ui (z-index/pointer-events bug)');
        await page.keyboard.press('Tab');
        await page.waitForTimeout(300);

        // Pause menu ESC
        await page.keyboard.press('Escape');
        await page.waitForTimeout(400);
        await shot(page, '11-raid-pause');
        const pauseText = await page.evaluate(() => document.body?.innerText || '');
        const hasPause = /PAUSE|RESUME|QUIT|LEAVE|ABORT|LOBBY/i.test(pauseText);
        if (!hasPause) note('ESC pause menu not visible');

        // Quit to lobby via Abandon raid
        let quit = await clickBtn(page, /ABANDON/i, 'abandon-raid');
        if (quit) {
          await clickBtn(page, /^Abandon$/i, 'confirm-abandon');
        } else {
          quit = await clickBtn(page, /QUIT|LEAVE|ABORT|RETURN|LOBBY|GIVE UP|END TRAINING/i, 'quit-raid');
          await clickBtn(page, /YES|CONFIRM|QUIT|Abandon/i, 'confirm-quit');
        }
        // Death/result screen → continue to lobby (wait for it to mount)
        let back = false;
        for (let i = 0; i < 20 && !back; i++) {
          await page.waitForTimeout(300);
          back = await clickBtn(page, /Back to lobby/i, 'result-back');
          if (!back) back = await clickBtn(page, /BACK TO LOBBY|Back to party/i, 'result-back-alt');
        }
        if (!back) note('Result screen Back to lobby button not found');
        await page.waitForTimeout(800);
        await shot(page, '12-after-raid-exit');

        const post = await page.evaluate(() => {
          const three = document.querySelector('#game-3d, .game-3d-layer, canvas.three-canvas');
          const raidActive = !!window.__scorma?.game?.scene?.isActive?.('Raid');
          const body = document.body?.innerText || '';
          const lobby = /STASH|TRADER|CRAFTING|READY UP/i.test(body) && !/LOST IN THE DARK|EXTRACTED|BACK TO LOBBY/i.test(body);
          return {
            threeLeft: !!three,
            raidActive,
            lobby,
            bodyHasLobbyNav: /STASH|TRADER/i.test(body),
            pointerLock: document.pointerLockElement?.tagName || null,
            uiKids: document.getElementById('ui')?.children?.length || 0,
          };
        });
        console.log('post-raid', post);
        if (post.threeLeft) note('3D layer still in DOM after exiting raid');
        if (post.pointerLock) note('Pointer lock still held after exiting raid');
        if (!post.lobby) note('Did not return to interactive Lobby after raid exit');

        // Lobby interactive?
        const lobbyClick = await clickBtn(page, /^TRADER$/i, 'post-trader');
        if (!lobbyClick) note('Lobby not interactive after raid exit (Trader tab)');
        await shot(page, '13-lobby-after-exit');
      }

      await ctx.close();
    }
  } finally {
    await browser.close();
    if (preview) {
      try { preview.kill('SIGTERM'); } catch (_) { /* ignore */ }
    }
  }

  const report = {
    findings,
    pageErrors,
    consoleErrors,
    consoleWarnings: consoleWarnings.slice(0, 30),
    out: OUT,
  };
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
  console.log('\n=== AUDIT REPORT ===');
  console.log(JSON.stringify(report, null, 2));
  if (findings.length || pageErrors.length || consoleErrors.length) {
    console.log(`\nFAILED: ${findings.length} findings, ${pageErrors.length} pageerrors, ${consoleErrors.length} console errors`);
    process.exitCode = 1;
  } else {
    console.log('\nPASSED: no findings / pageerrors / console errors');
  }
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
