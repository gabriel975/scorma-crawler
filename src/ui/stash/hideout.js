/* eslint-disable no-unused-vars -- shared stash mixin preamble */
import { h, btn, clear, credits, toast } from '../dom.js';
import { sfx } from '../../systems/sfx.js';
import { save } from '../../systems/save.js';
import {
  HIDEOUT_UPGRADES,
  HIDEOUT_DECORATIONS,
  BOSS_TROPHY_IDS,
  hideoutSlotKeys,
} from '../../data/hideout.js';
import {
  upgradeState,
  purchaseHideoutUpgrade,
  purchaseDecoration,
  placeDecoration,
  ownsDecoration,
  getHideout,
} from '../../systems/hideout.js';
import { iconUrl } from '../../gen/textures.js';
import { app } from '../../app.js';
import { broadcastHideoutChange } from '../hideout/hideoutBridge.js';
import { net as liveNet } from '../../net/net.js';

function trophyThumb(texKey, size = 64) {
  const game = app.game;
  if (!game?.textures?.exists(texKey)) return '';
  const img = game.textures.get(texKey).getSourceImage();
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx || !img) return '';
  ctx.imageSmoothingEnabled = false;
  const iw = img.width || img.naturalWidth || 44;
  const ih = img.height || img.naturalHeight || 44;
  const s = Math.min(size / iw, size / ih) * 0.88;
  ctx.drawImage(img, (size - iw * s) / 2, (size - ih * s) / 2, iw * s, ih * s);
  return c.toDataURL();
}

/** @param {object} proto */
export function applyHideout(proto) {
  Object.assign(proto, {
  renderHideoutPanel() {
    if (!this.hideoutPanelOpen) return null;
    const wrap = h('div.hideout-panel');
    const tabs = ['upgrades', 'decorations', 'trophies'];
    const sub = tabs.includes(this.hideoutSubTab) ? this.hideoutSubTab : 'upgrades';
    const head = h('div.hideout-panel-head',
      h('h2', 'Hideout'),
      btn('×', () => {
        sfx.play('ui');
        this.hideoutPanelOpen = false;
        this.decorateMode = false;
        this.render();
      }, 'small ghost'),
    );
    const tabRow = h('div.filter-row', tabs.map((t) => btn(
      t.charAt(0).toUpperCase() + t.slice(1),
      () => { this.hideoutSubTab = t; this.render(); },
      `small${sub === t ? ' active' : ''}`,
    )));
    const body = h('div.hideout-panel-body', { 'data-scroll': 'hideout-panel' });
    if (sub === 'upgrades') body.appendChild(this.renderHideoutUpgrades());
    else if (sub === 'decorations') body.appendChild(this.renderHideoutDecor());
    else body.appendChild(this.renderHideoutTrophies());
    wrap.append(head, tabRow, body);
    return wrap;
  },

  renderHideoutUpgrades() {
    const box = h('div');
    const hdata = getHideout(this.d);
    const hostView = liveNet?.connected && !liveNet.isHost;
    box.appendChild(h('div.small.muted', hostView
      ? 'Guests upgrade their own hideout; the walkable scene shows the host layout.'
      : 'Permanent upgrades — materials from stash + credits.'));
    for (const u of HIDEOUT_UPGRADES) {
      const owned = !!hdata.upgrades[u.id];
      const st = upgradeState(u.id, this.d);
      const matLine = Object.entries(u.mats).map(([id, q]) => `${id.replace('mat_', '')} ${q}`).join(', ');
      const row = h('div.list-item', { cls: owned ? 'disabled' : '' },
        h('span.n', u.label, owned ? h('span.gold', ' · Owned') : null),
        h('div.tiny.muted', `${u.credits} credits · ${matLine}`),
        owned ? null : btn('Purchase', () => {
          if (hostView) { toast('Switch to your solo hideout or host to change the party scene'); return; }
          const res = purchaseHideoutUpgrade(u.id);
          if (!res.ok) { sfx.play('deny'); toast(res.reason || 'Cannot purchase'); return; }
          sfx.play('ui');
          toast(`Unlocked ${u.label}`);
          broadcastHideoutChange();
          this.render();
        }, st.ok ? 'small primary' : 'small'),
      );
      row.querySelector('button')?.toggleAttribute('disabled', !st.ok);
      box.appendChild(row);
    }
    return box;
  },

  renderHideoutDecor() {
    const box = h('div');
    const hdata = getHideout(this.d);
  if (this.hideoutDecorPick == null && hdata.decorOwned.length) {
      this.hideoutDecorPick = hdata.decorOwned[0];
    }
    box.appendChild(h('div.small.muted', `Style Tokens: ✦ ${this.d.styleTokens}`));
    box.appendChild(btn(this.decorateMode ? 'Done decorating' : 'Tap slots on map', () => {
      this.decorateMode = !this.decorateMode;
      this.render();
    }, 'small mt'));
    if (this.decorateMode) {
      box.appendChild(h('div.tiny.muted.mt', 'Select owned decor, then tap a matching slot in the hideout or use Place below.'));
    }
    if (hdata.decorOwned.length) {
      box.appendChild(h('h3.mt', 'Owned'));
      const pickRow = h('div.craft-batch-row');
      for (const id of hdata.decorOwned) {
        const def = HIDEOUT_DECORATIONS.find((d) => d.id === id);
        pickRow.appendChild(btn(def?.label || id, () => {
          this.hideoutDecorPick = id;
          this.decorateMode = true;
          this.render();
        }, `small${this.hideoutDecorPick === id ? ' active' : ''}`));
      }
      box.appendChild(pickRow);
    }
    const slots = hideoutSlotKeys(hdata);
    box.appendChild(h('h3.mt', 'Slots'));
    for (const slot of slots) {
      const placed = hdata.decorPlaced[slot] || null;
      const kind = slot.includes('_w') ? 'wall' : 'floor';
      const pick = this.hideoutDecorPick;
      const pickDef = pick ? HIDEOUT_DECORATIONS.find((d) => d.id === pick) : null;
      const canPlace = pickDef && pickDef.kind === kind && !placed;
      box.appendChild(h('div.list-item',
        h('span.n', slot, h('span.tiny.muted', ` · ${kind}${placed ? ` · ${placed}` : ' · empty'}`)),
        placed ? btn('Remove', () => {
          placeDecoration(slot, null);
          broadcastHideoutChange();
          this.render();
        }, 'small ghost') : null,
        canPlace ? btn('Place', () => {
          const res = placeDecoration(slot, pick);
          if (!res.ok) { sfx.play('deny'); toast('Cannot place'); return; }
          sfx.play('ui');
          broadcastHideoutChange();
          this.render();
        }, 'small primary') : null,
      ));
    }
    box.appendChild(h('h3.mt', 'Shop'));
    for (const d of HIDEOUT_DECORATIONS) {
      const owned = ownsDecoration(d.id, this.d);
      box.appendChild(h('div.list-item',
        h('span.n', d.label, h('span.tiny.muted', ` · ${d.cost} ✦ · ${d.kind}`)),
        owned ? h('span.gold', 'Owned') : btn('Buy', () => {
          const res = purchaseDecoration(d.id);
          if (!res.ok) { sfx.play('deny'); toast(res.reason === 'tokens' ? 'Not enough Style Tokens' : 'Cannot buy'); return; }
          sfx.play('ui');
          toast(`Unlocked ${d.label}`);
          this.render();
        }, 'small'),
      ));
    }
    return box;
  },

  renderHideoutTrophies() {
    const box = h('div');
    const hdata = getHideout(this.d);
    const tex = {
      drill_colossus: 'e_drill_colossus',
      rootmother: 'e_rootmother',
      tomb_lich: 'e_tomb_lich',
      aethelgard: 'e_aethelgard',
    };
    const grid = h('div.hideout-trophy-grid');
    for (const id of BOSS_TROPHY_IDS) {
      const count = hdata.trophies[id] || 0;
      const earned = count > 0;
      const card = h('div.hideout-trophy-card', { cls: earned ? 'earned' : '' });
      if (count >= 10) card.classList.add('gold-bright');
      else if (count >= 5) card.classList.add('gold-trim');
      const thumb = trophyThumb(tex[id], 64);
      const img = h('img', {
        src: thumb || iconUrl('mt_scrap', 4),
        alt: id,
        style: { imageRendering: 'pixelated', opacity: earned ? 1 : 0.25, width: '64px', height: '64px' },
      });
      card.appendChild(img);
      card.appendChild(h('div.small', id.replace(/_/g, ' ')));
      card.appendChild(h('div.tiny.muted', earned ? `Defeats: ${count}` : 'Unearned'));
      grid.appendChild(card);
    }
    box.appendChild(grid);
    return box;
  },
  });
}