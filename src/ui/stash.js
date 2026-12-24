import { h, btn, clear, credits, itemSlot, itemDropZone, toast, modal, statLines, statRow, fillItemBody, tierColor, typeName, killTooltip, ui, hasOverlay, renderAttachmentDetails } from './dom.js';
import { tryDragAttach, isAttachDragItem } from '../systems/dragAttach.js';
import { save } from '../systems/save.js';
import { STORY_TRACKS, DAILY_BY_ID } from '../data/questChains.js';
import {
  ensureDailyContracts, getActiveStoryQuest, getTrackClaimedCount, claimQuestReward,
  countClaimableQuests,
} from '../systems/questTracker.js';
import { sfx } from '../systems/sfx.js';
import { app } from '../app.js';
import { Inventory, EQUIP_SLOTS, SLOT_NAMES, slotAccepts, WEAPON_SLOTS, QUICK_SLOTS, SAFE_SLOTS, isSafeSlot, isQuickSlot, isFreeLoadoutPending } from '../systems/inventory.js';
import { CROWBAR_ID } from '../data/items.js';
import { ITEMS, itemDef, itemName, itemValue, makeItem, canAttachMod, allItemsOfType, traderBuyPrice } from '../data/items.js';
import {
  weaponAttachSlots, ensureWeaponArrays, canAttachMod as modUiCanAttach,
  attachedAt, setAttached, droneModuleMattSlots, droneMattAt, setDroneMatt,
  droneTurretAmmoCap, droneMaxHp,
} from '../systems/modUi.js';
import {
  packUnitPrice, totalCost, maxBuyQty, clampBuyQty, canBuy, executeTraderBuy,
} from '../systems/traderBuy.js';
import { computeStats } from '../systems/stats.js';
import {
  RECIPES, recipeIsUnlocked, recipeRequiresBlueprint,
  BLUEPRINT_TOTAL, countUnlockedBlueprints, blueprintDropHint,
} from '../data/recipes.js';
import {
  NODES, EDGES, BRANCHES, describeStats, nodeStatLabel, sumStats, xpForLevel, resetCost, treeBounds,
  spentPoints, canUnlock, SLOT_NODES,
} from '../data/attributes.js';
import { createNodeIconElement } from '../data/skillTreeIcons.js';
import {
  ensureSkillSave, nodeKind, kindLabel, costOf, spentOn, slotsAvailable, branchColor, branchName,
  neighborPrerequisiteNames, nodeEffectText, nodeMatchesQuery, tryUnlock, canRespecNode, tryRespecNode,
  applyFullReset, equipActive, unequipSlot, keystoneIsOn, toggleKeystone, nodeHitRadius,
  edgeEndpoints, respecCreditCost,
} from './skillTreeLogic.js';
import { LORE } from '../data/lore.js';
import { BIOMES, DEPLOY_MAPS, resolveDeployMapId } from '../data/biomes.js';
import { TIER_NAMES, TIERS, TIER_INDEX, OPEN_ROOMS_ENABLED } from '../config.js';
import { iconUrl, spriteUrl } from '../gen/textures.js';
import { PLAYER } from '../gen/sprites.js';
import { Rng, randomSeed } from '../systems/rng.js';
import { showSettings } from './menu.js';
import { createNet, clearNet, net as liveNet } from '../net/net.js';
import {
  isOpenRoomsEnabled,
  defaultRoomPublic,
  getOpenRoomsDirectory,
  teardownOpenRoomsDirectory,
  syncPublicRoom,
  LIST_REFRESH_MS,
} from '../net/directory.js';
import { TEAM_COLORS } from './lobby.js';
import { getGenOverrides, getPresetRoomList } from '../editor/store.js';
import { LOBBY_QUESTS } from '../systems/quests.js';
import {
  STASH_FILTERS, TRADER_SECTIONS, CRAFT_CATS,
  matchesStashFilter, traderSection, craftCategoryForRecipe,
} from '../data/categories.js';
import {
  sumDisplayedItemValues,
  transferStashToLoadout,
  transferLoadoutToStash,
} from '../systems/quickTransfer.js';
import {
  getStashMaxSlots,
  stashCapacityState,
  normalizeStashStacks,
  depositToStash,
  canDepositToStash,
  buyStashUpgrade,
  stashUpgradeInfo,
  canBuyStashUpgrade,
} from '../systems/stashCapacity.js';
import {
  TIERS as RAID_TIERS, MUTATORS, tierById, isTierUnlocked, areMutatorsUnlocked, clampTierForBiome,
  normalizeRaidSetup, resolveRaidMods, baseBossChance, bossChanceWithTier,
  formatRaidModsLabel,
} from '../data/raidModifiers.js';
import {
  ARMOR_SLOTS, ARMOR_CLASSES, ARMOR_SETS, classDisplayName, socketsForRarity, normalizeArmorInstance,
} from '../data/armor.js';
import { repairCostFor } from '../systems/defense.js';
import { socketGem, unsocketGem, isGemItem } from '../systems/sockets.js';
import {
  armorPieceBroken, ensureArmorEquipSlots, formatArmorDurability, readArmorHud,
  equippedArmorDurabilityWarnings, formatArmorDurabilityWarning,
} from './armorUi.js';

const TYPE_ORDER = ['gun', 'magic', 'melee', 'kit', 'armor', 'gem', 'tool', 'mod', 'rune', 'consumable', 'ammo', 'key', 'blueprint', 'material', 'lore'];
const TRADER_STOCK_VER = 6;
const ARMOR_CLASS_FILTERS = [
  { id: 'all', label: 'All classes' },
  ...Object.values(ARMOR_CLASSES).map((c) => ({ id: c.id, label: c.name })),
];
const NAV_TABS = [
  ['lobby', 'Lobby'],
  ['loadout', 'Stash'],
  ['trader', 'Trader'],
  ['crafting', 'Crafting'],
  ['attributes', 'Skills'],
  ['journal', 'Journal'],
  ['quests', 'Quests'],
];

let screen = null;
let playerPortraitUrl = null;
function playerPortrait() {
  if (!playerPortraitUrl) playerPortraitUrl = spriteUrl(PLAYER.down, 6);
  return playerPortraitUrl;
}

export function showStash(tab = 'lobby') {
  // Legacy deploy tab → lobby home.
  if (tab === 'deploy') tab = 'lobby';
  // Always detach first so a prior orphaned StashScreen cannot keep net/key handlers.
  detachStash();
  screen = new StashScreen(tab);
  screen.mount();
}

export function getStashScreen() {
  return screen;
}

export function detachStash() {
  if (!screen) return;
  window.removeEventListener('keydown', screen._onKey);
  screen._clearNetHandlers?.();
  screen._stopOpenRoomsBrowser?.();
  // Keep directory heartbeats alive across stash remounts while still hosting a public room.
  // Full teardown happens on leaveParty / beforeunload inside directory.js.
  screen = null;
}

class StashScreen {
  constructor(tab) {
    this.tab = tab || 'lobby';
    this.selected = null; // { uid, where: 'stash' | 'loadout' }
    this.d = save.data;
    this.inv = this.makeInventory();
    this.selectedRecipe = null;
    this.selectedNode = 'core';
    this.journalSel = { kind: 'lore', id: LORE[0]?.id || null };
    this.treeCam = null; // { x, y, z } — set on first Skills render
    this.treeSearch = '';
    this.treeBranchFilter = null;
    this.treeSearchFocus = false;
    this.treeSearchCaret = 0;
    ensureSkillSave(this.d);
    this.sellPick = new Set();
    this.stashOrder = ['auto', 'rarity', 'value', 'name', 'custom'].includes(this.d.stashOrder) ? this.d.stashOrder : 'auto';
    // Preserve last selected map, difficulty, and mutators across raid → lobby remounts (and page reloads).
    this.biome = resolveDeployMapId(this.d.selectedMap);
    this.raidTier = clampTierForBiome(this.d.raidTiers, this.biome, this.d.selectedTier || 'standard');
    this.raidMutators = areMutatorsUnlocked(this.d.raidTiers, this.biome, this.raidTier) && Array.isArray(this.d.selectedMutators)
      ? this.d.selectedMutators.slice(0, tierById(this.raidTier).mutatorsMax)
      : [];
    this.joinCode = '';
    this.joinOpen = false;
    this.profileOpen = false;
    this.mapSelectOpen = false;
    this.preRaid = false;
    this.peerMenu = null; // { id, x, y } host context menu on teammate
    this.stashFilter = 'all';
    this.stashArmorClass = 'all';
    this.sellFilter = 'all';
    this.sellArmorClass = 'all';
    this.craftCatFilter = 'all';
    this.traderBuyIndex = null; // selected stock row index in traderStock()
    this.buyQty = 1;
    this.trainingMonsters = false;
    this.trainingFriendlyFire = false;
    this.partyStatus = '';
    this.partyStarted = false;
    this.hoveredUid = null;
    this.chatDraft = '';
    // Experimental Open Rooms (PeerJS directory). Private by default when hosting.
    this.roomPublic = defaultRoomPublic();
    this.openRooms = [];
    this.openRoomsStatus = ''; // '' | 'loading' | 'empty' | 'error'
    this.openRoomsError = '';
    this._openRoomsTimer = null;
    this._openRoomsRefreshing = false;
    this._netUnsubs = [];
    this._onKey = (e) => this.onKey(e);
    this.normalize();
    // Net resume happens in mount() — bindNet/setLevel emit 'roster' which calls
    // render(), and render requires this.root (set only after mount).
  }

  makeInventory() {
    const stats = computeStats(this.d, null);
    const inv = new Inventory(this.d.loadout, { slots: stats.slots, weight: stats.weight, ammoWeight: stats.ammoWeight });
    // bonus slots depend on attributes only
    return inv;
  }

  persist() {
    this.d.loadout = this.inv.serialize();
    save.commit();
  }

  /** Clamp raid tier/mutators to what is unlocked for the current biome (Training is always Standard). */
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
  }

  broadcastRaidOpts() {
    if (!liveNet?.connected || liveNet.isHost) {
      this.d.selectedTier = this.raidTier;
      this.d.selectedMutators = [...(this.raidMutators || [])];
      save.commit();
    }
    if (liveNet?.connected && liveNet.isHost) {
      liveNet.broadcast({ t: 'raidOpts', tier: this.raidTier, mutators: this.raidMutators });
    }
  }

  /** Set lobby map and persist when the local player (solo / host) chooses it. */
  setBiome(id, { persist = true } = {}) {
    const next = resolveDeployMapId(id);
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
  }

  // Keeps the loadout legal: bag overflow goes back to the stash.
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
  }

  stashMaxSlots() {
    return getStashMaxSlots(this.d);
  }

  stashCap() {
    return stashCapacityState(this.d.stash, this.stashMaxSlots());
  }

  /** Toast + deny sfx when voluntary stash deposit is blocked. */
  toastStashFull() {
    const cap = this.stashCap();
    sfx.play('deny');
    toast(`Stash full (${cap.label}) — sell or clear items first`);
  }

  /**
   * Voluntary deposit into stash. Returns true on success.
   * @param {object} item
   */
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
  }

  mergeStashStacks() {
    normalizeStashStacks(this.d.stash);
  }

  /** Voluntary loadout → stash via UI button. */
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
  }

  hasLoaner() {
    return this.inv.hasLoaner?.() ?? this.inv.allItems().some((i) => i.loaner);
  }

  isFreeLoadoutSelected() {
    return isFreeLoadoutPending(this.d);
  }

  /** Remove any leftover loaner gear from loadout/stash (legacy Free Kit exploit cleanup). */
  stripLoanerItems() {
    const inv = this.inv;
    for (const s of EQUIP_SLOTS) {
      if (inv.eq[s]?.loaner) inv.eq[s] = null;
    }
    inv.bag = inv.bag.map((b) => (b?.loaner ? null : b));
    inv.ensureBagSlots();
    this.d.stash = (this.d.stash || []).filter((i) => i && !i.loaner);
  }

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
      }
    }
    this.render();
  }

  unmount() {
    window.removeEventListener('keydown', this._onKey);
    if (this.root) this.root.remove();
    this.root = null;
    if (screen === this) screen = null;
  }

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
    this.render();
  }

  goLobby() {
    this.tab = 'lobby';
    this.preRaid = false;
    this.mapSelectOpen = false;
    this.setJoinOpen(false);
    this.peerMenu = null;
    this.profileOpen = false;
    this.render();
  }

  captureScroll() {
    const out = {};
    if (!this.root) return out;
    this.root.querySelectorAll('[data-scroll]').forEach((el) => {
      const key = el.getAttribute('data-scroll');
      if (!key) return;
      out[key] = { top: el.scrollTop, left: el.scrollLeft };
    });
    return out;
  }

  restoreScroll(saved) {
    if (!this.root || !saved) return;
    this.root.querySelectorAll('[data-scroll]').forEach((el) => {
      const key = el.getAttribute('data-scroll');
      const s = saved[key];
      if (!s) return;
      el.scrollTop = s.top;
      el.scrollLeft = s.left;
    });
  }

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
        cls: (!this.preRaid && !this.mapSelectOpen && this.tab === id) ? 'active' : '',
        onClick: () => {
          sfx.play('ui');
          this.tab = id;
          this.preRaid = false;
          this.mapSelectOpen = false;
          this.setJoinOpen(false);
          this.peerMenu = null;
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
          this.setJoinOpen(false); this.peerMenu = null; this.profileOpen = false;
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
      switch (this.tab) {
        case 'lobby': this.renderLobby(body); break;
        case 'loadout': this.renderLoadout(body); break;
        case 'trader': this.renderTrader(body); break;
        case 'crafting': this.renderCrafting(body); break;
        case 'attributes': this.renderAttributes(body); break;
        case 'journal': this.renderJournal(body); break;
        case 'quests': this.renderQuestsTab(body); break;
        default: this.renderLobby(body); break;
      }
    }
    if (this.profileOpen) this.root.appendChild(this.renderProfilePanel());
    if (this.peerMenu) this.root.appendChild(this.renderPeerMenu());
    // Restore after layout so scrollHeight is valid.
    requestAnimationFrame(() => this.restoreScroll(savedScroll));
  }

  renderProfileChip(partyNet = null) {
    const d = this.d;
    const need = xpForLevel(d.level);
    const pct = need > 0 ? Math.min(1, d.xp / need) : 0;
    const r = 16;
    const c = 2 * Math.PI * r;
    const dash = `${pct * c} ${c}`;
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'xp-ring');
    svg.setAttribute('viewBox', '0 0 40 40');
    svg.setAttribute('width', '40');
    svg.setAttribute('height', '40');
    const bg = document.createElementNS(ns, 'circle');
    bg.setAttribute('cx', '20'); bg.setAttribute('cy', '20'); bg.setAttribute('r', String(r));
    bg.setAttribute('fill', 'none'); bg.setAttribute('stroke', '#2a2634'); bg.setAttribute('stroke-width', '3');
    const fg = document.createElementNS(ns, 'circle');
    fg.setAttribute('cx', '20'); fg.setAttribute('cy', '20'); fg.setAttribute('r', String(r));
    fg.setAttribute('fill', 'none'); fg.setAttribute('stroke', '#ffd35a'); fg.setAttribute('stroke-width', '3');
    fg.setAttribute('stroke-dasharray', dash); fg.setAttribute('stroke-linecap', 'butt');
    fg.setAttribute('transform', 'rotate(-90 20 20)');
    svg.append(bg, fg);
    const lvl = h('span.xp-lvl', String(d.level));
    const circle = h('div.xp-circle', {
      title: `XP ${d.xp} / ${need}`,
      onClick: () => { sfx.play('ui'); this.tab = 'attributes'; this.profileOpen = false; this.render(); },
    }, svg, lvl);
    if (d.attrPoints > 0) circle.appendChild(h('span.xp-badge', String(d.attrPoints)));
    const name = h('button.profile-name', {
      onClick: (e) => { e.currentTarget.blur(); sfx.play('ui'); this.profileOpen = !this.profileOpen; this.render(); },
    }, d.name);
    return h('div.profile-chip', name, circle);
  }

  confirmLeaveParty() {
    const net = liveNet;
    const isHost = !!net?.isHost;
    const others = isHost ? (net.roster || []).filter((p) => p.id !== net.myId) : [];
    const title = isHost ? 'Close room?' : 'Leave room?';
    const body = isHost
      ? (others.length
        ? `Close the room for everyone, or transfer host to ${others[0].name || 'another player'} and leave?`
        : 'Everyone will be disconnected.')
      : 'You will leave this multiplayer room.';
    const okLabel = isHost ? 'Close room' : 'Leave room';
    const buttons = [['Cancel']];
    if (isHost && others.length) {
      const next = others[0];
      buttons.push(['Transfer & Leave', () => {
        const name = save.data.name;
        const level = save.data.level;
        this.peerMenu = null;
        this.partyStatus = 'Transferring host…';
        this.render();
        net.transferHostAndBecomeClient(next.id, { name, level }).then(() => {
          getOpenRoomsDirectory()?.stopPublishing?.().catch?.(() => {});
          this.leaveParty();
          this.partyStatus = '';
          this.goLobby();
          toast(`Host transferred to ${next.name || 'player'}`);
        }).catch((e) => {
          toast(e?.message || 'Host transfer failed — closed room');
          this.leaveParty();
          this.partyStatus = '';
          this.goLobby();
        });
      }, 'primary']);
    }
    buttons.push([okLabel, () => {
      this.leaveParty();
      this.goLobby();
    }, 'danger']);
    modal(title, [h('p', body)], buttons);
  }

  promotePeer(p) {
    const net = liveNet;
    if (!net?.isHost || !p || p.id === net.myId) return;
    modal('Transfer host?', [h('p', `Make ${p.name || 'this player'} the party leader?`)], [['Cancel'], ['Promote', () => {
      const name = save.data.name;
      const level = save.data.level;
      this.peerMenu = null;
      this.partyStatus = 'Transferring host…';
      this.render();
      net.transferHostAndBecomeClient(p.id, { name, level }).then(() => {
        // Old host is now a client — stop directory heartbeats; successor publishes if Public.
        getOpenRoomsDirectory()?.stopPublishing?.().catch?.(() => {});
        this.bindNet(liveNet);
        this.partyStatus = '';
        this.goLobby();
        toast(`Host transferred to ${p.name || 'player'}`);
      }).catch((e) => {
        toast(e?.message || 'Host transfer failed — left the party');
        this.leaveParty();
        this.goLobby();
      });
    }, 'danger']]);
  }

  kickPeer(p) {
    const net = liveNet;
    if (!net?.isHost || !p || p.id === net.myId) return;
    modal('Kick from party?', [h('p', `Remove ${p.name || 'this player'} from the room?`)], [['Cancel'], ['Kick', () => {
      net.kick(p.id);
      this.peerMenu = null;
      toast(`Kicked ${p.name || 'player'}`);
      this.render();
    }, 'danger']]);
  }

  renderPeerMenu() {
    const net = liveNet;
    const menu = this.peerMenu;
    if (!menu || !net?.isHost) return h('div');
    const p = net.roster.find((r) => r.id === menu.id);
    if (!p || p.id === net.myId) return h('div');
    const root = h('div.peer-menu-backdrop', {
      onClick: () => { this.peerMenu = null; this.render(); },
    });
    const panel = h('div.peer-menu', {
      style: { left: `${Math.min(window.innerWidth - 200, Math.max(8, menu.x))}px`, top: `${Math.min(window.innerHeight - 100, Math.max(8, menu.y))}px` },
      onClick: (e) => e.stopPropagation(),
    },
      h('div.peer-menu-title', p.name || 'Crawler'),
      btn('Promote to party leader', () => this.promotePeer(p), 'small'),
      btn('Kick from party', () => this.kickPeer(p), 'small danger'),
    );
    root.appendChild(panel);
    return root;
  }

  renderPartyRoomCode(net) {
    const code = String(net.code || '');
    const copy = () => {
      const done = () => toast('Copied room code');
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(code).then(done).catch(() => {
          try {
            const ta = document.createElement('textarea');
            ta.value = code;
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            ta.remove();
            done();
          } catch (e) { toast(code); }
        });
      } else {
        toast(code);
      }
    };
    const row = h('div.party-code',
      h('span.party-code-label', 'ROOM'),
      h('span.party-code-val', code),
      btn('Copy', copy, 'small'),
      btn(net.isHost ? 'Close' : 'Leave', () => this.confirmLeaveParty(), 'small danger'),
    );
    if (OPEN_ROOMS_ENABLED && net.isHost) {
      row.appendChild(h('button.btn.small.party-visibility', {
        cls: this.roomPublic ? 'public' : 'private',
        title: this.roomPublic ? 'Listed in Open Rooms' : 'Hidden from Open Rooms',
        onClick: (e) => {
          e.preventDefault();
          sfx.unlock();
          sfx.play('ui');
          try { e.currentTarget?.blur?.(); } catch (_) { /* ignore */ }
          this.toggleRoomPublic();
        },
      }, this.roomPublic ? 'Public' : 'Private'));
    }
    return row;
  }

  toggleRoomPublic() {
    if (!OPEN_ROOMS_ENABLED || !liveNet?.isHost) return;
    this.roomPublic = !this.roomPublic;
    this.syncOpenRoomListing();
    this.render();
  }

  openRoomPayload(net = liveNet) {
    if (!net?.connected || !net.code) return null;
    return {
      code: net.code,
      hostName: save.data.name || net.name || 'Crawler',
      map: this.biome || 'mines',
      players: Math.max(1, net.roster?.length || 1),
      locked: !!(net.locked || this.partyStarted),
    };
  }

  syncOpenRoomListing() {
    if (!OPEN_ROOMS_ENABLED) return;
    const net = liveNet;
    if (!net?.isHost || !net.connected) return;
    const payload = this.openRoomPayload(net);
    if (!payload) return;
    syncPublicRoom(payload, { isPublic: !!this.roomPublic }).catch(() => { /* non-blocking */ });
  }

  _stopOpenRoomsBrowser() {
    if (this._openRoomsTimer) {
      clearInterval(this._openRoomsTimer);
      this._openRoomsTimer = null;
    }
  }

  /** Open/close Join Room UI; Open Rooms panel + auto-refresh only while open. */
  setJoinOpen(open) {
    const next = !!open;
    if (this.joinOpen === next) return;
    this.joinOpen = next;
    if (next) this._ensureOpenRoomsBrowser();
    else this._stopOpenRoomsBrowser();
  }

  _ensureOpenRoomsBrowser() {
    if (!isOpenRoomsEnabled()) return;
    if (!this.joinOpen || liveNet?.connected) return;
    if (this._openRoomsTimer) return;
    this.refreshOpenRooms({ silent: true });
    this._openRoomsTimer = setInterval(() => {
      if (!this.joinOpen) {
        this._stopOpenRoomsBrowser();
        return;
      }
      if (this.tab !== 'lobby' || this.preRaid || this.mapSelectOpen) return;
      if (liveNet?.connected) {
        this._stopOpenRoomsBrowser();
        return;
      }
      this.refreshOpenRooms({ silent: true });
    }, LIST_REFRESH_MS);
  }

  async refreshOpenRooms({ silent = false } = {}) {
    if (!isOpenRoomsEnabled()) return;
    if (!this.joinOpen || liveNet?.connected) return;
    if (this._openRoomsRefreshing) return;
    this._openRoomsRefreshing = true;
    if (!silent) {
      this.openRoomsStatus = 'loading';
      this.openRoomsError = '';
      this.render();
    }
    try {
      const dir = getOpenRoomsDirectory();
      if (!dir) {
        this.openRooms = [];
        this.openRoomsStatus = 'error';
        this.openRoomsError = 'Room list unavailable — enter a code manually';
        return;
      }
      const rooms = await dir.listRooms();
      this.openRooms = Array.isArray(rooms) ? rooms : [];
      this.openRoomsError = '';
      this.openRoomsStatus = this.openRooms.length ? 'ok' : 'empty';
    } catch (_) {
      this.openRooms = [];
      this.openRoomsStatus = 'error';
      this.openRoomsError = 'Room list unavailable — enter a code manually';
    } finally {
      this._openRoomsRefreshing = false;
      if (
        this.root
        && this.joinOpen
        && this.tab === 'lobby'
        && !this.preRaid
        && !this.mapSelectOpen
        && !liveNet?.connected
      ) {
        this.render();
      }
    }
  }

  joinOpenRoom(code) {
    const clean = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
    if (clean.length < 4) { toast('Invalid room code'); return; }
    this.joinCode = clean;
    this.setJoinOpen(false);
    this.joinParty();
  }

  renderOpenRoomsPanel() {
    if (!OPEN_ROOMS_ENABLED || !this.joinOpen) return h('div');
    this._ensureOpenRoomsBrowser();
    const panel = h('div.open-rooms');
    panel.appendChild(h('div.open-rooms-head',
      h('h3', 'Open Rooms'),
      btn('Refresh', () => { this.refreshOpenRooms(); }, 'small ghost'),
    ));
    if (this.openRoomsStatus === 'loading' && !this.openRooms.length) {
      panel.appendChild(h('div.muted.small.open-rooms-empty', 'Looking for public rooms…'));
    } else if (this.openRoomsStatus === 'error') {
      panel.appendChild(h('div.muted.small.open-rooms-empty', this.openRoomsError || 'Room list unavailable — enter a code manually'));
    } else if (!this.openRooms.length) {
      panel.appendChild(h('div.muted.small.open-rooms-empty', 'No open public rooms right now'));
    } else {
      const list = h('div.open-rooms-list');
      for (const room of this.openRooms) {
        const map = DEPLOY_MAPS.find((m) => m.id === room.map) || BIOMES[room.map];
        const mapName = map?.name || room.map || 'Map';
        const locked = !!room.locked;
        const full = (room.players | 0) >= (room.maxPlayers || 4);
        const row = h('div.open-room-row', { cls: locked ? 'locked' : '' },
          h('div.open-room-meta',
            h('div.open-room-host', room.hostName || 'Crawler'),
            h('div.open-room-detail', `${mapName} · ${room.players || 1}/${room.maxPlayers || 4} · ${room.code}${locked ? ' · In Raid' : ''}`),
          ),
        );
        if (locked || full) {
          row.appendChild(h('span.muted.small', locked ? 'In Raid' : 'Full'));
        } else {
          row.appendChild(btn('Join', () => this.joinOpenRoom(room.code), 'small primary'));
        }
        list.appendChild(row);
      }
      panel.appendChild(list);
    }
    return panel;
  }

  /** Persist display name, refresh top bar, and sync multiplayer roster when in a room. */
  applyPlayerName(raw) {
    const clean = String(raw ?? '').trim().slice(0, 14) || 'Crawler';
    save.data.name = clean;
    save.data.nameSet = true;
    this.d = save.data;
    save.commit();
    if (liveNet?.connected) {
      liveNet.setName(clean);
      liveNet.setLevel?.(this.d.level);
      if (liveNet.isHost) this.syncOpenRoomListing();
    }
    return clean;
  }

  renderProfilePanel() {
    const d = this.d;
    const need = xpForLevel(d.level);
    const nameInput = h('input.field.normal', { value: d.name, maxLength: 14 });
    const st = d.stats || {};
    const body = h('div.col',
      h('div.settings-row', h('span', 'Name'), nameInput),
      h('div.profile-stats',
        h('div', h('b', d.level), h('span', 'level')),
        h('div', h('b', `${d.xp}/${need}`), h('span', 'xp')),
        h('div', h('b', st.raids || 0), h('span', 'raids')),
        h('div', h('b', st.extractions || 0), h('span', 'extractions')),
        h('div', h('b', st.deaths || 0), h('span', 'deaths')),
        h('div', h('b', st.kills || 0), h('span', 'kills')),
        h('div', h('b', st.bossKills || 0), h('span', 'boss kills')),
        h('div', h('b', st.creditsEarned || 0), h('span', 'credits earned')),
      ),
    );
    const saveAndClose = () => {
      this.applyPlayerName(nameInput.value);
      this.profileOpen = false;
      this.render();
    };
    const root = h('div.screen.transparent.profile-overlay', { style: { zIndex: 35 } });
    const panel = h('div.panel', { style: { width: '420px' } },
      h('h2', 'Profile'),
      body,
      h('div.actions',
        btn('Save', saveAndClose, 'primary'),
        btn('Close', saveAndClose),
      ),
    );
    nameInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); saveAndClose(); }
    });
    root.appendChild(panel);
    root.addEventListener('click', (e) => { if (e.target === root) saveAndClose(); });
    return root;
  }

  // ------------------------------------------------------------ Loadout & stash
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
  }

  setStashOrder(mode) {
    const valid = ['auto', 'rarity', 'value', 'name', 'custom'];
    this.stashOrder = valid.includes(mode) ? mode : 'auto';
    this.d.stashOrder = this.stashOrder;
    if (this.stashOrder !== 'custom') {
      this.d.stash = this.sortedStash('all');
    }
    save.commit();
    this.render();
  }

  /** Drag reorder within stash; activates Custom order. */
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
  }

  filterRow(filters, selected, onSelect) {
    return h('div.filter-row', filters.map((f) => btn(f.label, () => onSelect(f.id), `small${selected === f.id ? ' active' : ''}`)));
  }

  findSelected() {
    if (!this.selected) return null;
    if (this.selected.where === 'stash') {
      const it = this.d.stash.find((i) => i.uid === this.selected.uid);
      return it ? { item: it, where: 'stash' } : null;
    }
    const f = this.inv.find(this.selected.uid);
    return f ? { item: f.item, where: f.where } : null;
  }

  /** Equip targets currently available for an item (respects kit quick/safe capacity). */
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
  }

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
  }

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
  }

  clearMultiSelect() {
    this.sellPick = new Set();
    this.render();
  }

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
  }

  /** Warning chip for Ready / Deploy when equipped armor is broken or low. */
  renderArmorReadyWarning() {
    if (this.isFreeLoadoutSelected()) return null;
    const warn = equippedArmorDurabilityWarnings(this.inv);
    if (!warn.hasWarning) return null;
    const text = formatArmorDurabilityWarning(warn);
    return h('div.armor-ready-warn', {
      title: 'Repair in Stash before deploying for full DEF / gems / set bonus',
    }, text);
  }

  /** Shift-click quick-transfer between stash and loadout/bag. */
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
  }

  freeKitOverlay() {
    return h('div.free-kit-overlay',
      h('div.free-kit-overlay-title', 'Free Kit Selected'),
      h('div.free-kit-overlay-sub', 'Gear is issued when you load into the raid'),
    );
  }

  wrapFreeKitLock(content) {
    if (!this.isFreeLoadoutSelected()) return content;
    return h('div.free-kit-lock', content, this.freeKitOverlay());
  }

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
  }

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
  }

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
    stashPane.appendChild(h('div.row', { style: { margin: '6px 0', gap: '6px' } },
      btn('Repair All', () => this.repairAllArmor(), 'small'),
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
  }

  /** After a successful drag-attach: craft sfx, persist loadout, redraw. */
  finishDragAttach() {
    sfx.play('craft');
    this.normalize();
    this.render();
  }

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
  }

  renderDetail(sel, context) {
    if (!sel) return h('div.detail', h('div.muted', 'Select an item to see details.'));
    const { item, where } = sel;
    const d = itemDef(item);
    const inv = this.inv;
    const el = h('div.detail');
    const body = h('div.item-info-body');
    fillItemBody(body, item, { tierPrefix: true, loaner: true, desc: true });
    el.appendChild(body);

    // Mod / rune / drone slots
    if (d.type === 'gun' || d.type === 'magic' || d.type === 'tool' || d.type === 'drone' || d.type === 'drone_module') {
      ensureWeaponArrays(item);
      const slots = weaponAttachSlots(item);
      const row = h('div.modslots');
      slots.forEach((meta, i) => {
        const mid = attachedAt(item, i);
        const label = meta.label || meta.slot || 'slot';
        const cell = h('div.modslot', { title: mid ? ITEMS[mid]?.name : label });
        if (mid && ITEMS[mid]) {
          cell.appendChild(h('img', { src: iconUrl(ITEMS[mid].icon, 2) }));
          cell.onclick = () => this.detachMod(item, i, meta);
        } else {
          cell.textContent = String(label).slice(0, 6);
          cell.onclick = () => this.pickMod(item, i, meta.slot || label, meta);
        }
        row.appendChild(cell);
      });
      el.appendChild(h('div.small.muted', 'Upgrade slots (click to fit / remove)'));
      el.appendChild(row);

      // Installed drone modules: chip slots + fill / collector UI
      if (d.type === 'drone') {
        el.appendChild(this.renderDroneModulePanel(item));
      }
    }

    if (d.type === 'armor') this.renderArmorPanel(el, item);
    const ad = renderAttachmentDetails(item);
    if (ad) el.appendChild(ad);
    if (d.type === 'gem' && context === 'loadout') {
      el.appendChild(h('div.small.muted', 'Select Rare+ armor and click an empty socket to fit this gem.'));
    }

    const actions = h('div.actions');
    const value = itemValue(item);
    if (context === 'loadout' && d.type === 'armor') {
      const cost = this.armorRepairCost(item);
      if (cost) {
        actions.appendChild(btn(`Repair (${cost.units} ${ITEMS[cost.mat]?.name || cost.mat})`, () => this.repairArmorItem(item), 'small primary'));
      }
    }
    if (context === 'loadout') {
      if (this.isFreeLoadoutSelected()) {
        actions.appendChild(h('div.small.muted', 'Free Kit selected — loadout locked until raid load-in.'));
      } else if (where === 'stash') {
        for (const slot of this.equipTargets(item)) {
          actions.appendChild(btn(`Equip ${SLOT_NAMES[slot]}`, () => this.equipFromStash(item, slot), 'small primary'));
        }
        if (!['kit'].includes(d.type)) actions.appendChild(btn('Add to bag', () => this.stashToBag(item), 'small'));
      } else if (where === 'bag') {
        for (const slot of this.equipTargets(item)) {
          actions.appendChild(btn(`Equip ${SLOT_NAMES[slot]}`, () => { inv.equip(item.uid, slot); this.normalize(); this.render(); }, 'small primary'));
        }
        actions.appendChild(btn('To stash', () => this.moveLoadoutItemToStash(item.uid), 'small'));
      } else {
        actions.appendChild(btn('To stash', () => this.moveLoadoutItemToStash(item.uid), 'small'));
        if (where !== 'kit') actions.appendChild(btn('To bag', () => { inv.unequip(where); this.normalize(); this.render(); }, 'small ghost'));
      }
      if (item.loaner && !this.isFreeLoadoutSelected()) actions.appendChild(btn('Return loaner', () => { inv.removeUid(item.uid); this.d.stash = this.d.stash.filter((i) => i.uid !== item.uid); this.selected = null; this.normalize(); this.render(); }, 'small ghost'));
    }
    if (context === 'trader' && where === 'stash') {
      if (item.loaner || item.id === CROWBAR_ID || d.fixed) {
        actions.appendChild(h('div.small.muted', 'Not sellable'));
      } else {
        const price = Math.floor(value * this.sellRate());
        actions.appendChild(btn(`Sell ${item.qty > 1 ? '1 ' : ''}for ${Math.floor(price / item.qty) || 0}`, () => this.sell(item, 1), 'small primary'));
        if (item.qty > 1) actions.appendChild(btn(`Sell all ${price}`, () => this.sell(item, item.qty), 'small'));
      }
    }
    if (context === 'loadout' && where === 'stash' && this.sellPick.size === 0 && this.isSellable(item)) {
      const unitPrice = Math.floor(itemValue({ ...item, qty: 1 }) * this.sellRate());
      actions.appendChild(btn(`Sell${item.qty > 1 ? ' all' : ''} for ${unitPrice * item.qty}`, () => this.confirmSell([item.uid]), 'small'));
    }
    // Learn Blueprints only in Stash (lobby) — never mid-raid.
    if (d.type === 'blueprint' && context === 'loadout' && where === 'stash') {
      const known = Array.isArray(this.d.unlockedBlueprints)
        && this.d.unlockedBlueprints.includes(d.recipeId);
      if (known) {
        actions.appendChild(h('div.small.muted', 'Already Learned — sell to Trader'));
      } else {
        actions.appendChild(btn('Learn', () => this.learnBlueprint(item), 'small primary'));
      }
    }
    el.appendChild(actions);
    return el;
  }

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
  }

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
  }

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
  }

  pickMod(weapon, slotIndex, slotType, slotMeta = null) {
    const cands = this.d.stash.filter((i) => {
      if (!modUiCanAttach(weapon, i, slotMeta) && !canAttachMod(weapon, i)) return false;
      if (!modUiCanAttach(weapon, i, slotMeta)) return false;
      const md = ITEMS[i.id];
      if (ITEMS[weapon.id].type === 'gun' && md.modType) {
        const want = String(slotMeta?.slot || slotType).replace(/_l$|_r$/i, '');
        return md.modType === want || md.modType === slotType;
      }
      return true;
    });
    if (!cands.length) { toast(`No compatible ${slotType} in stash`); return; }
    const list = h('div.list');
    const root = modal(`Fit ${slotType}`, [list], [['Cancel']]);
    for (const c of cands) {
      list.appendChild(h('div.list-item', { onClick: () => {
        root.remove();
        this.d.stash = this.d.stash.filter((i) => i.uid !== c.uid);
        // Preserve module chips when installing a module item that already has them
        if (ITEMS[weapon.id]?.type === 'drone' && slotMeta?.drone === 'mod' && c.modAttachments) {
          ensureWeaponArrays(weapon);
          weapon.moduleAtts[slotMeta.index] = [...(c.modAttachments || [null, null])];
        }
        setAttached(weapon, slotIndex, c.id);
        sfx.play('craft');
        this.persist();
        this.render();
      } }, h('img', { src: iconUrl(ITEMS[c.id].icon, 2) }), h('span.n', ITEMS[c.id].name), h('span.small.muted', ITEMS[c.id].desc || '')));
    }
  }

  detachMod(weapon, slotIndex, slotMeta = null) {
    const mid = attachedAt(weapon, slotIndex);
    if (!mid) return;
    const maxSlots = this.stashMaxSlots();
    const returning = [];
    if (ITEMS[weapon.id]?.type === 'drone' && slotMeta?.drone === 'mod') {
      const chips = weapon.moduleAtts?.[slotMeta.index] || [];
      for (const cid of chips) if (cid) returning.push(makeItem(cid));
    }
    returning.push(makeItem(mid));
    // All returns must fit (or merge) under capacity — otherwise block detach.
    const probe = this.d.stash.map((i) => (i ? { ...i } : i));
    for (const it of returning) {
      if (!canDepositToStash(probe, it, maxSlots)) {
        this.toastStashFull();
        return;
      }
      depositToStash(probe, it, { force: false, maxSlots });
    }
    if (ITEMS[weapon.id]?.type === 'drone' && slotMeta?.drone === 'mod') {
      if (weapon.moduleAtts?.[slotMeta.index]) weapon.moduleAtts[slotMeta.index] = [null, null];
    }
    setAttached(weapon, slotIndex, null);
    for (const it of returning) depositToStash(this.d.stash, it, { force: false, maxSlots });
    this.persist();
    this.render();
  }

  renderDroneModulePanel(drone) {
    ensureWeaponArrays(drone);
    const wrap = h('div.drone-panel');
    wrap.appendChild(h('div.small.muted', `HP ${Math.round(drone.hp ?? droneMaxHp(drone))}/${droneMaxHp(drone)}`));

    (drone.modules || []).forEach((mid, mi) => {
      if (!mid) return;
      const md = ITEMS[mid];
      const block = h('div.drone-mod-block');
      block.appendChild(h('div.small', md?.name || mid));
      const chipRow = h('div.modslots');
      for (const meta of droneModuleMattSlots(drone, mi)) {
        const cid = droneMattAt(drone, mi, meta.index);
        const cell = h('div.modslot', { title: cid ? ITEMS[cid]?.name : meta.label });
        if (cid && ITEMS[cid]) {
          cell.appendChild(h('img', { src: iconUrl(ITEMS[cid].icon, 2) }));
          cell.onclick = () => {
            if (!this.tryDepositToStash(makeItem(cid))) return;
            setDroneMatt(drone, mi, meta.index, null);
            this.persist();
            this.render();
          };
        } else {
          cell.textContent = 'chip';
          cell.onclick = () => this.pickDroneMatt(drone, mi, meta);
        }
        chipRow.appendChild(cell);
      }
      block.appendChild(chipRow);

      if (mid === 'drone_mod_turret') {
        const cap = droneTurretAmmoCap(drone);
        block.appendChild(h('div.small.muted', `Turret ammo ${drone.turretAmmo || 0}/${cap}`));
        block.appendChild(btn('Load Rifle Rounds', () => this.loadDroneTurretAmmo(drone), 'small'));
      }
      if (mid === 'drone_mod_medic') {
        block.appendChild(h('div.small.muted', `Medic fill ${Math.round(drone.medicFill || 0)}/150`));
        block.appendChild(btn('Load healing items', () => this.loadDroneMedic(drone), 'small'));
      }
      if (mid === 'drone_mod_shield') {
        const defGain = ITEMS[mid]?.bulwarkDef || 20;
        block.appendChild(h('div.small.muted', `Bulwark: owner gains +${defGain} DEF while this drone is active.`));
      }
      if (mid === 'drone_mod_collector') {
        const cargo = (drone.moduleAtts || []).flat().reduce((n, id) => n + (ITEMS[id]?.eff?.storage || 0), 0);
        const cap = 4 + cargo;
        block.appendChild(h('div.small.muted', `Collector ${drone.collector?.length || 0}/${cap}`));
        const grid = h('div.grid');
        for (let i = 0; i < Math.max(cap, drone.collector?.length || 0); i++) {
          const it = drone.collector?.[i];
          const slot = itemSlot(it || null, {
            onClick: () => {
              if (!it) return;
              if (!canDepositToStash(this.d.stash, it, this.stashMaxSlots())) {
                this.toastStashFull();
                return;
              }
              drone.collector.splice(i, 1);
              this.tryDepositToStash(it);
              this.persist();
              this.render();
            },
          });
          grid.appendChild(slot);
        }
        block.appendChild(grid);
      }
      wrap.appendChild(block);
    });
    return wrap;
  }

  pickDroneMatt(drone, modIndex, meta) {
    const moduleId = drone.modules[modIndex];
    const cands = this.d.stash.filter((i) => {
      const md = ITEMS[i.id];
      if (!md || md.type !== 'drone_mod_attach') return false;
      return !md.fits || md.fits === 'any' || md.fits === moduleId;
    });
    if (!cands.length) { toast('No compatible module attachments in stash'); return; }
    const list = h('div.list');
    const root = modal('Fit module attachment', [list], [['Cancel']]);
    for (const c of cands) {
      list.appendChild(h('div.list-item', { onClick: () => {
        root.remove();
        this.d.stash = this.d.stash.filter((i) => i.uid !== c.uid);
        setDroneMatt(drone, modIndex, meta.index, c.id);
        sfx.play('craft');
        this.persist();
        this.render();
      } }, h('img', { src: iconUrl(ITEMS[c.id].icon, 2) }), h('span.n', ITEMS[c.id].name)));
    }
  }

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
  }

  loadDroneTurretAmmo(drone) {
    const cap = droneTurretAmmoCap(drone);
    const room = cap - (drone.turretAmmo || 0);
    if (room <= 0) { toast('Turret ammo full'); return; }
    const taken = this.takeFromStashById('ammo_rifle', room);
    const n = taken.reduce((s, t) => s + t.qty, 0);
    if (!n) { toast('No Rifle Rounds in stash'); return; }
    drone.turretAmmo = (drone.turretAmmo || 0) + n;
    toast(`Loaded ${n} Rifle Rounds`);
    this.persist();
    this.render();
  }

  loadDroneMedic(drone) {
    const room = 150 - (drone.medicFill || 0);
    if (room <= 0) { toast('Medic fill full (150)'); return; }
    const healValue = (d) => d?.use?.heal || d?.use?.healOverTime || 0;
    const heals = this.d.stash.filter((i) => healValue(ITEMS[i.id]) > 0);
    if (!heals.length) { toast('No healing items in stash'); return; }
    const list = h('div.list');
    const root = modal('Load healing item', [list], [['Cancel']]);
    for (const c of heals) {
      const d = ITEMS[c.id];
      const heal = healValue(d);
      list.appendChild(h('div.list-item', { onClick: () => {
        root.remove();
        const bio = 1 + (drone.moduleAtts || []).flat().reduce((n, id) => n + (ITEMS[id]?.eff?.healEff || 0), 0);
        const add = Math.min(room, Math.round(heal * bio));
        this.takeFromStashById(c.id, 1);
        drone.medicFill = Math.min(150, (drone.medicFill || 0) + add);
        this.persist();
        this.render();
      } }, h('span.n', d.name), h('span.small.muted', `+${heal} fill`)));
    }
  }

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
  }

  clearFreeKit({ onDone } = {}) {
    this.d.freeLoadout = false;
    this.d.freeKit = false;
    this.stripLoanerItems();
    this.selected = null;
    this.normalize();
    if (onDone) onDone();
    else this.render();
  }

  takeFreeKit() {
    if (this.isFreeLoadoutSelected()) this.clearFreeKit();
    else this.applyFreeKit();
  }

  armorRepairMul() {
    const stats = computeStats(this.d, this.inv);
    return stats.repairCost != null ? stats.repairCost : 1;
  }

  armorRepairCost(item) {
    const d = itemDef(item);
    if (!d || d.type !== 'armor') return null;
    normalizeArmorInstance(item, d);
    return repairCostFor(item, d, this.armorRepairMul());
  }

  allArmorPieces() {
    const out = [];
    ensureArmorEquipSlots(this.inv.eq);
    for (const slot of ARMOR_SLOTS) {
      const it = this.inv.eq[slot];
      if (it && itemDef(it)?.type === 'armor') out.push(it);
    }
    for (const it of this.inv.bag || []) {
      if (it && itemDef(it)?.type === 'armor') out.push(it);
    }
    for (const it of this.d.stash) {
      if (it && itemDef(it)?.type === 'armor') out.push(it);
    }
    return out;
  }

  repairArmorItem(item, { silent = false } = {}) {
    const d = itemDef(item);
    if (!d || d.type !== 'armor') return false;
    normalizeArmorInstance(item, d);
    const cost = repairCostFor(item, d, this.armorRepairMul());
    if (!cost) {
      if (!silent) toast('Durability already full');
      return false;
    }
    if (this.countInStash(cost.mat) < cost.units) {
      if (!silent) toast(`Need ${cost.units} ${ITEMS[cost.mat]?.name || cost.mat}`);
      sfx.play('deny');
      return false;
    }
    this.takeFromStashById(cost.mat, cost.units);
    item.durability = d.durabilityMax;
    if (!silent) {
      sfx.play('craft');
      toast(`Repaired ${d.name}`);
      this.normalize();
      this.render();
    }
    return true;
  }

  repairAllArmor() {
    const pieces = this.allArmorPieces();
    let n = 0;
    for (const item of pieces) {
      if (this.repairArmorItem(item, { silent: true })) n += 1;
    }
    if (!n) {
      toast('Nothing to repair (or missing materials)');
      sfx.play('deny');
      return;
    }
    sfx.play('craft');
    toast(`Repaired ${n} armor piece${n === 1 ? '' : 's'}`);
    this.normalize();
    this.render();
  }

  renderArmorPanel(parent, item) {
    const d = itemDef(item);
    if (!d || d.type !== 'armor') return;
    normalizeArmorInstance(item, d);
    const set = ARMOR_SETS[d.set];
    parent.appendChild(h('div.small', `${classDisplayName(d.armorClass)} · ${d.def || 0} DEF`));
    parent.appendChild(h('div.small', { cls: armorPieceBroken(item) ? 'warn' : '' },
      armorPieceBroken(item) ? `Broken · ${formatArmorDurability(item)}` : `Durability ${formatArmorDurability(item)}`));
    const n = socketsForRarity(d.tier);
    if (n > 0) {
      parent.appendChild(h('div.small.muted', 'Sockets (click to fit / remove gems)'));
      const row = h('div.modslots');
      for (let i = 0; i < n; i++) {
        const gid = item.sockets[i];
        const cell = h('div.modslot', { title: gid ? (ITEMS[gid]?.name || gid) : 'empty socket' });
        if (gid && ITEMS[gid]) {
          cell.appendChild(h('img', { src: iconUrl(ITEMS[gid].icon, 2) }));
          cell.onclick = () => this.unsocketArmorGem(item, i);
        } else {
          cell.textContent = 'gem';
          cell.onclick = () => this.pickArmorGem(item, i);
        }
        row.appendChild(cell);
      }
      parent.appendChild(row);
    }
    if (set?.bonusText) parent.appendChild(h('div.tiny.muted', `Set ${set.name}: ${set.bonusText}`));
  }

  pickArmorGem(armor, socketIndex) {
    const gems = this.d.stash.filter((i) => isGemItem(i));
    if (!gems.length) { toast('No gems in stash'); return; }
    const list = h('div.list');
    const root = modal('Socket gem', [list], [['Cancel']]);
    for (const g of gems) {
      list.appendChild(h('div.list-item', { onClick: () => {
        root.remove();
        const res = socketGem(armor, socketIndex, g, this.d.stash, { maxSlots: this.stashMaxSlots() });
        if (!res.ok) {
          if (res.error === 'Stash full') this.toastStashFull();
          else { sfx.play('deny'); toast(res.error || 'Cannot socket'); }
          return;
        }
        sfx.play('craft');
        this.persist();
        this.render();
      } }, h('img', { src: iconUrl(ITEMS[g.id].icon, 2) }), h('span.n', ITEMS[g.id].name)));
    }
  }

  unsocketArmorGem(armor, socketIndex) {
    const res = unsocketGem(armor, socketIndex, this.d.stash, { maxSlots: this.stashMaxSlots() });
    if (!res.ok) {
      if (res.error === 'Stash full') this.toastStashFull();
      else { sfx.play('deny'); toast(res.error || 'Cannot unsocket'); }
      return;
    }
    sfx.play('item', { vol: 0.5 });
    this.persist();
    this.render();
  }

  // ------------------------------------------------------------ Trader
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
  }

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
  }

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
  }

  buyPrice(def, qty) {
    return traderBuyPrice(def, qty);
  }

  selectTraderStock(index) {
    const stock = this.traderStock();
    const s = stock[index];
    if (!s || (!s.infinite && (s.left | 0) <= 0)) return;
    if (this.traderBuyIndex !== index) {
      this.traderBuyIndex = index;
      this.buyQty = 1;
    }
    this.render();
  }

  setBuyQty(next) {
    const stock = this.traderStock()[this.traderBuyIndex];
    if (!stock) return;
    const def = ITEMS[stock.id];
    if (!def) return;
    const unitPrice = packUnitPrice(def, stock.qty);
    this.buyQty = clampBuyQty(next, { credits: this.d.credits, unitPrice, stock });
    this.render();
  }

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
  }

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
  }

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
  }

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
  }

  isSellable(item) {
    return !!item && !item.loaner && item.id !== CROWBAR_ID && !ITEMS[item.id]?.fixed;
  }

  sellTotal(uids) {
    const rate = this.sellRate();
    let total = 0;
    for (const uid of uids) {
      const it = this.d.stash.find((i) => i.uid === uid);
      if (it && this.isSellable(it)) total += Math.floor(itemValue({ ...it, qty: 1 }) * rate * it.qty);
    }
    return total;
  }

  /** Confirm then sell whole stacks for the given stash uids (Stash-tab selling; same rate as Trader). */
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
  }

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
  }

  sellRate() {
    const st = computeStats(this.d, this.inv);
    return st.sellPriceBonus != null ? st.sellPriceBonus : 1;
  }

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

  // ------------------------------------------------------------ Crafting
  countInStash(id) {
    let n = 0;
    for (const i of this.d.stash) if (i.id === id) n += i.qty;
    return n;
  }

  renderCrafting(body) {
    const main = h('div.stash-main', { 'data-scroll': 'craft' });
    const side = h('div.stash-side', { 'data-scroll': 'craft-side' });
    body.append(main, side);
    main.appendChild(h('h2', 'Workbench'));
    main.appendChild(h('div.small.muted', 'Craft from materials in your stash. Learn Blueprints from raids to unlock more recipes.'));
    const bpUnlocked = countUnlockedBlueprints(this.d.unlockedBlueprints);
    main.appendChild(h('div.bp-progress', `Blueprints: ${bpUnlocked} / ${BLUEPRINT_TOTAL}`));

    const catFilters = [{ id: 'all', label: 'All' }, ...CRAFT_CATS.map((c) => ({ id: c, label: c }))];
    main.appendChild(this.filterRow(catFilters, this.craftCatFilter, (id) => {
      this.craftCatFilter = id;
      this.render();
    }));

    const byCat = Object.fromEntries(CRAFT_CATS.map((c) => [c, []]));
    for (const r of RECIPES) {
      const out = ITEMS[r.out.id];
      const cat = craftCategoryForRecipe(r, out);
      if (!byCat[cat]) byCat[cat] = [];
      byCat[cat].push(r);
    }
    const catsToShow = this.craftCatFilter === 'all'
      ? CRAFT_CATS
      : CRAFT_CATS.filter((c) => c === this.craftCatFilter);

    let shownRecipes = 0;
    for (const cat of catsToShow) {
      let recipes = byCat[cat] || [];
      recipes = recipes.filter((r) => {
        return recipeIsUnlocked(r, this.d.unlockedBlueprints);
      });
      if (!recipes.length) continue;
      shownRecipes += recipes.length;
      main.appendChild(h('h3.mt', cat));
      const list = h('div.list');
      for (const r of recipes) {
        const out = ITEMS[r.out.id];
        const unlocked = recipeIsUnlocked(r, this.d.unlockedBlueprints);
        const gated = recipeRequiresBlueprint(r);
        const canMats = Object.entries(r.in).every(([id, q]) => this.countInStash(id) >= q);
        const can = unlocked && canMats;
        const cls = [
          this.selectedRecipe === r.id ? 'active' : '',
          !unlocked ? 'bp-locked' : '',
          unlocked && !canMats ? 'disabled' : '',
        ].filter(Boolean).join(' ');
        const meta = !unlocked
          ? h('div.tiny.muted', blueprintDropHint(r))
          : h('div.tiny.muted', Object.entries(r.in).map(([id, q]) => `${ITEMS[id]?.name || id} ${this.countInStash(id)}/${q}`).join(' · '));
        const badges = h('span.p');
        if (!unlocked && gated) badges.appendChild(h('span.bp-req', 'Blueprint Required'));
        else if (can) badges.appendChild(document.createTextNode('✓'));
        list.appendChild(h('div.list-item', {
          cls,
          onClick: () => { this.selectedRecipe = r.id; this.render(); },
        },
          h('img', { src: iconUrl(out.icon, 2) }),
          h('span.n', h('span', { style: { color: tierColor(out) } }, r.name), meta),
          badges));
      }
      main.appendChild(list);
    }
    if (!shownRecipes) {
      const emptyMsg = 'No unlocked recipes in this category yet.';
      main.appendChild(h('div.muted.small.mt', emptyMsg));
    }
    side.appendChild(h('h2', 'Materials'));
    const mats = h('div.grid');
    for (const it of this.sortedStash('materials')) {
      mats.appendChild(itemSlot(it, {
        selected: this.selected?.where === 'stash' && this.selected?.uid === it.uid,
        onClick: () => { this.selected = { uid: it.uid, where: 'stash' }; this.render(); },
      }));
    }
    if (!mats.children.length) mats.appendChild(h('div.muted.small', 'No materials yet.'));
    side.appendChild(mats);

    // Blueprint detail when a stash blueprint is selected from the materials grid
    if (this.selected?.where === 'stash') {
      const bpItem = this.d.stash.find((i) => i.uid === this.selected.uid);
      if (bpItem && ITEMS[bpItem.id]?.type === 'blueprint') {
        side.appendChild(this.renderDetail({ item: bpItem, where: 'stash' }, 'loadout'));
      }
    }

    const r = RECIPES.find((x) => x.id === this.selectedRecipe);
    if (r) {
      const out = ITEMS[r.out.id];
      const unlocked = recipeIsUnlocked(r, this.d.unlockedBlueprints);
      const canMats = Object.entries(r.in).every(([id, q]) => this.countInStash(id) >= q);
      const can = unlocked && canMats;
      const det = h('div.detail.mt');
      det.appendChild(h('div.name', { style: { color: tierColor(out) } }, `${out.name} x${r.out.qty}`));
      det.appendChild(h('div.type', typeName(out)));
      if (!unlocked) {
        det.appendChild(h('div.bp-req-badge', 'Blueprint Required'));
        det.appendChild(h('div.desc', blueprintDropHint(r)));
      } else {
        det.appendChild(h('div.desc', out.desc || ''));
      }
      for (const [id, q] of Object.entries(r.in)) {
        const have = this.countInStash(id);
        const row = statRow(ITEMS[id].name, `${have} / ${q}`, have >= q ? 'green' : 'red');
        const subRecipe = RECIPES.find((x) => x.out.id === id);
        if (subRecipe) {
          const go = btn('Craft →', () => {
            sfx.play('ui');
            const subCat = craftCategoryForRecipe(subRecipe, ITEMS[subRecipe.out.id]);
            if (this.craftCatFilter !== 'all' && this.craftCatFilter !== subCat) {
              this.craftCatFilter = subCat;
            }
            this.selectedRecipe = subRecipe.id;
            this.render();
          }, 'small ghost');
          go.style.marginLeft = '6px';
          go.style.padding = '1px 6px';
          go.style.fontSize = '11px';
          row.appendChild(go);
        }
        det.appendChild(row);
      }
      const craftBtn = btn('Craft', () => {
        if (!recipeIsUnlocked(r, this.d.unlockedBlueprints)) {
          sfx.play('deny');
          toast('Blueprint Required');
          return;
        }
        if (!Object.entries(r.in).every(([id, q]) => this.countInStash(id) >= q)) {
          sfx.play('deny');
          return;
        }
        const crafted = makeItem(r.out.id, r.out.qty);
        // Crafting consumes mats first then deposits — ensure deposit can succeed
        // after mats are removed (which frees slots). Probe with post-consume stash.
        const probe = this.d.stash.map((i) => (i ? { ...i } : i));
        for (const [id, q] of Object.entries(r.in)) {
          let left = q;
          for (let i = probe.length - 1; i >= 0 && left > 0; i--) {
            const it = probe[i];
            if (!it || it.id !== id) continue;
            const take = Math.min(it.qty || 1, left);
            it.qty = (it.qty || 1) - take;
            left -= take;
            if (it.qty <= 0) probe.splice(i, 1);
          }
        }
        if (!canDepositToStash(probe, crafted, this.stashMaxSlots())) {
          this.toastStashFull();
          return;
        }
        for (const [id, q] of Object.entries(r.in)) this.removeFromStash(id, q);
        depositToStash(this.d.stash, crafted, { force: false, maxSlots: this.stashMaxSlots() });
        sfx.play('craft');
        toast(`Crafted ${out.name}`);
        save.commit();
        this.render();
      }, can ? 'primary' : '');
      if (!can) craftBtn.disabled = true;
      det.appendChild(h('div.actions', craftBtn));
      side.appendChild(det);
    }
  }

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

  // ------------------------------------------------------------ Attributes
  renderAttributes(body) {
    ensureSkillSave(this.d);
    body.classList.add('tree-body');
    body.style.gridTemplateColumns = '1fr 340px';
    const main = h('div.tree-stage');
    const side = h('div.stash-side.tree-panel', { 'data-scroll': 'tree-side' });
    body.append(main, side);
    const active = this.d.attrNodes;
    const bounds = treeBounds();
    const pad = 80;
    const worldW = Math.max(bounds.width + pad * 2, 400);
    const worldH = Math.max(bounds.height + pad * 2, 400);
    const ns = 'http://www.w3.org/2000/svg';
    const query = this.treeSearch || '';
    const branchFilter = this.treeBranchFilter;

    const svgEl = (name, attrs = {}) => {
      const el = document.createElementNS(ns, name);
      for (const [k, v] of Object.entries(attrs)) if (v != null) el.setAttribute(k, String(v));
      return el;
    };

    const fitCam = () => {
      const z = Math.min(
        worldW / Math.max(1, bounds.width + 96),
        worldH / Math.max(1, bounds.height + 96),
        1.35,
      );
      const cx = (bounds.minX + bounds.maxX) / 2;
      const cy = (bounds.minY + bounds.maxY) / 2;
      const zz = Math.max(0.22, z);
      return { x: -cx * zz, y: -cy * zz, z: zz };
    };

    if (!this.treeCam) this.treeCam = fitCam();
    const cam = this.treeCam;

    const toolbar = h('div.tree-toolbar');
    const search = h('input.tree-search.field.normal', {
      type: 'search',
      placeholder: 'Search nodes',
      value: query,
      onInput: (e) => {
        this.treeSearch = e.target.value;
        this.treeSearchFocus = true;
        this.treeSearchCaret = e.target.selectionStart || 0;
        this.render();
      },
      onKeydown: (e) => e.stopPropagation(),
    });
    // State key shares the search/filter toolbar row (no dedicated full-width row).
    const stateLegend = h('div.tree-state-legend', { 'aria-label': 'Node state legend' },
      h('span.tree-state', h('span.tree-state-swatch.unlocked'), 'Unlocked'),
      h('span.tree-state', h('span.tree-state-swatch.available'), 'Available'),
      h('span.tree-state', h('span.tree-state-swatch.locked'), 'Locked'),
    );
    toolbar.append(
      search,
      btn('Fit All', () => { this.treeCam = fitCam(); this.render(); }, 'small'),
      stateLegend,
    );
    const legend = h('div.tree-legend');
    legend.appendChild(h('button.tree-legend-item', {
      type: 'button',
      cls: !branchFilter ? 'on' : '',
      onClick: () => { this.treeBranchFilter = null; this.render(); },
    }, 'All'));
    for (const [id, info] of Object.entries(BRANCHES)) {
      legend.appendChild(h('button.tree-legend-item', {
        type: 'button',
        cls: branchFilter === id ? 'on' : '',
        style: { '--branch': info.color },
        onClick: () => {
          this.treeBranchFilter = this.treeBranchFilter === id ? null : id;
          this.render();
        },
      }, h('span.tree-swatch', { style: { background: info.color } }), info.name));
    }
    const toolbarRight = h('div.tree-toolbar-right');
    toolbarRight.appendChild(legend);
    toolbar.appendChild(toolbarRight);
    main.appendChild(toolbar);

    const svg = svgEl('svg', {
      class: 'tree-svg',
      viewBox: `${-worldW / 2} ${-worldH / 2} ${worldW} ${worldH}`,
      preserveAspectRatio: 'xMidYMid meet',
    });
    const rootG = svgEl('g');
    const edgesG = svgEl('g', { class: 'tree-edges' });
    const nodesG = svgEl('g', { class: 'tree-nodes' });
    const applyCam = () => rootG.setAttribute('transform', `translate(${cam.x}, ${cam.y}) scale(${cam.z})`);
    applyCam();

    // Edges first (under nodes). Trim strokes to node rims so lines never paint over icons.
    for (const [a, b] of EDGES) {
      const na = NODES[a]; const nb = NODES[b];
      if (!na || !nb) continue;
      const hidden = (branchFilter && na.branch && na.branch !== branchFilter && nb.branch && nb.branch !== branchFilter);
      const ep = edgeEndpoints(na, nb);
      const l = svgEl('line', {
        x1: ep.x1, y1: ep.y1, x2: ep.x2, y2: ep.y2,
        class: 'edge' + (active.includes(a) && active.includes(b) ? ' lit' : '') + (hidden ? ' dim' : ''),
      });
      edgesG.appendChild(l);
    }
    rootG.appendChild(edgesG);

    const selNode = this.selectedNode ? NODES[this.selectedNode] : null;
    const selStatKeys = new Set(selNode ? [selNode.stat, ...Object.keys(selNode.stats || {})].filter(Boolean) : []);

    for (const n of Object.values(NODES)) {
      const g = svgEl('g');
      const isActive = active.includes(n.id);
      const avail = canUnlock(n.id, active);
      const kind = nodeKind(n);
      const off = kind === 'keystone' && isActive && !keystoneIsOn(this.d, n.id);
      const match = nodeMatchesQuery(n, query);
      const filtered = branchFilter && n.branch && n.branch !== branchFilter && n.id !== 'core';
      const inFamily = selStatKeys.size > 0 && n.id !== this.selectedNode && (
        (n.stat && selStatKeys.has(n.stat)) || Object.keys(n.stats || {}).some((k) => selStatKeys.has(k))
      );
      const cls = [
        'node',
        `kind-${kind}`,
        isActive ? 'active' : avail ? 'available' : 'locked',
        off ? 'keystone-off' : '',
        this.selectedNode === n.id ? 'selected' : '',
        inFamily ? 'family-hit' : '',
        query && match ? 'search-hit' : '',
        query && !match ? 'search-miss' : '',
        filtered ? 'filtered' : '',
      ].filter(Boolean).join(' ');
      g.setAttribute('class', cls);
      g.setAttribute('data-node', n.id);
      g.setAttribute('data-kind', kind);
      g.setAttribute('data-state', isActive ? 'unlocked' : avail ? 'available' : 'locked');

      const col = branchColor(n);
      const hitR = nodeHitRadius(n);
      const hit = svgEl('circle', { class: 'node-hit', cx: n.x, cy: n.y, r: hitR, fill: 'transparent' });
      g.appendChild(hit);

      // Unlocked = full branch fill + bright rim.
      // Available = dark fill + bright branch outline (immediately unlockable).
      // Locked = dim fill + muted rim (branch tint kept very subtle so the web still reads).
      const fill = isActive ? col : avail ? '#241f30' : '#121018';
      const stroke = isActive ? '#fff' : avail ? col : '#2e2a38';
      const strokeW = isActive ? 2.4 : avail ? 2.4 : 1.6;
      if (kind === 'core') {
        g.appendChild(svgEl('circle', { class: 'node-shape', cx: n.x, cy: n.y, r: 16, fill: '#ffd35a', stroke: '#fff6c8', 'stroke-width': 2.4 }));
      } else if (kind === 'stat') {
        g.appendChild(svgEl('circle', { class: 'node-shape', cx: n.x, cy: n.y, r: 10, fill, stroke, 'stroke-width': strokeW }));
      } else if (kind === 'active') {
        const r = 12;
        const pts = `${n.x},${n.y - r} ${n.x + r},${n.y} ${n.x},${n.y + r} ${n.x - r},${n.y}`;
        g.appendChild(svgEl('polygon', { class: 'node-shape', points: pts, fill, stroke, 'stroke-width': strokeW }));
        g.appendChild(svgEl('polygon', {
          class: 'node-ring',
          points: `${n.x},${n.y - r - 3} ${n.x + r + 3},${n.y} ${n.x},${n.y + r + 3} ${n.x - r - 3},${n.y}`,
          fill: 'none', stroke: isActive || avail ? col : '#3a3546', 'stroke-width': 1.2,
          'stroke-opacity': isActive || avail ? 1 : 0.45,
        }));
      } else if (kind === 'keystone') {
        g.appendChild(svgEl('circle', { class: 'node-shape', cx: n.x, cy: n.y, r: 12, fill, stroke, 'stroke-width': strokeW }));
        g.appendChild(svgEl('circle', {
          class: 'node-ring', cx: n.x, cy: n.y, r: 15.5, fill: 'none',
          stroke: isActive || avail ? col : '#3a3546', 'stroke-width': 1.6,
          'stroke-opacity': isActive || avail ? 1 : 0.45,
        }));
      } else if (kind === 'slot') {
        g.appendChild(svgEl('rect', { class: 'node-shape', x: n.x - 11, y: n.y - 11, width: 22, height: 22, fill, stroke, 'stroke-width': strokeW }));
        g.appendChild(svgEl('path', {
          class: 'node-ring',
          d: `M${n.x - 6},${n.y} H${n.x + 6} M${n.x},${n.y - 6} V${n.y + 6}`,
          fill: 'none', stroke: isActive || avail ? col : '#3a3546', 'stroke-width': 1.6,
          'stroke-opacity': isActive || avail ? 1 : 0.45,
        }));
      }

      try {
        // Locked icons stay readable (light gray) but clearly dimmer than available branch color.
        const iconColor = isActive ? '#1a1408' : avail ? col : '#a8a4b8';
        const iconBg = isActive ? col : '#1a1622';
        const size = kind === 'core' ? 18 : kind === 'keystone' || kind === 'active' || kind === 'slot' ? 15 : 13;
        const icon = createNodeIconElement(n, { color: iconColor, bg: iconBg, size });
        if (icon && icon.setAttribute) {
          icon.setAttribute('x', String(n.x - size / 2));
          icon.setAttribute('y', String(n.y - size / 2));
          icon.setAttribute('width', String(size));
          icon.setAttribute('height', String(size));
          icon.setAttribute('class', 'node-icon');
          icon.setAttribute('overflow', 'visible');
          icon.setAttribute('pointer-events', 'none');
          g.appendChild(icon);
        }
      } catch (_) { /* fallback shapes already drawn */ }

      if (this.selectedNode === n.id) {
        g.appendChild(svgEl('circle', {
          class: 'node-select', cx: n.x, cy: n.y, r: hitR + 3,
          fill: 'none', stroke: '#fff', 'stroke-dasharray': '3 2',
        }));
      }
      nodesG.appendChild(g);
    }
    rootG.appendChild(nodesG);
    svg.appendChild(rootG);
    main.appendChild(svg);
    const tip = h('div.tree-tip', { hidden: true });
    main.appendChild(tip);

    const fillTip = (n) => {
      tip.replaceChildren();
      const cost = costOf(n);
      tip.appendChild(h('div.tree-tip-name', n.name || nodeStatLabel(n)));
      tip.appendChild(h('div.tree-tip-meta', `${kindLabel(n)} · ${cost} pt${cost === 1 ? '' : 's'}`));
      const effect = nodeEffectText(n);
      if (effect) tip.appendChild(h('div.tree-tip-effect', effect));
    };

    let dragging = false;
    let moved = false;
    let lastX = 0; let lastY = 0;
    let startX = 0; let startY = 0;
    const clientToUser = (clientX, clientY) => {
      const ctm = svg.getScreenCTM();
      if (!ctm) return null;
      try { return new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse()); } catch (_) { return null; }
    };
    const clientToWorld = (clientX, clientY) => {
      const ctm = rootG.getScreenCTM();
      if (!ctm) return null;
      try { return new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse()); } catch (_) { return null; }
    };
    const hitNode = (clientX, clientY) => {
      const w = clientToWorld(clientX, clientY);
      if (!w) return null;
      let best = null;
      let bestD = Infinity;
      for (const n of Object.values(NODES)) {
        const r = nodeHitRadius(n);
        const d = Math.hypot(n.x - w.x, n.y - w.y);
        if (d <= r && d < bestD) { best = n; bestD = d; }
      }
      return best;
    };
    svg.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      dragging = true;
      moved = false;
      startX = lastX = e.clientX;
      startY = lastY = e.clientY;
      svg.classList.add('panning');
      svg.setPointerCapture(e.pointerId);
    });
    svg.addEventListener('pointermove', (e) => {
      if (dragging) {
        if (Math.hypot(e.clientX - startX, e.clientY - startY) > 5) moved = true;
        if (moved) {
          tip.hidden = true;
          const prev = clientToUser(lastX, lastY);
          const next = clientToUser(e.clientX, e.clientY);
          lastX = e.clientX; lastY = e.clientY;
          if (prev && next) {
            cam.x += next.x - prev.x;
            cam.y += next.y - prev.y;
            applyCam();
          }
        }
        return;
      }
      const n = hitNode(e.clientX, e.clientY);
      if (!n) { tip.hidden = true; return; }
      fillTip(n);
      tip.hidden = false;
      const mainRect = main.getBoundingClientRect();
      const left = Math.round(Math.min(mainRect.width - 220, Math.max(8, e.clientX - mainRect.left + 14)));
      const top = Math.round(Math.min(mainRect.height - 72, Math.max(8, e.clientY - mainRect.top + 14)));
      tip.style.left = `${left}px`;
      tip.style.top = `${top}px`;
    });
    svg.addEventListener('pointerleave', () => { tip.hidden = true; });
    const endDrag = (e) => {
      const wasClick = dragging && !moved;
      dragging = false;
      svg.classList.remove('panning');
      if (!wasClick || !e) return;
      const n = hitNode(e.clientX, e.clientY);
      if (!n) return;
      this.selectedNode = n.id;
      sfx.play('ui');
      this.render();
    };
    svg.addEventListener('pointerup', endDrag);
    svg.addEventListener('pointercancel', () => { dragging = false; moved = false; svg.classList.remove('panning'); });
    svg.addEventListener('wheel', (e) => {
      e.preventDefault();
      const u = clientToUser(e.clientX, e.clientY);
      if (!u) return;
      const wx = (u.x - cam.x) / cam.z;
      const wy = (u.y - cam.y) / cam.z;
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      cam.z = Math.min(2.8, Math.max(0.22, cam.z * factor));
      cam.x = u.x - wx * cam.z;
      cam.y = u.y - wy * cam.z;
      applyCam();
    }, { passive: false });

    this.renderTreePanel(side, active);

    if (this.treeSearchFocus) {
      this.treeSearchFocus = false;
      requestAnimationFrame(() => {
        const el = this.root?.querySelector('.tree-search');
        if (!el) return;
        el.focus();
        try { el.setSelectionRange(this.treeSearchCaret, this.treeSearchCaret); } catch (_) { /* ignore */ }
      });
    }
  }

  renderTreePanel(side, active) {
    side.appendChild(h('h2', `Level ${this.d.level}`));
    side.appendChild(h('div.gold', `${this.d.attrPoints} pt${this.d.attrPoints === 1 ? '' : 's'}`));
    side.appendChild(h('div.small.muted', `Spent ${spentOn(active)} · Slots ${slotsAvailable(active)}`));
    const need = xpForLevel(this.d.level);
    side.appendChild(h('div.bar.mana', { style: { marginBottom: '6px' } }, h('div.fill', { style: { width: `${Math.min(100, (this.d.xp / need) * 100)}%` } }), h('span.txt', `XP ${this.d.xp} / ${need}`)));

    const n = this.selectedNode ? NODES[this.selectedNode] : null;
    if (n) {
      const isActive = active.includes(n.id);
      const avail = canUnlock(n.id, active);
      const kind = nodeKind(n);
      const cost = costOf(n);
      const det = h('div.detail.tree-detail');
      det.appendChild(h('div.name', { style: { color: branchColor(n) } }, n.name || nodeStatLabel(n)));
      det.appendChild(h('div.small.muted', `${kindLabel(n)} · ${branchName(n)}${n.tier ? ` · ${n.tier}` : ''}`));
      const effect = nodeEffectText(n);
      if (effect) det.appendChild(h('div.stat', h('span', effect)));
      for (const line of describeStats(n.stats || {})) det.appendChild(h('div.stat', h('span', line)));
      if (!isActive && n.id !== 'core') det.appendChild(h('div.small.mt', `Cost: ${cost} pt${cost === 1 ? '' : 's'}`));

      if (n.id !== 'core') {
        const prereq = neighborPrerequisiteNames(n.id, active);
        det.appendChild(h('h3.mt', 'Prerequisites'));
        if (!prereq.length) det.appendChild(h('div.muted.small', 'No linked neighbors.'));
        else {
          det.appendChild(h('div.small.muted', 'Unlock any one connected neighbor:'));
          const list = h('ul.tree-prereq');
          for (const p of prereq) {
            list.appendChild(h('li', { cls: p.unlocked ? 'ok' : '' }, `${p.name}${p.unlocked ? ' ✓' : ''}`));
          }
          det.appendChild(list);
        }
        const needSpent = n.requireSpent ?? SLOT_NODES?.[n.id]?.requireSpent;
        if (needSpent != null) {
          const spent = spentOn(active);
          det.appendChild(h('div.small', { cls: spent >= needSpent ? 'green' : 'muted' }, `Requires ${needSpent} points spent (now ${spent}).`));
        }
      }

      const actions = h('div.actions.tree-actions');
      if (isActive) {
        actions.appendChild(h('span.green.small', kind === 'core' ? 'Core' : 'Unlocked'));
        if (kind !== 'core' && canRespecNode(this.d, n.id)) {
          actions.appendChild(btn(`Respec (${respecCreditCost()})`, () => this.respecSkillNode(n.id), 'small'));
        } else if (kind !== 'core') {
          actions.appendChild(h('span.muted.small', 'Cannot respec: other nodes depend on this.'));
        }
      } else if (avail) {
        const canPay = this.d.attrPoints >= cost;
        actions.appendChild(btn(canPay ? `Unlock (${cost})` : `Need ${cost} pt${cost === 1 ? '' : 's'}`, () => this.unlockSkillNode(n.id), canPay ? 'primary' : ''));
      } else {
        const needSpent = n.requireSpent ?? SLOT_NODES?.[n.id]?.requireSpent;
        if (needSpent != null && spentOn(active) < needSpent) {
          actions.appendChild(h('span.muted.small', `Needs ${needSpent} points spent`));
        } else {
          actions.appendChild(h('span.muted.small', 'Needs an unlocked neighbor'));
        }
      }
      det.appendChild(actions);

      if (isActive && kind === 'active') {
        const slots = slotsAvailable(active);
        det.appendChild(h('h3.mt', 'Equip'));
        const row = h('div.tree-equip');
        for (let i = 0; i < slots; i++) {
          const equipped = this.d.abilityLoadout[i] === n.id;
          row.appendChild(btn(equipped ? `Slot ${i + 1} ✓` : `Slot ${i + 1}`, () => {
            const res = equipped ? unequipSlot(this.d, i) : equipActive(this.d, n.id, i);
            if (!res.ok) { sfx.play('deny'); return; }
            save.commit();
            sfx.play('ui');
            this.render();
          }, equipped ? 'small primary' : 'small'));
        }
        det.appendChild(row);
      }

      if (isActive && kind === 'keystone') {
        const on = keystoneIsOn(this.d, n.id);
        det.appendChild(h('div.mt', btn(on ? 'Keystone: On' : 'Keystone: Off', () => {
          toggleKeystone(this.d, n.id, !on);
          save.commit();
          sfx.play('ui');
          this.render();
        }, on ? 'small primary tree-keystone-toggle' : 'small tree-keystone-toggle')));
      }

      side.appendChild(det);
    }

    side.appendChild(h('h3.mt', 'Ability slots'));
    const slotN = slotsAvailable(active);
    for (let i = 0; i < 3; i++) {
      const id = this.d.abilityLoadout[i];
      const locked = i >= slotN;
      const label = locked ? `Slot ${i + 1}: locked` : `Slot ${i + 1}: ${id && NODES[id] ? NODES[id].name : 'empty'}`;
      side.appendChild(h('div.small', { cls: locked ? 'muted' : '' }, label));
    }

    side.appendChild(h('h3.mt', 'Totals'));
    const totals = sumStats(active);
    const tl = h('div');
    for (const line of describeStats(totals)) tl.appendChild(h('div.stat', h('span', line)));
    if (!Object.keys(totals).length) tl.appendChild(h('div.muted.small', 'No bonuses yet.'));
    side.appendChild(tl);
    const cost = resetCost(this.d.attrNodes);
    side.appendChild(h('div.mt', btn(
      cost > 0 ? `Reset skill tree (${cost})` : 'Reset skill tree',
      () => this.resetSkillTree(),
      cost > 0 ? 'small' : 'small ghost',
    )));
  }

  unlockSkillNode(id) {
    const res = tryUnlock(this.d, id);
    if (!res.ok) {
      sfx.play('deny');
      if (res.reason === 'points') toast(`Need ${res.cost} points`);
      else if (res.reason === 'spent') toast(`Need ${res.need} points spent`);
      else toast('Cannot unlock');
      return;
    }
    sfx.play('unlock');
    save.commit();
    this.inv = this.makeInventory();
    this.normalize();
    this.render();
  }

  respecSkillNode(id) {
    const n = NODES[id];
    const credits = respecCreditCost();
    modal('Respec node?', [h('p', `Refund ${costOf(n)} points for ${credits} credits.`)], [['Cancel'], ['Respec', () => {
      const res = tryRespecNode(this.d, id);
      if (!res.ok) {
        sfx.play('deny');
        toast(res.reason === 'credits' ? 'Not enough credits' : 'Cannot respec');
        return;
      }
      save.commit();
      sfx.play('buy');
      this.inv = this.makeInventory();
      this.normalize();
      this.render();
    }, 'primary']]);
  }

  resetSkillTree() {
    const cost = resetCost(this.d.attrNodes);
    if (cost === 0) { toast('Nothing to reset'); return; }
    if (this.d.credits < cost) { sfx.play('deny'); toast('Not enough credits'); return; }
    const refund = typeof spentPoints === 'function' ? spentPoints(this.d.attrNodes) : spentOn(this.d.attrNodes);
    modal('Reset skill tree?', [h('p', `Refunds ${refund} points for ${cost} credits.`)], [['Cancel'], ['Reset', () => {
      const res = applyFullReset(this.d);
      if (!res.ok) { sfx.play('deny'); toast('Cannot reset'); return; }
      save.commit();
      sfx.play('buy');
      this.inv = this.makeInventory();
      this.normalize();
      this.render();
    }, 'primary']]);
  }

  // ------------------------------------------------------------ Journal
  renderJournal(body) {
    const main = h('div.stash-main', { 'data-scroll': 'journal' });
    const side = h('div.stash-side', { 'data-scroll': 'journal-side' });
    body.append(main, side);
    body.style.gridTemplateColumns = '300px 1fr';
    main.appendChild(h('h2', 'Field Journal'));
    main.appendChild(h('h3', `Lore pages (${this.d.lore.length}/${LORE.length})`));
    const ll = h('div.list');
    for (const l of LORE) {
      const known = this.d.lore.includes(l.id);
      ll.appendChild(h('div.list-item', { cls: (this.journalSel.id === l.id ? 'active ' : '') + (known ? '' : 'disabled'), onClick: () => { if (known) { this.journalSel = { kind: 'lore', id: l.id }; this.render(); } } },
        h('img', { src: iconUrl('lore', 2) }), h('span.n', known ? l.title : 'Unread page'), h('span.tiny.muted', BIOMES[l.map].name.split(' ')[1])));
    }
    main.appendChild(ll);

    const l = LORE.find((x) => x.id === this.journalSel.id);
    if (l && this.d.lore.includes(l.id)) {
      side.appendChild(h('div.name', { style: { fontSize: '18px', fontWeight: 'bold' } }, l.title));
      side.appendChild(h('div.type', `Found in the ${BIOMES[l.map].name}`));
      side.appendChild(h('div.lore-text.mt', l.text));
    }
  }

  // ------------------------------------------------------------ Lobby / Quests / Pre-raid
  renderQuestsTab(body) {
    body.classList.add('lobby-body');
    const d = this.d;

    const rewardText = (r = {}) => {
      const parts = [];
      if (r.xp) parts.push(`${r.xp} XP`);
      if (r.credits) parts.push(`${r.credits} cr`);
      if (Array.isArray(r.items)) {
        for (const it of r.items) parts.push(`${it.qty || 1}× ${ITEMS[it.id]?.name || it.id}`);
      }
      return parts.join(' · ');
    };

    const doClaim = (questId) => {
      const res = claimQuestReward(d, questId);
      if (!res.ok) { toast('Cannot claim yet'); return; }
      sfx.play('buy');
      save.commit();
      toast(`Claimed ${res.title}: ${rewardText(res.rewards)}`);
      this.render();
    };

    const entries = [];
    for (const c of ensureDailyContracts(d)) {
      const def = DAILY_BY_ID[c.id];
      if (!def) continue;
      const prog = Math.min(c.target, c.progress || 0);
      entries.push({ id: c.id, group: 'Daily Contracts', title: def.title, sub: 'Daily', desc: def.desc,
        prog, target: c.target, rewards: def.rewards, claimed: !!c.claimed, ready: !c.claimed && prog >= c.target,
        note: 'Combat & looting count even if you die.' });
    }
    for (const track of STORY_TRACKS) {
      const biome = BIOMES[track];
      const doneCount = getTrackClaimedCount(d, track);
      const q = getActiveStoryQuest(d, track);
      if (!q) {
        entries.push({ id: 'track_' + track, group: 'Story Quests', title: `${biome?.name || track} (${doneCount}/5)`,
          sub: 'Track complete', desc: 'All quests in this track are done.', prog: 1, target: 1, claimed: true, noClaim: true });
        continue;
      }
      const prog = Math.min(q.target, d.questProgress?.[q.id] || 0);
      entries.push({ id: q.id, group: 'Story Quests', title: q.title, sub: `${biome?.name || track} · ${doneCount}/5`,
        desc: q.desc, prog, target: q.target, rewards: q.rewards, ready: prog >= q.target,
        note: q.requireExtract ? 'Requires extract' : 'Counts even on death' });
    }
    for (const q of LOBBY_QUESTS) {
      entries.push({ id: 'raid_' + q.id, group: 'In-Raid Biome Quests', title: q.title, sub: BIOMES[q.biomeId]?.name || '',
        desc: q.desc || q.blurb || '', noClaim: true, note: 'Completed inside a raid; unlocks a reward cache or vault.' });
    }
    if (!entries.some((x) => x.id === this.selectedQuestId)) {
      this.selectedQuestId = (entries.find((x) => x.ready) || entries[0])?.id;
    }
    const sel = entries.find((x) => x.id === this.selectedQuestId);

    const list = h('div.stash-main.quest-list');
    let lastGroup = null;
    for (const en of entries) {
      if (en.group !== lastGroup) { lastGroup = en.group; list.appendChild(h('h3.mt', en.group)); }
      const status = en.noClaim ? '' : en.claimed ? 'CLAIMED' : en.ready ? 'READY' : `${en.prog}/${en.target}`;
      const row = h('div.quest-card.quest-row' + (en.id === this.selectedQuestId ? '.selected' : '') + (en.ready ? '.ready' : ''),
        h('div.quest-card-title', en.title),
        h('div.tiny.muted', `${en.sub}${status ? ' · ' + status : ''}`));
      row.style.cursor = 'pointer';
      row.onclick = () => { this.selectedQuestId = en.id; this.render(); };
      list.appendChild(row);
    }

    const side = h('div.stash-side.quest-detail');
    if (sel) {
      side.appendChild(h('h2', sel.title));
      side.appendChild(h('div.type', sel.sub));
      side.appendChild(h('p.lore-text.mt', sel.desc));
      if (sel.target) {
        const pct = Math.round((sel.prog / sel.target) * 100);
        side.appendChild(h('div.small.muted', `Progress: ${sel.prog} / ${sel.target}`));
        const bar = h('div.quest-bar', h('div.quest-bar-fill'));
        bar.style.cssText = 'height:8px;background:#222;border-radius:4px;margin:6px 0;overflow:hidden';
        bar.firstChild.style.cssText = `height:100%;width:${pct}%;background:#d9a441`;
        side.appendChild(bar);
      }
      if (sel.rewards) side.appendChild(h('div.small.gold', `Reward: ${rewardText(sel.rewards)}`));
      if (sel.note) side.appendChild(h('div.tiny.muted.mt', sel.note));
      if (!sel.noClaim) {
        side.appendChild(sel.claimed ? h('div.tiny.muted.mt', 'CLAIMED')
          : sel.ready ? btn('Claim Reward', () => doClaim(sel.id), 'small primary')
          : h('div.tiny.muted.mt', 'In progress'));
      }
    }
    body.style.gridTemplateColumns = '1fr 340px';
    body.append(list, side);
  }

  renderQuestCards(detailed = false) {
    const list = h('div.quest-cards');
    for (const q of LOBBY_QUESTS) {
      const biome = BIOMES[q.biomeId];
      list.appendChild(h('div.quest-card',
        h('div.quest-card-title', q.title),
        h('div.quest-card-biome', biome?.name || q.biomeId),
        h('div.quest-card-diff', biome ? `${biome.diffName}` : ''),
        h('div.quest-card-blurb', detailed ? q.blurb : (q.blurb.split('.')[0] + '.')),
      ));
    }
    return list;
  }

  renderDailyButtons() {
    const list = h('div.quest-cards');
    for (const c of ensureDailyContracts(this.d)) {
      const def = DAILY_BY_ID[c.id];
      if (!def) continue;
      const prog = Math.min(c.target, c.progress || 0);
      const status = c.claimed ? 'CLAIMED' : prog >= c.target ? 'READY' : `${prog}/${c.target}`;
      const card = h('div.quest-card.quest-row' + (!c.claimed && prog >= c.target ? '.ready' : ''),
        h('div.quest-card-title', def.title),
        h('div.tiny.muted', status));
      card.style.cursor = 'pointer';
      card.onclick = () => { sfx.play('ui'); this.selectedQuestId = c.id; this.tab = 'quests'; this.render(); };
      list.appendChild(card);
    }
    return list;
  }

  renderLobby(body) {
    body.classList.add('lobby-body');
    body.style.gridTemplateColumns = '1fr';
    const net = liveNet?.connected ? liveNet : null;
    const root = h('div.lobby-root');

    // Centered player stage (full lobby viewport), corner panels overlay on top.
    root.appendChild(this.renderLobbyStage(net));

    const topActions = h('div.lobby-top-actions');
    // Host/Join (and Join code + Open Rooms) only when not in a multiplayer room.
    // Active room controls stay visible via renderPartyRoomCode below.
    if (!net) {
      topActions.appendChild(h('div.lobby-room-btns',
        btn('Host Room', () => { sfx.play('ui'); this.hostParty(); }, 'primary'),
        btn('Join Room', () => {
          sfx.play('ui');
          this.setJoinOpen(!this.joinOpen);
          this.render();
        }),
      ));
      if (this.joinOpen) {
        const code = h('input.field', {
          value: this.joinCode,
          placeholder: 'CODE',
          maxLength: 5,
          style: { width: '140px', letterSpacing: '3px', textTransform: 'uppercase' },
          onInput: (e) => { this.joinCode = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5); },
          onKeyDown: (e) => {
            e.stopPropagation();
            if (e.key === 'Enter') this.joinParty();
            if (e.key === 'Escape') {
              this.setJoinOpen(false);
              this.render();
            }
          },
        });
        topActions.appendChild(h('div.lobby-join-row',
          code,
          btn('Join', () => this.joinParty(), 'primary'),
          btn('Cancel', () => {
            this.setJoinOpen(false);
            this.render();
          }, 'small ghost'),
        ));
        // Open Rooms only while Join Room UI is open (never on default lobby / in-room).
        if (OPEN_ROOMS_ENABLED) topActions.appendChild(this.renderOpenRoomsPanel());
        queueMicrotask(() => code.focus());
      }
    } else if (this.joinOpen) {
      // Safety: never leave Join/Open Rooms open while hosting or joined.
      this.setJoinOpen(false);
    }
    if (this.partyStatus) topActions.appendChild(h('div.muted.small', this.partyStatus));
    if (net) topActions.appendChild(this.renderPartyRoomCode(net));
    root.appendChild(topActions);

    root.appendChild(h('div.lobby-quests',
      h('h3', 'Daily Quests'),
      this.renderDailyButtons(),
    ));

    const bottom = h('div.lobby-bottom', { cls: net ? '' : 'solo' });
    if (net) bottom.appendChild(this.renderLobbyChat(net));
    bottom.appendChild(this.renderLobbyActions(net));
    root.appendChild(bottom);
    body.appendChild(root);
  }

  renderLobbyStage(net) {
    const stage = h('div.lobby-stage');
    const row = h('div.lobby-stage-row');
    const local = {
      id: net?.myId || 'local',
      name: this.d.name,
      level: this.d.level,
      ready: !!net?.me()?.ready,
      host: !!(net && net.isHost),
      team: net?.me()?.team || 1,
      isLocal: true,
    };
    // Prefer joinSeq uniqueness so a post-transfer duplicate never paints twice.
    const seenSeq = new Set();
    const roster = (net?.roster || []).filter((p) => {
      if (p.joinSeq == null) return true;
      if (seenSeq.has(p.joinSeq)) return false;
      seenSeq.add(p.joinSeq);
      return true;
    });
    const others = roster.filter((p) => p.id !== net.myId);
    // Flank: left half, local center, right half.
    const left = others.slice(0, Math.ceil(others.length / 2));
    const right = others.slice(Math.ceil(others.length / 2));
    for (const p of left) row.appendChild(this.renderLobbyFigure(p, net, false));
    row.appendChild(this.renderLobbyFigure(local, net, true));
    for (const p of right) row.appendChild(this.renderLobbyFigure(p, net, false));
    if (!others.length) {
      // Empty flank slots for visual balance when alone.
      row.insertBefore(h('div.lobby-figure.empty', h('div.lobby-figure-slot', '—')), row.firstChild);
      row.appendChild(h('div.lobby-figure.empty', h('div.lobby-figure-slot', '—')));
    }
    stage.appendChild(row);
    return stage;
  }

  renderLobbyFigure(p, net, highlight) {
    const ready = !!p.ready;
    const fig = h('div.lobby-figure', {
      cls: (highlight ? 'local ' : '') + (p.host ? 'host ' : '') + (ready ? 'ready' : ''),
      onClick: (e) => {
        if (!net?.isHost || p.isLocal || p.id === net.myId) return;
        e.stopPropagation();
        sfx.play('ui');
        this.peerMenu = { id: p.id, x: e.clientX, y: e.clientY };
        this.render();
      },
    });
    if (p.host) fig.appendChild(h('div.lobby-crown', { title: 'Party leader' }, '♛'));
    const sprite = h('img.lobby-sprite', {
      src: playerPortrait(),
      alt: '',
      width: highlight ? 96 : 72,
      height: highlight ? 96 : 72,
      draggable: false,
    });
    fig.appendChild(h('div.lobby-sprite-wrap', { cls: highlight ? 'big' : '' },
      h('div.lobby-shadow'),
      sprite,
    ));
    const lv = p.level != null ? p.level : (p.isLocal ? this.d.level : 1);
    fig.appendChild(h('div.lobby-figure-name', `${p.name || 'Crawler'} · Lv ${lv}`));
    if (net) {
      fig.appendChild(h('div.lobby-figure-ready', { cls: ready ? 'on' : '' }, ready ? '✓ Ready' : 'Not Ready'));
    }
    return fig;
  }

  renderLobbyChat(net) {
    const box = h('div.lobby-chat');
    box.appendChild(h('h3', 'Party Chat'));
    const log = h('div.lobby-chat-log');
    const entries = net?.chatLog || [];
    if (!net) {
      log.appendChild(h('div.muted.small', 'Host or join a room to chat.'));
    } else if (!entries.length) {
      log.appendChild(h('div.muted.small', 'No messages yet.'));
    } else {
      for (const m of entries) {
        log.appendChild(h('div.lobby-chat-line',
          h('span.lobby-chat-name', m.name || 'Crawler'),
          h('span.lobby-chat-text', m.text),
        ));
      }
    }
    box.appendChild(log);
    queueMicrotask(() => { log.scrollTop = log.scrollHeight; });
    if (net) {
      const input = h('input.field.lobby-chat-input', {
        value: this.chatDraft,
        placeholder: 'Message…',
        maxLength: 120,
        onInput: (e) => { this.chatDraft = e.target.value; },
        onKeyDown: (e) => {
          e.stopPropagation();
          if (e.key === 'Enter') {
            e.preventDefault();
            this.sendLobbyChat();
          }
        },
      });
      box.appendChild(h('div.lobby-chat-row',
        input,
        btn('Send', () => this.sendLobbyChat(), 'small'),
      ));
    }
    return box;
  }

  sendLobbyChat() {
    const net = liveNet;
    if (!net?.connected) return;
    const text = this.chatDraft;
    this.chatDraft = '';
    net.sendChat(text);
    this.render();
  }

  /** Difficulty + mutator picker for the currently selected map (embedded in the map screen sidebar). */
  buildRaidModsPanel() {
    const box = h('div.raid-mods-panel');
    const draw = () => {
      clear(box);
      const mapName = BIOMES[this.biome]?.name || this.biome;
      box.appendChild(h('div.small.muted', `${mapName} — clear a tier to unlock the next. Bonus rewards apply on extraction (capped at 2×).`));
      const tg = h('div.tier-grid.mt');
      for (const t of RAID_TIERS) {
        const unlocked = isTierUnlocked(this.d.raidTiers, this.biome, t.id);
        const best = this.d.bestScores?.[`${this.biome}:${t.id}`];
        tg.appendChild(h('div.tier-card', {
          cls: [this.raidTier === t.id ? 'active' : '', !unlocked ? 'locked' : ''].filter(Boolean).join(' '),
          onClick: () => {
            if (!unlocked) { toast(`Clear the previous tier on ${mapName} to unlock ${t.name}`); return; }
            this.raidTier = t.id;
            this.raidMutators = areMutatorsUnlocked(this.d.raidTiers, this.biome, t.id)
              ? (this.raidMutators || []).slice(0, t.mutatorsMax)
              : [];
            sfx.play('ui');
            this.broadcastRaidOpts();
            draw();
          },
        },
          h('div.tier-name', t.name, h('span.tiny.muted', ` · ${t.reward}×`)),
          h('div.tiny.muted', unlocked ? t.desc : 'Clear previous tier to unlock'),
          best ? h('div.tiny.gold', `Best: ${best.toLocaleString()}`) : null));
      }
      box.appendChild(tg);
      const curTier = tierById(this.raidTier);
      if (curTier.mutatorsMax > 0) {
        const mutUnlocked = areMutatorsUnlocked(this.d.raidTiers, this.biome, curTier.id);
        box.appendChild(h('h3.mt', mutUnlocked
          ? `Mutators (${this.raidMutators.length}/${curTier.mutatorsMax})`
          : `Mutators (Locked)`));
        if (!mutUnlocked) {
          box.appendChild(h('div.tiny.muted', `Clear ${curTier.name} on ${mapName} to unlock mutators.`));
        }
        const mg = h('div.mutator-grid');
        for (const m of MUTATORS) {
          const on = mutUnlocked && this.raidMutators.includes(m.id);
          const full = !mutUnlocked || (!on && this.raidMutators.length >= curTier.mutatorsMax);
          mg.appendChild(h('button.mutator-chip', {
            type: 'button',
            cls: [on ? 'active' : '', full ? 'disabled' : '', !mutUnlocked ? 'locked' : ''].filter(Boolean).join(' '),
            title: mutUnlocked ? m.desc : `Clear ${curTier.name} on ${mapName} to unlock`,
            onClick: () => {
              if (!mutUnlocked) { toast(`Clear ${curTier.name} on ${mapName} to unlock mutators`); return; }
              if (on) this.raidMutators = this.raidMutators.filter((id) => id !== m.id);
              else if (this.raidMutators.length < curTier.mutatorsMax) this.raidMutators = [...this.raidMutators, m.id];
              else { toast(`Max ${curTier.mutatorsMax} mutators`); return; }
              sfx.play('ui');
              this.broadcastRaidOpts();
              draw();
            },
          }, h('div.mut-name', m.name, h('span.mut-bonus', ` +${Math.round(m.bonus * 100)}%`)), h('div.tiny.muted', m.desc)));
        }
        box.appendChild(mg);
      }
      const preview = resolveRaidMods({ tier: this.raidTier, mutators: this.raidMutators, seed: 1, training: false });
      box.appendChild(h('div.small.mt.raid-mods-summary',
        h('b', formatRaidModsLabel(preview)),
        h('span.muted', ` · Enemy HP ${Math.round(preview.hp * 100)}% · DMG ${Math.round(preview.dmg * 100)}% · Elites ×${preview.eliteMul}${curTier.forcedMutators ? ' · 1 random mutator forced if none picked' : ''}`),
      ));
    };
    draw();
    return box;
  }

  renderLobbyActions(net) {
    const col = h('div.lobby-actions');
    const map = DEPLOY_MAPS.find((m) => m.id === this.biome) || BIOMES[this.biome];
    const mapName = map?.name || this.biome;

    const canPickMap = !net || net.isHost;
    const mapBtn = canPickMap
      ? btn('', () => {
        sfx.play('ui');
        this.mapSelectOpen = true;
        this.render();
      }, 'big lobby-action-mid')
      : h('div.btn.big.lobby-action-mid.lobby-map-static', { title: 'Only the host can change the map' });
    mapBtn.appendChild(h('div', canPickMap ? `Select Map · ${mapName}` : mapName));
    if (this.biome !== 'training') {
      const preview = resolveRaidMods({ tier: this.raidTier, mutators: this.raidMutators, seed: 1, training: false });
      mapBtn.appendChild(h('div.tiny.muted.lobby-map-sub', formatRaidModsLabel(preview)));
    }
    col.appendChild(mapBtn);

    const meReady = !!net?.me()?.ready;
    if (net && meReady) {
      col.appendChild(btn('Unready', () => {
        net.setReady(false);
        this.render();
      }, 'big lobby-action-ready'));
    } else {
      col.appendChild(btn('Ready Up', () => {
        sfx.play('ui');
        this.preRaid = true;
        this.mapSelectOpen = false;
        this.setJoinOpen(false);
        this.applyFreeKit({ confirm: false });
      }, 'primary big lobby-action-ready'));
    }

    if (net?.isHost && net.allReady?.()) {
      col.appendChild(btn('Deploy', () => {
        this.guardDeploy(() => this.startPartyRaid());
      }, 'primary big lobby-action-deploy'));
    }
    const armorWarn = this.renderArmorReadyWarning();
    if (armorWarn) col.appendChild(armorWarn);
    return col;
  }

  renderMapSelect(body) {
    body.classList.add('lobby-body');
    body.style.gridTemplateColumns = '1fr 420px';
    const net = liveNet?.connected ? liveNet : null;
    const wrap = h('div.map-select.stash-main');
    const sideBar = h('div.stash-side.map-side');
    wrap.appendChild(h('div.row', { style: { justifyContent: 'space-between', alignItems: 'center' } },
      h('h2', 'Select Map'),
      btn('Back', () => { this.mapSelectOpen = false; this.tab = 'lobby'; this.render(); }, 'small ghost'),
    ));
    const finishMapSelect = () => {
      this.mapSelectOpen = false;
      this.tab = 'lobby';
      this.render();
    };
    const cards = h('div.map-select-grid');
    for (const m of DEPLOY_MAPS) {
      cards.appendChild(h('div.biome', {
        cls: this.biome === m.id ? 'active' : '',
        onClick: () => {
          if (net && !net.isHost) return;
          this.setBiome(m.id);
          sfx.play('ui');
          if (net?.isHost) {
            net.broadcast({ t: 'biome', biome: this.biome });
            if (this.biome === 'training') {
              net.broadcast({ t: 'trainOpts', monsters: this.trainingMonsters, ff: this.trainingFriendlyFire });
            }
          }
          // Selecting a map keeps the screen open; the sidebar shows its difficulty & modifiers.
          this.render();
        },
      }, h('div.bn', m.name), h('div.bd', m.blurb)));
    }
    wrap.appendChild(cards);
    if (this.biome === 'training') {
      if (!net || net.isHost) {
        const opts = h('div.deploy-training.mt');
        opts.appendChild(btn(this.trainingMonsters ? 'Monsters: On' : 'Monsters: Off', () => {
          this.trainingMonsters = !this.trainingMonsters;
          if (net?.isHost) net.broadcast({ t: 'trainOpts', monsters: this.trainingMonsters, ff: this.trainingFriendlyFire });
          this.render();
        }, 'small'));
        if (net) {
          opts.appendChild(btn(this.trainingFriendlyFire ? 'Friendly Fire: On' : 'Friendly Fire: Off', () => {
            this.trainingFriendlyFire = !this.trainingFriendlyFire;
            if (net.isHost) net.broadcast({ t: 'trainOpts', monsters: this.trainingMonsters, ff: this.trainingFriendlyFire });
            this.render();
          }, 'small'));
          const me = net.me();
          if (me) {
            const pick = h('div.team-pick');
            for (let t = 1; t <= 4; t++) {
              pick.appendChild(h('div.team-dot', {
                cls: me.team === t ? 'on' : '',
                style: { background: TEAM_COLORS[t - 1] },
                title: `Team ${t}`,
                onClick: () => { net.setTeam(t); sfx.play('ui'); this.render(); },
              }));
            }
            opts.appendChild(pick);
          }
        }
        wrap.appendChild(h('h3.mt', 'Training options'));
        wrap.appendChild(opts);
      } else {
        const me = net.me();
        if (me) {
          const pick = h('div.team-pick.mt');
          for (let t = 1; t <= 4; t++) {
            pick.appendChild(h('div.team-dot', {
              cls: me.team === t ? 'on' : '',
              style: { background: TEAM_COLORS[t - 1] },
              title: `Team ${t}`,
              onClick: () => { net.setTeam(t); sfx.play('ui'); this.render(); },
            }));
          }
          wrap.appendChild(h('h3.mt', 'Your team'));
          wrap.appendChild(pick);
        }
      }
    }
    if (this.biome !== 'training') {
      const mapName = BIOMES[this.biome]?.name || this.biome;
      sideBar.appendChild(h('h2', `${mapName} — Difficulty & Modifiers`));
      if (!net || net.isHost) sideBar.appendChild(this.buildRaidModsPanel());
      else {
        const pv = resolveRaidMods({ tier: this.raidTier, mutators: this.raidMutators, seed: 1, training: false });
        sideBar.appendChild(h('div.small.muted', `Host chooses: ${formatRaidModsLabel(pv)}`));
      }
    } else {
      sideBar.appendChild(h('h2', 'Training Ground'));
      sideBar.appendChild(h('div.small.muted', 'No difficulty or modifiers. Rewards are disabled.'));
    }
    sideBar.appendChild(h('div.actions.mt', btn('Done', finishMapSelect, 'primary')));
    body.append(wrap, sideBar);
  }

  renderPreRaid(body) {
    body.classList.add('deploy-body');
    body.style.gridTemplateColumns = '1fr';
    const net = liveNet?.connected ? liveNet : null;
    const party = !!net;
    // Classes must be dot-separated — a space in the tag breaks h()/classList.add and blanks the screen.
    const root = h('div.deploy-play.pre-raid');

    const cols = h('div.deploy-cols.pre-raid-cols');
    cols.appendChild(this.renderDeployStashCol());
    cols.appendChild(this.renderDeployInvCol());
    const detail = h('div.deploy-col', { 'data-scroll': 'pre-detail' });
    detail.appendChild(h('h3', 'Item'));
    const itemInfo = h('div.deploy-box.item-info', { id: 'deploy-item-info' });
    this.fillItemInfo(itemInfo);
    detail.appendChild(itemInfo);
    cols.appendChild(detail);
    root.appendChild(cols);

    const bottom = h('div.deploy-bottom.pre-raid-bottom');
    const lobbyBtn = btn('← Lobby', () => {
      this.preRaid = false;
      this.tab = 'lobby';
      this.render();
    }, 'pre-raid-lobby-btn');
    lobbyBtn.title = 'Back to Lobby';
    bottom.appendChild(lobbyBtn);
    bottom.appendChild(h('div'));
    const readyWrap = h('div.pre-raid-ready-wrap');
    if (this.isFreeLoadoutSelected()) {
      readyWrap.appendChild(btn('Use Custom Loadout', () => this.clearFreeKit(), 'big pre-raid-free-ready'));
    } else {
      // Select only — gear is issued at raid load-in; Ready Up launches.
      readyWrap.appendChild(btn('Free Loadout', () => this.onPreRaidSelectFreeKit(), 'big pre-raid-free-ready'));
    }
    const readyBtn = btn('Ready Up', () => this.onPreRaidReady(party, net), 'primary big deploy-go');
    readyWrap.appendChild(readyBtn);
    const armorWarn = this.renderArmorReadyWarning();
    if (armorWarn) readyWrap.appendChild(armorWarn);
    bottom.appendChild(readyWrap);
    root.appendChild(bottom);
    body.appendChild(root);
  }

  onPreRaidSelectFreeKit() {
    this.applyFreeKit({ confirm: false });
  }

  /** @deprecated Kept for tests / call-site search; prefer onPreRaidSelectFreeKit + Ready Up. */
  onPreRaidReadyWithFreeKit(party, net) {
    this.applyFreeKit({ confirm: false, onDone: () => this.onPreRaidReady(party, net) });
  }

  onPreRaidReady(party, net) {
    this.guardDeploy(() => {
      this.setBiome(this.biome);
      if (!party) {
        app.soloRaid(this.biome, {
          training: this.biome === 'training',
          trainingMonsters: this.trainingMonsters,
          tier: this.raidTier,
          mutators: this.raidMutators,
        });
        return;
      }
      net.setReady(true);
      this.preRaid = false;
      this.tab = 'lobby';
      this.render();
    });
  }

  renderDeployStashCol() {
    const col = h('div.deploy-col', { 'data-scroll': 'pre-stash' });
    col.appendChild(h('h3', 'Stash'));
    col.appendChild(this.filterRow(STASH_FILTERS, this.stashFilter, (id) => { this.stashFilter = id; this.render(); }));
    const filtered = this.sortedStash(this.stashFilter, this.stashArmorClass);
    const grid = h('div.grid');
    const sel = this.findSelected();
    for (const it of filtered) {
      const slot = itemSlot(it, {
        selected: sel && sel.item.uid === it.uid,
        onClick: () => { this.selected = { uid: it.uid, where: 'stash' }; this.render(); },
      });
      slot.onmouseenter = () => { this.hoveredUid = it.uid; this.refreshDeployInfo(); };
      slot.onmouseleave = () => { if (this.hoveredUid === it.uid) { this.hoveredUid = null; this.refreshDeployInfo(); } };
      grid.appendChild(slot);
    }
    col.appendChild(grid);
    return col;
  }

  renderDeployInvCol() {
    const inv = this.inv;
    const col = h('div.deploy-col', { 'data-scroll': 'pre-inv' });
    col.appendChild(h('h3', 'Inventory'));
    const sel = this.findSelected();
    const freeLock = this.isFreeLoadoutSelected();
    const invInner = h('div');
    invInner.appendChild(this.renderLoadoutSections(inv, sel));
    const bag = h('div.grid');
    for (let i = 0; i < inv.slots(); i++) {
      const it = freeLock ? null : inv.bag[i];
      const el = itemSlot(it, {
        locked: freeLock,
        selected: !freeLock && sel && it && sel.item.uid === it.uid,
        onClick: () => {
          if (freeLock) { toast('Free Kit selected — gear is issued at raid load-in'); return; }
          if (it) { this.selected = { uid: it.uid, where: 'loadout' }; this.render(); }
        },
      });
      if (it && !freeLock) {
        el.onmouseenter = () => { this.hoveredUid = it.uid; this.refreshDeployInfo(); };
        el.onmouseleave = () => { if (this.hoveredUid === it.uid) { this.hoveredUid = null; this.refreshDeployInfo(); } };
      }
      bag.appendChild(el);
    }
    invInner.appendChild(h('div.small.muted', { style: { marginTop: '8px' } }, 'Bag'));
    invInner.appendChild(bag);
    col.appendChild(this.wrapFreeKitLock(invInner));
    const actions = h('div.actions.mt');
    if (!freeLock && sel && sel.where === 'stash') {
      const item = sel.item;
      for (const slot of this.equipTargets(item)) {
        actions.appendChild(btn(`Equip ${SLOT_NAMES[slot]}`, () => this.equipFromStash(item, slot), 'small primary'));
      }
      if (!['kit'].includes(ITEMS[item.id].type)) actions.appendChild(btn('Add to bag', () => this.stashToBag(item), 'small'));
    } else if (!freeLock && sel && (sel.where === 'bag' || EQUIP_SLOTS.includes(sel.where))) {
      const item = sel.item;
      if (sel.where === 'bag') {
        for (const slot of this.equipTargets(item)) {
          actions.appendChild(btn(`Equip ${SLOT_NAMES[slot]}`, () => { inv.equip(item.uid, slot); this.normalize(); this.render(); }, 'small primary'));
        }
        actions.appendChild(btn('To stash', () => this.moveLoadoutItemToStash(item.uid), 'small'));
      } else {
        actions.appendChild(btn('To stash', () => this.moveLoadoutItemToStash(item.uid), 'small'));
      }
    }
    if (actions.childNodes.length) col.appendChild(actions);
    return col;
  }

  renderDeployMapsCol(party, net, training) {
    const col = h('div.deploy-col');
    col.appendChild(h('h3', 'Maps'));
    const hostControls = !party || net?.isHost;
    const cards = h('div.deploy-maps');
    for (const m of DEPLOY_MAPS) {
      const card = h('div.biome', {
        cls: this.biome === m.id ? 'active' : '',
        onClick: () => {
          if (party && !net?.isHost) return;
          this.setBiome(m.id);
          sfx.play('ui');
          if (party && net?.isHost) net.broadcast({ t: 'biome', biome: this.biome });
          this.render();
        },
      }, h('div.bn', m.name), h('div.bd', m.blurb));
      cards.appendChild(card);
    }
    col.appendChild(cards);

    if (training && hostControls) {
      const opts = h('div.deploy-training.mt');
      opts.appendChild(btn(this.trainingMonsters ? 'Monsters: On' : 'Monsters: Off', () => {
        this.trainingMonsters = !this.trainingMonsters;
        if (party && net?.isHost) net.broadcast({ t: 'trainOpts', monsters: this.trainingMonsters, ff: this.trainingFriendlyFire });
        this.render();
      }, 'small'));
      if (party) {
        opts.appendChild(btn(this.trainingFriendlyFire ? 'Friendly fire: On' : 'Friendly fire: Off', () => {
          this.trainingFriendlyFire = !this.trainingFriendlyFire;
          if (net?.isHost) net.broadcast({ t: 'trainOpts', monsters: this.trainingMonsters, ff: this.trainingFriendlyFire });
          this.render();
        }, 'small'));
        // Team pick (Training Ground only) — existing team UI moved here.
        const me = net?.me();
        if (me) {
          const pick = h('div.team-pick');
          for (let t = 1; t <= 4; t++) {
            pick.appendChild(h('div.team-dot', {
              cls: me.team === t ? 'on' : '',
              style: { background: TEAM_COLORS[t - 1] },
              title: `Team ${t}`,
              onClick: () => { net.setTeam(t); sfx.play('ui'); this.render(); },
            }));
          }
          opts.appendChild(pick);
        }
      }
      col.appendChild(opts);
    } else if (training && party && !hostControls) {
      // Non-host can still pick their own team in training.
      const me = net?.me();
      if (me) {
        const pick = h('div.team-pick.mt');
        for (let t = 1; t <= 4; t++) {
          pick.appendChild(h('div.team-dot', {
            cls: me.team === t ? 'on' : '',
            style: { background: TEAM_COLORS[t - 1] },
            title: `Team ${t}`,
            onClick: () => { net.setTeam(t); sfx.play('ui'); this.render(); },
          }));
        }
        col.appendChild(pick);
      }
    }
    return col;
  }

  renderDeployBottom(party, net, training) {
    const row = h('div.deploy-bottom');
    const itemInfo = h('div.deploy-box.item-info', { id: 'deploy-item-info' });
    this.fillItemInfo(itemInfo);
    row.appendChild(itemInfo);

    row.appendChild(btn(
      this.isFreeLoadoutSelected() ? 'Use Custom Loadout' : 'Free Loadout',
      () => this.takeFreeKit(),
      'big',
    ));

    const other = h('div.deploy-box', { id: 'deploy-other-info' });
    this.fillOtherInfo(other);
    row.appendChild(other);

    const deployBtn = (() => {
      if (!party) {
        return btn('Deploy', () => this.guardDeploy(() => {
          this.setBiome(this.biome);
          app.soloRaid(this.biome, {
            training: training,
            trainingMonsters: this.trainingMonsters,
            tier: this.raidTier,
            mutators: this.raidMutators,
          });
        }), 'primary big deploy-go');
      }
      const me = net?.me();
      const readyToggle = btn(me?.ready ? 'Not ready' : 'Ready', () => {
        net.setReady(!me.ready);
        this.render();
      }, me?.ready ? 'big' : 'primary big');
      if (net?.isHost) {
        const wrap = h('div.deploy-go-wrap');
        wrap.appendChild(readyToggle);
        wrap.appendChild(btn('Deploy', () => {
          if (!net.allReady?.()) { toast('Everyone must ready up before deploying'); return; }
          this.guardDeploy(() => this.startPartyRaid());
        }, 'primary big deploy-go'));
        return wrap;
      }
      return readyToggle;
    })();
    row.appendChild(deployBtn);
    return row;
  }

  fillItemInfo(el) {
    clear(el);
    el.appendChild(h('div.tiny.muted', 'Item info'));
    let item = null;
    if (this.hoveredUid) {
      item = this.d.stash.find((i) => i.uid === this.hoveredUid) || this.inv.find(this.hoveredUid)?.item;
    }
    if (!item) {
      const sel = this.findSelected();
      item = sel?.item;
    }
    const body = h('div.item-info-body');
    fillItemBody(body, item, { maxStats: 6, empty: '—' });
    el.appendChild(body);
  }

  fillOtherInfo(el) {
    clear(el);
    el.appendChild(h('div.tiny.muted', 'Other info'));
    const map = DEPLOY_MAPS.find((m) => m.id === this.biome) || BIOMES[this.biome];
    const weight = this.inv.totalWeight();
    const cap = this.inv.weightCap();
    el.appendChild(h('div.small', map?.name || this.biome));
    if (this.biome !== 'training') {
      const mods = resolveRaidMods({ tier: this.raidTier, mutators: this.raidMutators, seed: 1, training: false });
      el.appendChild(h('div.small', { cls: mods.active ? 'gold' : 'muted' }, formatRaidModsLabel(mods)));
    }
    el.appendChild(h('div.small', `${weight.toFixed(1)} / ${cap} kg`));
  }

  refreshDeployInfo() {
    const itemEl = this.root?.querySelector('#deploy-item-info');
    const otherEl = this.root?.querySelector('#deploy-other-info');
    if (itemEl) this.fillItemInfo(itemEl);
    if (otherEl) this.fillOtherInfo(otherEl);
  }

  guardDeploy(fn) {
    // Free Kit is issued at raid load-in — treat as armed for deploy checks.
    if (this.isFreeLoadoutSelected()) {
      fn();
      return;
    }
    // Equipped slots only — same check for Training Ground and real maps (bag weapons do not count).
    if (!this.inv.hasEquippedWeapon()) {
      modal('No weapons equipped', [h('p', 'You are about to go down there with nothing. Take the Free Loadout, or go back and equip something.')], [['Go back'], ['Take Free Loadout', () => { this.applyFreeKit({ confirm: false }); }, 'primary'], ['Deploy anyway', fn, 'danger']]);
      return;
    }
    fn();
  }

  _clearNetHandlers() {
    for (const u of this._netUnsubs) try { u(); } catch (_) { /* ignore */ }
    this._netUnsubs = [];
  }

  bindNet(net) {
    this._clearNetHandlers();
    this._netUnsubs.push(net.on('roster', () => {
      if (net.isHost) {
        this.syncOpenRoomListing();
        this.broadcastRaidOpts();
      }
      if (!this.partyStarted) this.render();
    }));
    this._netUnsubs.push(net.on('lobby', () => {
      this.partyStarted = false;
      net.locked = false;
      this.tab = 'lobby';
      this.preRaid = false;
      if (net.isHost) this.syncOpenRoomListing();
      this.render();
    }));
    this._netUnsubs.push(net.on('becameHost', () => {
      // Unexpected claim / migration — inherit Private default; host must opt into Public.
      if (this.roomPublic == null) this.roomPublic = defaultRoomPublic();
      this.syncOpenRoomListing();
    }));
    this._netUnsubs.push(net.on('hostHandOff', (m) => {
      if (this.partyStarted) return;
      // Old host follows transferHostAndBecomeClient — ignore broadcast echo if any.
      if (net.isHost || net._handingOff) return;
      const name = save.data.name;
      const level = save.data.level;
      const follow = m?.deliberate
        ? net.followDeliberateHandOff(m, { name, level })
        : net.beginHostClaimRace({ name, code: m.code || net.code, roster: m.roster });
      follow.then((res) => {
        this.bindNet(liveNet);
        liveNet.setLevel?.(level);
        this.tab = 'lobby';
        this.partyStatus = '';
        if (res.becameHost) {
          this.roomPublic = defaultRoomPublic();
          this.syncOpenRoomListing();
        } else {
          // Guests do not publish; stop any leftover heartbeat from a prior host role.
          getOpenRoomsDirectory()?.stopPublishing?.().catch?.(() => {});
        }
        this.render();
        toast(res.becameHost ? 'You are now the host' : 'Host migrated');
      }).catch(() => {
        toast('Host migration failed — left the party');
        this.leaveParty();
        this.goLobby();
      });
    }));
    this._netUnsubs.push(net.on('biome', (m) => {
      // Guests mirror host selection in-session only; do not overwrite their saved map.
      this.setBiome(m.biome, { persist: !!net.isHost });
      if (!this.partyStarted) this.render();
    }));
    this._netUnsubs.push(net.on('raidOpts', (m) => {
      if (net.isHost) return;
      this.raidTier = tierById(m?.tier).id;
      this.raidMutators = Array.isArray(m?.mutators) ? [...m.mutators] : [];
      if (!this.partyStarted) this.render();
    }));
    this._netUnsubs.push(net.on('trainOpts', (m) => {
      this.trainingMonsters = !!m.monsters;
      this.trainingFriendlyFire = !!m.ff;
      if (!this.partyStarted) this.render();
    }));
    this._netUnsubs.push(net.on('left', (m) => { toast(`${m.name || 'A crawler'} left`); }));
    this._netUnsubs.push(net.on('chat', () => { if (!this.partyStarted && this.tab === 'lobby' && !this.preRaid) this.render(); }));
    this._netUnsubs.push(net.on('kicked', (m) => {
      toast(m?.reason || 'Removed from the party by the host.');
      this.leaveParty();
      this.goLobby();
    }));
    this._netUnsubs.push(net.on('start', (m) => {
      if (this.partyStarted || net.isHost) return;
      this.partyStarted = true;
      net.resetReadyFlags?.();
      const training = m.biome === 'training';
      app.startRaid({
        biome: BIOMES[m.biome],
        seed: m.seed,
        hasBoss: training ? false : m.hasBoss,
        tier: training ? 'standard' : (m.tier || 'standard'),
        mutators: training ? [] : (Array.isArray(m.mutators) ? m.mutators : []),
        net,
        roster: m.roster,
        myId: net.myId,
        genOverrides: m.genOverrides || null,
        presetRooms: m.presetRooms || [],
        training,
        trainingMonsters: !!m.trainingMonsters,
        trainingFriendlyFire: !!m.trainingFriendlyFire,
        trainingSnapshot: training ? JSON.stringify(save.data.loadout) : null,
      });
    }));
    this._netUnsubs.push(net.on('hostLost', () => {
      if (this.partyStarted) return;
      toast('Lost connection to host');
      this.leaveParty();
      this.goLobby();
    }));
    this._netUnsubs.push(net.on('error', (e) => console.warn('net error', e)));
  }

  hostParty() {
    this.setJoinOpen(false);
    this.partyStatus = 'Creating room...';
    this.partyStarted = false;
    this.roomPublic = defaultRoomPublic();
    this.tab = 'lobby';
    this.render();
    const net = createNet();
    this.bindNet(net);
    net.host(save.data.name, save.data.level).then(() => {
      this.partyStatus = '';
      this.syncOpenRoomListing();
      this.render();
    }).catch((err) => {
      this.partyStatus = `Could not connect: ${err?.message || err}`;
      clearNet();
      this._clearNetHandlers();
      this.render();
    });
  }

  joinParty() {
    const code = this.joinCode.trim();
    if (code.length < 4) { toast('Enter a room code'); return; }
    this.setJoinOpen(false);
    this.partyStatus = `Joining ${code.toUpperCase()}...`;
    this.partyStarted = false;
    this.tab = 'lobby';
    this.render();
    const net = createNet();
    this.bindNet(net);
    net.join(code, save.data.name, { level: save.data.level }).then(() => {
      this.partyStatus = '';
      this.joinCode = '';
      this.render();
    }).catch((err) => {
      this.partyStatus = `Could not connect: ${err?.message || err}`;
      clearNet();
      this._clearNetHandlers();
      this.render();
    });
  }

  leaveParty() {
    this._clearNetHandlers();
    // Drop public listing before tearing down the party peer.
    if (OPEN_ROOMS_ENABLED) {
      const dir = getOpenRoomsDirectory();
      dir?.stopPublishing?.().catch?.(() => {});
      teardownOpenRoomsDirectory();
    }
    if (liveNet) liveNet.leave({ announce: true });
    clearNet();
    this.partyStatus = '';
    this.partyStarted = false;
    this.chatDraft = '';
    this.roomPublic = defaultRoomPublic();
    // Restore Host/Join entry UI on next lobby render.
    this.setJoinOpen(false);
  }

  startPartyRaid() {
    const net = liveNet;
    if (!net?.isHost || this.partyStarted) return;
    if (!net.allReady?.()) {
      toast('Everyone must ready up before deploying');
      return;
    }
    this.setBiome(this.biome);
    this.partyStarted = true;
    net.locked = true;
    this.syncOpenRoomListing();
    net.resetReadyFlags?.();
    const training = this.biome === 'training';
    const seed = randomSeed();
    const setup = normalizeRaidSetup({
      tier: this.raidTier,
      mutators: this.raidMutators,
      seed,
      training,
    });
    const mods = resolveRaidMods(setup);
    const hasBoss = training ? false : Math.random() < bossChanceWithTier(baseBossChance(this.biome), mods);
    let roster = net.roster.map((r) => ({
      id: r.id, name: r.name, team: r.team, index: r.index, joinSeq: r.joinSeq,
    }));
    if (!training) roster = roster.map((r) => ({ ...r, team: 1 }));
    const genOverrides = getGenOverrides();
    const presetRooms = getPresetRoomList();
    net.broadcast({
      t: 'start',
      seed,
      biome: this.biome,
      hasBoss,
      tier: setup.tier,
      mutators: setup.mutators,
      roster,
      genOverrides,
      presetRooms,
      trainingMonsters: this.trainingMonsters,
      trainingFriendlyFire: this.trainingFriendlyFire,
    });
    app.startRaid({
      biome: BIOMES[this.biome],
      seed,
      hasBoss,
      tier: setup.tier,
      mutators: setup.mutators,
      net,
      roster,
      myId: net.myId,
      genOverrides,
      presetRooms,
      training,
      trainingMonsters: this.trainingMonsters,
      trainingFriendlyFire: this.trainingFriendlyFire,
      trainingSnapshot: training ? JSON.stringify(save.data.loadout) : null,
    });
  }
}
