// @ts-check
import { serializeQuest, applyQuestSnapshot } from './quests.js';
import { resolveRaidMods } from '../data/raidModifiers.js';
import { deepDepthStatMul, MAX_DEEP_MUTATORS } from '../data/deepDive.js';
import { setBlueprintChanceMul, setHealDropMul } from './loot.js';
import { serializeArchonArena, applyArchonArenaSnap, createArchonArenaState } from '../scenes/raid/RaidBossArena.js';

/**
 * Compact multiplayer world snapshot for host migration.
 * Clients keep the latest; the new host rebuilds authority from scene + snap.
 */
export function buildWorldSnapshot(scene) {
  if (!scene) return null;
  const enemies = [];
  for (const e of scene.enemies?.values?.() || []) {
    if (e.dead) continue;
    enemies.push({
      id: e.id,
      type: e.type,
      x: Math.round(e.x),
      y: Math.round(e.y),
      hp: Math.round(e.hp),
      def: Math.round(e.defense || e.def?.def || 0),
      defShred: e.defShred || 0,
      shield: 0,
      state: e.state || 'idle',
      facing: +(Number(e.facing || 0).toFixed(2)),
      isElite: !!e.isElite,
      bossPhase: e.bossPhase || 0,
      coreExposed: !!e.coreExposed,
    });
  }
  const containers = [];
  for (const [id, c] of scene.containers || []) {
    containers.push({
      id,
      opened: !!c.opened,
      vinesCut: !!c.vinesCut,
      sealed: !!c.sealed,
      kind: c.kind,
      wx: c.wx,
      wy: c.wy,
    });
  }
  const pickups = [];
  for (const [id, p] of scene.pickups || []) {
    pickups.push({
      id,
      x: Math.round(p.x),
      y: Math.round(p.y),
      item: p.item ? { ...p.item } : null,
      credits: p.credits || 0,
    });
  }
  const doors = [];
  for (const [id, d] of scene.doors || []) {
    doors.push({ id, open: !!d.open, tx: d.tx, ty: d.ty });
  }
  const breaches = [];
  for (const [id, b] of scene.breaches || []) {
    breaches.push({ id, progress: b.progress || 0, broken: !!b.broken });
  }
  const extracts = (scene.extractPoints || []).map((e) => ({
    id: e.id,
    type: e.type,
    x: e.x,
    y: e.y,
    active: !!e.active,
    used: !!e.used,
    timer: e.timer || 0,
    startT: e.startT || 0,
  }));
  const roster = [];
  if (scene.me) {
    roster.push({
      id: scene.myId,
      dead: !!scene.me.dead,
      downed: !!scene.me.downed,
      extracted: !!scene.me.extracted,
      x: Math.round(scene.me.x),
      y: Math.round(scene.me.y),
      hp: Math.round(scene.me.hp),
    });
  }
  for (const [id, r] of scene.remote || []) {
    roster.push({
      id,
      dead: !!r.dead,
      downed: !!r.downed,
      extracted: !!r.extracted,
      x: Math.round(r.x),
      y: Math.round(r.y),
      hp: Math.round(r.hp || 0),
    });
  }
  return {
    t: 'worldSnap',
    seed: scene.seed,
    biome: scene.biome?.id,
    time: scene.time_,
    hazardLevel: scene.hazardLevel || 0,
    hazardText: scene.hazardText || '',
    objectiveText: scene.objectiveText || '',
    generatorOn: !!scene.generatorOn,
    altarUsed: !!scene.altarUsed,
    hatchOpenUntil: scene.hatchOpenUntil || 0,
    tier: scene.mods?.tier || 'standard',
    mutators: [...(scene.mods?.mutators || [])],
    eliteKills: scene.eliteKills || 0,
    bossKilled: !!scene.bossKilled,
    quest: serializeQuest(scene.quest),
    enemies,
    containers,
    pickups,
    doors,
    breaches,
    extracts,
    roster,
    boss: scene.boss && !scene.boss.dead
      ? {
          id: scene.boss.id,
          type: scene.boss.type,
          x: scene.boss.x,
          y: scene.boss.y,
          hp: scene.boss.hp,
          bossPhase: scene.boss.bossPhase || 1,
          coreExposed: !!scene.boss.coreExposed,
        }
      : null,
    // Phase 5 PR4 — Archon phase / arena / conduits / safe ring
    archonArena: serializeArchonArena(scene.archonArena),
    // Phase 5 PR3 — map interactivity for late joiners / host transfer
    cover: scene.getCoverSnap?.() || [],
    explosives: scene.getExplosiveSnap?.() || [],
    shortcuts: scene.getShortcutSnap?.() || [],
    biomeTraps: scene.getTrapSnap?.() || [],
    hazardState: scene.getHazardSnap?.() || null,
    deepDive: scene.deepDive?.active ? { ...scene.deepDive } : null,
    deepDiveCarry: scene.cfg?.deepDiveCarry ? { ...scene.cfg.deepDiveCarry } : null,
    raidEvent: scene.serializeRaidEvent?.() || null,
  };
}

export function applyWorldSnapshot(scene, snap) {
  if (!scene || !snap) return;
  if (typeof snap.time === 'number') scene.time_ = snap.time;
  if (snap.hazardLevel != null) scene.hazardLevel = snap.hazardLevel;
  if (snap.hazardText != null) scene.hazardText = snap.hazardText;
  if (snap.objectiveText != null) scene.objectiveText = snap.objectiveText;
  if (snap.generatorOn != null) scene.generatorOn = snap.generatorOn;
  if (snap.altarUsed != null) scene.altarUsed = snap.altarUsed;
  if (snap.hatchOpenUntil != null) scene.hatchOpenUntil = snap.hatchOpenUntil;
  if (snap.tier != null || Array.isArray(snap.mutators)) {
    const deepActive = !!(snap.deepDive?.active || scene.deepDive?.active || scene.cfg?.deepDive?.active);
    const depth = snap.deepDive?.depth || scene.deepDive?.depth || scene.cfg?.deepDive?.depth || 1;
    const biomeId = snap.biome || scene.biome?.id || null;
    const setup = {
      tier: snap.tier || 'standard',
      mutators: Array.isArray(snap.mutators) ? snap.mutators : [],
      seed: snap.seed ?? scene.seed ?? 0,
      training: !!scene.training,
      biomeId,
    };
    if (deepActive) {
      Object.assign(setup, {
        deepDive: true,
        authoritativeMutators: true,
        mutatorsMax: MAX_DEEP_MUTATORS,
      });
    }
    let mods = resolveRaidMods(setup);
    if (deepActive) {
      const statMul = deepDepthStatMul(depth);
      mods = { ...mods, hp: mods.hp * statMul, dmg: mods.dmg * statMul };
    }
    scene.mods = mods;
    if (scene.cfg) {
      scene.cfg.tier = setup.tier;
      scene.cfg.mutators = [...setup.mutators];
    }
    if (scene.isAuthority) {
      setBlueprintChanceMul(scene.mods.bpMul);
      setHealDropMul(scene.mods.famine ? 0.5 : 1);
    }
  }
  if (typeof snap.eliteKills === 'number') scene.eliteKills = snap.eliteKills;
  if (snap.bossKilled) scene.bossKilled = true;

  if (snap.deepDive?.active) {
    scene.deepDive = { ...snap.deepDive };
    if (scene.cfg) {
      scene.cfg.deepDive = { ...snap.deepDive };
      if (snap.deepDiveCarry) scene.cfg.deepDiveCarry = { ...snap.deepDiveCarry };
    }
  }

  if (snap.quest && scene.quest) {
    applyQuestSnapshot(scene.quest, snap.quest);
    try { scene.refreshQuestSprites?.(); } catch (_) { /* ignore */ }
  }

  for (const c of snap.containers || []) {
    const local = scene.containers?.get?.(c.id);
    if (!local) continue;
    if (c.opened && !local.opened) scene.markOpened?.(c.id);
    if (c.vinesCut) local.vinesCut = true;
    if (c.sealed != null) local.sealed = c.sealed;
  }

  for (const b of snap.breaches || []) {
    const local = scene.breaches?.get?.(b.id);
    if (!local) continue;
    local.progress = b.progress || 0;
    if (b.broken && !local.broken) scene.breachRoom?.(b.id, true);
  }

  for (const d of snap.doors || []) {
    const local = scene.doors?.get?.(d.id);
    if (local && d.open && !local.open) scene.openDoor?.(d.id, null, true);
  }

  for (const e of snap.extracts || []) {
    const local = (scene.extractPoints || []).find((x) => x.id === e.id);
    if (!local) continue;
    local.active = !!e.active;
    local.used = false; // extracts are reusable — never keep a spent lock across snaps
    local.timer = e.timer || 0;
    local.startT = e.startT || 0;
    if (local.sprite) {
      if (local.active) {
        local.sprite.setTint(local.type === 'hatch' || local.type === 'exit_small' ? 0x7fd0ff : 0xffd35a);
      } else {
        local.sprite.clearTint();
        if (local.type === 'exit_small') local.sprite.setTint(0xa0d0ff);
      }
    }
    if ((local.type === 'hatch' || local.type === 'exit_small') && local.active) {
      scene.hatchOpenUntil = (local.startT || 0) + (local.timer || 0);
    }
  }

  for (const e of snap.enemies || []) {
    let local = scene.enemies?.get?.(e.id);
    if (!local) {
      // addEnemy expects tile coords in some call sites — use world/16 when needed
      const tx = Math.floor(e.x / 16);
      const ty = Math.floor(e.y / 16);
      try {
        scene.addEnemy?.({ id: e.id, type: e.type, x: tx, y: ty, isElite: !!e.isElite });
      } catch (_) { /* ignore */ }
      local = scene.enemies?.get?.(e.id);
    }
    if (local) {
      local.hp = e.hp;
      if (e.def != null) local.defense = e.def;
      local.defShred = e.defShred || 0;
      local.shield = 0;
      if (e.isElite != null) local.isElite = !!e.isElite;
      if (e.bossPhase != null) local.bossPhase = e.bossPhase;
      if (e.coreExposed != null) local.coreExposed = !!e.coreExposed;
      const flags = (e.state === 'attack' ? 1 : 0)
        | (e.isElite ? 2 : 0)
        | (((e.bossPhase || 0) & 3) << 2)
        | (e.coreExposed ? 16 : 0);
      try {
        local.sprite?.setPosition?.(e.x, e.y);
        local.applyNetFlags?.(flags);
        local.netApply?.(e.x, e.y, e.hp, e.def ?? e.shield ?? local.defense ?? 0, e.state === 'attack' ? 'attack' : 'idle', e.facing || 0, 0, 0);
      } catch (_) { /* ignore */ }
    }
  }

  for (const p of snap.pickups || []) {
    if (scene.pickups?.has?.(p.id)) continue;
    try {
      scene.spawnPickup?.(
        { id: p.id, x: p.x, y: p.y, item: p.item, credits: p.credits },
        true,
      );
    } catch (_) { /* ignore */ }
  }

  for (const r of snap.roster || []) {
    if (r.id === scene.myId) continue;
    const rp = scene.remote?.get?.(r.id);
    if (!rp) continue;
    rp.dead = !!r.dead;
    rp.downed = !!r.downed;
    rp.extracted = !!r.extracted;
  }

  // Phase 5 PR4 Archon arena
  if (snap.archonArena) {
    scene.archonArena = applyArchonArenaSnap(scene.archonArena || createArchonArenaState({
      cx: snap.archonArena.arena?.cx,
      cy: snap.archonArena.arena?.cy,
    }), snap.archonArena);
    if (scene.boss && snap.archonArena.phase) {
      scene.boss.bossPhase = snap.archonArena.phase;
    }
    if (snap.archonArena.safeRingRadius != null) {
      scene.applyArchonSafeRing?.(snap.archonArena.safeRingRadius);
    }
  }

  // Phase 5 PR3 interactivity
  if (snap.cover) scene.applyCoverSnapshot?.(snap.cover);
  if (snap.explosives) scene.applyExplosiveSnapshot?.(snap.explosives);
  if (snap.shortcuts) scene.applyShortcutSnapshot?.(snap.shortcuts);
  if (snap.biomeTraps) scene.applyTrapSnapshot?.(snap.biomeTraps);
  if (snap.hazardState) scene.applyHazardSnapshot?.(snap.hazardState);
  if (snap.raidEvent !== undefined) scene.applyRaidEventSnap?.(snap.raidEvent);
}
