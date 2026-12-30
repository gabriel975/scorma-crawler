/**
 * Portrait lobby panes must be full-width (no ~45px columns); desktop/landscape stay side-by-side.
 */
import '../stub-location.mjs';
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { SAVE_KEY } from '../../src/config.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = Number(process.env.SCORMA_PORT || 5196);
const BASE = process.env.SCORMA_URL || `http://127.0.0.1:${PORT}/scorma-crawler/`;

const PORTRAIT_VIEWPORTS = [
  { name: '360x740', width: 360, height: 740 },
  { name: '390x844', width: 390, height: 844 },
  { name: '430x932', width: 430, height: 932 },
];

const LOBBY_TABS = [
  ['loadout', '.loadout-body'],
  ['quests', '.quest-list'],
  ['crafting', '[data-scroll="craft"]'],
  ['trader', '[data-scroll="trader"]'],
  ['journal', '[data-scroll="journal"]'],
  ['attributes', '.tree-body'],
];

const MIN_PANE_W = 300;

function baseSave() {
  return {
    version: 6,
    name: 'LayoutTest',
    nameSet: true,
    credits: 5000,
    xp: 800,
    level: 5,
    attrPoints: 2,
    attrNodes: ['core'],
    abilityLoadout: [null, null, null],
    keystoneToggles: {},
    stash: [{ uid: 's1', id: 'c_bandage', qty: 2 }, { uid: 's2', id: 'ammo_light', qty: 30 }],
    stashUpgrades: 0,
    loadoutPresets: [],
    loadout: {
      bag: [],
      primary: { uid: 'p1', id: 'gun_scrap_smg', qty: 1 },
      secondary: null,
      melee: null,
      helmet: null,
      vest: null,
      boots: null,
      kit: { uid: 'k1', id: 'kit_basic', qty: 1 },
      quick1: null,
      quick2: null,
      quick3: null,
      quick4: null,
      quick5: null,
      quick6: null,
      quick7: null,
      safe1: null,
      safe2: null,
    },
    freeKit: false,
    freeLoadout: false,
    lore: ['lore_mines_1'],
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
  };
}

async function waitForServer(url, ms = 45000) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    try {
      const res = await fetch(url, { redirect: 'manual' });
      if (res.ok || res.status === 304) return;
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
  await waitForServer(BASE, 45000);
  return child;
}

async function openHub(page) {
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.evaluate(({ key, save }) => {
    localStorage.setItem(key, JSON.stringify(save));
  }, { key: SAVE_KEY, save: baseSave() });
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForSelector('text=Start', { timeout: 30000 });
  await page.click('text=Start');
  await page.waitForSelector('.top-nav-tab', { timeout: 30000 });
}

function measureLayout() {
  const body = document.querySelector('.stash-body');
  if (!body) return { ok: false, reason: 'no stash-body' };
  const panes = [...body.children].map((el) => {
    const r = el.getBoundingClientRect();
    return { cls: el.className.split(' ')[0], w: r.width, h: r.height, top: r.top, left: r.left };
  });
  const overflowX = document.documentElement.scrollWidth > window.innerWidth + 1;
  const minW = panes.length ? Math.min(...panes.map((p) => p.w)) : 0;
  return {
    ok: true,
    panes,
    minW,
    overflowX,
    vw: window.innerWidth,
    scrollW: document.documentElement.scrollWidth,
  };
}

async function assertPortrait(page, label) {
  const layout = await page.evaluate(measureLayout);
  if (!layout.ok) throw new Error(`${label}: ${layout.reason}`);
  if (layout.overflowX) {
    throw new Error(`${label}: horizontal overflow scrollW=${layout.scrollW} vw=${layout.vw}`);
  }
  const minAllowed = Math.min(MIN_PANE_W, layout.vw - 24);
  if (layout.minW < minAllowed - 2) {
    throw new Error(`${label}: narrow pane minW=${layout.minW} panes=${JSON.stringify(layout.panes)}`);
  }
}

async function assertDesktopLoadout(page, label) {
  const layout = await page.evaluate(() => {
    const loadout = document.querySelector('.loadout-pane');
    const stash = document.querySelector('.stash-pane');
    if (!loadout || !stash) return { ok: false, reason: 'missing panes' };
    const lr = loadout.getBoundingClientRect();
    const sr = stash.getBoundingClientRect();
    return {
      ok: true,
      sideBySide: lr.right <= sr.left + 2,
      loadoutW: lr.width,
      stashW: sr.width,
      detail: document.querySelector('.stash-side')?.getBoundingClientRect().width,
    };
  });
  if (!layout.ok) throw new Error(`${label}: ${layout.reason}`);
  if (!layout.sideBySide) throw new Error(`${label}: loadout/stash not side-by-side`);
  if (layout.loadoutW < 280 || layout.stashW < 280) {
    throw new Error(`${label}: desktop columns too narrow ${JSON.stringify(layout)}`);
  }
}

async function assertLandscapeLoadout(page, label) {
  const layout = await page.evaluate(() => {
    const loadout = document.querySelector('.loadout-pane');
    const stash = document.querySelector('.stash-pane');
    if (!loadout || !stash) return { ok: false };
    const lr = loadout.getBoundingClientRect();
    const sr = stash.getBoundingClientRect();
    return { ok: lr.width >= 200 && sr.width >= 200, lr: lr.width, sr: sr.width };
  });
  if (!layout.ok) throw new Error(`${label}: landscape loadout broken w=${layout.lr}/${layout.sr}`);
}

async function main() {
  const vite = await ensureVite();
  const { chromium } = await import('playwright');
  const browser = await chromium.launch({ headless: true });

  try {
    for (const vp of PORTRAIT_VIEWPORTS) {
      const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      const page = await context.newPage();
      await openHub(page);
      for (const [tabId, marker] of LOBBY_TABS) {
        await page.locator(`.top-nav-tab[data-tab="${tabId}"]`).click();
        await page.waitForSelector(marker, { timeout: 15000 });
        await assertPortrait(page, `${vp.name}/${tabId}`);
      }
      console.log(`${vp.name}: all lobby tabs ok`);
      await context.close();
    }

    const desktop = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const dPage = await desktop.newPage();
    await openHub(dPage);
    await dPage.locator('.top-nav-tab[data-tab="loadout"]').click();
    await dPage.waitForSelector('.loadout-body', { timeout: 15000 });
    await assertDesktopLoadout(dPage, '1366x768');
    await desktop.close();

    const land = await browser.newContext({ viewport: { width: 844, height: 390 } });
    const lPage = await land.newPage();
    await openHub(lPage);
    await lPage.locator('.top-nav-tab[data-tab="loadout"]').click();
    await lPage.waitForSelector('.loadout-body', { timeout: 15000 });
    await assertLandscapeLoadout(lPage, '844x390');
    await land.close();
  } finally {
    await browser.close();
    if (vite) try { process.kill(-vite.pid, 'SIGTERM'); } catch (_) { vite.kill('SIGTERM'); }
  }

  console.log('portrait-lobby-layout-e2e: ok');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});