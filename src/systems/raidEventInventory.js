// @ts-check
import { ITEMS, itemValue } from '../data/items.js';
import { Inventory } from './inventory.js';

/** Sum payment scrap using itemValue (already includes stack size). */
export function paymentRowsValue(rows) {
  let v = 0;
  for (const row of rows || []) {
    if (!row?.id) continue;
    v += itemValue({ id: row.id, qty: row.qty || 1 });
  }
  return v;
}

function rewardLinesToItems(lines) {
  const items = [];
  for (const it of lines || []) {
    if (!it?.id || !(it.qty > 0)) continue;
    const d = ITEMS[it.id];
    if (!d) return null;
    if (d.type === 'credits' || d.type === 'material') items.push({ id: it.id, qty: it.qty });
    else {
      const n = Math.max(1, Math.floor(it.qty));
      for (let i = 0; i < n; i++) items.push({ id: it.id, qty: 1 });
    }
  }
  return items;
}

/**
 * @param {Inventory} inv
 * @param {{ payment?: { uid: string, id?: string, qty: number }[], rewards?: { id: string, qty: number }[] }} tx
 */
export function applyRaidEventTx(inv, { payment = [], rewards = [] } = {}) {
  const sim = new Inventory(inv.serialize(), inv.bonus || {});
  const rewardItems = rewardLinesToItems(rewards);
  if (rewardItems == null) return { ok: false, reason: 'bad_reward' };

  for (const row of payment) {
    if (!row?.uid || row.qty <= 0) return { ok: false, reason: 'missing_payment' };
    const f = sim.find(row.uid);
    if (!f?.item || f.item.qty < row.qty) return { ok: false, reason: 'missing_payment' };
  }

  for (const it of rewardItems) {
    if (!sim.canFitLoot(it)) return { ok: false, reason: 'bag_full' };
  }

  for (const row of payment) sim.removeUid(row.uid, row.qty);
  for (const it of rewardItems) {
    const left = sim.addLoot(it);
    if (left > 0) return { ok: false, reason: 'bag_full' };
  }
  return { ok: true, data: sim.serialize() };
}

export function invFingerprint(inv) {
  const bag = [...(inv.bag || [])].map((s) => (s ? `${s.id}:${s.qty}` : '_')).sort().join('|');
  return `${inv.serialize?.().credits ?? 0}#${bag}`;
}

/**
 * Greedy auto-fill to cover merchant price (itemValue per stack row).
 * @param {import('./inventory.js').Inventory} inv
 * @param {(item: object, inv: object) => { ok: boolean }} allow
 */
export function autoFillPayment(inv, price, allow) {
  const need = Math.max(0, Math.floor(price));
  if (need <= 0) return [];
  const candidates = [];
  for (const slot of inv.bag || []) {
    if (!slot?.id) continue;
    if (allow && !allow(slot, inv).ok) continue;
    const v = itemValue(slot);
    if (v <= 0) continue;
    candidates.push({ slot, value: v });
  }
  candidates.sort((a, b) => b.value - a.value || a.slot.id.localeCompare(b.slot.id));
  const rows = [];
  let rem = need;
  for (const { slot, value } of candidates) {
    if (rem <= 0) break;
    if (value <= rem) {
      rows.push({ uid: slot.uid, id: slot.id, qty: slot.qty });
      rem -= value;
    } else {
      const unit = ITEMS[slot.id]?.value || 1;
      let takeQty = Math.min(slot.qty, Math.ceil(rem / unit));
      while (takeQty > 0) {
        const partialVal = itemValue({ id: slot.id, qty: takeQty });
        if (partialVal >= rem || takeQty === 1) {
          rows.push({ uid: slot.uid, id: slot.id, qty: takeQty });
          rem -= partialVal;
          break;
        }
        takeQty -= 1;
      }
    }
  }
  return rows;
}