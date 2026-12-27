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
export function applyDetail(proto) {
  Object.assign(proto, {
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
      if (where === 'stash') {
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
      if (item.loaner) actions.appendChild(btn('Return loaner', () => { inv.removeUid(item.uid); this.d.stash = this.d.stash.filter((i) => i.uid !== item.uid); this.selected = null; this.normalize(); this.render(); }, 'small ghost'));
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
      if (item.qty > 1) {
        actions.appendChild(btn(`Sell 1 for ${unitPrice}`, () => this.confirmContextSell(item.uid, 1), 'small'));
        actions.appendChild(btn(`Sell all for ${unitPrice * item.qty}`, () => this.confirmSell([item.uid]), 'small'));
      } else {
        actions.appendChild(btn(`Sell for ${unitPrice}`, () => this.confirmSell([item.uid]), 'small'));
      }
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
  },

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
  },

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
  },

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
  },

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
  },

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
  },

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
  });
}
