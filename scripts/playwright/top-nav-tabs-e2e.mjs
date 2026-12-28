/**
 * Regression: top nav tabs stay tappable on phone portrait/landscape and desktop.
 * Taps every tab at 320x568, 390x844, 844x390, 1280x720.
 */
import '../stub-location.mjs';
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { SAVE_KEY } from '../../src/config.js';
import { resolveArtifactsDir } from '../artifactsDir.mjs';
const NAV_TABS = [
  ['lobby', 'Lobby'],
  ['loadout', 'Stash'],
  ['trader', 'Trader'],
  ['crafting', 'Crafting'],
  ['attributes', 'Skills'],
  ['journal', 'Journal'],
  ['quests', 'Quests'],
  ['cosmetics', 'Cosmetics'],
];

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = resolveArtifactsDir();
const OPT = '/opt/cursor/artifacts';
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(OPT, { recursive: true });

const PORT = Number(process.env.SCORMA_PORT || 5198);
const BASE = process.env.SCORMA_URL || `http://127.0.0.1:${PORT}/scorma-crawler/`;
const PAGE_URL = `${BASE}${BASE.includes('?') ? '&' : '?'}debug=1`;

const VIEWPORTS = [
  { name: 'phone-portrait-320', width: 320, height: 568 },
  { name: 'phone-portrait-390', width: 390, height: 844 },
  { name: 'phone-landscape-844', width: 844, height: 390 },
  { name: 'desktop-1280', width: 1280, height: 720 },
];

const TAB_MARKERS = {
  lobby: '.lobby-stage',
  loadout: '.loadout-body',
  trader: '[data-scroll="trader"]',
  crafting: '[data-scroll="craft"]',
  attributes: '.tree-body',
  journal: '[data-scroll="journal"]',
  quests: '.quest-list',
  cosmetics: '.cosmetics-inline',
};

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
  try {
    await waitForServer(BASE, 45000);
  } catch (e) {
    try { process.kill(-child.pid, 'SIGTERM'); } catch (_) { child.kill('SIGTERM'); }
    throw e;
  }
  return child;
}

function baseSave() {
  return {
    version: 6,
    name: 'Review',
    nameSet: true,
    credits: 5000,
    xp: 120,
    level: 3,
    attrPoints: 0,
    attrNodes: ['core'],
    abilityLoadout: [null, null, null],
    keystoneToggles: {},
    stash: [],
    stashUpgrades: 0,
    loadoutPresets: [],
    loadout: { bag: [], primary: null, secondary: null, melee: null, helmet: null, vest: null, boots: null },
    freeKit: false,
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
  };
}

function saveShot(name, buf) {
  const dest = path.join(OPT, name);
  fs.writeFileSync(path.join(OUT, name), buf);
  fs.copyFileSync(path.join(OUT, name), dest);
  console.log('wrote', dest);
}

async function assertNavLayout(page, label) {
  const info = await page.evaluate(() => {
    const brand = document.querySelector('.topbar .brand');
    const nav = document.querySelector('.top-nav');
    const right = document.querySelector('.top-right');
    const tabs = [...document.querySelectorAll('.top-nav-tab')];
    if (!brand || !nav || !right) return { ok: false, reason: 'missing topbar parts' };
    const br = brand.getBoundingClientRect();
    const nr = nav.getBoundingClientRect();
    const rr = right.getBoundingClientRect();
    const tabSizes = tabs.map((el) => ({
      id: el.getAttribute('data-tab'),
      w: el.offsetWidth,
      h: el.offsetHeight,
    }));
    const widths = tabSizes.map((t) => t.w).filter((w) => w > 0);
    const minTabW = widths.length ? Math.min(...widths) : 0;
    const navBelowBrand = nr.top >= br.bottom - 2 || window.innerWidth > 960;
    const brandClearOfNav = nr.left >= br.right - 4 || navBelowBrand;
    const rightClearOfNav = rr.left >= nr.left - 2 && (navBelowBrand || rr.left >= br.right);
    const navHasHeight = nr.height >= 28 && nr.width >= Math.min(window.innerWidth * 0.85, 200);
    return {
      ok: minTabW >= 20 && navHasHeight && brandClearOfNav && (navBelowBrand || nr.width >= 120),
      navBelowBrand,
      minTabW,
      navW: nr.width,
      navH: nr.height,
      tabSizes,
    };
  });
  if (!info.ok) throw new Error(`${label} nav layout: ${JSON.stringify(info)}`);
  return info;
}

async function openStash(page) {
  await page.goto(PAGE_URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.evaluate(({ key, save }) => {
    localStorage.setItem(key, JSON.stringify(save));
  }, { key: SAVE_KEY, save: baseSave() });
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForSelector('text=Start', { timeout: 30000 });
  await page.click('text=Start');
  await page.waitForSelector('.top-nav-tab', { timeout: 30000 });
}

async function main() {
  const { chromium } = await import('playwright');
  const vite = await ensureVite();
  const browser = await chromium.launch({ headless: true });
  const failures = [];

  try {
    for (const vp of VIEWPORTS) {
      const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      const page = await context.newPage();
      await openStash(page);
      await assertNavLayout(page, vp.name);

      for (const [id, label] of NAV_TABS) {
        const btn = page.locator(`.top-nav-tab[data-tab="${id}"]`);
        await btn.scrollIntoViewIfNeeded();
        await btn.click({ timeout: 10000 });
        const marker = TAB_MARKERS[id] || '.stash-body';
        await page.waitForSelector(marker, { timeout: 15000 });
        const active = await btn.getAttribute('class');
        if (!active?.includes('active')) {
          failures.push(`${vp.name}: tab ${id} not active after click`);
        }
      }

      await page.locator('.top-nav-tab[data-tab="cosmetics"]').click();
      await page.waitForSelector('.cosmetics-grid', { timeout: 10000 });
      saveShot(`top-nav-${vp.name}-cosmetics.png`, await page.screenshot({ type: 'png' }));

      await page.locator('.top-nav-tab[data-tab="lobby"]').click();
      await page.waitForSelector('.lobby-stage', { timeout: 10000 });
      saveShot(`top-nav-${vp.name}-lobby.png`, await page.screenshot({ type: 'png' }));

      console.log(`${vp.name}: all ${NAV_TABS.length} tabs ok`);
      await context.close();
    }
  } finally {
    await browser.close();
    if (vite) try { process.kill(-vite.pid, 'SIGTERM'); } catch (_) { vite.kill('SIGTERM'); }
  }

  if (failures.length) {
    console.error(failures.join('\n'));
    process.exit(1);
  }
  console.log('top-nav-tabs-e2e: ok');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});