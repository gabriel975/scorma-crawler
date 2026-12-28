// @ts-check
/**
 * Phase 5 PR3 — pure map interactivity defs & helpers (no Phaser).
 * Cover, explosive props, biome traps, shortcuts, and upgraded hazards.
 */

/** @typedef {'foundry'|'conservatory'|'catacombs'|'observatory'} RaidBiomeId */

export const COVER_BY_BIOME = {
  foundry: {
    kind: 'foundry_crate',
    label: 'Foundry crate',
    hp: 40,
    blocksMove: true,
    blocksProj: true,
    blocksSight: false,
    texture: 'crate',
    onBreak: 'debris',
  },
  conservatory: {
    kind: 'glass_planter',
    label: 'Glass planter',
    hp: 30,
    blocksMove: true,
    blocksProj: true,
    blocksSight: false,
    texture: 'urn',
    onBreak: 'slow_spores',
    sporeSlow: 0.35,
    sporeDuration: 1.2,
    sporeRadius: 28,
  },
  catacombs: {
    kind: 'basalt_pillar',
    label: 'Basalt pillar',
    hp: 70,
    blocksMove: true,
    blocksProj: true,
    blocksSight: true,
    texture: 'pillar',
    onBreak: 'debris',
  },
  observatory: {
    kind: 'astral_barrier',
    label: 'Astral barrier',
    hp: 55,
    blocksMove: true,
    blocksProj: true,
    blocksSight: false,
    texture: 'gate',
    shimmer: true,
    onBreak: 'debris',
  },
};

export const EXPLOSIVE_BY_BIOME = {
  foundry: {
    kind: 'slag_drum',
    label: 'Slag drum',
    texture: 'barrel',
    blocksMove: true,
    dmg: 30,
    radius: 48,
    element: 'fire',
    chainKind: 'slag_drum',
    chainRadius: 48,
    ignite: true,
  },
  conservatory: {
    kind: 'spore_pod',
    label: 'Spore pod',
    texture: 'pod',
    blocksMove: true,
    dmg: 0,
    radius: 56,
    element: 'nature',
    cloudRadius: 56,
    cloudDuration: 6,
    poison: true,
  },
  catacombs: {
    kind: 'rune_crystal',
    label: 'Rune crystal',
    texture: 'candles',
    blocksMove: true,
    dmg: 24,
    radius: 40,
    element: 'void',
    chainKind: 'rune_crystal',
    chainRadius: 56,
  },
  observatory: {
    kind: 'unstable_lens',
    label: 'Unstable lens',
    texture: 'lamp_post',
    blocksMove: true,
    dmg: 28,
    radius: 36,
    element: 'void',
    beam: true,
    beamLength: 96,
    beamWidth: 14,
  },
};

export const TRAP_BY_BIOME = {
  foundry: {
    kind: 'steam_vent',
    label: 'Steam vent',
    telegraph: 1.2,
    dmg: 18,
    element: 'fire',
    radius: 22,
    knock: 140,
    cooldown: 8,
  },
  conservatory: {
    kind: 'spore_trip',
    label: 'Spore trip-pod',
    telegraph: 0.8,
    dmg: 8,
    element: 'nature',
    radius: 24,
    poison: true,
    slow: 0.4,
    slowDuration: 3,
    cooldown: 7,
  },
  catacombs: {
    kind: 'flame_glyph',
    label: 'Flame glyph',
    telegraph: 1.0,
    dmg: 26,
    element: 'fire',
    radius: 32,
    cooldown: 9,
  },
  observatory: {
    kind: 'void_pulse',
    label: 'Void pulse node',
    telegraph: 1.2,
    dmg: 18,
    element: 'void',
    radius: 28,
    pull: 36,
    cooldown: 8,
  },
};

export const SHORTCUT_BY_BIOME = {
  foundry: [
    { kind: 'power_switch', label: 'Power switch', opens: 'blast_door', interactTex: 'power_switch_off' },
    { kind: 'breach_wall', label: 'Cracked furnace wall', opens: 'breach', interactTex: 'cracked_wall' },
  ],
  conservatory: [
    { kind: 'valve', label: 'Irrigation valve', opens: 'drain_channel', interactTex: 'power_switch_off' },
    { kind: 'one_way_gate', label: 'One-way barred gate', opens: 'one_way', interactTex: 'gate', gateToward: 'outer' },
  ],
  catacombs: [
    { kind: 'lever', label: 'Rune lever', opens: 'one_way', interactTex: 'power_switch_off', gateToward: 'outer' },
    { kind: 'breach_wall', label: 'Cracked basalt wall', opens: 'breach', interactTex: 'cracked_wall' },
  ],
  observatory: [
    { kind: 'align_switch', label: 'Alignment switch', opens: 'bridge', interactTex: 'power_switch_off' },
    { kind: 'one_way_gate', label: 'One-way archive gate', opens: 'one_way', interactTex: 'gate', gateToward: 'outer' },
  ],
};

export const HAZARD_BY_BIOME = {
  foundry: {
    id: 'slag_surge',
    label: 'Slag Surge',
    startAt: 300, // 5:00 into raid (countdown from 600 → at t=300)
    interval: 30,
    duration: 6,
    telegraph: 2.5,
    tick: 0.5,
    dmg: 6,
    burn: true,
  },
  conservatory: {
    id: 'spore_bloom',
    label: 'Spore Bloom',
    startAt: 270, // 4:30
    interval: 25,
    ringGrow: true,
    dmgPerSec: 3,
    moveSlow: 0.15,
    visionMul: 0.7,
    fireClearSec: 10,
  },
  catacombs: {
    id: 'magma_tremors',
    label: 'Magma Tremors',
    startAt: 210, // 3:30
    interval: 20,
    duration: 8,
    telegraph: 2,
    tick: 0.5,
    dmg: 8,
    burn: true,
    miasmaVisionCut: 0.2,
  },
  observatory: {
    id: 'astral_rift',
    label: 'Astral Rift Pulse',
    startAt: 180, // 3:00
    interval: 22,
    telegraph: 2,
    pullPx: 40,
    ringDmg: 20,
    element: 'void',
  },
};

/** Minimum trap telegraph (seconds) — all biome traps must be ≥ this. */
export const MIN_TRAP_TELEGRAPH = 0.8;

/**
 * @param {string} biomeId
 * @returns {typeof COVER_BY_BIOME[keyof typeof COVER_BY_BIOME] | null}
 */
export function coverDefForBiome(biomeId) {
  const id = normalizeBiome(biomeId);
  return COVER_BY_BIOME[id] || null;
}

/**
 * @param {string} biomeId
 * @returns {typeof EXPLOSIVE_BY_BIOME[keyof typeof EXPLOSIVE_BY_BIOME] | null}
 */
export function explosiveDefForBiome(biomeId) {
  const id = normalizeBiome(biomeId);
  return EXPLOSIVE_BY_BIOME[id] || null;
}

/**
 * @param {string} biomeId
 * @returns {typeof TRAP_BY_BIOME[keyof typeof TRAP_BY_BIOME] | null}
 */
export function trapDefForBiome(biomeId) {
  const id = normalizeBiome(biomeId);
  return TRAP_BY_BIOME[id] || null;
}

/**
 * @param {string} biomeId
 * @returns {typeof HAZARD_BY_BIOME[keyof typeof HAZARD_BY_BIOME] | null}
 */
export function hazardDefForBiome(biomeId) {
  const id = normalizeBiome(biomeId);
  return HAZARD_BY_BIOME[id] || null;
}

/**
 * @param {string} biomeId
 */
export function shortcutDefsForBiome(biomeId) {
  const id = normalizeBiome(biomeId);
  return SHORTCUT_BY_BIOME[id] || [];
}

/**
 * @param {string} biomeId
 * @returns {RaidBiomeId | null}
 */
export function normalizeBiome(biomeId) {
  if (!biomeId) return null;
  if (biomeId === 'mines') return 'foundry';
  if (biomeId === 'roots') return 'conservatory';
  if (biomeId === 'tombs') return 'catacombs';
  if (biomeId === 'foundry' || biomeId === 'conservatory' || biomeId === 'catacombs' || biomeId === 'observatory') {
    return biomeId;
  }
  return null;
}

/**
 * Apply damage to a cover entry. Returns whether it broke this hit.
 * @param {{ hp: number, maxHp: number, broken?: boolean }} cover
 * @param {number} amount
 */
export function applyCoverDamage(cover, amount) {
  if (!cover || cover.broken) return { broken: false, hp: cover?.hp ?? 0 };
  const dmg = Math.max(0, amount | 0);
  cover.hp = Math.max(0, (cover.hp ?? cover.maxHp ?? 0) - dmg);
  if (cover.hp <= 0) {
    cover.broken = true;
    cover.hp = 0;
    return { broken: true, hp: 0 };
  }
  return { broken: false, hp: cover.hp };
}

/**
 * @param {{ broken?: boolean, blocksProj?: boolean } | null | undefined} cover
 */
export function coverBlocksProjectile(cover) {
  return !!(cover && !cover.broken && cover.blocksProj);
}

/**
 * @param {{ broken?: boolean, blocksSight?: boolean } | null | undefined} cover
 */
export function coverBlocksSight(cover) {
  return !!(cover && !cover.broken && cover.blocksSight);
}

/**
 * @param {{ broken?: boolean, blocksMove?: boolean } | null | undefined} cover
 */
export function coverBlocksMove(cover) {
  return !!(cover && !cover.broken && cover.blocksMove);
}

/**
 * Props within chain radius of a source (excluding source itself / already exploded).
 * @param {Array<{ id: string, kind: string, x: number, y: number, exploded?: boolean, wx?: number, wy?: number }>} props
 * @param {{ id: string, x: number, y: number, wx?: number, wy?: number }} source
 * @param {number} radiusPx
 * @param {string} [chainKind]
 * @param {number} [tile=16]
 */
export function getChainTargets(props, source, radiusPx, chainKind = null, tile = 16) {
  const sx = source.wx ?? source.x * tile + tile / 2;
  const sy = source.wy ?? source.y * tile + tile / 2;
  const out = [];
  for (const p of props || []) {
    if (!p || p.id === source.id || p.exploded) continue;
    if (chainKind && p.kind !== chainKind) continue;
    const px = p.wx ?? p.x * tile + tile / 2;
    const py = p.wy ?? p.y * tile + tile / 2;
    if (Math.hypot(px - sx, py - sy) <= radiusPx) out.push(p);
  }
  return out;
}

/**
 * @param {string} biomeId
 * @param {Record<string, number>} [startByBiome]
 */
export function hazardStartTime(biomeId, startByBiome) {
  const def = hazardDefForBiome(biomeId);
  if (def) return def.startAt;
  const id = normalizeBiome(biomeId) || biomeId;
  return startByBiome?.[id] ?? startByBiome?.[biomeId] ?? 300;
}

/**
 * @param {string} biomeId
 * @param {number} raidTime
 * @param {Record<string, number>} [startByBiome]
 */
export function hazardIsActive(biomeId, raidTime, startByBiome) {
  return raidTime >= hazardStartTime(biomeId, startByBiome);
}

/**
 * How many Spore Bloom rings should exist at this raid time (0 before start).
 * @param {number} raidTime
 * @param {number} [startAt=270]
 * @param {number} [interval=25]
 */
export function sporeBloomRingCount(raidTime, startAt = 270, interval = 25) {
  if (raidTime < startAt) return 0;
  return 1 + Math.floor((raidTime - startAt) / interval);
}

/**
 * Validate trap telegraph ≥ minimum.
 * @param {{ telegraph?: number }} trapDef
 */
export function trapTelegraphOk(trapDef) {
  return (trapDef?.telegraph ?? 0) >= MIN_TRAP_TELEGRAPH;
}

/**
 * One-way gates open only when the activator approaches from the Inner side.
 * @param {'inner'|'outer'|'sanctum'|string|null} activatorWing
 * @param {'inner'|'outer'|string} gateToward wing the gate faces when closed (exit direction)
 */
export function canOpenOneWayGate(activatorWing, gateToward = 'outer') {
  // Open from Inner (or sanctum) side only — never from the Outer approach.
  if (activatorWing === 'outer') return false;
  if (gateToward === 'outer') {
    return activatorWing === 'inner' || activatorWing === 'sanctum' || !activatorWing;
  }
  return activatorWing === 'inner' || activatorWing === 'sanctum';
}

/**
 * Snapshot-friendly cover state.
 * @param {Map<string, any> | Iterable<[string, any]> | any[]} covers
 */
export function serializeCoverState(covers) {
  const list = [];
  const iter = covers instanceof Map ? covers.values() : covers;
  for (const c of iter) {
    if (!c?.id) continue;
    list.push({
      id: c.id,
      hp: c.hp ?? 0,
      broken: !!c.broken,
      kind: c.kind,
    });
  }
  return list;
}

/**
 * @param {Map<string, any> | Iterable<[string, any]> | any[]} shortcuts
 */
export function serializeShortcutState(shortcuts) {
  const list = [];
  const iter = shortcuts instanceof Map ? shortcuts.values() : shortcuts;
  for (const s of iter) {
    if (!s?.id) continue;
    list.push({
      id: s.id,
      open: !!s.open,
      kind: s.kind,
    });
  }
  return list;
}

/**
 * @param {Array<any>} traps
 */
export function serializeTrapState(traps) {
  return (traps || []).map((t) => ({
    id: t.id,
    kind: t.kind,
    armed: t.armed !== false,
    coolingUntil: t.coolingUntil || 0,
    telegraphUntil: t.telegraphUntil || 0,
    triggered: !!t.triggered,
    spent: !!t.spent,
    revealed: !!t.revealed,
  }));
}

/**
 * @param {any} hazardState
 */
export function serializeHazardState(hazardState) {
  if (!hazardState) return null;
  return {
    id: hazardState.id || null,
    stage: hazardState.stage | 0,
    active: !!hazardState.active,
    nextPulseAt: hazardState.nextPulseAt || 0,
    pulseUntil: hazardState.pulseUntil || 0,
    telegraphUntil: hazardState.telegraphUntil || 0,
    rings: hazardState.rings | 0,
    clearedUntil: hazardState.clearedUntil || 0,
    miasmaThick: !!hazardState.miasmaThick,
  };
}
