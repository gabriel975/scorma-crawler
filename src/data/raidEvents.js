// @ts-check
/** Random raid events — data constants (no Phaser). */

/** Default chance a non-training raid gets exactly one event. */
export const RAID_EVENT_CHANCE = 0.5;

export const EVENT_DURATION_SEC = 150;
export const EVENT_WARN_BEFORE_END_SEC = 30;
export const EVENT_START_MIN_SEC = 150; // 2:30
export const EVENT_START_MAX_SEC = 240; // 4:00

export const EVENT_TYPES = /** @type {const} */ (['supply_drop', 'traveling_merchant']);

export const SUPPLY_HOLD_SEC = 0.7;
export const SUPPLY_NOISE_RADIUS_PX = 384;
export const SUPPLY_NOISE_MIN_MOBILE = 3;
export const SUPPLY_NOISE_SPAWN_MAX = 3;
export const SUPPLY_FIRST_OPEN_XP = 14;

/** Equal-odds rare loot in each player's supply bundle. */
export const SUPPLY_RARE_POOL = [
  'armor_arcanist_vest',
  'magic_jolt',
  'rune_power_2',
  'gem_ruby_fine',
  'mat_alloy_stack',
];

export const SUPPLY_MEDKIT_ID = 'c_medkit';

/** Ammo grant per first equipped gun ammo type. */
export const SUPPLY_AMMO_BY_TYPE = {
  light: { id: 'ammo_light', qty: 20 },
  rifle: { id: 'ammo_rifle', qty: 16 },
  shell: { id: 'ammo_shell', qty: 8 },
  heavy: { id: 'ammo_heavy', qty: 3 },
  fuel: { id: 'ammo_fuel', qty: 30 },
  grenade: { id: 'ammo_grenade', qty: 2 },
};

export const SUPPLY_MANA_FALLBACK = 'c_mana';

/** Merchant offer groups — host picks one per group. */
export const MERCHANT_OFFER_GROUPS = {
  weapon: ['magic_jolt', 'magic_shatter', 'gun_tri_shot'],
  armor: ['armor_arcanist_vest', 'armor_ravager_vest', 'rune_power_2', 'gem_ruby_fine'],
  material: ['mat_prec_parts_stack'],
};

export const MERCHANT_MAX_TRADES_PER_PLAYER = 2;
export const MERCHANT_TRADE_RANGE_TILES = 2;
export const MERCHANT_PRICE_MUL = 1.2;
/** New host rejects raid-event claims/trades until peer ledgers arrive or this elapses. */
export const RAID_EVENT_LEDGER_MERGE_TIMEOUT_SEC = 4;