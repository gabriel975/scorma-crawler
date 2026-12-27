/**
 * HUD layout: no overlaps at common resolutions (deep dive depth 5, boss, spectator).
 * Run: npm run build && node scripts/playwright/features-v36-hud-layout.mjs
 */
import '../stub-location.mjs';
import { spawn } from 'child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SAVE_KEY } from '../../src/config.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = Number(process.env.SCORMA_PORT || 4173);
const BASE = `http://127.0.0.1:${PORT}/scorma-crawler/`;
const ARTIFACTS = '/opt/cursor/artifacts';

const VIEWPORTS = [
  ['1024x600', { width: 1024, height: 600 }],
  ['1280x720', { width: 1280, height: 720 }],
  ['1280x800', { width: 1280, height: 800 }],
  ['1366x768', { width: 1366, height: 768 }],
  ['1920x1080', { width: 1920, height: 1080 }],
  ['844x390', { width: 844, height: 390 }],
  ['390x844', { width: 390, height: 844 }],
];

async function waitServer(url, ms = 90000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    try {
      const r = await fetch(url, { redirect: 'manual' });
      if (r.ok || r.status === 304) return;
    } catch (_) { /* retry */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`server not up: ${url}`);
}

async function ensurePreview() {
  try {
    await waitServer(BASE, 2000);
    return null;
  } catch {
    const child = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], {
      cwd: ROOT, stdio: 'ignore', detached: true,
    });
    await waitServer(BASE);
    return child;
  }
}

function overlaps(a, b, pad = 2) {
  if (!a || !b || a.width < 1 || b.width < 1) return false;
  return !(a.right + pad <= b.left || a.left >= b.right + pad || a.bottom + pad <= b.top || a.top >= b.bottom + pad);
}

async function mountStressHud(page) {
  await page.goto(`${BASE}?debug=1`, { waitUntil: 'networkidle', timeout: 120000 });
  await page.evaluate(({ key }) => {
    localStorage.setItem(key, JSON.stringify({
      version: 6,
      name: 'HudTest',
      nameSet: true,
      credits: 500,
      raidTiers: { foundry: 2, conservatory: 2, catacombs: 2, observatory: 2 },
      styleTokens: 0,
      stash: [],
      loadout: { bag: [], primary: null, secondary: null, melee: null },
      settings: { sound: false, shake: false, lowFx: true },
      selectedMap: 'foundry',
    }));
  }, { key: SAVE_KEY });
  await page.reload({ waitUntil: 'networkidle' });
  await page.evaluate(() => window.__scorma.app.soloRaid('foundry', { deepDive: true, freeKit: true }));
  await page.waitForFunction(() => window.__scorma?.game?.scene?.getScene?.('Raid')?.me, { timeout: 45000 });

  await page.evaluate(() => {
    const raid = window.__scorma.game.scene.getScene('Raid');
    raid.deepDive = { active: true, depth: 5, chainRewardMul: 1.88, baseSeed: raid.seed, accKills: 0, accCredits: 0 };
    raid.mods = {
      ...raid.mods,
      tier: 'nightmare',
      mutators: ['hunted', 'toxic_air', 'volatile', 'blackout'],
      reward: 2.06,
      active: true,
    };
    raid.boss = {
      type: 'drill_colossus',
      def: { name: 'Drill Colossus' },
      hp: 600,
      maxHp: 1000,
      bossPhase: 1,
      coreExposed: false,
      x: 200,
      y: 200,
    };
    raid.bossVisible = true;
    raid.objectiveText = 'Furnace Line 0/3';
    raid.solo = false;
    raid.remote.set('ally', { name: 'Mate', team: 1, dead: false, hp: 80, hpMax: 100, x: 100, y: 100 });
    raid.me.dead = true;
    raid.me.hp = 0;
    raid.spectating = true;
    raid.time_ = 3;
    raid.hud.lastSlow = 0;
    raid.refreshSpectateHud();
    raid.hud.update(raid.me, raid);
  });
  await page.waitForTimeout(400);
}

async function checkLayout(page, label) {
  const boxes = await page.evaluate(() => {
    const r = (s) => {
      const el = document.querySelector(s);
      if (!el || el.offsetParent === null && getComputedStyle(el).display === 'none') return null;
      const b = el.getBoundingClientRect();
      if (b.width < 2 && b.height < 2) return null;
      return { left: b.left, top: b.top, right: b.right, bottom: b.bottom, width: b.width, height: b.height };
    };
    return {
      deep: r('.hud-deep-top'),
      mods: r('.hud-mods'),
      timer: r('.timer'),
      boss: r('.boss-under-timer'),
      spectate: r('.spectate-hud'),
      log: r('.log'),
      spectateCount: document.querySelectorAll('#ui .spectate-hud').length,
      deepText: document.querySelector('.hud-deep-top')?.textContent || '',
    };
  });

  const pairs = [
    ['deep', 'mods', boxes.deep, boxes.mods],
    ['deep', 'timer', boxes.deep, boxes.timer],
    ['spectate', 'deep', boxes.spectate, boxes.deep],
    ['spectate', 'boss', boxes.spectate, boxes.boss],
    ['boss', 'mods', boxes.boss, boxes.mods],
    ['log', 'boss', boxes.log, boxes.boss],
  ];
  const hits = [];
  for (const [a, b, ra, rb] of pairs) {
    if (overlaps(ra, rb)) hits.push(`${a}/${b}`);
  }
  if (boxes.spectateCount !== 1) {
    hits.push(`spectate-panels=${boxes.spectateCount}`);
  }
  if (boxes.deepText && boxes.deepText.length > 28) {
    hits.push(`deep-banner-long:${boxes.deepText.length}`);
  }
  await page.screenshot({ path: `${ARTIFACTS}/hud-layout-${label}.png` });
  return { label, hits, boxes, deepText: boxes.deepText };
}

async function multiDescendSpectateCount(page) {
  await page.goto(`${BASE}?debug=1`, { waitUntil: 'networkidle', timeout: 120000 });
  await page.evaluate(({ key }) => {
    localStorage.setItem(key, JSON.stringify({
      version: 6, name: 'Spec', nameSet: true, credits: 100,
      raidTiers: { foundry: 2 }, stash: [], loadout: { bag: [] },
      settings: { sound: false, lowFx: true }, selectedMap: 'foundry',
    }));
  }, { key: SAVE_KEY });
  await page.reload({ waitUntil: 'networkidle' });
  await page.evaluate(() => window.__scorma.app.soloRaid('foundry', { deepDive: true, freeKit: true }));
  await page.waitForFunction(() => window.__scorma?.game?.scene?.getScene?.('Raid')?.deepDive, { timeout: 45000 });

  const counts = [];
  for (let depth = 2; depth <= 5; depth++) {
    await page.evaluate((d) => {
      const raid = window.__scorma.game.scene.getScene('Raid');
      raid.solo = false;
      raid.isAuthority = false;
      raid.remote.set('ally', { name: 'Ally', dead: false, hp: 50, x: 80, y: 80 });
      raid.me.dead = true;
      raid.me.hp = 0;
      raid.spectating = true;
      raid.applyDeepDescendNet({
        seed: 1000 + d,
        hasBoss: false,
        tier: 'nightmare',
        mutators: raid.mods?.mutators || ['blackout'],
        deepDive: {
          active: true, depth: d, chainRewardMul: 1 + d * 0.1,
          baseSeed: raid.deepDive.baseSeed, accKills: 0, accCredits: 0,
        },
        carry: {},
      });
    }, depth);
    await page.waitForFunction((d) => window.__scorma?.game?.scene?.getScene?.('Raid')?.deepDive?.depth === d, depth, { timeout: 45000 });
    await page.waitForTimeout(300);
    const n = await page.evaluate(() => document.querySelectorAll('#ui .spectate-hud').length);
    counts.push({ depth, panels: n });
  }
  return counts;
}

async function main() {
  const vite = await ensurePreview();
  const { chromium } = await import('playwright');
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const report = { layouts: [], descendPanels: null, errors: [] };

  try {
    for (const [label, viewport] of VIEWPORTS) {
      const page = await browser.newPage({ viewport });
      await mountStressHud(page);
      const layout = await checkLayout(page, label);
      report.layouts.push(layout);
      if (layout.hits.length) report.errors.push(`${label}: ${layout.hits.join(', ')}`);
      await page.close();
    }
    const specPage = await browser.newPage({ viewport: { width: 1024, height: 600 } });
    report.descendPanels = await multiDescendSpectateCount(specPage);
    const bad = report.descendPanels.filter((x) => x.panels !== 1);
    if (bad.length) report.errors.push(`spectate-dupe: ${JSON.stringify(bad)}`);
    await specPage.close();
  } catch (e) {
    report.errors.push(String(e?.message || e));
    console.error(e);
    process.exitCode = 1;
  } finally {
    await browser.close();
    if (vite) try { process.kill(-vite.pid, 'SIGTERM'); } catch (_) { /* ignore */ }
  }

  console.log(JSON.stringify(report, null, 2));
  if (report.errors.length) {
    console.error('features-v36-hud-layout: FAIL');
    process.exit(1);
  }
  console.log('features-v36-hud-layout: PASS');
}

main().catch((e) => { console.error(e); process.exit(1); });