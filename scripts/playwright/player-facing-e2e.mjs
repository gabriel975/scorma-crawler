/**
 * Playwright: verify player faces LEFT / RIGHT with aim, capture screenshots.
 * Artifacts → /opt/cursor/artifacts (or artifactsDir).
 *
 * Run: node scripts/playwright/player-facing-e2e.mjs
 */
import '../stub-location.mjs';
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { SAVE_KEY } from '../../src/config.js';
import { resolveArtifactsDir } from '../artifactsDir.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = resolveArtifactsDir();
fs.mkdirSync(OUT, { recursive: true });

const PORT = Number(process.env.SCORMA_PORT || 5193);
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
    name: 'FacingTester',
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
    cosmetics: { outfit: 'outfit_none', hat: 'hat_none', aura: 'aura_none', weaponSkin: 'weaponSkin_none' },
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

async function aimAndCapture(page, aim, label) {
  // Pin aim via gatherInput override so the raid update loop cannot snap back to the pointer.
  const info = await page.evaluate((a) => {
    const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
    const me = raid?.me;
    if (!me || !me.avatar?.body) return { ok: false, reason: 'no me/avatar' };
    me._facingTestAim = a;
    if (!raid._facingTestPatched) {
      const orig = raid.gatherInput.bind(raid);
      raid.gatherInput = () => {
        const input = orig();
        const ang = me._facingTestAim;
        if (Number.isFinite(ang)) {
          input.aimX = me.x + Math.cos(ang) * 120;
          input.aimY = me.y + Math.sin(ang) * 120;
        }
        return input;
      };
      raid._facingTestPatched = true;
    }
    // Hide held weapon so the face silhouette is unambiguous in screenshots.
    me.avatar.held.setVisible(false);
    raid.cameras?.main?.setZoom?.(6);
    raid.cameras?.main?.centerOn?.(me.x, me.y);
    return { ok: true };
  }, aim);
  if (!info.ok) return { ...info, shot: null };

  await page.waitForTimeout(350);
  const live = await page.evaluate(() => {
    const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
    const me = raid?.me;
    const body = me?.avatar?.body;
    if (!body) return { ok: false, reason: 'no body after tick' };
    return {
      ok: true,
      aim: me.aim,
      cos: Math.cos(me.aim),
      tex: body.texture?.key,
      flipX: !!body.flipX,
      frame: body.frame?.name ?? body.frame?.index,
    };
  });
  const shot = path.join(OUT, `player-facing-${label}.png`);
  await page.screenshot({ path: shot, fullPage: false });
  return { ...live, shot };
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
  await page.waitForTimeout(600);

  const started = await page.evaluate(() => {
    const app = window.__scorma?.app;
    if (!app) return { ok: false, reason: 'no app' };
    try {
      if (typeof app.soloRaid === 'function') {
        app.soloRaid('training', { freeKit: true });
        return { ok: true, via: 'soloRaid' };
      }
      return { ok: false, reason: 'no soloRaid' };
    } catch (e) {
      return { ok: false, reason: String(e?.message || e) };
    }
  });
  if (!started.ok) errors.push(`raid start failed: ${started.reason}`);
  await page.waitForTimeout(3500);

  // Aim left (π) and right (0) — pure horizontal side views.
  const left = await aimAndCapture(page, Math.PI, 'left');
  const right = await aimAndCapture(page, 0, 'right');
  console.log('facing left', left);
  console.log('facing right', right);

  if (!left.ok || !right.ok) {
    errors.push(`aim capture failed left=${JSON.stringify(left)} right=${JSON.stringify(right)}`);
  } else {
    // Layered looks use plook_*_side; armorless falls back to player_side.
    const sideOk = (tex) => typeof tex === 'string' && (tex === 'player_side' || /(?:^|_)side$/.test(tex) || /plook_\d+_side$/.test(tex));
    if (!sideOk(left.tex)) errors.push(`left tex=${left.tex}, expected player_side or plook_*_side`);
    if (!sideOk(right.tex)) errors.push(`right tex=${right.tex}, expected player_side or plook_*_side`);
    if (left.flipX) errors.push('aim LEFT must NOT set flipX (art faces left)');
    if (!right.flipX) errors.push('aim RIGHT must set flipX (art faces left, flip for right)');
  }

  await browser.close();
  if (vite) {
    try { process.kill(-vite.pid, 'SIGTERM'); } catch (_) { vite.kill('SIGTERM'); }
  }

  if (errors.length) {
    console.error('player-facing-e2e FAIL', errors);
    process.exit(1);
  }
  console.log('player-facing-e2e: PASS');
  console.log('shots', left.shot, right.shot);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
