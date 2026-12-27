/**
 * HUD layout: overlaps, clipping, and truncation at school + mobile sizes.
 * Run: npm run build && node scripts/playwright/features-v36-hud-layout.mjs
 */
import '../stub-location.mjs';
import { spawn } from 'child_process';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SAVE_KEY } from '../../src/config.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = Number(process.env.SCORMA_PORT || 4173);
const BASE = `http://127.0.0.1:${PORT}/scorma-crawler/`;
const ARTIFACTS = '/opt/cursor/artifacts';

const VIEWPORTS = [
  ['1024x600', { width: 1024, height: 600 }],
  ['1280x720', { width: 1280, height: 720 }],
  ['1366x768', { width: 1366, height: 768 }],
  ['844x390', { width: 844, height: 390 }],
  ['390x844', { width: 390, height: 844 }],
];

const FOUR_MOD_NAMES = ['Hunted', 'Toxic Air', 'Volatile', 'Blackout'];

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

async function seedRaid(page, { deepDive = true } = {}) {
  await page.goto(`${BASE}?debug=1`, { waitUntil: 'networkidle', timeout: 120000 });
  await page.evaluate(({ key, deepDive }) => {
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
    window.__deepDiveStart = deepDive;
  }, { key: SAVE_KEY, deepDive });
  await page.reload({ waitUntil: 'networkidle' });
  await page.evaluate((deepDive) => {
    if (deepDive) window.__scorma.app.soloRaid('foundry', { deepDive: true, freeKit: true });
    else window.__scorma.app.soloRaid('foundry', { freeKit: true, tier: 'nightmare', mutators: ['glass', 'blackout', 'hunted', 'famine'] });
  }, deepDive);
  await page.waitForFunction(() => window.__scorma?.game?.scene?.getScene?.('Raid')?.me, { timeout: 45000 });
}

async function mountHudState(page, mode) {
  const deep = mode === 'deep';
  await seedRaid(page, { deepDive: deep });
  await page.evaluate((deep) => {
    const raid = window.__scorma.game.scene.getScene('Raid');
    if (deep) {
      raid.deepDive = { active: true, depth: 5, chainRewardMul: 1.88, baseSeed: raid.seed, accKills: 0, accCredits: 0 };
    }
    raid.mods = {
      ...raid.mods,
      tier: 'nightmare',
      mutators: ['hunted', 'toxic_air', 'volatile', 'blackout'],
      reward: 2.06,
      active: true,
    };
    raid.cfg.mutators = [...raid.mods.mutators];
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
    raid.wingHudText = 'Outer Wing';
    raid.solo = false;
    raid.remote.set('ally', { name: 'Mate', team: 1, dead: false, hp: 80, hpMax: 100, x: 100, y: 100 });
    raid.me.dead = true;
    raid.me.hp = 0;
    raid.spectating = true;
    raid.time_ = 5;
    raid.hud.lastSlow = 0;
    raid.refreshSpectateHud();
    raid.showDeathSummaryPanel({ cause: 'E2E test death', xp: 12, lostItems: [{}, {}] });
    raid.hud.update(raid.me, raid);
  }, deep);
  await page.waitForTimeout(450);
}

async function measureLayout(page) {
  return page.evaluate((modNames) => {
    const r = (s) => {
      const el = document.querySelector(s);
      if (!el) return null;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') return null;
      const b = el.getBoundingClientRect();
      if (b.width < 1 && b.height < 1) return null;
      return { left: b.left, top: b.top, right: b.right, bottom: b.bottom, width: b.width, height: b.height };
    };
    const clipped = (s) => {
      const el = document.querySelector(s);
      if (!el || getComputedStyle(el).display === 'none') return false;
      return el.scrollHeight > el.clientHeight + 2 || el.scrollWidth > el.clientWidth + 2;
    };
    const modsEl = document.querySelector('.hud-mods');
    const modsText = modsEl?.textContent || '';
    const modsTitle = modsEl?.title || '';
    const modsMissing = modNames.filter((n) => !modsText.includes(n) && !modsTitle.includes(n));
    const deepEl = document.querySelector('.hud-deep-top');
    const deepDisplay = deepEl ? getComputedStyle(deepEl).display : 'none';
    return {
      deep: deepDisplay !== 'none' ? r('.hud-deep-top') : null,
      mods: r('.hud-mods'),
      timer: r('.timer'),
      boss: r('.boss-under-timer'),
      spectate: r('.spectate-hud'),
      leaveBtn: r('.spectate-hud .btn'),
      death: r('.death-panel'),
      log: r('.log'),
      minimap: r('.minimap'),
      objective: r('.hud-obj'),
      spectateCount: document.querySelectorAll('#ui .spectate-hud').length,
      deepText: deepEl?.textContent || '',
      modsText,
      modsMissing,
      modsClipped: clipped('.hud-mods'),
      deepClipped: deepEl && deepDisplay !== 'none' ? deepEl.scrollWidth > deepEl.clientWidth + 2 : false,
      timerClipped: clipped('.timer'),
      hudTopWidth: document.querySelector('.hud-top')?.getBoundingClientRect?.().width ?? 0,
    };
  }, FOUR_MOD_NAMES);
}

async function checkLayout(page, label, mode) {
  const boxes = await measureLayout(page);
  const pairs = [
    ['deep', 'mods', boxes.deep, boxes.mods],
    ['deep', 'timer', boxes.deep, boxes.timer],
    ['deep', 'minimap', boxes.deep, boxes.minimap],
    ['timer', 'mods', boxes.timer, boxes.mods],
    ['boss', 'mods', boxes.boss, boxes.mods],
    ['boss', 'objective', boxes.boss, boxes.objective],
    ['boss', 'minimap', boxes.boss, boxes.minimap],
    ['spectate', 'minimap', boxes.spectate, boxes.minimap],
    ['spectate', 'objective', boxes.spectate, boxes.objective],
    ['spectate', 'deep', boxes.spectate, boxes.deep],
    ['spectate', 'boss', boxes.spectate, boxes.boss],
    ['death', 'spectate', boxes.death, boxes.spectate],
    ['death', 'leaveBtn', boxes.death, boxes.leaveBtn],
    ['log', 'boss', boxes.log, boxes.boss],
  ];
  const hits = [];
  for (const [a, b, ra, rb] of pairs) {
    if (overlaps(ra, rb)) hits.push(`overlap:${a}/${b}`);
  }
  if (boxes.spectateCount !== 1) hits.push(`spectate-panels=${boxes.spectateCount}`);
  if (boxes.deepText && boxes.deepText.length > 24) hits.push(`deep-banner-long:${boxes.deepText.length}`);
  if (boxes.deepClipped) hits.push('deep-banner-clipped');
  if (boxes.modsClipped && boxes.modsMissing.length) hits.push(`mods-truncated:${boxes.modsMissing.join('+')}`);
  else if (boxes.modsMissing.length) hits.push(`mods-missing:${boxes.modsMissing.join('+')}`);
  if (boxes.timerClipped) hits.push('timer-clipped');
  if (boxes.hudTopWidth > 0 && boxes.hudTopWidth < 72) hits.push(`hud-top-narrow:${Math.round(boxes.hudTopWidth)}`);

  const shot = `${ARTIFACTS}/hud-${mode}-${label}.png`;
  await page.screenshot({ path: shot });
  return { label, mode, hits, boxes, shot };
}

async function main() {
  fs.mkdirSync(ARTIFACTS, { recursive: true });
  const vite = await ensurePreview();
  const { chromium } = await import('playwright');
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const report = { layouts: [], errors: [] };

  try {
    for (const mode of ['deep', 'normal']) {
      for (const [label, viewport] of VIEWPORTS) {
        const page = await browser.newPage({ viewport });
        await mountHudState(page, mode);
        const layout = await checkLayout(page, label, mode);
        report.layouts.push(layout);
        if (layout.hits.length) report.errors.push(`${mode}@${label}: ${layout.hits.join(', ')}`);
        await page.close();
      }
    }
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