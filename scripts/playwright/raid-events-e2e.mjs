/**
 * Raid random events — gameplay, layout screenshots, merchant UI matrix.
 * Run: npm run build && node scripts/playwright/raid-events-e2e.mjs
 */
import '../stub-location.mjs';
import { spawn, execSync } from 'child_process';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SAVE_KEY } from '../../src/config.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = Number(process.env.SCORMA_PORT || 4173);
const BASE = `http://127.0.0.1:${PORT}/scorma-crawler/`;
const ARTIFACTS = process.env.SCORMA_RAID_EVENT_ARTIFACTS || '/opt/cursor/artifacts';

const EVENT_DURATION_SEC = 150;
const EVENT_START_SEC = 45;

const VIEWPORTS = {
  desktop: { width: 1280, height: 720 },
  phone: { width: 390, height: 844 },
  phoneLandscape: { width: 844, height: 390 },
  tablet: { width: 1024, height: 600 },
  laptop: { width: 1366, height: 768 },
};

const MERCHANT_PANEL_VIEWPORTS = [
  ['390x844', VIEWPORTS.phone, true],
  ['844x390', VIEWPORTS.phoneLandscape, true],
  ['1024x600', VIEWPORTS.tablet, false],
  ['1280x720', VIEWPORTS.desktop, false],
  ['1366x768', VIEWPORTS.laptop, false],
];

function expectedCommit() {
  try {
    return execSync('git rev-parse --short HEAD', { cwd: ROOT, encoding: 'utf8' }).trim();
  } catch {
    return '';
  }
}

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

async function seedRaid(page, { map = 'foundry' } = {}) {
  await page.goto(`${BASE}?debug=1`, { waitUntil: 'load', timeout: 120000 });
  await page.evaluate(({ key, map }) => {
    localStorage.setItem(key, JSON.stringify({
      version: 6,
      name: 'RaidEventsE2E',
      nameSet: true,
      credits: 500,
      raidTiers: { foundry: 2, conservatory: 2, catacombs: 2, observatory: 2 },
      styleTokens: 0,
      stash: [],
      loadout: {
        bag: [{ uid: 'b1', id: 'c_bandage', qty: 2 }],
        primary: { uid: 'w1', id: 'gun_scrap_smg', qty: 1, mag: 16, mods: [null, null, null, null] },
        secondary: null,
        melee: null,
        kit: { uid: 'k1', id: 'kit_basic', qty: 1 },
      },
      settings: { sound: false, shake: false, lowFx: true },
      selectedMap: map,
    }));
  }, { key: SAVE_KEY, map });
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__scorma?.app?.soloRaid, { timeout: 45000 });
  const startErr = [];
  page.once('pageerror', (e) => startErr.push(String(e?.message || e)));
  await page.evaluate(({ map }) => {
    window.__scorma.app.soloRaid(map, { freeKit: true, tier: 'standard' });
  }, { map });
  try {
    await page.waitForFunction(() => window.__scorma?.game?.scene?.getScene?.('Raid')?.me, { timeout: 45000 });
  } catch (e) {
    if (startErr.length) throw new Error(startErr[0]);
    throw e;
  }
}

async function assertVersionBadge(page, commit, errors) {
  if (!commit) return;
  const badge = await page.evaluate(() => document.getElementById('version-badge')?.textContent || '');
  if (!badge.includes(commit)) errors.push(`version badge missing commit ${commit} (got "${badge}")`);
}

async function pinRaidEventClock(page) {
  await page.evaluate(() => {
    const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
    const ev = raid?.raidEvent;
    if (!raid || !ev || ev.phase !== 'active') return;
    raid.time_ = Math.min(Math.max(raid.time_, ev.startSec), ev.endSec - 25);
  });
}

async function placePlayerNearRaidEvent(page, maxDist = 30) {
  const placed = await page.evaluate((maxD) => {
    const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
    const ev = raid?.raidEvent;
    const TILE = 16;
    if (!raid?.passable || !ev?.wx) return false;
    const etx = Math.floor(ev.wx / TILE);
    const ety = Math.floor(ev.wy / TILE);
    const tryWarp = (tx, ty) => {
      if (!raid.passable(tx, ty)) return false;
      const wx = tx * TILE + 8;
      const wy = ty * TILE + 8;
      if (Math.hypot(wx - ev.wx, wy - ev.wy) > maxD) return false;
      if (typeof raid.debugWarp === 'function') raid.debugWarp(tx, ty);
      else {
        raid.me.sprite.setPosition(wx, wy);
        raid.me.sprite.body?.reset?.(wx, wy);
        raid.me.sprite._wallPrevX = wx;
        raid.me.sprite._wallPrevY = wy;
      }
      raid.los = () => true;
      return true;
    };
    for (let r = 0; r <= 5; r++) {
      for (let dx = -r; dx <= r; dx++) {
        for (let dy = -r; dy <= r; dy++) {
          if (r > 0 && Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
          if (tryWarp(etx + dx, ety + dy)) return true;
        }
      }
    }
    return false;
  }, maxDist);
  if (!placed) throw new Error('no passable tile in range of raid event');
  await page.waitForFunction((maxD) => {
    const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
    const ev = raid?.raidEvent;
    if (!raid?.me || !ev) return false;
    const d = Math.hypot(raid.me.x - ev.wx, raid.me.y - ev.wy);
    return d <= maxD + 0.5;
  }, maxDist, { timeout: 8000 });
}

async function waitForMerchantOpen(page, minSlots = 2, timeout = 12000) {
  await page.waitForFunction((min) => {
    const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
    const ev = raid?.raidEvent;
    const root = document.querySelector('.raid-event-merchant');
    if (!root || !ev || ev.phase !== 'active') return false;
    const dist = Math.hypot(raid.me.x - ev.wx, raid.me.y - ev.wy);
    if (dist > 52) return false;
    const slots = root.querySelectorAll('.rem-bag .slot').length;
    return slots >= min;
  }, minSlots, { timeout });
}

async function waitForRaidEventTouch(page, label, timeout = 12000) {
  await placePlayerNearRaidEvent(page, 30);
  await page.waitForFunction((want) => {
    const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
    raid.los = () => true;
    for (let i = 0; i < 6; i++) {
      raid.handleInteraction(0.016, {
        interact: false, interactJust: false, raidEventTouch: null, uiBlock: false,
      });
    }
    raid.hud?.scheduleRaidLayout?.();
    const touch = document.querySelector('.raid-event-touch-inline.is-active');
    const txt = document.querySelector('.raid-event-touch-btn')?.textContent || '';
    return !!touch && new RegExp(want, 'i').test(txt);
  }, label, { timeout });
}

/**
 * Mount active event via game paths only (no duplicate HUD toasts).
 */
async function mountActiveEvent(page, { type, coop }) {
  await page.waitForFunction(
    () => !!window.__scorma?.game?.scene?.getScene?.('Raid')?.me?.sprite,
    { timeout: 20000 },
  );
  await page.evaluate(({ type, coop, EVENT_START_SEC, EVENT_DURATION_SEC }) => {
    const raid = window.__scorma.game.scene.getScene('Raid');
    const TILE = 16;
    raid.solo = !coop;
    raid.remote.clear();
    if (coop) {
      raid.remote.set('mate1', {
        name: 'Mate', team: 1, dead: false, hp: 88, hpMax: 100, x: raid.me.x + 48, y: raid.me.y,
      });
      raid.remote.set('mate2', {
        name: 'Mate2', team: 1, dead: false, hp: 72, hpMax: 100, x: raid.me.x + 72, y: raid.me.y + 12,
      });
    }
    const ptx = Math.floor(raid.me.x / TILE);
    const pty = Math.floor(raid.me.y / TILE);
    let tx = ptx + 3;
    let ty = pty;
    for (let r = 2; r <= 14; r++) {
      let found = false;
      for (let dx = -r; dx <= r && !found; dx++) {
        for (let dy = -r; dy <= r; dy++) {
          const ttx = ptx + dx;
          const tty = pty + dy;
          if (raid.passable?.(ttx, tty)) {
            tx = ttx;
            ty = tty;
            found = true;
            break;
          }
        }
      }
      if (found) break;
    }
    const ev = {
      id: 'e2e_ev',
      type,
      tx,
      ty,
      wx: tx * TILE + 8,
      wy: ty * TILE + 8,
      roomName: 'Relay Gallery',
      startSec: EVENT_START_SEC,
      endSec: EVENT_START_SEC + EVENT_DURATION_SEC,
      warnSec: EVENT_START_SEC + EVENT_DURATION_SEC - 30,
      phase: 'active',
      announced: false,
      opened: false,
      offers: type === 'traveling_merchant' ? [
        { offerId: 'o0', group: 'weapon', itemId: 'mat_scrap', qty: 1 },
        { offerId: 'o1', group: 'armor', itemId: 'mat_scrap', qty: 6 },
        { offerId: 'o2', group: 'material', itemId: 'mat_prec_parts', qty: 2 },
      ] : [],
      bundles: {},
      trades: {},
      playerUsed: {},
    };
    raid._raidEventRngLabel = 'e2e|raid-events';
    raid._raidEventSeenWarningIds = raid._raidEventSeenWarningIds || new Set();
    raid._raidEventSeenAnnouncementIds = raid._raidEventSeenAnnouncementIds || new Set();
    raid._raidEventSeenWarningIds.delete('e2e_ev');
    raid._raidEventSeenAnnouncementIds.delete('e2e_ev');
    raid.isAuthority = true;
    raid.solo = !coop;
    raid.quest = null;
    raid.time_ = EVENT_START_SEC;
    raid.raidEventSprite?.destroy?.();
    raid.raidEventSprite = null;
    raid.raidEventRing?.destroy?.();
    raid.raidEventRing = null;
    if (typeof raid.applyRaidEventSnap === 'function') {
      raid.applyRaidEventSnap(ev);
    } else {
      raid.raidEvent = ev;
      raid.spawnRaidEventVisuals?.();
    }
    raid.syncRaidEventHud?.();
    raid.updateRaidEvents(0);
    if (!raid.me?.sprite) throw new Error('raid player sprite not ready');
    raid.los = () => true;
    raid.cameras?.main?.centerOn?.(ev.wx, ev.wy);
  }, { type, coop, EVENT_START_SEC, EVENT_DURATION_SEC });
  await page.waitForTimeout(200);
  await placePlayerNearRaidEvent(page, 30);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

async function syncNearEventPrompt(page) {
  await page.evaluate(() => {
    const raid = window.__scorma.game.scene.getScene('Raid');
    raid.los = () => true;
    for (let i = 0; i < 10; i++) {
      raid.handleInteraction(0.016, {
        interact: false,
        interactJust: false,
        raidEventTouch: null,
        uiBlock: false,
      });
    }
    window.__scorma?.game?.scene?.getScene?.('Raid')?.hud?.scheduleRaidLayout?.();
  });
  await page.waitForTimeout(280);
}

async function assertRaidEventAnnouncement(page, errors, label, { waitHide = true } = {}) {
  try {
    await page.waitForFunction(() => {
      const el = document.querySelector('.raid-event-banner');
      if (!el) return false;
      const st = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      const text = (el.textContent || '').trim();
      if (st.display === 'none' || rect.height < 4 || rect.width < 40) return false;
      if (rect.bottom < 0 || rect.top > innerHeight) return false;
      return text.length >= 10 && /supply drop|traveling merchant/i.test(text);
    }, { timeout: 6000 });
  } catch {
    errors.push(`${label}: raid-event banner not visible with readable text`);
  }
  const r = await page.evaluate(() => {
    const raid = window.__scorma.game.scene.getScene('Raid');
    const toastCount = [...document.querySelectorAll('.msgs .msg')].filter((el) => {
      const t = el.textContent || '';
      return /supply drop|traveling merchant/i.test(t);
    }).length;
    const evId = raid.raidEvent?.id;
    const seenLocal = evId && raid.hasShownRaidEventAnnouncement?.(evId);
    return {
      announced: seenLocal || !!raid.raidEvent?.announced,
      hudLine: raid.hud?.eventEl?.textContent || '',
      toastCount,
    };
  });
  if (!r.announced) errors.push(`${label}: raid event announcement not recorded locally`);
  if (r.toastCount > 0) errors.push(`${label}: event used toast stack (${r.toastCount}) — expected raid-event banner only`);
  const m = r.hudLine.match(/(\d+):(\d{2})\s*$/);
  if (!m) errors.push(`${label}: hud timer missing (${r.hudLine})`);
  else {
    const sec = Number(m[1]) * 60 + Number(m[2]);
    if (sec > EVENT_DURATION_SEC || sec < EVENT_DURATION_SEC - 5) {
      errors.push(`${label}: unrealistic timer ${m[0]} (want ~2:30)`);
    }
  }
  if (waitHide) await waitRaidEventBannerHidden(page, errors, label);
}

async function waitRaidEventBannerHidden(page, errors, label) {
  try {
    await page.waitForFunction(() => {
      const el = document.querySelector('.raid-event-banner');
      if (!el) return true;
      const st = getComputedStyle(el);
      return st.display === 'none' || el.getBoundingClientRect().height < 2;
    }, { timeout: 4500 });
  } catch {
    errors.push(`${label}: raid-event banner did not hide after announcement`);
  }
}

async function assertPhonePromptLayout(page, errors, label) {
  const r = await page.evaluate(() => {
    const row = document.querySelector('.prompt-row');
    const prompt = document.querySelector('.prompt-row .prompt');
    const touch = document.querySelector('.raid-event-touch-inline.is-active');
    const btn = document.querySelector('.raid-event-touch-btn');
    const pr = prompt?.getBoundingClientRect();
    const br = btn?.getBoundingClientRect();
    const vitals = document.querySelector('.hud-bl');
    const vr = vitals?.getBoundingClientRect();
    const promptText = prompt?.textContent || '';
    const landscape = innerWidth > innerHeight;
    const overlap = pr && vr && !landscape ? pr.bottom > vr.top - 4 : false;
    const touchOnScreen = touch && br ? br.right <= innerWidth + 1 && br.left >= -1 : !touch;
    const beside = pr && br ? Math.abs(br.left - pr.right) < 24 : false;
    return {
      rowVisible: row && getComputedStyle(row).display !== 'none',
      touchVisible: !!touch,
      promptText,
      hasE: /Press\s*<b>|Hold\s*<b>|Press E|Hold E/i.test(promptText),
      overlap,
      touchOnScreen,
      beside,
    };
  });
  if (r.hasE) errors.push(`${label}: phone prompt mentions E key`);
  if (r.overlap) errors.push(`${label}: prompt overlaps vitals/quick row`);
  if (!r.touchOnScreen) errors.push(`${label}: touch button off-screen`);
  if (r.touchVisible && !r.beside) errors.push(`${label}: touch button not beside prompt row`);
}

async function bagSummary(page) {
  return page.evaluate(() => {
    const inv = window.__scorma.game.scene.getScene('Raid').me.inv;
    const parts = [];
    for (const s of ['weapon1', 'weapon2', 'weapon3']) {
      if (inv.eq?.[s]) parts.push(`${inv.eq[s].id}:${inv.eq[s].qty}`);
    }
    for (const s of inv.bag || []) {
      if (s) parts.push(`${s.id}:${s.qty}`);
    }
    return parts.sort().join(',');
  });
}

async function holdInteract(page, sec = 1.8) {
  await page.evaluate((holdSec) => {
    const raid = window.__scorma.game.scene.getScene('Raid');
    raid.los = () => true;
    const steps = Math.ceil(holdSec / 0.05);
    for (let i = 0; i < steps; i++) {
      raid.handleInteraction(0.05, {
        interact: true,
        interactJust: i === 0,
        raidEventTouch: null,
        uiBlock: false,
      });
    }
    const near = (x, y, r) => Math.hypot(x - raid.me.x, y - raid.me.y) < r;
    const ep = raid.raidEventPrompt?.(near);
    if (ep?.action) ep.action();
  }, sec);
  await page.waitForTimeout(200);
}

async function openMerchantWithStock(page) {
  await pinRaidEventClock(page);
  await placePlayerNearRaidEvent(page, 30);
  await page.evaluate(() => {
    const raid = window.__scorma.game.scene.getScene('Raid');
    raid.closeRaidEventMerchant?.();
    const inv = raid.me.inv;
    inv.ensureBagSlots();
    inv.bag[0] = { uid: 'scrap', id: 'mat_scrap', qty: 200, loaner: false };
    inv.bag[1] = { uid: 'band1', id: 'c_bandage', qty: 8, loaner: false };
    inv.bag[2] = { uid: 'band2', id: 'c_bandage', qty: 5, loaner: false };
    inv.bag[3] = { uid: 'band3', id: 'c_bandage', qty: 3, loaner: false };
    raid.openLocalRaidMerchant?.();
  });
  await waitForMerchantOpen(page, 2);
}

function assertMerchantLayout(pageResult, label, errors) {
  if (!pageResult.panelOk) errors.push(`${label}: merchant panel clipped`);
  if (!pageResult.confirmOk) errors.push(`${label}: confirm not fully visible`);
  if (pageResult.slotCount < 2) {
    errors.push(`${label}: payment bag too sparse (${pageResult.slotCount} slots, ${pageResult.bagItems} bag items)`);
  }
}

async function runGameplayFlows(browser, errors, commit) {
  const page = await browser.newPage({ viewport: VIEWPORTS.desktop, hasTouch: false });
  try {
    await seedRaid(page, { map: 'foundry' });
    await assertVersionBadge(page, commit, errors);
    await mountActiveEvent(page, { type: 'supply_drop', coop: false });
    await assertRaidEventAnnouncement(page, errors, 'supply mount');
    await syncNearEventPrompt(page);
    await placePlayerNearRaidEvent(page, 30);
    const before = await bagSummary(page);
    await holdInteract(page, 1);
    await page.waitForTimeout(200);
    const after = await bagSummary(page);
    if (after === before) errors.push('supply claim: inventory unchanged after hold E');
    await page.evaluate(() => window.__scorma.game.scene.getScene('Raid').requestSupplyClaim());
    const after2 = await bagSummary(page);
    if (after2 !== after) errors.push('supply claim: second hold changed inventory again');
    const claimed = await page.evaluate(() => {
      const raid = window.__scorma.game.scene.getScene('Raid');
      return !!raid.raidEvent?.playerUsed?.[0]?.supplyClaimed;
    });
    if (!claimed) errors.push('supply claim: playerUsed not marked claimed after ack');
  } catch (e) {
    errors.push(`supply gameplay: ${e?.message || e}`);
  } finally {
    await page.close();
  }

  const pageBag = await browser.newPage({ viewport: VIEWPORTS.desktop });
  try {
    await seedRaid(pageBag, { map: 'foundry' });
    await mountActiveEvent(pageBag, { type: 'supply_drop', coop: false });
    await pageBag.evaluate(() => {
      const raid = window.__scorma.game.scene.getScene('Raid');
      const inv = raid.me.inv;
      inv.ensureBagSlots();
      for (let i = 0; i < inv.slots(); i++) {
        inv.bag[i] = { uid: `fill${i}`, id: 'c_bandage', qty: 1 };
      }
    });
    const before = await bagSummary(pageBag);
    await pageBag.evaluate(() => window.__scorma.game.scene.getScene('Raid').requestSupplyClaim());
    const after = await bagSummary(pageBag);
    if (before !== after) errors.push('full bag: inventory changed despite full bag');
    const stillOpen = await pageBag.evaluate(() => {
      const raid = window.__scorma.game.scene.getScene('Raid');
      return !raid.raidEvent?.playerUsed?.[0]?.supplyClaimed;
    });
    if (!stillOpen) errors.push('full bag: supply marked claimed');
  } catch (e) {
    errors.push(`full bag flow: ${e?.message || e}`);
  } finally {
    await pageBag.close();
  }

  const merch = await browser.newPage({ viewport: VIEWPORTS.desktop });
  try {
    await seedRaid(merch, { map: 'foundry' });
    await mountActiveEvent(merch, { type: 'traveling_merchant', coop: false });
    await openMerchantWithStock(merch);
    const merchantOpen = await merch.evaluate(() => !!document.querySelector('.raid-event-merchant .rem-panel'));
    if (!merchantOpen) errors.push('merchant: panel not open');
    await merch.evaluate(() => {
      const raid = window.__scorma.game.scene.getScene('Raid');
      const ev = raid.raidEvent;
      raid.time_ = Math.min(Math.max(raid.time_, ev.startSec), ev.endSec - 0.05);
      const inv = raid.me.inv;
      inv.bag[4] = { uid: 'lore', id: 'lore_page', qty: 1 };
      raid.closeRaidEventMerchant?.();
      raid.openLocalRaidMerchant?.();
    });
    await waitForMerchantOpen(merch, 2);
    const loreVisible = await merch.evaluate(() => {
      const slots = [...document.querySelectorAll('.rem-bag .slot')];
      return slots.some((el) => (el.title || el.textContent || '').toLowerCase().includes('journal'));
    });
    if (loreVisible) errors.push('merchant: forbidden lore_page shown in payment bag');
    const underpay = await merch.evaluate(() => {
      const btn = [...document.querySelectorAll('.raid-event-merchant .rem-actions button')].find((b) => /confirm/i.test(b.textContent));
      return btn?.disabled;
    });
    if (!underpay) errors.push('merchant: confirm enabled with no payment selected');
    await merch.evaluate(() => {
      const buttons = [...document.querySelectorAll('.raid-event-merchant button')];
      const auto = buttons.find((b) => /auto-fill/i.test(b.textContent || ''));
      auto?.click();
    });
    await merch.waitForTimeout(150);
    const canPay = await merch.evaluate(() => {
      const btn = [...document.querySelectorAll('.raid-event-merchant .rem-actions button')].find((b) => /confirm/i.test(b.textContent));
      return !btn?.disabled;
    });
    if (!canPay) errors.push('merchant: auto-fill did not enable confirm');
  } catch (e) {
    errors.push(`merchant flow: ${e?.message || e}`);
  } finally {
    await merch.close();
  }

  const phone = await browser.newPage({
    viewport: VIEWPORTS.phone,
    hasTouch: true,
    isMobile: true,
  });
  try {
    await seedRaid(phone, { map: 'foundry' });
    await mountActiveEvent(phone, { type: 'supply_drop', coop: false });
    await waitForRaidEventTouch(phone, 'claim');
    await assertPhonePromptLayout(phone, errors, 'phone supply');
    const before = await bagSummary(phone);
    await phone.evaluate(() => {
      const raid = window.__scorma.game.scene.getScene('Raid');
      raid.los = () => true;
      for (let i = 0; i < 24; i++) {
        raid.handleInteraction(0.05, {
          interact: false,
          interactJust: false,
          raidEventTouch: { hold: true, just: i === 0 },
          uiBlock: false,
        });
      }
    });
    await phone.waitForFunction(
      () => window.__scorma?.game?.scene?.getScene?.('Raid')?._raidEventAppliedTx?.size > 0
        || !!window.__scorma?.game?.scene?.getScene?.('Raid')?.raidEvent?.playerUsed?.[0]?.supplyClaimed,
      { timeout: 5000 },
    );
    const after = await bagSummary(phone);
    const phoneClaimed = await phone.evaluate(() => {
      const raid = window.__scorma.game.scene.getScene('Raid');
      return raid._raidEventAppliedTx.size > 0 || !!raid.raidEvent?.playerUsed?.[0]?.supplyClaimed;
    });
    if (after === before && !phoneClaimed) errors.push('phone touch: supply claim inventory unchanged');
  } catch (e) {
    errors.push(`phone touch: ${e?.message || e}`);
  } finally {
    await phone.close();
  }
}

async function runLifecycleFlows(browser, errors) {
  const page = await browser.newPage({ viewport: VIEWPORTS.desktop });
  try {
    await seedRaid(page);
    await mountActiveEvent(page, { type: 'traveling_merchant', coop: false });
    await openMerchantWithStock(page);
    await page.evaluate(() => {
      const raid = window.__scorma.game.scene.getScene('Raid');
      raid.closeRaidEventMerchant?.();
      raid.time_ = raid.raidEvent.endSec + 0.5;
      raid.updateRaidEvents(0);
    });
    await page.waitForTimeout(200);
    const openAfterExpiry = await page.evaluate(() => !!document.querySelector('.raid-event-merchant'));
    if (openAfterExpiry) errors.push('lifecycle: merchant open after event expiry');
    const ended = await page.evaluate(() => window.__scorma.game.scene.getScene('Raid').raidEvent?.phase === 'ended');
    if (!ended) errors.push('lifecycle: event phase not ended after timer');
  } catch (e) {
    errors.push(`lifecycle expiry: ${e?.message || e}`);
  } finally {
    await page.close();
  }

  const deathPage = await browser.newPage({ viewport: VIEWPORTS.desktop });
  try {
    await seedRaid(deathPage);
    await mountActiveEvent(deathPage, { type: 'traveling_merchant', coop: false });
    await openMerchantWithStock(deathPage);
    await deathPage.evaluate(() => {
      window.__scorma.game.scene.getScene('Raid').onLocalDeath('e2e lifecycle');
    });
    await deathPage.waitForFunction(() => !document.querySelector('.raid-event-merchant'), { timeout: 5000 });
    await deathPage.waitForFunction(
      () => !window.__scorma?.game?.scene?.isActive('Raid') || window.__scorma?.game?.scene?.getScene?.('Raid')?.finished,
      { timeout: 8000 },
    );
  } catch (e) {
    errors.push(`lifecycle death: ${e?.message || e}`);
  } finally {
    await deathPage.close();
  }

  const extractPage = await browser.newPage({ viewport: VIEWPORTS.desktop });
  try {
    await seedRaid(extractPage);
    await mountActiveEvent(extractPage, { type: 'traveling_merchant', coop: false });
    await openMerchantWithStock(extractPage);
    await extractPage.evaluate(() => {
      window.__scorma.game.scene.getScene('Raid').extractLocal('e2e lifecycle');
    });
    await extractPage.waitForFunction(() => !document.querySelector('.raid-event-merchant'), { timeout: 3000 });
    await extractPage.waitForFunction(
      () => !window.__scorma?.game?.scene?.isActive('Raid') || window.__scorma?.game?.scene?.getScene?.('Raid')?.finished,
      { timeout: 8000 },
    );
  } catch (e) {
    errors.push(`lifecycle extract: ${e?.message || e}`);
  } finally {
    await extractPage.close();
  }

  const nextRaid = await browser.newPage({ viewport: VIEWPORTS.desktop });
  try {
    await seedRaid(nextRaid);
    await mountActiveEvent(nextRaid, { type: 'traveling_merchant', coop: false });
    await openMerchantWithStock(nextRaid);
    await nextRaid.evaluate(() => window.__scorma.app.stopRaid());
    await nextRaid.waitForFunction(() => !window.__scorma.game.scene.isActive('Raid'), { timeout: 8000 });
    const afterStop = await nextRaid.evaluate(() => ({
      dom: !!document.querySelector('.raid-event-merchant'),
      eventHud: (document.querySelector('.hud-event')?.textContent || '').trim(),
    }));
    if (afterStop.dom) errors.push('lifecycle abandon: merchant DOM after stopRaid');
    await nextRaid.evaluate(() => window.__scorma.app.soloRaid('foundry', { freeKit: true, tier: 'standard' }));
    await nextRaid.waitForFunction(() => !!window.__scorma?.game?.scene?.getScene?.('Raid')?.me, { timeout: 45000 });
    await pinRaidEventClock(nextRaid);
    const clean = await nextRaid.evaluate(() => {
      const raid = window.__scorma.game.scene.getScene('Raid');
      const ev = raid.raidEvent;
      return {
        staleE2eEvent: ev?.id === 'e2e_ev',
        dom: !!document.querySelector('.raid-event-merchant'),
        staleSprite: raid.raidEventSprite && ev?.id === 'e2e_ev',
        lock: raid.me?.inv?.isRaidEventLocked?.() || false,
      };
    });
    if (clean.staleE2eEvent || clean.dom || clean.staleSprite || clean.lock) {
      errors.push(`lifecycle next raid: leftovers ${JSON.stringify(clean)}`);
    }
  } catch (e) {
    errors.push(`lifecycle abandon/next: ${e?.message || e}`);
  } finally {
    await nextRaid.close();
  }

  const tradeLimits = await browser.newPage({ viewport: VIEWPORTS.desktop });
  try {
    await seedRaid(tradeLimits);
    await mountActiveEvent(tradeLimits, { type: 'traveling_merchant', coop: false });
    await pinRaidEventClock(tradeLimits);
    await placePlayerNearRaidEvent(tradeLimits, 30);
    const r = await tradeLimits.evaluate(() => {
      const raid = window.__scorma.game.scene.getScene('Raid');
      const ev = raid.raidEvent;
      raid.time_ = Math.min(Math.max(raid.time_, ev.startSec), ev.endSec - 0.05);
      raid.los = () => true;
      const inv = raid.me.inv;
      inv.ensureBagSlots();
      inv.bag[0] = { uid: 's1', id: 'mat_scrap', qty: 400 };
      const pay = [{ uid: 's1', id: 'mat_scrap', qty: 40 }];
      const offer0 = ev.offers[0].offerId;
      const offer1 = ev.offers[1].offerId;
      raid.hostApproveMerchantTrade({
        from: raid.myId, joinKey: 0, txId: 't_0', eventId: ev.id, offerId: offer0, paymentRows: pay,
      });
      raid.hostApproveMerchantTrade({
        from: raid.myId, joinKey: 0, txId: 't_1', eventId: ev.id, offerId: offer1, paymentRows: pay,
      });
      raid.hostApproveMerchantTrade({
        from: raid.myId, joinKey: 0, txId: 't_2', eventId: ev.id, offerId: offer0, paymentRows: pay,
      });
      raid.hostApproveMerchantTrade({
        from: raid.myId, joinKey: 0, txId: 't_dup', eventId: ev.id, offerId: offer0, paymentRows: pay,
      });
      return {
        trades: ev.playerUsed?.[0]?.trades || 0,
        t0: !!ev.trades?.t_0?.result?.ok,
        t1: !!ev.trades?.t_1?.result?.ok,
        t2ok: !!ev.trades?.t_2?.result?.ok,
        t2reason: ev.trades?.t_2?.result?.reason || ev.trades?.t_2?.result?.ok,
        dupOk: !!ev.trades?.t_dup?.result?.ok,
      };
    });
    if (!r.t0 || !r.t1 || r.trades !== 2) errors.push(`trade limit: expected 2 ok trades got ${JSON.stringify(r)}`);
    if (r.t2ok || r.dupOk) errors.push(`trade limit: third/duplicate trade accepted ${JSON.stringify(r)}`);
  } catch (e) {
    errors.push(`trade limits: ${e?.message || e}`);
  } finally {
    await tradeLimits.close();
  }

  const partial = await browser.newPage({ viewport: VIEWPORTS.desktop });
  try {
    await seedRaid(partial);
    await mountActiveEvent(partial, { type: 'traveling_merchant', coop: false });
    await pinRaidEventClock(partial);
    await placePlayerNearRaidEvent(partial, 30);
    const ok = await partial.evaluate(() => {
      const raid = window.__scorma.game.scene.getScene('Raid');
      const ev = raid.raidEvent;
      raid.time_ = Math.min(Math.max(raid.time_, ev.startSec), ev.endSec - 0.05);
      raid.los = () => true;
      const inv = raid.me.inv;
      inv.ensureBagSlots();
      inv.bag[0] = { uid: 'stack', id: 'mat_scrap', qty: 3 };
      inv.bag[1] = null;
      inv.bag[2] = null;
      inv.bag[3] = null;
      const offer = ev.offers[0];
      const rows = [{ uid: 'stack', id: 'mat_scrap', qty: 2 }];
      raid.hostApproveMerchantTrade({
        from: raid.myId, joinKey: 0, txId: 'part', eventId: ev.id,
        offerId: offer.offerId, paymentRows: rows,
      });
      const left = inv.find('stack')?.item?.qty;
      const applied = raid._raidEventAppliedTx?.has?.('part');
      return left === 2 && applied && !!ev.trades?.part?.result?.ok;
    });
    if (!ok) errors.push('partial stack: expected stack qty 2 after paying 2 of 3 scrap (1 left + 1 reward)');
  } catch (e) {
    errors.push(`partial stack: ${e?.message || e}`);
  } finally {
    await partial.close();
  }
}

async function captureMatrix(browser, errors, commit) {
  const EVENT_TYPES = ['supply_drop', 'traveling_merchant'];
  const modes = [
    ['desktop', VIEWPORTS.desktop, false],
    ['desktop-coop', VIEWPORTS.desktop, true],
    ['phone', VIEWPORTS.phone, false],
    ['phone-landscape', VIEWPORTS.phoneLandscape, false],
    ['phone-coop', VIEWPORTS.phone, true],
  ];

  for (const eventType of EVENT_TYPES) {
    for (const [tag, viewport, coop] of modes) {
      const isPhone = tag.startsWith('phone');
      const page = await browser.newPage({
        viewport,
        hasTouch: isPhone,
        isMobile: isPhone && !tag.includes('landscape'),
      });
      try {
        await seedRaid(page, { map: 'foundry' });
        if (tag === 'desktop' && eventType === 'supply_drop') await assertVersionBadge(page, commit, errors);
        await mountActiveEvent(page, { type: eventType, coop });
        await pinRaidEventClock(page);
        const checkBanner = !coop && (tag === 'desktop' || tag === 'phone' || tag === 'phone-landscape');
        await assertRaidEventAnnouncement(page, errors, `${tag}-${eventType}`, { waitHide: false });
        if (isPhone) {
          if (eventType === 'traveling_merchant') {
            await waitForRaidEventTouch(page, 'trade');
          }
          await syncNearEventPrompt(page);
          await page.evaluate(() => window.__scorma?.game?.scene?.getScene?.('Raid')?.hud?.scheduleRaidLayout?.());
          await page.waitForTimeout(120);
          await assertPhonePromptLayout(page, errors, `${tag}-${eventType}`);
        }
        if (eventType === 'traveling_merchant' && !isPhone) await syncNearEventPrompt(page);
        const shotName = `raid-event-${eventType.replace('_', '-')}-${tag}${coop ? '-coop' : '-solo'}.png`;
        const shotPath = path.join(ARTIFACTS, shotName);
        await page.screenshot({ path: shotPath, fullPage: false });
        console.log('screenshot', shotPath);
        if (checkBanner) await waitRaidEventBannerHidden(page, errors, `${tag}-${eventType}-dismiss`);
        if (eventType === 'traveling_merchant' && isPhone) {
          try {
            await waitForRaidEventTouch(page, 'trade', 3000);
          } catch {
            errors.push(`${shotName}: missing TRADE touch button in portrait/phone`);
          }
        }
      } catch (e) {
        errors.push(`${tag}-${eventType}: ${e?.message || e}`);
      } finally {
        await page.close();
      }
    }
  }

  for (const [label, viewport, isPhone] of MERCHANT_PANEL_VIEWPORTS) {
    const page = await browser.newPage({
      viewport,
      hasTouch: isPhone,
      isMobile: isPhone && viewport.height > viewport.width,
    });
    try {
      await seedRaid(page);
      await mountActiveEvent(page, { type: 'traveling_merchant', coop: false });
      await openMerchantWithStock(page);
      const layout = await page.evaluate(() => {
        const panel = document.querySelector('.raid-event-merchant .rem-panel');
        const confirm = [...document.querySelectorAll('.raid-event-merchant .rem-actions button')].find((b) => /confirm/i.test(b.textContent));
        confirm?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        const pr = panel?.getBoundingClientRect();
        const cr = confirm?.getBoundingClientRect();
        const panelOk = pr && pr.top >= -4 && pr.left >= -4 && pr.bottom <= innerHeight + 4 && pr.right <= innerWidth + 4;
        const confirmOk = cr && cr.height > 4 && cr.bottom <= innerHeight + 2 && cr.top >= -2;
        const root = document.querySelector('.raid-event-merchant');
        const slotCount = root?.querySelectorAll('.rem-bag .slot').length ?? 0;
        const bagItems = window.__scorma?.game?.scene?.getScene?.('Raid')?.me?.inv?.bag?.filter(Boolean).length ?? 0;
        return { panelOk, confirmOk, slotCount, bagItems };
      });
      assertMerchantLayout(layout, `merchant-panel-${label}`, errors);
      const shotPath = path.join(ARTIFACTS, `raid-event-merchant-panel-${label}.png`);
      await page.screenshot({ path: shotPath, fullPage: false });
      console.log('screenshot', shotPath);
    } catch (e) {
      errors.push(`merchant-panel-${label}: ${e?.message || e}`);
    } finally {
      await page.close();
    }
  }

  for (const eventType of EVENT_TYPES) {
    const page = await browser.newPage({ viewport: VIEWPORTS.desktop });
    try {
      await seedRaid(page);
      await mountActiveEvent(page, { type: eventType, coop: false });
      const shotPath = path.join(ARTIFACTS, `raid-event-sprite-${eventType.replace('_', '-')}-beside-player.png`);
      await page.screenshot({ path: shotPath, fullPage: false });
      console.log('screenshot', shotPath);
    } catch (e) {
      errors.push(`sprite-${eventType}: ${e?.message || e}`);
    } finally {
      await page.close();
    }
  }
}

async function main() {
  fs.mkdirSync(ARTIFACTS, { recursive: true });
  console.log('raid-events-e2e: npm run build');
  execSync('npm run build', { cwd: ROOT, stdio: 'inherit' });
  const commit = expectedCommit();
  console.log('raid-events-e2e: expected commit', commit);

  let chromium;
  try {
    ({ chromium } = await import('playwright'));
  } catch {
    console.log('raid-events-e2e: skip (playwright not installed)');
    process.exit(0);
  }

  const vite = await ensurePreview();
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const errors = [];
  try {
    await runGameplayFlows(browser, errors, commit);
    await runLifecycleFlows(browser, errors);
    await captureMatrix(browser, errors, commit);
  } catch (e) {
    errors.push(String(e?.message || e));
  } finally {
    await browser.close();
    if (vite) try { process.kill(-vite.pid, 'SIGTERM'); } catch (_) { /* ignore */ }
  }

  const summary = errors.length
    ? `raid-events-e2e: FAIL (${errors.length})\n${errors.join('\n')}`
    : 'raid-events-e2e: PASS';
  if (errors.length) {
    console.error(summary);
    process.exit(1);
  }
  console.log(summary);
}

main().catch((e) => { console.error(e); process.exit(1); });