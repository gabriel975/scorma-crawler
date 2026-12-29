// @ts-check
import { h, btn, clear, toast, itemSlot, ui } from './dom.js';
import { ITEMS, itemDef, itemName, itemValue, makeItem } from '../data/items.js';
import {
  merchantOfferPrice, isPaymentItemAllowed, paymentValue, playerJoinKey,
} from '../systems/raidEvents.js';
import { MERCHANT_MAX_TRADES_PER_PLAYER } from '../data/raidEvents.js';
import { autoFillPayment } from '../systems/raidEventInventory.js';

function offerReward(offer) {
  if (!offer) return null;
  if (offer.reward?.id) return offer.reward;
  return makeItem(offer.itemId, offer.qty);
}

/** @param {any} scene @param {any} ev */
export function openRaidEventMerchant(scene, ev) {
  closeRaidEventMerchantUi(scene);
  if (!ev || ev.type !== 'traveling_merchant') return;

  const el = h('div.raid-event-merchant');
  ui().appendChild(el);
  const panel = h('div.rem-panel');
  el.appendChild(panel);
  const state = {
    selectedOffer: ev.offers?.[0]?.offerId || null,
    payment: new Map(),
  };

  function payRows() {
    const rows = [];
    for (const [uid, qty] of state.payment) {
      const f = scene.me.inv.find(uid);
      if (f?.item) rows.push({ uid, id: f.item.id, qty, item: f.item });
    }
    return rows;
  }

  function selectedTotal() {
    return paymentValue(payRows().map((r) => ({ item: r.item, qty: r.qty })), itemValue);
  }

  function render() {
    const liveEv = scene.raidEvent;
    if (!liveEv || liveEv.type !== 'traveling_merchant' || liveEv.phase !== 'active') {
      closeRaidEventMerchantUi(scene);
      return;
    }
    const joinKey = playerJoinKey(scene.roster, scene.myId, scene.solo);
    const used = liveEv.playerUsed?.[joinKey] || {};
    const tradesLeft = MERCHANT_MAX_TRADES_PER_PLAYER - (used.trades || 0);
    const offers = (liveEv.offers || []).map((o) => ({ ...o, reward: offerReward(o) }));
    const selectedOffer = offers.find((o) => o.offerId === state.selectedOffer) || offers[0];

    clear(panel);
    const price = selectedOffer ? merchantOfferPrice(selectedOffer.reward, itemValue) : 0;
    const paid = selectedTotal();

    const body = h('div.rem-body');
    panel.appendChild(h('div.rem-header', h('h3', 'Traveling merchant'), h('p.small.muted', `${Math.max(0, tradesLeft)} trade${tradesLeft === 1 ? '' : 's'} left · raid keeps running`)));

    const offerRow = h('div.rem-offers');
    for (const o of offers) {
      const taken = used[`offer:${o.offerId}`];
      const b = btn(itemName(o.reward), () => {
        if (!taken) { state.selectedOffer = o.offerId; render(); }
      }, taken ? 'ghost' : (state.selectedOffer === o.offerId ? 'primary' : 'ghost'));
      if (taken) b.disabled = true;
      offerRow.appendChild(b);
    }
    body.appendChild(offerRow);

    if (selectedOffer) {
      body.appendChild(h('div.rem-reward', itemSlot(selectedOffer.reward, { size: 40 }), h('span', itemName(selectedOffer.reward)), h('span.muted', `Price ≥ ${price} value`)));
    }

    const bag = h('div.rem-bag.grid');
    const inv = scene.me?.inv;
    for (const it of inv?.bag || []) {
      if (!it) continue;
      const chk = isPaymentItemAllowed(it, inv, { itemDef, ITEMS });
      if (!chk.ok) continue;
      const slot = itemSlot(it, { size: 36 });
      slot.onclick = () => {
        const cur = state.payment.get(it.uid) || 0;
        const next = cur >= it.qty ? 0 : Math.min(it.qty, cur + 1);
        if (next <= 0) state.payment.delete(it.uid);
        else state.payment.set(it.uid, next);
        render();
      };
      const sel = state.payment.get(it.uid);
      if (sel) slot.appendChild(h('span.rem-qty', String(sel)));
      bag.appendChild(slot);
    }
    body.appendChild(h('div.rem-scroll', bag));

    const autoBtn = btn('Auto-fill payment', () => {
      state.payment.clear();
      const filled = autoFillPayment(inv, price, (item, bagInv) => isPaymentItemAllowed(item, bagInv, { itemDef, ITEMS }));
      for (const row of filled) state.payment.set(row.uid, row.qty);
      render();
    }, 'ghost');
    body.appendChild(autoBtn);

    const excess = Math.max(0, paid - price);
    body.appendChild(h('div.rem-total', `Selected value: ${paid} · Need: ${price}${excess ? ` · Overpay ${excess} (no change)` : ''}`));
    panel.appendChild(body);

    const canConfirm = selectedOffer && !used[`offer:${selectedOffer.offerId}`] && tradesLeft > 0 && paid >= price;
    let rewardFits = true;
    if (selectedOffer) {
      const reward = makeItem(selectedOffer.itemId, selectedOffer.qty);
      rewardFits = inv.canFitLoot?.(reward) || inv.canFit?.(reward);
    }
    const confirm = btn('Confirm trade', () => {
      if (!canConfirm || !rewardFits) return;
      scene.requestMerchantTrade?.(selectedOffer.offerId, payRows());
    }, 'primary');
    if (!canConfirm || !rewardFits) confirm.disabled = true;
    const cancel = btn('Close', () => closeRaidEventMerchantUi(scene), 'ghost');
    panel.appendChild(h('div.rem-actions', cancel, confirm));
  }

  render();
  scene._raidEventMerchant = {
    close: () => closeRaidEventMerchantUi(scene),
    render,
    tick(s) {
      const me = s.me;
      const ev2 = s.raidEvent;
      if (!ev2 || ev2.phase !== 'active' || s.time_ >= ev2.endSec) {
        closeRaidEventMerchantUi(s);
        return;
      }
      if (me.dead || me.downed || me.extracted) {
        closeRaidEventMerchantUi(s);
        return;
      }
      const maxDist = 52;
      if (Math.hypot(me.x - ev2.wx, me.y - ev2.wy) > maxDist) {
        closeRaidEventMerchantUi(s);
        return;
      }
    },
  };
}

function closeRaidEventMerchantUi(scene) {
  document.querySelectorAll('.raid-event-merchant').forEach((n) => n.remove());
  if (scene._raidEventMerchant) scene._raidEventMerchant = null;
}

export { closeRaidEventMerchantUi as closeRaidEventMerchant };