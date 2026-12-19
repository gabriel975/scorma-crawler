/**
 * Headless Chromium smoke: menu → stash/craft/trader → Free Loadout → solo raid.
 * Fails on pageerrors or a blank screen. Screenshots under /opt/cursor/artifacts.
 */
import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

const BASE = process.env.SCORMA_URL || 'http://127.0.0.1:4173/scorma-crawler/';
const OUT = '/opt/cursor/artifacts';
fs.mkdirSync(OUT, { recursive: true });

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

/** Click first visible button whose text matches (CSS text-transform ignored via accessible name / textContent). */
async function clickBtn(page, re, label, { timeout = 8000 } = {}) {
  // Prefer exact button matching via filter on textContent (case-insensitive)
  const buttons = page.locator('button');
  const n = await buttons.count();
  for (let i = 0; i < n; i++) {
    const b = buttons.nth(i);
    if (!(await b.isVisible().catch(() => false))) continue;
    const text = ((await b.innerText().catch(() => '')) || '').replace(/\s+/g, ' ').trim();
    if (re.test(text)) {
      console.log('click', label, JSON.stringify(text));
      await b.click({ timeout });
      await page.waitForTimeout(600);
      return true;
    }
  }
  console.log('miss', label, String(re));
  return false;
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const page = await ctx.newPage();
  const pageErrors = [];
  const consoleErrors = [];
  page.on('pageerror', (e) => pageErrors.push(String(e?.stack || e)));
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !isNoise(msg.text())) consoleErrors.push(msg.text());
  });

  console.log('goto', BASE);
  const res = await page.goto(BASE, { waitUntil: 'networkidle', timeout: 60000 });
  console.log('status', res?.status());
  await page.waitForTimeout(1200);
  await shot(page, '01-menu');

  if (!(await clickBtn(page, /^Start$/i, 'Start'))) throw new Error('START missing');
  await page.waitForTimeout(800);
  await shot(page, '02-lobby');

  await clickBtn(page, /^STASH$/i, 'STASH');
  await shot(page, '03-stash');
  const stashText = await page.locator('body').innerText();
  if (/Free Kit/i.test(stashText)) pageErrors.push('UI still shows Free Kit on stash');

  await clickBtn(page, /^CRAFTING$/i, 'CRAFTING');
  await page.waitForTimeout(500);
  await shot(page, '04-crafting');
  const craftText = await page.locator('body').innerText();
  console.log('craft has Heavy Ammo', /Heavy Ammo/i.test(craftText));
  console.log('craft has Bandage', /Bandage/i.test(craftText));

  await clickBtn(page, /^TRADER$/i, 'TRADER');
  await page.waitForTimeout(500);
  await shot(page, '05-trader');
  const traderText = await page.locator('body').innerText();
  const buyChunk = traderText.slice(0, traderText.indexOf('Sell from stash') >= 0 ? traderText.indexOf('Sell from stash') : traderText.length);
  if (/Armory Key|Boss Key|Master Key|Hatch Key|Arcane Seal|Supply Key/i.test(buyChunk)) {
    pageErrors.push('Trader appears to sell keys');
  }
  for (const must of ['Heavy Ammo', 'Light Rounds', 'Bandage']) {
    if (!traderText.includes(must)) console.warn('trader missing', must);
  }

  await clickBtn(page, /^LOBBY$/i, 'LOBBY');
  await page.waitForTimeout(500);
  await shot(page, '06-lobby');

  // Enter pre-raid loadout screen
  if (!(await clickBtn(page, /^Ready Up$/i, 'Ready Up (lobby)'))) throw new Error('lobby Ready Up missing');
  await page.waitForTimeout(700);
  await shot(page, '07-preraid');

  // Prefer Free Loadout ready path
  let usedFree = await clickBtn(page, /Ready Up with Free Loadout/i, 'Ready Up with Free Loadout');
  if (!usedFree) {
    await clickBtn(page, /^Ready Up$/i, 'Ready Up (preraid)');
  }
  // Modal: Take Free Loadout or Deploy anyway
  await page.waitForTimeout(400);
  const took = await clickBtn(page, /Take Free Loadout|Take it/i, 'Take Free Loadout modal');
  if (took) {
    // After taking free loadout, ready again if still on pre-raid
    await page.waitForTimeout(500);
    await clickBtn(page, /Ready Up with Free Loadout|^Ready Up$/i, 'Ready after free');
  } else {
    await clickBtn(page, /Deploy anyway/i, 'Deploy anyway');
  }

  // Wait for a large Phaser canvas (raid), not a tiny HUD/logo canvas
  let raidOk = false;
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(400);
    const info = await page.evaluate(() => {
      const canvases = [...document.querySelectorAll('canvas')];
      const big = canvases
        .map((c) => ({ w: c.width, h: c.height, ow: c.offsetWidth, oh: c.offsetHeight }))
        .filter((c) => c.w >= 640 || c.ow >= 640)
        .sort((a, b) => (b.w * b.h) - (a.w * a.h))[0];
      const body = (document.body?.innerText || '');
      return { big, bodyHasLobby: /LOBBY|TRADER|CRAFTING/i.test(body), bodyLen: body.length };
    });
    if (info.big && !info.bodyHasLobby) {
      raidOk = true;
      console.log('raid canvas', info.big);
      break;
    }
    if (i === 10 || i === 20) console.log('waiting raid…', info);
  }
  await shot(page, '08-raid-or-stuck');

  if (!raidOk) {
    // Last resort: dump button labels
    const labels = await page.locator('button').allInnerTexts();
    console.log('buttons', labels.map((t) => t.replace(/\s+/g, ' ').trim()).slice(0, 40));
    pageErrors.push('Failed to enter raid (no large Phaser canvas without lobby chrome)');
  } else {
    await page.keyboard.press('KeyW');
    await page.waitForTimeout(250);
    await page.keyboard.press('Tab');
    await page.waitForTimeout(700);
    await shot(page, '09-raid-inventory');
    await page.keyboard.press('Tab');
    await page.waitForTimeout(300);
    for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD']) {
      await page.keyboard.down(k);
      await page.waitForTimeout(160);
      await page.keyboard.up(k);
    }
    await page.mouse.click(700, 450);
    await page.waitForTimeout(400);
    await shot(page, '10-raid-moved');
  }

  const blank = await page.evaluate(() => {
    const text = (document.body?.innerText || '').trim();
    const canvases = [...document.querySelectorAll('canvas')];
    const hasVisibleCanvas = canvases.some((c) => c.width > 10 && c.height > 10);
    return { textLen: text.length, hasVisibleCanvas, title: document.title };
  });
  console.log('blank-check', blank);

  await browser.close();

  console.log('\n=== RUNTIME SMOKE REPORT ===');
  console.log('pageErrors', pageErrors.length ? pageErrors : 'none');
  console.log('consoleErrors', consoleErrors.length ? consoleErrors : 'none');
  console.log('raidOk', raidOk);

  if (pageErrors.length) {
    console.error('FAIL');
    process.exit(1);
  }
  if (!blank.hasVisibleCanvas && blank.textLen < 40) {
    console.error('FAIL blank');
    process.exit(1);
  }
  console.log('PASS');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
