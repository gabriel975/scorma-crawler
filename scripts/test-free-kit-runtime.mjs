/**
 * Playwright: Free Kit overlay in hub + Common shield on raid HUD.
 * Screenshots under /opt/cursor/artifacts.
 */
import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { setTimeout as sleep } from 'timers/promises';
import { resolveArtifactsDir } from './artifactsDir.mjs';

const OUT = resolveArtifactsDir();

const BASE = process.env.SCORMA_URL || 'http://127.0.0.1:4173/scorma-crawler/';
const PREVIEW_PORT = 4173;

function isNoise(msg) {
  const s = String(msg || '');
  return /favicon|DevTools|Download the React|CursorBrowser|vite.*hmr|Failed to load resource.*favicon/i.test(s);
}

async function shot(page, name) {
  const p = path.join(OUT, `free-kit-${name}.png`);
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

async function waitRaid(page) {
  for (let i = 0; i < 50; i++) {
    await page.waitForTimeout(400);
    const info = await page.evaluate(() => {
      const canvases = [...document.querySelectorAll('canvas')];
      const big = canvases.some((c) => (c.offsetWidth || 0) >= 640);
      const body = document.body?.innerText || '';
      return { big, lobby: /LOBBY|TRADER|CRAFTING/i.test(body) };
    });
    if (info.big && !info.lobby) return true;
  }
  return false;
}

async function portOpen(port) {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/scorma-crawler/`, { method: 'HEAD' });
    return res.ok || res.status === 200 || res.status === 304;
  } catch {
    return false;
  }
}

async function ensurePreview() {
  if (await portOpen(PREVIEW_PORT)) return null;
  console.log('starting vite preview…');
  const child = spawn('npm', ['run', 'preview', '--', '--host', '127.0.0.1', '--port', String(PREVIEW_PORT)], {
    cwd: process.cwd(),
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: false,
  });
  for (let i = 0; i < 60; i++) {
    await sleep(500);
    if (await portOpen(PREVIEW_PORT)) {
      console.log('preview ready');
      return child;
    }
  }
  child.kill('SIGTERM');
  throw new Error('vite preview failed to start');
}

const SAVE = {
  version: 3,
  name: 'FreeKitQA',
  credits: 1000,
  xp: 0,
  level: 1,
  attrPoints: 0,
  attrNodes: ['core'],
  stash: [
    { uid: 's1', id: 'gun_scrap_smg', qty: 1, mods: [null, null, null, null] },
    { uid: 's2', id: 'c_bandage', qty: 2 },
  ],
  loadout: {
    weapon1: { uid: 'w1', id: 'gun_rusty_carbine', qty: 1, mods: [null, null, null, null] },
    weapon2: null,
    weapon3: null,
    kit: { uid: 'k1', id: 'kit_scout_0', qty: 1 },
    shield: null,
    quick1: { uid: 'q1', id: 'c_bandage', qty: 1 },
    quick2: null,
    quick3: null,
    quick4: null,
    quick5: null,
    quick6: null,
    quick7: null,
    quick8: null,
    quick9: null,
    safe1: null,
    safe2: null,
    safe3: null,
    bag: [{ uid: 'a1', id: 'ammo_rifle', qty: 20 }],
  },
  freeKit: false,
  freeLoadout: false,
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
  await page.waitForTimeout(1000);
}

async function main() {
  const preview = await ensurePreview();
  const browser = await chromium.launch({ headless: true });
  const pageErrors = [];
  const consoleErrors = [];
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => pageErrors.push(String(e?.stack || e)));
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !isNoise(msg.text())) consoleErrors.push(msg.text());
  });

  await boot(page, SAVE);
  if (!(await clickBtn(page, /^Start$/i, 'Start'))) throw new Error('Start missing');
  if (!(await clickBtn(page, /^Ready Up$/i, 'Ready Up lobby'))) throw new Error('Ready Up missing');
  await page.waitForTimeout(600);

  // Select Free Kit (does not launch)
  if (!(await clickBtn(page, /^Free Loadout$/i, 'select Free Loadout'))) {
    throw new Error('Free Loadout select button missing');
  }
  await page.waitForTimeout(500);

  const overlay = await page.evaluate(() => {
    const title = document.querySelector('.free-kit-overlay-title')?.textContent || '';
    const sub = document.querySelector('.free-kit-overlay-sub')?.textContent || '';
    const body = document.body?.innerText || '';
    const raw = JSON.parse(localStorage.getItem('scorma.save.v1') || '{}');
    const loaners = [
      ...(raw.stash || []),
      ...Object.values(raw.loadout || {}).filter((v) => v && typeof v === 'object' && v.id),
      ...((raw.loadout?.bag || []).filter(Boolean)),
    ].filter((i) => i?.loaner);
    return {
      title,
      sub,
      hasEmptyRun: /Empty run:\s*1 safe pocket/i.test(body),
      hasOverlay: !!document.querySelector('.free-kit-overlay'),
      lockedSlots: document.querySelectorAll('.slot.locked').length,
      customBtn: [...document.querySelectorAll('button')].some((b) => /Use Custom Loadout/i.test(b.textContent || '')),
      freeLoadout: !!raw.freeLoadout,
      kit: raw.loadout?.kit?.id,
      weapon: raw.loadout?.weapon1?.id,
      shield: raw.loadout?.shield?.id || null,
      loanerCount: loaners.length,
    };
  });
  console.log('overlay', overlay);
  if (!overlay.hasOverlay || overlay.title !== 'Free Kit Selected') {
    throw new Error(`expected Free Kit Selected overlay, got ${JSON.stringify(overlay)}`);
  }
  if (!/Gear is issued when you load into the raid/i.test(overlay.sub)) {
    throw new Error('overlay subtitle missing');
  }
  if (overlay.hasEmptyRun) throw new Error('Empty run safe pocket notice still present');
  if (overlay.lockedSlots < 3) throw new Error('expected grayed/locked loadout slots');
  if (!overlay.freeLoadout) throw new Error('freeLoadout flag not set');
  if (overlay.shield) throw new Error('hub loadout must not contain Free Kit shield yet');
  if (overlay.loanerCount !== 0) throw new Error('loaner Free Kit items leaked into hub save');
  if (overlay.kit !== 'kit_scout_0' || overlay.weapon !== 'gun_rusty_carbine') {
    throw new Error('custom loadout should remain in save while Free Kit is selected');
  }
  await shot(page, '01-overlay-preraid');

  // Toggle off Free Kit — custom loadout restored, zero Free Kit items
  if (!(await clickBtn(page, /Use Custom Loadout/i, 'clear Free Kit'))) {
    throw new Error('Use Custom Loadout missing');
  }
  await page.waitForTimeout(500);
  const cleared = await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem('scorma.save.v1') || '{}');
    const loaners = [
      ...(raw.stash || []),
      ...Object.values(raw.loadout || {}).filter((v) => v && typeof v === 'object' && v.id),
      ...((raw.loadout?.bag || []).filter(Boolean)),
    ].filter((i) => i?.loaner);
    return {
      freeLoadout: !!raw.freeLoadout,
      freeKit: !!raw.freeKit,
      kit: raw.loadout?.kit?.id,
      weapon: raw.loadout?.weapon1?.id,
      loanerCount: loaners.length,
      overlay: !!document.querySelector('.free-kit-overlay'),
    };
  });
  console.log('cleared', cleared);
  if (cleared.freeLoadout || cleared.freeKit) throw new Error('Free Kit flags still set after clear');
  if (cleared.loanerCount !== 0) throw new Error('loaner items leaked after clear');
  if (cleared.overlay) throw new Error('overlay still visible after clear');
  if (cleared.kit !== 'kit_scout_0' || cleared.weapon !== 'gun_rusty_carbine') {
    throw new Error('custom loadout not restored after clear');
  }
  await shot(page, '02-custom-restored');

  // Re-select Free Kit and launch raid
  if (!(await clickBtn(page, /^Free Loadout$/i, 're-select Free Loadout'))) {
    throw new Error('Free Loadout select missing after clear');
  }
  await page.waitForTimeout(400);
  if (!(await clickBtn(page, /^Ready Up$/i, 'Ready Up deploy'))) {
    throw new Error('Ready Up missing');
  }
  const ok = await waitRaid(page);
  if (!ok) throw new Error('failed to enter raid with Free Kit');
  await page.waitForTimeout(900);

  // Production builds do not expose window.__scorma — assert via HUD + raid inventory UI.
  const raid = await page.evaluate(() => {
    const hud = document.querySelector('.bar.shield .txt')?.textContent || '';
    return { hud };
  });
  console.log('raid hud', raid);
  if (/NO SHIELD/i.test(raid.hud)) throw new Error('HUD shows NO SHIELD');
  const m = /SHIELD\s+(\d+)\s*\/\s*(\d+)/i.exec(raid.hud);
  if (!m) throw new Error(`unexpected HUD shield text: ${raid.hud}`);
  const cur = Number(m[1]);
  const max = Number(m[2]);
  if (max !== 20) throw new Error(`expected Common shield capacity 20, got ${max}`);
  if (cur !== max) throw new Error(`expected full charge, got ${cur}/${max}`);
  await shot(page, '03-raid-hud-shield');

  await page.keyboard.press('Tab');
  await page.waitForTimeout(700);
  const invUi = await page.evaluate(() => {
    const body = document.body?.innerText || '';
    const slots = [...document.querySelectorAll('.slot')];
    const byLabel = (re) => slots.find((el) => re.test(el.querySelector('.label')?.textContent || ''));
    const shieldSlot = byLabel(/SHIELD/i);
    const kitSlot = byLabel(/LOADOUT/i);
    const loanerOn = (el) => !!(el && [...el.querySelectorAll('span')].some((s) => s.textContent?.trim() === 'L'));
    if (shieldSlot) shieldSlot.click();
    return {
      bodyHasScrapSmg: /Scrap SMG/i.test(body),
      freeKitBag: /Slots\s*2\/6/i.test(body),
      shieldHasLoaner: loanerOn(shieldSlot),
      kitHasLoaner: loanerOn(kitSlot),
      hasShieldSlot: !!shieldSlot,
      shieldEmpty: !!shieldSlot?.classList.contains('empty'),
    };
  });
  await page.waitForTimeout(400);
  const detail = await page.evaluate(() => {
    const body = document.body?.innerText || '';
    return {
      hasScrapCore: /Scrap Core Shield/i.test(body),
      hasFreeLoadout: /Free Loadout/i.test(body),
    };
  });
  console.log('raid inv', invUi, detail);
  if (!invUi.hasShieldSlot || invUi.shieldEmpty) throw new Error('raid inventory Shield slot empty');
  if (!invUi.shieldHasLoaner) throw new Error('Shield slot missing loaner Free Kit gear');
  if (!invUi.kitHasLoaner) throw new Error('Loadout slot missing loaner Free Kit gear');
  if (!invUi.freeKitBag) throw new Error('raid inventory does not look like Free Loadout (6 slots)');
  if (!detail.hasScrapCore) throw new Error('selecting Shield did not show Scrap Core Shield');
  await shot(page, '04-raid-inv-shield');
  await page.keyboard.press('Tab');

  await browser.close();
  if (preview) {
    try { preview.kill('SIGTERM'); } catch (_) {}
  }

  console.log('\n=== FREE KIT RUNTIME REPORT ===');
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
