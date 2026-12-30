import { h, btn, clear, itemSlot, fillItemBody, killTooltip, ui, modal, toast, renderAttachmentDetails } from './dom.js';
import { ITEMS, itemDef, itemName, canAttachMod, makeItem, CROWBAR_ID } from '../data/items.js';
import {
  attachedAt, ensureWeaponArrays, weaponAttachSlots, canAttachMod as modUiCanAttach,
} from '../systems/modUi.js';
import {
  attachModInRaid, detachModInRaid, findAttachSlot, syncWeaponMag,
} from '../systems/raidMods.js';
import { tryDragAttach, isAttachDragItem } from '../systems/dragAttach.js';
import { SLOT_NAMES, slotAccepts, WEAPON_SLOTS, QUICK_SLOTS, SAFE_SLOTS, isSafeSlot, isWeaponItem, isQuickUseItem } from '../systems/inventory.js';
import { ARMOR_SLOTS, ARMOR_SETS, classDisplayName } from '../data/armor.js';
import {
  armorPieceBroken, formatArmorDurability, formatDefDr, readArmorHud,
} from './armorUi.js';
import {
  transferRaidBagToEquip,
  transferRaidEquipToBag,
  transferLootToInventory,
} from '../systems/quickTransfer.js';
import { iconUrl } from '../gen/textures.js';
import { bindLabel } from '../systems/keybinds.js';
import { isRaidTouchActive } from './touch/raidTouchState.js';
import { sfx } from '../systems/sfx.js';
import { FIELD_RECIPES } from '../data/recipes.js';

// Tab inventory during a raid. The game keeps running underneath.
export class RaidInventory {
  constructor(player, callbacks) {
    this.p = player;
    this.cb = callbacks; // { drop(item, qty?), use(item), changed() }
    this.el = null;
    this.selected = null;
    /** Optional external loot list (container / corpse panel). */
    this.lootItems = null;
    this.lootTitle = 'Loot';
    this.craftOpen = false;
    this._dragPayload = null;
    this._onDocDragOver = null;
    this._onDocDrop = null;
    this._onDocDragEnd = null;
  }

  /** Open/update a loot container or corpse panel beside inventory. */
  setLoot(items, title = 'Loot') {
    this.lootItems = items || null;
    this.lootTitle = title || 'Loot';
    if (this.open) this.render();
  }

  clearLoot() {
    this.lootItems = null;
    if (this.open) this.render();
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
    this.bindOutsideDrop();
    this.render();
  }

  hide() {
    killTooltip();
    this.unbindOutsideDrop();
    this.el?.remove();
    this.el = null;
  }

  bindOutsideDrop() {
    this.unbindOutsideDrop();
    const rootUi = ui();
    this._onDocDragOver = (e) => {
      if (!this._dragPayload || !this.open) return;
      const inside = e.target?.closest?.('.raid-inv, .field-craft, .modal, .screen');
      if (inside && !e.target?.closest?.('.raid-inv')) {
        // Over another overlay — don't treat as ground drop.
        rootUi?.classList.remove('raid-drop-outside');
        return;
      }
      if (e.target?.closest?.('.raid-inv')) {
        rootUi?.classList.remove('raid-drop-outside');
        return;
      }
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
      rootUi?.classList.add('raid-drop-outside');
    };
    this._onDocDrop = (e) => {
      if (!this._dragPayload || !this.open) return;
      // Slot drops stopPropagation; ignore bubbled drops from detached nodes after re-render.
      if (e.defaultPrevented) return;
      if (e.target?.closest?.('.raid-inv')) return;
      if (e.target?.closest?.('.modal, .screen')) return;
      e.preventDefault();
      const payload = this._dragPayload;
      this.clearOutsideDropCue();
      this._dragPayload = null;
      this.handleDragDrop(payload, { type: 'drop' });
    };
    this._onDocDragEnd = () => {
      this.clearOutsideDropCue();
      this._dragPayload = null;
    };
    document.addEventListener('dragover', this._onDocDragOver);
    document.addEventListener('drop', this._onDocDrop);
    document.addEventListener('dragend', this._onDocDragEnd);
  }

  unbindOutsideDrop() {
    if (this._onDocDragOver) document.removeEventListener('dragover', this._onDocDragOver);
    if (this._onDocDrop) document.removeEventListener('drop', this._onDocDrop);
    if (this._onDocDragEnd) document.removeEventListener('dragend', this._onDocDragEnd);
    this._onDocDragOver = this._onDocDrop = this._onDocDragEnd = null;
    this.clearOutsideDropCue();
    this._dragPayload = null;
  }

  clearOutsideDropCue() {
    ui()?.classList.remove('raid-drop-outside');
  }

  /** Wrap itemSlot so dragstart records payload for outside-panel drops. */
  slot(item, opts = {}) {
    const prevStart = opts.dragPayload;
    const el = itemSlot(item, { ...opts, attachContext: 'raid' });
    if (prevStart && item) {
      el.addEventListener('dragstart', () => {
        this._dragPayload = { ...prevStart };
      });
    }
    return el;
  }

  notifyChanged() {
    this.p.onEquipChanged?.();
    this.cb.changed?.();
  }

  /** Drop overflow attachments that could not fit in the bag. */
  dropOverflow(overflow) {
    if (!overflow) return;
    const extras = overflow._extra || [];
    const main = { ...overflow };
    delete main._extra;
    this.cb.drop?.(main, main.qty);
    toast('Bag full — attachment dropped');
    for (const extra of extras) this.cb.drop?.(extra, extra.qty);
  }

  handleDragDrop(payload, target) {
    if (!payload?.uid) return;
    const inv = this.p.inv;
    const f = inv.find(payload.uid);
    if (!f) return;
    const { item, where } = f;

    if (target.type === 'drop') {
      if (where === 'kit' || item.id === CROWBAR_ID || ITEMS[item.id]?.fixed) {
        sfx.play('deny');
        toast('Cannot drop');
        return;
      }
      this.cb.drop(item, item.qty);
      this.selected = null;
      this.render();
      return;
    }
    if (target.type === 'equip') {
      const slot = target.slot;
      const equipped = inv.eq[slot];
      if (equipped && isAttachDragItem(item)) {
        const res = tryDragAttach({
          dragItem: item, hostItem: equipped, context: 'raid', inv, from: where,
        });
        if (res.ok && res.attached) {
          sfx.play('craft');
          this.dropOverflow(res.overflow);
          this.selected = equipped.uid;
          this.notifyChanged();
          this.render();
          return;
        }
      }
      if (!slotAccepts(slot, item) || slot === 'kit') return;
      if (isSafeSlot(slot) && this.p.noSafePocket) return;
      if (!inv.visibleEquipSlots().includes(slot)) return;
      if (where === 'bag' || (where !== slot && (isWeaponItem(item) || isQuickUseItem(item) || isSafeSlot(slot) || ARMOR_SLOTS.includes(slot)))) {
        if (where !== 'bag' && where !== slot) {
          const prev = inv.eq[slot];
          // Only need a free bag slot if swapping with an occupied item that cannot move back into `where`.
          if (prev && !slotAccepts(where, prev, inv.kitDef()) && inv.firstFreeBagSlot() < 0) {
            sfx.play('deny');
            toast('Bag full');
            return;
          }
        }
        inv.equip(item.uid, slot);
        this.notifyChanged();
        this.render();
      }
      return;
    }
    if (target.type === 'attach') {
      this.applyAttach(target.weapon, target.slotIndex, item, target.meta);
      return;
    }
    if (target.type === 'bag') {
      const onto = typeof target.index === 'number' ? inv.bag[target.index] : null;
      if (onto && onto.uid !== item.uid && isAttachDragItem(item)) {
        const res = tryDragAttach({
          dragItem: item, hostItem: onto, context: 'raid', inv, from: where,
        });
        if (res.ok && res.attached) {
          sfx.play('craft');
          this.dropOverflow(res.overflow);
          this.selected = onto.uid;
          this.notifyChanged();
          this.render();
          return;
        }
      }
      if (where === 'bag' && typeof target.index === 'number') {
        inv.moveBag(f.index, target.index);
        this.render();
        this.cb.changed?.();
        return;
      }
      if (where !== 'bag' && where !== 'kit') {
        if (inv.firstFreeBagSlot() < 0) return;
        inv.unequip(where);
        this.notifyChanged();
        this.render();
      }
    }
  }

  applyAttach(weapon, slotIndex, modItem, meta = null) {
    const inv = this.p.inv;
    const slots = weaponAttachSlots(weapon);
    const slotMeta = meta || slots[slotIndex] || null;
    const result = attachModInRaid(inv, weapon, slotIndex, modItem, slotMeta);
    if (!result.ok) {
      sfx.play('deny');
      toast(result.reason === 'incompatible' || result.reason === 'wrong_slot' ? 'Incompatible attachment' : 'Cannot attach');
      return;
    }
    sfx.play('craft');
    this.dropOverflow(result.overflow);
    this.selected = weapon.uid;
    this.notifyChanged();
    this.render();
  }

  applyDetach(weapon, slotIndex, meta = null) {
    const inv = this.p.inv;
    const result = detachModInRaid(inv, weapon, slotIndex, meta);
    if (!result.ok) return;
    sfx.play('item', { vol: 0.5 });
    this.dropOverflow(result.overflow);
    this.notifyChanged();
    this.render();
  }

  pickModFromBag(weapon, slotIndex, slotMeta = null) {
    const inv = this.p.inv;
    const label = slotMeta?.label || slotMeta?.slot || 'slot';
    const cands = inv.allItems().filter((i) => {
      if (!i) return false;
      if (!modUiCanAttach(weapon, i, slotMeta) && !canAttachMod(weapon, i)) return false;
      if (!modUiCanAttach(weapon, i, slotMeta)) return false;
      const md = ITEMS[i.id];
      if (ITEMS[weapon.id]?.type === 'gun' && md?.modType) {
        const want = String(slotMeta?.slot || label).replace(/_l$|_r$/i, '');
        return md.modType === want || md.modType === slotMeta?.slot;
      }
      return true;
    });
    // Prefer bag items (not already attached elsewhere as unique gear — allItems includes equipped).
    const bagFirst = [
      ...cands.filter((c) => inv.find(c.uid)?.where === 'bag'),
      ...cands.filter((c) => inv.find(c.uid)?.where !== 'bag'),
    ];
    // Dedupe by uid
    const seen = new Set();
    const unique = bagFirst.filter((c) => {
      if (seen.has(c.uid)) return false;
      seen.add(c.uid);
      return true;
    });
    if (!unique.length) { toast(`No compatible ${label} in inventory`); return; }
    const list = h('div.list');
    const root = modal(`Fit ${label}`, [list], [['Cancel']]);
    for (const c of unique) {
      list.appendChild(h('div.list-item', { onClick: () => {
        root.remove();
        this.applyAttach(weapon, slotIndex, c, slotMeta);
      } }, h('img', { src: iconUrl(ITEMS[c.id].icon, 2) }), h('span.n', ITEMS[c.id].name), h('span.small.muted', ITEMS[c.id].desc || '')));
    }
  }

  shiftClickItem(uid, where = null) {
    const inv = this.p.inv;
    if (where === 'loot') {
      const res = transferLootToInventory(inv, this.lootItems || [], uid);
      if (!res.ok) {
        sfx.play('deny');
        toast(res.reason === 'full' ? 'Bag full' : 'Cannot take item');
        return;
      }
      sfx.play('pickup', { vol: 0.7 });
      this.selected = null;
      this.notifyChanged();
      this.render();
      return;
    }

    const f = inv.find(uid);
    if (!f) return;

    if (f.where === 'bag') {
      const res = transferRaidBagToEquip(inv, f.item, { activeSlot: this.p.activeSlot });
      if (!res.ok) {
        sfx.play('deny');
        toast(res.reason === 'no_dest' ? 'No open slot' : 'Cannot move item');
        return;
      }
      if (res.overflow) this.dropOverflow(res.overflow);
      sfx.play(res.dest === 'attach' ? 'craft' : 'item', { vol: 0.55 });
      this.selected = null;
      this.notifyChanged();
      this.render();
      return;
    }

    if (f.where === 'kit') {
      sfx.play('deny');
      toast('Unequip Loadout from the hub');
      return;
    }

    const res = transferRaidEquipToBag(inv, uid);
    if (!res.ok) {
      sfx.play('deny');
      toast(res.reason === 'full' ? 'Bag full' : 'Cannot move item');
      return;
    }
    sfx.play('item', { vol: 0.55 });
    this.selected = null;
    this.notifyChanged();
    this.render();
  }

  appendSlotRow(parent, inv, slots, { lockedSafe = false } = {}) {
    const lo = h('div.loadout');
    for (const slot of slots) {
      const it = inv.eq[slot];
      const locked = isSafeSlot(slot) && lockedSafe;
      lo.appendChild(this.slot(it, {
        big: true, label: SLOT_NAMES[slot] || slot, locked,
        selected: this.selected && it && this.selected === it.uid,
        dragPayload: it && slot !== 'kit' ? { uid: it.uid, from: slot } : null,
        onDropPayload: (payload) => this.handleDragDrop(payload, { type: 'equip', slot }),
        onClick: (e) => {
          if (!it || locked) return;
          if (e?.shiftKey) {
            this.shiftClickItem(it.uid);
            return;
          }
          this.selected = it.uid; this.render();
        },
      }));
    }
    parent.appendChild(lo);
  }

  renderArmorReadout(parent, item) {
    const d = itemDef(item);
    if (!d || d.type !== 'armor') return;
    const set = ARMOR_SETS[d.set];
    parent.appendChild(h('div.small', `${classDisplayName(d.armorClass)} · ${formatDefDr(d.def || 0)}`));
    parent.appendChild(h('div.small', { cls: armorPieceBroken(item) ? 'warn' : '' },
      armorPieceBroken(item) ? `Broken · ${formatArmorDurability(item)}` : `Durability ${formatArmorDurability(item)}`));
    const max = d.durabilityMax || 1;
    const cur = item.durability != null ? item.durability : max;
    parent.appendChild(h('div.dur-bar', { style: { position: 'relative', height: '6px', margin: '4px 0 8px' } },
      h('div.fill', { style: { width: `${Math.round(Math.max(0, Math.min(1, cur / max)) * 100)}%`, height: '100%', background: cur <= 0 ? '#e03b3b' : '#9fa7b3' } })));
    const socks = Array.isArray(item.sockets) ? item.sockets : [];
    if (socks.length) {
      parent.appendChild(h('div.small.muted', 'Sockets (stash to change)'));
      parent.appendChild(h('div.sock-pips', { style: { position: 'static', marginBottom: '6px' } },
        socks.map((g) => h('i', { cls: g ? 'on' : '', title: g ? (ITEMS[g]?.name || g) : 'empty' }))));
    }
    if (set?.bonusText) parent.appendChild(h('div.tiny.muted', `Set ${set.name}: ${set.bonusText}`));
  }

  renderModSlots(parent, item) {
    const d = itemDef(item);
    if (!d || !(d.type === 'gun' || d.type === 'magic' || d.type === 'tool' || d.type === 'drone' || d.type === 'drone_module')) return;
    ensureWeaponArrays(item);
    const slots = weaponAttachSlots(item);
    if (!slots.length) return;
    parent.appendChild(h('div.small.muted', 'Upgrade slots (click to fit / remove)'));
    const row = h('div.modslots');
    slots.forEach((meta, i) => {
      const mid = attachedAt(item, i);
      const label = meta.label || meta.slot || 'slot';
      const cell = h('div.modslot', { title: mid ? ITEMS[mid]?.name : label });
      if (mid && ITEMS[mid]) {
        cell.appendChild(h('img', { src: iconUrl(ITEMS[mid].icon, 2) }));
        cell.onclick = () => this.applyDetach(item, i, meta);
      } else {
        cell.textContent = String(label).slice(0, 6);
        cell.onclick = () => this.pickModFromBag(item, i, meta);
      }
      // Allow dropping a compatible mod onto the slot.
      cell.addEventListener('dragover', (e) => { e.preventDefault(); cell.classList.add('drag-over'); });
      cell.addEventListener('dragleave', () => cell.classList.remove('drag-over'));
      cell.addEventListener('drop', (e) => {
        e.preventDefault();
        cell.classList.remove('drag-over');
        try {
          const raw = e.dataTransfer?.getData('application/x-scorma-item')
            || e.dataTransfer?.getData('text/plain');
          const payload = raw ? JSON.parse(raw) : null;
          if (payload?.uid) this.handleDragDrop(payload, { type: 'attach', weapon: item, slotIndex: i, meta });
        } catch (_) { /* ignore */ }
      });
      row.appendChild(cell);
    });
    parent.appendChild(row);
    const details = renderAttachmentDetails(item);
    if (details) parent.appendChild(details);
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
    this.el.classList.toggle('craft-open', !!this.craftOpen);
    const inv = this.p.inv;
    inv.ensureBagSlots();
    const main = h('div.inv-main', { 'data-scroll': 'raid-inv' });
    const side = h('div.inv-side', { 'data-scroll': 'raid-inv-side' });
    // Order when craft open: Field Craft | Inventory | Item Info
    if (this.craftOpen) {
      const craftPanel = h('div.inv-side.inv-craft', { 'data-scroll': 'raid-craft' });
      craftPanel.appendChild(h('h2', 'Field Craft'));
      this.renderFieldCraft(craftPanel, inv);
      this.el.append(craftPanel, main, side);
    } else {
      this.el.append(main, side);
    }
    const weight = inv.totalWeight();
    const cap = inv.weightCap();
    const invTitle = h('div.pane-title.raid-inv-title');
    invTitle.appendChild(h('h2', 'Inventory'));
    invTitle.appendChild(btn(
      this.craftOpen ? 'Hide Craft' : 'Field Craft',
      () => { this.craftOpen = !this.craftOpen; this.render(); },
      `small${this.craftOpen ? ' primary' : ' ghost'}`,
    ));
    main.appendChild(invTitle);
    const closeHint = isRaidTouchActive() ? 'Tap Inv to close' : `${bindLabel('inventory')} to close`;
    main.appendChild(h('div.bars', h('span', 'Slots ', h('b', `${inv.bagCount()}/${inv.slots()}`)), h('span', { cls: weight > cap ? 'warn' : '' }, 'Weight ', h('b', `${weight.toFixed(1)}/${cap} kg`)), h('span.muted', closeHint)));

    main.appendChild(h('div.loadout-label', 'Weapons'));
    const wrow = h('div.loadout');
    // Crowbar is HUD-only — never listed in raid inventory.
    for (const slot of WEAPON_SLOTS) {
      const it = inv.eq[slot];
      wrow.appendChild(this.slot(it, {
        big: true, label: SLOT_NAMES[slot],
        selected: this.selected && it && this.selected === it.uid,
        dragPayload: it ? { uid: it.uid, from: slot } : null,
        onDropPayload: (payload) => this.handleDragDrop(payload, { type: 'equip', slot }),
        onClick: (e) => {
          if (!it) return;
          if (e?.shiftKey) {
            this.shiftClickItem(it.uid);
            return;
          }
          this.selected = it.uid; this.render();
        },
      }));
    }
    main.appendChild(wrow);

    main.appendChild(h('div.loadout-label', 'Gear'));
    this.appendSlotRow(main, inv, ['kit', ...ARMOR_SLOTS]);
    const armorHud = readArmorHud(this.p);
    if (armorHud.setName) main.appendChild(h('div.small.muted', `Set ${armorHud.setName}`));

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
      bag.appendChild(this.slot(it, {
        selected: this.selected && it && this.selected === it.uid,
        dragPayload: it ? { uid: it.uid, from: 'bag', index: i } : null,
        onDropPayload: (payload) => this.handleDragDrop(payload, { type: 'bag', index: i }),
        onClick: (e) => {
          if (!it) return;
          if (e?.shiftKey) {
            this.shiftClickItem(it.uid);
            return;
          }
          this.selected = it.uid; this.render();
        },
      }));
    }
    main.appendChild(bag);
    main.appendChild(h('div.raid-drop-hint', 'Drag outside panel to drop'));

    if (this.lootItems) {
      main.appendChild(h('div.loadout-label', this.lootTitle));
      const lootGrid = h('div.grid');
      for (const it of this.lootItems) {
        if (!it) continue;
        lootGrid.appendChild(itemSlot(it, {
          selected: this.selected && this.selected === it.uid,
          onClick: (e) => {
            if (e?.shiftKey) {
              this.shiftClickItem(it.uid, 'loot');
              return;
            }
            this.selected = it.uid; this.render();
          },
        }));
      }
      main.appendChild(lootGrid);
      if (!this.lootItems.length) main.appendChild(h('div.muted.small', 'Empty'));
    }

    const f = this.selected ? inv.find(this.selected) : null;
    const lootSel = (!f && this.selected && Array.isArray(this.lootItems))
      ? this.lootItems.find((x) => x && x.uid === this.selected)
      : null;
    if (!f && !lootSel) {
      side.appendChild(h('div.detail', h('div.muted', 'Select an item.')));
      requestAnimationFrame(() => this.restoreScroll(savedScroll));
      return;
    }
    if (lootSel) {
      const det = h('div.detail');
      const body = h('div.item-info-body');
      fillItemBody(body, lootSel, { tierPrefix: true, desc: true });
      det.appendChild(body);
      const actions = h('div.actions');
      actions.appendChild(btn('Take', () => this.shiftClickItem(lootSel.uid, 'loot'), 'small primary'));
      det.appendChild(actions);
      side.appendChild(det);
      requestAnimationFrame(() => this.restoreScroll(savedScroll));
      return;
    }
    const { item, where } = f;
    const d = itemDef(item);
    const det = h('div.detail');
    const body = h('div.item-info-body');
    fillItemBody(body, item, { tierPrefix: true, desc: true });
    det.appendChild(body);

    if (d.type === 'armor') {
      this.renderArmorReadout(det, item);
      const gems = renderAttachmentDetails(item);
      if (gems) det.appendChild(gems);
    }

    // Always show upgrade slots for attachable gear (equipped or in bag).
    this.renderModSlots(det, item);

    const actions = h('div.actions');
    if (where === 'bag') {
      for (const slot of inv.visibleEquipSlots()) {
        if (!slotAccepts(slot, item)) continue;
        if (isSafeSlot(slot) && this.p.noSafePocket) continue;
        if (slot === 'kit') continue;
        actions.appendChild(btn(`Equip ${SLOT_NAMES[slot]}`, () => { inv.equip(item.uid, slot); this.notifyChanged(); this.render(); }, 'small primary'));
      }
      if (d.type === 'consumable' || (d.type === 'tool' && d.toolType === 'trap')) {
        actions.appendChild(btn('Use', () => { this.cb.use(item); this.render(); }, 'small primary'));
      }
      if (d.type === 'lore') actions.appendChild(btn('Read', () => { this.cb.use(item); this.render(); }, 'small primary'));
      if (d.type === 'mod' || d.type === 'rune' || d.type === 'drone_attach' || d.type === 'drone_module' || d.type === 'drone_mod_attach') {
        const targets = [...WEAPON_SLOTS, ...QUICK_SLOTS];
        for (const slot of targets) {
          const w = inv.eq[slot];
          if (!w) continue;
          const idx = findAttachSlot(w, item, { preferEmpty: true });
          if (idx < 0) continue;
          const slots = weaponAttachSlots(w);
          const label = slots[idx]?.label || d.modType || 'slot';
          const occupied = !!attachedAt(w, idx);
          actions.appendChild(btn(`${occupied ? 'Swap' : 'Fit'} ${label} → ${itemName(w)}`, () => {
            this.applyAttach(w, idx, item, slots[idx]);
          }, 'small'));
        }
      }
    } else {
      if (where !== 'kit') {
        if (d.type === 'consumable' || (d.type === 'tool' && d.toolType === 'trap')) {
          actions.appendChild(btn('Use', () => { this.cb.use(item); this.render(); }, 'small primary'));
        }
        if (d.type === 'lore') actions.appendChild(btn('Read', () => { this.cb.use(item); this.render(); }, 'small primary'));
        actions.appendChild(btn('Unequip', () => {
          if (inv.firstFreeBagSlot() < 0) { toast('Bag full'); return; }
          inv.unequip(where);
          this.notifyChanged();
          this.render();
        }, 'small'));
      }
      if (d.type === 'gun' || d.type === 'magic' || d.type === 'drone' || d.type === 'tool') {
        ensureWeaponArrays(item);
        syncWeaponMag(item);
        weaponAttachSlots(item).forEach((meta, i) => {
          const mid = attachedAt(item, i);
          if (!mid) return;
          actions.appendChild(btn(`Remove ${ITEMS[mid]?.name || mid}`, () => {
            this.applyDetach(item, i, meta);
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

  countInBag(inv, id) {
    let n = 0;
    for (const it of inv.bag) if (it && it.id === id) n += it.qty || 1;
    for (const s of inv.activeSafeSlots()) {
      const it = inv.eq[s];
      if (it && it.id === id) n += it.qty || 1;
    }
    return n;
  }

  removeFromBag(inv, id, qty) {
    let left = qty;
    for (let i = inv.bag.length - 1; i >= 0 && left > 0; i--) {
      const it = inv.bag[i];
      if (!it || it.id !== id) continue;
      const take = Math.min(it.qty || 1, left);
      it.qty = (it.qty || 1) - take;
      left -= take;
      if (it.qty <= 0) inv.bag[i] = null;
    }
    for (const s of inv.activeSafeSlots()) {
      if (left <= 0) break;
      const it = inv.eq[s];
      if (!it || it.id !== id) continue;
      const take = Math.min(it.qty || 1, left);
      it.qty = (it.qty || 1) - take;
      left -= take;
      if (it.qty <= 0) inv.eq[s] = null;
    }
  }

  renderFieldCraft(parent, inv) {
    const panel = h('div.field-craft');
    panel.appendChild(h('div.tiny.muted', 'Uses bag & safe pocket. Worse yield than stash craft.'));
    const grid = h('div.field-craft-grid');
    for (const r of FIELD_RECIPES) {
      const out = ITEMS[r.out.id];
      if (!out) continue;
      const can = Object.entries(r.in).every(([id, q]) => this.countInBag(inv, id) >= q);
      const reqText = Object.entries(r.in)
        .map(([id, q]) => `${ITEMS[id]?.name || id} ${this.countInBag(inv, id)}/${q}`)
        .join(' · ');
      const card = h('div.field-craft-card',
        h('div.small', r.name),
        h('div.tiny.muted', reqText),
        btn('Craft', () => {
          if (!Object.entries(r.in).every(([id, q]) => this.countInBag(inv, id) >= q)) {
            sfx.play('deny');
            return;
          }
          for (const [id, q] of Object.entries(r.in)) this.removeFromBag(inv, id, q);
          const crafted = makeItem(r.out.id, r.out.qty);
          const left = typeof inv.add === 'function' ? inv.add(crafted) : 0;
          if (left > 0) {
            this.cb.drop({ ...crafted, qty: left }, left);
            toast(`Bag full — dropped ${r.name}`);
          } else {
            toast(`Crafted ${r.name}`);
          }
          sfx.play('craft');
          this.notifyChanged();
          this.render();
        }, `small${can ? ' primary' : ''}`));
      if (!can) card.querySelector('button').disabled = true;
      grid.appendChild(card);
    }
    panel.appendChild(grid);
    parent.appendChild(panel);
  }
}
