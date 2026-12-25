// @ts-check
import { RULES } from '../data/rules.js';
import { makeItem } from '../data/items.js';

/**
 * Build initial quest state from level.quests placed by rooms.js.
 * level.quests shape (produced by generator):
 * {
 *   id: 'mines_ore'|'roots_heart'|'tombs_seals',
 *   title: string,
 *   steps: number, // 3
 *   progress: 0,
 *   // mines:
 *   switches: [{id, x, y, on:false}],
 *   rewardRoomId, rewardSpot: {x,y},
 *   // roots:
 *   seedsNeeded: 3,
 *   seedsHeld: 0, // tracked via inventory instead ideally
 *   heartTree: {x,y}, planted: 0,
 *   pods: [{x,y, looted:false}], // optional seed pods
 *   // tombs:
 *   seals: [{id, x, y, symbol: 0|1|2}],
 *   order: [0,1,2], // correct press order
 *   pressed: [],
 *   plaque: {x,y},
 *   reliquaryInner: {x,y} or door id,
 * }
 */

/** Metadata per biome for titles / HUD labels. */
export const QUEST_DEFS = {
  foundry: {
    id: 'mines_ore',
    title: 'Furnace Line',
    hud: 'Furnace Line',
    steps: () => RULES.quests?.minesSwitches ?? 3,
    blurb: 'Find and flip the power switches to restart the Furnace Line. Completing it unlocks a reward cache in the Foundry.',
  },
  conservatory: {
    id: 'roots_heart',
    title: 'Feed the Heart',
    hud: 'Feed the Heart',
    steps: () => RULES.quests?.rootsSeeds ?? 3,
    blurb: 'Gather Heart Seeds from nest chambers and plant them at the Heart Tree to wake the grove.',
  },
  catacombs: {
    id: 'tombs_seals',
    title: 'Light the Seals',
    hud: 'Light the Seals',
    steps: () => RULES.quests?.tombsSeals ?? 3,
    blurb: 'Read the plaque, then press the seal plates in the correct order to open the reliquary vault.',
  },
  observatory: {
    id: 'observatory_orrery',
    title: 'Align the Orrery',
    hud: 'Align the Orrery',
    steps: () => RULES.quests?.observatoryDials ?? 3,
    blurb: 'Read the star chart, then align the orrery dials in the correct order to open the archive vault.',
  },
};
// Legacy biome keys (pre–SAVE_VERSION 6) share the same defs.
QUEST_DEFS.mines = QUEST_DEFS.foundry;
QUEST_DEFS.roots = QUEST_DEFS.conservatory;
QUEST_DEFS.tombs = QUEST_DEFS.catacombs;

/** Lobby / Quests tab cards — biome raid quests only (not Training Ground). */
export const LOBBY_QUESTS = ['foundry', 'conservatory', 'catacombs', 'observatory'].map((biomeId) => {
  const def = QUEST_DEFS[biomeId];
  return {
    biomeId,
    legacyId: biomeId === 'foundry' ? 'mines' : biomeId === 'conservatory' ? 'roots' : biomeId === 'catacombs' ? 'tombs' : null,
    id: def.id,
    title: def.title,
    blurb: def.blurb,
  };
});

function emptyResult(state) {
  return {
    state,
    messages: [],
    spawns: [],
    unlocks: [],
    rewardContainers: [],
    noise: [],
  };
}

function cloneJson(v) {
  return v == null ? v : JSON.parse(JSON.stringify(v));
}

function biomeKey(biomeId) {
  if (!biomeId) return null;
  if (typeof biomeId === 'string') return biomeId;
  return biomeId.id || null;
}

function defFor(biomeId) {
  const key = biomeKey(biomeId);
  return (key && QUEST_DEFS[key]) || null;
}

/**
 * Build initial quest state from level.quests (host-authoritative).
 * Falls back to a biome-shaped stub when level.quests is missing.
 */
export function createQuestState(level, biomeId) {
  const key = biomeKey(biomeId) || level?.biome || level?.biomeId || null;
  const def = defFor(key);
  const src = level?.quests ? cloneJson(level.quests) : null;

  if (!def && !src) {
    return {
      id: null,
      biome: key,
      title: '',
      steps: 0,
      progress: 0,
      complete: false,
    };
  }

  const id = src?.id || def?.id || null;
  const title = src?.title || def?.title || '';
  const steps = src?.steps ?? def?.steps?.() ?? 3;

  const state = {
    id,
    biome: key,
    title,
    steps,
    progress: src?.progress ?? 0,
    complete: !!(src?.complete),
  };

  if (id === 'mines_ore' || key === 'mines' || key === 'foundry') {
    state.switches = (src?.switches || []).map((s, i) => ({
      id: s.id ?? `sw_${i}`,
      x: s.x,
      y: s.y,
      on: !!s.on,
    }));
    state.rewardRoomId = src?.rewardRoomId ?? null;
    state.rewardSpot = src?.rewardSpot ? { x: src.rewardSpot.x, y: src.rewardSpot.y } : null;
    state.rewardClaimed = !!src?.rewardClaimed;
    state.progress = state.switches.filter((s) => s.on).length;
    state.complete = state.progress >= state.steps && state.steps > 0;
  } else if (id === 'roots_heart' || key === 'roots' || key === 'conservatory') {
    state.seedsNeeded = src?.seedsNeeded ?? (RULES.quests?.rootsSeeds ?? 3);
    state.seedsHeld = src?.seedsHeld ?? 0;
    state.heartTree = src?.heartTree ? { x: src.heartTree.x, y: src.heartTree.y } : null;
    state.planted = src?.planted ?? 0;
    state.pods = (src?.pods || []).map((p) => ({
      x: p.x,
      y: p.y,
      looted: !!p.looted,
      id: p.id ?? null,
    }));
    state.bloomed = !!src?.bloomed;
    state.steps = state.seedsNeeded;
    state.progress = state.planted;
    state.complete = state.planted >= state.seedsNeeded;
  } else if (id === 'tombs_seals' || key === 'tombs' || key === 'catacombs') {
    state.seals = (src?.seals || []).map((s, i) => ({
      id: s.id ?? `seal_${i}`,
      x: s.x,
      y: s.y,
      symbol: s.symbol ?? i,
      lit: !!s.lit,
    }));
    state.order = Array.isArray(src?.order) ? src.order.slice() : state.seals.map((s) => s.symbol);
    state.pressed = Array.isArray(src?.pressed) ? src.pressed.slice() : [];
    state.plaque = src?.plaque ? { x: src.plaque.x, y: src.plaque.y } : null;
    state.reliquaryInner = src?.reliquaryInner ?? null;
    state.vaultUnlocked = !!src?.vaultUnlocked;
    state.progress = state.pressed.length;
    state.complete = state.pressed.length >= state.order.length && state.order.length > 0;
  } else if (id === 'observatory_orrery' || key === 'observatory') {
    // Same interaction model as seals — dials + star chart order.
    state.seals = (src?.seals || src?.dials || []).map((s, i) => ({
      id: s.id ?? `dial_${i}`,
      x: s.x,
      y: s.y,
      symbol: s.symbol ?? i,
      lit: !!s.lit,
    }));
    state.dials = state.seals;
    state.order = Array.isArray(src?.order) ? src.order.slice() : state.seals.map((s) => s.symbol);
    state.pressed = Array.isArray(src?.pressed) ? src.pressed.slice() : [];
    state.plaque = src?.plaque ? { x: src.plaque.x, y: src.plaque.y } : null;
    state.reliquaryInner = src?.reliquaryInner ?? src?.archiveVault ?? null;
    state.vaultUnlocked = !!src?.vaultUnlocked;
    state.progress = state.pressed.length;
    state.complete = state.pressed.length >= state.order.length && state.order.length > 0;
  }

  return state;
}

/** HUD label, e.g. 'Ore Line 1/3', 'Feed the Heart 1/3', 'Light the Seals 1/3'. */
export function questHudText(state) {
  if (!state || !state.id) return '';
  const def =
    Object.values(QUEST_DEFS).find((d) => d.id === state.id) ||
    QUEST_DEFS[state.biome];
  const label = def?.hud || state.title || '';
  const steps = state.steps || def?.steps?.() || 3;
  let progress = state.progress ?? 0;
  if (state.id === 'mines_ore' && state.switches) {
    progress = state.switches.filter((s) => s.on).length;
  } else if (state.id === 'roots_heart') {
    progress = state.planted ?? 0;
  } else if (state.id === 'tombs_seals' || state.id === 'observatory_orrery') {
    progress = (state.pressed || []).length;
  }
  return `${label} ${Math.min(progress, steps)}/${steps}`;
}

function findSwitch(state, event) {
  const id = event.id ?? event.switchId;
  if (id != null) {
    const byId = state.switches?.find((s) => s.id === id);
    if (byId) return byId;
  }
  if (event.x != null && event.y != null) {
    return state.switches?.find((s) => s.x === event.x && s.y === event.y) || null;
  }
  return null;
}

function findSeal(state, event) {
  const id = event.id ?? event.sealId;
  if (id != null) {
    const byId = state.seals?.find((s) => s.id === id);
    if (byId) return byId;
  }
  if (event.symbol != null) {
    const bySym = state.seals?.find((s) => s.symbol === event.symbol);
    if (bySym) return bySym;
  }
  if (event.x != null && event.y != null) {
    return state.seals?.find((s) => s.x === event.x && s.y === event.y) || null;
  }
  return null;
}

function findPod(state, event) {
  const id = event.id ?? event.podId;
  if (id != null) {
    const byId = state.pods?.find((p) => p.id === id);
    if (byId) return byId;
  }
  if (event.x != null && event.y != null) {
    return state.pods?.find((p) => p.x === event.x && p.y === event.y) || null;
  }
  // First unlooted pod as fallback
  return state.pods?.find((p) => !p.looted) || null;
}

function applyMinesSwitch(state, event, ctx) {
  const out = emptyResult(state);
  if (!state.switches?.length) return out;

  const sw = findSwitch(state, event);
  if (!sw) return out;

  // Idempotent: already on → no-op
  if (sw.on) return out;

  sw.on = true;
  state.progress = state.switches.filter((s) => s.on).length;
  out.messages.push(`Switch engaged (${state.progress}/${state.steps})`);

  const noiseR = RULES.quests?.switchNoise ?? 420;
  out.noise.push({ x: sw.x, y: sw.y, r: noiseR, kind: 'switch' });

  const allOn = state.switches.every((s) => s.on);
  if (allOn && !state.rewardClaimed) {
    state.complete = true;
    state.rewardClaimed = true;
    state.progress = state.steps;
    out.messages.push('Furnace line restored — reward cart unlocked.');
    if (state.rewardSpot) {
      out.rewardContainers.push({
        x: state.rewardSpot.x,
        y: state.rewardSpot.y,
        kind: 'chest',
        questReward: true,
        questId: state.id,
        roomId: state.rewardRoomId ?? null,
        label: 'reward_cart',
      });
    }
    if (state.rewardRoomId != null) {
      out.unlocks.push({ type: 'reward_cart', roomId: state.rewardRoomId, spot: state.rewardSpot });
    }
  }

  return out;
}

function applyPlantSeed(state, event, ctx) {
  const out = emptyResult(state);
  if (state.complete || state.bloomed) return out;

  const needed = state.seedsNeeded ?? (RULES.quests?.rootsSeeds ?? 3);
  if ((state.planted ?? 0) >= needed) {
    state.complete = true;
    return out;
  }

  state.planted = (state.planted ?? 0) + 1;
  if (state.seedsHeld > 0) state.seedsHeld -= 1;
  state.progress = state.planted;
  state.steps = needed;
  out.messages.push(`Seed planted (${state.planted}/${needed})`);

  const tree = state.heartTree || (event.x != null ? { x: event.x, y: event.y } : null);
  if (tree) {
    out.noise.push({ x: tree.x, y: tree.y, r: 180, kind: 'plant', quiet: true });
  }

  if (state.planted >= needed) {
    state.complete = true;
    state.bloomed = true;
    out.messages.push('The Heart Tree blooms.');

    const spot = tree || state.heartTree || { x: event.x, y: event.y };
    // Heartbloom is a bonus on top of normal big-container loot (not a replacement).
    const bonus = [];
    const rng = ctx?.rng;
    const chance = RULES.quests?.heartbloomChance ?? 0.12;
    const roll = rng ? rng.chance(chance) : Math.random() < chance;
    if (roll) bonus.push(makeItem('c_heartbloom'));

    out.rewardContainers.push({
      x: spot?.x,
      y: spot?.y,
      kind: 'main_big',
      questReward: true,
      questId: state.id,
      label: 'bloom_pod',
      bonusItems: bonus.length ? bonus : undefined,
    });
    out.spawns.push({
      kind: 'bloom_pod',
      x: spot?.x,
      y: spot?.y,
      items: bonus,
    });
    out.unlocks.push({ type: 'heart_bloom', spot });
  }

  return out;
}

function applySeedPickup(state, event, ctx) {
  const out = emptyResult(state);
  const pod = findPod(state, event);
  if (!pod || pod.looted) return out;

  pod.looted = true;
  state.seedsHeld = (state.seedsHeld ?? 0) + 1;
  out.messages.push('Seed gathered.');
  out.spawns.push({
    kind: 'seed_item',
    x: pod.x,
    y: pod.y,
    itemId: 'quest_seed',
  });
  return out;
}

function applySealPress(state, event, ctx) {
  const out = emptyResult(state);
  if (!state.seals?.length || !state.order?.length) return out;
  if (state.complete || state.vaultUnlocked) return out;

  const seal = findSeal(state, event);
  if (!seal) return out;

  const nextIdx = state.pressed.length;
  const expected = state.order[nextIdx];
  const symbol = seal.symbol;

  if (symbol === expected) {
    state.pressed.push(symbol);
    seal.lit = true;
    state.progress = state.pressed.length;
    out.messages.push(`Seal lit (${state.progress}/${state.order.length})`);

    if (state.pressed.length >= state.order.length) {
      state.complete = true;
      state.vaultUnlocked = true;
      const isOrrery = state.id === 'observatory_orrery';
      out.messages.push(isOrrery
        ? 'Orrery aligned — archive vault opens.'
        : 'Seals aligned — reliquary vault opens.');
      const unlock = {
        type: isOrrery ? 'archive_vault' : 'reliquary_inner',
        target: state.reliquaryInner,
      };
      if (state.reliquaryInner && typeof state.reliquaryInner === 'object' && state.reliquaryInner.x != null) {
        unlock.x = state.reliquaryInner.x;
        unlock.y = state.reliquaryInner.y;
      } else if (typeof state.reliquaryInner === 'string' || typeof state.reliquaryInner === 'number') {
        unlock.doorId = state.reliquaryInner;
      }
      out.unlocks.push(unlock);
      if (state.reliquaryInner && typeof state.reliquaryInner === 'object' && state.reliquaryInner.x != null) {
        out.rewardContainers.push({
          x: state.reliquaryInner.x,
          y: state.reliquaryInner.y,
          kind: 'chest',
          questReward: true,
          questId: state.id,
          label: isOrrery ? 'archive_vault' : 'reliquary_vault',
        });
      }
    }
  } else {
    // Wrong order: reset and wake the dead / rift
    state.pressed = [];
    state.progress = 0;
    for (const s of state.seals) s.lit = false;
    const isOrrery = state.id === 'observatory_orrery';
    out.messages.push(isOrrery ? 'Wrong dial — the sky forgets.' : 'Wrong seal — the order resets.');
    const noiseR = RULES.quests?.sealWrongNoise ?? 350;
    out.noise.push({
      x: seal.x,
      y: seal.y,
      r: noiseR,
      kind: isOrrery ? 'orrery_wake' : 'seal_wake',
      wake: true,
    });
  }

  return out;
}

/**
 * Apply a host-authoritative quest event.
 * event.kind: 'switch' | 'plant_seed' | 'seal_press' | 'seed_pickup'
 * ctx may include { rng } for chance rolls.
 * Returns { state, messages[], spawns[], unlocks[], rewardContainers[], noise[] }.
 */
export function applyQuestEvent(state, event, ctx = {}) {
  if (!state || !event) return emptyResult(state);

  // Mutate a shallow-cloned top-level so callers can replace references cleanly
  // while nested arrays/objects remain the working quest state.
  const next = state;
  const kind = event.kind || event.type;

  switch (kind) {
    case 'switch':
      return applyMinesSwitch(next, event, ctx);
    case 'plant_seed':
      return applyPlantSeed(next, event, ctx);
    case 'seed_pickup':
      return applySeedPickup(next, event, ctx);
    case 'seal_press':
    case 'dial_press':
      return applySealPress(next, event, ctx);
    default:
      return emptyResult(next);
  }
}

/** JSON-safe snapshot for multiplayer sync. */
export function serializeQuest(state) {
  if (!state) return null;
  return cloneJson(state);
}

/** Apply a remote snapshot onto local quest state (mutates and returns state). */
export function applyQuestSnapshot(state, snap) {
  if (!snap) return state;
  const fresh = cloneJson(snap);
  if (!state) return fresh;
  // Clear then assign so callers keeping a reference stay in sync
  for (const k of Object.keys(state)) delete state[k];
  Object.assign(state, fresh);
  return state;
}
