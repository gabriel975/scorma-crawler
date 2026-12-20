/**
 * Live-raid Playwright check: throw every throwable (frag, stun, flare, smoke,
 * incendiary) and assert the spawned projectile uses the exact item texture key
 * with zero page/console errors.
 *
 * Env: SCORMA_URL (default http://127.0.0.1:4173/scorma-crawler/)
 * Screenshots: /opt/cursor/artifacts/throwable-flight-*.png
 *
 * Run: node scripts/test-throwable-flight-runtime.mjs
 */
import { chromium } from 'playwright';
import fs from 'fs';
import { resolveArtifactsDir } from './artifactsDir.mjs';

const BASE = process.env.SCORMA_URL || 'http://127.0.0.1:4173/scorma-crawler/';
const OUT = resolveArtifactsDir();

function isNoise(msg) {
  const s = String(msg || '');
  return /favicon|DevTools|Download the React|CursorBrowser|vite.*hmr|Failed to load resource.*favicon|AudioContext|WebGL|GL_CLOSE_PATH|swiftshader|GroupMarkerNotSet/i.test(s);
}

const RICH_SAVE = {
  version: 3,
  name: 'ThrowTex',
  credits: 99999,
  xp: 200,
  level: 10,
  attrPoints: 0,
  attrNodes: ['core'],
  stash: [],
  loadout: {
    weapon1: { uid: 'w1', id: 'gun_scrap_smg', qty: 1, mods: [null, null, null, null], mag: 16 },
    weapon2: null,
    weapon3: null,
    kit: { uid: 'k1', id: 'kit_basic', qty: 1 },
    shield: null,
    quick1: { uid: 'q1', id: 'c_frag', qty: 4 },
    quick2: { uid: 'q2', id: 'c_stun', qty: 3 },
    quick3: { uid: 'q3', id: 'c_flare', qty: 4 },
    quick4: { uid: 'q4', id: 'c_smoke', qty: 3 },
    quick5: { uid: 'q5', id: 'c_incendiary', qty: 3 },
    quick6: null, quick7: null, quick8: null, quick9: null,
    safe1: null, safe2: null, safe3: null,
    bag: [
      { uid: 'a1', id: 'ammo_light', qty: 80 },
      { uid: 't1', id: 'c_frag', qty: 4 },
      { uid: 't2', id: 'c_stun', qty: 3 },
      { uid: 't3', id: 'c_flare', qty: 4 },
      { uid: 't4', id: 'c_smoke', qty: 3 },
      { uid: 't5', id: 'c_incendiary', qty: 3 },
    ],
  },
  freeKit: false,
  lore: [],
  stats: { raids: 0, extractions: 0, deaths: 0, kills: 0, bossKills: 0, creditsEarned: 0 },
  settings: { sound: false, shake: false },
};

const EXPECTED = {
  frag: 'c_frag',
  stun: 'c_stun',
  flare: 'c_flare',
  smoke: 'c_smoke',
  incendiary: 'c_incendiary',
};

async function waitRaid(page) {
  for (let i = 0; i < 50; i++) {
    await page.waitForTimeout(300);
    const info = await page.evaluate(() => {
      const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
      const active = !!(window.__scorma?.game?.scene?.isActive?.('Raid'));
      return { active, hasMe: !!raid?.me };
    });
    if (info.active && info.hasMe) return true;
  }
  return false;
}

async function main() {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
      || (fs.existsSync('/usr/local/bin/google-chrome') ? '/usr/local/bin/google-chrome' : undefined),
  });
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
  }, RICH_SAVE);

  const url = BASE.includes('?') ? `${BASE}&debug=1` : `${BASE}?debug=1`;
  const res = await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
  console.log('status', res?.status());
  await page.waitForTimeout(1200);

  const started = await page.evaluate(() => {
    const app = window.__scorma?.app;
    if (!app?.soloRaid) return false;
    app.soloRaid('training', { trainingMonsters: false });
    return true;
  });
  if (!started) throw new Error('soloRaid unavailable (need ?debug=1)');
  if (!(await waitRaid(page))) throw new Error('Failed to enter raid/training');
  await page.waitForTimeout(500);

  // Confirm every expected flight texture is baked before throwing.
  const bakeCheck = await page.evaluate((expected) => {
    const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
    if (!raid?.textures) return { ok: false, error: 'no raid textures' };
    const missing = [];
    for (const key of Object.values(expected)) {
      if (!raid.textures.exists(key)) missing.push(key);
      else {
        const tex = raid.textures.get(key);
        if (!tex || tex.key === '__MISSING') missing.push(`${key}→__MISSING`);
      }
    }
    return { ok: missing.length === 0, missing };
  }, EXPECTED);
  console.log('bakeCheck', JSON.stringify(bakeCheck));
  if (!bakeCheck.ok) {
    console.error('FAIL: throwable flight textures not baked', bakeCheck.missing);
    await browser.close();
    process.exit(1);
  }

  // Hook Image creation so we can observe the texture key used by throwItem.
  await page.evaluate(() => {
    const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
    window.__throwProbe = { events: [] };
    const orig = raid.add.image.bind(raid.add);
    raid.add.image = (...args) => {
      const img = orig(...args);
      const key = typeof args[2] === 'string' ? args[2] : args[2]?.key;
      window.__throwProbe.events.push({
        x: args[0], y: args[1], key, frame: args[3] ?? null, t: performance.now(),
      });
      return img;
    };
  });

  const results = [];
  for (const [kind, expectedKey] of Object.entries(EXPECTED)) {
    const before = Date.now();
    const spawn = await page.evaluate((k) => {
      const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
      const me = raid?.me;
      if (!raid || !me) return { ok: false, error: 'no me' };
      const probeStart = window.__throwProbe.events.length;
      me.aim = 0;
      me.aimPointX = me.x + 80;
      me.aimPointY = me.y;
      raid.throwItem(me, k);
      // Immediate children created for this throw (projectile + shadow).
      const created = window.__throwProbe.events.slice(probeStart);
      const flight = created.find((e) => e.key && e.key !== 'shadow' && e.key !== '__MISSING');
      return {
        ok: !!flight,
        flightKey: flight?.key || null,
        created: created.map((e) => e.key),
        exists: raid.textures.exists(flight?.key || ''),
        isMissing: flight?.key === '__MISSING',
      };
    }, kind);

    // Let the arc tween run briefly so the sprite is visible for screenshots.
    await page.waitForTimeout(180);
    const shot = `${OUT}/throwable-flight-${kind}.png`;
    await page.screenshot({ path: shot, fullPage: false });

    const pass = spawn.ok
      && spawn.flightKey === expectedKey
      && spawn.exists
      && !spawn.isMissing;

    results.push({ kind, expectedKey, ...spawn, pass, shot });
    console.log('throw', kind, JSON.stringify(spawn), pass ? 'PASS' : 'FAIL');

    // Wait out the rest of the tween + detonation so the next throw is clean.
    await page.waitForTimeout(400);
    void before;
  }

  await page.screenshot({ path: `${OUT}/throwable-flight-final.png`, fullPage: false });

  const failed = results.filter((r) => !r.pass);
  const realPageErrors = pageErrors.filter((e) => !isNoise(e));
  const realConsoleErrors = consoleErrors.filter((e) => !isNoise(e) && !/\[throw\]/.test(e));

  console.log('results', JSON.stringify(results, null, 2));
  console.log('pageErrors', realPageErrors);
  console.log('consoleErrors', realConsoleErrors);

  await browser.close();

  if (failed.length || realPageErrors.length || realConsoleErrors.length) {
    console.error('test-throwable-flight-runtime: FAIL');
    process.exit(1);
  }
  console.log('test-throwable-flight-runtime: PASS');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
