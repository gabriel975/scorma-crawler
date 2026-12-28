/**
 * Observatory void pulse trap must not crash when telegraphing / resolving.
 * Run: npm run build && node scripts/playwright/void-pulse-trap-runtime.mjs
 */
import '../stub-location.mjs';
import { spawn } from 'child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SAVE_KEY } from '../../src/config.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = Number(process.env.SCORMA_PORT || 4176);
const BASE = `http://127.0.0.1:${PORT}/scorma-crawler/`;

async function waitServer(url, ms = 90000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    try {
      const r = await fetch(url, { redirect: 'manual' });
      if (r.ok || r.status === 304) return;
    } catch (_) { /* retry */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`server not up: ${url}`);
}

async function ensurePreview() {
  try {
    await waitServer(BASE, 2000);
    return null;
  } catch {
    const child = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], {
      cwd: ROOT, stdio: 'ignore', detached: true,
    });
    await waitServer(BASE);
    return child;
  }
}

async function main() {
  const vite = await ensurePreview();
  const { chromium } = await import('playwright');
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));

  try {
    await page.goto(`${BASE}?debug=1`, { waitUntil: 'networkidle', timeout: 120000 });
    await page.evaluate((key) => {
      localStorage.setItem(key, JSON.stringify({
        version: 6,
        name: 'VoidTest',
        nameSet: true,
        credits: 500,
        stash: [],
        loadout: { bag: [], primary: null, secondary: null, melee: null },
        settings: { sound: false, shake: false, lowFx: true },
        selectedMap: 'observatory',
      }));
    }, SAVE_KEY);
    await page.reload({ waitUntil: 'networkidle' });
    await page.evaluate(() => {
      window.__scorma.app.soloRaid('observatory', { freeKit: true, tier: 'normal' });
    });
    await page.waitForFunction(() => window.__scorma?.game?.scene?.getScene?.('Raid')?.me, { timeout: 45000 });

    const result = await page.evaluate(() => {
      const raid = window.__scorma.game.scene.getScene('Raid');
      const me = raid.me;
      const trap = [...(raid.biomeTraps?.values() || [])][0];
      if (!trap) {
        const wx = me.x;
        const wy = me.y;
        raid.biomeTraps.set('vp_e2e', {
          id: 'vp_e2e',
          kind: 'void_pulse',
          wx,
          wy,
          def: { kind: 'void_pulse', dmg: 18, element: 'void', radius: 28, telegraph: 1.2, pull: 36 },
        });
      }
      const t = trap || raid.biomeTraps.get('vp_e2e');
      me.x = t.wx;
      me.y = t.wy;
      me.sprite?.setPosition?.(t.wx, t.wy);
      raid.isAuthority = true;
      raid.triggerBiomeTrap(t.id, true);
      raid.resolveBiomeTrap(t.id, true);
      raid.applyTrapTrigger?.({ id: t.id, until: raid.time_ + 1 });
      return { ok: true, kind: t.kind, traps: raid.biomeTraps?.size || 0 };
    });

    await page.waitForTimeout(200);
    if (errors.length) {
      console.error('void-pulse-trap-runtime: FAIL', errors);
      process.exit(1);
    }
    console.log('void-pulse-trap-runtime: PASS', result);
  } finally {
    await browser.close();
    if (vite) try { process.kill(-vite.pid, 'SIGTERM'); } catch (_) { /* ignore */ }
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});