/**
 * Playwright: Trader select → purchase panel, qty controls, currency icon, multi-buy.
 * Screenshots under /opt/cursor/artifacts.
 *
 * Run: npm run test:trader-runtime
 * Requires: playwright (npm i --no-save playwright && npx playwright install chromium)
 */
import './stub-location.mjs';
import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { setTimeout as sleep } from 'timers/promises';
import { fileURLToPath } from 'url';
import { SAVE_KEY } from '../src/config.js';
import { ITEMS, traderBuyPrice } from '../src/data/items.js';
import '../src/data/recipes.js'; // applies economy pricing onto ITEMS
import { resolveArtifactsDir } from './artifactsDir.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolveArtifactsDir();

const PORT = Number(process.env.SCORMA_PORT || 4175);
const BASE = process.env.SCORMA_URL || `http://127.0.0.1:${PORT}/scorma-crawler/`;

const BUY_ID = 'ammo_light';
const PACK_QTY = 40;
const UNIT_PRICE = traderBuyPrice(ITEMS[BUY_ID], PACK_QTY);
const BUY_PACKS = 2;
const START_CREDITS = 5000;

function isNoise(msg) {
  const s = String(msg || '');
  return /favicon|DevTools|Download the React|CursorBrowser|vite.*hmr|Failed to load resource.*favicon|\[vite\]/i.test(s);
}

async function shot(page, name) {
  const p = path.join(OUT, `trader-buy-${name}.png`);
  await page.screenshot({ path: p, fullPage: false });
  console.log('screenshot', p);
  return p;
}

async function waitForServer(url, ms = 30000) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    try {
      const res = await fetch(url, { redirect: 'manual' });
      if (res.ok || res.status === 304 || res.status === 404) return;
    } catch (_) { /* retry */ }
    await sleep(250);
  }
  throw new Error(`server not reachable: ${url}`);
}

async function ensureVite() {
  try {
    await waitForServer(BASE, 1200);
    return null;
  } catch (_) { /* start */ }
  console.log('starting vite…');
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
    await waitForServer(BASE, 30000);
  } catch (e) {
    try { process.kill(-child.pid, 'SIGTERM'); } catch (_) { child.kill('SIGTERM'); }
    throw new Error(`${e.message}\n${log}`);
  }
  return child;
}

function baseSave(extra = {}) {
  return {
    version: 3,
    name: 'TraderQA',
    credits: START_CREDITS,
    xp: 0,
    level: 5,
    attrPoints: 0,
    attrNodes: ['core'],
    stash: [],
    loadout: {
      weapon1: null, weapon2: null, weapon3: null, kit: null, shield: null,
      quick1: null, quick2: null, quick3: null, quick4: null, quick5: null, quick6: null,
      safe1: null, safe2: null, safe3: null, bag: [],
    },
    freeKit: false,
    freeLoadout: false,
    stashOrder: 'auto',
    lore: [],
    stats: { raids: 0, extractions: 0, deaths: 0, kills: 0, bossKills: 0, creditsEarned: 0 },
    settings: { sound: false, shake: false },
    traderDay: -1,
    traderStock: null,
    ...extra,
  };
}

async function clickBtn(page, re, label) {
  const buttons = page.locator('button');
  const n = await buttons.count();
  for (let i = 0; i < n; i++) {
    const b = buttons.nth(i);
    if (!(await b.isVisible().catch(() => false))) continue;
    const text = ((await b.innerText().catch(() => '')) || '').replace(/\s+/g, ' ').trim();
    if (re.test(text)) {
      console.log('click', label, JSON.stringify(text));
      await b.click({ timeout: 8000 });
      await page.waitForTimeout(400);
      return true;
    }
  }
  console.log('miss', label, String(re));
  return false;
}

async function main() {
  const vite = await ensureVite();
  const browser = await chromium.launch({ headless: true });
  const pageErrors = [];
  const consoleErrors = [];
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => pageErrors.push(String(e?.stack || e)));
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !isNoise(msg.text())) consoleErrors.push(msg.text());
  });

  await page.addInitScript(({ key, data }) => {
    try { localStorage.setItem(key, JSON.stringify(data)); } catch (_) { /* ignore */ }
  }, { key: SAVE_KEY, data: baseSave() });

  const res = await page.goto(BASE, { waitUntil: 'networkidle', timeout: 60000 });
  console.log('status', res?.status());
  await page.waitForTimeout(800);

  if (!(await clickBtn(page, /^Start$/i, 'Start'))) throw new Error('Start missing');
  await page.waitForTimeout(500);

  const traderTab = page.locator('.top-nav-tab', { hasText: /^Trader$/ });
  await traderTab.first().click();
  await page.waitForTimeout(500);
  await page.waitForSelector('[data-trader-purchase="1"]', { timeout: 8000 });

  // Stash Expansion upgrade card (steep exponential pricing from 10k)
  const expandCard = await page.evaluate(() => {
    const card = document.querySelector('.stash-expand-card');
    const title = card?.querySelector('.stash-expand-title')?.textContent || '';
    const text = card?.innerText || '';
    const buy = [...(card?.querySelectorAll('button') || [])]
      .find((b) => /buy upgrade/i.test(b.textContent || ''));
    return {
      ok: !!card && /stash expansion/i.test(title) && /100\s*→\s*125/i.test(text) && !!buy,
      title,
      text: text.slice(0, 200),
      buyDisabled: !!buy?.disabled,
      buyLabel: buy?.innerText || '',
    };
  });
  console.log('stashExpansion', expandCard);
  if (!expandCard.ok) throw new Error(`stash expansion card missing: ${JSON.stringify(expandCard)}`);

  // Currency icon next to catalog prices
  const catalogCr = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('.stash-main .list-item[data-trader-id]')];
    const withIcon = rows.filter((r) => r.querySelector('.p .cr img[alt="credits"]'));
    return { rows: rows.length, withIcon: withIcon.length };
  });
  console.log('catalog currency', catalogCr);
  if (catalogCr.rows < 3) throw new Error('expected trader catalog rows');
  if (catalogCr.withIcon !== catalogCr.rows) {
    throw new Error(`currency icon missing on catalog prices (${catalogCr.withIcon}/${catalogCr.rows})`);
  }

  // Placeholder before selection
  const placeholder = await page.locator('.trader-buy-placeholder').innerText();
  if (!/Select an item to purchase/i.test(placeholder)) {
    throw new Error(`unexpected placeholder: ${placeholder}`);
  }
  await shot(page, '01-placeholder');

  const before = await page.evaluate((key) => {
    const raw = JSON.parse(localStorage.getItem(key) || '{}');
    return {
      credits: raw.credits,
      stashCount: (raw.stash || []).length,
      ammo: (raw.stash || []).filter((i) => i.id === 'ammo_light').reduce((n, i) => n + i.qty, 0),
    };
  }, SAVE_KEY);

  // Click item → select only (no instant buy)
  const row = page.locator(`.list-item[data-trader-id="${BUY_ID}"]`).first();
  await row.click();
  await page.waitForTimeout(400);

  const afterSelect = await page.evaluate(({ key, id }) => {
    const raw = JSON.parse(localStorage.getItem(key) || '{}');
    const pane = document.querySelector('[data-trader-purchase="1"]');
    const active = document.querySelector(`.list-item[data-trader-id="${id}"].active`);
    return {
      credits: raw.credits,
      stashCount: (raw.stash || []).length,
      ammo: (raw.stash || []).filter((i) => i.id === id).reduce((n, i) => n + i.qty, 0),
      hasActive: !!active,
      hasPurchaseBtn: !!pane?.querySelector('[data-trader-buy="1"]'),
      qty: pane?.querySelector('[data-qty-val="1"]')?.textContent?.trim(),
      unitHasCr: !!pane?.querySelector('.trader-unit-price .cr img[alt="credits"]'),
      totalHasCr: !!pane?.querySelector('[data-trader-total="1"] .cr img[alt="credits"]'),
      totalText: pane?.querySelector('[data-trader-total="1"]')?.innerText || '',
      inBuyPane: pane?.getBoundingClientRect?.()?.top > (document.querySelector('.trader-sell-pane')?.getBoundingClientRect?.()?.top || 0),
    };
  }, { key: SAVE_KEY, id: BUY_ID });
  console.log('after select', afterSelect);
  if (afterSelect.credits !== before.credits) throw new Error('selecting item deducted credits');
  if (afterSelect.ammo !== before.ammo) throw new Error('selecting item added stash items');
  if (!afterSelect.hasActive) throw new Error('selected row missing .active highlight');
  if (!afterSelect.hasPurchaseBtn) throw new Error('purchase panel missing Purchase button');
  if (afterSelect.qty !== '1') throw new Error(`expected qty 1, got ${afterSelect.qty}`);
  if (!afterSelect.unitHasCr || !afterSelect.totalHasCr) throw new Error('purchase panel missing credit icons');
  if (!afterSelect.inBuyPane) throw new Error('purchase panel not below sell pane');
  await shot(page, '02-selected');

  // + increases qty and total
  await page.locator('[data-qty-plus="1"]').click();
  await page.waitForTimeout(300);
  const afterPlus = await page.evaluate(() => {
    const pane = document.querySelector('[data-trader-purchase="1"]');
    return {
      qty: pane?.querySelector('[data-qty-val="1"]')?.textContent?.trim(),
      totalText: pane?.querySelector('[data-trader-total="1"]')?.innerText || '',
    };
  });
  console.log('after plus', afterPlus);
  if (afterPlus.qty !== '2') throw new Error(`expected qty 2 after +, got ${afterPlus.qty}`);
  const expectedTotal = (UNIT_PRICE * BUY_PACKS).toLocaleString();
  if (!afterPlus.totalText.includes(expectedTotal) && !afterPlus.totalText.includes(String(UNIT_PRICE * BUY_PACKS))) {
    throw new Error(`total cost not updated to ${expectedTotal}: ${afterPlus.totalText}`);
  }

  // − decreases qty
  await page.locator('[data-qty-minus="1"]').click();
  await page.waitForTimeout(300);
  let qtyNow = await page.locator('[data-qty-val="1"]').innerText();
  if (qtyNow.trim() !== '1') throw new Error(`expected qty 1 after −, got ${qtyNow}`);
  await page.locator('[data-qty-plus="1"]').click();
  await page.waitForTimeout(200);

  await shot(page, '03-qty-2');

  // Purchase buys selected quantity
  await page.locator('[data-trader-buy="1"]').click();
  await page.waitForTimeout(500);

  const afterBuy = await page.evaluate((args) => {
    const raw = JSON.parse(localStorage.getItem(args.key) || '{}');
    return {
      credits: raw.credits,
      ammo: (raw.stash || []).filter((i) => i.id === args.id).reduce((n, i) => n + i.qty, 0),
      stashIds: (raw.stash || []).map((i) => i.id),
    };
  }, { key: SAVE_KEY, id: BUY_ID });
  console.log('after buy', afterBuy, { unit: UNIT_PRICE, packs: BUY_PACKS });

  const expectCredits = START_CREDITS - UNIT_PRICE * BUY_PACKS;
  if (afterBuy.credits !== expectCredits) {
    throw new Error(`credits ${afterBuy.credits}, expected ${expectCredits}`);
  }
  if (afterBuy.ammo !== PACK_QTY * BUY_PACKS) {
    throw new Error(`ammo in stash ${afterBuy.ammo}, expected ${PACK_QTY * BUY_PACKS}`);
  }
  await shot(page, '04-purchased');

  if (pageErrors.length) throw new Error(`page errors:\n${pageErrors.join('\n')}`);
  if (consoleErrors.length) throw new Error(`console errors:\n${consoleErrors.join('\n')}`);

  console.log('test-trader-buy-runtime: ok');
  await browser.close();
  if (vite) {
    try { process.kill(-vite.pid, 'SIGTERM'); } catch (_) { vite.kill('SIGTERM'); }
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
