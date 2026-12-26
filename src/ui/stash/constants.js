import { ARMOR_CLASSES } from '../../data/armor.js';
import { spriteUrl } from '../../gen/textures.js';
import { PLAYER } from '../../gen/sprites.js';
import { sanitizeCosmetics, DEFAULT_COSMETICS } from '../../data/cosmetics.js';
import { save } from '../../systems/save.js';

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
];

let playerPortraitUrl = null;
let playerPortraitKey = '';

/** High-detail stylized vector player portrait (128×128+), with equipped cosmetics. */
export function playerPortrait() {
  const cos = sanitizeCosmetics(save.data?.cosmetics || DEFAULT_COSMETICS);
  const key = `${cos.outfit}|${cos.hat}|${cos.aura}|${cos.weaponSkin}`;
  if (!playerPortraitUrl || playerPortraitKey !== key) {
    playerPortraitKey = key;
    // scale 8 → crisp native vector portrait (no blurry upscale, no yellow box glow)
    playerPortraitUrl = spriteUrl(PLAYER.down, 8, { key: 'player_down', cosmetics: cos });
  }
  return playerPortraitUrl;
}
