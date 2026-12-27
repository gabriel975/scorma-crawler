// @ts-check
import {
  h, btn, clear, overlayRoot, toast, closeTopOverlay,
} from './dom.js';
import { save } from '../systems/save.js';
import { sfx } from '../systems/sfx.js';
import {
  COSMETIC_SLOTS, cosmeticsForSlot, cosmeticThumbKey, getCosmetic, DEFAULT_COSMETICS,
} from '../data/cosmetics.js';
import {
  cosmeticPrice, ownsCosmetic, purchaseCosmetic, equipCosmeticSlot,
} from '../systems/cosmeticsShop.js';
import { iconUrl } from '../gen/textures.js';
import { playerPortrait, invalidatePlayerPortraits } from './stash/constants.js';
import { appearanceFromSave } from '../gen/appearance.js';
import { net as liveNet } from '../net/net.js';

const SLOT_LABELS = {
  outfit: 'Outfit',
  hat: 'Hat',
  aura: 'Aura',
  weaponSkin: 'Weapon Skin',
};

/**
 * @param {{ onClose?: () => void, onChanged?: () => void }} [opts]
 */
export function showCosmeticsScreen(opts = {}) {
  const d = save.data;
  let tab = /** @type {import('../data/cosmetics.js').CosmeticSlot} */ ('outfit');
  /** @type {Record<string, string>} */
  let preview = { ...DEFAULT_COSMETICS, ...d.cosmetics };

  const root = overlayRoot('cosmetics-overlay');
  const panel = h('div.panel.cosmetics-panel');
  root.appendChild(panel);

  const syncNet = () => {
    const n = liveNet?.connected ? liveNet : null;
    n?.syncAppearance?.();
    invalidatePlayerPortraits();
    opts.onChanged?.();
  };

  const render = () => {
    clear(panel);
    panel.appendChild(h('div.cosmetics-header',
      h('h2', 'Cosmetics'),
      h('div.cosmetics-tokens', h('span.gold', `✦ ${d.styleTokens} Style Tokens`)),
      btn('Close', () => { closeTopOverlay(); opts.onClose?.(); }, 'ghost small'),
    ));

    const tabs = h('div.cosmetics-tabs');
    for (const slot of COSMETIC_SLOTS) {
      tabs.appendChild(h('button.cosmetics-tab', {
        type: 'button',
        cls: tab === slot ? 'active' : '',
        onClick: () => { tab = slot; sfx.play('ui'); render(); },
      }, SLOT_LABELS[slot]));
    }
    panel.appendChild(tabs);

    const previewWrap = h('div.cosmetics-preview',
      h('div.small.muted', 'Live preview'),
      h('img.cosmetics-preview-img', {
        src: playerPortrait({ ...appearanceFromSave(), cos: preview }),
        alt: '',
        width: 128,
        height: 128,
        draggable: false,
      }),
    );
    panel.appendChild(previewWrap);

    const grid = h('div.cosmetics-grid');
    for (const def of cosmeticsForSlot(tab)) {
      const owned = ownsCosmetic(d, def.id);
      const price = cosmeticPrice(def.id);
      const equipped = d.cosmetics[tab] === def.id;
      const selected = preview[tab] === def.id;
      const thumb = cosmeticThumbKey(def.id);
      const cell = h('div.cosmetics-cell', {
        cls: [
          selected ? 'selected' : '',
          !owned ? 'locked' : '',
          equipped ? 'equipped' : '',
        ].filter(Boolean).join(' '),
        title: def.desc || def.name,
        onClick: () => {
          preview = { ...preview, [tab]: def.id };
          sfx.play('select');
          render();
        },
      });
      if (thumb) {
        cell.appendChild(h('img.cosmetics-thumb', { src: iconUrl(thumb, 4), alt: '', draggable: false }));
      } else {
        cell.appendChild(h('div.cosmetics-thumb.none', '∅'));
      }
      cell.appendChild(h('div.cosmetics-cell-name', def.name));
      if (!owned && price > 0) {
        cell.appendChild(h('div.cosmetics-price', `${price} ✦`));
      }
      grid.appendChild(cell);
    }
    panel.appendChild(grid);

    const cur = getCosmetic(preview[tab], tab);
    const ownedPreview = ownsCosmetic(d, cur.id);
    const actions = h('div.cosmetics-actions');
    actions.appendChild(btn('None', () => {
      const noneId = DEFAULT_COSMETICS[tab];
      preview = { ...preview, [tab]: noneId };
      if (equipCosmeticSlot(d, tab, noneId)) {
        save.commit();
        syncNet();
        sfx.play('ui');
      }
      render();
    }, 'small ghost'));

    if (!ownedPreview && !cur.none) {
      const price = cosmeticPrice(cur.id);
      actions.appendChild(btn(`Buy (${price} ✦)`, () => {
        const res = purchaseCosmetic(d, cur.id);
        if (!res.ok) {
          toast(res.reason === 'funds' ? 'Not enough Style Tokens' : 'Cannot purchase');
          sfx.play('deny');
          return;
        }
        save.commit();
        sfx.play('buy');
        toast(`Unlocked ${cur.name}`);
        render();
      }, 'primary'));
    }

    actions.appendChild(btn('Equip', () => {
      if (!equipCosmeticSlot(d, tab, cur.id)) {
        toast(cur.none ? 'Cleared slot' : 'Unlock this cosmetic first');
        sfx.play('deny');
        return;
      }
      save.commit();
      syncNet();
      sfx.play('select');
      toast(`Equipped ${cur.name}`);
      render();
    }, 'primary'));

    panel.appendChild(actions);
    panel.appendChild(h('div.small.muted.cosmetics-hint',
      'Style Tokens are earned once when you claim quest rewards. Locked looks can be previewed before buying.',
    ));
  };

  render();
  return root;
}