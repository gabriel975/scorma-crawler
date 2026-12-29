/**
 * Real PeerJS / WebRTC co-op E2E — UI-driven, asserts game + net state (no mocked transport).
 * Run: npm run build && node scripts/playwright/coop-webrtc-e2e.mjs
 */
import '../stub-location.mjs';
import { spawn, execSync } from 'child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SAVE_KEY } from '../../src/config.js';
import { makeItem } from '../../src/data/items.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = Number(process.env.SCORMA_PORT || 4173);
const BASE = `http://127.0.0.1:${PORT}/scorma-crawler/`;
const PAGE = `${BASE}?debug=1`;
const ART = '/opt/cursor/artifacts';
fs.mkdirSync(ART, { recursive: true });

const CHROME_ARGS = ['--no-sandbox'];

function gitSha() {
  try {
    return execSync('git rev-parse HEAD', { cwd: ROOT, encoding: 'utf8' }).trim();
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

function baseSave(name, extra = {}) {
  return {
    version: 6,
    name,
    nameSet: true,
    credits: 8000,
    xp: 1200,
    level: 10,
    attrPoints: 0,
    attrNodes: ['core'],
    stash: [makeItem('mat_scrap', 20)].filter(Boolean),
    loadout: {
      bag: [makeItem('ammo_light', 60), makeItem('c_bandage', 2)].filter(Boolean),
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

async function openLobby(page, name) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e?.message || e)));
  await page.goto(PAGE, { waitUntil: 'networkidle', timeout: 120000 });
  await page.evaluate(({ key, save, playerName }) => {
    localStorage.setItem(key, JSON.stringify({ ...save, name: playerName }));
  }, { key: SAVE_KEY, save: baseSave(name), playerName: name });
  await page.reload({ waitUntil: 'networkidle', timeout: 120000 });
  await page.getByRole('button', { name: 'Start' }).click();
  await page.waitForSelector('.stash', { timeout: 30000 });
  const lobbyBtn = page.getByRole('button', { name: /^Lobby$/i });
  if (await lobbyBtn.count()) await lobbyBtn.click();
  await page.waitForTimeout(400);
  return errors;
}

async function netInfo(page) {
  return page.evaluate(() => {
    const n = window.__scorma?.net;
    if (!n) return { ok: false, reason: 'no __scorma.net (need ?debug=1)' };
    return {
      ok: true,
      connected: !!n.connected,
      isHost: !!n.isHost,
      code: n.code,
      roster: (n.roster || []).length,
      hostPeers: n.isHost ? n.conns?.size : undefined,
      guestOpen: !n.isHost ? !!n.hostConn?.open : undefined,
    };
  });
}

async function hostRoom(page) {
  await page.getByRole('button', { name: 'Host Room' }).click();
  await page.waitForSelector('.party-code-val', { timeout: 60000 });
  return (await page.locator('.party-code-val').innerText()).trim();
}

async function joinRoom(page, code) {
  await page.getByRole('button', { name: 'Join Room' }).click();
  await page.locator('input.field').fill(code);
  await page.getByRole('button', { name: 'Join', exact: true }).click();
  await page.waitForSelector('.party-code-val', { timeout: 60000 });
}

async function setTrainingMap(page) {
  await page.getByRole('button', { name: /Select Map/i }).click();
  await page.waitForTimeout(300);
  await page.locator('.biome').filter({ hasText: /Training Ground/i }).first().click();
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: 'Back' }).click();
  await page.waitForTimeout(300);
}

async function clickButton(page, pred) {
  await page.evaluate((fn) => {
    const predFn = new Function('t', `return (${fn})(t)`);
    const b = [...document.querySelectorAll('button')].find((x) => predFn((x.textContent || '').trim()));
    if (!b) throw new Error('button not found');
    b.click();
  }, pred.toString());
}

async function readyUp(page) {
  await clickButton(page, (t) => /^ready up$/i.test(t));
  await page.waitForFunction(
    () => !!document.querySelector('.pre-raid-bottom .deploy-go'),
    { timeout: 20000 },
  );
  await page.evaluate(() => document.querySelector('.pre-raid-bottom .deploy-go')?.click());
  await page.waitForTimeout(600);
}

async function hostDeploy(page) {
  await page.waitForFunction(
    () => [...document.querySelectorAll('button')].some((b) => /^deploy$/i.test((b.textContent || '').trim())),
    { timeout: 30000 },
  );
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find((x) => /^deploy$/i.test((x.textContent || '').trim()));
    b?.click();
  });
}

async function waitRaid(page, timeout = 70000) {
  await page.waitForFunction(
    () => window.__scorma?.game?.scene?.isActive?.('Raid'),
    { timeout },
  );
  await page.waitForFunction(
    () => {
      const r = window.__scorma?.game?.scene?.getScene?.('Raid');
      return r?.me?.sprite && r.me.hp > 0;
    },
    { timeout },
  );
}

async function raidSnap(page) {
  return page.evaluate(() => {
    const raid = window.__scorma.game.scene.getScene('Raid');
    const remotes = [...raid.remote.entries()].map(([id, rp]) => ({
      id: id.slice(0, 12),
      x: Math.round(rp.x),
      y: Math.round(rp.y),
    }));
    return {
      remotes: remotes.length,
      remoteStates: remotes,
      me: { x: Math.round(raid.me.x), y: Math.round(raid.me.y) },
      solo: !!raid.solo,
      training: !!raid.training,
    };
  });
}

async function assertRealWebRTC(pages, errors, label) {
  for (const [who, page] of pages) {
    const info = await netInfo(page);
    if (!info.ok || !info.connected) errors.push(`${label}: ${who} not connected`);
    if (who === 'host' && info.hostPeers < 1) errors.push(`${label}: host has no peer data connections`);
    if (who !== 'host' && !info.guestOpen) errors.push(`${label}: ${who} hostConn not open`);
  }
}

async function deployTrainingParty(members, hostPage) {
  await setTrainingMap(hostPage);
  for (const m of members) await readyUp(m.page);
  await hostPage.waitForFunction(
    () => [...document.querySelectorAll('button')].some((b) => /^deploy$/i.test((b.textContent || '').trim())),
    { timeout: 30000 },
  );
  await hostPage.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find((x) => /^deploy$/i.test((x.textContent || '').trim()));
    b?.click();
  });
  for (const m of members) await waitRaid(m.page);
}

/** @type {Record<string, { status: string, players: number, webrtc: boolean, detail?: string }>} */
const report = {
  meta: { sha: gitSha(), webrtcNote: '' },
  scenarios: {},
};

function record(id, status, players, webrtc, detail = '') {
  report.scenarios[id] = { status, players, webrtc, detail };
}

async function main() {
  const errors = [];
  const { chromium } = await import('playwright');
  const preview = await ensurePreview();
  const browser = await chromium.launch({ headless: true, args: CHROME_ARGS });

  try {
    // ── Lobby WebRTC: 2 players ─────────────────────────────────────
    {
      const hostPage = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      const guestPage = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      await openLobby(hostPage, 'HostA');
      await openLobby(guestPage, 'GuestA');
      const code = await hostRoom(hostPage);
      await joinRoom(guestPage, code);
      await hostPage.waitForTimeout(800);
      await assertRealWebRTC([['host', hostPage], ['guest', guestPage]], errors, 'lobby-2p');
      const h = await netInfo(hostPage);
      const g = await netInfo(guestPage);
      record('lobby_join_2p', errors.length ? 'fail' : 'pass', 2, true,
        `roster host=${h.roster} guest=${g.roster}`);
      await hostPage.close();
      await guestPage.close();
    }

    // ── Lobby WebRTC: 4 players ─────────────────────────────────────
    {
      const pages = await Promise.all([1, 2, 3, 4].map(async (i) => {
        const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
        await openLobby(p, i === 1 ? 'Host4' : `G${i}`);
        return p;
      }));
      const code = await hostRoom(pages[0]);
      for (let i = 1; i < 4; i++) await joinRoom(pages[i], code);
      await pages[0].waitForTimeout(1000);
      const roster = await netInfo(pages[0]);
      const ok = roster.roster === 4;
      if (!ok) errors.push(`lobby-4p: expected roster 4 got ${roster.roster}`);
      await assertRealWebRTC(pages.map((p, i) => [i === 0 ? 'host' : `g${i}`, p]), errors, 'lobby-4p');
      record('lobby_join_4p', ok && !errors.some((e) => e.startsWith('lobby-4p')) ? 'pass' : 'fail', 4, true);
      for (const p of pages) await p.close();
    }

    // ── Bad join code ───────────────────────────────────────────────
    {
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      await openLobby(page, 'SoloJoin');
      await page.getByRole('button', { name: 'Join Room' }).click();
      await page.locator('input.field').fill('ZZZZZ');
      await page.getByRole('button', { name: 'Join', exact: true }).click();
      await page.waitForFunction(
        () => /could not connect|no room|timed out/i.test(document.body?.innerText || ''),
        { timeout: 20000 },
      );
      const body = await page.evaluate(() => {
        const text = document.body?.innerText || '';
        return {
          hint: (text.match(/could not connect[^\n]*/i) || text.match(/no room[^\n]*/i) || [])[0] || '',
          stash: !!document.querySelector('.stash'),
          blank: text.length < 20,
          canvas: !!document.querySelector('canvas'),
        };
      });
      const ok = !!body.hint && body.stash && !body.blank && body.canvas;
      if (!ok) errors.push(`bad-code: hint="${body.hint}" blank=${body.blank}`);
      record('bad_join_code', ok ? 'pass' : 'fail', 1, false, body.hint);
      await page.close();
    }

    // ── 2p training raid + movement sync ────────────────────────────
    {
      const hostPage = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      const guestPage = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      await openLobby(hostPage, 'MoveHost');
      await openLobby(guestPage, 'MoveGuest');
      const code = await hostRoom(hostPage);
      await joinRoom(guestPage, code);
      const members = [{ page: hostPage, name: 'MoveHost' }, { page: guestPage, name: 'MoveGuest' }];
      await deployTrainingParty(members, hostPage);
      await assertRealWebRTC([['host', hostPage], ['guest', guestPage]], errors, 'training-2p');

      const g0 = await raidSnap(guestPage);
      if (g0.remotes < 1) errors.push('training-2p: guest sees no remotes');

      await hostPage.bringToFront();
      await hostPage.keyboard.down('KeyD');
      await hostPage.waitForTimeout(1200);
      await hostPage.keyboard.up('KeyD');
      await guestPage.waitForTimeout(600);

      const moved = await guestPage.evaluate(() => {
        const raid = window.__scorma.game.scene.getScene('Raid');
        const remote = [...raid.remote.values()][0];
        return remote ? { x: Math.round(remote.x), y: Math.round(remote.y) } : null;
      });
      const hPos = await raidSnap(hostPage);
      const syncOk = moved && (Math.abs(moved.x - hPos.me.x) < 48 && Math.abs(moved.y - hPos.me.y) < 48);
      if (!syncOk) errors.push(`training-2p-move: host@${hPos.me.x},${hPos.me.y} guest-remote@${moved?.x},${moved?.y}`);

      await hostPage.screenshot({ path: path.join(ART, 'coop-two-players-training.png'), fullPage: false });
      record('training_raid_move_sync', syncOk && g0.remotes >= 1 ? 'pass' : 'fail', 2, true);
      await hostPage.close();
      await guestPage.close();
    }

    // ── Foundry coop supply drop announcement (2 clients) ─────────────
    {
      const hostPage = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      const guestPage = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      await openLobby(hostPage, 'EvHost');
      await openLobby(guestPage, 'EvGuest');
      const code = await hostRoom(hostPage);
      await joinRoom(guestPage, code);
      await hostPage.getByRole('button', { name: /Select Map/i }).click();
      await hostPage.locator('.biome').filter({ hasText: /Sunken Foundry/i }).first().click();
      await hostPage.getByRole('button', { name: 'Back' }).click();
      const members = [{ page: hostPage }, { page: guestPage }];
      for (const m of members) await readyUp(m.page);
      await hostDeploy(hostPage);
      for (const m of members) await waitRaid(m.page);

      const EVENT_START = 45;
      await hostPage.evaluate((startSec) => {
        const raid = window.__scorma.game.scene.getScene('Raid');
        const TILE = 16;
        const ev = {
          id: 'coop_e2e_ev',
          type: 'supply_drop',
          tx: Math.floor(raid.me.x / TILE),
          ty: Math.floor(raid.me.y / TILE),
          wx: raid.me.x,
          wy: raid.me.y,
          roomName: 'Relay Gallery',
          startSec,
          endSec: startSec + 150,
          warnSec: startSec + 120,
          phase: 'active',
          announced: false,
          opened: false,
          bundles: {},
          trades: {},
          playerUsed: {},
        };
        raid._raidEventSeenAnnouncementIds = new Set();
        raid.time_ = startSec;
        raid.isAuthority = true;
        if (raid.applyRaidEventSnap) raid.applyRaidEventSnap(ev);
        else raid.raidEvent = ev;
        raid.spawnRaidEventVisuals?.();
        raid.syncRaidEventHud?.();
        raid.updateRaidEvents?.(0);
        raid.broadcastRaidEvent?.();
      }, EVENT_START);

      await guestPage.waitForFunction(
        () => {
          const el = document.querySelector('.raid-event-banner');
          return el && /supply drop/i.test(el.textContent || '') && getComputedStyle(el).display !== 'none';
        },
        { timeout: 12000 },
      ).catch(() => {});
      await guestPage.waitForTimeout(400);
      const seen = await guestPage.evaluate(() => {
        const el = document.querySelector('.raid-event-banner');
        const text = el?.textContent || '';
        const raid = window.__scorma.game.scene.getScene('Raid');
        return {
          banner: /supply drop/i.test(text) && getComputedStyle(el).display !== 'none',
          announced: !!raid.hasShownRaidEventAnnouncement?.('coop_e2e_ev'),
        };
      });
      if (!seen.banner || !seen.announced) errors.push(`supply-2p: banner=${seen.banner} announced=${seen.announced}`);

      // Desktop announcement layout 1024×576
      const layPage = await browser.newPage({ viewport: { width: 1024, height: 576 } });
      await layPage.goto(PAGE, { waitUntil: 'networkidle' });
      await layPage.evaluate(({ key }) => {
        localStorage.setItem(key, JSON.stringify({
          version: 6,
          name: 'Lay',
          nameSet: true,
          selectedMap: 'foundry',
          loadout: {
            bag: [],
            weapon1: { uid: 'w', id: 'gun_service_pistol', qty: 1 },
            melee: { uid: 'm', id: 'melee_crowbar', qty: 1 },
            kit: { uid: 'k', id: 'kit_basic', qty: 1 },
          },
          settings: { sound: false },
        }));
      }, { key: SAVE_KEY });
      await layPage.reload({ waitUntil: 'networkidle' });
      if (!(await layPage.locator('.stash').count())) {
        const start = layPage.getByRole('button', { name: 'Start' });
        if (await start.count()) await start.click({ timeout: 15000 });
      }
      await layPage.waitForFunction(() => !!window.__scorma?.app?.soloRaid, { timeout: 45000 });
      await layPage.evaluate(() => window.__scorma.app.soloRaid('foundry', { freeKit: true }));
      await layPage.waitForFunction(() => !!window.__scorma?.game?.scene?.getScene?.('Raid')?.hud, { timeout: 45000 });
      await layPage.evaluate(() => {
        const raid = window.__scorma.game.scene.getScene('Raid');
        raid.hud.showBiomeBanner('Sunken Foundry');
        raid.hud.showRaidEventAnnouncement('SUPPLY DROP — Relay Gallery');
        raid.hud.scheduleRaidLayout();
      });
      await layPage.waitForTimeout(200);
      const overlap = await layPage.evaluate(() => {
        const bio = document.querySelector('.biome-banner');
        const ev = document.querySelector('.raid-event-banner');
        if (!bio || !ev) return { ok: false, reason: 'missing els' };
        const br = bio.getBoundingClientRect();
        const er = ev.getBoundingClientRect();
        if (br.height < 4 || er.height < 4) return { ok: false, reason: 'not visible' };
        const overlapY = er.top < br.bottom - 2;
        return { ok: !overlapY, bioBottom: br.bottom, evTop: er.top };
      });
      if (!overlap.ok) errors.push(`banner-layout-1024x576: ${JSON.stringify(overlap)}`);
      await layPage.screenshot({ path: path.join(ART, 'coop-desktop-raid-event-announcement.png') });

      record('supply_drop_announcement_2p', seen.banner && seen.announced ? 'pass' : 'fail', 2, true);
      record('desktop_banner_layout_1024x576', overlap.ok ? 'pass' : 'fail', 1, false, JSON.stringify(overlap));
      await hostPage.close();
      await guestPage.close();
      await layPage.close();
    }

    // ── 3p training raid presence ───────────────────────────────────
    {
      const pages = [];
      for (let i = 0; i < 3; i++) {
        const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
        await openLobby(p, i === 0 ? 'T3Host' : `T3G${i}`);
        pages.push(p);
      }
      const code = await hostRoom(pages[0]);
      for (let i = 1; i < 3; i++) await joinRoom(pages[i], code);
      await deployTrainingParty(pages.map((page) => ({ page })), pages[0]);
      const remotes = await pages[0].evaluate(() => {
        const raid = window.__scorma.game.scene.getScene('Raid');
        return raid.remote?.size ?? 0;
      });
      if (remotes < 2) errors.push(`training-3p: host remotes=${remotes}`);
      record('three_player_training_raid', remotes >= 2 ? 'pass' : 'fail', 3, true);
      for (const p of pages) await p.close();
    }

    // ── Down + revive (foundry coop) ─────────────────────────────────
    {
      const hostPage = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      const guestPage = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      await openLobby(hostPage, 'RevHost');
      await openLobby(guestPage, 'RevGuest');
      const code = await hostRoom(hostPage);
      await joinRoom(guestPage, code);
      for (const p of [hostPage, guestPage]) await readyUp(p);
      await hostDeploy(hostPage);
      for (const p of [hostPage, guestPage]) await waitRaid(p);
      await guestPage.evaluate(() => {
        const raid = window.__scorma.game.scene.getScene('Raid');
        raid.training = false;
        raid.onLocalZeroHp('test_trap');
      });
      const downed = await guestPage.evaluate(() => {
        const raid = window.__scorma.game.scene.getScene('Raid');
        return !!raid.me?.downed;
      });
      if (!downed) errors.push('down-revive: guest not downed');
      await hostPage.evaluate(() => {
        const raid = window.__scorma.game.scene.getScene('Raid');
        const to = [...raid.remote.keys()][0];
        raid.net.sendTo(to, { t: 'revived', by: raid.myId });
      });
      await guestPage.waitForFunction(
        () => !window.__scorma?.game?.scene?.getScene?.('Raid')?.me?.downed,
        { timeout: 8000 },
      );
      const up = await guestPage.evaluate(() => !window.__scorma.game.scene.getScene('Raid').me.downed);
      if (!up) errors.push('down-revive: guest still downed after revived packet');
      record('down_revive_2p', downed && up ? 'pass' : 'fail', 2, true);
      await hostPage.close();
      await guestPage.close();
    }

    // ── Extract + back to party (foundry, host triggers) ─────────────
    {
      const hostPage = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      const guestPage = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      await openLobby(hostPage, 'ExtHost');
      await openLobby(guestPage, 'ExtGuest');
      const code = await hostRoom(hostPage);
      await joinRoom(guestPage, code);
      const members = [{ page: hostPage }, { page: guestPage }];
      for (const m of members) await readyUp(m.page);
      await hostDeploy(hostPage);
      for (const m of members) await waitRaid(m.page);

      for (const m of members) {
        await m.page.evaluate(() => {
          const raid = window.__scorma.game.scene.getScene('Raid');
          raid.training = false;
          raid.extractLocal('Waypoint');
        });
      }
      await hostPage.waitForSelector('button:has-text("Back to party")', { timeout: 30000 });
      await guestPage.waitForSelector('button:has-text("Back to party")', { timeout: 30000 });
      await hostPage.getByRole('button', { name: /Back to party/i }).click();
      await guestPage.getByRole('button', { name: /Back to party/i }).click();
      await hostPage.waitForSelector('.party-code-val', { timeout: 20000 });
      await guestPage.waitForSelector('.party-code-val', { timeout: 20000 });
      const stillInRoom = await hostPage.evaluate(() => !!window.__scorma?.net?.connected);
      if (!stillInRoom) errors.push('extract-return: host lost party after extract');
      record('extract_return_lobby_2p', stillInRoom ? 'pass' : 'fail', 2, true);
      await hostPage.close();
      await guestPage.close();
    }

    const notTested = [
      'merchant_trades_2p', 'simultaneous_claims_4p', 'host_handoff_mid_event',
      'guest_disconnect_reconnect_mid_event', 'deep_dive_coop_2p', 'four_player_full_raid',
      'hideout_guest_view', 'inventory_parity_supply_merchant',
    ];
    for (const id of notTested) {
      if (!report.scenarios[id]) {
        record(id, 'not_tested', 0, false, 'Not automated in coop-webrtc-e2e v1');
      }
    }

    report.meta.webrtcNote = [
      'Playwright Chromium headless on this VM establishes PeerJS data channels after `npx playwright install chromium`.',
      'ICE gathering yields host (UDP) candidates; same-host multi-context connects without srflx. Real players across NAT rely on STUN (Google) in net.peerOptions(); TURN only if VITE_TURN_* is set at build time.',
    ].join(' ');

    const out = path.join(ART, 'coop-webrtc-e2e-report.json');
    fs.writeFileSync(out, JSON.stringify(report, null, 2));
    console.log('wrote', out);
    console.log(JSON.stringify({ report, errors }, null, 2));

    if (errors.length) {
      console.error('coop-webrtc-e2e: FAIL', errors.length, 'issue(s)');
      process.exitCode = 1;
    } else {
      console.log('coop-webrtc-e2e: PASS');
    }
  } finally {
    await browser.close();
    if (preview) {
      try { process.kill(-preview.pid, 'SIGTERM'); } catch (_) { preview.kill('SIGTERM'); }
    }
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});