// @ts-check
/**
 * Raid-event multiplayer message routing shared by RaidNetSync and Node co-op tests.
 * @param {any} scene Raid scene (RaidEvents + optional findRemote from RaidNetSync)
 * @param {any} m Incoming message
 * @param {string | null} [from] Sender player id when routed from net.send
 */
export function handleRaidEventNetMessage(scene, m, from = null) {
  if (!m?.t || !scene) return;
  switch (m.t) {
    case 'raidEvent':
      if (m.state) scene.applyRaidEventSnap?.(m.state);
      break;
    case 'raidEventClaim':
      if (!scene.isAuthority) return;
      {
        const joinSeq = scene.findRemote?.(from, m.joinKey)?.joinSeq ?? m.joinKey;
        scene.hostApproveSupplyClaim?.({
          from,
          joinKey: m.joinKey ?? joinSeq ?? 0,
          txId: m.txId,
          eventId: m.eventId,
          ammoType: m.ammoType,
        });
      }
      break;
    case 'raidEventTrade':
      if (!scene.isAuthority) return;
      scene.hostApproveMerchantTrade?.({
        from,
        joinKey: m.joinKey ?? 0,
        txId: m.txId,
        eventId: m.eventId,
        offerId: m.offerId,
        paymentRows: m.payment,
      });
      break;
    case 'raidEventResult':
      if (m.txId) scene.applyRaidEventResult?.(m);
      break;
    case 'raidEventAck':
      scene.handleRaidEventAck?.(m, from);
      break;
    case 'raidEventTxStatus':
      if (!scene.isAuthority) return;
      {
        const rec = scene.raidEvent?.trades?.[m.txId];
        if (rec?.result) scene.sendRaidEventResult?.(from, rec.result);
      }
      break;
    case 'raidEventLedgerReq':
      scene.submitRaidEventLedgerReport?.();
      break;
    case 'raidEventLedger':
      if (!scene.isAuthority) return;
      scene.mergeRaidEventLedgerFromMigration?.([{ playerId: from, applied: m.applied || [] }]);
      break;
    default:
      break;
  }
}