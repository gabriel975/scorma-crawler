import {
  deployFoundryParty, assertWebRTC, mountCoopEventOnHost, placePlayerNearEvent,
  openMerchantViaInteract, seedMerchantStock, merchantSelectOffer, merchantAutoFillAndConfirm,
  inventoryFingerprint,
} from '../lib.mjs';

export const id = 'merchant_trades_2p';

export async function run(browser) {
  const errors = [];
  const players = 2;
  const { pages, host, guests } = await deployFoundryParty(browser, ['MerchHost', 'MerchGuest']);
  const guest = guests[0];
  try {
    await assertWebRTC([['host', host], ['guest', guest]], errors, id);
    await mountCoopEventOnHost(host, { type: 'traveling_merchant', eventId: 'merch2p' });
    await guest.waitForFunction(
      () => !!window.__scorma?.game?.scene?.getScene?.('Raid')?.raidEvent,
      { timeout: 12000 },
    );

    const beforeHost = await inventoryFingerprint(host);
    const beforeGuest = await inventoryFingerprint(guest);

    for (const p of pages) {
      await seedMerchantStock(p, 240);
      await placePlayerNearEvent(p, 28);
    }

    // Host trade offer o0
    await openMerchantViaInteract(host);
    await merchantSelectOffer(host, 0);
    await merchantAutoFillAndConfirm(host);

    // Guest same offer o0 (allowed once per player)
    await openMerchantViaInteract(guest);
    await merchantSelectOffer(guest, 0);
    await merchantAutoFillAndConfirm(guest);

    // Underpay: guest open again, confirm without auto-fill
    await seedMerchantStock(guest, 5);
    await openMerchantViaInteract(guest);
    await merchantSelectOffer(guest, 1);
    const underDisabled = await guest.evaluate(() => {
      const btn = [...document.querySelectorAll('.raid-event-merchant .rem-actions button')].find((b) => /confirm/i.test(b.textContent));
      return btn?.disabled;
    });
    if (!underDisabled) errors.push('merchant: underpay confirm should be disabled');
    await guest.evaluate(() => document.querySelector('.raid-event-merchant button.ghost, .raid-event-merchant .rem-actions button')?.click());

    // Second full trade guest offer o1
    await seedMerchantStock(guest, 200);
    await openMerchantViaInteract(guest);
    await merchantSelectOffer(guest, 1);
    await merchantAutoFillAndConfirm(guest);

    // Third trade should fail (2 trade limit)
    await seedMerchantStock(guest, 200);
    await openMerchantViaInteract(guest);
    await merchantSelectOffer(guest, 2);
    await guest.evaluate(() => {
      const auto = [...document.querySelectorAll('.raid-event-merchant button')].find((b) => /auto-fill/i.test(b.textContent || ''));
      auto?.click();
    });
    await guest.waitForTimeout(200);
    await guest.evaluate(() => {
      const btn = [...document.querySelectorAll('.raid-event-merchant .rem-actions button')].find((b) => /confirm/i.test(b.textContent));
      btn?.click();
    });
    await guest.waitForTimeout(800);
    const trade3 = await guest.evaluate(() => {
      const raid = window.__scorma.game.scene.getScene('Raid');
      const jk = raid.roster?.find((r) => r.id === raid.myId)?.joinSeq ?? 0;
      return raid.raidEvent?.playerUsed?.[jk]?.trades ?? 0;
    });
    if (trade3 > 2) errors.push(`merchant: guest trades ${trade3} > 2`);

    const afterHost = await inventoryFingerprint(host);
    const afterGuest = await inventoryFingerprint(guest);
    if (beforeHost === afterHost) errors.push('merchant: host inventory unchanged');
    if (beforeGuest === afterGuest) errors.push('merchant: guest inventory unchanged');

    const status = errors.length ? 'fail' : 'pass';
    return { id, status, players, webrtc: true, errors, detail: errors.join('; ') };
  } finally {
    for (const p of pages) await p.close();
  }
}