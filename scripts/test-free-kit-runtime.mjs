/**
 * Playwright: Free Kit manual select (no hub overlay/lock) + raid load-in gear.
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
  freeKitHubResetV352: true,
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

  // Ready Up must NOT auto-select Free Kit
  const afterReady = await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem('scorma.save.v1') || '{}');
    return {
      freeLoadout: !!raw.freeLoadout,
      freeKit: !!raw.freeKit,
      hasOverlay: !!document.querySelector('.free-kit-overlay'),
      kit: raw.loadout?.kit?.id,
      weapon: raw.loadout?.weapon1?.id,
      customVisible: !!document.querySelector('.slot[data-item-id="gun_rusty_carbine"]'),
    };
  });
  console.log('afterReady', afterReady);
  if (afterReady.freeLoadout || afterReady.freeKit) throw new Error('Ready Up auto-selected Free Kit');
  if (afterReady.hasOverlay) throw new Error('Free Kit overlay present after Ready Up');
  if (afterReady.kit !== 'kit_scout_0' || afterReady.weapon !== 'gun_rusty_carbine') {
    throw new Error('custom loadout lost after Ready Up');
  }
  if (!afterReady.customVisible) throw new Error('custom loadout not visible after Ready Up');
  await shot(page, '01-ready-keeps-loadout');

  // Select Free Kit manually (does not launch) — inventory stays editable, no overlay
  if (!(await clickBtn(page, /^Free Loadout$/i, 'select Free Loadout'))) {
    throw new Error('Free Loadout select button missing');
  }
  // Confirm modal if shown (Stash toggle uses confirm; pre-raid select does not)
  await clickBtn(page, /^Take it$/i, 'confirm Free Loadout');
  await page.waitForTimeout(500);

  const selected = await page.evaluate(() => {
    const body = document.body?.innerText || '';
    const raw = JSON.parse(localStorage.getItem('scorma.save.v1') || '{}');
    const loaners = [
      ...(raw.stash || []),
      ...Object.values(raw.loadout || {}).filter((v) => v && typeof v === 'object' && v.id),
      ...((raw.loadout?.bag || []).filter(Boolean)),
    ].filter((i) => i?.loaner);
    return {
      hasOverlay: !!document.querySelector('.free-kit-overlay'),
      lockedSlots: document.querySelectorAll('.slot.locked').length,
      customBtn: [...document.querySelectorAll('button')].some((b) => /Use Custom Loadout/i.test(b.textContent || '')),
      freeLoadout: !!raw.freeLoadout,
      kit: raw.loadout?.kit?.id,
      weapon: raw.loadout?.weapon1?.id,
      loanerCount: loaners.length,
      inventoryEditable: !!document.querySelector('.slot[data-item-id="gun_rusty_carbine"]')
        && !document.querySelector('.free-kit-overlay')
        && !/Free Kit Selected/i.test(body),
    };
  });
  console.log('selected', selected);
  if (selected.hasOverlay) throw new Error('Free Kit overlay must not appear');
  if (/Free Kit Selected/i.test(await page.locator('body').innerText())) {
    throw new Error('Free Kit Selected message must not appear');
  }
  if (!selected.customBtn) throw new Error('Use Custom Loadout missing after select');
  if (!selected.freeLoadout) throw new Error('freeLoadout flag not set');
  if (selected.loanerCount !== 0) throw new Error('loaner Free Kit items leaked into hub save');
  if (selected.kit !== 'kit_scout_0' || selected.weapon !== 'gun_rusty_carbine') {
    throw new Error('custom loadout should remain in save while Free Kit is selected');
  }
  if (!selected.inventoryEditable) throw new Error('hub inventory should stay visible/editable');
  await shot(page, '02-free-kit-no-overlay');

  // Toggle off Free Kit — custom loadout restored
  if (!(await clickBtn(page, /Use Custom Loadout/i, 'clear Free Kit'))) {
    throw new Error('Use Custom Loadout missing');
  }
  await page.waitForTimeout(500);
  const cleared = await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem('scorma.save.v1') || '{}');
    return {
      freeLoadout: !!raw.freeLoadout,
      freeKit: !!raw.freeKit,
      kit: raw.loadout?.kit?.id,
      weapon: raw.loadout?.weapon1?.id,
      overlay: !!document.querySelector('.free-kit-overlay'),
    };
  });
  console.log('cleared', cleared);
  if (cleared.freeLoadout || cleared.freeKit) throw new Error('Free Kit flags still set after clear');
  if (cleared.overlay) throw new Error('overlay still visible after clear');
  if (cleared.kit !== 'kit_scout_0' || cleared.weapon !== 'gun_rusty_carbine') {
    throw new Error('custom loadout not restored after clear');
  }
  await shot(page, '03-custom-restored');

  // Re-select Free Kit and launch raid
  if (!(await clickBtn(page, /^Free Loadout$/i, 're-select Free Loadout'))) {
    throw new Error('Free Loadout select missing after clear');
  }
  await clickBtn(page, /^Take it$/i, 'confirm Free Loadout again');
  await page.waitForTimeout(400);
  if (!(await clickBtn(page, /^Ready Up$/i, 'Ready Up deploy'))) {
    throw new Error('Ready Up missing');
  }
  const ok = await waitRaid(page);
  if (!ok) throw new Error('failed to enter raid with Free Kit');
  await page.waitForTimeout(900);
  await shot(page, '04-raid-entered');

  await page.keyboard.press('Tab');
  await page.waitForTimeout(700);
  const invUi = await page.evaluate(() => {
    const body = document.body?.innerText || '';
    const slots = [...document.querySelectorAll('.slot')];
    const byLabel = (re) => slots.find((el) => re.test(el.querySelector('.label')?.textContent || ''));
    const kitSlot = byLabel(/LOADOUT|KIT/i);
    const vestSlot = byLabel(/VEST/i);
    const weaponSlot = byLabel(/WEAPON\s*1|PRIMARY/i);
    return {
      bodyHasScrapSmg: /Scrap SMG/i.test(body),
      bodyHasScrapArmor: /Scrap (Helmet|Vest|Boots)/i.test(body),
      freeKitBag: /Slots\s*\d+\s*\/\s*6/i.test(body) || /Free Loadout/i.test(body),
      hasKit: !!kitSlot && !kitSlot.classList.contains('empty'),
      hasVest: !!vestSlot && !vestSlot.classList.contains('empty'),
      hasWeapon: !!weaponSlot && !weaponSlot.classList.contains('empty'),
    };
  });
  console.log('raid inv', invUi);
  if (!invUi.bodyHasScrapSmg && !invUi.hasWeapon) throw new Error('raid missing Free Kit weapon');
  if (!invUi.hasKit && !invUi.freeKitBag) throw new Error('raid inventory does not look like Free Loadout');
  if (!invUi.hasVest && !invUi.bodyHasScrapArmor) throw new Error('raid missing Scrap armor');
  await shot(page, '05-raid-inv-free-kit');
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
