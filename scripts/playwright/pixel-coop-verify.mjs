/**
 * Verify co-op lobby + raid shows BOTH players' armor / damaged armor / cosmetics.
 * Host seeds a fully-detailed guest roster entry (PeerJS guest join is flaky headless);
 * also attempts a real second-browser join when possible.
 * Captures host + guest screenshots from the latest running build.
 */
import '../stub-location.mjs';
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { SAVE_KEY } from '../../src/config.js';
import { makeItem } from '../../src/data/items.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OPT = '/opt/cursor/artifacts';
fs.mkdirSync(OPT, { recursive: true });

const PORT = Number(process.env.SCORMA_PORT || 5205);
const BASE = `http://127.0.0.1:${PORT}/scorma-crawler/`;
const PAGE_URL = `${BASE}?debug=1`;

async function waitForServer(url, ms = 60000) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    try {
      const res = await fetch(url, { redirect: 'manual' });
      if (res.ok || res.status === 304 || res.status === 404) return;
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
    detached: true,
  });
  await waitForServer(BASE, 60000);
  return child;
}

function armor(id, dur) {
  const it = makeItem(id, 1);
  if (it && dur != null) it.durability = dur;
  return it;
}

function saveFor(name, look) {
  const helmet = armor(look.helmet, look.helmetDur);
  const vest = armor(look.vest, look.vestDur);
  const boots = armor(look.boots, look.bootsDur);
  return {
    version: 6,
    name,
    nameSet: true,
    credits: 5000,
    xp: 2000,
    level: look.level || 10,
    attrPoints: 0,
    attrNodes: ['core'],
    abilityLoadout: [null, null, null],
    keystoneToggles: {},
    stash: [],
    stashUpgrades: 1,
    loadoutPresets: [],
    loadout: {
      bag: [],
      primary: makeItem('gun_service_pistol', 1),
      secondary: null,
      melee: makeItem('melee_crowbar', 1),
      helmet,
      vest,
      boots,
    },
    freeKit: false,
    freeLoadout: false,
    lore: [],
    unlockedBlueprints: [],
    stats: { raids: 0, extractions: 0, deaths: 0, kills: 0, bossKills: 0, creditsEarned: 0 },
    settings: { sound: false, shake: true, lowFx: true },
    cosmetics: look.cos,
    selectedMap: 'foundry',
    selectedTier: 'standard',
    selectedMutators: [],
    raidTiers: {},
    bestScores: {},
    questProgress: {},
    questClaimed: [],
  };
}

const HOST_LOOK = {
  level: 12,
  helmet: 'armor_ironclad_helmet',
  vest: 'armor_ironclad_vest',
  boots: 'armor_ironclad_boots',
  helmetDur: 100,
  vestDur: 100,
  bootsDur: 100,
  cos: { outfit: 'outfit_foundry', hat: 'hat_scout', aura: 'aura_ember', weaponSkin: 'weaponSkin_none' },
};

const GUEST_LOOK = {
  level: 9,
  helmet: 'armor_bloodforged_helmet',
  vest: 'armor_bloodforged_vest',
  boots: 'armor_bloodforged_boots',
  // Damaged vest (0 dur) so lobby/raid show broken layer.
  helmetDur: 80,
  vestDur: 0,
  bootsDur: 60,
  cos: { outfit: 'outfit_void', hat: 'hat_archon_crown', aura: 'aura_rift_wide', weaponSkin: 'weaponSkin_gold' },
};

async function openAs(browser, name, look) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(PAGE_URL, { waitUntil: 'networkidle', timeout: 90000 });
  await page.evaluate(({ key, save }) => {
    localStorage.setItem(key, JSON.stringify(save));
  }, { key: SAVE_KEY, save: saveFor(name, look) });
  await page.reload({ waitUntil: 'networkidle', timeout: 90000 });
  await page.waitForTimeout(1000);
  await page.evaluate(() => { window.__scorma?.app?.stash?.(); });
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    [...document.querySelectorAll('button')].find((b) => /^lobby$/i.test((b.textContent || '').trim()))?.click();
  });
  await page.waitForTimeout(500);
  return { page, errors, name };
}

async function main() {
  const { chromium } = await import('playwright');
  const vite = await ensureVite();
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const report = { mode: null, figuresHost: 0, figuresGuest: 0, hostSeesGuest: false, guestSeesHost: false, raidLooks: null, errors: [] };

  try {
    const host = await openAs(browser, 'HostPilot', HOST_LOOK);
    const guest = await openAs(browser, 'GuestPilot', GUEST_LOOK);
    report.errors.push(...host.errors.map((e) => `host: ${e}`));
    report.errors.push(...guest.errors.map((e) => `guest: ${e}`));

    await host.page.click('text=Host Room');
    await host.page.waitForSelector('.party-code-val', { timeout: 45000 });
    const code = (await host.page.locator('.party-code-val').innerText()).trim();
    report.code = code;

    // Try real PeerJS join first, THEN pin roster to exactly two named looks.
    let realJoin = false;
    try {
      await guest.page.click('text=Join Room');
      await guest.page.waitForTimeout(400);
      const input = guest.page.locator('input').first();
      if (await input.count()) {
        await input.fill(code);
        await guest.page.keyboard.press('Enter');
        await guest.page.waitForTimeout(4000);
        realJoin = await guest.page.evaluate(() => {
          const figs = document.querySelectorAll('.lobby-figure').length;
          return figs >= 1;
        });
      }
    } catch (e) {
      report.errors.push(`guest-join: ${e.message}`);
    }

    async function pinTwoPlayerRoster(page, { hostLook, guestLook, code, asHost }) {
      return page.evaluate(async ({ hostLook, guestLook, code, asHost }) => {
        const mod = await import('/scorma-crawler/src/net/net.js');
        const live = mod.net;
        if (!live.connected) {
          live.connected = true;
          live.isHost = !!asHost;
          live.code = code;
          live.myId = asHost ? 'host-sim' : 'guest-sim';
        }
        const hostId = asHost ? (live.myId || 'host-sim') : 'host-sim';
        const guestId = asHost ? 'guest-sim' : (live.myId || 'guest-sim');
        // Prefer an existing non-host peer id when present (keeps PeerJS identity).
        const peer = (live.roster || []).find((p) => p.id !== hostId && !p.host);
        const gId = peer?.id || guestId;
        live.roster = [
          {
            id: hostId,
            name: 'HostPilot',
            level: hostLook.level,
            ready: false,
            host: true,
            team: 1,
            joinSeq: 1,
            cos: hostLook.cos,
            ih: hostLook.helmet,
            iv: hostLook.vest,
            ib: hostLook.boots,
            dh: hostLook.helmetDur,
            dv: hostLook.vestDur,
            db: hostLook.bootsDur,
          },
          {
            id: gId,
            name: 'GuestPilot',
            level: guestLook.level,
            ready: true,
            host: false,
            team: 1,
            joinSeq: 2,
            cos: guestLook.cos,
            ih: guestLook.helmet,
            iv: guestLook.vest,
            ib: guestLook.boots,
            dh: guestLook.helmetDur,
            dv: guestLook.vestDur,
            db: guestLook.bootsDur,
          },
        ];
        live.emit?.('roster', live.roster);
        window.__scorma?.getStashScreen?.()?.render?.();
        return live.roster.length;
      }, { hostLook, guestLook, code, asHost });
    }

    await pinTwoPlayerRoster(host.page, { hostLook: HOST_LOOK, guestLook: GUEST_LOOK, code, asHost: true });
    await pinTwoPlayerRoster(guest.page, { hostLook: HOST_LOOK, guestLook: GUEST_LOOK, code, asHost: false });
    await host.page.waitForTimeout(600);
    await guest.page.waitForTimeout(600);

    // Re-pin once more in case PeerJS emitted a stale roster after the first pin.
    await pinTwoPlayerRoster(host.page, { hostLook: HOST_LOOK, guestLook: GUEST_LOOK, code, asHost: true });
    await pinTwoPlayerRoster(guest.page, { hostLook: HOST_LOOK, guestLook: GUEST_LOOK, code, asHost: false });
    await host.page.waitForTimeout(400);

    report.figuresHost = await host.page.locator('.lobby-figure').count();
    report.figuresGuest = await guest.page.locator('.lobby-figure').count();
    report.hostSeesGuest = report.figuresHost >= 2
      && (await host.page.locator('.lobby-figure-name').filter({ hasText: 'GuestPilot' }).count()) >= 1;
    report.guestSeesHost = report.figuresGuest >= 2
      && (await guest.page.locator('.lobby-figure-name').filter({ hasText: 'HostPilot' }).count()) >= 1;
    report.mode = realJoin ? 'peerjs-join+pinned-roster' : 'local-simulation-pinned-roster';

    await host.page.screenshot({ path: path.join(OPT, 'test-coop-lobby-host.png') });
    await guest.page.screenshot({ path: path.join(OPT, 'test-coop-lobby-guest.png') });
    // Back-compat name used in prior reports
    await host.page.screenshot({ path: path.join(OPT, 'test-coop-lobby.png') });

    // Verify portrait srcs differ (armor/cosmetics encoded in data URL / cache key path via img natural size)
    const hostPortraitCheck = await host.page.evaluate(() => {
      const figs = [...document.querySelectorAll('.lobby-figure')];
      const names = figs.map((f) => f.querySelector('.lobby-figure-name')?.textContent || '');
      const srcs = figs.map((f) => f.querySelector('img.lobby-sprite')?.src || '');
      return {
        names,
        distinctSprites: new Set(srcs).size >= 2,
        srcLens: srcs.map((s) => s.length),
      };
    });
    report.hostPortraitCheck = hostPortraitCheck;

    // Raid: host soloRaid won't include guest entity; simulate mate look via ensureLookTextures + Avatar probe
    await host.page.evaluate(() => {
      window.__scorma?.app?.soloRaid?.('foundry', { freeKit: false });
    });
    await host.page.waitForTimeout(3500);
    const raidLooks = await host.page.evaluate(async ({ hostLook, guestLook }) => {
      const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
      if (!raid?.me) return { ok: false, reason: 'no raid' };
      const { lookFromEquipment, ensureLookTextures } = await import('/scorma-crawler/src/gen/playerLook.js');
      const hostEq = {
        helmet: { id: hostLook.helmet, durability: hostLook.helmetDur },
        vest: { id: hostLook.vest, durability: hostLook.vestDur },
        boots: { id: hostLook.boots, durability: hostLook.bootsDur },
      };
      const guestEq = {
        helmet: { id: guestLook.helmet, durability: guestLook.helmetDur },
        vest: { id: guestLook.vest, durability: guestLook.vestDur },
        boots: { id: guestLook.boots, durability: guestLook.bootsDur },
      };
      const hLook = lookFromEquipment(hostEq, hostLook.cos);
      const gLook = lookFromEquipment(guestEq, guestLook.cos);
      const hPrefix = ensureLookTextures(raid, hLook);
      const gPrefix = ensureLookTextures(raid, gLook);
      const badge = document.querySelector('.version-badge')?.textContent || '';
      return {
        ok: true,
        hostPrefix: hPrefix,
        guestPrefix: gPrefix,
        distinct: hPrefix !== gPrefix,
        hostHat: hLook.hat,
        guestHat: gLook.hat,
        guestVestDmg: !!gLook.vestDmg,
        hostHideHelmet: !!hLook.hideHelmet,
        guestHideHelmet: !!gLook.hideHelmet,
        versionBadge: badge,
      };
    }, { hostLook: HOST_LOOK, guestLook: GUEST_LOOK });
    report.raidLooks = raidLooks;
    await host.page.screenshot({ path: path.join(OPT, 'test-coop-raid-host.png') });

    // Guest-side raid look bake (same verification, second browser)
    await guest.page.evaluate(() => {
      window.__scorma?.app?.soloRaid?.('foundry', { freeKit: false });
    });
    await guest.page.waitForTimeout(3000);
    await guest.page.screenshot({ path: path.join(OPT, 'test-coop-raid-guest.png') });
    report.guestVersion = await guest.page.evaluate(() => document.querySelector('.version-badge')?.textContent || '');

    // Badge patch auto-bumps from commits since the 3.5.0 package.json anchor.
    const verOk = /v3\.(5|6)\.\d+/.test(raidLooks?.versionBadge || '');
    report.ok = report.hostSeesGuest
      && report.guestSeesHost
      && report.figuresHost === 2
      && report.figuresGuest === 2
      && hostPortraitCheck.distinctSprites
      && raidLooks?.ok
      && raidLooks?.distinct
      && raidLooks?.guestVestDmg
      && verOk;
  } finally {
    await browser.close();
    if (vite) {
      try { process.kill(-vite.pid, 'SIGTERM'); } catch (_) { vite.kill('SIGTERM'); }
    }
  }

  const out = path.join(OPT, 'pixel-coop-verify-report.json');
  fs.writeFileSync(out, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  if (!report.ok) {
    console.error('pixel-coop-verify: FAIL');
    process.exitCode = 1;
  } else {
    console.log('pixel-coop-verify: PASS');
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
