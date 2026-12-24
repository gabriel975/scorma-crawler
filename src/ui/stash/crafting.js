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
export function applyCrafting(proto) {
  Object.assign(proto, {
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
  });
}
