/**
 * Playwright: load foundry/conservatory/catacombs/observatory/training raids
 * and verify maps play with zero console/page errors. Confirms winged mapgen.
 *
 * Env: SCORMA_URL (default http://127.0.0.1:4173/scorma-crawler/?debug=1)
 */
import { spawn } from 'child_process';
import { setTimeout as sleep } from 'timers/promises';

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch (_) {
  console.log('test-raid-mapgen-runtime: skip playwright (not installed)');
  process.exit(0);
}

const BASE = process.env.SCORMA_URL || 'http://127.0.0.1:4173/scorma-crawler/?debug=1';
const PREVIEW_PORT = 4173;
const BIOMES = ['foundry', 'conservatory', 'catacombs', 'observatory', 'training'];

function isNoise(msg) {
  const s = String(msg || '');
  return /favicon|DevTools|Download the React|CursorBrowser|vite.*hmr|Failed to load resource.*favicon|AudioContext|WebGL|GL_|swiftshader|GroupMarkerNotSet/i.test(s);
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
  for (let i = 0; i < 60; i++) {
    await page.waitForTimeout(400);
    const info = await page.evaluate(() => {
      const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
      const canvases = [...document.querySelectorAll('canvas')];
      const big = canvases.some((c) => (c.offsetWidth || 0) >= 640);
      return {
        big,
        hasMe: !!raid?.me,
        genMode: raid?.level?.genMode || null,
        rooms: raid?.level?.placedRooms?.length || 0,
        spawns: raid?.level?.spawns?.length || 0,
        extracts: raid?.level?.extracts?.length || 0,
      };
    });
    if (info.big && info.hasMe) return info;
  }
  return null;
}

const SAVE = {
  version: 3,
  name: 'MapgenRaid',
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

async function main() {
  const preview = await ensurePreview();
  const browser = await chromium.launch({ headless: true });

  for (const biome of BIOMES) {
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
    console.log(biome, 'status', res?.status());
    await page.waitForTimeout(1000);

    const started = await page.evaluate((b) => {
      const app = window.__scorma?.app;
      if (!app?.soloRaid) return false;
      app.soloRaid(b);
      return true;
    }, biome);
    if (!started) throw new Error(`${biome}: soloRaid unavailable`);

    const info = await waitRaid(page);
    if (!info) throw new Error(`${biome}: failed to enter raid`);

    // Walk a few frames / move so the map is actually "playing".
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(400);
    await page.keyboard.up('KeyW');
    await page.keyboard.down('KeyD');
    await page.waitForTimeout(400);
    await page.keyboard.up('KeyD');
    await page.waitForTimeout(300);

    const live = await page.evaluate(() => {
      const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
      const layers = {
        ground: !!raid?.ground,
        decals: !!raid?.decalsLayer,
        shadows: !!raid?.shadowLayer,
        fog: !!raid?.fogLayer,
        atmosphere: !!raid?.atmosphere && !raid.atmosphere.destroyed,
        tileAnim: !!raid?.tileAnim && !raid.tileAnim.destroyed,
        glow: Array.isArray(raid?.glowSprites),
      };
      const particleCount = raid?.atmosphere?.particleCount ?? 0;
      const glowCount = raid?.glowSprites?.length ?? 0;
      const maxParticles = 120;
      const maxGlow = 40;
      const placed = raid?.level?.placedRooms || [];
      const wings = new Set(placed.map((p) => p.wingId).filter(Boolean));
      const landmarks = placed.filter((p) => p.type === 'landmark' || p.landmarkName).length;
      const boss = placed.find((p) => p.type === 'boss');
      const hatch = (raid?.level?.extracts || []).find((e) => e.type === 'hatch');
      const t0 = performance.now();
      return {
        alive: !!raid?.me && (raid.me.hp == null || raid.me.hp > 0),
        genMode: raid?.level?.genMode || null,
        rooms: placed.length,
        spawns: raid?.level?.spawns?.length || 0,
        extracts: raid?.level?.extracts?.length || 0,
        tinyRooms: placed.filter((p) => p.w <= 5 && p.h <= 5).length,
        training: !!raid?.training,
        wingCount: wings.size,
        landmarks,
        bossWing: boss?.wingId || null,
        hasHatch: !!hatch,
        hasWingHud: typeof raid?.wingHudText === 'string',
        hasWingLabels: !!(raid?.level?.wings?.labels),
        // Phase 5 PR3 interactivity
        coverCount: raid?.cover?.size || raid?.level?.cover?.length || 0,
        explosiveCount: raid?.explosiveProps?.size || raid?.level?.explosives?.length || 0,
        trapCount: raid?.biomeTraps?.size || raid?.level?.biomeTraps?.length || 0,
        shortcutCount: raid?.shortcuts?.size || raid?.level?.shortcuts?.length || 0,
        hazardMarkerCount: raid?.hazardMarkers?.length || raid?.level?.hazardMarkers?.length || 0,
        hazardId: raid?.hazardDef?.id || raid?.hazardState?.id || null,
        layers,
        particleCount,
        glowCount,
        maxParticles,
        maxGlow,
        sampleMs: performance.now() - t0,
      };
    });

    if (pageErrors.length) throw new Error(`${biome} page errors:\n${pageErrors.join('\n')}`);
    if (consoleErrors.length) throw new Error(`${biome} console errors:\n${consoleErrors.join('\n')}`);
    if (!live.alive) throw new Error(`${biome}: player not alive after load`);
    if (biome === 'training') {
      if (!live.training) throw new Error(`${biome}: expected training raid flag`);
      if (live.genMode !== 'training') throw new Error(`${biome}: expected training genMode, got ${live.genMode}`);
    } else {
      if (live.genMode !== 'rooms') throw new Error(`${biome}: expected rooms genMode, got ${live.genMode}`);
      if (live.rooms < 10) throw new Error(`${biome}: too few placed rooms (${live.rooms})`);
      if (live.tinyRooms) throw new Error(`${biome}: found ${live.tinyRooms} ≤5×5 placed rooms`);
      if (!live.extracts) throw new Error(`${biome}: missing extracts`);
      if (live.wingCount < 3) throw new Error(`${biome}: expected 3 wings, got ${live.wingCount}`);
      if (live.landmarks < 4) throw new Error(`${biome}: expected ≥4 landmarks, got ${live.landmarks}`);
      if (!live.hasWingLabels) throw new Error(`${biome}: missing level.wings labels`);
      if (!live.hasHatch) throw new Error(`${biome}: missing hatch (deep extract)`);
      if (!live.coverCount) throw new Error(`${biome}: expected destructible cover`);
      if (!live.explosiveCount) throw new Error(`${biome}: expected explosive props`);
      if (!live.trapCount) throw new Error(`${biome}: expected biome traps`);
      if (!live.shortcutCount) throw new Error(`${biome}: expected shortcuts`);
      if (!live.hazardMarkerCount) throw new Error(`${biome}: expected hazard markers`);
      if (!live.hazardId) throw new Error(`${biome}: expected hazard def`);
    }
    if (!live.spawns) throw new Error(`${biome}: missing spawns`);
    for (const [k, ok] of Object.entries(live.layers)) {
      if (!ok) throw new Error(`${biome}: visual layer missing — ${k}`);
    }
    if (live.particleCount > live.maxParticles) {
      throw new Error(`${biome}: ambient particles ${live.particleCount} > ${live.maxParticles}`);
    }
    if (live.glowCount > live.maxGlow) {
      throw new Error(`${biome}: glow sprites ${live.glowCount} > ${live.maxGlow}`);
    }

    console.log(biome, 'ok', live);
    await ctx.close();
  }

  await browser.close();
  if (preview) {
    try { preview.kill('SIGTERM'); } catch (_) { /* ignore */ }
  }
  console.log(`test-raid-mapgen-runtime: ok (${BIOMES.join(', ')})`);
  // Preview children can keep the event loop alive — exit explicitly.
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
