/**
 * Browser: conservatory spore trap applies slow + poison on local player.
 * Run: npm run build && node scripts/playwright/spore-trap-runtime.mjs
 */
import '../stub-location.mjs';
import { spawn } from 'child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SAVE_KEY } from '../../src/config.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = Number(process.env.SCORMA_PORT || 4174);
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

  try {
    await page.goto(`${BASE}?debug=1`, { waitUntil: 'networkidle', timeout: 120000 });
    await page.evaluate((key) => {
      localStorage.setItem(key, JSON.stringify({
        version: 6,
        name: 'TrapTest',
        nameSet: true,
        credits: 500,
        stash: [],
        loadout: { bag: [], primary: null, secondary: null, melee: null },
        settings: { sound: false, shake: false, lowFx: true },
        selectedMap: 'conservatory',
      }));
    }, SAVE_KEY);
    await page.reload({ waitUntil: 'networkidle' });
    await page.evaluate(() => {
      window.__scorma.app.soloRaid('conservatory', { freeKit: true, tier: 'normal' });
    });
    await page.waitForFunction(() => window.__scorma?.game?.scene?.getScene?.('Raid')?.me, { timeout: 45000 });
    await page.waitForFunction(
      () => (window.__scorma?.game?.scene?.getScene?.('Raid')?.biomeTraps?.size || 0) > 0,
      { timeout: 45000 },
    ).catch(() => {});

    const result = await page.evaluate(() => {
      const raid = window.__scorma.game.scene.getScene('Raid');
      const me = raid.me;
      let trap = [...(raid.biomeTraps?.values() || [])][0];
      if (!trap) {
        const wx = me.x;
        const wy = me.y;
        raid.biomeTraps.set('e2e_trap', {
          id: 'e2e_trap',
          kind: 'spore_trip',
          wx,
          wy,
          def: {
            kind: 'spore_trip',
            dmg: 8,
            element: 'nature',
            radius: 24,
            poison: true,
            slow: 0.4,
            slowDuration: 3,
          },
        });
        trap = raid.biomeTraps.get('e2e_trap');
      }
      me.x = trap.wx;
      me.y = trap.wy;
      me.sprite?.setPosition?.(trap.wx, trap.wy);
      me.avatar?.setVisual?.(trap.wx, trap.wy, me.aim, false);
      raid.isAuthority = true;
      if (typeof raid.resolveBiomeTrap !== 'function') {
        return { ok: false, reason: 'no resolveBiomeTrap' };
      }
      try {
        raid.resolveBiomeTrap(trap.id, true);
      } catch (err) {
        return { ok: false, reason: `resolve threw: ${err?.message || err}` };
      }
      const slow0 = me.slow;
      const poison0 = me.poison;
      const mul0 = me.slowMul;
      const hp0 = me.hp;
      for (let i = 0; i < 12; i++) me.update(0.05, { aimX: me.x, aimY: me.y - 1, moveX: 0, moveY: 0, dodgeJust: false });
      return {
        ok: slow0 > 0 && poison0 > 0 && mul0 < 1 && me.hp < hp0,
        slow0,
        poison0,
        mul0,
        hp: me.hp,
        hp0,
        dist: Math.hypot(me.x - trap.wx, me.y - trap.wy),
        lastDamageSource: me.lastDamageSource,
      };
    });

    if (!result.ok) {
      console.error('spore-trap-runtime: FAIL', result);
      process.exit(1);
    }
    console.log('spore-trap-runtime: PASS', result);
  } finally {
    await browser.close();
    if (vite) try { process.kill(-vite.pid, 'SIGTERM'); } catch (_) { /* ignore */ }
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});