import { h, btn, clear, credits, itemSlot, toast, modal, statLines, tierColor, typeName, killTooltip, ui, hasOverlay } from './dom.js';
import { save } from '../systems/save.js';
import { sfx } from '../systems/sfx.js';
import { app } from '../app.js';
import { Inventory, EQUIP_SLOTS, SLOT_NAMES, slotAccepts } from '../systems/inventory.js';
import { ITEMS, itemDef, itemName, itemValue, makeItem, canAttachMod, allItemsOfType } from '../data/items.js';
import { computeStats } from '../systems/stats.js';
import { RECIPES } from '../data/recipes.js';
import { NODES, EDGES, BRANCHES, canUnlock, describeStats, sumStats, xpForLevel, resetCost, STAT_INFO } from '../data/attributes.js';
import { ENEMIES, BOSSES, FAMILIES } from '../data/enemies.js';
import { LORE } from '../data/lore.js';
import { BIOME_LIST, BIOMES } from '../data/biomes.js';
import { TIER_NAMES, TIERS, TIER_INDEX } from '../config.js';
import { iconUrl, spriteUrl, ENEMY_SPRITES } from '../gen/textures.js';
import { Rng } from '../systems/rng.js';
import { showHelp, showSettings } from './menu.js';
import {
  STASH_FILTERS, TRADER_SECTIONS, CRAFT_CATS,
  matchesStashFilter, traderSection, craftCategoryForRecipe,
} from '../data/categories.js';

const TYPE_ORDER = ['gun', 'magic', 'melee', 'kit', 'shield', 'tool', 'mod', 'rune', 'consumable', 'ammo', 'key', 'material', 'lore'];
const TRADER_STOCK_VER = 2;

let screen = null;

export function showStash(tab = 'loadout') {
  screen = new StashScreen(tab);
  screen.mount();
}

export function getStashScreen() {
  return screen;
}

export function detachStash() {
  if (!screen) return;
  window.removeEventListener('keydown', screen._onKey);
  screen = null;
}

class StashScreen {
  constructor(tab) {
    this.tab = tab;
    this.selected = null; // { uid, where: 'stash' | 'loadout' }
    this.d = save.data;
    this.inv = this.makeInventory();
    this.selectedRecipe = null;
    this.selectedNode = null;
    this.journalSel = { kind: 'codex', id: Object.keys(ENEMIES)[0] };
    this.biome = 'mines';
    this.joinCode = '';
    this.profileOpen = false;
    this.stashFilter = 'all';
    this.sellFilter = 'all';
    this._onKey = (e) => this.onKey(e);
    this.normalize();
  }

  makeInventory() {
    const stats = computeStats(this.d, null);
    const inv = new Inventory(this.d.loadout, { slots: stats.slots, weight: stats.weight });
    // bonus slots depend on attributes only
    return inv;
  }

  persist() {
    this.d.loadout = this.inv.serialize();
    save.commit();
  }

  // Keeps the loadout legal: bag overflow and over-tier shields go back to the stash.
  normalize() {
    const inv = this.inv;
    const stats = computeStats(this.d, inv);
    inv.bonus = { slots: stats.slots, weight: stats.weight };
    while (inv.bag.length > inv.slots()) this.d.stash.push(inv.bag.pop());
    if (inv.eq.shield && ITEMS[inv.eq.shield.id].shieldTier > inv.kitDef().maxShieldTier) {
      this.d.stash.push(inv.eq.shield);
      inv.eq.shield = null;
      toast('Shield too heavy for this kit: moved to stash');
    }
    if (inv.eq.safe && this.hasLoaner()) {
      this.d.stash.push(inv.eq.safe);
      inv.eq.safe = null;
    }
    this.persist();
  }

  hasLoaner() {
    return this.inv.allItems().some((i) => i.loaner);
  }

  mount() {
    const root = h('div.stash');
    this.root = root;
    ui().appendChild(root);
    window.addEventListener('keydown', this._onKey);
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
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) {
      e.target.blur();
      e.preventDefault();
      return;
    }
    // Overlays (Settings / How to Play / modals) are closed by the global Esc handler.
    if (hasOverlay()) return;
    e.preventDefault();
    if (this.profileOpen) {
      this.profileOpen = false;
      this.render();
      return;
    }
    app.menu();
  }

  render() {
    killTooltip();
    clear(this.root);
    const d = this.d;
    const tabs = [
      ['loadout', 'Stash & Loadout'],
      ['trader', 'Trader'],
      ['crafting', 'Crafting'],
      ['attributes', 'Skill Tree'],
      ['journal', 'Field Journal'],
      ['deploy', 'Deploy'],
    ];
    const top = h('div.topbar',
      h('span.brand', 'SCORMA'),
      h('span.grow'),
      this.renderProfileChip(),
      credits(d.credits),
      btn('?', () => showHelp(), 'small ghost'),
      btn('Settings', () => showSettings(() => this.render()), 'small ghost'),
    );
    const shell = h('div.stash-shell',
      h('div.side-tabs', tabs.map(([id, label]) => h('div.side-tab', {
        cls: this.tab === id ? 'active' : '',
        onClick: () => { sfx.play('ui'); this.tab = id; this.profileOpen = false; this.render(); },
      }, label))),
      h('div.stash-content'),
    );
    this.root.append(top, shell);
    const body = h('div.stash-body');
    shell.querySelector('.stash-content').appendChild(body);
    switch (this.tab) {
      case 'loadout': this.renderLoadout(body); break;
      case 'trader': this.renderTrader(body); break;
      case 'crafting': this.renderCrafting(body); break;
      case 'attributes': this.renderAttributes(body); break;
      case 'journal': this.renderJournal(body); break;
      case 'deploy': this.renderDeploy(body); break;
      default: break;
    }
    if (this.profileOpen) this.root.appendChild(this.renderProfilePanel());
  }

  renderProfileChip() {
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
    const root = h('div.screen.transparent.profile-overlay', { style: { zIndex: 35 } });
    const panel = h('div.panel', { style: { width: '420px' } },
      h('h2', 'Profile'),
      body,
      h('div.actions',
        btn('Save', () => {
          d.name = nameInput.value.trim().slice(0, 14) || 'Crawler';
          save.commit();
          this.profileOpen = false;
          this.render();
        }, 'primary'),
        btn('Close', () => { this.profileOpen = false; this.render(); }),
      ),
    );
    root.appendChild(panel);
    root.addEventListener('click', (e) => { if (e.target === root) { this.profileOpen = false; this.render(); } });
    return root;
  }

  // ------------------------------------------------------------ Loadout & stash
  sortedStash(filterId = 'all') {
    return [...this.d.stash]
      .filter((it) => matchesStashFilter(ITEMS[it.id], filterId))
      .sort((a, b) => {
        const da = ITEMS[a.id];
        const db = ITEMS[b.id];
        const t = TYPE_ORDER.indexOf(da.type) - TYPE_ORDER.indexOf(db.type);
        if (t) return t;
        const tier = TIER_INDEX[db.tier] - TIER_INDEX[da.tier];
        if (tier) return tier;
        return da.name.localeCompare(db.name);
      });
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

  renderLoadout(body) {
    const inv = this.inv;
    const main = h('div.stash-main');
    const side = h('div.stash-side');
    body.append(main, side);
    const stats = computeStats(this.d, inv);
    const weight = inv.totalWeight();
    const cap = inv.weightCap();
    const sel = this.findSelected();

    main.appendChild(h('h2', 'Loadout'));
    main.appendChild(h('div.bars',
      h('span', 'Kit: ', h('b', inv.kitDef().name)),
      h('span', 'Slots: ', h('b', `${inv.bag.length}/${inv.slots()}`)),
      h('span', { cls: weight > cap ? 'warn' : '' }, 'Weight: ', h('b', `${weight.toFixed(1)}/${cap} kg`), weight > cap ? ' OVERWEIGHT: slower, less stamina' : ''),
      h('span', 'HP ', h('b', stats.hp)), h('span', 'Mana ', h('b', stats.mana)), h('span', 'Speed ', h('b', Math.round(stats.speed))),
    ));
    const lo = h('div.loadout');
    for (const slot of EQUIP_SLOTS) {
      const locked = slot === 'safe' && this.hasLoaner();
      lo.appendChild(itemSlot(inv.eq[slot], {
        big: true, label: SLOT_NAMES[slot], locked,
        selected: sel && sel.where === slot,
        onClick: () => {
          if (locked) { toast('No Safe Pocket with loaner gear'); return; }
          if (inv.eq[slot]) { this.selected = { uid: inv.eq[slot].uid, where: 'loadout' }; this.render(); }
        },
      }));
    }
    main.appendChild(lo);
    main.appendChild(h('div.row.small.muted', { style: { marginBottom: '6px' } },
      h('span', 'Bag'),
      h('span.grow'),
      btn('Unpack all', () => { for (const s of EQUIP_SLOTS) if (inv.eq[s]) { this.d.stash.push(inv.eq[s]); inv.eq[s] = null; } this.d.stash.push(...inv.bag); inv.bag = []; this.selected = null; this.persist(); this.render(); }, 'small ghost'),
    ));
    const bag = h('div.grid');
    for (let i = 0; i < inv.slots(); i++) {
      const it = inv.bag[i];
      bag.appendChild(itemSlot(it, { selected: sel && it && sel.item.uid === it.uid, onClick: () => { if (it) { this.selected = { uid: it.uid, where: 'loadout' }; this.render(); } } }));
    }
    main.appendChild(bag);
    if (this.hasLoaner()) main.appendChild(h('div.small.muted.mt', 'Loaner gear (L) is returned after the raid and disables the Safe Pocket.'));

    const filtered = this.sortedStash(this.stashFilter);
    main.appendChild(h('h2.mt', { style: { marginTop: '22px' } }, `Stash (${filtered.length}${this.stashFilter === 'all' ? '' : '/' + this.d.stash.length})`));
    main.appendChild(this.filterRow(STASH_FILTERS, this.stashFilter, (id) => { this.stashFilter = id; this.render(); }));
    const grid = h('div.grid');
    for (const it of filtered) grid.appendChild(itemSlot(it, { selected: sel && sel.item.uid === it.uid, onClick: () => { this.selected = { uid: it.uid, where: 'stash' }; this.render(); } }));
    main.appendChild(grid);
    if (!this.d.stash.length) main.appendChild(h('div.muted.small', 'Empty. Loot something, or buy from the trader.'));
    else if (!filtered.length) main.appendChild(h('div.muted.small', 'No items in this category.'));

    side.appendChild(this.renderDetail(sel, 'loadout'));
  }

  renderDetail(sel, context) {
    if (!sel) return h('div.detail', h('div.muted', 'Select an item to see details.'));
    const { item, where } = sel;
    const d = itemDef(item);
    const inv = this.inv;
    const el = h('div.detail');
    el.appendChild(h('div.name', { style: { color: tierColor(d) } }, itemName(item)));
    el.appendChild(h('div.type', `${TIER_NAMES[d.tier] || ''} ${typeName(d)}${item.loaner ? ' · loaner' : ''}`));
    if (d.desc) el.appendChild(h('div.desc', d.desc));
    for (const [k, v] of statLines(item)) el.appendChild(h('div.stat', h('span', k), h('b', v)));

    // Mod / rune slots
    if (d.type === 'gun' || d.type === 'magic' || d.type === 'tool') {
      const slots = d.type === 'gun' ? d.slots : d.type === 'magic' ? ['rune', 'rune'] : ['toolmod'];
      const attached = d.type === 'gun' ? item.mods : d.type === 'magic' ? item.runes : [item.toolMod];
      const row = h('div.modslots');
      slots.forEach((slotType, i) => {
        const mid = attached[i];
        const cell = h('div.modslot', { title: mid ? ITEMS[mid].name : slotType });
        if (mid) {
          cell.appendChild(h('img', { src: iconUrl(ITEMS[mid].icon, 2) }));
          cell.onclick = () => this.detachMod(item, i);
        } else {
          cell.textContent = slotType.slice(0, 4);
          cell.onclick = () => this.pickMod(item, i, slotType);
        }
        row.appendChild(cell);
      });
      el.appendChild(h('div.small.muted', 'Upgrade slots (click to fit / remove)'));
      el.appendChild(row);
    }

    const actions = h('div.actions');
    const value = itemValue(item);
    if (context === 'loadout') {
      if (where === 'stash') {
        for (const slot of EQUIP_SLOTS) {
          if (!slotAccepts(slot, item)) continue;
          if (slot === 'safe' && this.hasLoaner()) continue;
          if (slot === 'shield' && d.shieldTier > inv.kitDef().maxShieldTier) {
            actions.appendChild(btn(`Needs better kit`, () => toast('Your kit cannot hold this shield tier'), 'small ghost'));
            continue;
          }
          actions.appendChild(btn(`Equip ${SLOT_NAMES[slot]}`, () => this.equipFromStash(item, slot), 'small primary'));
        }
        if (!['kit'].includes(d.type)) actions.appendChild(btn('Add to bag', () => this.stashToBag(item), 'small'));
      } else if (where === 'bag') {
        for (const slot of EQUIP_SLOTS) {
          if (!slotAccepts(slot, item) || (slot === 'safe' && this.hasLoaner())) continue;
          if (slot === 'shield' && d.shieldTier > inv.kitDef().maxShieldTier) continue;
          actions.appendChild(btn(`Equip ${SLOT_NAMES[slot]}`, () => { inv.equip(item.uid, slot); this.normalize(); this.render(); }, 'small primary'));
        }
        actions.appendChild(btn('To stash', () => { const it = inv.removeUid(item.uid); if (it) this.d.stash.push(it); this.selected = { uid: it.uid, where: 'stash' }; this.persist(); this.render(); }, 'small'));
      } else {
        actions.appendChild(btn('To stash', () => { const it = inv.removeUid(item.uid); if (it) this.d.stash.push(it); this.selected = { uid: it.uid, where: 'stash' }; this.normalize(); this.render(); }, 'small'));
        if (where !== 'kit') actions.appendChild(btn('To bag', () => { inv.unequip(where); this.normalize(); this.render(); }, 'small ghost'));
      }
      if (item.loaner) actions.appendChild(btn('Return loaner', () => { inv.removeUid(item.uid); this.d.stash = this.d.stash.filter((i) => i.uid !== item.uid); this.selected = null; this.normalize(); this.render(); }, 'small ghost'));
    }
    if (context === 'trader' && where === 'stash') {
      const price = Math.floor(value * 0.5);
      actions.appendChild(btn(`Sell ${item.qty > 1 ? '1 ' : ''}for ${Math.floor(price / item.qty) || 0}`, () => this.sell(item, 1), 'small primary'));
      if (item.qty > 1) actions.appendChild(btn(`Sell all ${price}`, () => this.sell(item, item.qty), 'small'));
    }
    el.appendChild(actions);
    return el;
  }

  equipFromStash(item, slot) {
    const inv = this.inv;
    this.d.stash = this.d.stash.filter((i) => i.uid !== item.uid);
    inv.bag.push(item);
    inv.equip(item.uid, slot);
    this.selected = { uid: item.uid, where: 'loadout' };
    this.normalize();
    this.render();
  }

  stashToBag(item) {
    const inv = this.inv;
    if (!inv.canFit(item)) { sfx.play('deny'); toast('No free slot in your kit'); return; }
    this.d.stash = this.d.stash.filter((i) => i.uid !== item.uid);
    const left = inv.add(item);
    if (left > 0) this.d.stash.push({ ...item, qty: left });
    this.selected = null;
    this.persist();
    this.render();
  }

  pickMod(weapon, slotIndex, slotType) {
    const cands = this.d.stash.filter((i) => {
      const md = ITEMS[i.id];
      if (!canAttachMod(weapon, i)) return false;
      if (ITEMS[weapon.id].type === 'gun') return md.modType === slotType;
      return true;
    });
    if (!cands.length) { toast(`No compatible ${slotType} in stash`); return; }
    const list = h('div.list');
    const root = modal(`Fit ${slotType}`, [list], [['Cancel']]);
    for (const c of cands) {
      list.appendChild(h('div.list-item', { onClick: () => {
        root.remove();
        this.d.stash = this.d.stash.filter((i) => i.uid !== c.uid);
        const wd = ITEMS[weapon.id];
        if (wd.type === 'gun') weapon.mods[slotIndex] = c.id;
        else if (wd.type === 'magic') weapon.runes[slotIndex] = c.id;
        else weapon.toolMod = c.id;
        sfx.play('craft');
        this.persist();
        this.render();
      } }, h('img', { src: iconUrl(ITEMS[c.id].icon, 2) }), h('span.n', ITEMS[c.id].name), h('span.small.muted', ITEMS[c.id].desc)));
    }
  }

  detachMod(weapon, slotIndex) {
    const wd = ITEMS[weapon.id];
    let mid;
    if (wd.type === 'gun') { mid = weapon.mods[slotIndex]; weapon.mods[slotIndex] = null; }
    else if (wd.type === 'magic') { mid = weapon.runes[slotIndex]; weapon.runes[slotIndex] = null; }
    else { mid = weapon.toolMod; weapon.toolMod = null; }
    if (mid) this.d.stash.push(makeItem(mid));
    this.persist();
    this.render();
  }

  takeFreeKit() {
    const inv = this.inv;
    const run = () => {
      for (const s of EQUIP_SLOTS) if (inv.eq[s]) { if (!inv.eq[s].loaner) this.d.stash.push(inv.eq[s]); inv.eq[s] = null; }
      for (const b of inv.bag) if (!b.loaner) this.d.stash.push(b);
      inv.bag = [];
      inv.eq.melee = makeItem('melee_crowbar', 1, { loaner: true });
      inv.eq.primary = makeItem('gun_pistol_0', 1, { loaner: true });
      inv.eq.kit = makeItem('kit_basic', 1, { loaner: true });
      inv.bag.push(makeItem('ammo_light', 36, { loaner: true }));
      inv.bag.push(makeItem('c_bandage', 2, { loaner: true }));
      inv.bag.push(makeItem('c_flare', 1, { loaner: true }));
      this.selected = null;
      sfx.play('item');
      this.normalize();
      this.render();
    };
    if (inv.allItems().some((i) => !i.loaner)) modal('Take the free starter kit?', [h('p', 'Your current loadout goes back to the stash. Loaner gear is returned after the raid, cannot be sold, and disables the Safe Pocket.')], [['Cancel'], ['Take it', run, 'primary']]);
    else run();
  }

  // ------------------------------------------------------------ Trader
  traderStock() {
    const day = Math.floor(Date.now() / 86400000);
    if (this.d.traderDay !== day || !this.d.traderStock || this.d.traderStockVer !== TRADER_STOCK_VER) {
      const rng = new Rng(day * 7919 + 13);
      const stock = [];
      const fixed = [
        'ammo_light:40', 'ammo_shell:16', 'ammo_rifle:30', 'ammo_fuel:80', 'ammo_grenade:3',
        'c_bandage:1', 'c_cell_s:1', 'c_cell_l:1', 'c_medkit:1', 'c_mana:1', 'c_antidote:1', 'c_stim:1',
        'c_flare:2', 'c_frag:1', 'c_smoke:1',
        'tool_lockpick:1', 'tool_torch:1', 'tool_rope:1', 'melee_crowbar:1',
        'gun_pistol_0:1', 'gun_shotgun_0:1', 'gun_rifle_0:1',
        'kit_shadow_0:1', 'kit_heavy_0:1', 'kit_arcane_0:1', 'kit_scout_0:1',
        'shield_0:1', 'shield_1:1',
      ];
      for (const f of fixed) {
        const [id, q] = f.split(':');
        if (id === 'c_heartbloom') continue;
        stock.push({ id, qty: +q, infinite: true });
      }
      const lvl = this.d.level;
      const maxTier = Math.min(4, 1 + Math.floor(lvl / 4));
      const gear = allItemsOfType('gun').concat(allItemsOfType('magic'), allItemsOfType('mod'), allItemsOfType('rune'), allItemsOfType('kit'), allItemsOfType('shield'), allItemsOfType('melee'), allItemsOfType('tool')).filter((x) => TIER_INDEX[x.tier] >= 1 && TIER_INDEX[x.tier] <= maxTier && x.id !== 'kit_basic' && x.id !== 'c_heartbloom');
      rng.shuffle(gear);
      for (const g of gear.slice(0, 7)) stock.push({ id: g.id, qty: 1, infinite: false, left: 1 });
      this.d.traderDay = day;
      this.d.traderStock = stock;
      this.d.traderStockVer = TRADER_STOCK_VER;
      save.commit();
    }
    return this.d.traderStock;
  }

  buyPrice(def, qty) {
    return Math.max(1, Math.round(def.value * 1.3 * qty));
  }

  renderTraderBuyRow(s) {
    const def = ITEMS[s.id];
    if (!def) return null;
    const price = this.buyPrice(def, s.qty);
    const soldOut = !s.infinite && s.left <= 0;
    const daily = !s.infinite;
    return h('div.list-item', { cls: soldOut ? 'disabled' : '', onClick: () => {
      if (soldOut) return;
      if (this.d.credits < price) { sfx.play('deny'); toast('Not enough credits'); return; }
      this.d.credits -= price;
      if (!s.infinite) s.left--;
      this.d.stash.push(makeItem(s.id, s.qty));
      sfx.play('buy');
      save.commit();
      this.render();
    } },
    h('img', { src: iconUrl(def.icon, 2) }),
    h('span.n',
      h('span', { style: { color: tierColor(def) } }, def.name),
      s.qty > 1 ? h('span.muted', ` x${s.qty}`) : '',
      daily ? h('span.tiny.gold', ' daily') : '',
      h('div.tiny.muted', def.desc || '')),
    h('span.p', soldOut ? 'SOLD' : String(price)));
  }

  renderTrader(body) {
    const main = h('div.stash-main');
    const side = h('div.stash-side');
    body.append(main, side);
    const stock = this.traderStock();
    const sel = this.findSelected();
    main.appendChild(h('h2', 'Trader · Buy'));
    main.appendChild(h('div.small.muted', 'Stock rotates daily. Rare finds are one per day. Skill reset is also sold here.'));

    const bySection = Object.fromEntries(TRADER_SECTIONS.map((s) => [s.id, []]));
    for (const s of stock) {
      const def = ITEMS[s.id];
      if (!def || def.id === 'c_heartbloom') continue;
      const sec = traderSection(def);
      if (sec && bySection[sec]) bySection[sec].push(s);
    }
    for (const sec of TRADER_SECTIONS) {
      const rows = bySection[sec.id];
      if (!rows.length) continue;
      main.appendChild(h('h3.mt', sec.label));
      const list = h('div.list');
      for (const s of rows) {
        const row = this.renderTraderBuyRow(s);
        if (row) list.appendChild(row);
      }
      main.appendChild(list);
    }

    const cost = resetCost(this.d.attrNodes);
    main.appendChild(h('h3.mt', 'Skill reset'));
    const resetList = h('div.list');
    resetList.appendChild(h('div.list-item', { onClick: () => {
      if (cost === 0) { toast('Nothing to reset'); return; }
      if (this.d.credits < cost) { sfx.play('deny'); toast('Not enough credits'); return; }
      modal('Skill reset?', [h('p', `Refunds ${this.d.attrNodes.length - 1} points for ${cost}.`)], [['Cancel'], ['Reset', () => {
        this.d.credits -= cost;
        this.d.attrPoints += this.d.attrNodes.length - 1;
        this.d.attrNodes = ['core'];
        save.commit();
        sfx.play('buy');
        this.inv = this.makeInventory();
        this.normalize();
        this.render();
      }, 'primary']]);
    } }, h('img', { src: iconUrl('rune', 2) }), h('span.n', 'Skill reset', h('div.tiny.muted', 'Refund every spent attribute point.')), h('span.p', String(cost))));
    main.appendChild(resetList);

    side.appendChild(h('h2', 'Sell from stash'));
    side.appendChild(h('div.small.muted', 'Trader pays 50% of value. Loaner gear is worthless.'));
    side.appendChild(this.filterRow(STASH_FILTERS, this.sellFilter, (id) => { this.sellFilter = id; this.render(); }));
    const filtered = this.sortedStash(this.sellFilter);
    const grid = h('div.grid.mt');
    for (const it of filtered) grid.appendChild(itemSlot(it, { selected: sel && sel.item.uid === it.uid, onClick: () => { this.selected = { uid: it.uid, where: 'stash' }; this.render(); } }));
    side.appendChild(grid);
    if (this.d.stash.length && !filtered.length) side.appendChild(h('div.muted.small.mt', 'No items in this category.'));
    side.appendChild(h('div.mt'));
    side.appendChild(this.renderDetail(sel && sel.where === 'stash' ? sel : null, 'trader'));
  }

  sell(item, qty) {
    const unit = itemValue({ ...item, qty: 1 });
    const total = Math.floor(unit * 0.5 * qty);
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
    const main = h('div.stash-main');
    const side = h('div.stash-side');
    body.append(main, side);
    main.appendChild(h('h2', 'Workbench'));
    main.appendChild(h('div.small.muted', 'Craft from materials in your stash. Materials come from enemies and containers.'));
    const byCat = Object.fromEntries(CRAFT_CATS.map((c) => [c, []]));
    for (const r of RECIPES) {
      const out = ITEMS[r.out.id];
      const cat = craftCategoryForRecipe(r, out);
      if (!byCat[cat]) byCat[cat] = [];
      byCat[cat].push(r);
    }
    for (const cat of CRAFT_CATS) {
      const recipes = byCat[cat] || [];
      if (!recipes.length) continue;
      main.appendChild(h('h3.mt', cat));
      const list = h('div.list');
      for (const r of recipes) {
        const can = Object.entries(r.in).every(([id, q]) => this.countInStash(id) >= q);
        const out = ITEMS[r.out.id];
        list.appendChild(h('div.list-item', { cls: (this.selectedRecipe === r.id ? 'active ' : '') + (can ? '' : 'disabled'), onClick: () => { this.selectedRecipe = r.id; this.render(); } },
          h('img', { src: iconUrl(out.icon, 2) }),
          h('span.n', h('span', { style: { color: tierColor(out) } }, r.name), h('div.tiny.muted', Object.entries(r.in).map(([id, q]) => `${ITEMS[id].name} ${this.countInStash(id)}/${q}`).join(' · '))),
          h('span.p', can ? 'READY' : '')));
      }
      main.appendChild(list);
    }
    side.appendChild(h('h2', 'Materials'));
    const mats = h('div.grid');
    for (const it of this.sortedStash('materials')) mats.appendChild(itemSlot(it));
    if (!mats.children.length) mats.appendChild(h('div.muted.small', 'No materials yet.'));
    side.appendChild(mats);
    const r = RECIPES.find((x) => x.id === this.selectedRecipe);
    if (r) {
      const out = ITEMS[r.out.id];
      const can = Object.entries(r.in).every(([id, q]) => this.countInStash(id) >= q);
      const det = h('div.detail.mt');
      det.appendChild(h('div.name', { style: { color: tierColor(out) } }, `${out.name} x${r.out.qty}`));
      det.appendChild(h('div.type', typeName(out)));
      det.appendChild(h('div.desc', out.desc || ''));
      for (const [id, q] of Object.entries(r.in)) det.appendChild(h('div.stat', h('span', ITEMS[id].name), h('b', { cls: this.countInStash(id) >= q ? 'green' : 'red' }, `${this.countInStash(id)} / ${q}`)));
      det.appendChild(h('div.actions', btn('Craft', () => {
        if (!can) { sfx.play('deny'); return; }
        for (const [id, q] of Object.entries(r.in)) this.removeFromStash(id, q);
        this.d.stash.push(makeItem(r.out.id, r.out.qty));
        sfx.play('craft');
        toast(`Crafted ${out.name}`);
        save.commit();
        this.render();
      }, can ? 'primary' : '')));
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
    body.style.gridTemplateColumns = '1fr 320px';
    const main = h('div', { style: { position: 'relative', minHeight: 0, overflow: 'hidden' } });
    const side = h('div.stash-side');
    body.append(main, side);
    const active = this.d.attrNodes;
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'tree-svg');
    const size = 720;
    svg.setAttribute('viewBox', `${-size / 2} ${-size / 2} ${size} ${size}`);
    // branch labels
    for (const [id, b] of Object.entries(BRANCHES)) {
      const t = document.createElementNS(ns, 'text');
      const a = (b.angle * Math.PI) / 180;
      t.setAttribute('x', Math.cos(a) * 330);
      t.setAttribute('y', Math.sin(a) * 330 + 4);
      t.setAttribute('text-anchor', 'middle');
      t.setAttribute('fill', b.color);
      t.setAttribute('font-size', '13');
      t.setAttribute('letter-spacing', '3');
      t.textContent = b.name.toUpperCase();
      svg.appendChild(t);
    }
    for (const [a, b] of EDGES) {
      const l = document.createElementNS(ns, 'line');
      l.setAttribute('x1', NODES[a].x); l.setAttribute('y1', NODES[a].y);
      l.setAttribute('x2', NODES[b].x); l.setAttribute('y2', NODES[b].y);
      l.setAttribute('class', 'edge' + (active.includes(a) && active.includes(b) ? ' lit' : ''));
      svg.appendChild(l);
    }
    for (const n of Object.values(NODES)) {
      const g = document.createElementNS(ns, 'g');
      const isActive = active.includes(n.id);
      const avail = canUnlock(n.id, active);
      g.setAttribute('class', `node ${isActive ? 'active' : avail ? 'available' : 'locked'}${n.key ? ' key' : ''}`);
      const c = document.createElementNS(ns, 'circle');
      c.setAttribute('cx', n.x); c.setAttribute('cy', n.y);
      c.setAttribute('r', n.id === 'core' ? 14 : n.key ? 13 : 10);
      const col = n.branch ? BRANCHES[n.branch].color : '#ffd35a';
      c.setAttribute('stroke', isActive ? '#fff' : avail ? col : '#3a3546');
      if (n.mix) c.setAttribute('stroke-dasharray', '3 2');
      g.appendChild(c);
      if (this.selectedNode === n.id) {
        const sel = document.createElementNS(ns, 'circle');
        sel.setAttribute('cx', n.x); sel.setAttribute('cy', n.y); sel.setAttribute('r', 18);
        sel.setAttribute('fill', 'none'); sel.setAttribute('stroke', '#fff'); sel.setAttribute('stroke-dasharray', '4 3');
        g.appendChild(sel);
      }
      const t = document.createElementNS(ns, 'text');
      t.setAttribute('x', n.x); t.setAttribute('y', n.y + 22);
      t.textContent = n.name;
      g.appendChild(t);
      g.addEventListener('click', () => { this.selectedNode = n.id; sfx.play('ui'); this.render(); });
      svg.appendChild(g);
    }
    main.appendChild(svg);
    main.appendChild(h('div', { style: { position: 'absolute', left: '14px', top: '10px' } }, h('h2', 'Attribute Tree'), h('div.small.muted', 'Click a node connected to an active one. One point each, one-and-done.'), h('div.gold.mt', `${this.d.attrPoints} point${this.d.attrPoints === 1 ? '' : 's'} available`)));

    side.appendChild(h('h2', `Level ${this.d.level}`));
    const need = xpForLevel(this.d.level);
    side.appendChild(h('div.bar.mana', { style: { marginBottom: '6px' } }, h('div.fill', { style: { width: `${Math.min(100, (this.d.xp / need) * 100)}%` } }), h('span.txt', `XP ${this.d.xp} / ${need}`)));
    const n = this.selectedNode ? NODES[this.selectedNode] : null;
    if (n) {
      const isActive = active.includes(n.id);
      const avail = canUnlock(n.id, active);
      const det = h('div.detail');
      det.appendChild(h('div.name', { style: { color: n.branch ? BRANCHES[n.branch].color : '#ffd35a' } }, n.name));
      det.appendChild(h('div.type', n.branch ? `${BRANCHES[n.branch].name}${n.mix ? ' / ' + BRANCHES[n.mix].name : ''}${n.key ? ' · keystone' : ''}` : 'core'));
      for (const line of describeStats(n.stats)) det.appendChild(h('div.stat', h('span', line)));
      if (n.desc) det.appendChild(h('div.desc', n.desc));
      det.appendChild(h('div.actions', isActive ? h('span.green.small', 'Active') : avail ? btn(this.d.attrPoints > 0 ? 'Unlock (1 pt)' : 'No points', () => {
        if (this.d.attrPoints <= 0) { sfx.play('deny'); return; }
        this.d.attrPoints--;
        this.d.attrNodes.push(n.id);
        sfx.play('unlock');
        save.commit();
        this.inv = this.makeInventory();
        this.normalize();
        this.render();
      }, 'primary') : h('span.muted.small', 'Needs an active neighbor')));
      side.appendChild(det);
    } else side.appendChild(h('div.detail', h('div.muted', 'Select a node.')));
    side.appendChild(h('h3.mt', 'Totals'));
    const totals = sumStats(active);
    const tl = h('div');
    for (const line of describeStats(totals)) tl.appendChild(h('div.stat', h('span', line)));
    if (!Object.keys(totals).length) tl.appendChild(h('div.muted.small', 'No bonuses yet.'));
    side.appendChild(tl);
  }

  // ------------------------------------------------------------ Journal
  renderJournal(body) {
    const main = h('div.stash-main');
    const side = h('div.stash-side');
    body.append(main, side);
    body.style.gridTemplateColumns = '300px 1fr';
    main.appendChild(h('h2', 'Field Journal'));
    main.appendChild(h('h3', 'Codex'));
    const codex = this.d.codex;
    for (const [fid, fam] of Object.entries(FAMILIES)) {
      main.appendChild(h('div.tiny.mt', { style: { color: fam.color, letterSpacing: '2px' } }, fam.name.toUpperCase()));
      const list = h('div.list');
      const types = Object.entries(ENEMIES).filter(([, e]) => e.family === fid).concat(Object.entries(BOSSES).filter(([, e]) => e.family === fid));
      for (const [id, e] of types) {
        const known = codex[id] > 0;
        list.appendChild(h('div.list-item', { cls: this.journalSel.id === id && this.journalSel.kind === 'codex' ? 'active' : '', onClick: () => { this.journalSel = { kind: 'codex', id }; this.render(); } },
          h('img', { src: spriteUrl(ENEMY_SPRITES[id], 2), style: { opacity: known ? 1 : 0.25, filter: known ? '' : 'grayscale(1)' } }),
          h('span.n', known ? e.name : '???'), h('span.tiny.muted', known ? `x${codex[id]}` : '')));
      }
      main.appendChild(list);
    }
    main.appendChild(h('h3.mt', `Lore pages (${this.d.lore.length}/${LORE.length})`));
    const ll = h('div.list');
    for (const l of LORE) {
      const known = this.d.lore.includes(l.id);
      ll.appendChild(h('div.list-item', { cls: (this.journalSel.id === l.id ? 'active ' : '') + (known ? '' : 'disabled'), onClick: () => { if (known) { this.journalSel = { kind: 'lore', id: l.id }; this.render(); } } },
        h('img', { src: iconUrl('lore', 2) }), h('span.n', known ? l.title : 'Unread page'), h('span.tiny.muted', BIOMES[l.map].name.split(' ')[1])));
    }
    main.appendChild(ll);

    if (this.journalSel.kind === 'codex') {
      const id = this.journalSel.id;
      const e = ENEMIES[id] || BOSSES[id];
      const fam = FAMILIES[e.family];
      const known = codex[id] > 0;
      side.appendChild(h('div.codex-entry',
        h('img', { src: spriteUrl(ENEMY_SPRITES[id], 4), style: { filter: known ? '' : 'brightness(0.2)' } }),
        h('div',
          h('div.name', { style: { fontSize: '18px', fontWeight: 'bold', color: fam.color } }, known ? e.name : 'Unknown'),
          h('div.type', `${fam.name}${BOSSES[id] ? ' · BOSS' : ''}`),
          known ? h('div.desc', e.desc) : h('div.desc.muted', 'Kill one to add it to the Codex.'),
        )));
      if (known) {
        side.appendChild(h('h3.mt', 'Weaknesses'));
        const w = h('div');
        for (const [el, m] of Object.entries(fam.weak)) w.appendChild(h('span.weak.w', `${el} x${m}`));
        for (const [el, m] of Object.entries(fam.resist)) w.appendChild(h('span.weak.r', `${el} x${m}`));
        if (e.bulletImmune) w.appendChild(h('span.weak.i', 'immune to bullets'));
        if (e.bulletSoak) w.appendChild(h('span.weak.i', `bullets x${e.bulletSoak}`));
        if (e.armor) w.appendChild(h('span.weak.i', `armor ${e.armor} (AP helps)`));
        if (!w.children.length) w.appendChild(h('span.weak.i', 'no particular weakness'));
        side.appendChild(w);
        side.appendChild(h('h3.mt', 'Field notes'));
        side.appendChild(h('div.lore-text', e.codex));
        side.appendChild(h('div.small.muted.mt', `Family: ${fam.blurb}`));
        side.appendChild(h('div.small.muted.mt', `HP ${e.hp} · Damage ${e.dmg} · XP ${e.xp} · Kills ${codex[id]}`));
      }
    } else {
      const l = LORE.find((x) => x.id === this.journalSel.id);
      if (l) {
        side.appendChild(h('div.name', { style: { fontSize: '18px', fontWeight: 'bold' } }, l.title));
        side.appendChild(h('div.type', `Found in the ${BIOMES[l.map].name}`));
        side.appendChild(h('div.lore-text.mt', l.text));
      }
    }
  }

  // ------------------------------------------------------------ Deploy
  renderDeploy(body) {
    const main = h('div.stash-main');
    const side = h('div.stash-side');
    body.append(main, side);
    main.appendChild(h('h2', 'Choose a biome'));
    const cards = h('div.biomes');
    for (const b of BIOME_LIST) {
      cards.appendChild(h('div.biome', { cls: this.biome === b.id ? 'active' : '', onClick: () => { this.biome = b.id; sfx.play('ui'); this.render(); } },
        h('div.bn', b.name), h('div.tiny', { style: { color: ['#58c45e', '#ffd35a', '#e03b3b'][b.difficulty - 1] } }, `${b.diffName} · loot +${Math.round(b.lootBonus * 100)}%`),
        h('div.bd', b.blurb),
        h('div.mt', Object.entries(b.families).map(([f, p]) => h('span.fam', { style: { color: FAMILIES[f].color } }, `${FAMILIES[f].name} ${p}%`))),
        h('div.tiny.muted.mt', `Boss: ${BOSSES[b.boss].name} (1 in 5 raids)`)));
    }
    main.appendChild(cards);
    const b = BIOMES[this.biome];
    const keys = this.inv.allItems().filter((i) => i.id === 'key_vault');
    main.appendChild(h('div.mt.small', keys.length ? h('span.gold', `Carrying ${keys.length} vault key(s): ${keys.map((k) => BIOMES[k.map]?.name).join(', ')}`) : h('span.muted', 'No vault keys in your loadout. Vault keys drop from bosses (or very rarely from loot).')));

    const inv = this.inv;
    const weapons = inv.allItems().filter((i) => ['gun', 'magic', 'melee'].includes(ITEMS[i.id].type));
    main.appendChild(h('h2.mt', { style: { marginTop: '24px' } }, 'Mode'));
    const guard = (fn) => {
      if (!weapons.length) {
        modal('No weapons equipped', [h('p', 'You are about to go down there with nothing. Take the free starter kit, or go back and equip something.')], [['Go back'], ['Take free kit', () => { this.takeFreeKit(); }, 'primary'], ['Deploy anyway', fn, 'danger']]);
        return;
      }
      fn();
    };
    main.appendChild(h('div.row.mt',
      btn(`Deploy solo · ${b.name}`, () => guard(() => app.soloRaid(this.biome)), 'primary big'),
    ));
    main.appendChild(h('div.small.muted.mt', 'Solo: quieter runs, but hatch still needs a Hatch Key. You die instantly at 0 HP.'));
    const code = h('input.field', { value: this.joinCode, placeholder: 'ROOM CODE', maxLength: 5, style: { width: '180px' }, onInput: (e) => { this.joinCode = e.target.value; } });
    main.appendChild(h('div.row.mt', { style: { marginTop: '18px' } },
      btn('Host a room', () => guard(() => app.lobby('host')), 'big'),
      code,
      btn('Join', () => guard(() => { if (this.joinCode.trim().length < 4) { toast('Enter a room code'); return; } app.lobby('join', this.joinCode.trim()); }), 'big'),
    ));
    main.appendChild(h('div.small.muted.mt', 'Online: up to 4 crawlers per raid over peer-to-peer WebRTC. Same team = squad (shared extraction, revives). Different teams = rivals (PvP, loot their bodies). The host picks the biome.'));

    side.appendChild(h('h2', 'Loadout check'));
    const stats = computeStats(this.d, inv);
    const weight = inv.totalWeight();
    const rows = [
      ['Primary', inv.eq.primary ? itemName(inv.eq.primary) : '-'],
      ['Secondary', inv.eq.secondary ? itemName(inv.eq.secondary) : '-'],
      ['Melee', inv.eq.melee ? itemName(inv.eq.melee) : 'NONE (cannot force jammed doors)'],
      ['Kit', inv.kitDef().name],
      ['Shield', inv.eq.shield ? `${itemName(inv.eq.shield)} (${ITEMS[inv.eq.shield.id].capacity})` : 'none'],
      ['Tools', [inv.eq.tool1, inv.eq.tool2].filter(Boolean).map(itemName).join(', ') || 'none'],
      ['Safe pocket', inv.eq.safe ? itemName(inv.eq.safe) : this.hasLoaner() ? 'disabled (loaner)' : 'empty'],
      ['Bag', `${inv.bag.length}/${inv.slots()} slots`],
      ['Weight', `${weight.toFixed(1)}/${inv.weightCap()} kg${weight > inv.weightCap() ? ' OVER' : ''}`],
      ['Health / Mana', `${stats.hp} / ${stats.mana}`],
    ];
    for (const [k, v] of rows) side.appendChild(h('div.stat', h('span', k), h('b', v)));
    const ammoNeeds = [inv.eq.primary, inv.eq.secondary].filter((w) => w && ITEMS[w.id].type === 'gun').map((w) => ITEMS[w.id].stats.ammo);
    for (const a of new Set(ammoNeeds)) side.appendChild(h('div.stat', h('span', `${a} ammo`), h('b', { cls: inv.ammoCount(a) ? '' : 'red' }, inv.ammoCount(a))));
    side.appendChild(h('div.small.muted.mt', 'Everything you carry in is lost on death, except the Safe Pocket. Extract to keep it all, plus what you found.'));
  }
}
