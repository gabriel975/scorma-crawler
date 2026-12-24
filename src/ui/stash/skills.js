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
export function applySkills(proto) {
  Object.assign(proto, {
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
  },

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
  },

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
  },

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
  },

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
  });
}
