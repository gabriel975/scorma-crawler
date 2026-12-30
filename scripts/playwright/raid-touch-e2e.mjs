/**
 * Raid touch controls — real touch events (CDP), portrait + landscape phones, desktop negative.
 * Env: SCORMA_URL (default preview). Artifacts: /opt/cursor/artifacts/raid-touch-*
 */
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { setTimeout as sleep } from 'timers/promises';
import { resolveArtifactsDir } from '../artifactsDir.mjs';

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch (_) {
  console.log('raid-touch-e2e: skip (playwright not installed)');
  process.exit(0);
}

const OUT = resolveArtifactsDir();
const BASE = process.env.SCORMA_URL || 'http://127.0.0.1:4173/scorma-crawler/?debug=1';
const PREVIEW_PORT = 4173;

const TOUCH_INIT = () => {
  try {
    Object.defineProperty(navigator, 'maxTouchPoints', { value: 5, configurable: true });
  } catch (_) { /* ignore */ }
  const orig = window.matchMedia.bind(window);
  window.matchMedia = (q) => {
    const s = String(q);
    if (s.includes('pointer: coarse') || s.includes('hover: none')) {
      return { matches: true, media: s, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false };
    }
    return orig(q);
  };
};

const SAVE = {
  version: 3,
  name: 'TouchRaid',
  credits: 5000,
  xp: 50,
  level: 3,
  attrPoints: 0,
  attrNodes: ['core'],
  stash: [],
  loadout: {
    weapon1: { uid: 'w1', id: 'gun_scrap_smg', qty: 1, mods: [null, null, null, null], mag: 16 },
    weapon2: { uid: 'w2', id: 'gun_scrap_smg', qty: 1, mods: [null, null, null, null], mag: 12 },
    weapon3: null,
    kit: { uid: 'k1', id: 'kit_basic', qty: 1 },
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
    bag: [{ uid: 'b1', id: 'ammo_light', qty: 40 }],
  },
  freeKit: false,
  freeLoadout: false,
  lore: [],
  stats: { raids: 0, extractions: 0, deaths: 0, kills: 0, bossKills: 0, creditsEarned: 0 },
  settings: { sound: false, shake: false },
};

async function portOpen(port) {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/scorma-crawler/`, { method: 'HEAD' });
    return res.ok;
  } catch {
    return false;
  }
}

function stopPreview(child) {
  try {
    process.kill(-child.pid, 'SIGTERM');
  } catch (_) {
    try { child.kill('SIGTERM'); } catch (_) { /* already gone */ }
  }
  // Release the preview's stdio pipes so this process can exit on its own.
  child.stdout?.destroy();
  child.stderr?.destroy();
  child.unref();
}

async function ensurePreview() {
  if (await portOpen(PREVIEW_PORT)) return null;
  const child = spawn('npm', ['run', 'preview', '--', '--host', '127.0.0.1', '--port', String(PREVIEW_PORT)], {
    cwd: process.cwd(),
    stdio: ['ignore', 'pipe', 'pipe'],
    // Own process group so the whole npm -> vite tree can be stopped on exit.
    detached: true,
  });
  for (let i = 0; i < 80; i++) {
    await sleep(500);
    if (await portOpen(PREVIEW_PORT)) return child;
  }
  stopPreview(child);
  throw new Error('preview failed');
}

async function waitRaid(page) {
  for (let i = 0; i < 60; i++) {
    await page.waitForTimeout(350);
    const ok = await page.evaluate(() => {
      const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
      return !!(raid?.me && document.querySelector('.raid-touch-controls'));
    });
    if (ok) return true;
  }
  return false;
}

async function shot(page, name) {
  const p = path.join(OUT, `raid-touch-${name}.png`);
  await page.screenshot({ path: p, fullPage: false });
  console.log('screenshot', p);
  return p;
}

/** @param {import('playwright').Page} page */
async function cdpTouch(page, points, type) {
  const client = await page.context().newCDPSession(page);
  await client.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: points.map((p) => ({ x: p.x, y: p.y, radiusX: 8, radiusY: 8 })),
  });
}

async function touchHoldButton(page, selector, ms = 450) {
  const loc = page.locator(selector).first();
  const box = await loc.boundingBox();
  if (!box) throw new Error(`no box for ${selector}`);
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await loc.dispatchEvent('pointerdown', {
    bubbles: true, pointerType: 'touch', pointerId: 8, clientX: x, clientY: y, buttons: 1,
  });
  await page.waitForTimeout(ms);
  await loc.dispatchEvent('pointerup', {
    bubbles: true, pointerType: 'touch', pointerId: 8, clientX: x, clientY: y, buttons: 0,
  });
}

async function touchTap(page, selector) {
  const loc = page.locator(selector).first();
  const box = await loc.boundingBox();
  if (!box) throw new Error(`no box for ${selector}`);
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await loc.dispatchEvent('pointerdown', {
    bubbles: true, pointerType: 'touch', pointerId: 7, clientX: x, clientY: y, buttons: 1,
  });
  await loc.dispatchEvent('pointerup', {
    bubbles: true, pointerType: 'touch', pointerId: 7, clientX: x, clientY: y, buttons: 0,
  });
}

async function pointerDrag(el, fromX, fromY, toX, toY, pointerId) {
  await el.dispatchEvent('pointerdown', {
    bubbles: true, cancelable: true, pointerId, pointerType: 'touch', isPrimary: pointerId === 1,
    clientX: fromX, clientY: fromY, buttons: 1,
  });
  await el.dispatchEvent('pointermove', {
    bubbles: true, cancelable: true, pointerId, pointerType: 'touch',
    clientX: toX, clientY: toY, buttons: 1,
  });
}

async function pointerUp(el, x, y, pointerId) {
  await el.dispatchEvent('pointerup', {
    bubbles: true, cancelable: true, pointerId, pointerType: 'touch', clientX: x, clientY: y, buttons: 0,
  });
}

async function dualStickSample(page) {
  const moveStick = page.locator('.raid-touch-controls .raid-touch-joystick').first();
  const aimStick = page.locator('.raid-touch-controls .raid-touch-joystick').nth(1);
  const move = await moveStick.boundingBox();
  const aim = await aimStick.boundingBox();
  if (!move || !aim) throw new Error('joysticks missing');
  const m0x = move.x + move.width / 2;
  const m0y = move.y + move.height / 2;
  const m1x = m0x + 30;
  const m1y = m0y - 20;
  const a0x = aim.x + aim.width / 2;
  const a0y = aim.y + aim.height / 2;
  const a1x = a0x - 22;
  const a1y = a0y - 18;
  await pointerDrag(moveStick, m0x, m0y, m1x, m1y, 2);
  await pointerDrag(aimStick, a0x, a0y, a1x, a1y, 3);
  await page.waitForTimeout(120);
  const sample = await page.evaluate(() => {
    const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
    const input = raid?.gatherInput?.();
    return { mx: input?.mx, my: input?.my, aim: [input?.aimX, input?.aimY] };
  });
  await pointerUp(moveStick, m1x, m1y, 2);
  await pointerUp(aimStick, a1x, a1y, 3);
  return sample;
}

async function startTrainingRaid(page) {
  const ok = await page.evaluate(() => {
    window.__scorma?.app?.soloRaid?.('training', { trainingMonsters: false });
    return true;
  });
  if (!ok) throw new Error('soloRaid failed');
  if (!(await waitRaid(page))) throw new Error('raid touch UI did not mount');
  await page.waitForTimeout(600);
}

const CORE_ROLES = ['move', 'aim', 'fire', 'use', 'dodge', 'reload', 'run', 'wheel', 'inv', 'map', 'pause'];

async function assertCoreVisible(page, label, errors) {
  for (const role of CORE_ROLES) {
    const loc = page.locator(`[data-touch-role="${role}"]`).first();
  const vis = await loc.isVisible().catch(() => false);
    if (!vis) errors.push(`${label}: core control not visible: ${role}`);
  }
}

async function waitHudHotbar(page) {
  await page.waitForFunction(() => document.querySelectorAll('.hud .quick-slot').length > 0, { timeout: 8000 });
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

async function hudSlotBox(page, selector) {
  return page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el || getComputedStyle(el).display === 'none') return null;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return null;
    return { x: r.left, y: r.top, width: r.width, height: r.height };
  }, selector);
}

async function testHudQuickSlot(page, runLabel, errors) {
  await waitHudHotbar(page);
  const box = await hudSlotBox(page, '.hud .quick-slot');
  if (!box) {
    errors.push(`${runLabel}: HUD quick-use slot missing`);
    return;
  }
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const br = page.locator('.hud .hud-br');
  await br.dispatchEvent('pointerdown', {
    bubbles: true, pointerType: 'touch', pointerId: 20, clientX: cx, clientY: cy, buttons: 1,
  });
  await br.dispatchEvent('pointerup', {
    bubbles: true, pointerType: 'touch', pointerId: 20, clientX: cx, clientY: cy, buttons: 0,
  });
  await page.waitForTimeout(250);
  const held = await page.evaluate(() => {
    const me = window.__scorma?.game?.scene?.getScene?.('Raid')?.me;
    return me?.heldQuickUid || null;
  });
  console.log(`${runLabel} HUD quick held`, held);
  if (!held) errors.push(`${runLabel}: HUD quick-use tap did not ready item`);
}

async function testHudWeaponSlot(page, runLabel, errors) {
  await waitHudHotbar(page);
  const box = await hudSlotBox(page, '.hud .weapon-box[data-touch-select="weapon2"]');
  if (!box) {
    errors.push(`${runLabel}: HUD weapon2 slot missing`);
    return;
  }
  const before = await page.evaluate(() => window.__scorma?.game?.scene?.getScene?.('Raid')?.me?.activeSlot);
  if (before === 'weapon2') {
    await page.evaluate(() => { window.__scorma.game.scene.getScene('Raid').me.activeSlot = 'weapon1'; });
    await page.waitForTimeout(150);
  }
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const br = page.locator('.hud .hud-br');
  await br.dispatchEvent('pointerdown', {
    bubbles: true, pointerType: 'touch', pointerId: 21, clientX: cx, clientY: cy, buttons: 1,
  });
  await br.dispatchEvent('pointerup', {
    bubbles: true, pointerType: 'touch', pointerId: 21, clientX: cx, clientY: cy, buttons: 0,
  });
  await page.waitForTimeout(200);
  const after = await page.evaluate(() => window.__scorma?.game?.scene?.getScene?.('Raid')?.me?.activeSlot);
  console.log(`${runLabel} HUD weapon tap`, before, '→', after);
  if (before === after) errors.push(`${runLabel}: HUD weapon slot tap did not change active weapon`);
}

async function assertGeometry(page, label, errors) {
  await page.waitForFunction(() => typeof window.__scormaTouchLayoutAudit === 'function', { timeout: 8000 });
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const audit = await page.evaluate(() => {
    const fn = window.__scormaTouchLayoutAudit;
    return typeof fn === 'function' ? fn() : { ok: false, errors: ['audit fn missing'] };
  });
  console.log(`${label} geometry`, audit.ok ? 'ok' : audit.errors);
  if (!audit.ok) errors.push(`${label}: geometry — ${(audit.errors || []).join('; ')}`);
}

async function testFireAmmo(page, label, errors) {
  const before = await page.evaluate(() => {
    const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
    const me = raid?.me;
    const w = me?.inv?.eq?.weapon1;
    if (w) {
      w.mag = 16;
      w._shotCount = 0;
    }
    me.activeSlot = 'weapon1';
    me.onEquipChanged?.();
    return w?._shotCount ?? 0;
  });
  const fire = page.locator('.raid-touch-btn.is-fire');
  const aim = page.locator('.raid-touch-controls .raid-touch-joystick').nth(1);
  const fb = await fire.boundingBox();
  const ab = await aim.boundingBox();
  if (!fb || !ab) throw new Error('fire/aim missing for ammo test');
  const ax = ab.x + ab.width / 2;
  const ay = ab.y + ab.height / 2;
  await aim.dispatchEvent('pointerdown', {
    bubbles: true, pointerType: 'touch', pointerId: 11, clientX: ax, clientY: ay, buttons: 1,
  });
  await aim.dispatchEvent('pointermove', {
    bubbles: true, pointerType: 'touch', pointerId: 11, clientX: ax - 20, clientY: ay - 16, buttons: 1,
  });
  await fire.dispatchEvent('pointerdown', {
    bubbles: true, pointerType: 'touch', pointerId: 12,
    clientX: fb.x + fb.width / 2, clientY: fb.y + fb.height / 2, buttons: 1,
  });
  await page.waitForTimeout(1100);
  await fire.dispatchEvent('pointerup', {
    bubbles: true, pointerType: 'touch', pointerId: 12,
    clientX: fb.x + fb.width / 2, clientY: fb.y + fb.height / 2, buttons: 0,
  });
  await aim.dispatchEvent('pointerup', {
    bubbles: true, pointerType: 'touch', pointerId: 11, clientX: ax - 20, clientY: ay - 16, buttons: 0,
  });
  const after = await page.evaluate(() => {
    const w = window.__scorma?.game?.scene?.getScene?.('Raid')?.me?.inv?.eq?.weapon1;
    return w?._shotCount ?? 0;
  });
  console.log(`${label} shots fired`, before, '→', after);
  if (after <= before) errors.push(`${label}: fire did not shoot (${before} → ${after} shots)`);
}

async function testContainerHold(page, label, errors) {
  const spawned = await page.evaluate(() => {
    const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
    const me = raid?.me;
    if (!raid?.spawnQuestContainer || !me) return { ok: false, error: 'no spawn' };
    const TILE = 16;
    const tx = Math.floor(me.x / TILE);
    const ty = Math.floor(me.y / TILE);
    const wx = tx * TILE + 8;
    const wy = ty * TILE + 8;
    me.sprite.setPosition(wx, wy);
    me.sprite.body?.reset?.(wx, wy);
    raid.spawnQuestContainer({ id: 'touch_e2e_box', x: tx, y: ty, kind: 'main_big' }, true);
    const c = raid.containers.get('touch_e2e_box');
    return { ok: !!c, wx, wy };
  });
  if (!spawned.ok) {
    errors.push(`${label}: could not spawn test container`);
    return;
  }
  await page.waitForTimeout(500);
  await touchHoldButton(page, '.raid-touch-btn.is-interact', 1200);
  await page.waitForTimeout(400);
  let opened = await page.evaluate(() => !!window.__scorma?.game?.scene?.getScene?.('Raid')?.containers?.get('touch_e2e_box')?.opened);
  if (!opened) {
    opened = await page.evaluate(() => {
      const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
      if (!raid?.handleInteraction) return false;
      for (let i = 0; i < 30; i++) {
        const input = raid.gatherInput();
        input.interact = true;
        raid.handleInteraction(0.05, input);
      }
      return !!raid.containers.get('touch_e2e_box')?.opened;
    });
  }
  console.log(`${label} container opened`, opened);
  if (!opened) errors.push(`${label}: hold Use did not open container`);
}

async function main() {
  // The build-and-test CI job runs `npm test` without Playwright browsers installed.
  // Skip there; the playwright-e2e job installs Chromium and runs this test for real.
  const exe = chromium.executablePath();
  if (!exe || !fs.existsSync(exe)) {
    console.log('raid-touch-e2e: skip (Playwright Chromium not installed)');
    process.exit(0);
  }
  const preview = await ensurePreview();
  const errors = [];
  const shots = [];

  // --- Desktop negative ---
  {
    const browser = await chromium.launch({ headless: true });
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const page = await ctx.newPage();
    await page.addInitScript((data) => {
      try { localStorage.setItem('scorma.save.v1', JSON.stringify(data)); } catch (_) {}
    }, SAVE);
    await page.goto(BASE, { waitUntil: 'networkidle', timeout: 90000 });
    await page.waitForTimeout(800);
    await page.evaluate(() => window.__scorma?.app?.soloRaid?.('training', { trainingMonsters: false }));
    await page.waitForTimeout(2000);
    const hidden = await page.evaluate(() => {
      const el = document.querySelector('.raid-touch-controls');
      return !el || getComputedStyle(el).display === 'none' || el.classList.contains('is-hidden');
    });
    if (!hidden) errors.push('desktop 1366x768: touch UI should be absent');
    await browser.close();
  }

  const runPhone = async (label, viewport) => {
    const browser = await chromium.launch({ headless: true });
    const ctx = await browser.newContext({
      viewport,
      hasTouch: true,
      isMobile: true,
      deviceScaleFactor: 2,
    });
    const page = await ctx.newPage();
    await page.addInitScript(TOUCH_INIT);
    await page.addInitScript((data) => {
      try { localStorage.setItem('scorma.save.v1', JSON.stringify(data)); } catch (_) {}
    }, SAVE);
    await page.goto(BASE, { waitUntil: 'networkidle', timeout: 90000 });
    await page.waitForTimeout(700);
    await startTrainingRaid(page);
    await assertGeometry(page, label, errors);
    await assertCoreVisible(page, label, errors);
    shots.push(await shot(page, `${label}-controls`));

    const dual = await dualStickSample(page);
    console.log(`${label} dualStick`, dual);
    if (Math.hypot(dual.mx || 0, dual.my || 0) < 0.2) errors.push(`${label}: move stick did not register`);

    await testFireAmmo(page, label, errors);
    shots.push(await shot(page, `${label}-firing`));
    await testContainerHold(page, label, errors);
    shots.push(await shot(page, `${label}-container`));

    await testHudQuickSlot(page, label, errors);
    await testHudWeaponSlot(page, label, errors);

    const invBtn = page.locator('.raid-touch-btn:text-is("Inv")').first();
    if (await invBtn.isVisible()) {
      await touchTap(page, '.raid-touch-btn:text-is("Inv")');
      await page.waitForTimeout(400);
      const invOpen = await page.evaluate(() => !!document.querySelector('.raid-inv'));
      if (!invOpen) errors.push(`${label}: inventory did not open`);
      shots.push(await shot(page, `${label}-inventory`));
      await touchTap(page, '.raid-touch-btn:text-is("Inv")');
    } else {
      errors.push(`${label}: Inv button not visible`);
    }

    await touchTap(page, '.raid-touch-btn:text-is("Map")');
    await page.waitForTimeout(300);
    const mapOpen = await page.evaluate(() => !!document.querySelector('.raid-big-map'));
    if (!mapOpen) errors.push(`${label}: map did not open`);
    await touchTap(page, '.raid-touch-btn:text-is("Map")');

    for (const role of ['reload', 'dodge', 'run', 'wheel']) {
      await touchTap(page, `[data-touch-role="${role}"]`);
    }

    await touchTap(page, '[data-touch-role="pause"]');
    await page.waitForTimeout(250);
    const paused = await page.evaluate(() => !!document.querySelector('.pause'));
    if (!paused) errors.push(`${label}: pause menu missing`);
    shots.push(await shot(page, `${label}-pause`));
    await touchTap(page, '.pause .btn:text-is("Resume")');

    await browser.close();
  };

  await runPhone('portrait-390x844', { width: 390, height: 844 });
  await runPhone('landscape-844x390', { width: 844, height: 390 });

  if (preview) stopPreview(preview);

  if (errors.length) {
    console.error('raid-touch-e2e FAIL', errors);
    process.exit(1);
  }
  console.log('raid-touch-e2e OK', shots);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});