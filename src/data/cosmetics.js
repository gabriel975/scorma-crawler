// @ts-check
/**
 * Future cosmetics architecture (v3.1).
 * Slots are purely visual — never affect player hitbox, hurtbox, pickup radius, or movement.
 */

/** @typedef {'outfit'|'hat'|'aura'|'weaponSkin'} CosmeticSlot */

/** @type {CosmeticSlot[]} */
export const COSMETIC_SLOTS = ['outfit', 'hat', 'aura', 'weaponSkin'];

/**
 * @typedef {object} CosmeticDef
 * @property {string} id
 * @property {CosmeticSlot} slot
 * @property {string} name
 * @property {string} [desc]
 * @property {boolean} [none]  true = empty slot / unequipped
 * @property {number} [tint] Phaser tint
 * @property {number} [alpha]
 * @property {number} [scale]
 * @property {number} [offsetX] world px relative to body center
 * @property {number} [offsetY]
 * @property {string} [color] CSS/hex for aura motes
 * @property {number} [width] visual width hint (aura)
 * @property {number} [height] visual height hint (hat) — for docs/tests only
 * @property {string} [accent] weapon skin accent hex
 * @property {'starter'|'unlock'|'preview'} [tier]
 */

/** @type {Record<string, CosmeticDef>} */
export const COSMETICS = {
  outfit_none: {
    id: 'outfit_none', slot: 'outfit', name: 'Standard Issue', none: true, tier: 'starter',
    desc: 'Default crawler tunic.',
  },
  outfit_foundry: {
    id: 'outfit_foundry', slot: 'outfit', name: 'Slag-Stained Coat', tier: 'unlock',
    tint: 0xc45a2e, alpha: 1, desc: 'Warm foundry soot wash over the tunic.',
  },
  outfit_void: {
    id: 'outfit_void', slot: 'outfit', name: 'Voidweave', tier: 'preview',
    tint: 0x6b4aff, alpha: 1, desc: 'Cool violet weave — preview unlock.',
  },

  hat_none: {
    id: 'hat_none', slot: 'hat', name: 'Bare Head', none: true, tier: 'starter',
  },
  hat_scout: {
    id: 'hat_scout', slot: 'hat', name: 'Scout Cap', tier: 'starter',
    // Origin = bottom of bake (brim). Less-negative Y pushes brim into the hairline.
    offsetY: -4.55, scale: 0.88, tint: 0x3a3546, height: 6,
    desc: 'Short brim — sits on the head in every facing.',
  },
  /** Tall hat — visual bounds clearly exceed the base sprite (hitbox must stay identical). */
  hat_archon_crown: {
    id: 'hat_archon_crown', slot: 'hat', name: 'Archon Crown', tier: 'preview',
    // Origin is hat-band bottom; less-negative Y pushes brass into the hairline.
    offsetY: -3.85, scale: 0.9, tint: 0xd8b25a, height: 20,
    desc: 'Brass crown seated on the head. Looks tall; hitbox unchanged.',
  },

  aura_none: {
    id: 'aura_none', slot: 'aura', name: 'No Aura', none: true, tier: 'starter',
  },
  aura_ember: {
    id: 'aura_ember', slot: 'aura', name: 'Ember Motes', tier: 'starter',
    color: '#ff8c5a', alpha: 0.45, scale: 1.1, width: 18,
  },
  /** Wide aura — exceeds base sprite bounds for hitbox invariance tests. */
  aura_rift_wide: {
    id: 'aura_rift_wide', slot: 'aura', name: 'Rift Halo', tier: 'preview',
    color: '#7fe3ff', alpha: 0.55, scale: 2.4, width: 48,
    desc: 'Wide astral halo. Visual only — collision unchanged.',
  },

  weaponSkin_none: {
    id: 'weaponSkin_none', slot: 'weaponSkin', name: 'Factory Finish', none: true, tier: 'starter',
  },
  weaponSkin_gold: {
    id: 'weaponSkin_gold', slot: 'weaponSkin', name: 'Gilded Edge', tier: 'unlock',
    accent: '#ffd35a', tint: 0xffd35a,
  },
  weaponSkin_void: {
    id: 'weaponSkin_void', slot: 'weaponSkin', name: 'Void Etching', tier: 'preview',
    accent: '#b06bff', tint: 0xb06bff,
  },
};

/** @type {Record<CosmeticSlot, string>} */
export const DEFAULT_COSMETICS = {
  outfit: 'outfit_none',
  hat: 'hat_none',
  aura: 'aura_none',
  weaponSkin: 'weaponSkin_none',
};

/**
 * @param {string} id
 * @param {CosmeticSlot} [slot]
 * @returns {CosmeticDef}
 */
export function getCosmetic(id, slot) {
  const def = id ? COSMETICS[id] : null;
  if (def && (!slot || def.slot === slot)) return def;
  const fallbackId = slot ? DEFAULT_COSMETICS[slot] : 'outfit_none';
  return COSMETICS[fallbackId] || COSMETICS.outfit_none;
}

/**
 * Sanitize a partial cosmetics object into a full safe slot map.
 * @param {Partial<Record<CosmeticSlot, string>>|null|undefined} raw
 * @returns {Record<CosmeticSlot, string>}
 */
export function sanitizeCosmetics(raw) {
  /** @type {Record<CosmeticSlot, string>} */
  const out = { ...DEFAULT_COSMETICS };
  if (!raw || typeof raw !== 'object') return out;
  for (const slot of COSMETIC_SLOTS) {
    const id = raw[slot];
    if (typeof id !== 'string') continue;
    const def = COSMETICS[id];
    out[slot] = def && def.slot === slot ? id : DEFAULT_COSMETICS[slot];
  }
  return out;
}

/** All cosmetic ids for a slot (including none). */
export function cosmeticsForSlot(slot) {
  return Object.values(COSMETICS).filter((c) => c.slot === slot);
}

/** Style Token prices for purchasable cosmetics (none/starter = free). */
export const COSMETIC_PRICES = {
  outfit_foundry: 30,
  outfit_void: 50,
  hat_archon_crown: 45,
  aura_rift_wide: 40,
  weaponSkin_gold: 35,
  weaponSkin_void: 55,
};

/** Bake texture key for lobby / cosmetics picker thumbnails. */
export function cosmeticThumbKey(id) {
  const def = COSMETICS[id];
  if (!def || def.none) return null;
  return `cosmetic_${id}`;
}
