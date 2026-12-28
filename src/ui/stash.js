/**
 * Stash UI coordinator — thin shell that mounts the lobby/stash screen and
 * delegates tab/views to focused modules under ./stash/.
 */
import { save } from '../systems/save.js';
import { ensureSkillSave } from './skillTreeLogic.js';
import { LORE } from '../data/lore.js';
import { resolveDeployMapId } from '../data/biomes.js';
import {
  tierById, areMutatorsUnlocked, clampTierForBiome,
} from '../data/raidModifiers.js';
import { defaultRoomPublic } from '../net/directory.js';
import { ensureLoadoutPresets } from '../systems/loadoutPresets.js';
import { registerStashModule } from './dom.js';
import { applyCore } from './stash/core.js';
import { applyParty } from './stash/party.js';
import { applyLoadout } from './stash/loadout.js';
import { applyDetail } from './stash/detail.js';
import { applyArmorView } from './stash/armorView.js';
import { applyTrader } from './stash/trader.js';
import { applyCrafting } from './stash/crafting.js';
import { applySkills } from './stash/skills.js';
import { applyJournal } from './stash/journal.js';
import { applyQuests } from './stash/quests.js';
import { applyLobby } from './stash/lobby.js';
import { applyHideout } from './stash/hideout.js';
import { applyCosmetics } from './stash/cosmeticsTab.js';
import { stopHideout } from './hideout/hideoutBridge.js';
import { applyItemContextMenu } from './stash/itemContextMenu.js';

let screen = null;

registerStashModule({ getStashScreen: () => screen });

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
  stopHideout();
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
    ensureLoadoutPresets(this.d);
    this.sellPick = new Set();
    this.classPresetsOpen = true;
    this.stashOrder = ['auto', 'rarity', 'value', 'name', 'custom'].includes(this.d.stashOrder) ? this.d.stashOrder : 'auto';
    // Preserve last selected map, difficulty, and mutators across raid → lobby remounts (and page reloads).
    this.biome = resolveDeployMapId(this.d.selectedMap);
    this.raidTier = clampTierForBiome(this.d.raidTiers, this.biome, this.d.selectedTier || 'standard');
    this.raidMutators = areMutatorsUnlocked(this.d.raidTiers, this.biome, this.raidTier) && Array.isArray(this.d.selectedMutators)
      ? this.d.selectedMutators.slice(0, tierById(this.raidTier).mutatorsMax)
      : [];
    this.deepDiveMode = false;
    this.joinCode = '';
    this.joinOpen = false;
    this.profileOpen = false;
    this.mapSelectOpen = false;
    this.preRaid = false;
    this.peerMenu = null; // { id, x, y } host context menu on teammate
    this.itemMenu = null; // { uid, where, x, y } item right-click / long-press menu
    this._sellLock = false;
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
    this.hideoutPanelOpen = false;
    this.hideoutSubTab = 'upgrades';
    this.decorateMode = false;
    this.cosmeticsSlot = 'outfit';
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

  unmount() {
    window.removeEventListener('keydown', this._onKey);
    if (this.root) this.root.remove();
    this.root = null;
    if (screen === this) screen = null;
  }
}

applyCore(StashScreen.prototype);
applyParty(StashScreen.prototype);
applyLoadout(StashScreen.prototype);
applyDetail(StashScreen.prototype);
applyArmorView(StashScreen.prototype);
applyTrader(StashScreen.prototype);
applyCrafting(StashScreen.prototype);
applySkills(StashScreen.prototype);
applyJournal(StashScreen.prototype);
applyQuests(StashScreen.prototype);
applyLobby(StashScreen.prototype);
applyHideout(StashScreen.prototype);
applyCosmetics(StashScreen.prototype);
applyItemContextMenu(StashScreen.prototype);

export { StashScreen };
