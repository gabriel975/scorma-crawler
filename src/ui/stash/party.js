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
export function applyParty(proto) {
  Object.assign(proto, {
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
  },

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
  },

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
  },

  kickPeer(p) {
    const net = liveNet;
    if (!net?.isHost || !p || p.id === net.myId) return;
    modal('Kick from party?', [h('p', `Remove ${p.name || 'this player'} from the room?`)], [['Cancel'], ['Kick', () => {
      net.kick(p.id);
      this.peerMenu = null;
      toast(`Kicked ${p.name || 'player'}`);
      this.render();
    }, 'danger']]);
  },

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
  },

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
  },

  toggleRoomPublic() {
    if (!OPEN_ROOMS_ENABLED || !liveNet?.isHost) return;
    this.roomPublic = !this.roomPublic;
    this.syncOpenRoomListing();
    this.render();
  },

  openRoomPayload(net = liveNet) {
    if (!net?.connected || !net.code) return null;
    return {
      code: net.code,
      hostName: save.data.name || net.name || 'Crawler',
      map: this.biome || 'foundry',
      players: Math.max(1, net.roster?.length || 1),
      locked: !!(net.locked || this.partyStarted),
    };
  },

  syncOpenRoomListing() {
    if (!OPEN_ROOMS_ENABLED) return;
    const net = liveNet;
    if (!net?.isHost || !net.connected) return;
    const payload = this.openRoomPayload(net);
    if (!payload) return;
    syncPublicRoom(payload, { isPublic: !!this.roomPublic }).catch(() => { /* non-blocking */ });
  },

  _stopOpenRoomsBrowser() {
    if (this._openRoomsTimer) {
      clearInterval(this._openRoomsTimer);
      this._openRoomsTimer = null;
    }
  },

  setJoinOpen(open) {
    const next = !!open;
    if (this.joinOpen === next) return;
    this.joinOpen = next;
    if (next) this._ensureOpenRoomsBrowser();
    else this._stopOpenRoomsBrowser();
  },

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
  },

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
  },

  joinOpenRoom(code) {
    const clean = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
    if (clean.length < 4) { toast('Invalid room code'); return; }
    this.joinCode = clean;
    this.setJoinOpen(false);
    this.joinParty();
  },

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
  },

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
  },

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
  });
}
