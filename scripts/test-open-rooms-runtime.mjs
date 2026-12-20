/**
 * Playwright: Open Rooms hidden by default; appears with Join Room; hides on Cancel;
 * Public/Private toggle; zero console/page errors.
 */
import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { resolveArtifactsDir } from './artifactsDir.mjs';

const BASE = process.env.SCORMA_URL || 'http://127.0.0.1:4173/scorma-crawler/';
const OUT = resolveArtifactsDir();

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
      if (!ready) resolve(child);
    }, 8000);
  });
}

async function main() {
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

  const body = await page.evaluate(() => document.body?.innerText || '');
  if (/START|NEW GAME|CONTINUE/i.test(body)) {
    await clickBtn(page, /^(START|CONTINUE|NEW GAME)$/i, 'start');
    await page.waitForTimeout(800);
  }
  await clickBtn(page, /^Lobby$/i, 'lobby-tab');
  await page.waitForTimeout(600);

  const panel = page.locator('.open-rooms');
  // Default lobby: Open Rooms must be hidden.
  if (await panel.isVisible().catch(() => false)) {
    throw new Error('Open Rooms panel should be hidden by default');
  }
  console.log('hidden-by-default ok');

  const hostVisible = await page.getByRole('button', { name: /Host Room/i }).isVisible();
  const joinVisible = await page.getByRole('button', { name: /Join Room/i }).isVisible();
  if (!hostVisible || !joinVisible) throw new Error('Host/Join by code missing');

  await page.screenshot({ path: path.join(OUT, 'open-rooms-default-hidden.png') });

  // Join Room opens code UI + Open Rooms panel.
  if (!(await clickBtn(page, /^Join Room$/i, 'join-room'))) throw new Error('Join Room not found');
  await page.waitForTimeout(500);
  await panel.waitFor({ state: 'visible', timeout: 10000 });
  const head = await page.locator('.open-rooms-head h3').innerText();
  if (!/Open Rooms/i.test(head)) throw new Error('Open Rooms heading missing after Join Room');
  const codeBox = page.locator('input.field[placeholder="CODE"]');
  await codeBox.waitFor({ state: 'visible', timeout: 5000 });
  console.log('visible-with-join-room ok');

  await page.screenshot({ path: path.join(OUT, 'open-rooms-join-open.png') });

  // Cancel hides Open Rooms again.
  if (!(await clickBtn(page, /^Cancel$/i, 'cancel-join'))) throw new Error('Cancel not found');
  await page.waitForTimeout(400);
  if (await panel.isVisible().catch(() => false)) {
    throw new Error('Open Rooms panel should hide on Cancel');
  }
  console.log('hidden-on-cancel ok');

  // Host a room: Private by default; toggle Private → Public → Private.
  // Open Rooms panel + Host/Join stay hidden while hosting; room controls remain.
  if (!(await clickBtn(page, /^Host Room$/i, 'host'))) throw new Error('Host Room not found');
  await page.waitForSelector('.party-code-val', { timeout: 45000 });
  await page.waitForTimeout(500);
  if (await panel.isVisible().catch(() => false)) {
    throw new Error('Open Rooms panel should stay hidden while hosting');
  }
  const hostWhileInRoom = await page.getByRole('button', { name: /^Host Room$/i }).isVisible().catch(() => false);
  const joinWhileInRoom = await page.getByRole('button', { name: /^Join Room$/i }).isVisible().catch(() => false);
  if (hostWhileInRoom || joinWhileInRoom) {
    throw new Error('Host Room / Join Room must be hidden while in a room');
  }
  const codeBoxWhileInRoom = await page.locator('input.field[placeholder="CODE"]').isVisible().catch(() => false);
  if (codeBoxWhileInRoom) throw new Error('Join Room code input must be hidden while in a room');
  console.log('host-join-hidden-in-room ok');

  const visBtn = page.locator('button.party-visibility');
  await visBtn.waitFor({ state: 'visible', timeout: 15000 });
  let vis = ((await visBtn.innerText()) || '').trim().toLowerCase();
  if (vis !== 'private') throw new Error(`expected Private by default, got ${vis}`);
  console.log('private-by-default ok');

  await visBtn.click();
  await page.waitForTimeout(400);
  vis = ((await visBtn.innerText()) || '').trim().toLowerCase();
  if (vis !== 'public') throw new Error(`expected Public after toggle, got ${vis}`);
  console.log('toggle-to-public ok');

  await visBtn.click();
  await page.waitForTimeout(400);
  vis = ((await visBtn.innerText()) || '').trim().toLowerCase();
  if (vis !== 'private') throw new Error(`expected Private after toggle back, got ${vis}`);
  console.log('toggle-back-to-private ok');

  await page.screenshot({ path: path.join(OUT, 'open-rooms-hosted-private.png') });

  if (!(await clickBtn(page, /^Close$/i, 'close-room'))) throw new Error('Close room control missing');
  await page.waitForTimeout(300);
  if (!(await clickBtn(page, /^Close room$/i, 'confirm-close'))) throw new Error('Close room confirm missing');
  await page.waitForTimeout(800);

  // Back on default lobby — Host/Join visible again; Open Rooms still hidden until Join Room.
  if (await panel.isVisible().catch(() => false)) {
    throw new Error('Open Rooms should remain hidden after leaving party');
  }
  const hostAfterLeave = await page.getByRole('button', { name: /^Host Room$/i }).isVisible();
  const joinAfterLeave = await page.getByRole('button', { name: /^Join Room$/i }).isVisible();
  if (!hostAfterLeave || !joinAfterLeave) {
    throw new Error('Host Room / Join Room must reappear after leaving the room');
  }
  console.log('host-join-visible-after-leave ok');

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
