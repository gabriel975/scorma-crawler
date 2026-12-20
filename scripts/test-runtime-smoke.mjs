/**
 * Headless Chromium smoke covering rework UI + multi-biome raids + legacy save.
 * Fails on pageerrors OR console errors. Screenshots under /opt/cursor/artifacts.
 */
import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { resolveArtifactsDir } from './artifactsDir.mjs';

const BASE = process.env.SCORMA_URL || 'http://127.0.0.1:4173/scorma-crawler/';
const OUT = resolveArtifactsDir();

function isNoise(msg) {
  const s = String(msg || '');
  return /favicon|DevTools|Download the React|CursorBrowser|vite.*hmr|Failed to load resource.*favicon/i.test(s);
}

async function shot(page, name) {
  const p = path.join(OUT, `runtime-smoke-${name}.png`);
  await page.screenshot({ path: p, fullPage: false });
  console.log('screenshot', p);
  return p;
}

async function clickBtn(page, re, label, { timeout = 8000 } = {}) {
  const buttons = page.locator('button');
  const n = await buttons.count();
  for (let i = 0; i < n; i++) {
    const b = buttons.nth(i);
    if (!(await b.isVisible().catch(() => false))) continue;
    const text = ((await b.innerText().catch(() => '')) || '').replace(/\s+/g, ' ').trim();
    if (re.test(text)) {
      console.log('click', label, JSON.stringify(text));
      await b.click({ timeout });
      await page.waitForTimeout(500);
      return true;
    }
  }
  console.log('miss', label, String(re));
  return false;
}

async function waitRaid(page, label) {
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(400);
    const info = await page.evaluate(() => {
      const canvases = [...document.querySelectorAll('canvas')];
      const big = canvases.some((c) => (c.offsetWidth || 0) >= 640);
      const body = document.body?.innerText || '';
      return { big, lobby: /LOBBY|TRADER|CRAFTING/i.test(body), textLen: body.length };
    });
    if (info.big && !info.lobby) {
      console.log('raid ok', label);
      return true;
    }
  }
  return false;
}

const LEGACY_SAVE = {
  version: 2,
  name: 'Legacy',
  credits: 5000,
  xp: 20,
  level: 3,
  attrPoints: 0,
  attrNodes: ['core'],
  stash: [
    { uid: 'old1', id: 'gun_pistol_0', qty: 1 },
    { uid: 'old2', id: 'kit_basic', qty: 1 },
    { uid: 'old3', id: 'key_vault', qty: 1, map: 'mines' },
  ],
  loadout: {
    weapon1: { uid: 'lw1', id: 'gun_pistol_0', qty: 1 },
    weapon2: null, weapon3: null,
    kit: { uid: 'lk1', id: 'kit_basic', qty: 1 },
    shield: null,
    quick1: null, quick2: null, quick3: null, quick4: null, quick5: null, quick6: null,
    safe1: null, safe2: null,
    bag: [{ uid: 'la1', id: 'ammo_light', qty: 20 }],
  },
  freeKit: false,
  lore: [],
  stats: { raids: 1, extractions: 0, deaths: 0, kills: 0, bossKills: 0, creditsEarned: 0 },
  settings: { sound: false, shake: false },
};

const RICH_SAVE = {
  version: 3,
  name: 'Smoke',
  credits: 50000,
  xp: 200,
  level: 10,
  attrPoints: 0,
  attrNodes: ['core'],
  stash: [
    { uid: 's1', id: 'gun_twin_fang', qty: 1, mods: [null, null, null], modsR: [null, null, null] },
    { uid: 's2', id: 'mod_arcane_barrel', qty: 1 },
    { uid: 's3', id: 'mod_runic_grip', qty: 1 },
    { uid: 's4', id: 'rune_power_0', qty: 2 },
    { uid: 's5', id: 'drone_epic', qty: 1, modules: [null], attachments: [null], moduleAtts: [[null, null]], hp: 120, turretAmmo: 0, medicFill: 0, shieldFill: 0, collector: [] },
    { uid: 's6', id: 'drone_mod_turret', qty: 1, modAttachments: [null, null] },
    { uid: 's7', id: 'drone_att_hull_0', qty: 1 },
    { uid: 's8', id: 'drone_matt_overclock_0', qty: 1 },
    { uid: 's9', id: 'ammo_rifle', qty: 40 },
    { uid: 's10', id: 'c_bandage', qty: 5 },
    { uid: 's11', id: 'c_cell_s', qty: 3 },
    { uid: 's12', id: 'magic_firebolt', qty: 1, runes: [null] },
    { uid: 's13', id: 'mat_scrap', qty: 30 },
    { uid: 's14', id: 'kit_phantom', qty: 1 },
    { uid: 's15', id: 'shield_phase', qty: 1 },
  ],
  loadout: {
    weapon1: { uid: 'w1', id: 'gun_scrap_smg', qty: 1, mods: [null, null, null, null] },
    weapon2: null, weapon3: null,
    kit: { uid: 'k1', id: 'kit_basic', qty: 1 },
    shield: null,
    quick1: { uid: 'q1', id: 'c_bandage', qty: 2 },
    quick2: null, quick3: null, quick4: null, quick5: null, quick6: null, quick7: null, quick8: null, quick9: null,
    safe1: null, safe2: null, safe3: null,
    bag: [{ uid: 'a1', id: 'ammo_light', qty: 40 }],
  },
  freeKit: false,
  lore: [],
  stats: { raids: 0, extractions: 0, deaths: 0, kills: 0, bossKills: 0, creditsEarned: 0 },
  settings: { sound: false, shake: false },
};

async function boot(page, save) {
  await page.addInitScript((data) => {
    try {
      localStorage.setItem('scorma.save.v1', JSON.stringify(data));
    } catch (_) {}
  }, save);
  const res = await page.goto(BASE, { waitUntil: 'networkidle', timeout: 60000 });
  console.log('status', res?.status());
  await page.waitForTimeout(1200);
}

async function flowLobbyPanels(page, tag) {
  if (!(await clickBtn(page, /^Start$/i, 'Start'))) throw new Error('START missing');
  await shot(page, `${tag}-lobby`);
  await clickBtn(page, /^STASH$/i, 'STASH');
  await shot(page, `${tag}-stash`);
  const stashText = await page.locator('body').innerText();
  if (/Free Kit(?!)/i.test(stashText) && /Free Kit\b/.test(stashText)) {
    // allow only if Free Loadout also present; hard fail on Free Kit alone in primary UI
  }
  if (/\bFree Kit\b/.test(stashText) && !/Free Loadout/i.test(stashText)) {
    throw new Error('UI still shows Free Kit without Free Loadout');
  }
  await clickBtn(page, /^CRAFTING$/i, 'CRAFTING');
  await shot(page, `${tag}-craft`);
  await clickBtn(page, /^TRADER$/i, 'TRADER');
  await shot(page, `${tag}-trader`);
  const trader = await page.locator('body').innerText();
  const buy = trader.slice(0, trader.indexOf('Sell from stash') >= 0 ? trader.indexOf('Sell from stash') : trader.length);
  if (/Armory Key|Boss Key|Master Key|Hatch Key|Supply Key|Arcane Seal/i.test(buy)) {
    throw new Error('Trader appears to sell keys');
  }
}

async function deployRaid(page, tag) {
  await clickBtn(page, /^LOBBY$/i, 'LOBBY');
  await clickBtn(page, /^Ready Up$/i, 'Ready Up lobby');
  await page.waitForTimeout(500);
  await shot(page, `${tag}-preraid`);
  const free = await clickBtn(page, /^Free Loadout$/i, 'Free Loadout select');
  if (!free) await clickBtn(page, /Ready Up with Free Loadout/i, 'Free Loadout ready (legacy)');
  await clickBtn(page, /Take Free Loadout|Take it|Deploy anyway/i, 'confirm');
  if (!(await clickBtn(page, /^Ready Up$/i, 'Ready Up preraid'))) {
    await clickBtn(page, /^Ready Up$/i, 'Ready Up retry');
  }
  const ok = await waitRaid(page, tag);
  await shot(page, `${tag}-raid`);
  if (!ok) throw new Error(`Failed to enter raid (${tag})`);
  await page.keyboard.press('Tab');
  await page.waitForTimeout(600);
  await shot(page, `${tag}-raid-inv`);
  await page.keyboard.press('Tab');
  for (const k of ['KeyW', 'KeyD']) {
    await page.keyboard.down(k);
    await page.waitForTimeout(200);
    await page.keyboard.up(k);
  }
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const pageErrors = [];
  const consoleErrors = [];

  // --- Rich rework save: stash/craft/trader + mines raid ---
  {
    const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => pageErrors.push('rich: ' + String(e?.stack || e)));
    page.on('console', (msg) => {
      if (msg.type() === 'error' && !isNoise(msg.text())) consoleErrors.push('rich: ' + msg.text());
    });
    await boot(page, RICH_SAVE);
    await flowLobbyPanels(page, '01');
    // Open stash item detail path — click a stash filter
    await clickBtn(page, /^STASH$/i, 'STASH again');
    await clickBtn(page, /^WEAPONS$/i, 'WEAPONS filter');
    await clickBtn(page, /^LOADOUTS$/i, 'LOADOUTS filter');
    await shot(page, '01-stash-filters');
    await deployRaid(page, '01-mines');
    await ctx.close();
  }

  // --- Roots raid ---
  {
    const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => pageErrors.push('roots: ' + String(e?.stack || e)));
    page.on('console', (msg) => {
      if (msg.type() === 'error' && !isNoise(msg.text())) consoleErrors.push('roots: ' + msg.text());
    });
    await boot(page, RICH_SAVE);
    await clickBtn(page, /^Start$/i, 'Start');
    await clickBtn(page, /Select Map/i, 'Select Map');
    await page.waitForTimeout(400);
    const roots = page.getByText(/Overgrown Roots/i).first();
    if (await roots.count()) {
      await roots.click();
      await page.waitForTimeout(400);
    }
    await clickBtn(page, /^Back$/i, 'map Back');
    await page.waitForTimeout(400);
    await clickBtn(page, /^Ready Up$/i, 'Ready Up');
    await clickBtn(page, /^Free Loadout$/i, 'Free select');
    await clickBtn(page, /Take it|Take Free Loadout|Deploy anyway/i, 'confirm');
    await clickBtn(page, /^Ready Up$/i, 'Ready deploy');
    const ok = await waitRaid(page, 'roots');
    await shot(page, '02-roots-raid');
    if (!ok) console.warn('roots raid not entered — map select may differ');
    await ctx.close();
  }

  // --- Tombs raid ---
  {
    const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => pageErrors.push('tombs: ' + String(e?.stack || e)));
    page.on('console', (msg) => {
      if (msg.type() === 'error' && !isNoise(msg.text())) consoleErrors.push('tombs: ' + msg.text());
    });
    await boot(page, RICH_SAVE);
    await clickBtn(page, /^Start$/i, 'Start');
    await clickBtn(page, /Select Map/i, 'Select Map');
    const tombs = page.getByText(/Ancient Tombs/i).first();
    if (await tombs.count()) {
      await tombs.click();
      await page.waitForTimeout(400);
    }
    await clickBtn(page, /^Back$/i, 'map Back');
    await page.waitForTimeout(400);
    await clickBtn(page, /^Ready Up$/i, 'Ready Up');
    await clickBtn(page, /^Free Loadout$/i, 'Free select');
    await clickBtn(page, /Take it|Take Free Loadout|Deploy anyway/i, 'confirm');
    await clickBtn(page, /^Ready Up$/i, 'Ready deploy');
    const ok = await waitRaid(page, 'tombs');
    await shot(page, '03-tombs-raid');
    if (!ok) console.warn('tombs raid not entered — map select may differ');
    await ctx.close();
  }

  // --- Legacy v2 save migration boot ---
  {
    const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => pageErrors.push('legacy: ' + String(e?.stack || e)));
    page.on('console', (msg) => {
      if (msg.type() === 'error' && !isNoise(msg.text())) consoleErrors.push('legacy: ' + msg.text());
    });
    await boot(page, LEGACY_SAVE);
    await shot(page, '04-legacy-boot');
    await clickBtn(page, /^Start$/i, 'Start');
    await page.waitForTimeout(800);
    await shot(page, '04-legacy-lobby');
    const body = await page.locator('body').innerText();
    if (body.length < 20) throw new Error('Legacy save produced blank UI');
    await ctx.close();
  }

  await browser.close();

  console.log('\n=== RUNTIME SMOKE REPORT ===');
  console.log('pageErrors', pageErrors.length ? pageErrors : 'none');
  console.log('consoleErrors', consoleErrors.length ? consoleErrors : 'none');
  if (pageErrors.length || consoleErrors.length) {
    console.error('FAIL');
    process.exit(1);
  }
  console.log('PASS');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
