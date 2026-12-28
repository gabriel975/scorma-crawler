/**
 * Capture lobby screenshots after removing the framed player stage.
 * Writes to /opt/cursor/artifacts (and artifactsDir fallback).
 *
 * Shots:
 *  - lobby-solo.png              (1280x720)
 *  - lobby-solo-laptop.png       (1366x768 school-laptop-ish)
 *  - lobby-coop.png              (1280x720 host+guest)
 *  - lobby-coop-laptop.png       (1366x768 host view with guest)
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
const OPT = '/opt/cursor/artifacts';
fs.mkdirSync(OPT, { recursive: true });

const PORT = Number(process.env.SCORMA_PORT || 5197);
const BASE = process.env.SCORMA_URL || `http://127.0.0.1:${PORT}/scorma-crawler/`;
const PAGE_URL = `${BASE}${BASE.includes('?') ? '&' : '?'}debug=1`;

function isNoise(msg) {
  const s = String(msg || '');
  return /favicon|DevTools|Download the React|CursorBrowser|vite.*hmr|Failed to load resource.*favicon|\[vite\]|WebGL|stun|ice|peerjs/i.test(s);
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
    name: extra.name || 'Penguin',
    nameSet: true,
    credits: 99999,
    xp: 8000,
    level: extra.level || 16,
    attrPoints: 0,
    attrNodes: ['core'],
    abilityLoadout: [null, null, null],
    keystoneToggles: {},
    stash: [],
    stashUpgrades: 0,
    loadoutPresets: [],
    loadout: {
      bag: [],
      primary: null,
      secondary: null,
      melee: null,
      helmet: null,
      vest: null,
      boots: null,
    },
    freeKit: false,
    freeLoadout: false,
    lore: [],
    unlockedBlueprints: [],
    stats: { raids: 0, extractions: 0, deaths: 0, kills: 0, bossKills: 0, creditsEarned: 0 },
    settings: { sound: false, shake: true, lowFx: false },
    cosmetics: {
      outfit: 'outfit_foundry',
      hat: 'hat_archon_crown',
      aura: 'aura_ember',
      weaponSkin: null,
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

function saveShot(name, buf) {
  const destOut = path.join(OUT, name);
  const destOpt = path.join(OPT, name);
  fs.writeFileSync(destOut, buf);
  fs.copyFileSync(destOut, destOpt);
  console.log('wrote', destOpt);
}

async function openLobby(browser, { name, level, viewport }) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !isNoise(msg.text())) errors.push(`console: ${msg.text()}`);
  });
  await page.goto(PAGE_URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.evaluate(({ key, save }) => {
    localStorage.setItem(key, JSON.stringify(save));
  }, { key: SAVE_KEY, save: baseSave({ name, level }) });
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForSelector('text=Start', { timeout: 30000 });
  await page.click('text=Start');
  await page.waitForSelector('.lobby-stage', { timeout: 30000 });
  await page.waitForSelector('.lobby-figure.local', { timeout: 15000 });
  await page.waitForTimeout(600);
  return { context, page, errors };
}

async function assertNoFrame(page, label) {
  const info = await page.evaluate(() => {
    const stage = document.querySelector('.lobby-stage');
    if (!stage) return { ok: false, reason: 'missing .lobby-stage' };
    const cs = getComputedStyle(stage);
    const bg = cs.backgroundImage + '|' + cs.backgroundColor;
    const empty = document.querySelectorAll('.lobby-figure.empty, .lobby-figure-slot').length;
    const before = getComputedStyle(stage, '::before').content;
    const after = getComputedStyle(stage, '::after').content;
    const box = cs.boxShadow;
    const hasPanelBg = /gradient|repeating/i.test(cs.backgroundImage)
      || (cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== 'transparent');
    const hasPseudo = (before && before !== 'none' && before !== 'normal')
      || (after && after !== 'none' && after !== 'normal');
    const hasInsetFrame = /inset/i.test(box) && box !== 'none';
    return {
      ok: !hasPanelBg && empty === 0 && !hasPseudo && !hasInsetFrame,
      bg,
      empty,
      before,
      after,
      box,
      figureCount: document.querySelectorAll('.lobby-figure').length,
      names: [...document.querySelectorAll('.lobby-figure-name')].map((el) => el.textContent),
    };
  });
  if (!info.ok) {
    throw new Error(`${label}: frame remnants detected ${JSON.stringify(info)}`);
  }
  console.log(`${label}: no frame`, info.names.join(' | '));
  return info;
}

async function main() {
  const { chromium } = await import('playwright');
  const vite = await ensureVite();
  const browser = await chromium.launch({ headless: true });
  const failures = [];

  try {
    // --- Solo lobby (desktop + laptop) ---
    {
      const { page, context, errors } = await openLobby(browser, {
        name: 'Penguin',
        level: 16,
        viewport: { width: 1280, height: 720 },
      });
      await assertNoFrame(page, 'solo-desktop');
      saveShot('lobby-solo.png', await page.screenshot({ fullPage: false, type: 'png' }));
      await page.click('button.top-nav-tab:has-text("Cosmetics")');
      await page.waitForSelector('.cosmetics-inline', { timeout: 10000 });
      saveShot('lobby-cosmetics-tab.png', await page.screenshot({ fullPage: false, type: 'png' }));
      await page.click('button.top-nav-tab:has-text("Lobby")');
      failures.push(...errors.map((e) => `solo: ${e}`));
      await context.close();
    }
    {
      const { page, context, errors } = await openLobby(browser, {
        name: 'Penguin',
        level: 16,
        viewport: { width: 1366, height: 768 },
      });
      await assertNoFrame(page, 'solo-laptop');
      saveShot('lobby-solo-laptop.png', await page.screenshot({ fullPage: false, type: 'png' }));
      failures.push(...errors.map((e) => `solo-laptop: ${e}`));
      await context.close();
    }

    // --- Co-op lobby: real Host Room + seeded guest roster (WebRTC join is flaky headless) ---
    const host = await openLobby(browser, {
      name: 'Penguin',
      level: 16,
      viewport: { width: 1280, height: 720 },
    });
    await host.page.click('text=Host Room');
    await host.page.waitForSelector('.party-code-val', { timeout: 45000 });
    const code = (await host.page.locator('.party-code-val').innerText()).trim();
    if (!code || code.length < 4) throw new Error(`host room code missing: ${code}`);
    console.log('hosted room', code);

    await host.page.waitForFunction(() => !!window.__scorma?.getStashScreen, null, { timeout: 15000 });
    await host.page.evaluate(async () => {
      const mod = await import('/scorma-crawler/src/net/net.js');
      const live = mod.net;
      if (!live?.connected || !live.isHost) throw new Error('expected connected host net');
      if (!live.roster.some((p) => p.id === 'guest-shot')) {
        live.roster.push({
          id: 'guest-shot',
          name: 'Partner',
          level: 9,
          ready: true,
          host: false,
          team: 1,
          joinSeq: 99,
          cos: { outfit: 'outfit_foundry', hat: null, aura: null, weaponSkin: null },
        });
      }
      live.emit?.('roster', live.roster);
      const screen = window.__scorma.getStashScreen();
      if (!screen) throw new Error('stash screen missing');
      screen.render();
    });
    await host.page.waitForFunction(
      () => document.querySelectorAll('.lobby-figure').length >= 2
        && [...document.querySelectorAll('.lobby-figure-name')].some((el) => /Partner/.test(el.textContent || '')),
      null,
      { timeout: 15000 },
    );
    await host.page.waitForTimeout(600);

    await assertNoFrame(host.page, 'coop-host');
    if ((await host.page.locator('.lobby-figure').count()) < 2) {
      throw new Error('coop lobby expected at least 2 figures');
    }
    saveShot('lobby-coop.png', await host.page.screenshot({ fullPage: false, type: 'png' }));

    await host.page.setViewportSize({ width: 1366, height: 768 });
    await host.page.waitForTimeout(400);
    await assertNoFrame(host.page, 'coop-laptop');
    saveShot('lobby-coop-laptop.png', await host.page.screenshot({ fullPage: false, type: 'png' }));

    failures.push(...host.errors.map((e) => `host: ${e}`));
    await host.context.close();

    if (failures.length) {
      console.warn('non-fatal page errors:\n' + failures.join('\n'));
    }
    console.log('lobby-no-frame-shots: ok');
  } finally {
    await browser.close();
    if (vite) {
      try { process.kill(-vite.pid, 'SIGTERM'); } catch (_) { vite.kill('SIGTERM'); }
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
