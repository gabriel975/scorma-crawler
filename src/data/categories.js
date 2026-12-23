// @ts-check
// Shared item categories for stash filters, trader sections, and crafting.
// Derived from item type + tags (and use.throw for throwables).

export const STASH_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'weapons', label: 'Weapons' },
  { id: 'ammo', label: 'Ammo' },
  { id: 'materials', label: 'Materials' },
  { id: 'kits', label: 'Loadouts' },
  { id: 'armor', label: 'Armor' },
  { id: 'gems', label: 'Gems' },
  { id: 'quickUse', label: 'Quick Use' },
];

export const TRADER_SECTIONS = [
  { id: 'ammo', label: 'Ammo' },
  { id: 'quickUse', label: 'Quick Use' },
  { id: 'weapons', label: 'Weapons' },
  { id: 'armor', label: 'Armor' },
  { id: 'kits', label: 'Loadouts' },
  { id: 'materials', label: 'Materials' },
];

/** Crafting section order. */
export const CRAFT_CATS = [
  'Quick Use', 'Drones', 'Ammo', 'Materials', 'Loadouts', 'Armor', 'Guns', 'Magic',
  'Attachments', 'Runes', 'Keys', 'Other',
];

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
    case 'drone': return 'drones';
    case 'drone_mod':
    case 'drone_att':
    case 'drone_matt': return 'drones';
    case 'armor': return 'armor';
    case 'gem': return 'gems';
    case 'kit': return 'kits';
    case 'material': return 'materials';
    case 'blueprint': return 'blueprints';
    case 'mod': return 'mods';
    case 'rune': return 'runes';
    case 'key': return 'keys';
    default:
      if (def.id?.startsWith('drone_')) return 'drones';
      return 'other';
  }
}

/** Stash / sell filter match. Crowbar counts as Weapons; tools/drones sit under Quick Use. */
export function matchesStashFilter(def, filterId) {
  if (!filterId || filterId === 'all') return true;
  if (!def) return false;
  if (filterId === 'weapons') return def.type === 'gun' || def.type === 'magic' || def.type === 'melee';
  if (filterId === 'quickUse') {
    const cat = itemCategory(def);
    return cat === 'consumables' || cat === 'throwables' || def.type === 'tool' || def.type === 'drone';
  }
  if (filterId === 'ammo') return itemCategory(def) === 'ammo';
  if (filterId === 'materials') {
    // Blueprints sit with materials in stash filters so they are easy to find for Learn / sell.
    return itemCategory(def) === 'materials' || itemCategory(def) === 'blueprints';
  }
  if (filterId === 'kits') return itemCategory(def) === 'kits';
  if (filterId === 'armor') return itemCategory(def) === 'armor';
  if (filterId === 'gems') return itemCategory(def) === 'gems';
  return itemCategory(def) === filterId;
}

/** Trader buy-section for a stock item. Mods/runes fold into Weapons (no Mods section on trader). */
export function traderSection(def) {
  const cat = itemCategory(def);
  // Trader never sells keys, drones, or Blueprints.
  if (cat === 'keys' || cat === 'drones' || cat === 'blueprints') return null;
  if (cat === 'mods' || cat === 'runes') return 'weapons';
  if (def?.type === 'melee') return 'weapons';
  if (cat === 'consumables' || cat === 'throwables' || cat === 'tools') return 'quickUse';
  if (TRADER_SECTIONS.some((s) => s.id === cat)) return cat;
  return null;
}

/** Crafting category for a recipe, from its output item when cat is missing/legacy Gear. */
export function craftCategoryForRecipe(recipe, outDef) {
  const c = craftCategoryRaw(recipe, outDef);
  return QUICK_USE_CRAFT.has(c) ? 'Quick Use' : c;
}

/** Legacy / granular craft categories that now live under the single Quick Use section. */
const QUICK_USE_CRAFT = new Set(['Supplies', 'Throwables', 'Tools', 'Quick Use']);

function craftCategoryRaw(recipe, outDef) {
  const legacy = { Kits: 'Loadouts', Mods: 'Attachments', Weapons: outDef?.type === 'magic' ? 'Magic' : 'Guns', Gear: null };
  if (recipe.cat && recipe.cat !== 'Gear') return legacy[recipe.cat] || recipe.cat;
  const cat = itemCategory(outDef);
  if (cat === 'armor' || cat === 'gems') return 'Armor';
  if (outDef?.type === 'gun') return 'Guns';
  if (outDef?.type === 'magic') return 'Magic';
  if (cat === 'throwables') return 'Throwables';
  if (cat === 'tools') return outDef?.type === 'melee' ? 'Guns' : 'Tools';
  if (cat === 'mods') return 'Attachments';
  if (cat === 'runes') return 'Runes';
  if (cat === 'kits') return 'Loadouts';
  if (cat === 'ammo') return 'Ammo';
  if (cat === 'consumables') return 'Supplies';
  if (cat === 'materials') return 'Materials';
  if (cat === 'drones') return 'Drones';
  if (cat === 'keys') return 'Keys';
  return 'Other';
}
