import { h, btn, clear, itemSlot, itemDropZone, statLines, tierColor, typeName, killTooltip, ui } from './dom.js';
import { ITEMS, itemDef, itemName, canAttachMod, makeItem } from '../data/items.js';
import { EQUIP_SLOTS, SLOT_NAMES, slotAccepts } from '../systems/inventory.js';
import { TIER_NAMES } from '../config.js';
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
    return !!this.el;
  }

  toggle() {
    if (this.el) this.hide();
    else this.show();
  }

  show() {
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
      if (slot === 'safe' && this.p.noSafePocket) return;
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

  render() {
    if (!this.el) return;
    killTooltip();
    clear(this.el);
    const inv = this.p.inv;
    inv.ensureBagSlots();
    const main = h('div.inv-main');
    const side = h('div.inv-side');
    this.el.append(main, side);
    const weight = inv.totalWeight();
    const cap = inv.weightCap();
    main.appendChild(h('h2', 'Inventory'));
    main.appendChild(h('div.bars', h('span', 'Slots ', h('b', `${inv.bagCount()}/${inv.slots()}`)), h('span', { cls: weight > cap ? 'warn' : '' }, 'Weight ', h('b', `${weight.toFixed(1)}/${cap} kg`)), h('span.muted', `${bindLabel('inventory')} to close`)));
    const lo = h('div.loadout', { style: { gridTemplateColumns: 'repeat(4, 60px)', gap: '22px 10px' } });
    for (const slot of EQUIP_SLOTS) {
      const it = inv.eq[slot];
      const locked = slot === 'safe' && this.p.noSafePocket;
      lo.appendChild(itemSlot(it, {
        big: true, label: SLOT_NAMES[slot], locked,
        selected: this.selected && it && this.selected === it.uid,
        dragPayload: it && slot !== 'kit' ? { uid: it.uid, from: slot } : null,
        onDropPayload: (payload) => this.handleDragDrop(payload, { type: 'equip', slot }),
        onClick: () => { if (it) { this.selected = it.uid; this.render(); } },
      }));
    }
    main.appendChild(lo);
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
      return;
    }
    const { item, where } = f;
    const d = itemDef(item);
    const det = h('div.detail');
    det.appendChild(h('div.name', { style: { color: tierColor(d) } }, itemName(item)));
    det.appendChild(h('div.type', `${TIER_NAMES[d.tier] || ''} ${typeName(d)}`));
    for (const [k, v] of statLines(item)) det.appendChild(h('div.stat', h('span', k), h('b', v)));
    if (d.desc) det.appendChild(h('div.desc', d.desc));
    const actions = h('div.actions');
    if (where === 'bag') {
      for (const slot of EQUIP_SLOTS) {
        if (!slotAccepts(slot, item)) continue;
        if (slot === 'safe' && this.p.noSafePocket) continue;
        if (slot === 'shield' && d.shieldTier > inv.kitDef().maxShieldTier) continue;
        if (slot === 'kit') continue;
        actions.appendChild(btn(`Equip ${SLOT_NAMES[slot]}`, () => { inv.equip(item.uid, slot); this.p.onEquipChanged(); this.render(); this.cb.changed?.(); }, 'small primary'));
      }
      if (d.type === 'consumable') actions.appendChild(btn('Use', () => { this.cb.use(item); this.render(); }, 'small primary'));
      if (d.type === 'lore') actions.appendChild(btn('Read', () => { this.cb.use(item); this.render(); }, 'small primary'));
      if (d.type === 'mod' || d.type === 'rune') {
        for (const slot of ['primary', 'secondary', 'tool1', 'tool2']) {
          const w = inv.eq[slot];
          if (!w || !canAttachMod(w, item)) continue;
          const wd = ITEMS[w.id];
          const arr = wd.type === 'gun' ? w.mods : wd.type === 'magic' ? w.runes : [w.toolMod];
          const slots = wd.type === 'gun' ? wd.slots : wd.type === 'magic' ? ['rune', 'rune'] : ['toolmod'];
          const free = slots.findIndex((s, i) => !arr[i] && (wd.type !== 'gun' || s === d.modType));
          if (free < 0) continue;
          actions.appendChild(btn(`Fit to ${itemName(w)}`, () => {
            inv.removeUid(item.uid, 1);
            if (wd.type === 'gun') w.mods[free] = item.id;
            else if (wd.type === 'magic') w.runes[free] = item.id;
            else w.toolMod = item.id;
            this.p.onEquipChanged();
            this.selected = null;
            this.render();
          }, 'small'));
        }
      }
    } else {
      if (where !== 'kit') actions.appendChild(btn('Unequip', () => { if (inv.firstFreeBagSlot() < 0) return; inv.unequip(where); this.p.onEquipChanged(); this.render(); this.cb.changed?.(); }, 'small'));
      if ((d.type === 'gun' || d.type === 'magic') && (item.mods?.some(Boolean) || item.runes?.some(Boolean))) {
        const arr = d.type === 'gun' ? item.mods : item.runes;
        arr.forEach((mid, i) => {
          if (!mid) return;
          actions.appendChild(btn(`Remove ${ITEMS[mid].name}`, () => {
            if (inv.firstFreeBagSlot() < 0) return;
            arr[i] = null;
            inv.add(makeItem(mid));
            this.p.onEquipChanged();
            this.render();
          }, 'small ghost'));
        });
      }
    }
    if (where !== 'kit') actions.appendChild(btn(item.qty > 1 ? 'Drop 1' : 'Drop', () => { this.cb.drop(item, 1); this.selected = null; this.render(); }, 'small danger'));
    if (item.qty > 1) actions.appendChild(btn('Drop all', () => { this.cb.drop(item, item.qty); this.selected = null; this.render(); }, 'small danger'));
    det.appendChild(actions);
    side.appendChild(det);
    if (d.type === 'key') side.appendChild(h('div.small.muted.mt', h('img', { src: iconUrl('key', 2), style: { verticalAlign: 'middle' } }), ' Opens a vault on its own map only.'));
  }
}
