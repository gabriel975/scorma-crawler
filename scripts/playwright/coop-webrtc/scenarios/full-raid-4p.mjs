import {
  deployFoundryParty, assertWebRTC, holdInteract, flushRaidPositions,
} from '../lib.mjs';

export const id = 'four_player_full_raid';

export async function run(browser) {
  const errors = [];
  const names = ['Raid4H', 'Raid4G1', 'Raid4G2', 'Raid4G3'];
  const { pages, host } = await deployFoundryParty(browser, names);
  try {
    await assertWebRTC(pages.map((p, i) => [i === 0 ? 'host' : `g${i}`, p]), errors, id);
    const guest = pages[1];
    await guest.evaluate(() => {
      const raid = window.__scorma.game.scene.getScene('Raid');
      raid.training = false;
      raid.onLocalZeroHp('enemy');
    });
    const downed = await guest.evaluate(() => window.__scorma.game.scene.getScene('Raid').me.downed);
    if (!downed) errors.push('4p-raid: guest not downed');

    const hostPage = host;
    const downedId = await guest.evaluate(() => window.__scorma?.net?.myId);
    await guest.evaluate(() => {
      const raid = window.__scorma.game.scene.getScene('Raid');
      for (let i = 0; i < 4; i++) raid.netTick?.();
    });
    await hostPage.waitForFunction((id) => !!window.__scorma?.game?.scene?.getScene?.('Raid')?.remote?.get(id)?.downed, downedId, { timeout: 12000 });
    await flushRaidPositions(pages);
    await hostPage.evaluate((downedId) => {
      const raid = window.__scorma.game.scene.getScene('Raid');
      const g = raid.remote?.get(downedId)
        || [...(raid.remote?.values() || [])].find((rp) => rp.downed);
      if (!g) return;
      raid.me.sprite.setPosition(g.x, g.y);
      raid.me.x = g.x;
      raid.me.y = g.y;
      raid.los = () => true;
    }, downedId);
    await flushRaidPositions(pages);
    await hostPage.waitForFunction((id) => {
      const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
      const g = raid?.remote?.get(id);
      return g?.downed && Math.hypot(raid.me.x - g.x, raid.me.y - g.y) < 28;
    }, downedId, { timeout: 15000 });
    await holdInteract(hostPage, 5.5);
    await guest.waitForFunction(
      () => !window.__scorma?.game?.scene?.getScene?.('Raid')?.me?.downed,
      null,
      { timeout: 12000 },
    ).catch(() => {});

    const revived = await guest.evaluate(() => !window.__scorma.game.scene.getScene('Raid').me.downed);
    if (!revived) errors.push('4p-raid: revive via hold-E failed');

    for (const p of pages) {
      await p.evaluate(() => {
        const raid = window.__scorma.game.scene.getScene('Raid');
        raid.training = false;
        raid.extractLocal('Waypoint');
      });
    }
    await pages[0].waitForSelector('button:has-text("Back to party")', { timeout: 40000 });
    for (const p of pages) await p.getByRole('button', { name: /Back to party/i }).click();
    await pages[0].waitForSelector('.party-code-val', { timeout: 25000 });

    const inParty = await pages[0].evaluate(() => window.__scorma?.net?.connected && window.__scorma?.net?.roster?.length === 4);
    if (!inParty) errors.push('4p-raid: party not intact after extract');

    await pages[0].screenshot({ path: `${process.env.SCORMA_COOP_ART || '/opt/cursor/artifacts'}/coop-four-player-extract-party.png` });

    return { id, status: errors.length ? 'fail' : 'pass', players: 4, webrtc: true, errors, detail: revived ? 'down/revive+extract' : 'revive failed' };
  } finally {
    for (const p of pages) await p.close();
  }
}