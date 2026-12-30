import { openLobby, pageUrl } from '../lib.mjs';

export const id = 'relay_only_no_turn_ux';

/** `relay=force` without TURN cannot complete WebRTC — hub shows a clear error (no blank screen). */
export async function run(browser) {
  const errors = [];
  const guestPage = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  try {
    await openLobby(guestPage, 'RelayGuest', { query: 'relay=force&seed=1' });
    await guestPage.getByRole('button', { name: 'Join Room' }).click();
    await guestPage.locator('input.field').fill('FAKE1');
    const tJoin = Date.now();
    await guestPage.getByRole('button', { name: 'Join', exact: true }).click();
    await guestPage.waitForFunction(
      () => {
        const text = document.body?.innerText || '';
        return /timed out|could not connect|unavailable/i.test(text);
      },
      { timeout: 25000 },
    );
    const elapsed = Date.now() - tJoin;
    const state = await guestPage.evaluate(() => {
      const text = document.body?.innerText || '';
      const hint = (text.match(/timed out[^\n]*/i) || text.match(/could not connect[^\n]*/i) || [])[0] || '';
      return {
        connected: !!window.__scorma?.net?.connected,
        hint,
        stash: !!document.querySelector('.stash'),
        blank: text.length < 25,
        canvas: !!document.querySelector('canvas'),
      };
    });
    if (state.connected) errors.push('relay-only: connected with relay=force only');
    if (!state.hint) errors.push('relay-only: no user-visible connection error');
    if (elapsed > 25000) errors.push(`relay-only: failure took ${elapsed}ms`);
    if (!state.stash || state.blank) errors.push('relay-only: blank or missing hub');
    await guestPage.screenshot({ path: `${process.env.SCORMA_COOP_ART || '/opt/cursor/artifacts'}/coop-relay-only-failure.png` });
    return {
      id,
      status: errors.length ? 'fail' : 'pass',
      players: 1,
      webrtc: true,
      errors,
      detail: state.hint || `elapsed=${elapsed}ms`,
    };
  } finally {
    await guestPage.close();
  }
}