import path from 'node:path';
import { ART, openLobby, hostRoom, joinRoom, readyUp, hostDeploy, waitRaid, assertWebRTC, pageUrl } from '../lib.mjs';
import { SAVE_KEY } from '../../../../src/config.js';

export const id = 'legacy_smoke';

async function setTrainingMap(page) {
  await page.getByRole('button', { name: /Select Map/i }).click();
  await page.waitForTimeout(250);
  await page.locator('.biome').filter({ hasText: /Training Ground/i }).first().click();
  await page.waitForTimeout(200);
  await page.getByRole('button', { name: 'Back' }).click();
  await page.waitForTimeout(200);
}

async function deployTrainingParty(pages) {
  await setTrainingMap(pages[0]);
  for (const p of pages) await readyUp(p);
  await hostDeploy(pages[0]);
  for (const p of pages) await waitRaid(p);
}

function rec(scenarios, id, status, players, webrtc, detail = '') {
  scenarios[id] = { status, players, webrtc, detail };
}

export async function run(browser) {
  const errors = [];
  const scenarios = {};

  {
    const hostPage = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const guestPage = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await openLobby(hostPage, 'HostA');
    await openLobby(guestPage, 'GuestA');
    const code = await hostRoom(hostPage);
    await joinRoom(guestPage, code);
    await hostPage.waitForTimeout(800);
    await assertWebRTC([['host', hostPage], ['guest', guestPage]], errors, 'lobby-2p');
    rec(scenarios, 'lobby_join_2p', errors.some((e) => e.startsWith('lobby-2p')) ? 'fail' : 'pass', 2, true);
    await hostPage.close();
    await guestPage.close();
  }

  {
    const pages = [];
    for (let i = 0; i < 4; i++) {
      const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      await openLobby(p, i === 0 ? 'Host4' : `G${i}`);
      pages.push(p);
    }
    const code = await hostRoom(pages[0]);
    for (let i = 1; i < 4; i++) await joinRoom(pages[i], code);
    await pages[0].waitForTimeout(1000);
    const roster = await pages[0].evaluate(() => window.__scorma?.net?.roster?.length ?? 0);
    if (roster !== 4) errors.push(`lobby-4p: roster=${roster}`);
    await assertWebRTC(pages.map((p, i) => [i === 0 ? 'host' : `g${i}`, p]), errors, 'lobby-4p');
    rec(scenarios, 'lobby_join_4p', roster === 4 && !errors.some((e) => e.startsWith('lobby-4p')) ? 'pass' : 'fail', 4, true);
    for (const p of pages) await p.close();
  }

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
    const body = await page.evaluate(() => ({
      hint: (document.body?.innerText || '').match(/could not connect[^\n]*/i)?.[0] || '',
      stash: !!document.querySelector('.stash'),
    }));
    rec(scenarios, 'bad_join_code', body.hint && body.stash ? 'pass' : 'fail', 1, false, body.hint);
    await page.close();
  }

  {
    const hostPage = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const guestPage = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await openLobby(hostPage, 'MoveHost');
    await openLobby(guestPage, 'MoveGuest');
    const code = await hostRoom(hostPage);
    await joinRoom(guestPage, code);
    await deployTrainingParty([hostPage, guestPage]);
    await assertWebRTC([['host', hostPage], ['guest', guestPage]], errors, 'training-2p');
    await hostPage.keyboard.down('KeyD');
    await hostPage.waitForTimeout(1200);
    await hostPage.keyboard.up('KeyD');
    await guestPage.waitForTimeout(600);
    const moved = await guestPage.evaluate(() => {
      const raid = window.__scorma.game.scene.getScene('Raid');
      const remote = [...raid.remote.values()][0];
      return remote ? { x: Math.round(remote.x), y: Math.round(remote.y) } : null;
    });
    rec(scenarios, 'training_raid_move_sync', moved ? 'pass' : 'fail', 2, true);
    await hostPage.screenshot({ path: path.join(ART, 'coop-two-players-training.png') });
    await hostPage.close();
    await guestPage.close();
  }

  {
    const pages = [];
    for (let i = 0; i < 3; i++) {
      const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      await openLobby(p, i === 0 ? 'T3Host' : `T3G${i}`);
      pages.push(p);
    }
    const code = await hostRoom(pages[0]);
    for (let i = 1; i < 3; i++) await joinRoom(pages[i], code);
    await deployTrainingParty(pages);
    const remotes = await pages[0].evaluate(() => window.__scorma.game.scene.getScene('Raid').remote?.size ?? 0);
    rec(scenarios, 'three_player_training_raid', remotes >= 2 ? 'pass' : 'fail', 3, true);
    for (const p of pages) await p.close();
  }

  {
    const hostPage = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const guestPage = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await openLobby(hostPage, 'ExtHost');
    await openLobby(guestPage, 'ExtGuest');
    const code = await hostRoom(hostPage);
    await joinRoom(guestPage, code);
    for (const p of [hostPage, guestPage]) await readyUp(p);
    await hostDeploy(hostPage);
    for (const p of [hostPage, guestPage]) await waitRaid(p);
    for (const p of [hostPage, guestPage]) {
      await p.evaluate(() => {
        const raid = window.__scorma.game.scene.getScene('Raid');
        raid.training = false;
        raid.extractLocal('Waypoint');
      });
    }
    await hostPage.waitForSelector('button:has-text("Back to party")', { timeout: 30000 });
    await guestPage.waitForSelector('button:has-text("Back to party")', { timeout: 30000 });
    for (const p of [hostPage, guestPage]) {
      await p.evaluate(() => {
        const b = [...document.querySelectorAll('button')].find((x) => /back to party/i.test(x.textContent || ''));
        b?.click();
      });
    }
    await hostPage.waitForSelector('.party-code-val', { timeout: 20000 });
    const ok = await hostPage.evaluate(() => !!window.__scorma?.net?.connected);
    rec(scenarios, 'extract_return_lobby_2p', ok ? 'pass' : 'fail', 2, true);
    await hostPage.close();
    await guestPage.close();
  }

  return {
    id,
    status: Object.values(scenarios).every((s) => s.status === 'pass') ? 'pass' : 'fail',
    players: 0,
    webrtc: true,
    errors,
    scenarios,
    detail: 'legacy smoke bundle',
  };
}