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
import {
  BIOMES, DEPLOY_MAPS, resolveDeployMapId, unlockedDeployMapIds,
} from '../../data/biomes.js';
import { DEBUG } from '../../config.js';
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

import { TYPE_ORDER, TRADER_STOCK_VER, ARMOR_CLASS_FILTERS, NAV_TABS, playerPortrait, invalidatePlayerPortraits } from './constants.js';
import { stopHideout } from '../hideout/hideoutBridge.js';

/** @param {object} proto */
export function applyCore(proto) {
  Object.assign(proto, {
  makeInventory() {
    const stats = computeStats(this.d, null);
    const inv = new Inventory(this.d.loadout, { slots: stats.slots, weight: stats.weight, ammoWeight: stats.ammoWeight });
    // bonus slots depend on attributes only
    return inv;
  },

  persist() {
    this.d.loadout = this.inv.serialize();
    save.commit();
  },

  syncRaidTierForBiome() {
    if (this.biome === 'training') {
      this.raidTier = 'standard';
      this.raidMutators = [];
      return;
    }
    this.raidTier = clampTierForBiome(this.d.raidTiers, this.biome, this.raidTier);
    if (!areMutatorsUnlocked(this.d.raidTiers, this.biome, this.raidTier)) {
      this.raidMutators = [];
      return;
    }
    const maxM = tierById(this.raidTier).mutatorsMax;
    this.raidMutators = (this.raidMutators || []).slice(0, maxM);
  },

  broadcastRaidOpts() {
    if (!liveNet?.connected || liveNet.isHost) {
      this.d.selectedTier = this.raidTier;
      this.d.selectedMutators = [...(this.raidMutators || [])];
      save.commit();
    }
    if (liveNet?.connected && liveNet.isHost) {
      liveNet.broadcast({ t: 'raidOpts', tier: this.raidTier, mutators: this.raidMutators });
    }
  },

  setBiome(id, { persist = true } = {}) {
    const unlocked = unlockedDeployMapIds(this.d?.raidTiers, { debug: DEBUG });
    // Keep testing/dev easy: DEBUG unlocks all; otherwise resolveDeployMapId gates observatory.
    const next = resolveDeployMapId(id, { unlockedIds: unlocked });
    this.biome = next;
    if (!liveNet?.connected || liveNet.isHost) this.syncRaidTierForBiome();
    if (persist) {
      this.d.selectedMap = next;
      save.commit();
    }
    if (persist && liveNet?.isHost) {
      this.syncOpenRoomListing();
      this.broadcastRaidOpts();
    }
    return next;
  },

  normalize() {
    const inv = this.inv;
    ensureArmorEquipSlots(inv.eq);
    const stats = computeStats(this.d, inv);
    inv.bonus = { slots: stats.slots, weight: stats.weight };
    const maxSlots = this.stashMaxSlots();
    const beforeSlots = (this.d.stash || []).filter(Boolean).length;
    // Overflow when kit/slots shrink: return truncated bag items to stash (never deleted).
    for (const it of inv.ensureBagSlots()) {
      depositToStash(this.d.stash, it, { force: true, maxSlots });
    }
    // Kit change can shrink quick-use / safe — overflow goes bag then stash (never deleted).
    const overflow = inv.trimInactiveSlots();
    for (const it of overflow) depositToStash(this.d.stash, it, { force: true, maxSlots });
    for (const it of inv.ensureBagSlots()) {
      depositToStash(this.d.stash, it, { force: true, maxSlots });
    }
    if (this.hasLoaner()) {
      for (const s of SAFE_SLOTS) {
        if (inv.eq[s]) {
          depositToStash(this.d.stash, inv.eq[s], { force: true, maxSlots });
          inv.eq[s] = null;
        }
      }
    }
    // Crowbar is fixed gear — never keep in loadout/stash
    for (const s of EQUIP_SLOTS) if (inv.eq[s]?.id === CROWBAR_ID) inv.eq[s] = null;
    this.d.stash = this.d.stash.filter((i) => i && i.id !== CROWBAR_ID);
    this.mergeStashStacks();
    const after = stashCapacityState(this.d.stash, maxSlots);
    if (after.overflow && after.used > beforeSlots) {
      toast(`Stash overflow (${after.label}) — sell or expand capacity`);
    }
    this.persist();
    // Lobby figures + co-op roster: refresh layered look after gear changes.
    invalidatePlayerPortraits();
    try { liveNet?.syncAppearance?.(); } catch (_) { /* offline */ }
  },

  stashMaxSlots() {
    return getStashMaxSlots(this.d);
  },

  stashCap() {
    return stashCapacityState(this.d.stash, this.stashMaxSlots());
  },

  toastStashFull() {
    const cap = this.stashCap();
    sfx.play('deny');
    toast(`Stash full (${cap.label}) — sell or clear items first`);
  },

  tryDepositToStash(item) {
    if (!item) return false;
    const maxSlots = this.stashMaxSlots();
    if (!canDepositToStash(this.d.stash, item, maxSlots)) {
      this.toastStashFull();
      return false;
    }
    const res = depositToStash(this.d.stash, item, { force: false, maxSlots });
    if (!res.ok) {
      this.toastStashFull();
      return false;
    }
    return true;
  },

  mergeStashStacks() {
    normalizeStashStacks(this.d.stash);
  },

  moveLoadoutItemToStash(uid) {
    const res = transferLoadoutToStash(this.d.stash, this.inv, uid, { maxSlots: this.stashMaxSlots() });
    if (!res.ok) {
      if (res.reason === 'stash_full') this.toastStashFull();
      else { sfx.play('deny'); toast('Cannot move item'); }
      return;
    }
    this.selected = res.item ? { uid: res.item.uid, where: 'stash' } : null;
    this.normalize();
    this.render();
  },

  hasLoaner() {
    return this.inv.hasLoaner?.() ?? this.inv.allItems().some((i) => i.loaner);
  },

  isFreeLoadoutSelected() {
    return isFreeLoadoutPending(this.d);
  },

  stripLoanerItems() {
    const inv = this.inv;
    for (const s of EQUIP_SLOTS) {
      if (inv.eq[s]?.loaner) inv.eq[s] = null;
    }
    inv.bag = inv.bag.map((b) => (b?.loaner ? null : b));
    inv.ensureBagSlots();
    this.d.stash = (this.d.stash || []).filter((i) => i && !i.loaner);
  },

  mount() {
    const root = h('div.stash');
    this.root = root;
    ui().appendChild(root);
    window.addEventListener('keydown', this._onKey);
    // Free Kit is hub-flag only — never keep loaner items around to sell/stash.
    if (this.isFreeLoadoutSelected()) this.stripLoanerItems();
    // Resume an existing party session only after root exists. setLevel emits
    // 'roster', and the roster handler calls render() — that used to run in the
    // constructor and crash with a black screen on multiplayer "Back to party".
    if (liveNet?.connected) {
      this.bindNet(liveNet);
      liveNet.setLevel?.(this.d.level);
      // Re-sync host map and difficulty so guests match after raid → lobby remount.
      if (liveNet.isHost) {
        liveNet.broadcast({ t: 'biome', biome: this.biome });
        this.broadcastRaidOpts();
        import('../hideout/hideoutBridge.js').then((m) => m.syncNetHideout(true)).catch(() => {});
      }
    }
    this.render();
  },

  onKey(e) {
    if (e.key !== 'Escape' || e.repeat) return;
    // Overlays (Settings / modals) are closed by the global capture handler first.
    if (hasOverlay()) return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) {
      e.target.blur();
      e.preventDefault();
      return;
    }
    e.preventDefault();
    if (this.sellPick.size) {
      this.sellPick = new Set();
      this.render();
      return;
    }
    if (this.itemMenu) {
      this.itemMenu = null;
      this.render();
      return;
    }
    if (this.peerMenu) {
      this.peerMenu = null;
      this.render();
      return;
    }
    if (this.profileOpen) {
      this.profileOpen = false;
      this.render();
      return;
    }
    if (this.mapSelectOpen) {
      this.mapSelectOpen = false;
      this.tab = 'lobby';
      this.render();
      return;
    }
    if (this.joinOpen) {
      this.setJoinOpen(false);
      this.render();
      return;
    }
    if (this.preRaid) {
      this.preRaid = false;
      this.tab = 'lobby';
      this.render();
      return;
    }
    // Esc on Lobby (no modal/popover/input): do nothing — never Settings, never title.
    if (this.tab === 'lobby') return;
    // Any other tab → Lobby. Spam Esc always lands on Lobby and stays.
    this.tab = 'lobby';
    this.profileOpen = false;
    this.mapSelectOpen = false;
    this.setJoinOpen(false);
    this.preRaid = false;
    this.peerMenu = null;
    this.itemMenu = null;
    this.render();
  },

  goLobby() {
    this.tab = 'lobby';
    this.preRaid = false;
    this.mapSelectOpen = false;
    this.setJoinOpen(false);
    this.peerMenu = null;
    this.itemMenu = null;
    this.profileOpen = false;
    this.render();
  },

  captureScroll() {
    const out = {};
    if (!this.root) return out;
    this.root.querySelectorAll('[data-scroll]').forEach((el) => {
      const key = el.getAttribute('data-scroll');
      if (!key) return;
      out[key] = { top: el.scrollTop, left: el.scrollLeft };
    });
    return out;
  },

  restoreScroll(saved) {
    if (!this.root || !saved) return;
    this.root.querySelectorAll('[data-scroll]').forEach((el) => {
      const key = el.getAttribute('data-scroll');
      const s = saved[key];
      if (!s) return;
      el.scrollTop = s.top;
      el.scrollLeft = s.left;
    });
  },

  render() {
    // Net events can fire before mount finishes; never touch a missing root.
    if (!this.root) return;
    killTooltip();
    const savedScroll = this.captureScroll();
    clear(this.root);
    this.d = save.data;
    const d = this.d;
    const partyNet = liveNet?.connected ? liveNet : null;
    const claimable = countClaimableQuests(d);
    const nav = h('div.top-nav', NAV_TABS.map(([id, label]) => {
      const tab = h('button.top-nav-tab', {
        type: 'button',
        'data-tab': id,
        cls: (!this.preRaid && !this.mapSelectOpen && this.tab === id) ? 'active' : '',
        onClick: () => {
          sfx.play('ui');
          this.tab = id;
          this.preRaid = false;
          this.mapSelectOpen = false;
          this.setJoinOpen(false);
          this.peerMenu = null;
          this.itemMenu = null;
          this.profileOpen = false;
          this.render();
        },
      }, label);
      if (id === 'quests' && claimable > 0) {
        tab.appendChild(h('span.nav-claim-badge', { title: `${claimable} quest${claimable === 1 ? '' : 's'} ready to claim` }, '!'));
      }
      return tab;
    }));
    const topRight = h('div.top-right',
      h('button.credits-btn', {
        type: 'button', title: 'Open Trader',
        onClick: () => {
          sfx.play('ui');
          this.tab = 'trader'; this.preRaid = false; this.mapSelectOpen = false;
          this.setJoinOpen(false); this.peerMenu = null; this.itemMenu = null; this.profileOpen = false;
          this.render();
        },
      }, credits(d.credits)),
      this.renderProfileChip(partyNet),
      btn('Settings', () => showSettings(() => this.render()), 'small ghost'),
    );
    const top = h('div.topbar',
      h('span.brand', 'SCORMA'),
      nav,
      topRight,
    );
    const shell = h('div.stash-shell', h('div.stash-content'));
    this.root.append(top, shell);
    const body = h('div.stash-body');
    shell.querySelector('.stash-content').appendChild(body);

    if (this.preRaid) {
      this.renderPreRaid(body);
    } else if (this.mapSelectOpen) {
      this.renderMapSelect(body);
    } else {
      if (this.tab !== 'lobby') stopHideout();
      switch (this.tab) {
        case 'lobby': this.renderLobby(body); break;
        case 'loadout': this.renderLoadout(body); break;
        case 'trader': this.renderTrader(body); break;
        case 'crafting': this.renderCrafting(body); break;
        case 'attributes': this.renderAttributes(body); break;
        case 'journal': this.renderJournal(body); break;
        case 'quests': this.renderQuestsTab(body); break;
        case 'cosmetics': this.renderCosmeticsTab(body); break;
        default: this.renderLobby(body); break;
      }
    }
    if (this.profileOpen) this.root.appendChild(this.renderProfilePopup());
    if (this.peerMenu) this.root.appendChild(this.renderPeerMenu());
    if (this.itemMenu) this.root.appendChild(this.renderItemContextMenu());
    const onLobbyTab = this.tab === 'lobby';
    document.getElementById('app')?.classList.toggle(
      'hub-hideout-map-open',
      onLobbyTab && !!this.mapSelectOpen && !this.preRaid,
    );
    document.getElementById('app')?.classList.toggle('hub-hideout-preraid-open', onLobbyTab && !!this.preRaid);
    // Restore after layout so scrollHeight is valid.
    requestAnimationFrame(() => {
      this.restoreScroll(savedScroll);
      const activeNav = this.root?.querySelector('.top-nav-tab.active');
      activeNav?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
  },

  filterRow(filters, selected, onSelect) {
    return h('div.filter-row', filters.map((f) => btn(f.label, () => onSelect(f.id), `small${selected === f.id ? ' active' : ''}`)));
  },

  findSelected() {
    if (!this.selected) return null;
    if (this.selected.where === 'stash') {
      const it = this.d.stash.find((i) => i.uid === this.selected.uid);
      return it ? { item: it, where: 'stash' } : null;
    }
    const f = this.inv.find(this.selected.uid);
    return f ? { item: f.item, where: f.where } : null;
  },

  takeFromStashById(id, qty) {
    let need = qty;
    const got = [];
    this.d.stash = this.d.stash.filter((it) => {
      if (need <= 0 || it.id !== id) return true;
      const take = Math.min(need, it.qty);
      need -= take;
      got.push({ ...it, qty: take });
      it.qty -= take;
      return it.qty > 0;
    });
    return got;
  },

  countInStash(id) {
    let n = 0;
    for (const i of this.d.stash) if (i.id === id) n += i.qty;
    return n;
  },

  removeFromStash(id, qty) {
    let left = qty;
    for (let i = this.d.stash.length - 1; i >= 0 && left > 0; i--) {
      const it = this.d.stash[i];
      if (it.id !== id) continue;
      const take = Math.min(it.qty, left);
      it.qty -= take;
      left -= take;
      if (it.qty <= 0) this.d.stash.splice(i, 1);
    }
  }
  });
}
