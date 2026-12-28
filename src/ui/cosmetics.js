// @ts-check
import {
  h, btn, clear, overlayRoot, toast, closeTopOverlay, pushOverlay,
} from './dom.js';
import { save } from '../systems/save.js';
import { sfx } from '../systems/sfx.js';
import {
  COSMETIC_SLOTS, cosmeticsForSlot, cosmeticThumbKey, getCosmetic, DEFAULT_COSMETICS,
} from '../data/cosmetics.js';
import {
  cosmeticPrice, ownsCosmetic, purchaseCosmetic, equipCosmeticSlot,
} from '../systems/cosmeticsShop.js';
import { iconUrl, spriteUrl } from '../gen/textures.js';
import { invalidatePlayerPortraits } from './stash/constants.js';
import { appearanceFromSave, portraitOptsFromAppearance } from '../gen/appearance.js';
import { PLAYER } from '../gen/sprites.js';
import { net as liveNet } from '../net/net.js';

const SLOT_LABELS = {
  outfit: 'Outfit',
  hat: 'Hat',
  aura: 'Aura',
  weaponSkin: 'Weapon Skin',
};

/** @param {Record<string, string>} previewCos */
function previewPortraitSrc(previewCos) {
  const opts = portraitOptsFromAppearance({
    ...appearanceFromSave(),
    cos: previewCos,
  });
  const cacheKey = `cos_prev_${opts.outfit}_${opts.hat}_${opts.aura}_${opts.weaponSkin}`;
  return spriteUrl(PLAYER.down, 12, { key: cacheKey, cosmetics: opts });
}

/**
 * Cosmetics UI mounted in a panel (stash tab or overlay).
 * @param {HTMLElement} panel
 * @param {{
 *   onChanged?: () => void,
 *   onClose?: () => void,
 *   showClose?: boolean,
 *   getSlotTab?: () => import('../data/cosmetics.js').CosmeticSlot,
 *   setSlotTab?: (slot: import('../data/cosmetics.js').CosmeticSlot) => void,
 * }} [opts]
 */
export function mountCosmeticsPanel(panel, opts = {}) {
  const d = save.data;
  const showClose = opts.showClose !== false;
  /** @type {Record<string, string>} */
  let preview = { ...DEFAULT_COSMETICS, ...d.cosmetics };

  const syncNet = () => {
    const n = liveNet?.connected ? liveNet : null;
    n?.syncAppearance?.();
    invalidatePlayerPortraits();
    opts.onChanged?.();
  };

  const render = () => {
    clear(panel);
    const headerChildren = [
      h('h2', 'Cosmetics'),
      h('div.cosmetics-tokens', h('span.gold', `✦ ${d.styleTokens} Style Tokens`)),
    ];
    if (showClose) {
      headerChildren.push(btn('Close', () => {
        closeTopOverlay();
        opts.onClose?.();
      }, 'ghost small'));
    }
    panel.appendChild(h('div.cosmetics-header', ...headerChildren));

    const body = h('div.cosmetics-body');
    const left = h('div.cosmetics-left');
    const right = h('div.cosmetics-right');

    let tab = opts.getSlotTab?.() || /** @type {import('../data/cosmetics.js').CosmeticSlot} */ ('outfit');

    const tabs = h('div.cosmetics-tabs');
    for (const slot of COSMETIC_SLOTS) {
      tabs.appendChild(h('button.cosmetics-tab', {
        type: 'button',
        cls: tab === slot ? 'active' : '',
        onClick: () => {
          tab = slot;
          opts.setSlotTab?.(slot);
          sfx.play('ui');
          render();
        },
      }, SLOT_LABELS[slot]));
    }
    left.appendChild(tabs);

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
    left.appendChild(grid);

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
    left.appendChild(actions);

    right.appendChild(h('div.small.muted', 'Live preview'));
    right.appendChild(h('div.cosmetics-preview-frame',
      h('img.cosmetics-preview-img', {
        src: previewPortraitSrc(preview),
        alt: '',
        width: 176,
        height: 176,
        draggable: false,
      }),
    ));

    body.appendChild(left);
    body.appendChild(right);
    panel.appendChild(body);

    panel.appendChild(h('div.small.muted.cosmetics-hint',
      'Style Tokens are earned once when you claim quest rewards. Locked looks can be previewed before buying.',
    ));
  };

  render();
}

/**
 * @param {{ onClose?: () => void, onChanged?: () => void }} [opts]
 */
export function showCosmeticsScreen(opts = {}) {
  const stashBody = () => document.querySelector('.stash-body');

  const root = overlayRoot('cosmetics-overlay');
  const panel = h('div.panel.cosmetics-panel');
  root.appendChild(panel);

  const dismiss = () => {
    stashBody()?.classList.remove('cosmetics-open');
    opts.onClose?.();
  };
  pushOverlay(root, dismiss);
  stashBody()?.classList.add('cosmetics-open');

  mountCosmeticsPanel(panel, { ...opts, showClose: true, onClose: dismiss });
  return root;
}