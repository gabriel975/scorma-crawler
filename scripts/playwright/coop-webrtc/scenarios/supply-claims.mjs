import {
  deployFoundryParty, mountCoopEventOnHost, holdInteract, placePlayerNearEvent,
  inventoryFingerprint, assertWebRTC, pinRaidEventClock, flushRaidPositions, waitRemotesNearEvent,
} from '../lib.mjs';

export const id = 'supply_claims';

async function claimScenario(browser, n, errors) {
  const names = ['SHost', ...Array.from({ length: n - 1 }, (_, i) => `SG${i + 1}`)];
  const { pages, host, guests } = await deployFoundryParty(browser, names);
  try {
    await assertWebRTC(pages.map((p, i) => [i === 0 ? 'host' : `g${i}`, p]), errors, `${id}-${n}p`);
    const fpsBefore = [];
    for (const p of pages) fpsBefore.push(await inventoryFingerprint(p));
    await mountCoopEventOnHost(host, { type: 'supply_drop', eventId: `supply_${n}p` });
    await host.waitForFunction((need) => {
      const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
      return (raid?.remote?.size ?? 0) >= need;
    }, n - 1, { timeout: 25000 });
    for (const p of pages) {
      await p.waitForFunction(() => window.__scorma?.game?.scene?.getScene?.('Raid')?.raidEvent, { timeout: 12000 });
      await pinRaidEventClock(p);
      await placePlayerNearEvent(p, 28);
    }
    await flushRaidPositions(pages);
    await waitRemotesNearEvent(host, n - 1);
    await Promise.all(pages.map((p) => holdInteract(p, 1.2)));
    for (let i = 0; i < pages.length; i++) {
      try {
        await pages[i].waitForFunction(() => {
          const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
          const jk = raid?.roster?.find((r) => r.id === raid.myId)?.joinSeq ?? 0;
          return !!raid?.raidEvent?.playerUsed?.[jk]?.supplyClaimed;
        }, { timeout: 15000 });
      } catch (_) {
        errors.push(`${id}-${n}p: player${i} supply not marked claimed`);
      }
    }
    const fpsAfter = [];
    for (const p of pages) fpsAfter.push(await inventoryFingerprint(p));
    for (let i = 0; i < pages.length; i++) {
      if (fpsBefore[i] === fpsAfter[i]) errors.push(`${id}-${n}p: player${i} inventory unchanged after claim`);
    }
    // Second claim attempt should not duplicate
    const fp2 = await inventoryFingerprint(pages[0]);
    await holdInteract(pages[0], 1);
    const fp3 = await inventoryFingerprint(pages[0]);
    if (fp2 !== fp3) errors.push(`${id}-${n}p: duplicate claim changed inventory`);
    return errors.length === 0;
  } finally {
    for (const p of pages) await p.close();
  }
}

export async function run(browser) {
  const errors = [];
  for (const n of [2, 3]) {
    await claimScenario(browser, n, errors);
  }
  const stress4 = Math.max(1, parseInt(process.env.SCORMA_COOP_STRESS_4P || '1', 10) || 1);
  for (let run = 0; run < stress4; run++) {
    const ok = await claimScenario(browser, 4, errors);
    if (!ok && stress4 > 1) {
      errors.push(`supply_claims-4p-stress: failed on run ${run + 1}/${stress4}`);
    }
  }

  // full bag then retry
  const { pages, host, guests } = await deployFoundryParty(browser, ['BagHost', 'BagGuest']);
  try {
    await mountCoopEventOnHost(host, { type: 'supply_drop', eventId: 'supply_full' });
    const guest = guests[0];
    await guest.evaluate(() => {
      const raid = window.__scorma.game.scene.getScene('Raid');
      const inv = raid.me.inv;
      inv.ensureBagSlots();
      for (let i = 0; i < inv.slots(); i++) {
        inv.bag[i] = { uid: `f${i}`, id: 'c_bandage', qty: 1 };
      }
    });
    const before = await inventoryFingerprint(guest);
    await placePlayerNearEvent(guest, 28);
    await holdInteract(guest, 1.2);
    const after = await inventoryFingerprint(guest);
    if (before !== after) errors.push('supply-full-bag: inventory changed');
    const claimed = await guest.evaluate(() => {
      const raid = window.__scorma.game.scene.getScene('Raid');
      const jk = raid.roster?.find((r) => r.id === raid.myId)?.joinSeq ?? 0;
      return !!raid.raidEvent?.playerUsed?.[jk]?.supplyClaimed;
    });
    if (claimed) errors.push('supply-full-bag: marked claimed');
  } finally {
    for (const p of pages) await p.close();
  }

  const status = errors.length ? 'fail' : 'pass';
  return { id, status, players: 4, webrtc: true, errors, detail: `${errors.length} issues` };
}