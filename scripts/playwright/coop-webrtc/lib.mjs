/** Shared real WebRTC co-op Playwright helpers (preview build + ?debug=1). */
import '../../stub-location.mjs';
import { spawn, execSync } from 'child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SAVE_KEY } from '../../../src/config.js';
import { makeItem } from '../../../src/data/items.js';
import { TILE } from '../../../src/config.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
export const PORT = Number(process.env.SCORMA_PORT || 4173);
export const BASE = `http://127.0.0.1:${PORT}/scorma-crawler/`;
export const ART = process.env.SCORMA_COOP_ART || '/opt/cursor/artifacts';
fs.mkdirSync(ART, { recursive: true });

export const CHROME_ARGS = ['--no-sandbox'];
export const EVENT_START_SEC = 45;
export const EVENT_DURATION_SEC = 150;

export function gitSha() {
  try {
    return execSync('git rev-parse HEAD', { cwd: ROOT, encoding: 'utf8' }).trim();
  } catch {
    return '';
  }
}

export function shortSha() {
  try {
    return execSync('git rev-parse --short HEAD', { cwd: ROOT, encoding: 'utf8' }).trim();
  } catch {
    return '';
  }
}

export function pageUrl(extraQuery = '') {
  const q = new URLSearchParams({ debug: '1' });
  if (extraQuery) {
    for (const part of extraQuery.split('&').filter(Boolean)) {
      const [k, v] = part.split('=');
      if (k) q.set(k, v ?? '');
    }
  }
  return `${BASE}?${q.toString()}`;
}

export async function waitServer(url, ms = 90000) {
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

export async function ensurePreview() {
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

export function baseSave(name, extra = {}) {
  return {
    version: 6,
    name,
    nameSet: true,
    credits: 8000,
    xp: 1200,
    level: 10,
    attrPoints: 0,
    attrNodes: ['core'],
    stash: [makeItem('mat_scrap', 40)].filter(Boolean),
    loadout: {
      bag: [makeItem('ammo_light', 90), makeItem('c_bandage', 4)].filter(Boolean),
      weapon1: makeItem('gun_service_pistol', 1),
      weapon2: null,
      weapon3: null,
      melee: makeItem('melee_crowbar', 1),
      kit: makeItem('kit_basic', 1),
      helmet: null,
      vest: null,
      boots: null,
    },
    freeKit: false,
    settings: { sound: false, shake: false, lowFx: true },
    selectedMap: 'foundry',
    selectedTier: 'standard',
    selectedMutators: [],
    raidTiers: { foundry: 2, conservatory: 2, catacombs: 2, observatory: 2 },
    ...extra,
  };
}

export function hostHideoutSave(name) {
  return baseSave(name, {
    hideout: {
      revision: 42,
      upgrades: {
        wing_left: true,
        wing_right: false,
        bench_2: true,
        bench_3: false,
        trophy_wall: true,
      },
      trophies: { drill_colossus: 1, rootmother: 0, tomb_lich: 0, aethelgard: 0 },
      decorOwned: ['potted_fern'],
      decorPlaced: { center_f0: 'potted_fern' },
      bossDefeatSeen: [],
    },
  });
}

export async function openLobby(page, name, { save = null, query = 'seed=9001' } = {}) {
  const PAGE = pageUrl(query);
  await page.goto(PAGE, { waitUntil: 'networkidle', timeout: 120000 });
  await page.evaluate(({ key, sv, playerName }) => {
    localStorage.setItem(key, JSON.stringify({ ...sv, name: playerName }));
  }, { key: SAVE_KEY, sv: save || baseSave(name), playerName: name });
  await page.reload({ waitUntil: 'networkidle', timeout: 120000 });
  if (!(await page.locator('.stash').count())) {
    await page.getByRole('button', { name: 'Start' }).click();
    await page.waitForSelector('.stash', { timeout: 30000 });
  }
  const lobbyBtn = page.getByRole('button', { name: /^Lobby$/i });
  if (await lobbyBtn.count()) await lobbyBtn.click();
  await page.waitForTimeout(350);
}

export async function hostRoom(page) {
  await page.getByRole('button', { name: 'Host Room' }).click();
  await page.waitForSelector('.party-code-val', { timeout: 60000 });
  return (await page.locator('.party-code-val').innerText()).trim();
}

export async function joinRoom(page, code) {
  await page.getByRole('button', { name: 'Join Room' }).click();
  await page.locator('input.field').fill(code);
  await page.getByRole('button', { name: 'Join', exact: true }).click();
  await page.waitForSelector('.party-code-val', { timeout: 60000 });
}

export async function readyUp(page) {
  await page.evaluate(() => document.querySelector('button.lobby-action-ready')?.click());
  await page.waitForSelector('.pre-raid-bottom .deploy-go', { timeout: 20000 });
  await page.evaluate(() => document.querySelector('.pre-raid-bottom .deploy-go')?.click());
  await page.waitForTimeout(500);
}

export async function setMap(page, labelRe) {
  await page.getByRole('button', { name: /Select Map/i }).click();
  await page.waitForTimeout(250);
  await page.locator('.biome').filter({ hasText: labelRe }).first().click();
  await page.waitForTimeout(200);
  await page.getByRole('button', { name: 'Back' }).click();
  await page.waitForTimeout(250);
}

export async function enableDeepDive(page) {
  await page.evaluate(() => {
    const toggle = document.querySelector('.deep-dive-toggle input[type=checkbox], .deep-dive-toggle button');
    toggle?.click();
  });
}

export async function hostDeploy(page) {
  await page.waitForFunction(
    () => [...document.querySelectorAll('button')].some((b) => /^deploy$/i.test((b.textContent || '').trim())),
    { timeout: 35000 },
  );
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find((x) => /^deploy$/i.test((x.textContent || '').trim()));
    b?.click();
  });
}

export async function waitRaid(page, timeout = 80000) {
  await page.waitForFunction(() => window.__scorma?.game?.scene?.isActive?.('Raid'), { timeout });
  await page.waitForFunction(() => {
    const r = window.__scorma?.game?.scene?.getScene?.('Raid');
    return r?.me?.sprite && r.me.hp > 0;
  }, { timeout });
}

export async function netInfo(page) {
  return page.evaluate(() => {
    const n = window.__scorma?.net;
    if (!n) return { ok: false };
    return {
      ok: true,
      connected: !!n.connected,
      isHost: !!n.isHost,
      roster: (n.roster || []).length,
      hostPeers: n.isHost ? n.conns?.size : 0,
      guestOpen: !n.isHost ? !!n.hostConn?.open : false,
      joinSeq: n.me()?.joinSeq,
      myId: n.myId,
    };
  });
}

export async function assertWebRTC(pairs, errors, label) {
  for (const [who, page] of pairs) {
    const info = await netInfo(page);
    if (!info.ok || !info.connected) errors.push(`${label}: ${who} net`);
    if (who === 'host' && (info.hostPeers ?? 0) < 1) errors.push(`${label}: host no peers`);
    if (who !== 'host' && !info.guestOpen) errors.push(`${label}: ${who} hostConn`);
  }
}

export async function inventoryFingerprint(page) {
  return page.evaluate(() => {
    const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
    if (!raid?.me?.inv) return '';
    const inv = raid.me.inv;
    const parts = [`credits:${raid.me.credits | 0}`];
    for (const s of ['weapon1', 'weapon2', 'weapon3']) {
      const it = inv.eq?.[s];
      if (it) parts.push(`${s}:${it.id}:${it.qty}:${it.uid}`);
    }
    for (const it of inv.bag || []) {
      if (it) parts.push(`bag:${it.id}:${it.qty}:${it.uid}`);
    }
    return parts.sort().join('|');
  });
}

/** Multiset merge of item ids from fingerprint strings (ignores credits line). */
export function itemMultiset(fp) {
  const m = new Map();
  for (const line of String(fp || '').split('|')) {
    if (!line || line.startsWith('credits:')) continue;
    const [, id, qty] = line.split(':');
    if (!id) continue;
    const q = parseInt(qty, 10) || 1;
    m.set(id, (m.get(id) || 0) + q);
  }
  return m;
}

export function multisetEqual(a, b) {
  if (a.size !== b.size) return false;
  for (const [k, v] of a) if ((b.get(k) || 0) !== v) return false;
  return true;
}

export async function flushRaidPositions(pages) {
  await Promise.all(pages.map((p) => p.evaluate(() => {
    const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
    if (!raid?.net) return;
    for (let i = 0; i < 4; i++) raid.netTick?.();
  })));
}

export async function waitRemotesNearEvent(hostPage, remoteCount, maxDistTiles = 31) {
  await hostPage.waitForFunction(({ remoteCount, maxDistTiles }) => {
    const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
    const ev = raid?.raidEvent;
    if (!ev || (raid.remote?.size ?? 0) < remoteCount) return false;
    const maxD = maxDistTiles * 16;
    const me = raid.me;
    if (Math.hypot(me.x - ev.wx, me.y - ev.wy) > maxD) return false;
    for (const rp of raid.remote.values()) {
      if (Math.hypot(rp.x - ev.wx, rp.y - ev.wy) > maxD) return false;
    }
    return true;
  }, { remoteCount, maxDistTiles }, { timeout: 20000 });
}

export async function placePlayerNearEvent(page, maxDist = 30) {
  await page.evaluate((maxD) => {
    const raid = window.__scorma.game.scene.getScene('Raid');
    const ev = raid.raidEvent;
    if (!ev) return;
    const TILE = 16;
    const ptx = Math.floor(raid.me.x / TILE);
    const pty = Math.floor(raid.me.y / TILE);
      const etx = Math.floor(ev.wx / TILE);
      const ety = Math.floor((ev.wy ?? ev.ty * TILE) / TILE);
    for (let r = 0; r <= 18; r++) {
      for (let dx = -r; dx <= r; dx++) {
        for (let dy = -r; dy <= r; dy++) {
          const tx = etx + dx;
          const ty = ety + dy;
          if (!raid.passable?.(tx, ty)) continue;
          if (Math.hypot(tx - ptx, ty - pty) > maxD) continue;
          raid.me.sprite.setPosition(tx * TILE + 8, ty * TILE + 8);
          raid.me.x = tx * TILE + 8;
          raid.me.y = ty * TILE + 8;
          return;
        }
      }
    }
  }, maxDist);
}

export async function mountCoopEventOnHost(hostPage, { type, eventId = 'coop_ev', coop = true }) {
  await hostPage.evaluate(({ type, eventId, coop, EVENT_START_SEC, EVENT_DURATION_SEC, TILE }) => {
    const raid = window.__scorma.game.scene.getScene('Raid');
    raid.solo = false;
  }, { type, eventId, coop, EVENT_START_SEC, EVENT_DURATION_SEC, TILE });
  await hostPage.evaluate(({ type, eventId, EVENT_START_SEC, EVENT_DURATION_SEC }) => {
    const raid = window.__scorma.game.scene.getScene('Raid');
    const TILE = 16;
    const ptx = Math.floor(raid.me.x / TILE);
    const pty = Math.floor(raid.me.y / TILE);
    let tx = ptx + 2;
    let ty = pty;
    for (let r = 2; r <= 14; r++) {
      let ok = false;
      for (let dx = -r; dx <= r && !ok; dx++) {
        for (let dy = -r; dy <= r; dy++) {
          const ttx = ptx + dx;
          const tty = pty + dy;
          if (raid.passable?.(ttx, tty)) { tx = ttx; ty = tty; ok = true; break; }
        }
      }
      if (ok) break;
    }
    const ev = {
      id: eventId,
      type,
      tx, ty,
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
    raid._raidEventSeenAnnouncementIds = new Set();
    raid._raidEventSeenWarningIds = new Set();
    raid.time_ = EVENT_START_SEC;
    raid.isAuthority = true;
    if (raid.applyRaidEventSnap) raid.applyRaidEventSnap(ev);
    else raid.raidEvent = ev;
    raid.spawnRaidEventVisuals?.();
    raid.syncRaidEventHud?.();
    raid.updateRaidEvents?.(0);
    raid.broadcastRaidEvent?.();
  }, { type, eventId, EVENT_START_SEC, EVENT_DURATION_SEC });
}

export async function holdInteract(page, sec = 1.8) {
  await page.evaluate((holdSec) => {
    const raid = window.__scorma.game.scene.getScene('Raid');
    raid.los = () => true;
    raid.breaching = false;
    raid.breachTarget = null;
    const steps = Math.max(1, Math.ceil(holdSec / 0.05));
    let dtLeft = holdSec;
    for (let i = 0; i < steps; i++) {
      const dt = i === steps - 1 ? dtLeft : 0.05;
      dtLeft -= dt;
      raid.handleInteraction(dt, {
        interact: true,
        interactJust: i === 0,
        raidEventTouch: null,
        uiBlock: false,
      });
    }
  }, sec);
  await page.waitForTimeout(220);
}

export async function pinRaidEventClock(page) {
  await page.evaluate(({ EVENT_START_SEC }) => {
    const raid = window.__scorma.game.scene.getScene('Raid');
    if (raid?.raidEvent) raid.time_ = EVENT_START_SEC;
  }, { EVENT_START_SEC });
}

export async function openMerchantViaInteract(page) {
  await pinRaidEventClock(page);
  await seedMerchantStock(page, 200);
  await placePlayerNearEvent(page, 28);
  const opened = await page.evaluate(() => {
    const raid = window.__scorma.game.scene.getScene('Raid');
    raid.los = () => true;
    if (!raid.raidEvent) return 'no-event';
    const near = (x, y, r) => Math.hypot(raid.me.x - x, raid.me.y - y) < r;
    const ep = raid.raidEventPrompt?.(near);
    if (!ep?.action) return `no-prompt:${!!raid.raidEvent}:${near(raid.raidEvent.wx, raid.raidEvent.wy, 32)}`;
    ep.action();
    return 'ok';
  });
  if (opened !== 'ok') throw new Error(`merchant open: ${opened}`);
  await page.waitForSelector('.raid-event-merchant .rem-panel', { timeout: 12000 });
}

export async function seedMerchantStock(page, scrapQty = 200) {
  await page.evaluate((scrapQty) => {
    const raid = window.__scorma.game.scene.getScene('Raid');
    const inv = raid.me.inv;
    inv.ensureBagSlots();
    inv.bag[0] = { uid: 'scrap', id: 'mat_scrap', qty: scrapQty, loaner: false };
    inv.bag[1] = { uid: 'band1', id: 'c_bandage', qty: 8, loaner: false };
    inv.bag[2] = { uid: 'band2', id: 'c_bandage', qty: 5, loaner: false };
    inv.bag[3] = { uid: 'band3', id: 'c_bandage', qty: 3, loaner: false };
  }, scrapQty);
}

export async function merchantSelectOffer(page, offerIndex = 0) {
  await page.evaluate((offerIndex) => {
    const btns = [...document.querySelectorAll('.raid-event-merchant .rem-offers button, .raid-event-merchant .rem-offers .slot')];
    btns[offerIndex]?.click();
  }, offerIndex);
  await page.waitForTimeout(120);
}

export async function merchantAutoFillAndConfirm(page) {
  await page.evaluate(() => {
    const auto = [...document.querySelectorAll('.raid-event-merchant button')].find((b) => /auto-fill/i.test(b.textContent || ''));
    auto?.click();
  });
  await page.waitForTimeout(150);
  const disabled = await page.evaluate(() => {
    const btn = [...document.querySelectorAll('.raid-event-merchant .rem-actions button')].find((b) => /confirm/i.test(b.textContent));
    return btn?.disabled;
  });
  if (disabled) throw new Error('merchant confirm still disabled after auto-fill');
  await page.evaluate(() => {
    const btn = [...document.querySelectorAll('.raid-event-merchant .rem-actions button')].find((b) => /confirm/i.test(b.textContent));
    btn?.click();
  });
  await page.waitForFunction(
    () => window.__scorma?.game?.scene?.getScene?.('Raid')?._raidEventAppliedTx?.size > 0
      || ![...document.querySelectorAll('.toast, .msg')].some(() => false),
    { timeout: 8000 },
  ).catch(() => {});
  await page.waitForTimeout(400);
}

export async function deployFoundryParty(browser, playerNames, { deepDive = false, query = 'seed=9001' } = {}) {
  const pages = [];
  const nightSave = (n) => baseSave(n, {
    raidTiers: { foundry: 2, conservatory: 2, catacombs: 2, observatory: 2 },
  });
  for (let i = 0; i < playerNames.length; i++) {
    const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await openLobby(p, playerNames[i], {
      query,
      save: deepDive ? nightSave(playerNames[i]) : null,
    });
    pages.push(p);
  }
  const code = await hostRoom(pages[0]);
  for (let i = 1; i < pages.length; i++) await joinRoom(pages[i], code);
  await setMap(pages[0], /Sunken Foundry/i);
  if (deepDive) {
    await pages[0].evaluate(() => {
      const stash = window.__scorma.getStashScreen?.();
      stash.raidTier = 'nightmare';
      stash.raidMutators = [];
      stash.deepDiveMode = true;
      stash.broadcastRaidOpts?.();
    });
  }
  for (const p of pages) await readyUp(p);
  await hostDeploy(pages[0]);
  for (const p of pages) await waitRaid(p);
  return { pages, host: pages[0], guests: pages.slice(1), code };
}

export async function assertVersionBadge(page, fullSha) {
  const badge = await page.evaluate(() => document.getElementById('version-badge')?.textContent || '');
  const short = fullSha.slice(0, 7);
  if (short && !badge.includes(short)) {
    throw new Error(`version badge missing commit ${short} (got "${badge}")`);
  }
  return badge;
}

export async function assertBannerTexts(page, viewportLabel) {
  await page.evaluate(() => {
    const raid = window.__scorma.game.scene.getScene('Raid');
    raid.hud.showBiomeBanner('Sunken Foundry');
    raid.hud.showRaidEventAnnouncement('SUPPLY DROP - Relay Gallery');
    raid.hud.scheduleRaidLayout();
  });
  await page.waitForTimeout(80);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const r = await page.evaluate(() => {
    const w = window.innerWidth || 0;
    const h = window.innerHeight || 0;
    const useTop = (w >= 901 && h > 520 && h <= 580) || (w <= 900 && h <= 520);
    const read = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return { ok: false, reason: 'missing', text: '', top: 0, bottom: 0 };
      const st = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      const text = (el.textContent || '').trim();
      const opacity = parseFloat(st.opacity);
      const visible = st.display !== 'none' && rect.height > 4 && rect.width > 20 && opacity > 0.35 && text.length >= 4;
      return { ok: visible, text, opacity, top: rect.top, bottom: rect.bottom };
    };
    const bio = useTop ? read('.biome-banner') : read('.msgs .msg.big');
    const ev = read('.raid-event-banner');
    const overlap = useTop && bio.bottom > 0 && ev.top > 0 && ev.top < bio.bottom - 1;
    return { bio, ev, overlap, useTop };
  });
  if (!r.bio.ok) throw new Error(`${viewportLabel}: biome text not visible (${JSON.stringify(r.bio)})`);
  if (!r.ev.ok) throw new Error(`${viewportLabel}: event text not visible (${JSON.stringify(r.ev)})`);
  if (r.overlap) throw new Error(`${viewportLabel}: banners overlap bio.bottom=${r.bio.bottom} ev.top=${r.ev.top}`);
  return r;
}

export function writeReport(scenarios, extra = {}) {
  const report = {
    meta: {
      sha: extra.sha || gitSha(),
      shortSha: extra.shortSha || shortSha(),
      at: new Date().toISOString(),
      ...extra,
    },
    scenarios,
  };
  const out = path.join(ART, 'coop-webrtc-e2e-report.json');
  fs.writeFileSync(out, JSON.stringify(report, null, 2));
  return out;
}