// @ts-check
/**
 * Phase 5 PR4 — Multi-stage Observatory boss arena (Aethelgard, the Shattered Archon).
 * Pure-ish state machine: phase thresholds, transition invuln, conduits/shield,
 * safe-ring shrink. Scene wiring applies transforms / spawns / FX.
 */

export const ARCHON_BOSS_ID = 'aethelgard';
/** PR2 placeholder id — same encounter. */
export const ARCHON_ALIAS_ID = 'observatory_archon';

export const ARCHON_PHASE_THRESHOLDS = Object.freeze({ phase2: 0.65, phase3: 0.30 });
export const ARCHON_TRANSITION_INVULN = 1.6;
export const ARCHON_CONDUIT_HP = 220;
export const ARCHON_CONDUIT_COUNT = 3;
export const ARCHON_SHIELD_MUL = 0.1;
/** Brief window after breaking one conduit where Archon takes full damage. */
export const ARCHON_SHIELD_BREAK_WINDOW = 3;
export const ARCHON_SAFE_RING_START = 9;
export const ARCHON_SAFE_RING_MIN = 7;
export const ARCHON_SAFE_RING_SHRINK_SEC = 20;
export const ARCHON_ARENA_SIZE = 19;
export const ARCHON_P3_ADD_INTERVAL = 25;
export const ARCHON_ANCHOR_COUNT = 4;

export const ARCHON_PHASE_NAMES = Object.freeze({
  1: 'Intact Sanctum',
  2: 'Shield Conduits',
  3: 'Fractured Citadel',
});

export const ARCHON_CADENCE = Object.freeze({ 1: 3.8, 2: 3.0, 3: 2.3 });
export const ARCHON_SPEED = Object.freeze({ 1: 44, 2: 50, 3: 56 });

export function isArchonBossType(type) {
  return type === ARCHON_BOSS_ID || type === ARCHON_ALIAS_ID;
}

export function archonPhaseName(phase) {
  return ARCHON_PHASE_NAMES[phase] || `Phase ${phase}`;
}

/**
 * Next phase from HP fraction, advancing at most one step from currentPhase.
 * Bursts cannot skip 1→3: caller must also apply transition invulnerability.
 */
export function archonNextPhase(hpFrac, currentPhase = 1) {
  const cur = Math.max(1, Math.min(3, currentPhase | 0));
  if (cur >= 3) return 3;
  if (cur === 1 && hpFrac <= ARCHON_PHASE_THRESHOLDS.phase2) return 2;
  if (cur === 2 && hpFrac <= ARCHON_PHASE_THRESHOLDS.phase3) return 3;
  return cur;
}

/** Create initial Archon arena state (host or late-joiner stub). */
export function createArchonArenaState(opts = {}) {
  const cx = opts.cx ?? 0;
  const cy = opts.cy ?? 0;
  return {
    id: ARCHON_BOSS_ID,
    phase: 1,
    transitioning: false,
    invulnT: 0,
    arena: {
      size: ARCHON_ARENA_SIZE,
      cx,
      cy,
      pylons: true,
      fissures: false,
      fractured: false,
    },
    conduits: [],
    conduitsAlive: ARCHON_CONDUIT_COUNT,
    shieldActive: false,
    shieldBreakT: 0,
    safeRingRadius: ARCHON_SAFE_RING_START,
    safeRingShrinkT: 0,
    anchorIndex: 0,
    anchors: buildAnchors(cx, cy, ARCHON_ARENA_SIZE),
    p3AddT: ARCHON_P3_ADD_INTERVAL,
    fissureTickAcc: 0,
  };
}

function buildAnchors(cx, cy, arenaTiles) {
  const half = Math.floor(arenaTiles / 2);
  const inset = Math.max(2, half - 3);
  return [
    { x: cx - inset, y: cy - inset },
    { x: cx + inset, y: cy - inset },
    { x: cx + inset, y: cy + inset },
    { x: cx - inset, y: cy + inset },
  ];
}

export function beginArchonTransition(state, nextPhase) {
  if (!state) return state;
  const p = Math.max(1, Math.min(3, nextPhase | 0));
  if (p <= state.phase) return state;
  state.phase = p;
  state.transitioning = true;
  state.invulnT = ARCHON_TRANSITION_INVULN;
  applyArenaTransform(state, p);
  return state;
}

function applyArenaTransform(state, phase) {
  if (!state?.arena) return;
  if (phase === 2) {
    state.arena.fissures = true;
    state.arena.pylons = true;
    state.arena.fractured = false;
    state.shieldActive = true;
    state.conduitsAlive = ARCHON_CONDUIT_COUNT;
    if (!state.conduits?.length) {
      state.conduits = makeConduitSlots(state);
    } else {
      for (const c of state.conduits) {
        c.hp = ARCHON_CONDUIT_HP;
        c.maxHp = ARCHON_CONDUIT_HP;
        c.dead = false;
      }
      state.conduitsAlive = state.conduits.filter((c) => !c.dead).length;
    }
  } else if (phase === 3) {
    state.arena.fissures = true;
    state.arena.pylons = false;
    state.arena.fractured = true;
    state.shieldActive = false;
    state.shieldBreakT = 0;
    state.safeRingRadius = ARCHON_SAFE_RING_START;
    state.safeRingShrinkT = ARCHON_SAFE_RING_SHRINK_SEC;
    state.p3AddT = ARCHON_P3_ADD_INTERVAL;
    state.anchorIndex = 0;
  }
}

function makeConduitSlots(state) {
  const { cx, cy } = state.arena;
  const r = 3;
  const out = [];
  for (let i = 0; i < ARCHON_CONDUIT_COUNT; i++) {
    const a = (i / ARCHON_CONDUIT_COUNT) * Math.PI * 2 - Math.PI / 2;
    out.push({
      id: `conduit_${i}`,
      index: i,
      tx: cx + Math.round(Math.cos(a) * r),
      ty: cy + Math.round(Math.sin(a) * r),
      hp: ARCHON_CONDUIT_HP,
      maxHp: ARCHON_CONDUIT_HP,
      dead: false,
    });
  }
  return out;
}

/**
 * Damage multiplier vs Archon body (not conduits).
 * 0 while transitioning / invuln; ×0.1 while phase-2 shield is up.
 */
export function archonBodyDamageMul(state) {
  if (!state) return 1;
  if (state.transitioning || state.invulnT > 0) return 0;
  if (state.phase === 2 && state.shieldActive && !(state.shieldBreakT > 0)) {
    return ARCHON_SHIELD_MUL;
  }
  return 1;
}

/** Call when a conduit is destroyed. */
export function onArchonConduitBroken(state, conduitId = null) {
  if (!state || state.phase !== 2) return { spawnedAdds: 0 };
  let c = null;
  if (conduitId != null) c = state.conduits.find((x) => x.id === conduitId || x.index === conduitId);
  if (!c) c = state.conduits.find((x) => !x.dead);
  if (!c || c.dead) return { spawnedAdds: 0 };
  c.dead = true;
  c.hp = 0;
  state.conduitsAlive = state.conduits.filter((x) => !x.dead).length;
  state.shieldBreakT = ARCHON_SHIELD_BREAK_WINDOW;
  if (state.conduitsAlive <= 0) {
    state.shieldActive = false;
    state.shieldBreakT = 0;
  }
  return { spawnedAdds: 2 };
}

export function tickArchonArena(state, dt) {
  if (!state || !(dt > 0)) return { events: [] };
  const events = [];

  if (state.invulnT > 0) {
    state.invulnT -= dt;
    if (state.invulnT <= 0) {
      state.invulnT = 0;
      state.transitioning = false;
      events.push({ kind: 'transitionEnd', phase: state.phase });
    }
  }

  if (state.shieldBreakT > 0) {
    state.shieldBreakT -= dt;
    if (state.shieldBreakT < 0) state.shieldBreakT = 0;
  }

  if (state.phase === 3 && state.safeRingRadius > ARCHON_SAFE_RING_MIN) {
    state.safeRingShrinkT -= dt;
    if (state.safeRingShrinkT <= 0) {
      state.safeRingRadius = Math.max(ARCHON_SAFE_RING_MIN, state.safeRingRadius - 1);
      state.safeRingShrinkT = ARCHON_SAFE_RING_SHRINK_SEC;
      events.push({ kind: 'safeRingShrink', radius: state.safeRingRadius });
    }
  }

  if (state.phase === 3) {
    state.p3AddT -= dt;
    if (state.p3AddT <= 0) {
      state.p3AddT = ARCHON_P3_ADD_INTERVAL;
      events.push({ kind: 'spawnAdds', count: 2, type: 'rift_sentinel' });
    }
  }

  if (state.phase >= 2 && state.arena?.fissures) {
    state.fissureTickAcc = (state.fissureTickAcc || 0) + dt;
    if (state.fissureTickAcc >= 0.5) {
      state.fissureTickAcc = 0;
      events.push({ kind: 'fissureTick', dmg: 6 });
    }
  }

  return { events };
}

export function serializeArchonArena(state) {
  if (!state) return null;
  return {
    id: state.id || ARCHON_BOSS_ID,
    phase: state.phase,
    transitioning: !!state.transitioning,
    invulnT: +(state.invulnT || 0).toFixed(2),
    arena: state.arena ? { ...state.arena } : null,
    conduits: (state.conduits || []).map((c) => ({
      id: c.id,
      index: c.index,
      tx: c.tx,
      ty: c.ty,
      hp: Math.round(c.hp),
      maxHp: c.maxHp,
      dead: !!c.dead,
    })),
    conduitsAlive: state.conduitsAlive,
    shieldActive: !!state.shieldActive,
    shieldBreakT: +(state.shieldBreakT || 0).toFixed(2),
    safeRingRadius: state.safeRingRadius,
    safeRingShrinkT: +(state.safeRingShrinkT || 0).toFixed(2),
    anchorIndex: state.anchorIndex | 0,
    anchors: (state.anchors || []).map((a) => ({ x: a.x, y: a.y })),
    p3AddT: +(state.p3AddT || 0).toFixed(2),
  };
}

export function applyArchonArenaSnap(state, snap) {
  if (!snap) return state;
  const next = state || createArchonArenaState({
    cx: snap.arena?.cx,
    cy: snap.arena?.cy,
  });
  next.id = snap.id || ARCHON_BOSS_ID;
  next.phase = snap.phase || 1;
  next.transitioning = !!snap.transitioning;
  next.invulnT = snap.invulnT || 0;
  if (snap.arena) next.arena = { ...next.arena, ...snap.arena };
  if (Array.isArray(snap.conduits)) {
    next.conduits = snap.conduits.map((c) => ({ ...c }));
  }
  if (snap.conduitsAlive != null) next.conduitsAlive = snap.conduitsAlive;
  next.shieldActive = !!snap.shieldActive;
  next.shieldBreakT = snap.shieldBreakT || 0;
  if (snap.safeRingRadius != null) next.safeRingRadius = snap.safeRingRadius;
  if (snap.safeRingShrinkT != null) next.safeRingShrinkT = snap.safeRingShrinkT;
  if (snap.anchorIndex != null) next.anchorIndex = snap.anchorIndex;
  if (Array.isArray(snap.anchors)) next.anchors = snap.anchors.map((a) => ({ ...a }));
  if (snap.p3AddT != null) next.p3AddT = snap.p3AddT;
  return next;
}

/** Compact payload for bossPhase net events. */
export function archonPhaseNetPayload(boss, state) {
  return {
    id: boss?.id || null,
    name: boss?.def?.name || 'Aethelgard',
    phase: state?.phase || boss?.bossPhase || 1,
    transitioning: !!state?.transitioning,
    arena: state?.arena ? { ...state.arena } : null,
    conduits: (state?.conduits || []).map((c) => ({
      id: c.id, index: c.index, tx: c.tx, ty: c.ty, hp: c.hp, maxHp: c.maxHp, dead: !!c.dead,
    })),
    safeRingRadius: state?.safeRingRadius ?? ARCHON_SAFE_RING_START,
    anchorIndex: state?.anchorIndex | 0,
  };
}

/**
 * Guaranteed Archon endgame rewards (pure, for tests + loot.js).
 * Boss key, 1 Legendary gear, 1 Perfect gem, 1 Legendary BP roll, 600–900 credits.
 */
export function buildArchonGuaranteedDrops(rng, helpers) {
  const {
    safeMake,
    gearLegendary,
    perfectGem,
    legendaryBlueprint,
    biomeId = 'observatory',
  } = helpers || {};
  const items = [];
  const key = safeMake?.('key_boss', 1, { map: biomeId }) || safeMake?.('key_vault', 1, { map: biomeId });
  if (key) items.push(key);
  const gear = gearLegendary?.(rng);
  if (gear) items.push(gear);
  const gem = perfectGem?.(rng);
  if (gem) items.push(gem);
  const bp = legendaryBlueprint?.(rng);
  if (bp) items.push(bp);
  const credits = rng?.int?.(600, 900) ?? 600 + Math.floor(Math.random() * 301);
  return { items: items.filter(Boolean), credits };
}
