import {
  openLobby, hostRoom, joinRoom, readyUp, hostDeploy, waitRaid,
  mountCoopEventOnHost, deployFoundryParty, pageUrl,
} from '../lib.mjs';

export const id = 'guest_disconnect_reconnect_mid_event';

/** Mid-raid stash rejoin is unsafe (no raid `start` replay); keep clear reject until host syncs state on rejoin. */
export async function run(browser) {
  const errors = [];
  const { pages, host, guests } = await deployFoundryParty(browser, ['ReHost', 'ReGuest']);
  const guest = guests[0];
  let code = '';
  let playerSees = '';
  try {
    code = await host.evaluate(() => window.__scorma?.net?.code || document.querySelector('.party-code-val')?.textContent?.trim());
    await mountCoopEventOnHost(host, { type: 'supply_drop', eventId: 'rejoin_ev' });
    await guest.waitForFunction(() => window.__scorma?.game?.scene?.getScene?.('Raid')?.raidEvent?.id === 'rejoin_ev', { timeout: 15000 });
    await guest.close();

    const rePage = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await openLobby(rePage, 'ReJoin2', { query: 'seed=9001' });
    await rePage.getByRole('button', { name: 'Join Room' }).click();
    await rePage.locator('input.field').fill(code);
    await rePage.getByRole('button', { name: 'Join', exact: true }).click();
    await rePage.waitForFunction(
      () => /raid already in progress|could not connect|timed out/i.test(document.body?.innerText || ''),
      { timeout: 25000 },
    );
    playerSees = await rePage.evaluate(() => {
      const text = document.body?.innerText || '';
      const m = text.match(/raid already in progress[^\n]*/i)
        || text.match(/could not connect[^\n]*/i)
        || text.match(/timed out[^\n]*/i);
      return {
        line: m ? m[0] : '',
        stash: !!document.querySelector('.stash'),
        blank: text.length < 30,
        canvas: !!document.querySelector('canvas'),
      };
    });
    await rePage.screenshot({ path: `${process.env.SCORMA_COOP_ART || '/opt/cursor/artifacts'}/coop-rejoin-mid-raid-rejected.png` });
    if (!/raid already in progress/i.test(playerSees.line)) {
      errors.push(`rejoin: expected raid-in-progress message, got "${playerSees.line}"`);
    }
    if (!playerSees.stash || playerSees.blank) errors.push('rejoin: blank screen or missing stash hub');
    await rePage.close();
  } finally {
    await host.close();
  }

  const status = errors.length ? 'fail' : 'pass';
  return {
    id,
    status,
    players: 2,
    webrtc: true,
    errors,
    detail: `UI rejoin unsupported — player sees: ${playerSees.line || 'n/a'}`,
  };
}