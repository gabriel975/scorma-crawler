/* eslint-disable no-unused-vars -- shared stash mixin preamble */
import { h, btn, clear, credits, itemSlot, itemDropZone, toast, modal, statLines, statRow, fillItemBody, tierColor, typeName, killTooltip, ui, hasOverlay, renderAttachmentDetails } from '../dom.js';
import { tryDragAttach, isAttachDragItem } from '../../systems/dragAttach.js';
import { save } from '../../systems/save.js';
import { STORY_TRACKS, DAILY_BY_ID } from '../../data/questChains.js';
import {
  ensureDailyContracts, getActiveStoryQuest, getTrackClaimedCount, claimQuestReward,
  countClaimableQuests,
} from '../../systems/questTracker.js';
import { sfx } from '../../systems/sfx.js';
import { app } from '../../app.js';
import { Inventory, EQUIP_SLOTS, SLOT_NAMES, slotAccepts, WEAPON_SLOTS, QUICK_SLOTS, SAFE_SLOTS, isSafeSlot, isQuickSlot, isFreeLoadoutPending } from '../../systems/inventory.js';
import { CROWBAR_ID } from '../../data/items.js';
import { ITEMS, itemDef, itemName, itemValue, makeItem, canAttachMod, allItemsOfType, traderBuyPrice } from '../../data/items.js';
import {
  weaponAttachSlots, ensureWeaponArrays, canAttachMod as modUiCanAttach,
  attachedAt, setAttached, droneModuleMattSlots, droneMattAt, setDroneMatt,
  droneTurretAmmoCap, droneMaxHp,
} from '../../systems/modUi.js';
import {
  packUnitPrice, totalCost, maxBuyQty, clampBuyQty, canBuy, executeTraderBuy,
} from '../../systems/traderBuy.js';
import { computeStats } from '../../systems/stats.js';
import {
  RECIPES, recipeIsUnlocked, recipeRequiresBlueprint,
  BLUEPRINT_TOTAL, countUnlockedBlueprints, blueprintDropHint,
} from '../../data/recipes.js';
import {
  NODES, EDGES, BRANCHES, describeStats, nodeStatLabel, sumStats, xpForLevel, resetCost, treeBounds,
  spentPoints, canUnlock, SLOT_NODES,
} from '../../data/attributes.js';
import { createNodeIconElement } from '../../data/skillTreeIcons.js';
import {
  ensureSkillSave, nodeKind, kindLabel, costOf, spentOn, slotsAvailable, branchColor, branchName,
  neighborPrerequisiteNames, nodeEffectText, nodeMatchesQuery, tryUnlock, canRespecNode, tryRespecNode,
  applyFullReset, equipActive, unequipSlot, keystoneIsOn, toggleKeystone, nodeHitRadius,
  edgeEndpoints, respecCreditCost,
} from '../skillTreeLogic.js';
import { LORE } from '../../data/lore.js';
import { BIOMES, DEPLOY_MAPS, resolveDeployMapId } from '../../data/biomes.js';
import { TIER_NAMES, TIERS, TIER_INDEX, OPEN_ROOMS_ENABLED } from '../../config.js';
import { iconUrl, spriteUrl } from '../../gen/textures.js';
import { PLAYER } from '../../gen/sprites.js';
import { Rng, randomSeed } from '../../systems/rng.js';
import { showSettings } from '../menu.js';
import { createNet, clearNet, net as liveNet } from '../../net/net.js';
import {
  isOpenRoomsEnabled,
  defaultRoomPublic,
  getOpenRoomsDirectory,
  teardownOpenRoomsDirectory,
  syncPublicRoom,
  LIST_REFRESH_MS,
} from '../../net/directory.js';
import { TEAM_COLORS } from '../lobby.js';
import { getGenOverrides, getPresetRoomList } from '../../editor/store.js';
import { LOBBY_QUESTS } from '../../systems/quests.js';
import {
  STASH_FILTERS, TRADER_SECTIONS, CRAFT_CATS,
  matchesStashFilter, traderSection, craftCategoryForRecipe,
} from '../../data/categories.js';
import {
  sumDisplayedItemValues,
  transferStashToLoadout,
  transferLoadoutToStash,
} from '../../systems/quickTransfer.js';
import {
  getStashMaxSlots,
  stashCapacityState,
  normalizeStashStacks,
  depositToStash,
  canDepositToStash,
  buyStashUpgrade,
  stashUpgradeInfo,
  canBuyStashUpgrade,
} from '../../systems/stashCapacity.js';
import {
  TIERS as RAID_TIERS, MUTATORS, tierById, isTierUnlocked, areMutatorsUnlocked, clampTierForBiome,
  normalizeRaidSetup, resolveRaidMods, baseBossChance, bossChanceWithTier,
  formatRaidModsLabel,
} from '../../data/raidModifiers.js';
import {
  ARMOR_SLOTS, ARMOR_CLASSES, ARMOR_SETS, classDisplayName, socketsForRarity, normalizeArmorInstance,
} from '../../data/armor.js';
import { repairCostFor } from '../../systems/defense.js';
import { socketGem, unsocketGem, isGemItem } from '../../systems/sockets.js';
import {
  armorPieceBroken, ensureArmorEquipSlots, formatArmorDurability, readArmorHud,
  equippedArmorDurabilityWarnings, formatArmorDurabilityWarning,
} from '../armorUi.js';

import { TYPE_ORDER, TRADER_STOCK_VER, ARMOR_CLASS_FILTERS, NAV_TABS, playerPortrait } from './constants.js';

/** @param {object} proto */
export function applyLoadout(proto) {
  Object.assign(proto, {
  sortedStash(filterId = 'all', armorClass = 'all') {
    let filtered = this.d.stash.filter((it) => matchesStashFilter(ITEMS[it.id], filterId));
    if (filterId === 'armor' && armorClass && armorClass !== 'all') {
      filtered = filtered.filter((it) => ITEMS[it.id]?.armorClass === armorClass);
    }
    // Custom: keep the player's drag order (stash array order).
    if (this.stashOrder === 'custom') return filtered;
    return [...filtered].sort((a, b) => {
      const da = ITEMS[a.id];
      const db = ITEMS[b.id];
      if (this.stashOrder === 'rarity') {
        const tier = TIER_INDEX[db.tier] - TIER_INDEX[da.tier];
        if (tier) return tier;
        const t = TYPE_ORDER.indexOf(da.type) - TYPE_ORDER.indexOf(db.type);
        if (t) return t;
        return da.name.localeCompare(db.name);
      }
      if (this.stashOrder === 'value') {
        const v = itemValue(b) - itemValue(a);
        if (v) return v;
        return da.name.localeCompare(db.name);
      }
      if (this.stashOrder === 'name') {
        const n = da.name.localeCompare(db.name);
        if (n) return n;
        return TIER_INDEX[db.tier] - TIER_INDEX[da.tier];
      }
      // Default 'auto': type, then rarity, then name.
      const t = TYPE_ORDER.indexOf(da.type) - TYPE_ORDER.indexOf(db.type);
      if (t) return t;
      const tier = TIER_INDEX[db.tier] - TIER_INDEX[da.tier];
      if (tier) return tier;
      return da.name.localeCompare(db.name);
    });
  },

  setStashOrder(mode) {
    const valid = ['auto', 'rarity', 'value', 'name', 'custom'];
    this.stashOrder = valid.includes(mode) ? mode : 'auto';
    this.d.stashOrder = this.stashOrder;
    if (this.stashOrder !== 'custom') {
      this.d.stash = this.sortedStash('all');
    }
    save.commit();
    this.render();
  },

  reorderStash(fromUid, ontoUid) {
    if (!fromUid || fromUid === ontoUid) return;
    const from = this.d.stash.findIndex((i) => i.uid === fromUid);
    const to = this.d.stash.findIndex((i) => i.uid === ontoUid);
    if (from < 0 || to < 0) return;
    const [item] = this.d.stash.splice(from, 1);
    this.d.stash.splice(to, 0, item);
    this.stashOrder = 'custom';
    this.d.stashOrder = 'custom';
    this.selected = { uid: item.uid, where: 'stash' };
    this.persist();
    this.render();
  },

  equipTargets(item) {
    if (this.isFreeLoadoutSelected()) return [];
    const inv = this.inv;
    const out = [];
    for (const slot of inv.visibleEquipSlots()) {
      if (!slotAccepts(slot, item)) continue;
      if (isSafeSlot(slot) && this.hasLoaner()) continue;
      out.push(slot);
    }
    return out;
  },

  renderEquipSlot(inv, slot, sel, { locked = false } = {}) {
    const freeLock = this.isFreeLoadoutSelected();
    const isLocked = locked || freeLock;
    return itemSlot(freeLock ? null : inv.eq[slot], {
      big: true, label: SLOT_NAMES[slot] || slot, locked: isLocked,
      selected: !freeLock && sel && sel.where === slot,
      attachContext: 'stash',
      dragPayload: (!freeLock && inv.eq[slot]) ? { uid: inv.eq[slot].uid, from: 'loadout' } : null,
      onDropPayload: freeLock ? null : (payload) => this.handleDragDrop(payload, { type: 'equip', slot }),
      onClick: (e) => {
        if (freeLock) { toast('Free Kit selected — gear is issued at raid load-in'); return; }
        if (locked) { toast('No Safe Pocket with loaner gear'); return; }
        if (!inv.eq[slot]) return;
        if (e?.shiftKey) {
          this.sellPick = new Set();
          this.shiftClickItem({ uid: inv.eq[slot].uid, where: 'loadout' });
          return;
        }
        if (this.sellPick.size) this.sellPick = new Set();
        this.selected = { uid: inv.eq[slot].uid, where: 'loadout' }; this.render();
      },
    });
  },

  toggleMultiSelect(it) {
    if (!this.isSellable(it)) { toast('Not sellable'); return; }
    if (this.sellPick.size === 0 && this.selected?.where === 'stash' && this.selected.uid !== it.uid) {
      const prev = this.d.stash.find((i) => i.uid === this.selected.uid);
      if (prev && this.isSellable(prev)) this.sellPick.add(prev.uid);
    }
    if (this.sellPick.has(it.uid)) this.sellPick.delete(it.uid);
    else this.sellPick.add(it.uid);
    this.selected = { uid: it.uid, where: 'stash' };
    this.render();
  },

  clearMultiSelect() {
    this.sellPick = new Set();
    this.render();
  },

  renderMultiSelectPanel() {
    const picked = [...this.sellPick].filter((u) => this.d.stash.some((i) => i.uid === u));
    const el = h('div.detail.multi-select-panel');
    el.appendChild(h('div.name', `${picked.length} selected`));
    el.appendChild(h('div.type', 'Multi-select'));
    el.appendChild(h('div.small', 'Total sell value: ', credits(this.sellTotal(picked))));
    const sellable = picked.filter((u) => this.isSellable(this.d.stash.find((i) => i.uid === u)));
    const skipped = picked.length - sellable.length;
    if (skipped > 0) el.appendChild(h('div.tiny.muted', `${skipped} non-sellable item${skipped === 1 ? '' : 's'} skipped`));
    const list = h('div.list');
    for (const uid of picked.slice(0, 8)) {
      const it = this.d.stash.find((i) => i.uid === uid);
      if (!it) continue;
      list.appendChild(h('div.list-item', h('img', { src: iconUrl(ITEMS[it.id]?.icon, 2) }),
        h('span.n', `${it.qty > 1 ? `${it.qty}× ` : ''}${ITEMS[it.id]?.name || it.id}`)));
    }
    if (picked.length > 8) list.appendChild(h('div.small.muted', `…and ${picked.length - 8} more`));
    el.appendChild(list);
    const actions = h('div.actions');
    actions.appendChild(btn('Clear', () => this.clearMultiSelect(), 'small ghost'));
    actions.appendChild(btn('Sell Selected', () => this.confirmSell(sellable), 'small primary'));
    el.appendChild(actions);
    return el;
  },

  renderArmorReadyWarning() {
    if (this.isFreeLoadoutSelected()) return null;
    const warn = equippedArmorDurabilityWarnings(this.inv);
    if (!warn.hasWarning) return null;
    const text = formatArmorDurabilityWarning(warn);
    return h('div.armor-ready-warn', {
      title: 'Repair in Stash before deploying for full DEF / gems / set bonus',
    }, text);
  },

  shiftClickItem({ uid, where }) {
    if (this.isFreeLoadoutSelected()) {
      toast('Free Kit selected — gear is issued at raid load-in');
      return;
    }
    if (where === 'stash') {
      const item = this.d.stash.find((i) => i.uid === uid);
      if (!item) return;
      const res = transferStashToLoadout(this.d.stash, this.inv, item);
      if (!res.ok) {
        sfx.play('deny');
        toast(res.reason === 'full' ? 'No free slot in your Inventory' : 'Cannot move item');
        return;
      }
      sfx.play('item', { vol: 0.55 });
      this.selected = null;
      this.normalize();
      this.render();
      return;
    }
    const res = transferLoadoutToStash(this.d.stash, this.inv, uid, { maxSlots: this.stashMaxSlots() });
    if (!res.ok) {
      if (res.reason === 'stash_full') this.toastStashFull();
      else { sfx.play('deny'); toast('Cannot move item'); }
      return;
    }
    sfx.play('item', { vol: 0.55 });
    this.selected = res.item ? { uid: res.item.uid, where: 'stash' } : null;
    this.normalize();
    this.render();
  },

  freeKitOverlay() {
    return h('div.free-kit-overlay',
      h('div.free-kit-overlay-title', 'Free Kit Selected'),
      h('div.free-kit-overlay-sub', 'Gear is issued when you load into the raid'),
    );
  },

  wrapFreeKitLock(content) {
    if (!this.isFreeLoadoutSelected()) return content;
    return h('div.free-kit-lock', content, this.freeKitOverlay());
  },

  renderLoadoutSections(inv, sel) {
    const wrap = h('div.loadout-sections');
    // Crowbar is HUD-only — never shown on stash/loadout screens.
    const weapons = h('div.loadout-block');
    weapons.appendChild(h('div.loadout-label', 'Weapons'));
    const wrow = h('div.loadout');
    for (const slot of WEAPON_SLOTS) wrow.appendChild(this.renderEquipSlot(inv, slot, sel));
    weapons.appendChild(wrow);
    wrap.appendChild(weapons);

    const gear = h('div.loadout-block');
    gear.appendChild(h('div.loadout-label', 'Gear'));
    const grow = h('div.loadout');
    grow.appendChild(this.renderEquipSlot(inv, 'kit', sel));
    for (const slot of ARMOR_SLOTS) grow.appendChild(this.renderEquipSlot(inv, slot, sel));
    gear.appendChild(grow);
    if (!this.isFreeLoadoutSelected()) {
      const hud = readArmorHud(inv);
      if (hud.setName) gear.appendChild(h('div.small.muted', `Set ${hud.setName}`));
    }
    wrap.appendChild(gear);

    const qSlots = inv.activeQuickSlots();
    const quick = h('div.loadout-block');
    quick.appendChild(h('div.loadout-label', `Quick Use (${qSlots.length})`));
    const qrow = h('div.loadout.quick-row');
    for (const slot of qSlots) qrow.appendChild(this.renderEquipSlot(inv, slot, sel));
    quick.appendChild(qrow);
    wrap.appendChild(quick);

    const sSlots = inv.activeSafeSlots();
    if (sSlots.length) {
      const safe = h('div.loadout-block');
      safe.appendChild(h('div.loadout-label', `Safe Pocket (${sSlots.length})`));
      const srow = h('div.loadout');
      const locked = this.hasLoaner() || this.isFreeLoadoutSelected();
      for (const slot of sSlots) srow.appendChild(this.renderEquipSlot(inv, slot, sel, { locked }));
      safe.appendChild(srow);
      if (this.hasLoaner() && !this.isFreeLoadoutSelected()) {
        safe.appendChild(h('div.small.muted', 'Safe Pocket disabled while carrying loaner gear.'));
      }
      wrap.appendChild(safe);
    }
    return wrap;
  },

  unpackAllToStash() {
    const inv = this.inv;
    const maxSlots = this.stashMaxSlots();
    const moving = [];
    for (const s of EQUIP_SLOTS) if (inv.eq[s]) moving.push(inv.eq[s]);
    for (const it of inv.bag) if (it) moving.push(it);
    const probe = this.d.stash.map((i) => (i ? { ...i } : i));
    for (const it of moving) {
      if (!canDepositToStash(probe, it, maxSlots)) {
        this.toastStashFull();
        return;
      }
      depositToStash(probe, { ...it }, { force: false, maxSlots });
    }
    for (const s of EQUIP_SLOTS) {
      if (!inv.eq[s]) continue;
      depositToStash(this.d.stash, inv.eq[s], { force: false, maxSlots });
      inv.eq[s] = null;
    }
    for (const it of inv.bag) {
      if (it) depositToStash(this.d.stash, it, { force: false, maxSlots });
    }
    inv.bag = [];
    inv.ensureBagSlots();
    this.selected = null;
    this.persist();
    this.render();
  },

  renderLoadout(body) {
    const inv = this.inv;
    body.classList.add('loadout-body');
    const loadoutPane = h('div.loadout-pane', { 'data-scroll': 'loadout' });
    const stashPane = h('div.stash-pane', { 'data-scroll': 'stash' });
    const side = h('div.stash-side', { 'data-scroll': 'loadout-side' });
    body.append(loadoutPane, stashPane, side);
    const stats = computeStats(this.d, inv);
    const weight = inv.totalWeight();
    const cap = inv.weightCap();
    const sel = this.findSelected();
    const freeLock = this.isFreeLoadoutSelected();

    const invTitle = h('div.pane-title');
    invTitle.appendChild(h('h2', 'Inventory'));
    if (!freeLock) {
      invTitle.appendChild(h('span.grow'));
      invTitle.appendChild(btn('Unpack all', () => this.unpackAllToStash(), 'small ghost'));
    }
    loadoutPane.appendChild(invTitle);
    if (freeLock) {
      loadoutPane.appendChild(h('div.row', { style: { marginBottom: '8px', gap: '8px' } },
        btn('Use Custom Loadout', () => this.clearFreeKit(), 'small primary'),
      ));
    }
    loadoutPane.appendChild(h('div.bars',
      h('span', 'Loadout: ', h('b', freeLock ? 'Free Kit' : (inv.eq.kit ? inv.kitDef().name : 'None'))),
      h('span', 'Slots: ', h('b', `${inv.bagCount()}/${inv.slots()}`)),
      h('span', { cls: weight > cap ? 'warn' : '' }, 'Weight: ', h('b', `${weight.toFixed(1)}/${cap} kg`), weight > cap ? ' OVERWEIGHT: slower, less stamina' : ''),
      h('span', 'HP ', h('b', stats.hp)), h('span', 'Mana ', h('b', stats.mana)), h('span', 'Speed ', h('b', Math.round(stats.speed))),
    ));
    const loadoutInner = h('div');
    loadoutInner.appendChild(this.renderLoadoutSections(inv, sel));
    loadoutInner.appendChild(h('div.row.small.muted', { style: { marginBottom: '6px' } },
      h('span', 'Bag'),
    ));
    const bag = h('div.grid');
    inv.ensureBagSlots();
    for (let i = 0; i < inv.slots(); i++) {
      const it = freeLock ? null : inv.bag[i];
      bag.appendChild(itemSlot(it, {
        locked: freeLock,
        selected: !freeLock && sel && it && sel.item.uid === it.uid,
        attachContext: 'stash',
        dragPayload: (!freeLock && it) ? { uid: it.uid, from: 'bag', index: i } : null,
        onDropPayload: freeLock ? null : (payload) => this.handleDragDrop(payload, { type: 'bag', index: i }),
        onClick: (e) => {
          if (freeLock) { toast('Free Kit selected — gear is issued at raid load-in'); return; }
          if (!it) return;
          if (e?.shiftKey) {
            this.sellPick = new Set();
            this.shiftClickItem({ uid: it.uid, where: 'loadout' });
            return;
          }
          if (this.sellPick.size) this.sellPick = new Set();
          this.selected = { uid: it.uid, where: 'loadout' }; this.render();
        },
      }));
    }
    loadoutInner.appendChild(bag);
    loadoutPane.appendChild(this.wrapFreeKitLock(loadoutInner));
    if (this.hasLoaner() && !freeLock) loadoutPane.appendChild(h('div.small.muted.mt', 'Loaner gear (L) is returned after the raid and disables the Safe Pocket.'));

    const filtered = this.sortedStash(this.stashFilter, this.stashArmorClass);
    const stashValue = sumDisplayedItemValues(filtered);
    const stashCap = this.stashCap();
    const stashTitle = h('div.pane-title');
    stashTitle.appendChild(h('h2', 'Stash'));
    const capEl = h('span.stash-cap', stashCap.label);
    if (stashCap.overflow || stashCap.full) capEl.classList.add('overflow');
    else if (stashCap.warn) capEl.classList.add('warn');
    stashTitle.appendChild(capEl);
    if (this.stashFilter !== 'all') {
      stashTitle.appendChild(h('span.muted.small', `(${filtered.length} shown)`));
    }
    stashTitle.appendChild(h('span.stash-value', credits(stashValue)));
    stashPane.appendChild(stashTitle);
    stashPane.appendChild(this.filterRow(STASH_FILTERS, this.stashFilter, (id) => { this.stashFilter = id; this.render(); }));
    if (this.stashFilter === 'armor') {
      stashPane.appendChild(this.filterRow(ARMOR_CLASS_FILTERS, this.stashArmorClass, (id) => { this.stashArmorClass = id; this.render(); }));
    }
    stashPane.appendChild(h('div.row.stash-actions', { style: { margin: '6px 0', gap: '6px' } },
      btn('Merge Stacks', () => {
        const before = this.d.stash.length;
        this.mergeStashStacks();
        const freed = before - this.d.stash.length;
        if (freed > 0) toast(`Merged ${freed} stacks`);
        else toast('Stacks already merged');
        sfx.play('ui');
        this.persist();
        this.render();
      }, 'small'),
    ));
    stashPane.appendChild(this.filterRow(
      [
        { id: 'auto', label: 'Type' },
        { id: 'rarity', label: 'Rarity' },
        { id: 'value', label: 'Value' },
        { id: 'name', label: 'Name' },
        { id: 'custom', label: 'Custom' },
      ],
      this.stashOrder,
      (id) => this.setStashOrder(id),
    ));
    const grid = h('div.grid');
    for (const it of filtered) {
      grid.appendChild(itemSlot(it, {
        selected: sel && sel.item.uid === it.uid,
        multiSelected: this.sellPick.has(it.uid),
        attachContext: 'stash',
        dragPayload: { uid: it.uid, from: 'stash' },
        onDropPayload: (payload) => this.handleDragDrop(payload, { type: 'stash', ontoUid: it.uid }),
        onClick: (e) => {
          if (e?.ctrlKey || e?.metaKey) { this.toggleMultiSelect(it); return; }
          if (e?.shiftKey) { this.sellPick = new Set(); this.shiftClickItem({ uid: it.uid, where: 'stash' }); return; }
          if (this.sellPick.size) this.sellPick = new Set();
          this.selected = { uid: it.uid, where: 'stash' }; this.render();
        },
      }));
    }
    stashPane.appendChild(grid);
    stashPane.appendChild(itemDropZone('Drop here → stash', (payload) => this.handleDragDrop(payload, { type: 'stash' })));
    if (!this.d.stash.length) stashPane.appendChild(h('div.muted.small', 'Empty. Loot something, or buy from the trader.'));
    else if (!filtered.length) stashPane.appendChild(h('div.muted.small', 'No items in this category.'));

    if (this.sellPick.size) side.appendChild(this.renderMultiSelectPanel());
    else side.appendChild(this.renderDetail(sel, 'loadout'));
  },

  finishDragAttach() {
    sfx.play('craft');
    this.normalize();
    this.render();
  },

  handleDragDrop(payload, target) {
    if (!payload?.uid) return;
    if (this.isFreeLoadoutSelected() && target?.type !== 'stash') {
      toast('Free Kit selected — gear is issued at raid load-in');
      return;
    }
    const inv = this.inv;
    // Resolve source item
    let from = payload.from;
    let item = null;
    if (from === 'stash') {
      item = this.d.stash.find((i) => i.uid === payload.uid);
    } else {
      const f = inv.find(payload.uid);
      if (f) { item = f.item; from = f.where === 'bag' ? 'bag' : 'equip'; }
    }
    if (!item) return;

    if (target.type === 'equip') {
      const slot = target.slot;
      const host = inv.eq[slot];
      if (host && isAttachDragItem(item)) {
        const res = tryDragAttach({
          dragItem: item, hostItem: host, context: 'stash',
          stash: this.d.stash, inv, from, saveData: this.d,
        });
        if (res.reason === 'stash_full') { this.toastStashFull(); return; }
        if (res.attached) { this.finishDragAttach(); return; }
      }
      if (!slotAccepts(slot, item)) return;
      if (isSafeSlot(slot) && this.hasLoaner()) return;
      if (isQuickSlot(slot) && !inv.activeQuickSlots().includes(slot)) return;
      if (isSafeSlot(slot) && !inv.activeSafeSlots().includes(slot)) return;
      if (from === 'stash') this.equipFromStash(item, slot);
      else { inv.equip(item.uid, slot); this.normalize(); this.render(); }
      return;
    }
    if (target.type === 'bag') {
      const host = typeof target.index === 'number' ? inv.bag[target.index] : null;
      if (host && isAttachDragItem(item) && host.uid !== item.uid) {
        const res = tryDragAttach({
          dragItem: item, hostItem: host, context: 'stash',
          stash: this.d.stash, inv, from, saveData: this.d,
        });
        if (res.reason === 'stash_full') { this.toastStashFull(); return; }
        if (res.attached) { this.finishDragAttach(); return; }
      }
      if (from === 'bag') {
        const src = inv.find(payload.uid);
        if (src && typeof target.index === 'number') {
          inv.moveBag(src.index, target.index);
          this.normalize();
          this.render();
        }
        return;
      }
      if (from === 'stash') this.stashToBag(item);
      else if (from === 'equip') { inv.unequip(inv.find(item.uid)?.where); this.normalize(); this.render(); }
      return;
    }
    if (target.type === 'stash') {
      if (target.ontoUid && target.ontoUid !== payload.uid) {
        const dst = this.d.stash.find((i) => i.uid === target.ontoUid);
        if (dst && isAttachDragItem(item)) {
          const res = tryDragAttach({
            dragItem: item, hostItem: dst, context: 'stash',
            stash: this.d.stash, inv, from, saveData: this.d,
          });
          if (res.reason === 'stash_full') { this.toastStashFull(); return; }
          if (res.attached) { this.finishDragAttach(); return; }
        }
      }
      if (from === 'stash') {
        if (target.ontoUid && target.ontoUid !== payload.uid) {
          const dst = this.d.stash.find((i) => i.uid === target.ontoUid);
          const def = ITEMS[item.id];
          const max = Math.max(1, def?.stack || 1);
          const canMerge = dst && dst.id === item.id && def && max > 1
            && !item.loaner && !dst.loaner
            && !item.mods?.some(Boolean) && !dst.mods?.some(Boolean)
            && !item.runes?.some(Boolean) && !dst.runes?.some(Boolean)
            && !item.atts?.some(Boolean) && !dst.atts?.some(Boolean)
            && !item.sockets?.some(Boolean) && !dst.sockets?.some(Boolean);
          if (canMerge) {
            const room = Math.max(0, max - (dst.qty || 1));
            const take = Math.min(room, item.qty || 1);
            if (take > 0) {
              dst.qty = (dst.qty || 1) + take;
              item.qty = (item.qty || 1) - take;
              if (item.qty <= 0) this.d.stash = this.d.stash.filter((i) => i.uid !== item.uid);
              this.mergeStashStacks();
              this.selected = { uid: dst.uid, where: 'stash' };
              sfx.play('ui');
              this.persist();
              this.render();
              return;
            }
          }
          this.reorderStash(payload.uid, target.ontoUid);
        }
        return;
      }
      // Peek before remove so a full stash doesn't eat the loadout item.
      if (!canDepositToStash(this.d.stash, item, this.stashMaxSlots())) {
        this.toastStashFull();
        return;
      }
      const it = inv.removeUid(item.uid);
      if (!it || !this.tryDepositToStash(it)) {
        if (it) inv.add(it);
        return;
      }
      this.selected = { uid: it.uid, where: 'stash' };
      this.normalize();
      this.render();
    }
  },

  learnBlueprint(item) {
    const d = ITEMS[item?.id];
    if (!d || d.type !== 'blueprint' || !d.recipeId) return;
    if (!Array.isArray(this.d.unlockedBlueprints)) this.d.unlockedBlueprints = [];
    if (this.d.unlockedBlueprints.includes(d.recipeId)) {
      toast('Already Learned — sell to Trader');
      sfx.play('deny');
      return;
    }
    // Consume exactly 1 Blueprint from stash.
    const stack = this.d.stash.find((i) => i.uid === item.uid);
    if (!stack) return;
    if (stack.qty > 1) stack.qty -= 1;
    else this.d.stash = this.d.stash.filter((i) => i.uid !== item.uid);
    this.d.unlockedBlueprints.push(d.recipeId);
    this.d.unlockedBlueprints = [...new Set(this.d.unlockedBlueprints)];
    const out = ITEMS[d.unlocks];
    toast(`Learned blueprint: ${out?.name || d.name}`);
    sfx.play('craft');
    this.selected = null;
    save.commit();
    this.render();
  },

  equipFromStash(item, slot) {
    if (this.isFreeLoadoutSelected()) {
      toast('Free Kit selected — gear is issued at raid load-in');
      return;
    }
    const inv = this.inv;
    const maxSlots = this.stashMaxSlots();
    for (const ov of inv.ensureBagSlots()) {
      depositToStash(this.d.stash, ov, { force: true, maxSlots });
    }
    if (!slotAccepts(slot, item, inv.kitDef())) {
      sfx.play('deny');
      toast('Cannot equip in that slot');
      return;
    }
    if (isQuickSlot(slot) && !inv.activeQuickSlots().includes(slot)) {
      sfx.play('deny');
      toast('Quick-use slot not active');
      return;
    }
    if (isSafeSlot(slot) && !inv.activeSafeSlots().includes(slot)) {
      sfx.play('deny');
      toast('Safe pocket slot not active');
      return;
    }
    if (isQuickSlot(slot) && ITEMS[item.id]?.type === 'drone') {
      const existing = inv.equippedDrone();
      if (existing && existing.slot !== slot) {
        sfx.play('deny');
        toast('Only one drone can be equipped');
        return;
      }
    }
    const idx = this.d.stash.findIndex((i) => i.uid === item.uid);
    if (idx < 0) return;
    this.d.stash.splice(idx, 1);
    const prev = inv.eq[slot];
    inv.eq[slot] = item;
    if (prev) {
      const free = inv.firstFreeBagSlot();
      if (free >= 0) inv.bag[free] = prev;
      else depositToStash(this.d.stash, prev, { force: true, maxSlots });
    }
    this.selected = { uid: item.uid, where: 'loadout' };
    this.normalize();
    this.render();
  },

  stashToBag(item) {
    if (this.isFreeLoadoutSelected()) {
      toast('Free Kit selected — gear is issued at raid load-in');
      return;
    }
    const inv = this.inv;
    if (!inv.canFit(item)) { sfx.play('deny'); toast('No free slot in your Loadout'); return; }
    this.d.stash = this.d.stash.filter((i) => i.uid !== item.uid);
    const left = inv.add(item);
    if (left > 0) {
      depositToStash(this.d.stash, { ...item, qty: left }, {
        force: true, maxSlots: this.stashMaxSlots(),
      });
    }
    this.selected = null;
    this.persist();
    this.render();
  },

  applyFreeKit({ onDone, confirm = true } = {}) {
    const run = () => {
      // Flag only — Free Kit items are issued at raid load-in, never in the hub.
      this.stripLoanerItems();
      this.d.freeLoadout = true;
      this.d.freeKit = true;
      this.selected = null;
      sfx.play('item');
      this.normalize();
      if (onDone) onDone();
      else this.render();
    };
    if (confirm && !this.isFreeLoadoutSelected()) {
      modal(
        'Take the free starter Loadout?',
        [h('p', 'Loaner gear is issued when you load into the raid — not before. Your current loadout stays put and is locked until you clear Free Kit or finish the raid. Loaner gear cannot be sold.')],
        [['Cancel'], ['Take it', run, 'primary']],
      );
    } else run();
  },

  clearFreeKit({ onDone } = {}) {
    this.d.freeLoadout = false;
    this.d.freeKit = false;
    this.stripLoanerItems();
    this.selected = null;
    this.normalize();
    if (onDone) onDone();
    else this.render();
  },

  takeFreeKit() {
    if (this.isFreeLoadoutSelected()) this.clearFreeKit();
    else this.applyFreeKit();
  }
  });
}
