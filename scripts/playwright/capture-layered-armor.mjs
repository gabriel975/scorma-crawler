/**
 * Playwright capture of layered armor artifacts into /opt/cursor/artifacts.
 * Uses Vite so ES module imports from src/ resolve correctly.
 */
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = '/opt/cursor/artifacts';
mkdirSync(OUT, { recursive: true });

const PORT = Number(process.env.SCORMA_CAPTURE_PORT || 5195);
const BOARD = `http://127.0.0.1:${PORT}/scorma-crawler/scripts/playwright/layered-armor-board.html`;
const BASE = `http://127.0.0.1:${PORT}/scorma-crawler/`;

async function waitForServer(url, ms = 60000) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    try {
      const res = await fetch(url, { redirect: 'manual' });
      if (res.ok || res.status === 304) return;
    } catch (_) { /* retry */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`server not reachable: ${url}`);
}

async function ensureVite() {
  try {
    await waitForServer(BASE, 1200);
    return null;
  } catch (_) { /* start */ }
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
    await waitForServer(BASE, 60000);
  } catch (e) {
    try { process.kill(-child.pid, 'SIGTERM'); } catch (_) { child.kill('SIGTERM'); }
    throw new Error(`${e.message}\n${log}`);
  }
  return child;
}

const vite = await ensureVite();
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const page = await browser.newPage();
page.on('pageerror', (e) => console.error('pageerror', e.message));
page.on('console', (m) => {
  if (m.type() === 'error') console.error('console', m.text());
});

await page.goto(BOARD, { waitUntil: 'networkidle', timeout: 90000 });
await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
const shots = await page.evaluate(() => window.__shots);
for (const [name, dataUrl] of Object.entries(shots)) {
  const b64 = dataUrl.split(',')[1];
  const path = `${OUT}/${name}.png`;
  writeFileSync(path, Buffer.from(b64, 'base64'));
  console.log('wrote', path);
}
await browser.close();
if (vite) {
  try { process.kill(-vite.pid, 'SIGTERM'); } catch (_) { vite.kill('SIGTERM'); }
}
console.log('capture-layered-armor: done');
