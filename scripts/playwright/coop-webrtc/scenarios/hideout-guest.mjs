import {
  openLobby, hostRoom, joinRoom, hostHideoutSave, pageUrl,
} from '../lib.mjs';

export const id = 'hideout_guest_view';

export async function run(browser) {
  const errors = [];
  const hostPage = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const guestPage = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  try {
    await openLobby(hostPage, 'HideHost', { save: hostHideoutSave('HideHost') });
    await openLobby(guestPage, 'HideGuest');
    const code = await hostRoom(hostPage);
    await joinRoom(guestPage, code);
    await guestPage.waitForFunction(
      () => window.__scorma?.net?.hostHideoutSnap?.revision === 42,
      { timeout: 15000 },
    );
    await hostPage.evaluate(() => {
      const stash = window.__scorma.getStashScreen?.();
      stash.tab = 'lobby';
      stash.render();
    });
    await guestPage.evaluate(() => {
      const stash = window.__scorma.getStashScreen?.();
      stash.tab = 'lobby';
      stash.render();
    });
    await guestPage.waitForFunction(() => document.getElementById('app')?.classList.contains('hub-hideout'), { timeout: 15000 });

    const snap = await guestPage.evaluate(() => {
      const net = window.__scorma?.net;
      const msg = net?.hostHideoutSnap;
      return {
        revision: msg?.revision,
        upgrades: msg?.upgrades,
        decor: Object.keys(msg?.decorPlaced || {}).length,
        bench2: msg?.upgrades?.bench_2,
        trophyWall: msg?.trophyWallUp,
      };
    });
    if (snap.revision !== 42) errors.push(`hideout-guest: revision ${snap.revision}`);
    if (!snap.bench2) errors.push('hideout-guest: missing host bench_2 upgrade on guest snap');
    if (snap.decor < 1) errors.push('hideout-guest: decor not replicated');

    await guestPage.screenshot({ path: `${process.env.SCORMA_COOP_ART || '/opt/cursor/artifacts'}/coop-hideout-guest-view.png` });
    return { id, status: errors.length ? 'fail' : 'pass', players: 2, webrtc: true, errors, detail: JSON.stringify(snap) };
  } finally {
    await hostPage.close();
    await guestPage.close();
  }
}