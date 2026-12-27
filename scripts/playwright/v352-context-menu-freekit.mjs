/**
 * v3.5.2: context menu + Free Kit Ready Up fix — desktop, laptop, mobile.
 */
import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { setTimeout as sleep } from 'timers/promises';
import { resolveArtifactsDir } from '../artifactsDir.mjs';

const OUT = resolveArtifactsDir();
const BASE = process.env.SCORMA_URL || 'http://127.0.0.1:4173/scorma-crawler/';

const SAVE = {
  version: 6,
  name: 'CtxMenuQA',
  credits: 5000,
  xp: 0,
  level: 3,
  attrPoints: 0,
  attrNodes: ['core'],
  stash: [
    { uid: 's1', id: 'gun_scrap_smg', qty: 1, mods: [null, null, null, null] },
    { uid: 's2', id: 'c_bandage', qty: 5 },
    { uid: 's3', id: 'mat_scrap', qty: 20 },
    { uid: 's4', id: 'armor_scrap_vest', qty: 1, durability: 5 },
    { uid: 's5', id: 'bp_r_mana_g', qty: 1 },
  ],
  loadout: {
    weapon1: { uid: 'w1', id: 'gun_rusty_carbine', qty: 1, mods: [null, null, null, null] },
    weapon2: null,
    weapon3: null,
    kit: { uid: 'k1', id: 'kit_scout_0', qty: 1 },
    helmet: { uid: 'h1', id: 'armor_scrap_helmet', qty: 1, durability: 40 },
    vest: null,
    boots: { uid: 'b1', id: 'armor_scrap_boots', qty: 1, durability: 40 },
    quick1: { uid: 'q1', id: 'c_bandage', qty: 2 },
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
  freeKit: true,
  freeLoadout: true,
  // Missing freeKitHubResetV352 → migration should clear Free Kit once
  lore: [],
  unlockedBlueprints: [],
  stats: { raids: 0, extractions: 0, deaths: 0, kills: 0, bossKills: 0, creditsEarned: 0 },
  settings: { sound: false, shake: false },
};

function isNoise(msg) {
  return /favicon|DevTools|Download the React|CursorBrowser|vite.*hmr|Failed to load resource.*favicon/i.test(String(msg || ''));
}

async function shot(page, name) {
  const p = path.join(OUT, `v352-${name}.png`);
  await page.screenshot({ path: p, fullPage: false });
  console.log('screenshot', p);
  return p;
}

async function clickBtn(page, re, label) {
  const buttons = page.locator('button');
  const n = await buttons.count();
  for (let i = 0; i < n; i++) {
    const b = buttons.nth(i);
    const text = ((await b.innerText().catch(() => '')) || '').replace(/\s+/g, ' ').trim();
    if (!re.test(text)) continue;
    console.log('click', label, JSON.stringify(text));
    try {
      await b.click({ timeout: 5000, force: true });
    } catch {
      await b.evaluate((el) => el.click());
    }
    await page.waitForTimeout(400);
    return true;
  }
  console.log('miss', label, String(re));
  return false;
}

async function boot(page, save) {
  await page.addInitScript((data) => {
    try { localStorage.setItem('scorma.save.v1', JSON.stringify(data)); } catch (_) {}
  }, save);
  const res = await page.goto(BASE, { waitUntil: 'networkidle', timeout: 60000 });
  console.log('status', res?.status());
  await page.waitForTimeout(800);
}

async function waitForPreview() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(BASE, { method: 'HEAD' });
      if (r.ok || r.status === 200 || r.status === 304) return;
    } catch (_) {}
    await sleep(500);
  }
  throw new Error('preview not ready');
}

async function runDesktop(browser) {
  const errors = [];
  const pageErrors = [];
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => pageErrors.push(String(e?.stack || e)));
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !isNoise(msg.text())) errors.push(msg.text());
  });

  await boot(page, SAVE);
  if (!(await clickBtn(page, /^Start$/i, 'Start'))) throw new Error('Start missing');

  // Migration: Free Kit flags cleared once
  const mig = await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem('scorma.save.v1') || '{}');
    return {
      freeKit: !!raw.freeKit,
      freeLoadout: !!raw.freeLoadout,
      reset: !!raw.freeKitHubResetV352,
      credits: raw.credits,
      stashLen: (raw.stash || []).length,
      kit: raw.loadout?.kit?.id,
    };
  });
  console.log('migration', mig);
  if (mig.freeKit || mig.freeLoadout) errors.push('migration did not clear Free Kit flags');
  if (!mig.reset) errors.push('freeKitHubResetV352 not set');
  if (mig.credits !== 5000) errors.push('credits lost on migration');
  if (mig.stashLen < 5) errors.push('stash items lost on migration');
  if (mig.kit !== 'kit_scout_0') errors.push('loadout lost on migration');

  if (!(await clickBtn(page, /^STASH$/i, 'STASH'))) throw new Error('STASH missing');
  await page.waitForTimeout(500);
  await shot(page, 'desktop-stash');

  const stashState = await page.evaluate(() => {
    const body = document.body?.innerText || '';
    return {
      hasOverlay: !!document.querySelector('.free-kit-overlay'),
      hasFreeKitSelectedMsg: /Free Kit Selected/i.test(body),
      hasMerge: /Merge Stacks/i.test(body),
      hasRepairAll: /Repair All/i.test(body),
      hasClassPresets: /Class Presets/i.test(body),
      hasFreeLoadoutBtn: [...document.querySelectorAll('button')].some((b) => /Free Loadout/i.test(b.textContent || '')),
      hasEquippedWeapon: !!document.querySelector('.loadout-pane .slot[data-item-id="gun_rusty_carbine"]'),
      hasStashItems: !!document.querySelector('.stash-pane .slot[data-item-uid]'),
    };
  });
  console.log('stashState', stashState);
  if (stashState.hasOverlay) errors.push('stash shows Free Kit overlay');
  if (stashState.hasFreeKitSelectedMsg) errors.push('stash shows Free Kit Selected message');
  if (!stashState.hasMerge) errors.push('Merge Stacks missing');
  if (stashState.hasRepairAll) errors.push('Repair All present');
  if (stashState.hasClassPresets) errors.push('Class Presets present');
  if (!stashState.hasFreeLoadoutBtn) errors.push('Free Loadout button missing');
  if (!stashState.hasEquippedWeapon) errors.push('inventory not visible in stash');
  if (!stashState.hasStashItems) errors.push('stash grid empty');

  // Right-click a stash bandage stack (not the equipped quick-use copy)
  const bandage = page.locator('.stash-pane .slot[data-item-id="c_bandage"]').first();
  await bandage.waitFor({ state: 'visible', timeout: 8000 });
  await bandage.click({ button: 'right' });
  await page.waitForTimeout(400);
  const menu1 = await page.evaluate(() => {
    const menu = document.querySelector('.item-ctx-menu');
    const texts = menu ? [...menu.querySelectorAll('button, .item-ctx-disabled')].map((el) => el.textContent.trim()) : [];
    return {
      open: !!menu,
      texts,
      title: menu?.querySelector('.item-ctx-title')?.textContent || '',
    };
  });
  console.log('ctx bandage', menu1);
  if (!menu1.open) errors.push('context menu did not open on right-click');
  if (!menu1.texts.some((t) => /Sell 1 for/i.test(t))) errors.push('Sell 1 missing for stack');
  if (!menu1.texts.some((t) => /Sell all for/i.test(t))) errors.push('Sell all missing for stack');
  if (!menu1.texts.some((t) => /Move to Bag/i.test(t))) errors.push('Move to Bag missing');
  await shot(page, 'desktop-context-menu');

  // Dismiss by clicking backdrop
  await page.locator('.item-ctx-backdrop').click({ position: { x: 5, y: 5 } });
  await page.waitForTimeout(200);
  if (await page.locator('.item-ctx-menu').count()) errors.push('menu did not dismiss');

  // Right-click equipped weapon
  const weapon = page.locator('.loadout-pane .slot[data-item-id="gun_rusty_carbine"]').first();
  await weapon.click({ button: 'right' });
  await page.waitForTimeout(300);
  const menu2 = await page.evaluate(() => {
    const menu = document.querySelector('.item-ctx-menu');
    const texts = menu ? [...menu.querySelectorAll('button')].map((el) => el.textContent.trim()) : [];
    return { open: !!menu, texts };
  });
  console.log('ctx weapon', menu2);
  if (!menu2.open) errors.push('equip slot context menu missing');
  if (!menu2.texts.some((t) => /Unequip to Stash/i.test(t))) errors.push('Unequip to Stash missing');
  if (!menu2.texts.some((t) => /Manage upgrades/i.test(t))) errors.push('Manage upgrades missing on gun');

  // Escape dismiss
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  if (await page.locator('.item-ctx-menu').count()) errors.push('Esc did not dismiss menu');

  // Blueprint learn action
  const bp = page.locator('.stash-pane .slot[data-item-id="bp_r_mana_g"]').first();
  if (await bp.count()) {
    await bp.click({ button: 'right' });
    await page.waitForTimeout(300);
    const menuBp = await page.evaluate(() => {
      const menu = document.querySelector('.item-ctx-menu');
      return menu ? [...menu.querySelectorAll('button')].map((el) => el.textContent.trim()) : [];
    });
    console.log('ctx bp', menuBp);
    if (!menuBp.some((t) => /Learn Blueprint/i.test(t))) errors.push('Learn Blueprint missing');
    await page.keyboard.press('Escape');
  }

  // Damaged armor → repair
  const vest = page.locator('.stash-pane .slot[data-item-id="armor_scrap_vest"]').first();
  if (await vest.count()) {
    await vest.click({ button: 'right' });
    await page.waitForTimeout(300);
    const menuArmor = await page.evaluate(() => {
      const menu = document.querySelector('.item-ctx-menu');
      return menu ? [...menu.querySelectorAll('button')].map((el) => el.textContent.trim()) : [];
    });
    console.log('ctx armor', menuArmor);
    if (!menuArmor.some((t) => /Repair/i.test(t))) errors.push('Repair missing on damaged armor');
    await page.keyboard.press('Escape');
  }

  // Ready Up keeps loadout
  if (!(await clickBtn(page, /^LOBBY$/i, 'LOBBY'))) throw new Error('LOBBY missing');
  if (!(await clickBtn(page, /^Ready Up$/i, 'Ready Up'))) throw new Error('Ready Up missing');
  await page.waitForTimeout(500);
  const ready = await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem('scorma.save.v1') || '{}');
    return {
      freeKit: !!raw.freeKit,
      freeLoadout: !!raw.freeLoadout,
      kit: raw.loadout?.kit?.id,
      weapon: raw.loadout?.weapon1?.id,
      hasOverlay: !!document.querySelector('.free-kit-overlay'),
      hasFreeLoadoutBtn: [...document.querySelectorAll('button')].some((b) => /^Free Loadout$/i.test((b.textContent || '').trim())),
    };
  });
  console.log('readyUp', ready);
  if (ready.freeKit || ready.freeLoadout) errors.push('Ready Up auto-selected Free Kit');
  if (ready.hasOverlay) errors.push('overlay after Ready Up');
  if (ready.kit !== 'kit_scout_0' || ready.weapon !== 'gun_rusty_carbine') errors.push('loadout changed after Ready Up');
  await shot(page, 'desktop-preraid-no-autokit');

  // Manual Free Kit still works
  if (!(await clickBtn(page, /^Free Loadout$/i, 'Free Loadout'))) throw new Error('Free Loadout missing');
  await clickBtn(page, /^Take it$/i, 'Take it');
  await page.waitForTimeout(400);
  const manual = await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem('scorma.save.v1') || '{}');
    const body = document.body?.innerText || '';
    return {
      freeLoadout: !!raw.freeLoadout,
      hasOverlay: !!document.querySelector('.free-kit-overlay'),
      hasMsg: /Free Kit Selected/i.test(body),
      kit: raw.loadout?.kit?.id,
      weaponSlot: !!document.querySelector('.slot[data-item-id="gun_rusty_carbine"]'),
      customBtn: [...document.querySelectorAll('button')].some((b) => /Use Custom Loadout/i.test(b.textContent || '')),
    };
  });
  console.log('manualFree', manual);
  if (!manual.freeLoadout) errors.push('manual Free Kit did not set flag');
  if (manual.hasOverlay || manual.hasMsg) errors.push('manual Free Kit showed overlay/message');
  if (manual.kit !== 'kit_scout_0') errors.push('manual Free Kit replaced hub loadout');
  if (!manual.customBtn) errors.push('Use Custom Loadout missing after manual select');
  if (!manual.weaponSlot) errors.push('inventory hidden after manual Free Kit');
  await shot(page, 'desktop-manual-freekit-editable');

  // Enter raid with custom path (clear Free Kit first)
  if (!(await clickBtn(page, /Use Custom Loadout/i, 'clear Free Kit'))) throw new Error('clear missing');
  if (!(await clickBtn(page, /^Ready Up$/i, 'Ready Up deploy'))) throw new Error('deploy Ready Up missing');
  let entered = false;
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(400);
    const info = await page.evaluate(() => {
      const canvases = [...document.querySelectorAll('canvas')];
      const big = canvases.some((c) => (c.offsetWidth || 0) >= 640);
      const body = document.body?.innerText || '';
      return { big, lobby: /LOBBY|TRADER|CRAFTING/i.test(body) };
    });
    if (info.big && !info.lobby) { entered = true; break; }
  }
  if (!entered) errors.push('failed to enter raid with custom loadout');
  await shot(page, 'desktop-raid-custom');

  await ctx.close();
  return { tag: 'desktop', errors, pageErrors };
}

async function runLaptop(browser) {
  const errors = [];
  const pageErrors = [];
  const ctx = await browser.newContext({ viewport: { width: 1024, height: 640 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => pageErrors.push(String(e?.stack || e)));

  const save = { ...SAVE, freeKit: false, freeLoadout: false, freeKitHubResetV352: true };
  await boot(page, save);
  if (!(await clickBtn(page, /^Start$/i, 'Start'))) throw new Error('Start missing');
  if (!(await clickBtn(page, /^STASH$/i, 'STASH'))) throw new Error('STASH missing');
  await page.waitForTimeout(400);

  const slot = page.locator('.slot[data-item-id="mat_scrap"]').first();
  await slot.click({ button: 'right' });
  await page.waitForTimeout(300);
  const menu = await page.evaluate(() => {
    const el = document.querySelector('.item-ctx-menu');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return {
      left: r.left, top: r.top, right: r.right, bottom: r.bottom,
      vw: window.innerWidth, vh: window.innerHeight,
      texts: [...el.querySelectorAll('button')].map((b) => b.textContent.trim()),
    };
  });
  console.log('laptop menu', menu);
  if (!menu) errors.push('laptop context menu missing');
  else {
    if (menu.left < 0 || menu.top < 0 || menu.right > menu.vw + 1 || menu.bottom > menu.vh + 1) {
      errors.push('laptop menu clipped off-screen');
    }
  }
  await shot(page, 'laptop-context-menu');
  await ctx.close();
  return { tag: 'laptop', errors, pageErrors };
}

async function runMobile(browser) {
  const errors = [];
  const pageErrors = [];
  // Phone-sized landscape so the top nav stays reachable without native scroll quirks.
  const ctx = await browser.newContext({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => pageErrors.push(String(e?.stack || e)));

  const save = { ...SAVE, freeKit: false, freeLoadout: false, freeKitHubResetV352: true };
  await boot(page, save);
  if (!(await clickBtn(page, /^Start$/i, 'Start'))) throw new Error('Start missing');
  if (!(await clickBtn(page, /^STASH$/i, 'STASH'))) throw new Error('STASH missing');
  await page.waitForTimeout(500);

  const slot = page.locator('.stash-pane .slot[data-item-id="c_bandage"]').first();
  await slot.waitFor({ state: 'visible' });
  await slot.scrollIntoViewIfNeeded();
  const box = await slot.boundingBox();
  if (!box) throw new Error('bandage slot has no box');
  // Proper long press (touch pointerType)
  await page.evaluate(async ({ x, y }) => {
    const el = document.elementFromPoint(x, y);
    if (!el) return;
    const target = el.closest('.slot') || el;
    target.dispatchEvent(new PointerEvent('pointerdown', {
      bubbles: true, cancelable: true, pointerType: 'touch', clientX: x, clientY: y, button: 0,
    }));
    await new Promise((r) => setTimeout(r, 600));
    target.dispatchEvent(new PointerEvent('pointerup', {
      bubbles: true, cancelable: true, pointerType: 'touch', clientX: x, clientY: y, button: 0,
    }));
  }, { x: box.x + box.width / 2, y: box.y + box.height / 2 });
  await page.waitForTimeout(400);

  const menu = await page.evaluate(() => {
    const el = document.querySelector('.item-ctx-menu');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return {
      open: true,
      left: r.left, top: r.top, right: r.right, bottom: r.bottom,
      vw: window.innerWidth, vh: window.innerHeight,
      texts: [...el.querySelectorAll('button')].map((b) => b.textContent.trim()),
      title: el.querySelector('.item-ctx-title')?.textContent || '',
    };
  });
  console.log('mobile menu', menu);
  if (!menu?.open) errors.push('mobile long-press menu missing');
  else {
    if (menu.left < -1 || menu.top < -1 || menu.right > menu.vw + 2 || menu.bottom > menu.vh + 2) {
      errors.push('mobile menu off-screen');
    }
    if (!menu.texts.some((t) => /Sell/i.test(t))) errors.push('mobile menu missing sell');
  }
  await shot(page, 'mobile-context-menu');
  await ctx.close();
  return { tag: 'mobile', errors, pageErrors };
}

async function main() {
  await waitForPreview();
  const browser = await chromium.launch({ headless: true });
  const results = [];
  try {
    results.push(await runDesktop(browser));
    results.push(await runLaptop(browser));
    results.push(await runMobile(browser));
  } finally {
    await browser.close();
  }

  console.log('\n=== v3.5.2 CONTEXT MENU / FREE KIT REPORT ===');
  let failed = false;
  for (const r of results) {
    console.log(r.tag, 'errors', r.errors.length ? r.errors : 'none', 'pageErrors', r.pageErrors?.length ? r.pageErrors : 'none');
    if (r.errors.length || r.pageErrors?.length) failed = true;
  }
  if (failed) {
    console.error('FAIL');
    process.exit(1);
  }
  console.log('PASS');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
