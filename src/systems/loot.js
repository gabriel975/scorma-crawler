import { ITEMS, makeItem, allItemsOfType } from '../data/items.js';
import { TIERS, TIER_INDEX } from '../config.js';
import { enemyDef } from '../data/enemies.js';
import { RULES } from '../data/rules.js';

const byType = {};
function pool(type) {
  if (!byType[type]) byType[type] = allItemsOfType(type);
  return byType[type];
}

export function rollTier(rng, quality = 0, luck = 0) {
  const q = quality + luck * (RULES.loot?.luckQualityMul ?? 2);
  const w = [
    Math.max(2, 50 - q * 14),
    Math.max(4, 28 - q * 4),
    14 + q * 8,
    5 + q * 6,
    1.5 + q * 3,
  ];
  const i = TIERS.indexOf(rng.weighted(TIERS.map((t, k) => ({ v: t, w: w[k] }))));
  return TIERS[Math.min(4, Math.max(quality >= 2 ? 2 : 0, i))];
}

function pickOfTier(rng, type, tier, filter = () => true) {
  let cands = pool(type).filter((d) => d.tier === tier && filter(d));
  // walk down tiers if nothing exists at this tier
  let ti = TIER_INDEX[tier];
  while (!cands.length && ti > 0) {
    ti--;
    cands = pool(type).filter((d) => d.tier === TIERS[ti] && filter(d));
  }
  while (!cands.length && ti < 4) {
    ti++;
    cands = pool(type).filter((d) => d.tier === TIERS[ti] && filter(d));
  }
  return cands.length ? rng.pick(cands) : null;
}

function gearItem(rng, quality, luck) {
  const tier = rollTier(rng, quality, luck);
  const kind = rng.weighted({ gun: 30, magic: 14, mod: 16, rune: 6, kit: 9, shield: 9, tool: 8, melee: 8 });
  let d = pickOfTier(rng, kind, tier, (x) => x.id !== 'kit_basic' && x.id !== 'melee_crowbar');
  if (!d) d = pickOfTier(rng, 'gun', tier);
  const item = makeItem(d.id);
  // Pre-attached mods on higher tier guns
  if (d.type === 'gun' && rng.chance(0.25 + TIER_INDEX[d.tier] * 0.1)) {
    const mods = pool('mod').filter((m) => d.slots.includes(m.modType));
    if (mods.length) item.mods[0] = rng.pick(mods).id;
  }
  if (d.type === 'magic' && rng.chance(0.3)) item.runes[0] = rng.pick(pool('rune')).id;
  return item;
}

function weaponPartItem(rng, quality, luck) {
  const tier = rollTier(rng, quality, luck);
  const kind = rng.weighted({ gun: 45, melee: 25, mod: 22, magic: 8 });
  let d = pickOfTier(rng, kind, tier, (x) => x.id !== 'kit_basic' && x.id !== 'melee_crowbar');
  if (!d) d = pickOfTier(rng, 'gun', tier);
  const item = makeItem(d.id);
  if (d.type === 'gun' && rng.chance(0.2 + TIER_INDEX[d.tier] * 0.1)) {
    const mods = pool('mod').filter((m) => d.slots.includes(m.modType));
    if (mods.length) item.mods[0] = rng.pick(mods).id;
  }
  return item;
}

function ammoItem(rng, mul = 1) {
  const a = rng.weighted({ ammo_light: 30, ammo_rifle: 25, ammo_shell: 18, ammo_fuel: 14, ammo_grenade: 6 });
  const base = { ammo_light: 20, ammo_rifle: 16, ammo_shell: 8, ammo_fuel: 40, ammo_grenade: 2 }[a];
  return makeItem(a, Math.max(1, Math.round(base * rng.float(0.7, 1.4) * mul)));
}

function materialItem(rng, biome, mul = 1) {
  const bias = { mines: { mat_scrap: 30, mat_circuit: 12 }, roots: { mat_fiber: 30, mat_bone: 12 }, tombs: { mat_bone: 24, mat_crystal: 12, mat_void: 3 } }[biome?.id] || {};
  const w = { mat_scrap: 18, mat_cloth: 18, mat_bone: 14, mat_fiber: 14, mat_powder: 10, mat_circuit: 6, mat_crystal: 5, mat_void: 1, ...bias };
  const id = rng.weighted(w);
  return makeItem(id, Math.max(1, Math.round(rng.int(1, 3) * mul)));
}

function consumableItem(rng, quality) {
  const w = { c_bandage: 25, c_cell_s: 22, c_flare: 10, c_mana: 10, c_stim: 8, c_frag: 8, c_antidote: 8, c_medkit: 6 + quality * 4, c_cell_l: 3 + quality * 4, c_smoke: 3 };
  const id = rng.weighted(w);
  return makeItem(id, rng.int(1, 2));
}

function vaultKey(rng) {
  return makeItem('key_vault', 1, { map: rng.pick(['mines', 'roots', 'tombs']) });
}

function hatchKey() {
  return makeItem('key_hatch');
}

function normalizeKind(kind) {
  if (kind === 'crate') return 'main_small';
  if (kind === 'chest') return 'main_big';
  if (kind === 'chest_locked') return 'vault';
  return kind;
}

export function rollContainer(rng, { kind, biome, quality = 0, luck = 0, lootBonus = 0 }) {
  const q = quality + lootBonus;
  const items = [];
  let credits = 0;
  const L = RULES.loot || {};
  const C = RULES.containers || {};
  const k = normalizeKind(kind);

  if (k === 'ammo') {
    const n = rng.int(2, 4);
    for (let i = 0; i < n; i++) items.push(ammoItem(rng, 1.1));
    credits = rng.chance(0.25) ? rng.int(5, 20) : 0;
  } else if (k === 'main_small') {
    const n = rng.int(C.mainSmallMin ?? 1, C.mainSmallMax ?? 2);
    for (let i = 0; i < n; i++) {
      const r = rng.next();
      items.push(r < 0.4 ? ammoItem(rng) : r < 0.75 ? materialItem(rng, biome) : consumableItem(rng, q));
    }
    credits = rng.chance(0.45) ? rng.int(10, 40) : 0;
    if (rng.chance(L.hatchKeyMain ?? 0.08)) items.push(hatchKey());
    if (rng.chance(L.vaultKeyCrate ?? 0.003)) items.push(vaultKey(rng));
  } else if (k === 'main_big') {
    const n = rng.int(C.mainBigMin ?? 2, C.mainBigMax ?? 4);
    items.push(gearItem(rng, q, luck));
    for (let i = 1; i < n; i++) {
      const r = rng.next();
      items.push(r < 0.3 ? ammoItem(rng, 1.3) : r < 0.55 ? materialItem(rng, biome, 1.4) : r < 0.8 ? consumableItem(rng, q) : gearItem(rng, q, luck));
    }
    credits = rng.int(25, 90) + Math.round(q * 30);
    if (rng.chance(0.15)) items.push(makeItem('lore_page'));
    if (rng.chance(L.hatchKeyMain ?? 0.08)) items.push(hatchKey());
    if (rng.chance(L.vaultKeyMain ?? 0.008)) items.push(vaultKey(rng));
  } else if (k === 'breach') {
    const n = rng.int(2, 3);
    items.push(gearItem(rng, q + 0.4, luck));
    for (let i = 1; i < n; i++) {
      const r = rng.next();
      items.push(r < 0.3 ? ammoItem(rng, 1.3) : r < 0.6 ? materialItem(rng, biome, 1.5) : r < 0.85 ? consumableItem(rng, q) : gearItem(rng, q, luck));
    }
    credits = rng.int(30, 110) + Math.round(q * 40);
    if (rng.chance(0.2)) items.push(makeItem('lore_page'));
    if (rng.chance(L.hatchKeyBreach ?? 0.12)) items.push(hatchKey());
    if (rng.chance(L.vaultKeyMain ?? 0.008)) items.push(vaultKey(rng));
  } else if (k === 'vault') {
    const n = rng.int(3, 4);
    items.push(gearItem(rng, q + 0.6, luck));
    for (let i = 1; i < n; i++) {
      const r = rng.next();
      items.push(r < 0.25 ? ammoItem(rng, 1.5) : r < 0.5 ? materialItem(rng, biome, 1.8) : r < 0.75 ? consumableItem(rng, q + 0.5) : gearItem(rng, q + 0.5, luck));
    }
    credits = rng.int(60, 160) + Math.round(q * 50);
    if (rng.chance(0.35)) items.push(makeItem('lore_page'));
    if (rng.chance(L.vaultKeyMain ?? 0.008)) items.push(vaultKey(rng));
  } else if (k === 'weapon') {
    const n = rng.int(C.weaponMin ?? 1, C.weaponMax ?? 2);
    for (let i = 0; i < n; i++) items.push(weaponPartItem(rng, q + 0.3, luck));
    credits = rng.chance(0.4) ? rng.int(20, 70) : 0;
  } else {
    // Unknown kind: modest hallway-style fill
    const n = rng.int(1, 2);
    for (let i = 0; i < n; i++) {
      const r = rng.next();
      items.push(r < 0.4 ? ammoItem(rng) : r < 0.75 ? materialItem(rng, biome) : consumableItem(rng, q));
    }
    credits = rng.chance(0.4) ? rng.int(10, 40) : 0;
  }

  return { items, credits };
}

export function rollEnemyDrop(rng, type, { luck = 0, biome, materialsMul = 1 }) {
  const d = enemyDef(type);
  const out = { items: [], credits: 0 };
  if (!d) return out;
  if (rng.chance(0.4)) out.credits = Math.round(d.xp * rng.float(0.8, 2.2));
  if (rng.chance(0.5 + luck * 0.5)) {
    const id = rng.pick(d.drops || ['mat_bone']);
    out.items.push(makeItem(id, ITEMS[id].type === 'ammo' ? rng.int(6, 14) : Math.max(1, Math.round(rng.int(1, 2) * materialsMul))));
  }
  if (rng.chance(0.05 + luck * 0.1)) out.items.push(consumableItem(rng, 0));
  if (rng.chance(0.02 + luck * 0.05)) out.items.push(gearItem(rng, 0, luck));
  if (rng.chance(RULES.loot?.hatchKeyEnemy ?? 0.04)) out.items.push(hatchKey());
  return out;
}

export function rollBossDrop(rng, biome, luck = 0) {
  const items = [makeItem('key_vault', 1, { map: biome.id })];
  items.push(gearItem(rng, 3, luck));
  items.push(gearItem(rng, 2.5, luck));
  items.push(materialItem(rng, biome, 3));
  items.push(makeItem('mat_void', rng.int(1, 2)));
  return { items, credits: rng.int(300, 600) };
}

/** Sell value of an offered stack (item.value × quantity). */
export function offeringSellValue(item) {
  if (!item) return 0;
  const def = ITEMS[item.id];
  const unit = def?.value ?? 0;
  const qty = Math.max(1, item.qty | 0);
  return unit * qty;
}

/** Quality band name from sell value using RULES.offeringAltar thresholds. */
export function offeringQualityBand(sellValue) {
  const A = RULES.offeringAltar || {};
  const v = Math.max(0, sellValue | 0);
  if (v < (A.junkMax ?? 50)) return 'Junk';
  if (v < (A.lowMax ?? 150)) return 'Low';
  if (v < (A.midMax ?? 300)) return 'Mid';
  if (v < (A.highMax ?? 600)) return 'High';
  return 'Top';
}

const OFFERING_ODDS_KEY = {
  Junk: 'oddsJunk',
  Low: 'oddsLow',
  Mid: 'oddsMid',
  High: 'oddsHigh',
  Top: 'oddsTop',
};

const OFFERING_POOL_TYPES = [
  'gun', 'magic', 'melee', 'mod', 'rune', 'kit', 'shield', 'tool',
  'consumable', 'material', 'ammo', 'key',
];

/**
 * Roll one reward item for the Tombs Offering Altar.
 * Band from sell value → weighted item tier → random item of that tier (any category).
 */
export function rollOfferingReward(rng, sellValue) {
  const band = offeringQualityBand(sellValue);
  const A = RULES.offeringAltar || {};
  const weights = A[OFFERING_ODDS_KEY[band]] || A.oddsJunk || [60, 30, 10, 0, 0];
  const tier = rng.weighted(TIERS.map((t, i) => ({ v: t, w: Math.max(0, Number(weights[i]) || 0) })));
  let cands = [];
  for (const type of OFFERING_POOL_TYPES) {
    cands = cands.concat(pool(type).filter((d) => d.tier === tier && d.id !== 'kit_basic'));
  }
  let ti = TIER_INDEX[tier] ?? 0;
  while (!cands.length && ti > 0) {
    ti--;
    for (const type of OFFERING_POOL_TYPES) {
      cands = cands.concat(pool(type).filter((d) => d.tier === TIERS[ti] && d.id !== 'kit_basic'));
    }
  }
  while (!cands.length && ti < 4) {
    ti++;
    for (const type of OFFERING_POOL_TYPES) {
      cands = cands.concat(pool(type).filter((d) => d.tier === TIERS[ti] && d.id !== 'kit_basic'));
    }
  }
  if (!cands.length) return { item: gearItem(rng, 0, 0), band, tier };
  const d = rng.pick(cands);
  const item = makeItem(d.id, d.type === 'ammo' ? rng.int(8, 20) : 1);
  if (d.type === 'gun' && rng.chance(0.2 + (TIER_INDEX[d.tier] || 0) * 0.1)) {
    const mods = pool('mod').filter((m) => (d.slots || []).includes(m.modType));
    if (mods.length) item.mods[0] = rng.pick(mods).id;
  }
  if (d.type === 'magic' && rng.chance(0.25)) item.runes[0] = rng.pick(pool('rune')).id;
  return { item, band, tier };
}
