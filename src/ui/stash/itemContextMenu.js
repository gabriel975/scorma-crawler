/**
 * Right-click / long-press item context menu for Stash, Bag, and equipment.
 */
import { h, btn, toast, modal, killTooltip } from '../dom.js';
import { sfx } from '../../systems/sfx.js';
import { save } from '../../systems/save.js';
import { EQUIP_SLOTS, SLOT_NAMES } from '../../systems/inventory.js';
import { ITEMS, itemDef, itemValue } from '../../data/items.js';
import { weaponAttachSlots, ensureWeaponArrays } from '../../systems/modUi.js';
import { socketsForRarity, normalizeArmorInstance } from '../../data/armor.js';

const MENU_PAD = 8;
const MENU_EST_W = 220;
const MENU_EST_H = 280;

/** @param {object} proto */
export function applyItemContextMenu(proto) {
  Object.assign(proto, {
  closeItemContextMenu() {
    this.itemMenu = null;
  },

  openItemContextMenu({ uid, where, x, y }) {
    if (!uid) return;
    killTooltip();
    this.peerMenu = null;
    this.sellPick = new Set();
    this.selected = { uid, where: where === 'stash' ? 'stash' : 'loadout' };
    this.itemMenu = { uid, where, x: x || 0, y: y || 0 };
    this.render();
  },

  itemContextHandlers(item, where) {
    if (!item?.uid) return {};
    return {
      onContextMenu: (e) => {
        e?.preventDefault?.();
        e?.stopPropagation?.();
        this.openItemContextMenu({
          uid: item.uid,
          where,
          x: e?.clientX ?? 0,
          y: e?.clientY ?? 0,
        });
      },
    };
  },

  resolveLiveItem(uid) {
    if (!uid) return null;
    const stashItem = (this.d.stash || []).find((i) => i?.uid === uid);
    if (stashItem) return { item: stashItem, where: 'stash' };
    return this.inv.find(uid);
  },

  itemHasUpgradeableSlots(item) {
    const d = itemDef(item);
    if (!d) return false;
    if (d.type === 'gun' || d.type === 'magic' || d.type === 'tool' || d.type === 'drone' || d.type === 'drone_module') {
      ensureWeaponArrays(item);
      return weaponAttachSlots(item).length > 0;
    }
    if (d.type === 'armor') {
      normalizeArmorInstance(item, d);
      return socketsForRarity(d.tier) > 0;
    }
    return false;
  },

  buildItemContextActions(item, where) {
    const d = itemDef(item);
    if (!d || !item) return [];
    const actions = [];
    const unitPrice = Math.floor(itemValue({ ...item, qty: 1 }) * this.sellRate());
    const qty = Math.max(1, item.qty || 1);

    if (this.isSellable(item)) {
      if (qty > 1) {
        actions.push({
          label: `Sell 1 for ${unitPrice}`,
          run: () => this.confirmContextSell(item.uid, 1),
          cls: 'small primary',
        });
        actions.push({
          label: `Sell all for ${unitPrice * qty}`,
          run: () => this.confirmContextSell(item.uid, qty),
          cls: 'small',
        });
      } else {
        actions.push({
          label: `Sell for ${unitPrice}`,
          run: () => this.confirmContextSell(item.uid, 1),
          cls: 'small primary',
        });
      }
    }

    if (where === 'stash') {
      for (const slot of this.equipTargets(item)) {
        actions.push({
          label: `Equip ${SLOT_NAMES[slot] || slot}`,
          run: () => this.equipFromStash(item, slot),
          cls: 'small primary',
        });
      }
      if (d.type !== 'kit') {
        actions.push({
          label: 'Move to Bag',
          run: () => this.stashToBag(item),
          cls: 'small',
        });
      }
    } else if (where === 'bag') {
      for (const slot of this.equipTargets(item)) {
        actions.push({
          label: `Equip ${SLOT_NAMES[slot] || slot}`,
          run: () => {
            this.inv.equip(item.uid, slot);
            this.normalize();
            this.render();
          },
          cls: 'small primary',
        });
      }
      actions.push({
        label: 'Move to Stash',
        run: () => this.moveLoadoutItemToStash(item.uid),
        cls: 'small',
      });
    } else if (EQUIP_SLOTS.includes(where)) {
      actions.push({
        label: 'Unequip to Stash',
        run: () => this.moveLoadoutItemToStash(item.uid),
        cls: 'small',
      });
      if (where !== 'kit') {
        actions.push({
          label: 'Unequip to Bag',
          run: () => {
            if (!this.inv.unequip(where)) {
              sfx.play('deny');
              toast('No free slot in your Bag');
              return;
            }
            this.normalize();
            this.render();
          },
          cls: 'small ghost',
        });
      }
    }

    if (d.type === 'armor') {
      const cost = this.armorRepairCost(item);
      if (cost) {
        actions.push({
          label: `Repair (${cost.units} ${ITEMS[cost.mat]?.name || cost.mat})`,
          run: () => this.repairArmorItem(item),
          cls: 'small primary',
        });
      }
    }

    if (this.itemHasUpgradeableSlots(item)) {
      actions.push({
        label: 'Manage upgrades',
        run: () => {
          this.selected = { uid: item.uid, where: where === 'stash' ? 'stash' : 'loadout' };
          if (this.tab !== 'loadout' && !this.preRaid) {
            this.tab = 'loadout';
          }
          this.render();
          toast('Use the side panel to manage upgrades');
        },
        cls: 'small',
      });
    }

    if (d.type === 'blueprint' && where === 'stash') {
      const known = Array.isArray(this.d.unlockedBlueprints)
        && this.d.unlockedBlueprints.includes(d.recipeId);
      if (known) {
        actions.push({ label: 'Already Learned', run: null, disabled: true, cls: 'small ghost' });
      } else {
        actions.push({
          label: 'Learn Blueprint',
          run: () => this.learnBlueprint(item),
          cls: 'small primary',
        });
      }
    }

    if (item.loaner) {
      actions.push({
        label: 'Return loaner',
        run: () => {
          this.inv.removeUid(item.uid);
          this.d.stash = this.d.stash.filter((i) => i.uid !== item.uid);
          this.selected = null;
          this.normalize();
          this.render();
        },
        cls: 'small ghost',
      });
    }

    return actions;
  },

  confirmContextSell(uid, qty) {
    if (this._sellLock) return;
    const loc = this.resolveLiveItem(uid);
    if (!loc || !this.isSellable(loc.item)) {
      toast('Not sellable');
      sfx.play('deny');
      return;
    }
    const available = Math.max(1, loc.item.qty || 1);
    const sellQty = Math.min(Math.max(1, qty || available), available);
    const unit = Math.floor(itemValue({ ...loc.item, qty: 1 }) * this.sellRate());
    const total = unit * sellQty;
    const name = ITEMS[loc.item.id]?.name || loc.item.id;
    modal('Sell items?', [
      h('p', `Sell ${sellQty > 1 ? `${sellQty}× ` : ''}${name} for ${total} credits? This cannot be undone.`),
    ], [
      ['Cancel'],
      ['Sell', () => this.executeContextSell(uid, sellQty), 'primary'],
    ]);
  },

  executeContextSell(uid, qty) {
    if (this._sellLock) return;
    this._sellLock = true;
    try {
      const loc = this.resolveLiveItem(uid);
      if (!loc || !this.isSellable(loc.item)) {
        toast('Item no longer available');
        sfx.play('deny');
        return;
      }
      const available = Math.max(1, loc.item.qty || 1);
      const sellQty = Math.min(Math.max(1, qty || available), available);
      const unit = Math.floor(itemValue({ ...loc.item, qty: 1 }) * this.sellRate());
      const total = unit * sellQty;

      if (loc.where === 'stash') {
        if (sellQty >= loc.item.qty) {
          this.d.stash = this.d.stash.filter((i) => i.uid !== uid);
        } else {
          loc.item.qty -= sellQty;
        }
      } else {
        const taken = this.inv.removeUid(uid, sellQty);
        if (!taken) {
          toast('Item no longer available');
          sfx.play('deny');
          return;
        }
      }

      this.d.credits += total;
      this.d.stats.creditsEarned += total;
      if (this.selected?.uid === uid) {
        const still = this.resolveLiveItem(uid);
        if (!still) this.selected = null;
      }
      this.sellPick.delete(uid);
      sfx.play('coin');
      toast(`Sold for ${total} credits`);
      this.normalize();
      save.commit();
      this.render();
    } finally {
      this._sellLock = false;
    }
  },

  renderItemContextMenu() {
    const menu = this.itemMenu;
    if (!menu) return h('div');
    const loc = this.resolveLiveItem(menu.uid);
    if (!loc) {
      this.itemMenu = null;
      return h('div');
    }
    const where = loc.where === 'stash' ? 'stash' : (loc.where || menu.where);
    const actions = this.buildItemContextActions(loc.item, where);
    const d = itemDef(loc.item);
    const root = h('div.item-ctx-backdrop', {
      onClick: () => { this.closeItemContextMenu(); this.render(); },
      onContextMenu: (e) => {
        e.preventDefault();
        this.closeItemContextMenu();
        this.render();
      },
    });
    const vw = window.innerWidth || 800;
    const vh = window.innerHeight || 600;
    const estH = Math.min(MENU_EST_H, 36 + actions.length * 36);
    let left = menu.x;
    let top = menu.y;
    if (left + MENU_EST_W > vw - MENU_PAD) left = Math.max(MENU_PAD, vw - MENU_EST_W - MENU_PAD);
    if (top + estH > vh - MENU_PAD) top = Math.max(MENU_PAD, vh - estH - MENU_PAD);
    left = Math.max(MENU_PAD, left);
    top = Math.max(MENU_PAD, top);

    const panel = h('div.item-ctx-menu', {
      style: { left: `${left}px`, top: `${top}px` },
      onClick: (e) => e.stopPropagation(),
      onContextMenu: (e) => e.preventDefault(),
    },
      h('div.item-ctx-title', d?.name || loc.item.id),
    );

    if (!actions.length) {
      panel.appendChild(h('div.tiny.muted', 'No actions available'));
    } else {
      for (const a of actions) {
        if (a.disabled || !a.run) {
          panel.appendChild(h('div.item-ctx-disabled', a.label));
          continue;
        }
        panel.appendChild(btn(a.label, () => {
          this.closeItemContextMenu();
          a.run();
        }, a.cls || 'small'));
      }
    }
    root.appendChild(panel);
    return root;
  },
  });
}
