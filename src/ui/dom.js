import { TIER_COLORS, TIER_NAMES } from '../config.js';
import { iconUrl } from '../gen/textures.js';
import { itemDef, itemName, gunStats, magicStats, ITEMS, itemWeight, itemValue } from '../data/items.js';
import { sfx } from '../systems/sfx.js';
import { save } from '../systems/save.js';
import {
  listAttachedIds, isAttachDragItem, shouldHighlightAttachTarget,
  setActiveDragItem, clearActiveDragItem, getActiveDragItem, findGemSocket,
} from '../systems/dragAttach.js';
import { isGemItem } from '../systems/sockets.js';
import { weaponAttachSlots, attachedAt, ensureWeaponArrays } from '../systems/modUi.js';
import { previewGemSocketDelta, formatDeltaList } from '../systems/gemDelta.js';

export const ui = () => document.getElementById('ui');

// Tiny hyperscript. h('div.cls#id', { attrs }, children...)
export function h(tag, attrs = {}, ...children) {
  if (typeof attrs !== 'object' || attrs === null || attrs instanceof Node || Array.isArray(attrs)) {
    children.unshift(attrs);
    attrs = {};
  }
  const [name, ...rest] = tag.split(/(?=[.#])/);
  const el = document.createElement(name || 'div');
  for (const r of rest) {
    if (r[0] === '.') el.classList.add(r.slice(1));
    else if (r[0] === '#') el.id = r.slice(1);
  }
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'cls') el.className += ' ' + v;
    else if (k in el && k !== 'list' && k !== 'form') {
      try { el[k] = v; } catch (e) { el.setAttribute(k, v); }
    } else el.setAttribute(k, v);
  }
  append(el, children);
  return el;
}

export function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export function clear(el) {
  while (el.firstChild) el.removeChild(el.firstChild);
  return el;
}

export function btn(label, onClick, cls = '') {
  return h('button.btn', { cls, onClick: (e) => {
    sfx.unlock();
    sfx.play('ui');
    // Blur so Tab does not steal focus for browser navigation after a click.
    try { e.currentTarget?.blur?.(); } catch (_) { /* ignore */ }
    onClick(e);
  } }, label);
}

export function credits(n) {
  return h('span.cr', h('img', { src: iconUrl('credit', 2), alt: 'credits' }), `${Math.round(n).toLocaleString()}`);
}

export function toast(text, cls = '') {
  const t = h('div.toast', { cls }, text);
  ui().appendChild(t);
  setTimeout(() => t.remove(), 2600);
}

export function tierColor(def) {
  return TIER_COLORS[def?.tier || 'common'];
}

let gemDeltaTipEl = null;

function clearGemDeltaTip() {
  gemDeltaTipEl?.remove();
  gemDeltaTipEl = null;
}

function clearAttachHighlights() {
  document.querySelectorAll('.slot.drop-attach-target').forEach((s) => s.classList.remove('drop-attach-target'));
  clearGemDeltaTip();
}

function refreshAttachHighlights(allowGems) {
  clearAttachHighlights();
  document.querySelectorAll('#ui .slot[data-item-id]').forEach((el) => {
    const slot = /** @type {HTMLElement} */ (el);
    const host = { id: slot.dataset.itemId, uid: slot.dataset.itemUid || undefined };
    if (shouldHighlightAttachTarget(host, { allowGems })) {
      slot.classList.add('drop-attach-target');
    }
  });
}

/**
 * Show live gem → armor socket delta while dragging a gem over an armor slot.
 * Resolves the host armor instance from the stash screen when available.
 */
function showGemDeltaTip(slotEl, hostItem, clientX, clientY) {
  const drag = getActiveDragItem();
  if (!drag || !isGemItem(drag) || !hostItem) {
    clearGemDeltaTip();
    return;
  }
  const sock = findGemSocket(hostItem);
  if (sock < 0) {
    clearGemDeltaTip();
    return;
  }
  let equipped = null;
  try {
    const { getStashScreen } = requireStash();
    const screen = getStashScreen?.();
    if (screen?.equippedArmorMap) equipped = screen.equippedArmorMap();
    else if (screen?.inv?.eq) {
      equipped = {
        helmet: screen.inv.eq.helmet || null,
        vest: screen.inv.eq.vest || null,
        boots: screen.inv.eq.boots || null,
      };
    }
    // Prefer live armor instance (sockets) from stash/equip over bare id host.
    if (screen) {
      const uid = hostItem.uid || slotEl?.dataset?.itemUid;
      if (uid) {
        const live = screen.inv?.find?.(uid)?.item
          || screen.d?.stash?.find((i) => i && i.uid === uid)
          || null;
        if (live) hostItem = live;
      }
    }
  } catch (_) { /* tip is best-effort */ }

  const preview = previewGemSocketDelta({
    armor: hostItem,
    socketIndex: sock,
    gemId: drag.id,
    equipped,
  });
  const lines = preview.lines?.length
    ? preview.lines
    : formatDeltaList(preview.deltas || {});
  clearGemDeltaTip();
  gemDeltaTipEl = h('div.tt.gem-delta-tip',
    h('div.tiny.muted', preview.replaced ? 'Swap gem' : 'Socket gem'),
    ...(lines.length
      ? lines.map((l) => h('div.gem-delta-line', { cls: l.sign }, l.text))
      : [h('div.gem-delta-line.flat', 'No stat change')]));
  ui().appendChild(gemDeltaTipEl);
  const w = gemDeltaTipEl.offsetWidth;
  const hgt = gemDeltaTipEl.offsetHeight;
  let x = clientX + 14;
  let y = clientY + 14;
  if (x + w > window.innerWidth - 8) x = clientX - w - 10;
  if (y + hgt > window.innerHeight - 8) y = clientY - hgt - 10;
  gemDeltaTipEl.style.left = `${Math.max(4, x)}px`;
  gemDeltaTipEl.style.top = `${Math.max(4, y)}px`;
}

function requireStash() {
  // Synchronous dynamic import isn't available; use a deferred module binding.
  return getStashModule();
}

let stashModule = null;
function getStashModule() {
  if (stashModule) return stashModule;
  // Populated by stash.js after load via registerStashModule.
  return stashModule || { getStashScreen: () => null };
}

/** Called by stash coordinator so drag tips can resolve live armor instances. */
export function registerStashModule(mod) {
  stashModule = mod;
}

// Item cell used in grids.
// opts: { selected, onClick, onContextMenu, size, label, dragPayload, onDropPayload, multiSelected, attachContext }
export function itemSlot(item, opts = {}) {
  const d = itemDef(item);
  const el = h('div.slot', {
    cls: (opts.big ? 'big ' : '')
      + (opts.selected ? 'selected ' : '')
      + (opts.multiSelected ? 'sell-picked ' : '')
      + (item ? '' : 'empty ')
      + (opts.locked ? 'locked' : ''),
    onClick: opts.onClick ? (e) => {
      // Suppress click that follows a long-press context menu open.
      if (el._scormaLongPress) {
        el._scormaLongPress = false;
        e?.preventDefault?.();
        e?.stopPropagation?.();
        return;
      }
      // Shift-click is handled by callers as quick-transfer; never let it bubble into other UI.
      if (e?.shiftKey) {
        e.preventDefault?.();
        e.stopPropagation?.();
      }
      opts.onClick(e);
    } : undefined,
  });
  if (item && d) {
    el.dataset.itemId = item.id;
    if (item.uid) el.dataset.itemUid = item.uid;
    el.appendChild(h('div.tier', { style: { background: tierColor(d) } }));
    const img = h('img', { src: iconUrl(d.icon, 3), alt: d.name, draggable: false });
    el.appendChild(img);
    if (item.qty > 1) el.appendChild(h('span.qty', String(item.qty)));
    if (item.loaner) el.appendChild(h('span.qty', { style: { left: '3px', right: 'auto', color: '#8d899c' } }, 'L'));
    if (d.type === 'blueprint') {
      const known = Array.isArray(save.data?.unlockedBlueprints)
        && save.data.unlockedBlueprints.includes(d.recipeId);
      el.appendChild(h('span.bp-badge', { cls: known ? 'known' : 'new' }, known ? 'Known' : 'New'));
    }
    if (d.type === 'armor') {
      const max = d.durabilityMax || 1;
      const cur = item.durability != null ? item.durability : max;
      const broken = cur <= 0;
      if (broken) el.classList.add('broken');
      const ratio = Math.max(0, Math.min(1, cur / max));
      el.appendChild(h('div.dur-bar', h('div.fill', { style: { width: `${Math.round(ratio * 100)}%` } })));
      const socks = Array.isArray(item.sockets) ? item.sockets : [];
      if (socks.length) {
        el.appendChild(h('div.sock-pips', socks.map((g) => h('i', { cls: g ? 'on' : '' }))));
      }
    }
    attachTooltip(el, item);
  }
  if (opts.label) el.appendChild(h('span.label', opts.label));
  // Desktop right-click + mobile long-press → same context handler.
  if (opts.onContextMenu && item && !opts.locked) {
    el.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      killTooltip();
      opts.onContextMenu(e);
    });
    const LP_MS = 480;
    const LP_MOVE = 12;
    let lpTimer = null;
    let lpStart = null;
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return;
      if (e.button != null && e.button !== 0) return;
      lpStart = { x: e.clientX, y: e.clientY };
      clearTimeout(lpTimer);
      lpTimer = setTimeout(() => {
        lpTimer = null;
        el._scormaLongPress = true;
        killTooltip();
        opts.onContextMenu({
          clientX: lpStart.x,
          clientY: lpStart.y,
          preventDefault() {},
          stopPropagation() {},
        });
      }, LP_MS);
    });
    el.addEventListener('pointermove', (e) => {
      if (!lpTimer || !lpStart) return;
      if (Math.abs(e.clientX - lpStart.x) > LP_MOVE || Math.abs(e.clientY - lpStart.y) > LP_MOVE) {
        clearTimeout(lpTimer);
        lpTimer = null;
      }
    });
    const clearLp = () => {
      clearTimeout(lpTimer);
      lpTimer = null;
      lpStart = null;
    };
    el.addEventListener('pointerup', clearLp);
    el.addEventListener('pointercancel', clearLp);
  }
  const allowGems = opts.attachContext !== 'raid';
  // HTML5 drag-and-drop (stash + raid inventory).
  if (opts.dragPayload && item && !opts.locked) {
    el.draggable = true;
    el.addEventListener('dragstart', (e) => {
      // Shift+click must not start a drag (avoids glitchy DnD + missed quick-transfer).
      if (e.shiftKey) {
        e.preventDefault();
        try { el.draggable = false; } catch (_) { /* ignore */ }
        requestAnimationFrame(() => { try { el.draggable = true; } catch (_) { /* ignore */ } });
        return;
      }
      e.dataTransfer.setData('application/x-scorma-item', JSON.stringify(opts.dragPayload));
      e.dataTransfer.effectAllowed = 'move';
      killTooltip();
      if (isAttachDragItem(item)) {
        setActiveDragItem(item);
        refreshAttachHighlights(allowGems);
      } else {
        clearActiveDragItem();
        clearAttachHighlights();
      }
    });
    el.addEventListener('dragend', () => {
      clearActiveDragItem();
      clearAttachHighlights();
      el.classList.remove('drag-over', 'drop-attach-target');
    });
  }
  if (opts.onDropPayload) {
    el.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      el.classList.add('drag-over');
      if (item && shouldHighlightAttachTarget(item, { allowGems })) {
        el.classList.add('drop-attach-target');
        if (allowGems && isGemItem(getActiveDragItem()) && itemDef(item)?.type === 'armor') {
          showGemDeltaTip(el, item, e.clientX, e.clientY);
        }
      }
    });
    el.addEventListener('dragleave', () => {
      el.classList.remove('drag-over');
      if (!shouldHighlightAttachTarget(item, { allowGems })) {
        el.classList.remove('drop-attach-target');
      }
      clearGemDeltaTip();
    });
    el.addEventListener('drop', (e) => {
      e.preventDefault();
      e.stopPropagation();
      el.classList.remove('drag-over', 'drop-attach-target');
      clearActiveDragItem();
      clearAttachHighlights();
      let payload = null;
      try { payload = JSON.parse(e.dataTransfer.getData('application/x-scorma-item') || 'null'); } catch (_) { payload = null; }
      if (payload) opts.onDropPayload(payload, e);
    });
  }
  return el;
}

/** Drop zone that accepts scorma item payloads (e.g. drop to floor). */
export function itemDropZone(label, onDropPayload) {
  const el = h('div.drop-zone', label);
  el.addEventListener('dragover', (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    el.classList.add('drag-over');
  });
  el.addEventListener('dragleave', () => el.classList.remove('drag-over'));
  el.addEventListener('drop', (e) => {
    e.preventDefault();
    el.classList.remove('drag-over');
    let payload = null;
    try { payload = JSON.parse(e.dataTransfer.getData('application/x-scorma-item') || 'null'); } catch (_) { payload = null; }
    if (payload) onDropPayload(payload, e);
  });
  return el;
}

let tooltipEl = null;
export function attachTooltip(el, item) {
  el.addEventListener('mouseenter', (e) => {
    tooltipEl?.remove();
    tooltipEl = h('div.tt', itemSummary(item));
    ui().appendChild(tooltipEl);
    positionTooltip(e);
  });
  el.addEventListener('mousemove', positionTooltip);
  el.addEventListener('mouseleave', () => {
    tooltipEl?.remove();
    tooltipEl = null;
  });
}
function positionTooltip(e) {
  if (!tooltipEl) return;
  const w = tooltipEl.offsetWidth;
  const hgt = tooltipEl.offsetHeight;
  let x = e.clientX + 14;
  let y = e.clientY + 14;
  if (x + w > window.innerWidth - 8) x = e.clientX - w - 10;
  if (y + hgt > window.innerHeight - 8) y = e.clientY - hgt - 10;
  x = Math.max(8, Math.min(x, Math.max(8, window.innerWidth - w - 8)));
  y = Math.max(8, Math.min(y, Math.max(8, window.innerHeight - hgt - 8)));
  tooltipEl.style.left = x + 'px';
  tooltipEl.style.top = y + 'px';
}
export function killTooltip() {
  tooltipEl?.remove();
  tooltipEl = null;
}

/** One label/value row — CSS grid keeps them on the same line in every panel. */
export function statRow(label, value, valueCls = '') {
  return h('div.stat', h('span.stat-k', label), h('b.stat-v', { cls: valueCls || undefined }, value));
}

/**
 * Fill a fixed Item-info / detail body: name, type, optional desc, then aligned stats.
 * opts: { tierPrefix, loaner, desc, maxStats, empty }
 */
function blueprintStatusLabel(d) {
  if (!d || d.type !== 'blueprint') return null;
  const known = Array.isArray(save.data?.unlockedBlueprints)
    && save.data.unlockedBlueprints.includes(d.recipeId);
  return known ? 'Already Learned' : 'New Blueprint';
}

export function fillItemBody(el, item, opts = {}) {
  clear(el);
  if (!item) {
    el.appendChild(h('div.muted.small', opts.empty || '—'));
    return;
  }
  const d = itemDef(item);
  const tier = opts.tierPrefix ? `${TIER_NAMES[d.tier] || ''} ` : '';
  const loaner = opts.loaner && item.loaner ? ' · loaner' : '';
  el.appendChild(h('div.name', { style: { color: tierColor(d) } }, itemName(item)));
  el.appendChild(h('div.type', `${tier}${typeName(d)}${loaner}`.trim()));
  if (d.type === 'blueprint') {
    const out = ITEMS[d.unlocks];
    if (out) el.appendChild(h('div.small', { style: { color: tierColor(out) } }, `Unlocks: ${out.name}`));
    const status = blueprintStatusLabel(d);
    if (status) {
      el.appendChild(h('div.bp-status', { cls: status.startsWith('Already') ? 'known' : 'new' }, status));
    }
  }
  if (opts.desc && d.desc) el.appendChild(h('div.desc', d.desc));
  const stats = h('div.item-stats');
  // Attachment names live in renderAttachmentDetails / tooltip icons — not inline stats.
  let lines = statLines(item, { includeAttachments: false });
  if (opts.maxStats != null) lines = lines.slice(0, opts.maxStats);
  for (const [k, v] of lines) stats.appendChild(statRow(k, v));
  el.appendChild(stats);
}

/** Compact icon-only row of attached upgrades for hover tooltips (no names/text). */
export function attachmentIconRow(item) {
  const ids = listAttachedIds(item);
  if (!ids.length) return null;
  return h('div.tt-attach-icons', ids.map((id) => {
    const ad = ITEMS[id];
    if (!ad) return null;
    return h('img', { src: iconUrl(ad.icon, 2), alt: '', title: ad.name });
  }).filter(Boolean));
}

/**
 * Named attachment rows for the side inspector (name + short desc/stats).
 * @returns {{ id: string, name: string, slot: string, detail: string }[]}
 */
export function attachmentDetailEntries(item) {
  if (!item) return [];
  const d = itemDef(item);
  if (!d) return [];
  const out = [];
  const pushId = (slot, id) => {
    if (!id) return;
    const ad = ITEMS[id];
    if (!ad) return;
    let detail = ad.desc || '';
    if (!detail && ad.eff) {
      detail = Object.entries(ad.eff)
        .map(([k, v]) => `${k} ${(v > 0 ? '+' : '')}${Math.abs(v) < 1 && v !== 0 ? `${Math.round(v * 100)}%` : v}`)
        .join(' · ');
    }
    if (!detail && ad.stats) {
      detail = Object.entries(ad.stats)
        .map(([k, v]) => `${k} ${(v > 0 ? '+' : '')}${Math.abs(v) < 1 && v !== 0 ? `${Math.round(v * 100)}%` : v}`)
        .join(' · ');
    }
    out.push({ id, name: ad.name || id, slot: slot || '', detail });
  };
  if (d.type === 'gun' || d.type === 'magic' || d.type === 'drone' || d.type === 'drone_module' || d.type === 'tool') {
    ensureWeaponArrays(item);
    const slots = weaponAttachSlots(item);
    slots.forEach((meta, i) => {
      const mid = attachedAt(item, i);
      pushId(meta.label || meta.slot || 'slot', mid);
    });
    if (d.type === 'drone') {
      (item.modules || []).forEach((mid, mi) => {
        const pair = item.moduleAtts?.[mi] || [];
        pair.forEach((cid, ci) => pushId(`Chip ${mi + 1}.${ci + 1}`, cid));
      });
    }
  } else if (d.type === 'armor') {
    (item.sockets || []).forEach((gid, i) => pushId(`Socket ${i + 1}`, gid));
  }
  return out;
}

/** DOM block listing attached upgrades with names/details for the side panel. */
export function renderAttachmentDetails(item) {
  const entries = attachmentDetailEntries(item);
  if (!entries.length) return null;
  const wrap = h('div.attach-details');
  wrap.appendChild(h('div.small.muted', 'Attached'));
  for (const e of entries) {
    const row = h('div.attach-detail-row');
    const ad = ITEMS[e.id];
    if (ad) row.appendChild(h('img', { src: iconUrl(ad.icon, 2), alt: '' }));
    const text = h('div.attach-detail-text');
    text.appendChild(h('div.small', e.slot ? `${e.slot}: ${e.name}` : e.name));
    if (e.detail) text.appendChild(h('div.tiny.muted', e.detail));
    row.appendChild(text);
    wrap.appendChild(row);
  }
  return wrap;
}

export function itemSummary(item) {
  const d = itemDef(item);
  const lines = [h('div.name', { style: { color: tierColor(d) } }, itemName(item)), h('div.type', `${TIER_NAMES[d.tier] || ''} ${typeName(d)}`)];
  if (d.type === 'blueprint') {
    const out = ITEMS[d.unlocks];
    if (out) lines.push(h('div.small', { style: { color: tierColor(out) } }, `Unlocks: ${out.name}`));
    const status = blueprintStatusLabel(d);
    if (status) lines.push(h('div.bp-status', { cls: status.startsWith('Already') ? 'known' : 'new' }, status));
  }
  // Hover tooltip: base stats only — attachment names/text stay out of the tooltip.
  for (const s of statLines(item, { includeAttachments: false })) lines.push(statRow(s[0], s[1]));
  const icons = attachmentIconRow(item);
  if (icons) lines.push(icons);
  if (d.desc) lines.push(h('div.muted.small', { style: { marginTop: '4px' } }, d.desc));
  return lines;
}

export function typeName(d) {
  return {
    gun: `${d.gunType} (tech)`, magic: 'magic weapon', melee: 'melee tool', tool: 'tool', kit: 'loadout',
    armor: 'armor', gem: 'gemstone', consumable: 'quick-use', material: 'material', ammo: 'ammo', key: 'key',
    blueprint: 'blueprint',
    mod: 'weapon upgrade', rune: 'rune', lore: 'journal page', drone: 'drone',
    drone_module: 'drone module', drone_mod: 'drone module',
    drone_attach: 'drone attachment', drone_att: 'drone attachment',
    drone_mod_attach: 'module attachment', drone_matt: 'module attachment',
  }[d.type] || d.type;
}

function tierLabelFromIndex(idx) {
  const order = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'special'];
  const key = order[idx - 1];
  return (key && TIER_NAMES[key]) || TIER_NAMES.special || 'Special';
}

export function statLines(item, opts = {}) {
  const includeAttachments = opts.includeAttachments !== false;
  const d = itemDef(item);
  const out = [];
  const w = itemWeight(item);
  if (d.type === 'gun') {
    const s = gunStats(item);
    out.push(['Damage', `${s.dmg}${s.pellets > 1 ? ' x' + s.pellets : ''}${s.explosive ? ' +' + s.explosive + ' blast' : ''}`]);
    out.push(['Fire rate', `${s.rof.toFixed(1)}/s`]);
    out.push(['Magazine', `${s.mag} (${s.ammo})`]);
    out.push(['Reload', `${s.reload.toFixed(2)}s`]);
    out.push(['Range', `${Math.round(s.range)}`]);
    out.push(['Spread', `${s.spread.toFixed(1)}°`]);
    if (s.ap) out.push(['Armor pierce', `${Math.round(s.ap * 100)}%`]);
    out.push(['Noise', noiseWord(s.noise)]);
  } else if (d.type === 'magic') {
    const s = magicStats(item);
    out.push(['Element', d.element]);
    out.push(['Damage', `${Math.round(s.dmg)}`]);
    out.push(['Mana', `${Math.round(s.mana)}`]);
    out.push(['Cast', `${s.cast.toFixed(2)}s`]);
    out.push(['Cooldown', `${s.cooldown.toFixed(2)}s`]);
    out.push(['Range', `${Math.round(s.range)}`]);
    out.push(['Noise', noiseWord(s.noise)]);
  } else if (d.type === 'melee') {
    out.push(['Damage', `${d.stats.dmg}`]);
    out.push(['Swing', `${d.stats.swing}s`]);
    out.push(['Breach power', `${d.stats.breach}x`]);
  } else if (d.type === 'kit') {
    out.push(['Slots', `${d.slots}`]);
    out.push(['Weight cap', `${d.weightCap} kg`]);
  } else if (d.type === 'armor') {
    out.push(['DEF', `${d.def ?? 0}`]);
    const max = d.durabilityMax || 1;
    const cur = item.durability != null ? item.durability : max;
    out.push(['Durability', cur <= 0 ? `Broken 0/${max}` : `${Math.round(cur)}/${max}`]);
    if (d.armorSlot) out.push(['Slot', d.armorSlot]);
    if (d.set) out.push(['Set', d.set]);
    if (d.stats) {
      for (const [k, v] of Object.entries(d.stats)) {
        out.push([k, (v > 0 ? '+' : '') + (Math.abs(v) < 1 && v !== 0 ? `${Math.round(v * 100)}%` : v)]);
      }
    }
  } else if (d.type === 'gem') {
    if (d.stats) {
      for (const [k, v] of Object.entries(d.stats)) {
        out.push([k, (v > 0 ? '+' : '') + (Math.abs(v) < 1 && v !== 0 ? `${Math.round(v * 100)}%` : v)]);
      }
    }
  } else if (d.type === 'mod' || d.type === 'rune') {
    for (const [k, v] of Object.entries(d.eff)) out.push([k, (v > 0 ? '+' : '') + (Math.abs(v) < 1 ? Math.round(v * 100) + '%' : v)]);
    if (d.modType) out.push(['Fits', d.modType + ' slot']);
  } else if (d.type === 'tool' && d.charges) out.push(['Charges', `${item.charges ?? d.charges}`]);
  // Attachment name lists are omitted from hover tooltips (icons instead) and from
  // the inspector body — the side panel lists them via renderAttachmentDetails.
  if (includeAttachments) {
    if (d.type === 'gun') {
      const left = (item.mods || []).filter(Boolean).map((m) => ITEMS[m]?.name).filter(Boolean);
      const right = (item.modsR || []).filter(Boolean).map((m) => ITEMS[m]?.name).filter(Boolean);
      if (left.length) out.push([item.modsR ? 'Mods L' : 'Mods', left.join(', ')]);
      if (right.length) out.push(['Mods R', right.join(', ')]);
    }
    if (d.type === 'magic' && item.runes?.some(Boolean)) {
      out.push(['Runes', item.runes.filter(Boolean).map((m) => ITEMS[m].name).join(', ')]);
    }
    if (d.type === 'armor') {
      const socks = Array.isArray(item.sockets) ? item.sockets : [];
      if (socks.length) out.push(['Sockets', socks.map((g) => (g ? (ITEMS[g]?.name || g) : 'empty')).join(', ')]);
    }
  }
  out.push(['Weight', `${w.toFixed(1)} kg`]);
  out.push(['Value', `${itemValue(item)}`]);
  return out;
}

export function noiseWord(n) {
  if (n < 70) return 'whisper';
  if (n < 130) return 'quiet';
  if (n < 190) return 'loud';
  if (n < 240) return 'very loud';
  return 'deafening';
}

export function overlayRoot(cls = '') {
  const root = h('div.screen', { cls });
  ui().appendChild(root);
  return root;
}

export function closeAllUi() {
  killTooltip();
  overlayStack.length = 0;
  clear(ui());
}

/** Stack of closable overlays (modals, panels). Esc pops the top one. */
const overlayStack = [];

export function pushOverlay(el, closeFn) {
  const entry = { el, close: () => { closeFn?.(); } };
  overlayStack.push(entry);
  return entry;
}

export function popOverlay() {
  const entry = overlayStack.pop();
  if (!entry) return false;
  try { entry.close(); } catch (_) { /* ignore */ }
  entry.el?.remove?.();
  return true;
}

export function hasOverlay() {
  return overlayStack.length > 0;
}

/** Close the top overlay if any. Returns true if something closed. */
export function closeTopOverlay() {
  return popOverlay();
}

export function modal(title, bodyNodes, buttons) {
  const root = h('div.screen.transparent', { style: { zIndex: 40 } });
  const panel = h('div.panel', { style: { width: '440px' } }, h('h2', title), ...bodyNodes);
  const actions = h('div.actions');
  const dismiss = (fn) => {
    const idx = overlayStack.findIndex((e) => e.el === root);
    if (idx >= 0) overlayStack.splice(idx, 1);
    root.remove();
    fn?.();
  };
  for (const [label, fn, cls] of buttons) actions.appendChild(btn(label, () => dismiss(fn), cls));
  panel.appendChild(actions);
  root.appendChild(panel);
  ui().appendChild(root);
  pushOverlay(root, () => { root.remove(); });
  return root;
}
