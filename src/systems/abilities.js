// Active abilities: definitions, slot resolution, activation, and scene effects.
// Imports skill-tree catalogs from attributes.js when the data worker has landed;
// otherwise uses local fallbacks that match the blueprint IDs.

import { TILE } from '../config.js';
import { save } from './save.js';
import { sfx } from './sfx.js';
import * as Attr from '../data/attributes.js';

const FALLBACK_ACTIVES = {
  combat_active_point_blank_blast: {
    id: 'combat_active_point_blank_blast', name: 'Point-Blank Blast', short: 'Blast',
    cd: 30, mana: 0, branch: 'combat',
    desc: 'Cone knockback + stun 1.5s',
  },
  combat_active_breach_charge: {
    id: 'combat_active_breach_charge', name: 'Breach Charge', short: 'Breach',
    cd: 60, mana: 0, branch: 'combat',
    desc: 'Instant breach · 1.5× breach noise',
  },
  arcane_active_phase_blink: {
    id: 'arcane_active_phase_blink', name: 'Phase Blink', short: 'Blink',
    cd: 25, mana: 15, branch: 'arcane', spell: true,
    desc: 'Teleport 120px · slow burst at origin',
  },
  arcane_active_gravity_well: {
    id: 'arcane_active_gravity_well', name: 'Gravity Well', short: 'Well',
    cd: 35, mana: 20, branch: 'arcane', spell: true,
    desc: 'Pull + 40% slow 2.5s',
  },
  surv_active_fortify: {
    id: 'surv_active_fortify', name: 'Fortify', short: 'Fortify',
    cd: 45, mana: 0, branch: 'surv',
    desc: '5s: −45% dmg, immune CC · −15% move',
  },
  surv_active_kinetic_pulse: {
    id: 'surv_active_kinetic_pulse', name: 'Kinetic Pulse', short: 'Pulse',
    cd: 40, mana: 0, branch: 'surv',
    desc: 'Shockwave · clear shots · +25 overshield 5s',
  },
  mobility_active_holo_decoy: {
    id: 'mobility_active_holo_decoy', name: 'Holo Decoy', short: 'Decoy',
    cd: 35, mana: 0, branch: 'mobility',
    desc: 'Decoy runs forward 5s, pulls aggro',
  },
  mobility_active_burst_sprint: {
    id: 'mobility_active_burst_sprint', name: 'Burst Sprint', short: 'Sprint',
    cd: 30, mana: 0, branch: 'mobility',
    desc: '+20% move + free sprint 4s',
  },
  tech_active_emp_pulse: {
    id: 'tech_active_emp_pulse', name: 'EMP Pulse', short: 'EMP',
    cd: 40, mana: 0, branch: 'tech',
    desc: '160px stun machines 3s · disable traps · strip shields',
  },
  tech_active_tactical_scan: {
    id: 'tech_active_tactical_scan', name: 'Tactical Scan', short: 'Scan',
    cd: 45, mana: 0, branch: 'tech',
    desc: '260px reveal enemies/traps/containers 6s',
  },
};

const FALLBACK_KEYSTONES = {
  combat_keystone_adrenaline_reload: { id: 'combat_keystone_adrenaline_reload', name: 'Adrenaline Reload' },
  combat_keystone_executioner: { id: 'combat_keystone_executioner', name: 'Executioner' },
  combat_keystone_heavy_hitter: { id: 'combat_keystone_heavy_hitter', name: 'Heavy Hitter' },
  arcane_keystone_arcane_overflow: { id: 'arcane_keystone_arcane_overflow', name: 'Arcane Overflow' },
  arcane_keystone_mana_shield: { id: 'arcane_keystone_mana_shield', name: 'Mana Shield' },
  arcane_keystone_siphon_mind: { id: 'arcane_keystone_siphon_mind', name: 'Siphon Mind' },
  surv_keystone_second_wind: { id: 'surv_keystone_second_wind', name: 'Second Wind' },
  surv_keystone_shield_siphon: { id: 'surv_keystone_shield_siphon', name: 'Shield Siphon' },
  surv_keystone_last_stand: { id: 'surv_keystone_last_stand', name: 'Last Stand' },
  mobility_keystone_shadow_step: { id: 'mobility_keystone_shadow_step', name: 'Shadow Step' },
  mobility_keystone_light_pack: { id: 'mobility_keystone_light_pack', name: 'Light Pack' },
  mobility_keystone_escape_artist: { id: 'mobility_keystone_escape_artist', name: 'Escape Artist' },
  tech_keystone_scavenger_s_eye: { id: 'tech_keystone_scavenger_s_eye', name: "Scavenger's Eye" },
  tech_keystone_careful_hands: { id: 'tech_keystone_careful_hands', name: 'Careful Hands' },
  tech_keystone_salvage_protocol: { id: 'tech_keystone_salvage_protocol', name: 'Salvage Protocol' },
};

const DATA_ACTIVES = Attr['ACTIVES'];
const DATA_KEYSTONES = Attr['KEYSTONES'];
export const ACTIVES = (DATA_ACTIVES && Object.keys(DATA_ACTIVES).length) ? DATA_ACTIVES : FALLBACK_ACTIVES;
export const KEYSTONES = (DATA_KEYSTONES && Object.keys(DATA_KEYSTONES).length) ? DATA_KEYSTONES : FALLBACK_KEYSTONES;
export const NODES = Attr.NODES || {};

export const ACTIVE_IDS = Object.keys(FALLBACK_ACTIVES);
export const KEYSTONE_IDS = Object.keys(FALLBACK_KEYSTONES);

export function isActiveUnlocked(id, saveData = save.data) {
  if (!id) return false;
  const nodes = saveData?.attrNodes || [];
  if (nodes.includes(id)) return true;
  // Tree not migrated yet: nothing unlocked.
  return false;
}

export function unlockedActives(saveData = save.data) {
  return ACTIVE_IDS.filter((id) => isActiveUnlocked(id, saveData));
}

export function activeAbilitySlots(saveData = save.data) {
  const nodes = Array.isArray(saveData) ? saveData : (saveData?.attrNodes || ['core']);
  if (typeof Attr['activeAbilitySlots'] === 'function') {
    try {
      const n = Attr['activeAbilitySlots'](nodes);
      if (n >= 1) return Math.min(3, n | 0);
    } catch (_) { /* fallback */ }
  }
  let n = 1;
  if (nodes.includes('slot_2')) n = 2;
  if (nodes.includes('slot_3')) n = 3;
  return n;
}

/** Accepts (saveData, id) or legacy (id, saveData). */
export function isKeystoneEnabled(a, b) {
  let saveData = save.data;
  let id = a;
  if (a && typeof a === 'object') {
    saveData = a;
    id = b;
  } else if (b && typeof b === 'object') {
    saveData = b;
    id = a;
  }
  if (typeof Attr['isKeystoneEnabled'] === 'function') {
    try { return !!Attr['isKeystoneEnabled'](saveData, id); } catch (_) { /* fallback */ }
  }
  if (!id) return false;
  const nodes = saveData?.attrNodes || [];
  if (!nodes.includes(id)) return false;
  const toggles = saveData?.keystoneToggles || {};
  return toggles[id] !== false;
}

/** Resolve equipped active id for a slot (0..2). Empty slots auto-fill from unlocked actives. */
export function abilityIdForSlot(slotIndex, saveData = save.data) {
  const slots = activeAbilitySlots(saveData);
  if (slotIndex < 0 || slotIndex >= slots) return null;
  const loadout = Array.isArray(saveData?.abilityLoadout) ? saveData.abilityLoadout : [null, null, null];
  const equipped = loadout[slotIndex];
  if (equipped && isActiveUnlocked(equipped, saveData) && (ACTIVES[equipped] || FALLBACK_ACTIVES[equipped])) {
    return equipped;
  }
  const used = new Set(loadout.filter(Boolean));
  const pool = unlockedActives(saveData).filter((id) => !used.has(id) || id === equipped);
  // Stable fill: first unused unlocked, in tree order.
  const unused = unlockedActives(saveData).filter((id) => !loadout.includes(id));
  return unused[slotIndex] || pool[0] || null;
}

export function resolvedLoadout(saveData = save.data) {
  return [0, 1, 2].map((i) => abilityIdForSlot(i, saveData));
}

export function abilityDef(id) {
  if (!id) return null;
  const src = (DATA_ACTIVES && DATA_ACTIVES[id]) || (ACTIVES && ACTIVES[id]) || FALLBACK_ACTIVES[id];
  if (!src) return null;
  const fb = FALLBACK_ACTIVES[id] || {};
  return {
    ...fb,
    ...src,
    id,
    cd: src.cd ?? src.cooldown ?? fb.cd ?? 30,
    mana: src.mana ?? src.manaCost ?? fb.mana ?? 0,
    name: src.name || fb.name || id,
    short: src.short || fb.short || (src.name || id).slice(0, 8),
  };
}

/** Fill missing gameplay stats so Player/Raid work before stats.js is rewritten. */
export function ensureGameplayStats(s) {
  if (!s || typeof s !== 'object') return s;
  const addMul = (mulKey, addKey) => {
    if (s[mulKey] == null) s[mulKey] = 1 + (s[addKey] || 0);
  };
  addMul('fireRateMul', 'fireRate');
  addMul('chargeTimeMul', 'chargeTime');
  addMul('recoilMul', 'recoil');
  addMul('knockbackMul', 'knockback');
  addMul('rangeMul', 'range');
  addMul('gunRangeMul', 'gunRange');
  addMul('projSpeedMul', 'projSpeed');
  addMul('meleeSwingMul', 'meleeSwing');
  if (s.meleeSpeedMul == null) s.meleeSpeedMul = s.meleeSwingMul;
  addMul('gunNoiseMul', 'gunNoise');
  addMul('walkNoiseMul', 'walkNoise');
  addMul('dodgeNoiseMul', 'dodgeNoise');
  addMul('breachNoiseMul', 'breachNoise');
  addMul('extractNoiseMul', 'extractNoise');
  addMul('healRecvMul', 'healRecv');
  addMul('shieldRegenMul', 'shieldRegen');
  addMul('cellRefillMul', 'cellRefill');
  addMul('shieldCellMul', 'shieldCell');
  addMul('spellManaMul', 'spellMana');
  addMul('spellCostMul', 'spellCost');
  addMul('spellRangeMul', 'spellRange');
  addMul('spellDurMul', 'spellDur');
  addMul('spellDurationMul', 'spellDuration');
  addMul('spellAoeMul', 'spellAoe');
  addMul('sprintDrainMul', 'sprintDrain');
  addMul('overweightPenMul', 'overweightPen');
  if (s.overweightMul == null) s.overweightMul = s.overweightPenMul;
  addMul('containerTimeMul', 'containerTime');
  addMul('extractTimerMul', 'extractTimer');
  addMul('hatchActivateMul', 'hatchActivate');
  addMul('offeringMul', 'offering');
  addMul('hazardDmgMul', 'hazardDmg');
  addMul('reviveSpeedMul', 'reviveSpeed');
  addMul('droneHpMul', 'droneHp');
  addMul('droneRepairMul', 'droneRepair');
  addMul('droneSpeedMul', 'droneSpeed');
  addMul('droneCdMul', 'droneCd');
  addMul('droneRangeMul', 'droneRange');
  addMul('turretDmgMul', 'turretDmg');
  addMul('turretAmmoMul', 'turretAmmo');
  addMul('droneEffMul', 'droneEff');
  addMul('reactiveShockMul', 'reactiveShock');
  if (s.sellPriceBonus == null) s.sellPriceBonus = 0.5 + (s.sellPrice || 0);
  if (s.sellPriceMul == null) s.sellPriceMul = (s.sellPriceBonus || 0.5) / 0.5;
  if (s.healUseSpeed == null) s.healUseSpeed = 1;
  if (s.magBonus == null) s.magBonus = s.magSize || s.magazine || 0;
  if (s.magSize == null) s.magSize = s.magBonus || 0;
  if (s.critMul == null) s.critMul = 1.6 + (s.critDmg || 0);
  if (s.armorPierceBonus == null) s.armorPierceBonus = s.armorPierce || s.ap || 0;
  if (s.armorPierce == null) s.armorPierce = s.armorPierceBonus;
  if (s.staminaDelayBonus == null) s.staminaDelayBonus = s.staminaDelay || 0;
  if (s.staminaDelay == null) s.staminaDelay = s.staminaDelayBonus;
  if (s.dodgeInvulnBonus == null) s.dodgeInvulnBonus = s.dodgeInvuln || 0;
  if (s.dodgeInvuln == null) s.dodgeInvuln = s.dodgeInvulnBonus;
  if (s.castMoveSpeed == null) s.castMoveSpeed = 0.55 + (s.castMove || 0);
  if (s.shieldRegenDelayBonus == null) s.shieldRegenDelayBonus = s.shieldRegenDelay || 0;
  if (s.shieldRegenDelay == null) s.shieldRegenDelay = s.shieldRegenDelayBonus;
  if (s.aegisDrBonus == null) s.aegisDrBonus = s.aegisRed || 0;
  if (s.aegisRed == null) s.aegisRed = s.aegisDrBonus;
  if (s.hatchTimeBonus == null) s.hatchTimeBonus = s.hatchTime || 0;
  if (s.bleedOutBonus == null) s.bleedOutBonus = s.bleedTimeBonus || s.bleedTime || 0;
  if (s.bleedTimeBonus == null) s.bleedTimeBonus = s.bleedOutBonus;
  if (s.reviveHpBonus == null) s.reviveHpBonus = s.reviveHp != null ? s.reviveHp : 0.4;
  if (s.reviveHp == null) s.reviveHp = s.reviveHpBonus;
  if (s.phaseBreakBonus == null) s.phaseBreakBonus = s.phaseInvulnBonus || 0;
  if (s.gunRangeMul == null) s.gunRangeMul = s.rangeMul || 1;
  if (s.rangeMul == null) s.rangeMul = s.gunRangeMul;
  if (s.spellCostMul == null) s.spellCostMul = s.spellManaMul || 1;
  if (s.spellManaMul == null) s.spellManaMul = s.spellCostMul;
  if (s.spellDurationMul == null) s.spellDurationMul = s.spellDurMul || 1;
  if (s.spellDurMul == null) s.spellDurMul = s.spellDurationMul;
  if (s.shieldCellMul == null) s.shieldCellMul = s.cellRefillMul || 1;
  if (s.cellRefillMul == null) s.cellRefillMul = s.shieldCellMul;
  if (s.collectorSlotsBonus == null) s.collectorSlotsBonus = s.collectorSlots || 0;
  if (s.phaseInvulnBonus == null) s.phaseInvulnBonus = s.phaseBreakBonus || 0;
  if (s.activeSlots == null) s.activeSlots = activeAbilitySlots(save.data);
  return s;
}

export function critMulOf(stats) {
  if (stats?.critMul != null) return stats.critMul;
  return 1.6 + (stats?.critDmg || 0);
}

export function magCap(gs, stats) {
  return Math.max(1, Math.round((gs?.mag || 0) + (stats?.magBonus || stats?.magSize || 0)));
}

export function ensurePlayerAbilityState(player) {
  if (!player.abilityCd) player.abilityCd = {};
  if (!player.keystoneState) player.keystoneState = {};
  if (player.abilityBuffs == null) {
    player.abilityBuffs = {
      fortify: 0, burst: 0, overshield: 0, overshieldT: 0,
      shadowStep: 0, secondWindMove: 0,
    };
  }
  ensureGameplayStats(player.stats);
}

export function tickAbilities(player, dt) {
  ensurePlayerAbilityState(player);
  for (const k of Object.keys(player.abilityCd)) {
    if (player.abilityCd[k] > 0) player.abilityCd[k] -= dt;
  }
  const b = player.abilityBuffs;
  if (b.fortify > 0) b.fortify -= dt;
  if (b.burst > 0) b.burst -= dt;
  if (b.overshieldT > 0) {
    b.overshieldT -= dt;
    if (b.overshieldT <= 0) b.overshield = 0;
  }
  if (b.shadowStep > 0) b.shadowStep -= dt;
  if (b.secondWindMove > 0) b.secondWindMove -= dt;
}

export function abilityMoveMul(player) {
  const b = player.abilityBuffs || {};
  let m = 1;
  if (b.fortify > 0) m *= 0.85;
  if (b.burst > 0) m *= 1.2;
  if (b.secondWindMove > 0) m *= 1.08;
  return m;
}

export function tryActivate(player, slotIndex) {
  if (!player || player.dead || player.downed || player.extracted) return false;
  ensurePlayerAbilityState(player);
  const s = player.scene;
  if (s?.paused) return false;
  const id = abilityIdForSlot(slotIndex);
  if (!id) {
    s?.hud?.message?.('No ability in that slot', 'red');
    sfx.play('deny');
    return false;
  }
  const def = abilityDef(id);
  if (!def) return false;
  if ((player.abilityCd[id] || 0) > 0) {
    sfx.play('deny');
    s?.hud?.message?.(`${def.name} · ${player.abilityCd[id].toFixed(1)}s`, 'red');
    return false;
  }
  const manaCost = def.mana || 0;
  if (manaCost > 0 && player.mana < manaCost) {
    sfx.play('empty');
    s?.hud?.message?.('Not enough mana', 'red');
    return false;
  }
  const ok = applyAbility(player, def);
  if (!ok) return false;
  if (manaCost > 0) player.mana -= manaCost;
  const cdMul = def.spell ? (player.stats.cooldownMul || 1) : 1;
  player.abilityCd[id] = Math.max(0.5, def.cd * cdMul);
  s?.hud?.log?.(def.name);
  return true;
}

function applyAbility(player, def) {
  const s = player.scene;
  switch (def.id) {
    case 'combat_active_point_blank_blast': return doPointBlank(player, s);
    case 'combat_active_breach_charge': return doBreachCharge(player, s);
    case 'arcane_active_phase_blink': return doPhaseBlink(player, s);
    case 'arcane_active_gravity_well': return doGravityWell(player, s);
    case 'surv_active_fortify': return doFortify(player, s);
    case 'surv_active_kinetic_pulse': return doKineticPulse(player, s);
    case 'mobility_active_holo_decoy': return doHoloDecoy(player, s);
    case 'mobility_active_burst_sprint': return doBurstSprint(player, s);
    case 'tech_active_emp_pulse': return doEmp(player, s);
    case 'tech_active_tactical_scan': return doScan(player, s);
    default:
      s?.hud?.message?.('Unknown ability', 'red');
      return false;
  }
}

function angDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function doPointBlank(player, s) {
  const range = 78;
  const half = 0.72;
  sfx.play('melee');
  s.fx.muzzle(player.x + Math.cos(player.aim) * 10, player.y + Math.sin(player.aim) * 10, player.aim, true);
  s.fx.ring(player.x, player.y, range, 0xffe08a, 280, 0.45);
  s.fx.shake(0.008, 90);
  s.noise(player.x, player.y, 90 * (player.stats.noiseMul || 1));
  const kb = 220 * (player.stats.knockbackMul || 1);
  for (const e of s.enemies.values()) {
    if (e.dead) continue;
    const dx = e.x - player.x;
    const dy = e.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist > range + (e.def.size || 16) / 2) continue;
    if (Math.abs(angDiff(Math.atan2(dy, dx), player.aim)) > half) continue;
    e.windup = 0;
    e.sprite?.clearTint?.();
    s.damageEnemy(e, {
      amount: 8, element: 'physical', isBullet: false, ap: 0.2,
      knock: kb, angle: Math.atan2(dy, dx), from: player.id, stun: 1.5,
    });
  }
  return true;
}

function facingTarget(player, s) {
  const reach = 36;
  const fx = player.x + Math.cos(player.aim) * 22;
  const fy = player.y + Math.sin(player.aim) * 22;
  let best = null;
  let bestD = reach;
  for (const b of s.breaches.values()) {
    if (b.broken) continue;
    for (const [tx, ty] of b.room.cracks || []) {
      const cx = tx * TILE + 8;
      const cy = ty * TILE + 8;
      const d = Math.min(Math.hypot(cx - player.x, cy - player.y), Math.hypot(cx - fx, cy - fy));
      if (d < bestD) { bestD = d; best = { kind: 'door', breach: b, x: cx, y: cy }; }
    }
  }
  for (const c of s.containers.values()) {
    if (c.opened) continue;
    const sealed = c.sealed || (c.vineLocked && !c.vinesCut) || c.kind === 'breach';
    if (!sealed && c.kind !== 'breach') continue;
    const d = Math.min(Math.hypot(c.wx - player.x, c.wy - player.y), Math.hypot(c.wx - fx, c.wy - fy));
    if (d < bestD + 6) { bestD = d; best = { kind: 'cache', container: c, x: c.wx, y: c.wy }; }
  }
  return best;
}

function doBreachCharge(player, s) {
  const tgt = facingTarget(player, s);
  if (!tgt) {
    s.hud.message('Face a jammed door or sealed cache', 'red');
    sfx.play('deny');
    return false;
  }
  const IxNoise = 380;
  const noise = IxNoise * 1.5 * (player.stats.breachNoiseMul || 1) * (player.stats.noiseMul || 1);
  sfx.play('explode');
  s.fx.shake(0.012, 220);
  s.fx.particles(tgt.x, tgt.y, { count: 16, color: 0xffb469, speed: 80, life: 400, size: 2 });
  s.noise(tgt.x, tgt.y, noise);
  if (tgt.kind === 'door') {
    tgt.breach.progress = 1;
    s.breachRoom(tgt.breach.room.id);
  } else {
    const c = tgt.container;
    if (c.vineLocked && !c.vinesCut) s.cutContainerVines(c.id);
    if (c.sealed) {
      c.sealed = false;
      c.sprite?.clearTint?.().setAlpha?.(1);
    }
    c.opening = false;
    s.requestOpen(c);
  }
  return true;
}

function blinkLanding(player, s, dist) {
  let last = { x: player.x, y: player.y };
  const steps = 12;
  for (let i = 1; i <= steps; i++) {
    const t = (dist * i) / steps;
    const x = player.x + Math.cos(player.aim) * t;
    const y = player.y + Math.sin(player.aim) * t;
    const tx = Math.floor(x / TILE);
    const ty = Math.floor(y / TILE);
    if (s.solidAt(tx, ty)) break;
    last = { x, y };
  }
  return last;
}

function doPhaseBlink(player, s) {
  const ox = player.x;
  const oy = player.y;
  const dest = blinkLanding(player, s, 120);
  player.sprite.setPosition(dest.x, dest.y);
  player.sprite.body?.reset?.(dest.x, dest.y);
  player.invuln = Math.max(player.invuln, 0.18);
  sfx.play('blink');
  s.fx.particles(ox, oy, { count: 12, color: 0xc98cff, speed: 70, life: 320 });
  s.fx.ring(ox, oy, 46, 0xb58cff, 360, 0.5);
  s.fx.particles(dest.x, dest.y, { count: 8, color: 0xe0c8ff, speed: 50, life: 240 });
  s.noise(ox, oy, 70 * (player.stats.magicNoiseMul || 1) * (player.stats.noiseMul || 1));
  const dur = 2.2 * (player.stats.spellDurationMul || player.stats.spellDurMul || 1);
  for (const e of s.enemies.values()) {
    if (e.dead) continue;
    if (Math.hypot(e.x - ox, e.y - oy) > 52) continue;
    e.slow = Math.max(e.slow, dur);
    e.slowMul = 0.55;
  }
  return true;
}

function aimPoint(player, s, maxR) {
  // Prefer current pointer aim already stored on the last input; fall back to facing.
  const ax = player._aimX;
  const ay = player._aimY;
  if (ax != null && ay != null) {
    const dx = ax - player.x;
    const dy = ay - player.y;
    const d = Math.hypot(dx, dy) || 1;
    const t = Math.min(maxR, d);
    return { x: player.x + (dx / d) * t, y: player.y + (dy / d) * t };
  }
  return { x: player.x + Math.cos(player.aim) * maxR, y: player.y + Math.sin(player.aim) * maxR };
}

function doGravityWell(player, s) {
  const pt = aimPoint(player, s, 150);
  const r = 64 * (player.stats.spellAoeMul || 1);
  const dur = 2.5 * (player.stats.spellDurationMul || player.stats.spellDurMul || 1);
  sfx.play('void');
  s.fx.ring(pt.x, pt.y, r, 0x7a4cff, 400, 0.55);
  s.noise(pt.x, pt.y, 80 * (player.stats.magicNoiseMul || 1));
  const sprite = s.add.image(pt.x, pt.y, s.textures.exists('thorn_zone') ? 'thorn_zone' : 'ring')
    .setDepth(2).setTint(0x6a3cff).setAlpha(0.7).setScale((r * 2) / 24);
  s.zones.push({
    id: 'well' + Math.random().toString(36).slice(2, 7),
    x: pt.x, y: pt.y, r, t: dur, heal: 0, root: 0, team: player.team, owner: player.id,
    dmg: 0, slow: 0.4, pull: 180, sprite, tick: 0,
  });
  for (const e of s.enemies.values()) {
    if (e.dead) continue;
    const d = Math.hypot(e.x - pt.x, e.y - pt.y);
    if (d > r || d < 2) continue;
    const a = Math.atan2(pt.y - e.y, pt.x - e.x);
    e.knockVx = Math.cos(a) * 160;
    e.knockVy = Math.sin(a) * 160;
    e.sprite.body.velocity.x += e.knockVx;
    e.sprite.body.velocity.y += e.knockVy;
    e.slow = Math.max(e.slow, dur);
    e.slowMul = 0.6;
  }
  return true;
}

function doFortify(player, s) {
  ensurePlayerAbilityState(player);
  player.abilityBuffs.fortify = 5;
  player.rooted = 0;
  sfx.play('shield_hit');
  s.fx.ring(player.x, player.y, 28, 0x9fe08a, 320, 0.7);
  s.hud.message('Fortify', 'codex');
  return true;
}

function doKineticPulse(player, s) {
  ensurePlayerAbilityState(player);
  const r = 92;
  sfx.play('explode');
  s.fx.ring(player.x, player.y, r, 0x7fd0ff, 340, 0.6);
  s.fx.shake(0.007, 80);
  s.noise(player.x, player.y, 100 * (player.stats.noiseMul || 1));
  const kb = 200 * (player.stats.knockbackMul || 1);
  for (const e of s.enemies.values()) {
    if (e.dead) continue;
    const d = Math.hypot(e.x - player.x, e.y - player.y);
    if (d > r) continue;
    s.damageEnemy(e, {
      amount: 6, element: 'physical', isBullet: false, knock: kb,
      angle: Math.atan2(e.y - player.y, e.x - player.x), from: player.id,
    });
  }
  for (const p of s.projectiles) {
    if (p.dead || !p.enemyOwned) continue;
    if (Math.hypot(p.x - player.x, p.y - player.y) > r) continue;
    p.dead = true;
    p.sprite?.destroy?.();
    s.fx.spark(p.x, p.y);
  }
  player.abilityBuffs.overshield = 25;
  player.abilityBuffs.overshieldT = 5;
  return true;
}

function doHoloDecoy(player, s) {
  sfx.play('blink');
  const decoy = spawnDecoy(s, player);
  s.decoys = s.decoys || [];
  s.decoys.push(decoy);
  s.hud.message('Decoy deployed', 'codex');
  return true;
}

export function spawnDecoy(scene, player) {
  const tex = scene.textures.exists('e_drone') ? 'e_drone' : 'bullet';
  const sprite = scene.add.image(player.x, player.y, tex).setDepth(19).setAlpha(0.55).setTint(0x7fd0ff);
  const aim = player.aim;
  return {
    id: 'decoy_' + Math.random().toString(36).slice(2, 7),
    decoy: true,
    local: true,
    team: player.team,
    x: player.x,
    y: player.y,
    vx: Math.cos(aim) * 92,
    vy: Math.sin(aim) * 92,
    aim,
    dead: false,
    extracted: false,
    downed: false,
    invisible: 0,
    lightRadius: 50,
    sneaking: false,
    life: 5,
    sprite,
    takeDamage() { /* hologram soaks attention, not HP */ },
    update(dt) {
      this.life -= dt;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      const tx = Math.floor(this.x / TILE);
      const ty = Math.floor(this.y / TILE);
      if (scene.solidAt(tx, ty)) {
        this.vx *= -0.2;
        this.vy *= -0.2;
        this.x -= this.vx * dt * 2;
        this.y -= this.vy * dt * 2;
      }
      this.sprite.setPosition(this.x, this.y);
      this.sprite.setAlpha(0.35 + 0.25 * Math.sin(scene.time_ * 10));
      if (this.life <= 0) this.destroy();
    },
    destroy() {
      this.dead = true;
      this.sprite?.destroy();
    },
  };
}

function doBurstSprint(player, s) {
  ensurePlayerAbilityState(player);
  player.abilityBuffs.burst = 4;
  player.stamina = Math.min(player.stats.stamina, player.stamina + 20);
  sfx.play('dodge');
  s.fx.particles(player.x, player.y, { count: 8, color: 0x6be0a0, speed: 50, life: 260 });
  return true;
}

function doEmp(player, s) {
  const r = 160;
  sfx.play('lightning');
  s.fx.ring(player.x, player.y, r, 0x7fd0ff, 420, 0.55);
  s.fx.lightning([[player.x, player.y], [player.x + 20, player.y - 16], [player.x - 18, player.y + 10]]);
  s.noise(player.x, player.y, 140);
  for (const e of s.enemies.values()) {
    if (e.dead) continue;
    if (Math.hypot(e.x - player.x, e.y - player.y) > r) continue;
    if (e.shield > 0) e.shield = 0;
    const machine = e.def.family === 'machines' || e.type === 'turret' || e.def.atk === 'turret';
    if (machine) {
      e.stun = Math.max(e.stun, e.isBoss ? 1.2 : 3);
      e.windup = 0;
    }
    s.fx.particles(e.x, e.y, { count: 5, color: 0x9fd8ff, speed: 40, life: 220 });
  }
  for (const t of [...s.traps]) {
    if (Math.hypot(t.x - player.x, t.y - player.y) > r) continue;
    t.sprite?.destroy();
    s.traps.splice(s.traps.indexOf(t), 1);
    s.ev?.('trapGone', { id: t.id });
  }
  return true;
}

function doScan(player, s) {
  sfx.play('cast_charge');
  s.fx.ring(player.x, player.y, 260, 0xffd35a, 500, 0.35);
  s.scanUntil = (s.time_ || 0) + 6;
  s.scanX = player.x;
  s.scanY = player.y;
  s.scanR = 260;
  s.hud.message('Scan pulse', 'codex');
  return true;
}

export function scanActive(scene) {
  return scene && scene.scanUntil > (scene.time_ || 0);
}

export function scanReveals(scene, x, y) {
  if (!scanActive(scene)) return false;
  return Math.hypot(x - (scene.scanX || 0), y - (scene.scanY || 0)) <= (scene.scanR || 260);
}

/** Used by HUD. */
export function abilityHudSlots(player) {
  ensurePlayerAbilityState(player);
  const n = Math.min(3, player.stats.activeSlots || activeAbilitySlots());
  const binds = ['ability1', 'ability2', 'ability3'];
  const out = [];
  for (let i = 0; i < n; i++) {
    const id = abilityIdForSlot(i);
    const def = abilityDef(id);
    const cd = id ? (player.abilityCd[id] || 0) : 0;
    const mana = def?.mana || 0;
    out.push({
      id, def, cd, cdMax: def?.cd || 1, mana,
      noMana: mana > 0 && player.mana < mana,
      bind: binds[i],
    });
  }
  return out;
}

void NODES;
