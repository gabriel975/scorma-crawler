// Shared item categories for stash filters, trader sections, and crafting.
// Derived from item type + tags (and use.throw for throwables).

export const STASH_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'weapons', label: 'Weapons' },
  { id: 'ammo', label: 'Ammo' },
  { id: 'materials', label: 'Materials' },
  { id: 'kits', label: 'Kits' },
  { id: 'quickUse', label: 'Quick Use' },
];

export const TRADER_SECTIONS = [
  { id: 'ammo', label: 'Ammo' },
  { id: 'consumables', label: 'Consumables' },
  { id: 'throwables', label: 'Throwables' },
  { id: 'tools', label: 'Tools' },
  { id: 'weapons', label: 'Weapons' },
  { id: 'shields', label: 'Shields' },
  { id: 'kits', label: 'Kits' },
];

/** Crafting section order. Gear was split into the later entries. */
export const CRAFT_CATS = ['Supplies', 'Ammo', 'Kits', 'Mods', 'Shields', 'Weapons', 'Throwables', 'Tools', 'Other'];

/**
 * Canonical category id for an item def.
 * Tags: 'throwable' forces throwables; otherwise type / use.throw decide.
 */
export function itemCategory(def) {
  if (!def) return 'other';
  const tags = def.tags || [];
  if (tags.includes('throwable') || def.use?.throw) return 'throwables';
  switch (def.type) {
    case 'ammo': return 'ammo';
    case 'consumable': return 'consumables';
    case 'gun':
    case 'magic': return 'weapons';
    case 'melee':
    case 'tool': return 'tools';
    case 'shield': return 'shields';
    case 'kit': return 'kits';
    case 'material': return 'materials';
    case 'mod':
    case 'rune': return 'mods';
    default: return 'other';
  }
}

/** Stash / sell filter match. Melee counts as Weapons; tools sit under Quick Use. */
export function matchesStashFilter(def, filterId) {
  if (!filterId || filterId === 'all') return true;
  if (!def) return false;
  if (filterId === 'weapons') return def.type === 'gun' || def.type === 'magic' || def.type === 'melee';
  if (filterId === 'quickUse') {
    const cat = itemCategory(def);
    return cat === 'consumables' || cat === 'throwables' || def.type === 'tool';
  }
  if (filterId === 'ammo') return itemCategory(def) === 'ammo';
  if (filterId === 'materials') return itemCategory(def) === 'materials';
  if (filterId === 'kits') return itemCategory(def) === 'kits';
  return itemCategory(def) === filterId;
}

/** Trader buy-section for a stock item. Mods/runes fold into Weapons (no Mods section on trader). */
export function traderSection(def) {
  const cat = itemCategory(def);
  if (cat === 'mods') return 'weapons';
  if (TRADER_SECTIONS.some((s) => s.id === cat)) return cat;
  return null;
}

/** Crafting category for a recipe, from its output item when cat is missing/legacy Gear. */
export function craftCategoryForRecipe(recipe, outDef) {
  if (recipe.cat && recipe.cat !== 'Gear') return recipe.cat;
  const cat = itemCategory(outDef);
  if (cat === 'shields') return 'Shields';
  if (cat === 'weapons' || outDef?.type === 'melee') return 'Weapons';
  if (cat === 'throwables') return 'Throwables';
  if (cat === 'tools') return 'Tools';
  if (cat === 'mods') return 'Mods';
  if (cat === 'kits') return 'Kits';
  if (cat === 'ammo') return 'Ammo';
  if (cat === 'consumables') return 'Supplies';
  return 'Other';
}
