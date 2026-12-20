// Keystone trigger helpers. Toggle: saveData.keystoneToggles[id] !== false.

import { ITEMS, makeItem } from '../data/items.js';
import { save } from './save.js';
import { isKeystoneEnabled, ensurePlayerAbilityState } from './abilities.js';
import { sfx } from './sfx.js';

export { isKeystoneEnabled };

function ks(player) {
  ensurePlayerAbilityState(player);
  return player.keystoneState;
}

function on(player, id) {
  return isKeystoneEnabled(save.data, id);
}

export function keystoneOnKill(player, enemy, { spell = false, manaCost = 0 } = {}) {
  if (!player || !enemy) return;
  const st = ks(player);

  if (on(player, 'combat_keystone_adrenaline_reload') && (st.adrenalineIcd || 0) <= 0) {
    const w = player.weapon?.();
    const d = w && ITEMS[w.id];
    if (d?.type === 'gun') {
      const mag = w.mag || 0;
      const cap = w._magCap || mag || 1;
      const refill = Math.max(1, Math.round(cap * 0.15));
      if (!player.scene?.training) {
        const ammo = d.stats?.ammo;
        const took = ammo ? player.inv.takeAmmo(ammo, refill) : 0;
        w.mag = mag + took;
      } else {
        w.mag = mag + refill;
      }
      st.adrenalineIcd = 12;
      player.scene?.hud?.log?.('Adrenaline Reload');
    }
  }

  if (on(player, 'surv_keystone_shield_siphon') && (st.siphonIcd || 0) <= 0) {
    if (player.shieldMax > 0) {
      player.shield = Math.min(player.shieldMax, player.shield + 3);
      if (player.inv.eq.shield) player.inv.eq.shield.charge = player.shield;
      st.siphonIcd = 5;
    }
  }

  if (spell && on(player, 'arcane_keystone_arcane_overflow') && (st.overflowIcd || 0) <= 0) {
    const refund = Math.max(0, (manaCost || player.lastSpellMana || 0) * 0.1);
    if (refund > 0) player.mana = Math.min(player.stats.mana, player.mana + refund);
    for (const k of Object.keys(player.cooldowns || {})) {
      if (player.cooldowns[k] > 0) player.cooldowns[k] = Math.max(0, player.cooldowns[k] - 0.5);
    }
    st.overflowIcd = 6;
    player.scene?.fx?.particles?.(player.x, player.y, { count: 6, color: 0xc98cff, speed: 40, life: 240 });
  }
}

export function keystoneDamageMul(player, enemy, { melee = false } = {}) {
  if (!on(player, 'combat_keystone_executioner') || !enemy) return 1;
  const max = enemy.maxHp || 1;
  if (enemy.hp / max < 0.25) return 1.08;
  void melee;
  return 1;
}

export function keystoneBreachMul(player) {
  return on(player, 'combat_keystone_heavy_hitter') ? 1.25 : 1;
}

export function keystoneMeleeKnockMul(player) {
  return on(player, 'combat_keystone_heavy_hitter') ? 1.15 : 1;
}

export function keystoneOnSpellHit(player) {
  if (!on(player, 'arcane_keystone_siphon_mind')) return;
  const st = ks(player);
  const now = player.scene?.time_ || 0;
  if ((st.siphonWindow || 0) <= now - 1) {
    st.siphonWindow = now;
    st.siphonGot = 0;
  }
  const room = 2.5 - (st.siphonGot || 0);
  if (room <= 0) return;
  const add = Math.min(0.5, room);
  player.mana = Math.min(player.stats.mana, player.mana + add);
  st.siphonGot = (st.siphonGot || 0) + add;
}

export function keystoneModifyIncoming(player, amount, opts = {}) {
  if (!player || amount <= 0) return { amount, kx: opts.kx || 0, ky: opts.ky || 0, root: opts.root || 0 };
  ensurePlayerAbilityState(player);
  let left = amount;
  let kx = opts.kx || 0;
  let ky = opts.ky || 0;
  let root = opts.root || 0;
  const src = opts.source || '';

  // Fortify
  if ((player.abilityBuffs?.fortify || 0) > 0) {
    left *= 0.55;
    kx = 0;
    ky = 0;
    root = 0;
    if (src === 'miasma' || src === 'hazard' || src === 'burn') {
      return { amount: 0, kx: 0, ky: 0, root: 0, blocked: true };
    }
  }

  // Escape Artist near active extract
  if (on(player, 'mobility_keystone_escape_artist') && nearActiveExtract(player)) {
    left *= 0.9;
  }

  // Hazard resist from stats
  if ((src === 'miasma' || src === 'hazard') && player.stats?.hazardDmgMul != null) {
    left *= player.stats.hazardDmgMul;
  }

  return { amount: left, kx, ky, root };
}

export function keystoneManaShield(player, postShield) {
  if (!on(player, 'arcane_keystone_mana_shield')) return postShield;
  if (!(player.mana > player.stats.mana * 0.4) || postShield <= 0) return postShield;
  const share = postShield * 0.08;
  const manaNeed = share * 1.5;
  if (player.mana < manaNeed) {
    const affordable = player.mana / 1.5;
    player.mana = 0;
    return postShield - affordable;
  }
  player.mana -= manaNeed;
  return postShield - share;
}

export function keystoneLastStand(player) {
  if (!on(player, 'surv_keystone_last_stand')) return false;
  const st = ks(player);
  if (st.lastStandUsed) return false;
  st.lastStandUsed = true;
  player.hp = 1;
  player.invuln = Math.max(player.invuln, 0.75);
  player.scene?.hud?.message?.('Last Stand!', 'codex');
  sfx.play('revive');
  player.scene?.fx?.ring?.(player.x, player.y, 22, 0xffd35a, 300, 0.8);
  return true;
}

export function keystoneTick(player, dt) {
  const st = ks(player);
  for (const k of ['adrenalineIcd', 'siphonIcd', 'overflowIcd', 'shadowIcd']) {
    if (st[k] > 0) st[k] -= dt;
  }
  if (st.secondWindHot > 0) {
    st.secondWindHot -= dt;
    player.heal((10 / 4) * dt, true);
  }

  // Second Wind: first time below 25% HP
  if (on(player, 'surv_keystone_second_wind') && !st.secondWindUsed && !player.dead && !player.downed) {
    if (player.hp > 0 && player.hp < player.stats.hp * 0.25) {
      st.secondWindUsed = true;
      st.secondWindHot = 4;
      player.abilityBuffs.secondWindMove = 2.5;
      player.scene?.hud?.message?.('Second Wind', 'codex');
      sfx.play('heal');
    }
  }
}

export function keystoneOnDodge(player) {
  if (!on(player, 'mobility_keystone_shadow_step')) return;
  const st = ks(player);
  if ((st.shadowIcd || 0) > 0) return;
  st.shadowIcd = 14;
  player.abilityBuffs.shadowStep = 2;
}

export function keystoneNoiseMul(player, kind) {
  let m = 1;
  if ((player.abilityBuffs?.shadowStep || 0) > 0 && (kind === 'walk' || kind === 'sprint')) m *= 0.4;
  return m;
}

export function keystoneOverweightMul(player) {
  // Light Pack: overweight penalties 15% weaker → remaining penalty * 0.85
  return on(player, 'mobility_keystone_light_pack') ? 0.85 : 1;
}

export function keystoneEscapeMoveMul(player) {
  if (on(player, 'mobility_keystone_escape_artist') && nearActiveExtract(player)) return 1.05;
  return 1;
}

export function nearActiveExtract(player) {
  const s = player.scene;
  if (!s?.extractPoints) return false;
  for (const e of s.extractPoints) {
    if (!e.active) continue;
    const rad = e.type === 'waypoint' ? 90 : 70;
    if (Math.hypot(player.x - e.x, player.y - e.y) < rad) return true;
  }
  return false;
}

export function keystoneContainerNoiseMul(player) {
  return on(player, 'tech_keystone_careful_hands') ? 0.5 : 1;
}

export function keystoneCarefulBonus(player, container, items) {
  if (!on(player, 'tech_keystone_careful_hands')) return items;
  const kind = container?.kind;
  if (kind !== 'breach' && kind !== 'vault' && kind !== 'armory' && kind !== 'arcane' && kind !== 'supply') return items;
  if (Math.random() >= 0.05) return items;
  const mats = ['mat_scrap', 'mat_circuit', 'mat_fiber', 'mat_bone', 'mat_crystal'];
  const id = mats[Math.floor(Math.random() * mats.length)];
  try { items.push(makeItem(id, 1)); } catch (_) { /* ignore */ }
  player.scene?.hud?.log?.('Careful Hands · bonus material');
  return items;
}

export function keystoneScavengerEye(player) {
  return on(player, 'tech_keystone_scavenger_s_eye');
}

export function keystoneSalvageDrone(player, drone) {
  if (!on(player, 'tech_keystone_salvage_protocol')) return false;
  const st = ks(player);
  if (st.salvageUsed) return false;
  st.salvageUsed = true;
  const item = drone.item;
  const max = drone.maxHp || 90;
  item.hp = Math.max(1, Math.round(max * 0.1));
  // Keep the drone item; drop carried loot (caller still drops modules if we skip inv.remove).
  player.scene?.hud?.message?.('Salvage Protocol · drone recovered', 'codex');
  sfx.play('cell');
  return true;
}

export function tickKeystoneScene(scene, dt) {
  void dt;
  void scene;
}
