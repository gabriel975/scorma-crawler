/**
 * Playwright: Open Rooms panel + Public/Private toggle, zero console/page errors.
 */
import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';

const BASE = process.env.SCORMA_URL || 'http://127.0.0.1:4173/scorma-crawler/';
const OUT = '/opt/cursor/artifacts';
fs.mkdirSync(OUT, { recursive: true });

function isNoise(msg) {
  const s = String(msg || '');
  return /favicon|DevTools|Download the React|CursorBrowser|vite.*hmr|Failed to load resource.*favicon|peerjs|WebRTC|ICE|stun:|turn:/i.test(s);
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
      await page.waitForTimeout(400);
      return true;
    }
  }
  console.log('miss', label, String(re));
  return false;
}

function startPreview() {
  return new Promise((resolve, reject) => {
    const child = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', '4173'], {
      cwd: process.cwd(),
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env },
    });
    let ready = false;
    const onData = (buf) => {
      const s = String(buf);
      if (!ready && /Local:|4173/.test(s)) {
        ready = true;
        resolve(child);
      }
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    child.on('error', reject);
    setTimeout(() => {
      if (!ready) resolve(child); // try anyway
    }, 8000);
  });
}

async function main() {
  // Build first so preview serves the feature.
  console.log('building…');
  await new Promise((resolve, reject) => {
    const b = spawn('npx', ['vite', 'build'], { cwd: process.cwd(), stdio: 'inherit' });
    b.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`build exit ${code}`))));
  });

  const preview = await startPreview();
  await new Promise((r) => setTimeout(r, 1200));

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !isNoise(msg.text())) errors.push(`console: ${msg.text()}`);
  });

  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(1500);

  // Enter lobby from title if needed.
  const body = await page.evaluate(() => document.body?.innerText || '');
  if (/START|NEW GAME|CONTINUE/i.test(body)) {
    await clickBtn(page, /^(START|CONTINUE|NEW GAME)$/i, 'start');
    await page.waitForTimeout(800);
  }
  // Ensure Lobby tab.
  await clickBtn(page, /^Lobby$/i, 'lobby-tab');
  await page.waitForTimeout(600);

  // Open Rooms panel should be visible when not in a party.
  const panel = page.locator('.open-rooms');
  await panel.waitFor({ state: 'visible', timeout: 10000 });
  const head = await page.locator('.open-rooms-head h3').innerText();
  if (!/Open Rooms/i.test(head)) throw new Error('Open Rooms heading missing');
  console.log('open-rooms panel ok');

  // Empty or fallback copy should not block Host / Join.
  const hostVisible = await page.getByRole('button', { name: /Host Room/i }).isVisible();
  const joinVisible = await page.getByRole('button', { name: /Join Room/i }).isVisible();
  if (!hostVisible || !joinVisible) throw new Error('Host/Join by code missing beside Open Rooms');

  await page.screenshot({ path: path.join(OUT, 'open-rooms-panel.png') });

  // Host a room and toggle Public → Private.
  if (!(await clickBtn(page, /^Host Room$/i, 'host'))) throw new Error('Host Room not found');
  await page.waitForTimeout(2500);
  const publicBtn = page.locator('button.party-visibility');
  await publicBtn.waitFor({ state: 'visible', timeout: 15000 });
  let vis = ((await publicBtn.innerText()) || '').trim().toLowerCase();
  if (vis !== 'public') throw new Error(`expected Public by default, got ${vis}`);
  console.log('public-by-default ok');

  await publicBtn.click();
  await page.waitForTimeout(400);
  vis = ((await publicBtn.innerText()) || '').trim().toLowerCase();
  if (vis !== 'private') throw new Error(`expected Private after toggle, got ${vis}`);
  console.log('private toggle ok');

  await publicBtn.click();
  await page.waitForTimeout(400);
  vis = ((await publicBtn.innerText()) || '').trim().toLowerCase();
  if (vis !== 'public') throw new Error(`expected Public after toggle back, got ${vis}`);

  await page.screenshot({ path: path.join(OUT, 'open-rooms-hosted-public.png') });

  // Leave room — Open Rooms panel returns.
  if (await clickBtn(page, /^Close$/i, 'close-room')) {
    // confirm modal
    await page.waitForTimeout(300);
    await clickBtn(page, /^Close room$/i, 'confirm-close');
    await page.waitForTimeout(800);
  }
  await panel.waitFor({ state: 'visible', timeout: 10000 });

  const bad = errors.filter((e) => !isNoise(e));
  if (bad.length) {
    console.error('errors', bad);
    throw new Error(`console/page errors: ${bad.join(' | ')}`);
  }
  console.log('test-open-rooms-runtime: ok');
  await browser.close();
  try { preview.kill('SIGTERM'); } catch (_) { /* ignore */ }
  process.exit(0);
}

main().catch(async (err) => {
  console.error(err);
  process.exit(1);
});
