import {
  deployFoundryParty, inventoryFingerprint, readyUp, hostDeploy, waitRaid, openLobby, joinRoom,
} from '../lib.mjs';

export const id = 'deep_dive_coop_2p';

export async function run(browser) {
  const errors = [];
  const { pages, host, guests } = await deployFoundryParty(browser, ['DDHost', 'DDGuest'], {
    deepDive: true,
    query: 'seed=4242',
  });
  const guest = guests[0];
  try {
    const d1h = await host.evaluate(() => window.__scorma.game.scene.getScene('Raid').deepDive?.depth);
    const d1g = await guest.evaluate(() => window.__scorma.game.scene.getScene('Raid').deepDive?.depth);
    if (d1h !== 1 || d1g !== 1) errors.push(`deep-dive: expected depth 1, host=${d1h} guest=${d1g}`);

    await host.evaluate(() => window.__scorma.game.scene.getScene('Raid').offerDeepDiveExtract('Waypoint'));
    await host.getByRole('button', { name: /Descend Deeper/i }).click();
    await host.waitForFunction(() => window.__scorma?.game?.scene?.getScene?.('Raid')?.deepDive?.depth >= 2, { timeout: 45000 });
    await guest.waitForFunction(() => window.__scorma?.game?.scene?.getScene?.('Raid')?.deepDive?.depth >= 2, { timeout: 45000 });

    await host.evaluate(() => window.__scorma.game.scene.getScene('Raid').extractLocal('Waypoint'));
    await guest.evaluate(() => {
      const raid = window.__scorma.game.scene.getScene('Raid');
      if (!raid.me.extracted) raid.extractLocal('Waypoint');
    });
    await host.waitForSelector('button:has-text("Back to party")', { timeout: 35000 });
    await host.getByRole('button', { name: /Back to party/i }).click();
    await guest.getByRole('button', { name: /Back to party/i }).click();
    await host.waitForSelector('.party-code-val', { timeout: 20000 });

    await host.evaluate(() => {
      const stash = window.__scorma.getStashScreen?.();
      stash.deepDiveMode = false;
      stash.render();
    });
    for (const p of pages) await readyUp(p);
    await hostDeploy(host);
    for (const p of pages) await waitRaid(p);
    const leftover = await host.evaluate(() => window.__scorma.game.scene.getScene('Raid').deepDive);
    if (leftover?.active) errors.push('deep-dive: second raid still has deepDive active');
  } finally {
    for (const p of pages) await p.close();
  }
  return { id, status: errors.length ? 'fail' : 'pass', players: 2, webrtc: true, errors, detail: errors.join('; ') };
}