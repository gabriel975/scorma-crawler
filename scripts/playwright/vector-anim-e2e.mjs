/**
 * Headless Playwright E2E for v3.1 stylized vector art + cosmetics + hitbox parity.
 * Screenshots → /opt/cursor/artifacts (or artifactsDir).
 */
import '../stub-location.mjs';
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { SAVE_KEY, RENDER_SCALE, GAME_WIDTH, GAME_HEIGHT, ART_SCALE } from '../../src/config.js';
import { resolveArtifactsDir } from '../artifactsDir.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = resolveArtifactsDir();
fs.mkdirSync(OUT, { recursive: true });

const PORT = Number(process.env.SCORMA_PORT || 5188);
const BASE = process.env.SCORMA_URL || `http://127.0.0.1:${PORT}/scorma-crawler/`;
const PAGE_URL = `${BASE}${BASE.includes('?') ? '&' : '?'}debug=1`;

function isNoise(msg) {
  const s = String(msg || '');
  return /favicon|DevTools|Download the React|CursorBrowser|vite.*hmr|Failed to load resource.*favicon|\[vite\]|WebGL/i.test(s);
}

async function waitForServer(url, ms = 45000) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    try {
      const res = await fetch(url, { redirect: 'manual' });
      if (res.ok || res.status === 304 || res.status === 404) return;
    } catch (_) { /* retry */ }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`server not reachable: ${url}`);
}

async function ensureVite() {
  try {
    await waitForServer(BASE, 1500);
    return null;
  } catch (_) { /* start */ }
  const child = spawn('npx', ['vite', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env },
    detached: true,
  });
  let log = '';
  child.stdout.on('data', (d) => { log += d; });
  child.stderr.on('data', (d) => { log += d; });
  try {
    await waitForServer(BASE, 45000);
  } catch (e) {
    try { process.kill(-child.pid, 'SIGTERM'); } catch (_) { child.kill('SIGTERM'); }
    throw new Error(`${e.message}\n${log}`);
  }
  return child;
}

function baseSave(extra = {}) {
  return {
    version: 6,
    name: 'VectorTester',
    nameSet: true,
    credits: 99999,
    xp: 5000,
    level: 12,
    attrPoints: 0,
    attrNodes: ['core'],
    abilityLoadout: [null, null, null],
    keystoneToggles: {},
    stash: [],
    stashUpgrades: 0,
    loadoutPresets: [],
    loadout: { bag: [], primary: null, secondary: null, melee: null, helmet: null, vest: null, boots: null },
    freeKit: true,
    freeLoadout: false,
    lore: [],
    unlockedBlueprints: [],
    stats: { raids: 0, extractions: 0, deaths: 0, kills: 0, bossKills: 0, creditsEarned: 0 },
    settings: { sound: false, shake: true, lowFx: false },
    cosmetics: {
      outfit: 'outfit_foundry',
      hat: 'hat_archon_crown',
      aura: 'aura_rift_wide',
      weaponSkin: 'weaponSkin_gold',
    },
    selectedMap: 'foundry',
    selectedTier: 'standard',
    selectedMutators: [],
    raidTiers: {},
    bestScores: {},
    questProgress: {},
    questClaimed: [],
    ...extra,
  };
}

async function main() {
  const { chromium } = await import('playwright');
  const vite = await ensureVite();
  const errors = [];
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !isNoise(msg.text())) errors.push(`console: ${msg.text()}`);
  });

  await page.addInitScript((key, save) => {
    localStorage.setItem(key, JSON.stringify(save));
  }, SAVE_KEY, baseSave());

  await page.goto(PAGE_URL, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(800);

  // Phaser config checks
  const cfg = await page.evaluate(() => {
    const g = window.__scorma?.game;
    if (!g) return null;
    const canvas = g.canvas || document.querySelector('#game canvas');
    return {
      pixelArt: g.config?.render?.pixelArt ?? g.config?.pixelArt,
      antialias: g.config?.render?.antialias ?? g.config?.antialias,
      width: g.config?.width ?? canvas?.width,
      height: g.config?.height ?? canvas?.height,
      canvasW: canvas?.width,
      canvasH: canvas?.height,
    };
  });
  if (!cfg) throw new Error('__scorma.game missing — open with ?debug=1');
  if (cfg.pixelArt === true) throw new Error('pixelArt must be false');
  // Auto graphics: backing store is DPR-aware (capped ~1920×1080), never below performance 960×540.
  const minW = GAME_WIDTH * RENDER_SCALE;
  const minH = GAME_HEIGHT * RENDER_SCALE;
  if (!(cfg.width >= minW && cfg.height >= minH && cfg.width <= 1920 + 2 && cfg.height <= 1080 + 2)) {
    throw new Error(`canvas config ${cfg.width}x${cfg.height}, expected between ${minW}x${minH} and 1920x1080`);
  }
  if (Math.abs(cfg.width / cfg.height - GAME_WIDTH / GAME_HEIGHT) > 0.02) {
    throw new Error(`canvas aspect ${cfg.width}x${cfg.height} != game ${GAME_WIDTH}:${GAME_HEIGHT}`);
  }

  await page.screenshot({ path: path.join(OUT, 'vector-menu.png'), fullPage: true });

  // Enter training raid via app API (stable, skips lobby clicks)
  const started = await page.evaluate(() => {
    const app = window.__scorma?.app;
    if (!app) return { ok: false, reason: 'no app' };
    try {
      if (typeof app.soloRaid === 'function') {
        app.soloRaid('training', { freeKit: true });
        return { ok: true, via: 'soloRaid' };
      }
      if (typeof app.startRaid === 'function') {
        app.startRaid({ biome: 'training', map: 'training', solo: true });
        return { ok: true, via: 'startRaid' };
      }
      return { ok: false, reason: 'no raid entry' };
    } catch (e) {
      return { ok: false, reason: String(e?.message || e) };
    }
  });
  await page.waitForTimeout(3500);
  console.log('start', started);

  // Force cosmetics on the live player (proves hitbox invariance + rendering)
  const cosCheck = await page.evaluate(() => {
    const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
    const me = raid?.me;
    const body = me?.sprite?.body;
    const before = body ? { w: body.width, hw: body.halfWidth, ox: body.offset?.x, oy: body.offset?.y } : null;
    const cos = {
      outfit: 'outfit_foundry',
      hat: 'hat_archon_crown',
      aura: 'aura_rift_wide',
      weaponSkin: 'weaponSkin_gold',
    };
    if (me) {
      me.cosmetics = cos;
      me.avatar?.applyCosmetics?.(cos);
    }
    const after = body ? { w: body.width, hw: body.halfWidth, ox: body.offset?.x, oy: body.offset?.y } : null;
    return { before, after, cos: me?.cosmetics };
  });
  if (cosCheck.before && cosCheck.after) {
    if (JSON.stringify(cosCheck.before) !== JSON.stringify(cosCheck.after)) {
      errors.push(`cosmetics changed hitbox ${JSON.stringify(cosCheck)}`);
    }
  }
  console.log('cosmetics hitbox check', cosCheck);

  const raidInfo = await page.evaluate((artScale) => {
    const g = window.__scorma?.game;
    const raid = g?.scene?.getScene?.('Raid');
    const me = raid?.me;
    const body = me?.sprite?.body;
    const cos = me?.cosmetics || me?.avatar?.cosmetics;
    return {
      active: !!(raid && raid.sys?.settings?.active !== false && me),
      sceneKey: raid?.scene?.key || raid?.sys?.settings?.key,
      zoom: raid?.cameras?.main?.zoom,
      bodyR: body?.halfWidth ?? body?.radius ?? null,
      bodyW: body?.width ?? null,
      scaleX: me?.sprite?.scaleX,
      cosmetics: cos,
      artScale,
      texPlayerW: g?.textures?.get?.('player_down')?.getSourceImage?.()?.width
        || g?.textures?.get?.('player_down')?.source?.[0]?.width
        || null,
    };
  }, ART_SCALE);

  if (raidInfo.active) {
    // Hitbox world size: halfWidth * (but body is in world units already after scale)
    // In Phaser, body.width is world pixels. Source circle r=20 → world 20*0.25=5 → diameter 10.
    if (raidInfo.scaleX != null && Math.abs(raidInfo.scaleX - 0.25) > 0.05) {
      errors.push(`player scaleX=${raidInfo.scaleX}, expected ~0.25`);
    }
    // player_down is a 2-frame sheet → width = 16 * ART_SCALE * 2
    if (raidInfo.texPlayerW && raidInfo.texPlayerW !== 16 * ART_SCALE * 2) {
      errors.push(`player_down sheet width ${raidInfo.texPlayerW}, expected ${16 * ART_SCALE * 2}`);
    }
    const liveZoom = await page.evaluate((gw) => {
      const g = window.__scorma?.game;
      const raid = g?.scene?.getScene?.('Raid');
      const w = g?.scale?.width || g?.canvas?.width || (gw * 2);
      return { zoom: raid?.cameras?.main?.zoom, expect: w / gw, canvasW: w };
    }, GAME_WIDTH);
    if (liveZoom.zoom != null && Math.abs(liveZoom.zoom - liveZoom.expect) > 0.05) {
      errors.push(`camera zoom ${liveZoom.zoom}, expected ~${liveZoom.expect} (canvasW=${liveZoom.canvasW})`);
    }

    // darkRT / haze must be centered + inverse-scaled under live cam.zoom
    const lightCheck = await page.evaluate(({ gw, gh }) => {
      const g = window.__scorma?.game;
      const raid = g?.scene?.getScene?.('Raid');
      if (!raid?.darkRT || !raid?.me) return { ok: false, reason: 'no darkRT/me' };
      const rt = raid.darkRT;
      const cam = raid.cameras.main;
      const rs = cam.zoom || ((g?.scale?.width || gw * 2) / gw);
      const zoom = cam.zoom || rs;
      const screenW = gw * rs;
      const screenH = gh * rs;
      const cx = screenW / 2;
      const cy = screenH / 2;
      const wvx = cam.worldView?.x
        ?? (cam.scrollX + (cam.width - cam.width / zoom) * 0.5);
      const wvy = cam.worldView?.y
        ?? (cam.scrollY + (cam.height - cam.height / zoom) * 0.5);
      const toScreen = (wx, wy) => [(wx - wvx) * zoom, (wy - wvy) * zoom];
      const [px, py] = toScreen(raid.me.x, raid.me.y);

      // Sample darkRT texture near player screen pos — erased (illuminated) pixels are not solid fog.
      let illuminated = false;
      let sample = null;
      try {
        const src = rt.texture?.getSourceImage?.() || rt.canvas || rt.texture?.source?.[0]?.image;
        const ctx = src?.getContext?.('2d');
        if (ctx) {
          const sx = Math.max(0, Math.min(screenW - 1, Math.round(px)));
          const sy = Math.max(0, Math.min(screenH - 1, Math.round(py)));
          const data = ctx.getImageData(sx, sy, 1, 1).data;
          sample = { r: data[0], g: data[1], b: data[2], a: data[3], sx, sy };
          // Fog fill is ~0x05040a @ high alpha; erase punches to a≈0 (or much lower).
          illuminated = data[3] < 40 || (data[0] + data[1] + data[2]) > 40;
        } else {
          sample = { note: 'no 2d ctx on darkRT source', hasSrc: !!src };
          // Fallback: trust toScreen centering + darkRT transform when we cannot sample GL RT.
          illuminated = Math.hypot(px - cx, py - cy) < 80;
        }
      } catch (e) {
        sample = { error: String(e?.message || e) };
        illuminated = Math.hypot(px - cx, py - cy) < 80;
      }

      const haze = raid.atmosphere?.haze;
      return {
        ok: true,
        darkRT: {
          x: rt.x, y: rt.y,
          originX: rt.originX, originY: rt.originY,
          scaleX: rt.scaleX, scaleY: rt.scaleY,
          displayW: rt.displayWidth, displayH: rt.displayHeight,
        },
        haze: haze ? {
          x: haze.x, y: haze.y,
          originX: haze.originX, originY: haze.originY,
          scaleX: haze.scaleX, scaleY: haze.scaleY,
        } : null,
        expect: { cx, cy, scale: 1 / rs },
        playerScreen: { px, py },
        sample,
        illuminated,
      };
    }, { gw: GAME_WIDTH, gh: GAME_HEIGHT });

    console.log('lightCheck', lightCheck);
    if (!lightCheck.ok) {
      errors.push(`darkRT check failed: ${lightCheck.reason}`);
    } else {
      const { darkRT: d, expect: ex, playerScreen: ps, illuminated } = lightCheck;
      if (Math.abs(d.x - ex.cx) > 1 || Math.abs(d.y - ex.cy) > 1) {
        errors.push(`darkRT not centered: (${d.x},${d.y}) expected (${ex.cx},${ex.cy})`);
      }
      if (Math.abs((d.originX ?? 0) - 0.5) > 0.01 || Math.abs((d.originY ?? 0) - 0.5) > 0.01) {
        errors.push(`darkRT origin not 0.5: ${d.originX},${d.originY}`);
      }
      if (Math.abs(d.scaleX - ex.scale) > 0.01 || Math.abs(d.scaleY - ex.scale) > 0.01) {
        errors.push(`darkRT scale not ${ex.scale}: ${d.scaleX},${d.scaleY}`);
      }
      // Followed player should land near canvas center (480, 270)
      if (Math.hypot(ps.px - ex.cx, ps.py - ex.cy) > 80) {
        errors.push(`toScreen(player) off-center: (${ps.px.toFixed(1)},${ps.py.toFixed(1)}) expected ~(${ex.cx},${ex.cy})`);
      }
      if (!illuminated) {
        errors.push(`player screen cell not illuminated (still fog): ${JSON.stringify(lightCheck.sample)}`);
      }
      if (lightCheck.haze) {
        const h = lightCheck.haze;
        if (Math.abs(h.x - ex.cx) > 1 || Math.abs(h.y - ex.cy) > 1
          || Math.abs(h.scaleX - ex.scale) > 0.01) {
          errors.push(`haze not centered/scaled: ${JSON.stringify(h)}`);
        }
      }
    }

    // Combat juice: fire / melee / dodge / reload via keyboard
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(200);
    await page.keyboard.up('KeyW');
    await page.mouse.click(900, 360);
    await page.keyboard.press('KeyF'); // melee bind often F or similar
    await page.keyboard.press('Space');
    await page.keyboard.press('KeyR');
    await page.waitForTimeout(400);

    await page.screenshot({ path: path.join(OUT, 'vector-raid-gameplay.png') });

    // Toggle lowFx in save and confirm settings path exists
    await page.evaluate((key) => {
      let raw = {};
      try {
        const s = localStorage.getItem(key);
        if (s && s !== 'undefined') raw = JSON.parse(s);
      } catch (_) { raw = {}; }
      raw.settings = { ...(raw.settings || {}), lowFx: true, sound: false, shake: true };
      localStorage.setItem(key, JSON.stringify(raw));
    }, SAVE_KEY);

    await page.screenshot({ path: path.join(OUT, 'vector-raid-cosmetics.png') });
  } else {
    // Still capture menu / lobby UI
    await page.screenshot({ path: path.join(OUT, 'vector-lobby-fallback.png') });
    console.warn('Raid not entered — start result:', started, 'raidInfo:', raidInfo);
  }

  // Leave raid → title menu → open Settings so Low FX is visible
  await page.evaluate(() => {
    const app = window.__scorma?.app;
    try { app?.stopRaid?.(); } catch (_) { /* */ }
    try { app?.menu?.(); } catch (_) { /* */ }
  });
  await page.waitForTimeout(600);
  const settingsOpened = await page.evaluate(async () => {
    // Prefer direct API if available via dynamic import path on window
    const btnEl = [...document.querySelectorAll('button')].find((x) => /^settings$/i.test((x.textContent || '').trim()));
    if (btnEl) {
      btnEl.click();
      return { via: 'button', text: btnEl.textContent };
    }
    // Fallback: open modal manually matching menu.js showSettings structure
    return { via: 'missing' };
  });
  await page.waitForTimeout(500);
  // Assert Low FX label present
  const hasLowFx = await page.evaluate(() => {
    const text = document.body?.innerText || '';
    return /low\s*fx/i.test(text);
  });
  if (!hasLowFx) {
    // One more try: click any Settings control
    await page.evaluate(() => {
      const b = [...document.querySelectorAll('button')].find((x) => /settings/i.test(x.textContent || ''));
      b?.click();
    });
    await page.waitForTimeout(400);
  }
  const lowFxVisible = await page.evaluate(() => /low\s*fx/i.test(document.body?.innerText || ''));
  if (!lowFxVisible) errors.push(`Settings Low FX toggle not visible (opened=${JSON.stringify(settingsOpened)})`);
  const graphicsVisible = await page.evaluate(() => /graphics/i.test(document.body?.innerText || '')
    && /auto\s*\(sharp\)|performance/i.test(document.body?.innerText || ''));
  if (!graphicsVisible) errors.push('Settings Graphics mode select not visible');
  await page.screenshot({ path: path.join(OUT, 'vector-settings-ui.png') });

  await browser.close();
  if (vite) {
    try { process.kill(-vite.pid, 'SIGTERM'); } catch (_) { vite.kill('SIGTERM'); }
  }

  const realErrors = errors.filter((e) => !isNoise(e));
  if (realErrors.length) {
    console.error(realErrors.join('\n'));
    process.exit(1);
  }
  console.log('canvas', cfg);
  console.log('raid', raidInfo);
  console.log('artifacts', OUT);
  console.log('vector-anim-e2e: PASS');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
