/**
 * Boss bar phone regression — hidden when boss not visible; shown when engaged.
 * Run: npm run build && node scripts/playwright/boss-bar-phone-regression.mjs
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
const ART_DIR = process.env.SCORMA_BOSS_BAR_ART || '/opt/cursor/artifacts';
const PHASE = process.env.SCORMA_BOSS_BAR_PHASE || 'after';

const VIEWPORTS = [
  ['390x844', { width: 390, height: 844 }],
  ['844x390', { width: 844, height: 390 }],
];

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch {
  console.log('boss-bar-phone-regression: skip (playwright not installed)');
  process.exit(0);
}

async function waitServer(url, ms = 90000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    try {
      const r = await fetch(url, { redirect: 'manual' });
      if (r.ok || r.status === 304) return;
    } catch {
      /* retry */
    }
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
      cwd: ROOT,
      stdio: 'ignore',
      detached: true,
    });
    await waitServer(BASE);
    return child;
  }
}

async function seedRaid(page) {
  await page.goto(`${BASE}?debug=1`, { waitUntil: 'load', timeout: 120000 });
  await page.evaluate(({ key }) => {
    localStorage.setItem(key, JSON.stringify({
      version: 6,
      name: 'BossBarPhone',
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
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__scorma?.app?.soloRaid, { timeout: 45000 });
  await page.evaluate(() => {
    window.__scorma.app.soloRaid('foundry', { freeKit: true });
  });
  await page.waitForFunction(() => window.__scorma?.game?.scene?.getScene?.('Raid')?.me, { timeout: 45000 });
}

function bossBarVisible(page) {
  return page.evaluate(() => {
    const el = document.querySelector('.boss-under-timer');
    if (!el) return { missing: true, visible: false };
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const visible = cs.display !== 'none' && cs.visibility !== 'hidden' && r.height > 4 && r.width > 4;
    return {
      missing: false,
      visible,
      display: el.style.display || cs.display,
      bossVisible: window.__scorma?.game?.scene?.getScene?.('Raid')?.bossVisible,
      bossActive: document.querySelector('.hud')?.classList.contains('hud-boss-active'),
    };
  });
}

async function mountBossState(page, bossOn) {
  await page.evaluate((on) => {
    const raid = window.__scorma.game.scene.getScene('Raid');
    if (on) {
      raid.boss = {
        type: 'drill_colossus',
        def: { name: 'Drill Colossus', defense: 120, maxHp: 1000 },
        hp: 600,
        maxHp: 1000,
        bossPhase: 1,
        dead: false,
        x: raid.me.x + 48,
        y: raid.me.y,
      };
      raid.bossVisible = true;
    } else {
      raid.boss = null;
      raid.bossVisible = false;
    }
    raid.hud.update(raid.me, raid);
    raid.hud.scheduleRaidLayout();
  }, bossOn);
  await page.evaluate(() => new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  }));
  await page.waitForTimeout(120);
  if (bossOn) {
    await page.evaluate(() => {
      const raid = window.__scorma.game.scene.getScene('Raid');
      if (raid.boss) {
        raid.boss.x = raid.me.x + 48;
        raid.boss.y = raid.me.y;
        raid.bossVisible = true;
        raid.hud.update(raid.me, raid);
        raid.hud.scheduleRaidLayout();
      }
    });
    await page.waitForTimeout(80);
  }
}

fs.mkdirSync(ART_DIR, { recursive: true });

const preview = await ensurePreview();
let failed = 0;
const screenshots = [];

const browser = await chromium.launch({ headless: true });

for (const [label, viewport] of VIEWPORTS) {
  for (const bossOn of [false, true]) {
    const page = await browser.newPage({ viewport, hasTouch: true, isMobile: true });
    await seedRaid(page);
    await mountBossState(page, bossOn);

    const state = await bossBarVisible(page);
    const shotName = `raid-boss-bar-${PHASE}-${label}-boss${bossOn ? 'on' : 'off'}.png`;
    const shotPath = path.join(ART_DIR, shotName);
    await page.screenshot({ path: shotPath, fullPage: false });
    screenshots.push(shotPath);
    console.log('screenshot', shotPath);

    const expectVisible = bossOn;
    if (state.visible !== expectVisible) {
      console.error(`FAIL ${label} bossOn=${bossOn}: visible=${state.visible}`, state);
      failed += 1;
    } else {
      console.log(`ok ${label} bossOn=${bossOn} visible=${state.visible}`);
    }
    await page.close();
  }
}

await browser.close();
if (preview?.pid) process.kill(-preview.pid, 'SIGTERM');

if (failed) {
  console.error(`boss-bar-phone-regression: ${failed} failure(s)`);
  process.exit(1);
}
console.log('boss-bar-phone-regression ok');
console.log('screenshots:', screenshots.join('\n'));