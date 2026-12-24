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
import {
  ensureLoadoutPresets, LOADOUT_PRESET_SLOTS, EQUIP_BEST_CLASSES, classLabel,
  ownedEquipBestClasses, saveLoadoutPreset, clearLoadoutPreset,
  equipBestForClass, applyLoadoutPreset, summarizeEquipResult,
} from '../../systems/loadoutPresets.js';
import { gemDeltaPreviewNode } from './gemDeltaUi.js';
import { armorSlotsFrom } from '../armorUi.js';

/** @param {object} proto */
export function applyArmorView(proto) {
  Object.assign(proto, {
  armorRepairMul() {
    const stats = computeStats(this.d, this.inv);
    return stats.repairCost != null ? stats.repairCost : 1;
  },

  armorRepairCost(item) {
    const d = itemDef(item);
    if (!d || d.type !== 'armor') return null;
    normalizeArmorInstance(item, d);
    return repairCostFor(item, d, this.armorRepairMul());
  },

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
  },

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
  },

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
  },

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
  },

  equippedArmorMap() {
    ensureArmorEquipSlots(this.inv.eq);
    return armorSlotsFrom(this.inv.eq);
  },

  pickArmorGem(armor, socketIndex) {
    const gems = this.d.stash.filter((i) => isGemItem(i));
    if (!gems.length) { toast('No gems in stash'); return; }
    const list = h('div.list.gem-socket-list');
    const previewBox = h('div.gem-socket-preview', h('div.tiny.muted', 'Hover a gem to preview stats'));
    const root = modal('Socket gem', [list, previewBox], [['Cancel']]);
    const equipped = this.equippedArmorMap();
    for (const g of gems) {
      const row = h('div.list-item', {
        onClick: () => {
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
        },
        onMouseenter: () => {
          const { node } = gemDeltaPreviewNode(armor, socketIndex, g.id, equipped);
          clear(previewBox);
          previewBox.appendChild(h('div.small', ITEMS[g.id]?.name || g.id));
          previewBox.appendChild(node);
        },
      }, h('img', { src: iconUrl(ITEMS[g.id].icon, 2) }), h('span.n', ITEMS[g.id].name));
      list.appendChild(row);
    }
  },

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
  },

  renderClassPresetsBar() {
    ensureLoadoutPresets(this.d);
    const bar = h('div.class-presets');
    const head = h('div.class-presets-head',
      h('span.class-presets-title', 'Class Presets'),
      btn(this.classPresetsOpen ? 'Hide' : 'Show', () => {
        this.classPresetsOpen = !this.classPresetsOpen;
        this.render();
      }, 'small ghost'));
    bar.appendChild(head);
    if (!this.classPresetsOpen) return bar;

    const bestRow = h('div.class-presets-row');
    bestRow.appendChild(h('span.tiny.muted', 'Equip Best'));
    const owned = new Set(ownedEquipBestClasses(this.d, this.inv));
    for (const cls of EQUIP_BEST_CLASSES) {
      const label = classLabel(cls).split(' / ')[0];
      const b = btn(label, () => this.equipBestClass(cls), 'small');
      if (!owned.has(cls) || this.isFreeLoadoutSelected()) b.disabled = true;
      b.title = owned.has(cls) ? `Equip best ${classLabel(cls)} armor from Stash` : 'No pieces owned';
      bestRow.appendChild(b);
    }
    bar.appendChild(bestRow);

    const presetRow = h('div.class-presets-slots');
    for (let i = 0; i < LOADOUT_PRESET_SLOTS; i++) {
      const preset = this.d.loadoutPresets[i];
      const has = ARMOR_SLOTS.some((s) => preset.armor?.[s]);
      const slot = h('div.class-preset-slot',
        h('div.class-preset-name', preset.name),
        h('div.class-preset-actions',
          btn('Equip', () => this.applyArmorPreset(i), 'small primary'),
          btn('Save', () => this.saveArmorPreset(i), 'small'),
          btn('✕', () => this.clearArmorPreset(i), 'small ghost'),
        ),
      );
      if (!has) slot.classList.add('empty');
      if (this.isFreeLoadoutSelected()) {
        slot.querySelectorAll('button').forEach((el) => { el.disabled = true; });
      }
      presetRow.appendChild(slot);
    }
    bar.appendChild(presetRow);
    return bar;
  },

  equipBestClass(classId) {
    if (this.isFreeLoadoutSelected()) {
      toast('Free Kit selected — gear is issued at raid load-in');
      return;
    }
    const res = equipBestForClass(this.d, this.inv, classId, { maxSlots: this.stashMaxSlots() });
    if (!res.ok) {
      sfx.play('deny');
      if (res.reason === 'stash_full') this.toastStashFull();
      else toast(summarizeEquipResult(res, classLabel(classId)));
      return;
    }
    sfx.play('craft');
    toast(summarizeEquipResult(res, classLabel(classId).split(' / ')[0]));
    this.normalize();
    this.persist();
    this.render();
  },

  saveArmorPreset(index) {
    if (this.isFreeLoadoutSelected()) {
      toast('Free Kit selected — gear is issued at raid load-in');
      return;
    }
    const current = this.d.loadoutPresets?.[index]?.name;
    const name = window.prompt('Preset name', current || `Preset ${index + 1}`);
    if (name == null) return;
    const res = saveLoadoutPreset(this.d, this.inv, index, name);
    if (!res.ok) { sfx.play('deny'); toast(res.error || 'Cannot save'); return; }
    sfx.play('ui');
    toast(`Saved “${res.preset.name}”`);
    save.commit();
    this.render();
  },

  clearArmorPreset(index) {
    clearLoadoutPreset(this.d, index);
    sfx.play('ui');
    save.commit();
    this.render();
  },

  applyArmorPreset(index) {
    if (this.isFreeLoadoutSelected()) {
      toast('Free Kit selected — gear is issued at raid load-in');
      return;
    }
    const res = applyLoadoutPreset(this.d, this.inv, index, { maxSlots: this.stashMaxSlots() });
    if (!res.ok) {
      sfx.play('deny');
      if (res.reason === 'stash_full') this.toastStashFull();
      else toast(summarizeEquipResult(res, res.preset?.name || 'Preset'));
      return;
    }
    sfx.play('craft');
    toast(summarizeEquipResult(res, res.preset?.name || 'Preset'));
    this.normalize();
    this.persist();
    this.render();
  },

  });
}
