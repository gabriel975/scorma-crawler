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
export function applyTrader(proto) {
  Object.assign(proto, {
  renderStashExpansionCard() {
    const info = stashUpgradeInfo(this.d);
    const card = h('div.stash-expand-card');
    card.appendChild(h('div.stash-expand-title', 'Stash Expansion'));
    if (info.maxed) {
      card.appendChild(h('div.small', `${info.currentSlots} slots · Level ${info.level}/${info.maxLevel}`));
      card.appendChild(h('div.tiny.muted', 'Maximum capacity reached.'));
      const maxBtn = btn('Maxed', () => {}, 'small');
      maxBtn.disabled = true;
      card.appendChild(h('div.actions', maxBtn));
      return card;
    }
    card.appendChild(h('div.small',
      `${info.currentSlots} → ${info.nextSlots} slots (+${info.step}) · Level ${info.level}/${info.maxLevel}`));
    card.appendChild(h('div.tiny.muted', 'Permanent stash capacity upgrade. Price doubles each level.'));
    const check = canBuyStashUpgrade(this.d);
    const buyBtn = h('button.btn.small', {
      cls: check.ok ? 'primary' : '',
      disabled: !check.ok,
      onClick: () => { if (check.ok) this.purchaseStashUpgrade(); },
    }, 'Buy Upgrade · ', credits(info.cost));
    if (check.reason === 'credits') {
      card.appendChild(h('div.tiny.red', 'Not enough credits'));
    }
    card.appendChild(h('div.actions', buyBtn));
    return card;
  },

  purchaseStashUpgrade() {
    const before = stashUpgradeInfo(this.d);
    const res = buyStashUpgrade(this.d);
    if (!res.ok) {
      sfx.play('deny');
      if (res.reason === 'credits') toast('Not enough credits');
      else if (res.reason === 'maxed') toast('Stash capacity maxed');
      else toast('Cannot buy upgrade');
      return;
    }
    sfx.play('buy');
    toast(`Stash expanded: ${before.currentSlots} → ${res.slots} slots`);
    save.commit();
    this.render();
  },

  traderStock() {
    const day = Math.floor(Date.now() / 86400000);
    if (this.d.traderDay !== day || !this.d.traderStock || this.d.traderStockVer !== TRADER_STOCK_VER) {
      const rng = new Rng(day * 7919 + 13);
      const stock = [];
      const fixed = [
        'ammo_light:40', 'ammo_shell:16', 'ammo_rifle:30', 'ammo_heavy:10', 'ammo_fuel:80', 'ammo_grenade:3',
        'c_bandage:1', 'c_medkit:1', 'c_mana:1', 'c_antidote:1', 'c_stim:1',
        'c_flare:2', 'c_frag:1', 'c_smoke:1', 'tool_trap:1',
        'gun_scrap_smg:1', 'gun_rusty_carbine:1', 'gun_service_pistol:1',
        'kit_shadow_0:1', 'kit_heavy_0:1', 'kit_arcane_0:1', 'kit_scout_0:1', 'kit_medic_0:1', 'kit_gunner_0:1',
        'armor_scrap_helmet:1', 'armor_scrap_vest:1', 'armor_scrap_boots:1',
        'mat_scrap:5', 'mat_cloth:5', 'mat_bone:5', 'mat_fiber:5', 'mat_scrap_parts:3', 'mat_arcane_dust:3',
        'mat_powder:3', 'mat_volatile_oil:2', 'mat_med:2', 'mat_kevlar:2', 'mat_std_parts:2', 'mat_rune_stone:2', 'mat_circuit:2',
      ];
      for (const f of fixed) {
        const [id, q] = f.split(':');
        if (!ITEMS[id] || id === 'c_heartbloom') continue;
        // Never sell keys, drones, Blueprints, or Rare+ materials
        const def = ITEMS[id];
        if (def.type === 'key' || def.type === 'drone' || def.type === 'blueprint') continue;
        if (def.type === 'material' && TIER_INDEX[def.tier] >= 2) continue;
        stock.push({ id, qty: +q, infinite: true });
      }
      const lvl = this.d.level;
      const maxTier = Math.min(3, 1 + Math.floor(lvl / 4)); // up to Epic occasional; never Legendary/Special
      const gear = allItemsOfType('gun').concat(
        allItemsOfType('magic'), allItemsOfType('mod'), allItemsOfType('rune'),
        allItemsOfType('kit'), allItemsOfType('armor'), allItemsOfType('tool'),
      ).filter((x) => TIER_INDEX[x.tier] >= 1 && TIER_INDEX[x.tier] <= maxTier
        && x.id !== 'kit_basic' && x.id !== 'c_heartbloom' && x.id !== CROWBAR_ID
        && x.type !== 'key' && x.type !== 'drone' && x.type !== 'blueprint'
        && x.tier !== 'legendary' && x.tier !== 'special');
      rng.shuffle(gear);
      for (const g of gear.slice(0, 7)) stock.push({ id: g.id, qty: 1, infinite: false, left: 1 });
      this.d.traderDay = day;
      this.d.traderStock = stock.filter((s) => ITEMS[s.id]);
      this.d.traderStockVer = TRADER_STOCK_VER;
      save.commit();
    }
    return this.d.traderStock;
  },

  buyPrice(def, qty) {
    return traderBuyPrice(def, qty);
  },

  selectTraderStock(index) {
    const stock = this.traderStock();
    const s = stock[index];
    if (!s || (!s.infinite && (s.left | 0) <= 0)) return;
    if (this.traderBuyIndex !== index) {
      this.traderBuyIndex = index;
      this.buyQty = 1;
    }
    this.render();
  },

  setBuyQty(next) {
    const stock = this.traderStock()[this.traderBuyIndex];
    if (!stock) return;
    const def = ITEMS[stock.id];
    if (!def) return;
    const unitPrice = packUnitPrice(def, stock.qty);
    this.buyQty = clampBuyQty(next, { credits: this.d.credits, unitPrice, stock });
    this.render();
  },

  purchaseSelected() {
    const stock = this.traderStock()[this.traderBuyIndex];
    if (!stock) return;
    const def = ITEMS[stock.id];
    if (!def) return;
    const unitPrice = packUnitPrice(def, stock.qty);
    const qty = clampBuyQty(this.buyQty, { credits: this.d.credits, unitPrice, stock });
    const check = canBuy(this.d.credits, unitPrice, qty, stock);
    if (!check.ok) {
      sfx.play('deny');
      if (check.reason === 'credits') toast('Not enough credits');
      else if (check.reason === 'stock') toast('Sold out');
      else toast('Cannot purchase');
      return;
    }
    const res = executeTraderBuy(this.d, stock, qty);
    if (!res.ok) {
      if (res.reason === 'stash_full') this.toastStashFull();
      else {
        sfx.play('deny');
        toast(res.reason === 'credits' ? 'Not enough credits' : 'Cannot purchase');
      }
      return;
    }
    sfx.play('buy');
    this.buyQty = 1;
    if (!stock.infinite && (stock.left | 0) <= 0) this.traderBuyIndex = null;
    save.commit();
    this.render();
  },

  renderTraderBuyRow(s, index) {
    const def = ITEMS[s.id];
    if (!def) return null;
    const price = this.buyPrice(def, s.qty);
    const soldOut = !s.infinite && s.left <= 0;
    const daily = !s.infinite;
    const selected = this.traderBuyIndex === index;
    return h('div.list-item', {
      cls: (soldOut ? 'disabled ' : '') + (selected ? 'active' : ''),
      'data-trader-id': s.id,
      'data-stock-idx': String(index),
      onClick: () => {
        if (soldOut) return;
        this.selectTraderStock(index);
      },
    },
    h('img', { src: iconUrl(def.icon, 2) }),
    h('span.n',
      h('span', { style: { color: tierColor(def) } }, def.name),
      s.qty > 1 ? h('span.muted', ` x${s.qty}`) : '',
      daily ? h('span.tiny.gold', ' daily') : '',
      h('div.tiny.muted', def.desc || '')),
    h('span.p', soldOut ? 'SOLD' : credits(price)));
  },

  renderTraderPurchasePanel(stock) {
    const pane = h('div.trader-buy-pane', { 'data-scroll': 'trader-buy', 'data-trader-purchase': '1' });
    pane.appendChild(h('h2', 'Purchase'));
    if (!stock) {
      pane.appendChild(h('div.trader-buy-placeholder', 'Select an item to purchase'));
      return pane;
    }
    const def = ITEMS[stock.id];
    if (!def) {
      pane.appendChild(h('div.trader-buy-placeholder', 'Select an item to purchase'));
      return pane;
    }
    const unitPrice = packUnitPrice(def, stock.qty);
    const limits = { credits: this.d.credits, unitPrice, stock };
    const maxQ = maxBuyQty(limits);
    const qty = clampBuyQty(this.buyQty, limits);
    this.buyQty = qty;
    const cost = totalCost(unitPrice, qty);
    const check = canBuy(this.d.credits, unitPrice, qty, stock);
    const canPlus = maxQ > 0 && qty < maxQ;
    const canMinus = qty > 1;
    const canPurchase = check.ok;

    const head = h('div.trader-buy-item');
    head.appendChild(h('img', { src: iconUrl(def.icon, 3), alt: def.name }));
    const meta = h('div.trader-buy-meta');
    meta.appendChild(h('div.name', { style: { color: tierColor(def) } }, def.name));
    meta.appendChild(h('div.type', typeName(def)));
    if (def.desc) meta.appendChild(h('div.desc', def.desc));
    meta.appendChild(h('div.trader-unit-price', h('span.muted', 'Unit '), credits(unitPrice)));
    head.appendChild(meta);
    pane.appendChild(head);

    const qtyRow = h('div.trader-qty', { 'data-trader-qty': '1' });
    const minus = h('button.btn.small', {
      type: 'button',
      'data-qty-minus': '1',
      disabled: !canMinus,
      onClick: () => { if (canMinus) this.setBuyQty(qty - 1); },
    }, '−');
    const plus = h('button.btn.small', {
      type: 'button',
      'data-qty-plus': '1',
      disabled: !canPlus,
      onClick: () => { if (canPlus) this.setBuyQty(qty + 1); },
    }, '+');
    qtyRow.append(minus, h('span.qty-val', { 'data-qty-val': '1' }, String(qty)), plus);
    pane.appendChild(qtyRow);

    const totalRow = h('div.trader-total', h('span.muted', 'Total '), credits(cost));
    totalRow.setAttribute('data-trader-total', '1');
    pane.appendChild(totalRow);

    if (!canPurchase) {
      const why = check.reason === 'credits' ? 'Not enough credits'
        : check.reason === 'stock' ? 'Not enough stock'
          : 'Cannot purchase';
      pane.appendChild(h('div.small.muted.mt', why));
    }

    const buyBtn = h('button.btn.primary', {
      type: 'button',
      'data-trader-buy': '1',
      disabled: !canPurchase,
      onClick: () => { if (canPurchase) this.purchaseSelected(); },
    }, 'Purchase');
    pane.appendChild(h('div.actions', buyBtn));
    return pane;
  },

  renderTrader(body) {
    const main = h('div.stash-main', { 'data-scroll': 'trader' });
    const side = h('div.stash-side.trader-side');
    body.append(main, side);
    const stock = this.traderStock();
    if (this.traderBuyIndex != null) {
      const row = stock[this.traderBuyIndex];
      if (!row || (!row.infinite && (row.left | 0) <= 0)) this.traderBuyIndex = null;
    }
    const buyStock = this.traderBuyIndex != null ? stock[this.traderBuyIndex] : null;
    const sel = this.findSelected();
    main.appendChild(h('h2', 'Trader · Buy'));
    main.appendChild(this.renderStashExpansionCard());

    // Free Loadout (kit_basic) trade-in -> any Common loadout
    const commonKits = Object.values(ITEMS).filter((x) => x.type === 'kit' && x.tier === 'common' && x.id !== 'kit_basic');
    const freeKitCount = (this.d.stash || []).filter((i) => i?.id === 'kit_basic').reduce((a, b) => a + (b.qty || 1), 0);
    if (commonKits.length) {
      main.appendChild(h('h3.mt', `Trade Free Loadout (${freeKitCount} in stash)`));
      main.appendChild(h('div.tiny.muted', 'Trade 1× Free Loadout for any Common loadout.'));
      const tradeList = h('div.list');
      for (const kDef of commonKits) {
        const tradeBtn = h('button.btn.small', {
          type: 'button',
          disabled: freeKitCount < 1,
          onClick: (e) => {
            e.stopPropagation();
            const idx = (this.d.stash || []).findIndex((i) => i?.id === 'kit_basic');
            if (idx < 0) { toast('Need a Free Loadout in stash'); return; }
            const entry = this.d.stash[idx];
            if ((entry.qty || 1) > 1) entry.qty -= 1;
            else this.d.stash.splice(idx, 1);
            // Net-neutral swap after consuming kit_basic; still respect capacity if needed.
            if (!this.tryDepositToStash(makeItem(kDef.id, 1))) {
              // Restore consumed Free Loadout if deposit failed.
              depositToStash(this.d.stash, makeItem('kit_basic', 1), {
                force: true, maxSlots: this.stashMaxSlots(),
              });
              return;
            }
            sfx.play('buy');
            save.commit();
            toast(`Traded Free Loadout for ${kDef.name}`);
            this.render();
          },
        }, 'Trade');
        tradeList.appendChild(h('div.list-item',
          h('img', { src: iconUrl(kDef.icon, 2) }),
          h('span.n',
            h('span', { style: { color: tierColor(kDef) } }, kDef.name),
            h('div.tiny.muted', kDef.desc || 'Common loadout')),
          tradeBtn));
      }
      main.appendChild(tradeList);
    }

    const bySection = Object.fromEntries(TRADER_SECTIONS.map((s) => [s.id, []]));
    const indexByRow = new Map();
    for (let i = 0; i < stock.length; i++) {
      const s = stock[i];
      const def = ITEMS[s.id];
      if (!def || def.id === 'c_heartbloom') continue;
      const sec = traderSection(def);
      if (sec && bySection[sec]) {
        bySection[sec].push(s);
        indexByRow.set(s, i);
      }
    }
    for (const sec of TRADER_SECTIONS) {
      const rows = bySection[sec.id];
      if (!rows.length) continue;
      main.appendChild(h('h3.mt', sec.label));
      const list = h('div.list');
      for (const s of rows) {
        const row = this.renderTraderBuyRow(s, indexByRow.get(s));
        if (row) list.appendChild(row);
      }
      main.appendChild(list);
    }

    const sellPane = h('div.trader-sell-pane', { 'data-scroll': 'trader-side' });
    sellPane.appendChild(h('h2', 'Sell from stash'));
    sellPane.appendChild(h('div.small.muted', `Trader pays ${Math.round(this.sellRate() * 100)}% of value. Loaner gear is worthless.`));
    sellPane.appendChild(this.filterRow(STASH_FILTERS, this.sellFilter, (id) => { this.sellFilter = id; this.render(); }));
    if (this.sellFilter === 'armor') {
      sellPane.appendChild(this.filterRow(ARMOR_CLASS_FILTERS, this.sellArmorClass, (id) => { this.sellArmorClass = id; this.render(); }));
    }
    const filtered = this.sortedStash(this.sellFilter, this.sellArmorClass);
    const grid = h('div.grid.mt');
    for (const it of filtered) {
      grid.appendChild(itemSlot(it, {
        selected: sel && sel.item.uid === it.uid,
        onClick: () => { this.selected = { uid: it.uid, where: 'stash' }; this.render(); },
      }));
    }
    sellPane.appendChild(grid);
    if (this.d.stash.length && !filtered.length) sellPane.appendChild(h('div.muted.small.mt', 'No items in this category.'));
    sellPane.appendChild(h('div.mt'));
    sellPane.appendChild(this.renderDetail(sel && sel.where === 'stash' ? sel : null, 'trader'));

    side.append(sellPane, this.renderTraderPurchasePanel(buyStock));
  },

  isSellable(item) {
    return !!item && !item.loaner && item.id !== CROWBAR_ID && !ITEMS[item.id]?.fixed;
  },

  sellTotal(uids) {
    const rate = this.sellRate();
    let total = 0;
    for (const uid of uids) {
      const it = this.d.stash.find((i) => i.uid === uid);
      if (it && this.isSellable(it)) total += Math.floor(itemValue({ ...it, qty: 1 }) * rate * it.qty);
    }
    return total;
  },

  confirmSell(uids) {
    const items = uids.map((u) => this.d.stash.find((i) => i.uid === u)).filter((i) => this.isSellable(i));
    if (!items.length) return;
    const total = this.sellTotal(items.map((i) => i.uid));
    const names = items.slice(0, 6).map((i) => h('div.small', `${i.qty > 1 ? i.qty + '× ' : ''}${ITEMS[i.id]?.name || i.id}`));
    if (items.length > 6) names.push(h('div.small.muted', `…and ${items.length - 6} more`));
    modal('Sell items?', [
      h('p', `Sell ${items.length} stack${items.length === 1 ? '' : 's'} for ${total} credits? This cannot be undone.`),
      ...names,
    ], [['Cancel'], ['Sell', () => this.sellStacks(items.map((i) => i.uid)), 'primary']]);
  },

  sellStacks(uids) {
    const total = this.sellTotal(uids);
    const set = new Set(uids.filter((u) => this.isSellable(this.d.stash.find((i) => i.uid === u))));
    this.d.stash = this.d.stash.filter((i) => !set.has(i.uid));
    this.d.credits += total;
    this.d.stats.creditsEarned += total;
    this.sellPick = new Set();
    if (this.selected && set.has(this.selected.uid)) this.selected = null;
    sfx.play('coin');
    toast(`Sold for ${total} credits`);
    this.normalize();
    save.commit();
    this.render();
  },

  sellRate() {
    const st = computeStats(this.d, this.inv);
    return st.sellPriceBonus != null ? st.sellPriceBonus : 1;
  },

  sell(item, qty) {
    if (item.loaner) { toast('Cannot sell loaner gear'); return; }
    if (item.id === CROWBAR_ID || ITEMS[item.id]?.fixed) { toast('Cannot sell'); return; }
    const unit = itemValue({ ...item, qty: 1 });
    const total = Math.floor(unit * this.sellRate() * qty);
    if (item.qty <= qty) this.d.stash = this.d.stash.filter((i) => i.uid !== item.uid);
    else item.qty -= qty;
    this.d.credits += total;
    this.d.stats.creditsEarned += total;
    sfx.play('coin');
    if (item.qty <= qty) this.selected = null;
    save.commit();
    this.render();
  }
  });
}
