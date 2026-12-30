/**
 * After-fix screenshots for UI audit viewports.
 * Run: npm run build && npx vite preview --port 4173 & SCORMA_URL=... node scripts/playwright/ui-audit-screenshots.mjs
 */
import '../stub-location.mjs';
import fs from 'fs';
import path from 'path';
import { resolveArtifactsDir } from '../artifactsDir.mjs';

const BASE = process.env.SCORMA_URL || 'http://127.0.0.1:4173/scorma-crawler/';
const PAGE_URL = `${BASE}${BASE.includes('?') ? '&' : '?'}debug=1`;
const OUT = resolveArtifactsDir();

const VIEWPORTS = [
  { w: 360, h: 740, tag: '360x740' },
  { w: 390, h: 844, tag: '390x844' },
  { w: 844, h: 390, tag: '844x390' },
  { w: 1024, h: 600, tag: '1024x600' },
  { w: 1366, h: 768, tag: '1366x768' },
];

const STASH_SAVE = {
  version: 6,
  name: 'Audit Full Stash',
  nameSet: true,
  credits: 50000,
  xp: 5000,
  level: 10,
  stash: [
    { uid: 'dr1', id: 'drone_epic', qty: 1, hp: 90 },
    { uid: 'u1', id: 'mod_mag_adv', qty: 1 },
  ],
  loadout: {
    weapon1: { uid: 'w1', id: 'gun_scrap_smg', qty: 1 },
    weapon2: null, weapon3: null,
    kit: { uid: 'k1', id: 'kit_basic', qty: 1 },
    shield: null,
    quick1: null, quick2: null, quick3: null, quick4: null, quick5: null, quick6: null, quick7: null,
    safe1: null, safe2: null,
    bag: [],
  },
  settings: { sound: false, shake: false },
  raidTiers: {},
  bestDeepDepth: {},
  hideout: { upgrades: {}, decorOwned: [], decorPlaced: {}, trophies: {} },
};

async function waitReachable(url) {
  for (let i = 0; i < 30; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(1500) });
      if (res.ok) return true;
    } catch (_) { /* */ }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`server not reachable: ${url}`);
}

await waitReachable(BASE);
const { chromium } = await import('playwright');
const browser = await chromium.launch({ headless: true });

for (const vp of VIEWPORTS) {
  const page = await browser.newPage({ viewport: { width: vp.w, height: vp.h } });
  await page.goto(PAGE_URL, { waitUntil: 'networkidle' });
  await page.evaluate((save) => localStorage.setItem('scorma.save.v1', JSON.stringify(save)), STASH_SAVE);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(400);

  // Settings
  await page.getByRole('button', { name: 'Settings' }).first().click();
  await page.waitForSelector('.panel.settings-panel', { timeout: 8000 });
  await page.screenshot({ path: path.join(OUT, `after-settings-${vp.tag}.png`) });
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.waitForTimeout(250);

  await page.getByRole('button', { name: 'Start' }).click();
  await page.waitForSelector('.stash', { timeout: 12000 });

  // Map select
  await page.getByRole('button', { name: /Select Map/i }).first().click();
  await page.waitForSelector('h2:text-is("Select Map")', { timeout: 8000 });
  await page.screenshot({ path: path.join(OUT, `after-mapselect-${vp.tag}.png`) });
  if (vp.h > vp.w) {
    await page.evaluate(() => {
      const main = document.querySelector('.map-select.stash-main');
      if (main) main.scrollTop = main.scrollHeight;
    });
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(OUT, `after-mapselect-scrolled-${vp.tag}.png`), fullPage: true });
  }
  await page.locator('button:has-text("Done")').first().click();
  await page.waitForTimeout(300);

  // Stash detail (landscape focus)
  await page.locator('button.top-nav-tab[data-tab="stash"], button.top-nav-tab:has-text("Stash")').first().click();
  await page.waitForTimeout(400);
  const drone = page.locator('.stash-pane .slot, .stash-pane [data-uid]').first();
  if (await page.locator('.stash-pane .slot').count()) {
    await page.locator('.stash-pane .slot').first().click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(OUT, `after-stash-detail-${vp.tag}.png`) });
  }

  // Hideout upgrades @ 1366 / 1024
  if (vp.w >= 1024) {
    await page.locator('button.top-nav-tab:has-text("Lobby")').first().click();
    await page.waitForTimeout(300);
    await page.evaluate(() => {
      window.__scorma?.app?.stash?.('lobby');
      const s = window.__scorma?.app?.stashScreen;
      if (s) {
        s.hideoutPanelOpen = true;
        s.hideoutSubTab = 'upgrades';
        s.render();
      }
    });
    await page.waitForSelector('.hideout-panel', { timeout: 8000 }).catch(() => null);
    if (await page.locator('.hideout-panel').count()) {
      await page.screenshot({ path: path.join(OUT, `after-hideout-upgrades-${vp.tag}.png`) });
    }
  }

  await page.close();
}

await browser.close();
console.log('ui-audit-screenshots: saved to', OUT);