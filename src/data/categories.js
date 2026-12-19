// Shared item categories for stash filters, trader sections, and crafting.
// Derived from item type + tags (and use.throw for throwables).
// Loadouts keep the legacy `kits` filter id so existing UI callers still match.

export const STASH_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'weapons', label: 'Weapons' },
  { id: 'ammo', label: 'Ammo' },
  { id: 'materials', label: 'Materials' },
  { id: 'kits', label: 'Loadouts' },
  { id: 'quickUse', label: 'Quick Use' },
];

export const TRADER_SECTIONS = [
  { id: 'ammo', label: 'Ammo' },
  { id: 'consumables', label: 'Consumables' },
  { id: 'throwables', label: 'Throwables' },
  { id: 'tools', label: 'Tools' },
  { id: 'weapons', label: 'Weapons' },
  { id: 'shields', label: 'Shields' },
  { id: 'kits', label: 'Loadouts' },
];

/** Crafting section order. Gear was split into the later entries. */
export const CRAFT_CATS = [
  'Supplies', 'Ammo', 'Loadouts', 'Mods', 'Runes', 'Shields',
  'Weapons', 'Throwables', 'Tools', 'Drones', 'Keys', 'Other',
];

const DRONE_TYPES = new Set(['drone', 'drone_module', 'drone_attach', 'drone_mod_attach']);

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
    case 'mod': return 'mods';
    case 'rune': return 'runes';
    case 'key': return 'keys';
    case 'drone':
    case 'drone_module':
    case 'drone_attach':
    case 'drone_mod_attach':
      return 'drones';
    default:
      if (DRONE_TYPES.has(def.type)) return 'drones';
      return 'other';
  }
}

/** Stash / sell filter match. Melee counts as Weapons; tools and drones sit under Quick Use. */
export function matchesStashFilter(def, filterId) {
  if (!filterId || filterId === 'all') return true;
  if (!def) return false;
  if (filterId === 'weapons') return def.type === 'gun' || def.type === 'magic' || def.type === 'melee';
  if (filterId === 'quickUse') {
    const cat = itemCategory(def);
    return cat === 'consumables' || cat === 'throwables' || def.type === 'tool' || cat === 'drones';
  }
  if (filterId === 'ammo') return itemCategory(def) === 'ammo';
  if (filterId === 'materials') return itemCategory(def) === 'materials';
  if (filterId === 'kits' || filterId === 'loadouts') return itemCategory(def) === 'kits';
  return itemCategory(def) === filterId;
}

/** Trader buy-section for a stock item. Mods/runes fold into Weapons (no Mods section on trader). */
export function traderSection(def) {
  const cat = itemCategory(def);
  if (cat === 'mods' || cat === 'runes') return 'weapons';
  if (TRADER_SECTIONS.some((s) => s.id === cat)) return cat;
  return null;
}

/** Crafting category for a recipe, from its output item when cat is missing/legacy Gear. */
export function craftCategoryForRecipe(recipe, outDef) {
  if (recipe?.cat && recipe.cat !== 'Gear' && recipe.cat !== 'Kits') return recipe.cat;
  if (recipe?.cat === 'Kits') return 'Loadouts';
  const cat = itemCategory(outDef);
  if (cat === 'shields') return 'Shields';
  if (cat === 'weapons' || outDef?.type === 'melee') return 'Weapons';
  if (cat === 'throwables') return 'Throwables';
  if (cat === 'tools') return 'Tools';
  if (cat === 'mods') return 'Mods';
  if (cat === 'runes') return 'Runes';
  if (cat === 'kits') return 'Loadouts';
  if (cat === 'drones') return 'Drones';
  if (cat === 'keys') return 'Keys';
  if (cat === 'ammo') return 'Ammo';
  if (cat === 'consumables') return 'Supplies';
  return 'Other';
}
