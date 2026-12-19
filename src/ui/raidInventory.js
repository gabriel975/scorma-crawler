import { h, btn, clear, itemSlot, itemDropZone, fillItemBody, killTooltip, ui } from './dom.js';
import { ITEMS, itemDef, itemName, canAttachMod, makeItem, CROWBAR_ID } from '../data/items.js';
import { gunSlotList, setAttached, attachedAt, ensureWeaponArrays } from '../systems/modUi.js';
import { EQUIP_SLOTS, SLOT_NAMES, slotAccepts, WEAPON_SLOTS, QUICK_SLOTS, SAFE_SLOTS, isSafeSlot } from '../systems/inventory.js';
import { iconUrl } from '../gen/textures.js';
import { bindLabel } from '../systems/keybinds.js';

// Tab inventory during a raid. The game keeps running underneath.
export class RaidInventory {
  constructor(player, callbacks) {
    this.p = player;
    this.cb = callbacks; // { drop(item), use(item), changed() }
    this.el = null;
    this.selected = null;
  }

  get open() {
    // Treat as open only if the element is still attached (closeAllUi may orphan it).
    return !!(this.el && this.el.isConnected);
  }

  toggle() {
    if (this.open) this.hide();
    else this.show();
  }

  show() {
    if (this.el && !this.el.isConnected) this.el = null;
    this.el = h('div.raid-inv');
    ui().appendChild(this.el);
    this.render();
  }

  hide() {
    killTooltip();
    this.el?.remove();
    this.el = null;
  }

  handleDragDrop(payload, target) {
    if (!payload?.uid) return;
    const inv = this.p.inv;
    const f = inv.find(payload.uid);
    if (!f) return;
    const { item, where } = f;

    if (target.type === 'drop') {
      this.cb.drop(item, item.qty);
      this.selected = null;
      this.render();
      return;
    }
    if (target.type === 'equip') {
      const slot = target.slot;
      if (!slotAccepts(slot, item) || slot === 'kit') return;
      if (isSafeSlot(slot) && this.p.noSafePocket) return;
      if (!inv.visibleEquipSlots().includes(slot)) return;
      if (slot === 'shield' && ITEMS[item.id].shieldTier > inv.kitDef().maxShieldTier) return;
      if (where === 'bag') {
        inv.equip(item.uid, slot);
        this.p.onEquipChanged();
        this.render();
        this.cb.changed?.();
      }
      return;
    }
    if (target.type === 'bag') {
      if (where === 'bag' && typeof target.index === 'number') {
        inv.moveBag(f.index, target.index);
        this.render();
        this.cb.changed?.();
        return;
      }
      if (where !== 'bag' && where !== 'kit') {
        if (inv.firstFreeBagSlot() < 0) return;
        inv.unequip(where);
        this.p.onEquipChanged();
        this.render();
        this.cb.changed?.();
      }
    }
  }

  appendSlotRow(parent, inv, slots, { lockedSafe = false } = {}) {
    const lo = h('div.loadout');
    for (const slot of slots) {
      const it = inv.eq[slot];
      const locked = isSafeSlot(slot) && lockedSafe;
      lo.appendChild(itemSlot(it, {
        big: true, label: SLOT_NAMES[slot], locked,
        selected: this.selected && it && this.selected === it.uid,
        dragPayload: it && slot !== 'kit' ? { uid: it.uid, from: slot } : null,
        onDropPayload: (payload) => this.handleDragDrop(payload, { type: 'equip', slot }),
        onClick: () => { if (it && !locked) { this.selected = it.uid; this.render(); } },
      }));
    }
    parent.appendChild(lo);
  }

  captureScroll() {
    const out = {};
    if (!this.el) return out;
    this.el.querySelectorAll('[data-scroll]').forEach((el) => {
      const key = el.getAttribute('data-scroll');
      if (!key) return;
      out[key] = { top: el.scrollTop, left: el.scrollLeft };
    });
    return out;
  }

  restoreScroll(saved) {
    if (!this.el || !saved) return;
    this.el.querySelectorAll('[data-scroll]').forEach((el) => {
      const key = el.getAttribute('data-scroll');
      const s = saved[key];
      if (!s) return;
      el.scrollTop = s.top;
      el.scrollLeft = s.left;
    });
  }

  render() {
    if (!this.el) return;
    killTooltip();
    const savedScroll = this.captureScroll();
    clear(this.el);
    const inv = this.p.inv;
    inv.ensureBagSlots();
    const main = h('div.inv-main', { 'data-scroll': 'raid-inv' });
    const side = h('div.inv-side', { 'data-scroll': 'raid-inv-side' });
    this.el.append(main, side);
    const weight = inv.totalWeight();
    const cap = inv.weightCap();
    main.appendChild(h('h2', 'Inventory'));
    main.appendChild(h('div.bars', h('span', 'Slots ', h('b', `${inv.bagCount()}/${inv.slots()}`)), h('span', { cls: weight > cap ? 'warn' : '' }, 'Weight ', h('b', `${weight.toFixed(1)}/${cap} kg`)), h('span.muted', `${bindLabel('inventory')} to close`)));

    main.appendChild(h('div.loadout-label', 'Weapons'));
    const wrow = h('div.loadout');
    // Crowbar is HUD-only — never listed in raid inventory.
    for (const slot of WEAPON_SLOTS) {
      const it = inv.eq[slot];
      wrow.appendChild(itemSlot(it, {
        big: true, label: SLOT_NAMES[slot],
        selected: this.selected && it && this.selected === it.uid,
        dragPayload: it ? { uid: it.uid, from: slot } : null,
        onDropPayload: (payload) => this.handleDragDrop(payload, { type: 'equip', slot }),
        onClick: () => { if (it) { this.selected = it.uid; this.render(); } },
      }));
    }
    main.appendChild(wrow);

    main.appendChild(h('div.loadout-label', 'Gear'));
    this.appendSlotRow(main, inv, ['kit', 'shield']);

    const qSlots = inv.activeQuickSlots();
    main.appendChild(h('div.loadout-label', `Quick Use (${qSlots.length})`));
    this.appendSlotRow(main, inv, qSlots);

    const sSlots = inv.activeSafeSlots();
    if (sSlots.length) {
      main.appendChild(h('div.loadout-label', `Safe Pocket (${sSlots.length})`));
      this.appendSlotRow(main, inv, sSlots, { lockedSafe: this.p.noSafePocket });
    }

    main.appendChild(h('div.loadout-label', 'Bag'));
    const bag = h('div.grid');
    for (let i = 0; i < inv.slots(); i++) {
      const it = inv.bag[i];
      bag.appendChild(itemSlot(it, {
        selected: this.selected && it && this.selected === it.uid,
        dragPayload: it ? { uid: it.uid, from: 'bag', index: i } : null,
        onDropPayload: (payload) => this.handleDragDrop(payload, { type: 'bag', index: i }),
        onClick: () => { if (it) { this.selected = it.uid; this.render(); } },
      }));
    }
    main.appendChild(bag);
    main.appendChild(itemDropZone('Drop', (payload) => this.handleDragDrop(payload, { type: 'drop' })));

    const f = this.selected ? inv.find(this.selected) : null;
    if (!f) {
      side.appendChild(h('div.detail', h('div.muted', 'Select an item.')));
      requestAnimationFrame(() => this.restoreScroll(savedScroll));
      return;
    }
    const { item, where } = f;
    const d = itemDef(item);
    const det = h('div.detail');
    const body = h('div.item-info-body');
    fillItemBody(body, item, { tierPrefix: true, desc: true });
    det.appendChild(body);
    const actions = h('div.actions');
    if (where === 'bag') {
      for (const slot of inv.visibleEquipSlots()) {
        if (!slotAccepts(slot, item)) continue;
        if (isSafeSlot(slot) && this.p.noSafePocket) continue;
        if (slot === 'shield' && d.shieldTier > inv.kitDef().maxShieldTier) continue;
        if (slot === 'kit') continue;
        actions.appendChild(btn(`Equip ${SLOT_NAMES[slot]}`, () => { inv.equip(item.uid, slot); this.p.onEquipChanged(); this.render(); this.cb.changed?.(); }, 'small primary'));
      }
      if (d.type === 'consumable' || (d.type === 'tool' && d.toolType === 'trap')) {
        actions.appendChild(btn('Use', () => { this.cb.use(item); this.render(); }, 'small primary'));
      }
      if (d.type === 'lore') actions.appendChild(btn('Read', () => { this.cb.use(item); this.render(); }, 'small primary'));
      if (d.type === 'mod' || d.type === 'rune') {
        const targets = [...WEAPON_SLOTS, ...QUICK_SLOTS];
        for (const slot of targets) {
          const w = inv.eq[slot];
          if (!w || !canAttachMod(w, item)) continue;
          ensureWeaponArrays(w);
          const wd = ITEMS[w.id];
          const slots = wd.type === 'gun' ? gunSlotList(wd) : wd.type === 'magic'
            ? Array.from({ length: wd.runeSlots || 2 }, (_, i) => ({ slot: 'rune', label: `Rune ${i + 1}` }))
            : [{ slot: 'toolmod', label: 'tool' }];
          const free = slots.findIndex((meta, i) => {
            if (attachedAt(w, i)) return false;
            if (wd.type !== 'gun') return true;
            return meta.slot === d.modType;
          });
          if (free < 0) continue;
          const label = slots[free]?.label || d.modType;
          actions.appendChild(btn(`Fit ${label} → ${itemName(w)}`, () => {
            inv.removeUid(item.uid, 1);
            setAttached(w, free, item.id);
            this.p.onEquipChanged();
            this.selected = null;
            this.render();
          }, 'small'));
        }
      }
    } else {
      if (where !== 'kit') actions.appendChild(btn('Unequip', () => { if (inv.firstFreeBagSlot() < 0) return; inv.unequip(where); this.p.onEquipChanged(); this.render(); this.cb.changed?.(); }, 'small'));
      if (d.type === 'gun' || d.type === 'magic') {
        ensureWeaponArrays(item);
        const slots = d.type === 'gun' ? gunSlotList(d) : Array.from({ length: (item.runes || []).length }, (_, i) => ({ label: `Rune ${i + 1}` }));
        slots.forEach((meta, i) => {
          const mid = attachedAt(item, i);
          if (!mid) return;
          actions.appendChild(btn(`Remove ${ITEMS[mid]?.name || mid}`, () => {
            if (inv.firstFreeBagSlot() < 0) return;
            setAttached(item, i, null);
            inv.add(makeItem(mid));
            this.p.onEquipChanged();
            this.render();
          }, 'small ghost'));
        });
      }
    }
    if (where !== 'kit' && item.id !== CROWBAR_ID) {
      actions.appendChild(btn(item.qty > 1 ? 'Drop 1' : 'Drop', () => { this.cb.drop(item, 1); this.selected = null; this.render(); }, 'small danger'));
      if (item.qty > 1) actions.appendChild(btn('Drop all', () => { this.cb.drop(item, item.qty); this.selected = null; this.render(); }, 'small danger'));
    }
    det.appendChild(actions);
    side.appendChild(det);
    if (d.type === 'key') side.appendChild(h('div.small.muted.mt', h('img', { src: iconUrl('key', 2), style: { verticalAlign: 'middle' } }), ' Opens a vault on its own map only.'));
    requestAnimationFrame(() => this.restoreScroll(savedScroll));
  }
}
