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
export function applyQuests(proto) {
  Object.assign(proto, {
  renderQuestsTab(body) {
    body.classList.add('lobby-body');
    const d = this.d;

    const rewardText = (r = {}) => {
      const parts = [];
      if (r.xp) parts.push(`${r.xp} XP`);
      if (r.credits) parts.push(`${r.credits} cr`);
      if (typeof r.styleTokens === 'number' && r.styleTokens > 0) parts.push(`${r.styleTokens} ✦`);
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
      const extra = res.styleTokens ? ` + ${res.styleTokens} Style Tokens` : '';
      toast(`Claimed ${res.title}: ${rewardText(res.rewards)}${extra}`);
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
  },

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
  },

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
  });
}
