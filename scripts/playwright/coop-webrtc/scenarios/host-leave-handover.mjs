import {
  openLobby, hostRoom, joinRoom, readyUp, setMap, hostDeploy, waitRaid,
  mountCoopEventOnHost, holdInteract, placePlayerNearEvent, openMerchantViaInteract,
  seedMerchantStock, merchantSelectOffer, pageUrl, deployFoundryParty,
} from '../lib.mjs';

export const id = 'host_leave_handover';

async function raidEventState(page) {
  return page.evaluate(() => {
    const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
    const ev = raid?.raidEvent;
    return {
      eventId: ev?.id,
      phase: ev?.phase,
      spawnedNoise: ev?.spawnedNoise,
      usedKeys: Object.keys(ev?.playerUsed || {}),
      enemyCount: raid?.enemies?.size ?? 0,
    };
  });
}

export async function run(browser) {
  const errors = [];
  const sub = [];

  const becameAuthority = async (page, ms = 45000) => {
    await page.waitForFunction(
      () => {
        const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
        return window.__scorma?.net?.isHost || !!raid?.isAuthority;
      },
      null,
      { timeout: ms },
    );
  };

  // Lobby transfer before deploy
  try {
    const hostPage = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const g1 = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    g1.setDefaultTimeout(120000);
    await openLobby(hostPage, 'XferHost');
    await openLobby(g1, 'XferG1');
    const code = await hostRoom(hostPage);
    await joinRoom(g1, code);
    await hostPage.evaluate(() => {
      const stash = window.__scorma?.getStashScreen?.();
      const net = window.__scorma?.net;
      const next = (net?.roster || []).find((r) => !r.host);
      if (!stash || !next) throw new Error('promote target missing');
      stash.promotePeer(next);
    });
    await hostPage.getByRole('button', { name: /^Promote$/i }).click();
    await g1.waitForFunction(() => window.__scorma?.net?.isHost, null, { timeout: 45000 });
    const newHost = await g1.evaluate(() => window.__scorma?.net?.isHost);
    if (!newHost) errors.push('handover: guest did not become host');
    sub.push(['transfer_lobby_before_raid', newHost ? 'pass' : 'fail']);
    await hostPage.close();
    await g1.close();
  } catch (e) {
    errors.push(`transfer-lobby: ${e?.message || e}`);
    sub.push(['transfer_lobby_before_raid', 'fail']);
  }

  // Host disconnect before event in raid
  try {
    const { pages, host, guests } = await deployFoundryParty(browser, ['DiscHost', 'DiscGuest']);
    const guest = guests[0];
    guest.setDefaultTimeout(120000);
    try {
      const pre = await raidEventState(guest);
      await host.close();
      await becameAuthority(guest);
      await mountCoopEventOnHost(guest, { type: 'supply_drop', eventId: 'after_host_drop' });
      const post = await raidEventState(guest);
      if (!post.eventId) errors.push('host-drop-pre-event: no event on new host');
      sub.push(['host_disconnect_before_event', post.eventId ? 'pass' : 'fail']);
    } finally {
      await guest.close();
      await host.close().catch(() => {});
      for (const p of pages.slice(1)) await p.close().catch(() => {});
    }
  } catch (e) {
    errors.push(`host-disconnect-pre-event: ${e?.message || e}`);
    sub.push(['host_disconnect_before_event', 'fail']);
  }

  // During supply drop
  try {
    const { pages, host, guests } = await deployFoundryParty(browser, ['SupH', 'SupG']);
    const guest = guests[0];
    guest.setDefaultTimeout(120000);
    try {
      await mountCoopEventOnHost(host, { type: 'supply_drop', eventId: 'supply_drop_leave' });
      await placePlayerNearEvent(host, 28);
      await host.close();
      await becameAuthority(guest);
      const st = await raidEventState(guest);
      if (st.eventId !== 'supply_drop_leave') errors.push('host-drop-during-supply: event lost');
      const noise1 = st.spawnedNoise;
      await placePlayerNearEvent(guest, 28);
      await holdInteract(guest, 1.2);
      const st2 = await raidEventState(guest);
      if (st2.spawnedNoise > noise1 + 20) errors.push('host-drop-during-supply: extra enemy spawn spike');
      sub.push(['host_disconnect_during_supply', st.eventId === 'supply_drop_leave' ? 'pass' : 'fail']);
    } finally {
      await guest.close();
      await host.close().catch(() => {});
      for (const p of pages.slice(1)) await p.close().catch(() => {});
    }
  } catch (e) {
    errors.push(`host-disconnect-during-supply: ${e?.message || e}`);
    sub.push(['host_disconnect_during_supply', 'fail']);
  }

  // During merchant + pending trade UI
  try {
    const { pages, host, guests } = await deployFoundryParty(browser, ['MerchH', 'MerchG']);
    const guest = guests[0];
    guest.setDefaultTimeout(120000);
    try {
      await mountCoopEventOnHost(host, { type: 'traveling_merchant', eventId: 'merch_leave' });
      await seedMerchantStock(guest, 200);
      await openMerchantViaInteract(guest);
      await merchantSelectOffer(guest, 0);
      await guest.evaluate(() => {
        const auto = [...document.querySelectorAll('.raid-event-merchant button')].find((b) => /auto-fill/i.test(b.textContent || ''));
        auto?.click();
      });
      await host.close();
      await becameAuthority(guest);
      const st = await raidEventState(guest);
      if (st.eventId !== 'merch_leave') errors.push('host-drop-merchant: event lost');
      sub.push(['host_disconnect_during_merchant', st.eventId === 'merch_leave' ? 'pass' : 'fail']);
    } finally {
      await guest.close();
      await host.close().catch(() => {});
      for (const p of pages.slice(1)) await p.close().catch(() => {});
    }
  } catch (e) {
    errors.push(`host-disconnect-during-merchant: ${e?.message || e}`);
    sub.push(['host_disconnect_during_merchant', 'fail']);
  }

  const status = errors.length ? 'fail' : 'pass';
  return {
    id,
    status,
    players: 2,
    webrtc: true,
    errors,
    detail: sub.map(([k, v]) => `${k}:${v}`).join(', '),
  };
}