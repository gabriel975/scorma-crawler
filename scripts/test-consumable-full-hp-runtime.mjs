/**
 * Playwright: bandage/medkit refuse at full HP; bandage still applies when hurt.
 */
import './stub-location.mjs';
import { spawn } from 'child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SAVE_KEY } from '../src/config.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.SCORMA_PORT || 4174);
const BASE = `http://127.0.0.1:${PORT}/scorma-crawler/`;

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch {
  console.log('test-consumable-full-hp-runtime: skip (playwright not installed)');
  process.exit(0);
}

async function waitServer(url, ms = 90000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    try {
      const r = await fetch(url, { redirect: 'manual' });
      if (r.ok || r.status === 304) return;
    } catch {
      /* retry */
    }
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
      cwd: ROOT,
      stdio: 'ignore',
      detached: true,
    });
    await waitServer(BASE);
    return child;
  }
}

const preview = await ensurePreview();
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });

await page.goto(`${BASE}?debug=1`, { waitUntil: 'load', timeout: 120000 });
await page.evaluate(({ key }) => {
  localStorage.setItem(key, JSON.stringify({
    version: 6,
    name: 'ConsumableHp',
    nameSet: true,
    credits: 500,
    raidTiers: { foundry: 2 },
    stash: [],
    loadout: {
      kit: { uid: 'k1', id: 'kit_basic', qty: 1 },
      quick1: { uid: 'b1', id: 'c_bandage', qty: 2 },
      quick2: { uid: 'm1', id: 'c_medkit', qty: 1 },
      bag: [],
    },
    settings: { sound: false, shake: false, lowFx: true },
    selectedMap: 'foundry',
  }));
}, { key: SAVE_KEY });
await page.reload({ waitUntil: 'load' });
await page.waitForFunction(() => !!window.__scorma?.app?.soloRaid, { timeout: 45000 });
await page.evaluate(() => {
  window.__scorma.app.soloRaid('foundry', { freeKit: false });
});
await page.waitForFunction(() => window.__scorma?.game?.scene?.getScene?.('Raid')?.me, { timeout: 45000 });

const fullHp = await page.evaluate(() => {
  const raid = window.__scorma.game.scene.getScene('Raid');
  const me = raid.me;
  me.hp = me.stats.hp;
  const bandage = me.inv.eq.quick1;
  const medkit = me.inv.eq.quick2;
  const deny = [];
  me.scene = raid;
  raid.training = true;
  const bQty0 = bandage.qty;
  const mQty0 = medkit.qty;
  const hp0 = me.hp;
  const bandOk = me.useConsumable(bandage);
  const medOk = me.useConsumable(medkit);
  deny.push({
    bandOk,
    medOk,
    bQty: bandage.qty,
    mQty: medkit.qty,
    hp: me.hp,
    bQty0,
    mQty0,
    hp0,
  });
  return deny[0];
});

if (fullHp.bandOk || fullHp.medOk) {
  console.error('expected both heals refused at full HP', fullHp);
  process.exit(1);
}
if (fullHp.bQty !== fullHp.bQty0 || fullHp.mQty !== fullHp.mQty0) {
  console.error('expected consumable stacks unchanged at full HP', fullHp);
  process.exit(1);
}
if (fullHp.hp !== fullHp.hp0) {
  console.error('HP should not change at full HP', fullHp);
  process.exit(1);
}

const hurtUse = await page.evaluate(() => {
  const raid = window.__scorma.game.scene.getScene('Raid');
  const me = raid.me;
  raid.training = false;
  me.hp = Math.max(1, me.stats.hp - 40);
  const bandage = me.inv.eq.quick1;
  const hp0 = me.hp;
  const qty0 = bandage.qty;
  const ok = me.useConsumable(bandage);
  return { ok, hp0, hp: me.hp, qty0, qty: bandage.qty, hot: me.hot, hotRate: me.hotRate };
});

if (!hurtUse.ok) {
  console.error('bandage should succeed when hurt', hurtUse);
  process.exit(1);
}
if (hurtUse.qty !== hurtUse.qty0 - 1) {
  console.error('bandage stack should decrement when hurt', hurtUse);
  process.exit(1);
}
if (!(hurtUse.hot > 0 && hurtUse.hotRate > 0)) {
  console.error('bandage should start HoT when hurt', hurtUse);
  process.exit(1);
}

console.log('test-consumable-full-hp-runtime ok');

await browser.close();
if (preview?.pid) process.kill(-preview.pid, 'SIGTERM');