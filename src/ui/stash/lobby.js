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
  BIOMES, DEPLOY_MAPS, resolveDeployMapId, isDeployMapUnlocked,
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
import { buildDeepDiveRaidSetup } from '../../data/deepDive.js';
import { isDeepDiveUnlocked, deepChainRewardMul } from '../../data/deepDive.js';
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
import { onLobbyRender, onHideoutSnap, onHideoutPos } from '../hideout/hideoutBridge.js';

/** @param {object} proto */
export function applyLobby(proto) {
  Object.assign(proto, {
  renderLobby(body) {
    body.classList.add('lobby-body');
    body.style.gridTemplateColumns = '1fr';
    const net = liveNet?.connected ? liveNet : null;
    const root = h('div.lobby-root');

    // Walkable hideout renders in Phaser behind this layer (see hideoutBridge).
    root.appendChild(h('div.lobby-hideout-viewport'));

    const topStack = h('div.lobby-top-stack');
    const topActions = h('div.lobby-top-actions');
    topActions.appendChild(btn('Hideout', () => {
      sfx.play('ui');
      this.hideoutPanelOpen = !this.hideoutPanelOpen;
      this.render();
    }, 'small ghost'));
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
    topStack.appendChild(h('div.lobby-quests',
      h('h3', 'Daily Quests'),
      this.renderDailyButtons(),
    ));
    topStack.appendChild(topActions);
    root.appendChild(topStack);

    const bottom = h('div.lobby-bottom', { cls: net ? '' : 'solo' });
    if (net) bottom.appendChild(this.renderLobbyChat(net));
    bottom.appendChild(this.renderLobbyActions(net));
    root.appendChild(bottom);
    if (this.hideoutPanelOpen) root.appendChild(this.renderHideoutPanel());
    body.appendChild(root);
    onLobbyRender(this);
  },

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
    // Figures float on the lobby backdrop — no empty flank pedestals / stage frame.
    stage.appendChild(row);
    return stage;
  },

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
      src: playerPortrait(p.isLocal || p.id === net?.myId
        ? null
        : {
          cos: p.cos,
          ih: p.ih, iv: p.iv, ib: p.ib,
          dh: p.dh, dv: p.dv, db: p.db,
        }),
      alt: '',
      width: highlight ? 96 : 72,
      height: highlight ? 96 : 72,
      draggable: false,
    });
    fig.appendChild(h('div.lobby-sprite-wrap', { cls: highlight ? 'big' : '' }, sprite));
    const lv = p.level != null ? p.level : (p.isLocal ? this.d.level : 1);
    fig.appendChild(h('div.lobby-figure-name', `${p.name || 'Crawler'} · Lv ${lv}`));
    if (net) {
      fig.appendChild(h('div.lobby-figure-ready', { cls: ready ? 'on' : '' }, ready ? '✓ Ready' : 'Not Ready'));
    }
    return fig;
  },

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
  },

  sendLobbyChat() {
    const net = liveNet;
    if (!net?.connected) return;
    const text = this.chatDraft;
    this.chatDraft = '';
    net.sendChat(text);
    this.render();
  },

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
      const ddUnlocked = this.biome !== 'training' && isDeepDiveUnlocked(this.d.raidTiers, this.biome);
      const bestDeep = this.d.bestDeepDepth?.[this.biome];
      const ddRow = h('div.deep-dive-toggle.mt', { cls: ddUnlocked ? '' : 'locked' });
      const ddCheck = h('input', {
        type: 'checkbox',
        checked: !!this.deepDiveMode,
        disabled: !ddUnlocked,
        onChange: (e) => {
          if (!ddUnlocked) return;
          this.deepDiveMode = !!e.target.checked;
          if (this.deepDiveMode) {
            this.raidTier = 'nightmare';
            this.raidMutators = [];
          }
          sfx.play('ui');
          this.broadcastRaidOpts();
          draw();
        },
      });
      ddRow.append(
        ddCheck,
        h('span', ' Deep Dive'),
        h('div.tiny.muted', ddUnlocked
          ? `Nightmare chain — extract or descend at exits (max depth 5, up to ${deepChainRewardMul(5).toFixed(1)}× haul).`
          : 'Clear Nightmare on this map to unlock Deep Dive.'),
        bestDeep ? h('div.tiny.gold', `Best depth: ${bestDeep}`) : null,
      );
      box.appendChild(ddRow);

      const preview = resolveRaidMods({ tier: this.raidTier, mutators: this.raidMutators, seed: 1, training: false });
      box.appendChild(h('div.small.mt.raid-mods-summary',
        h('b', formatRaidModsLabel(preview)),
        h('span.muted', ` · Enemy HP ${Math.round(preview.hp * 100)}% · DMG ${Math.round(preview.dmg * 100)}% · Elites ×${preview.eliteMul}${curTier.forcedMutators ? ' · 1 random mutator forced if none picked' : ''}`),
      ));
    };
    draw();
    return box;
  },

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
        // Never auto-select Free Kit — keep the player's own loadout.
        this.render();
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
  },

  renderMapSelect(body) {
    body.classList.add('map-select-body');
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
      const locked = m.id === 'observatory' && !isDeployMapUnlocked(m.id, this.d?.raidTiers, { debug: DEBUG });
      cards.appendChild(h('div.biome', {
        cls: [this.biome === m.id ? 'active' : '', locked ? 'locked' : ''].filter(Boolean).join(' '),
        onClick: () => {
          if (net && !net.isHost) return;
          if (locked) {
            toast('Clear Catacombs Standard to unlock the Shattered Observatory (or use ?debug=1)');
            // Still allow in DEBUG / testing paths via setBiome unlocked set.
            if (!DEBUG) return;
          }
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
      }, h('div.bn', locked ? `${m.name} (Locked)` : m.name), h('div.bd', locked ? 'Unlock by clearing Catacombs Standard.' : m.blurb)));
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
  },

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
  },

  onPreRaidSelectFreeKit() {
    this.applyFreeKit({ confirm: false });
  },

  onPreRaidReadyWithFreeKit(party, net) {
    this.applyFreeKit({ confirm: false, onDone: () => this.onPreRaidReady(party, net) });
  },

  onPreRaidReady(party, net) {
    this.guardDeploy(() => {
      this.setBiome(this.biome);
      if (!party) {
        app.soloRaid(this.biome, {
          training: this.biome === 'training',
          trainingMonsters: this.trainingMonsters,
          tier: this.raidTier,
          mutators: this.raidMutators,
          deepDive: this.deepDiveMode,
        });
        return;
      }
      net.setReady(true);
      this.preRaid = false;
      this.tab = 'lobby';
      this.render();
    });
  },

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
        ...this.itemContextHandlers(it, 'stash'),
        onClick: () => { this.selected = { uid: it.uid, where: 'stash' }; this.render(); },
      });
      slot.onmouseenter = () => { this.hoveredUid = it.uid; this.refreshDeployInfo(); };
      slot.onmouseleave = () => { if (this.hoveredUid === it.uid) { this.hoveredUid = null; this.refreshDeployInfo(); } };
      grid.appendChild(slot);
    }
    col.appendChild(grid);
    return col;
  },

  renderDeployInvCol() {
    const inv = this.inv;
    const col = h('div.deploy-col', { 'data-scroll': 'pre-inv' });
    col.appendChild(h('h3', 'Inventory'));
    const sel = this.findSelected();
    const invInner = h('div');
    invInner.appendChild(this.renderLoadoutSections(inv, sel));
    const bag = h('div.grid');
    for (let i = 0; i < inv.slots(); i++) {
      const it = inv.bag[i];
      const el = itemSlot(it, {
        selected: sel && it && sel.item.uid === it.uid,
        ...(it ? this.itemContextHandlers(it, 'bag') : {}),
        onClick: () => {
          if (it) { this.selected = { uid: it.uid, where: 'loadout' }; this.render(); }
        },
      });
      if (it) {
        el.onmouseenter = () => { this.hoveredUid = it.uid; this.refreshDeployInfo(); };
        el.onmouseleave = () => { if (this.hoveredUid === it.uid) { this.hoveredUid = null; this.refreshDeployInfo(); } };
      }
      bag.appendChild(el);
    }
    invInner.appendChild(h('div.small.muted', { style: { marginTop: '8px' } }, 'Bag'));
    invInner.appendChild(bag);
    col.appendChild(invInner);
    const actions = h('div.actions.mt');
    if (sel && sel.where === 'stash') {
      const item = sel.item;
      for (const slot of this.equipTargets(item)) {
        actions.appendChild(btn(`Equip ${SLOT_NAMES[slot]}`, () => this.equipFromStash(item, slot), 'small primary'));
      }
      if (!['kit'].includes(ITEMS[item.id].type)) actions.appendChild(btn('Add to bag', () => this.stashToBag(item), 'small'));
    } else if (sel && (sel.where === 'bag' || EQUIP_SLOTS.includes(sel.where))) {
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
  },

  renderDeployMapsCol(party, net, training) {
    const col = h('div.deploy-col');
    col.appendChild(h('h3', 'Maps'));
    const hostControls = !party || net?.isHost;
    const cards = h('div.deploy-maps');
    for (const m of DEPLOY_MAPS) {
      const locked = m.id === 'observatory' && !isDeployMapUnlocked(m.id, this.d?.raidTiers, { debug: DEBUG });
      const card = h('div.biome', {
        cls: [this.biome === m.id ? 'active' : '', locked ? 'locked' : ''].filter(Boolean).join(' '),
        onClick: () => {
          if (party && !net?.isHost) return;
          if (locked && !DEBUG) {
            toast('Clear Catacombs Standard to unlock the Shattered Observatory');
            return;
          }
          this.setBiome(m.id);
          sfx.play('ui');
          if (party && net?.isHost) net.broadcast({ t: 'biome', biome: this.biome });
          this.render();
        },
      }, h('div.bn', locked ? `${m.name} (Locked)` : m.name), h('div.bd', locked ? 'Unlock by clearing Catacombs Standard.' : m.blurb));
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
  },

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
  },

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
  },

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
  },

  refreshDeployInfo() {
    const itemEl = this.root?.querySelector('#deploy-item-info');
    const otherEl = this.root?.querySelector('#deploy-other-info');
    if (itemEl) this.fillItemInfo(itemEl);
    if (otherEl) this.fillOtherInfo(otherEl);
  },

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
  },

  _clearNetHandlers() {
    for (const u of this._netUnsubs) try { u(); } catch (_) { /* ignore */ }
    this._netUnsubs = [];
  },

  bindNet(net) {
    this._clearNetHandlers();
    this._netUnsubs.push(net.on('roster', () => {
      if (net.isHost) {
        this.syncOpenRoomListing();
        this.broadcastRaidOpts();
        import('../hideout/hideoutBridge.js').then((m) => m.syncNetHideout(true)).catch(() => {});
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
    this._netUnsubs.push(net.on('hideoutSnap', (m) => onHideoutSnap(m)));
    this._netUnsubs.push(net.on('hideoutPos', (m, from) => onHideoutPos(from, m)));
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
        deepDive: training ? null : (m.deepDive || null),
      });
    }));
    this._netUnsubs.push(net.on('hostLost', () => {
      if (this.partyStarted) return;
      toast('Lost connection to host');
      this.leaveParty();
      this.goLobby();
    }));
    this._netUnsubs.push(net.on('error', (e) => console.warn('net error', e)));
  },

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
  },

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
  },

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
  },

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
    let seed = randomSeed();
    if (DEBUG) {
      const forced = parseInt(new URLSearchParams(location.search).get('seed') || '', 10);
      if (Number.isFinite(forced) && forced > 0) seed = forced;
    }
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
    let deepDive = null;
    let tier = setup.tier;
    let mutators = setup.mutators;
    if (!training && this.deepDiveMode) {
      const built = buildDeepDiveRaidSetup({
        biomeId: this.biome, depth: 1, seed, raidTiers: save.data.raidTiers,
      });
      tier = built.setup.tier;
      mutators = built.setup.mutators;
      deepDive = {
        active: true, depth: 1, chainRewardMul: built.chainRewardMul,
        baseSeed: seed, accKills: 0, accCredits: 0,
      };
    }
    net.broadcast({
      t: 'start',
      seed,
      biome: this.biome,
      hasBoss,
      tier,
      mutators,
      deepDive,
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
      tier,
      mutators,
      deepDive,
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
  });
}
