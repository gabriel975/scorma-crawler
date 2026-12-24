import { ARMOR_CLASSES } from '../../data/armor.js';
import { spriteUrl } from '../../gen/textures.js';
import { PLAYER } from '../../gen/sprites.js';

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
export function playerPortrait() {
  if (!playerPortraitUrl) playerPortraitUrl = spriteUrl(PLAYER.down, 6);
  return playerPortraitUrl;
}
