import { ARMOR_CLASSES } from '../../data/armor.js';
import { spriteUrl } from '../../gen/textures.js';
import { PLAYER } from '../../gen/sprites.js';
import { sanitizeCosmetics, DEFAULT_COSMETICS } from '../../data/cosmetics.js';
import { save } from '../../systems/save.js';
import {
  appearanceFromSave,
  portraitOptsFromAppearance,
} from '../../gen/appearance.js';

export const TYPE_ORDER = ['gun', 'magic', 'melee', 'kit', 'armor', 'gem', 'tool', 'mod', 'rune', 'consumable', 'ammo', 'key', 'blueprint', 'material', 'lore'];
export const TRADER_STOCK_VER = 6;
export const ARMOR_CLASS_FILTERS = [
  { id: 'all', label: 'All classes' },
  ...Object.values(ARMOR_CLASSES).map((c) => ({ id: c.id, label: c.name })),
];
export const NAV_TABS = [
  ['lobby', 'Lobby'],
  ['loadout', 'Stash'],
  ['trader', 'Trader'],
  ['crafting', 'Crafting'],
  ['attributes', 'Skills'],
  ['journal', 'Journal'],
  ['quests', 'Quests'],
  ['cosmetics', 'Cosmetics'],
];

/** @type {Map<string, string>} */
const portraitCache = new Map();

/**
 * High-detail stylized vector player portrait with armor layers + cosmetics.
 * @param {import('../../gen/appearance.js').Appearance|object|null} [appearance]
 */
export function playerPortrait(appearance = null) {
  const app = appearance || appearanceFromSave();
  const cos = sanitizeCosmetics(app.cos || save.data?.cosmetics || DEFAULT_COSMETICS);
  const opts = portraitOptsFromAppearance({ ...app, cos });
  const key = [
    cos.outfit, cos.hat, cos.aura, cos.weaponSkin,
    opts.helmetSet || '-', opts.vestSet || '-', opts.bootsSet || '-',
    opts.helmetDmg ? 1 : 0, opts.vestDmg ? 1 : 0, opts.bootsDmg ? 1 : 0,
  ].join('|');
  let url = portraitCache.get(key);
  if (!url) {
    url = spriteUrl(PLAYER.down, 8, { key: 'player_down', cosmetics: opts });
    portraitCache.set(key, url);
    // Cap cache
    if (portraitCache.size > 64) {
      const first = portraitCache.keys().next().value;
      portraitCache.delete(first);
    }
  }
  return url;
}

/** Invalidate local portrait cache (after equip / repair). */
export function invalidatePlayerPortraits() {
  portraitCache.clear();
}
