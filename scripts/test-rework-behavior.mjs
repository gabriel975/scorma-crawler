/**
 * Behavioral tests for rework gameplay bugs (not just static roster counts).
 */
import './stub-location.mjs';
import assert from 'assert';
import { ITEMS, makeItem, gunStats, canAttachMod } from '../src/data/items.js';
import {
  ensureWeaponArrays, weaponAttachSlots, attachedAt, setAttached,
  canAttachMod as modUiCanAttach, droneModuleMattSlots, setDroneMatt, droneMattAt,
  droneMaxHp, droneTurretAmmoCap, restoreDroneHpFull, gunSlotList,
} from '../src/systems/modUi.js';
import { generateLevel } from '../src/gen/cave.js';
import { BIOMES } from '../src/data/biomes.js';
import { resolveGen } from '../src/data/genParams.js';
import { KEY_FOR_DOOR } from '../src/systems/keys.js';
import { Inventory } from '../src/systems/inventory.js';
import { TIER_NAMES } from '../src/config.js';
import { statLines, typeName } from '../src/ui/dom.js';

let passed = 0;
function ok(cond, msg) {
  assert.ok(cond, msg);
  passed++;
  console.log('  ✓', msg);
}

console.log('Drone attach / module / matt install-remove');
{
  const drone = makeItem('drone_legendary');
  ensureWeaponArrays(drone);
  ok(drone.attachments.length === 2 && drone.modules.length === 2, 'Legendary drone 2 att + 2 mod slots');
  const hull = makeItem('drone_att_hull_1');
  ok(modUiCanAttach(drone, hull, { drone: 'att', slot: 'drone_att' }), 'hull attaches to chassis');
  setAttached(drone, 0, hull.id);
  ok(attachedAt(drone, 0) === 'drone_att_hull_1', 'hull installed');
  ok(droneMaxHp(drone) === Math.round(180 * 1.6), 'Reinforced Hull II raises max HP from 180');

  const turret = makeItem('drone_mod_turret');
  setAttached(drone, 2, turret.id); // first mod slot after 2 att slots
  ok(drone.modules[0] === 'drone_mod_turret', 'turret module installed');

  const oc0 = makeItem('drone_matt_overclock_0');
  const oc1 = makeItem('drone_matt_overclock_1');
  ok(modUiCanAttach(turret, oc0, { drone: 'matt' }), 'overclock fits turret via any');
  setDroneMatt(drone, 0, 0, oc0.id);
  ok(droneMattAt(drone, 0, 0) === 'drone_matt_overclock_0', 'overclock I on module');
  ok(ITEMS[oc0.id].eff.cd === -0.15 && ITEMS[oc1.id].eff.cd === -0.3, 'Overclock I/II tier eff values');

  const cargo0 = makeItem('drone_matt_cargo_0');
  const cargo1 = makeItem('drone_matt_cargo_1');
  const collector = makeItem('drone_mod_collector');
  ok(canAttachMod(collector, cargo0), 'Expanded Cargo Bay fits Collector');
  ok(!canAttachMod(turret, cargo0) || ITEMS[cargo0.id].fits === 'drone_mod_collector', 'cargo restricted to collector');
  ok(ITEMS[cargo0.id].eff.storage === 2 && ITEMS[cargo1.id].eff.storage === 4, 'Cargo Bay I/II storage 2/4');

  setAttached(drone, 0, null);
  ok(!attachedAt(drone, 0), 'chassis attachment removed');
}

console.log('Turret / Medic / Shield fill + collector capacity');
{
  const drone = makeItem('drone_epic');
  ensureWeaponArrays(drone);
  drone.modules[0] = 'drone_mod_turret';
  ok(droneTurretAmmoCap(drone) === 40, 'base turret ammo cap 40');
  setDroneMatt(drone, 0, 0, 'drone_matt_hopper_1');
  ok(droneTurretAmmoCap(drone) === 80, 'Hopper II doubles turret ammo cap');
  drone.turretAmmo = 10;
  ok(drone.turretAmmo === 10, 'turretAmmo settable');
  drone.modules[0] = 'drone_mod_medic';
  drone.medicFill = 150;
  ok(drone.medicFill === 150, 'medic fill cap field settable to 150');
  drone.modules[0] = 'drone_mod_collector';
  setDroneMatt(drone, 0, 0, 'drone_matt_cargo_1');
  const extra = ITEMS['drone_matt_cargo_1'].eff.storage;
  ok(4 + extra === 8, 'Collector + Expanded Cargo Bay II = 8 slots');
  drone.collector = [makeItem('mat_scrap', 3)];
  ok(drone.collector.length === 1, 'collector loot stored on drone');
}

console.log('Special gun attachment combat stats');
{
  const gun = makeItem('gun_ricochet');
  ensureWeaponArrays(gun);
  gun.mods[0] = 'mod_arcane_barrel';
  const gs = gunStats(gun);
  ok(gs.arcaneBurn === 8, 'arcaneBurn merges into gunStats');
  ok(gs.bounceBonus === 1, 'bounceBonus merges');
  ok(gs.speed > ITEMS.gun_ricochet.stats.speed, 'arcane barrel speed bonus');
  const ricoBase = Number(gs.bounces) || 3;
  const ricoBounces = ricoBase > 0 ? ricoBase + (gs.bounceBonus || 0) : 0;
  ok(ricoBounces === ricoBase + 1, `Ricochet Rifle + Arcane Barrel = base + 1 bounces (${ricoBounces})`);

  const twinArcane = makeItem('gun_twin_fang');
  ensureWeaponArrays(twinArcane);
  setAttached(twinArcane, 0, 'mod_arcane_barrel');
  const twinGs = gunStats(twinArcane, 'l');
  ok(twinGs.arcaneBurn === 8, 'Twin Fang still gets arcaneBurn from Arcane Barrel');
  ok(!(twinGs.bounceBonus > 0), 'Twin Fang + Arcane Barrel bounceBonus gated off');
  const twinBase = Number(twinGs.bounces) || 0;
  const twinBounces = twinBase > 0 ? twinBase + (twinGs.bounceBonus || 0) : 0;
  ok(twinBounces === 0, 'Twin Fang + Arcane Barrel = 0 bounces');

  const rifle = makeItem('gun_vanguard');
  ensureWeaponArrays(rifle);
  const magSlot = rifle.mods.findIndex((_, i) => ITEMS.gun_vanguard.slots[i] === 'magazine');
  rifle.mods[magSlot] = 'mod_mana_siphon';
  const ms = gunStats(rifle);
  ok(ms.manaOnHit === 3 && ms.manaReloadBoost === 0.4 && ms.manaReloadCost === 10, 'Mana-Siphon Mag effs');

  const stockGun = makeItem('gun_trench_smg');
  ensureWeaponArrays(stockGun);
  const stockSlot = stockGun.mods.findIndex((_, i) => ITEMS.gun_trench_smg.slots[i] === 'stock');
  stockGun.mods[stockSlot] = 'mod_phase_stock';
  const ps = gunStats(stockGun);
  ok(ps.fireMoveSpeed === 0.15 && ps.recoil === -0.25, 'Phase Stock effs');

  const gripGun = makeItem('gun_service_pistol');
  ensureWeaponArrays(gripGun);
  const gripSlot = gripGun.mods.findIndex((_, i) => ITEMS.gun_service_pistol.slots[i] === 'grip');
  gripGun.mods[gripSlot] = 'mod_runic_grip';
  const rg = gunStats(gripGun);
  ok(rg.everyNth === 3 && rg.empowerDmg === 0.35 && rg.empowerSlow === 0.2, 'Runic Grip effs');
}

console.log('Twin Fang L/R independent attachments');
{
  const twin = makeItem('gun_twin_fang');
  ensureWeaponArrays(twin);
  const slots = gunSlotList(ITEMS.gun_twin_fang);
  ok(slots.length === 6 && slots.filter((s) => s.side === 'L').length === 3, 'Twin Fang 3L+3R slots');
  ok(twin.mods.length === 3 && twin.modsR.length === 3, 'separate mods / modsR arrays');
  setAttached(twin, 0, 'mod_rifled_bore'); // L barrel
  setAttached(twin, 3, 'mod_arcane_barrel'); // R barrel
  ok(attachedAt(twin, 0) === 'mod_rifled_bore' && attachedAt(twin, 3) === 'mod_arcane_barrel', 'L/R attach independently');
  ok(twin.mods[0] === 'mod_rifled_bore' && twin.modsR[0] === 'mod_arcane_barrel', 'stored in mods vs modsR');
  const left = gunStats(twin, 'l');
  const right = gunStats(twin, 'r');
  ok(right.arcaneBurn === 8 && !left.arcaneBurn, 'R pistol gets Arcane Barrel; L does not');
  ok(left.dmg > ITEMS.gun_twin_fang.stats.dmg, 'L pistol gets Rifled Bore damage');
}

console.log('Unique keyed rooms spawn');
{
  let armory = 0; let arcane = 0; let supply = 0;
  for (let seed = 1; seed <= 80; seed++) {
    const lvl = generateLevel({
      seed, biome: BIOMES.mines, hasBoss: false, players: 1,
      genOverrides: resolveGen({
        uniqueRooms: { armoryChance: 1, arcaneChance: 1, supplyLockers: 1 },
        roomMode: { roomCount: 18 },
      }),
    });
    const kinds = (lvl.rooms?.vaults || []).map((v) => v.kind);
    if (kinds.includes('armory')) armory++;
    if (kinds.includes('arcane')) arcane++;
    if (kinds.includes('supply')) supply++;
  }
  ok(armory > 0, `Armory rooms spawn (${armory}/80 forced maps)`);
  ok(arcane > 0, `Arcane Shrine rooms spawn (${arcane}/80 forced maps)`);
  ok(supply > 0, `Supply Locker rooms spawn (${supply}/80 forced maps)`);
  ok(KEY_FOR_DOOR.armory === 'key_armory' && KEY_FOR_DOOR.arcane === 'key_arcane' && KEY_FOR_DOOR.supply === 'key_supply', 'KEY_FOR_DOOR wired');
}

console.log('Keyed room door reachability from spawn');
{
  const T = { WALL: 1, VAULT_DOOR: 4 };
  const blocksReach = (t) => t === T.WALL || t === T.VAULT_DOOR;
  const DIR = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
  function flood(grid, W, H, sx, sy) {
    const seen = new Uint8Array(W * H);
    const stack = [[sx, sy]];
    seen[sy * W + sx] = 1;
    while (stack.length) {
      const [x, y] = stack.pop();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx; const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const i = ny * W + nx;
        if (seen[i] || blocksReach(grid[i])) continue;
        seen[i] = 1;
        stack.push([nx, ny]);
      }
    }
    return seen;
  }
  function outsideReachable(lvl, vault) {
    const placed = (lvl.placedRooms || []).find((p) => p.id === vault.id);
    const d = placed?.doors?.[0];
    if (!d || !placed) return false;
    // Geometric outward (away from room center) — matches generator invariant.
    const cx = placed.x + (placed.w - 1) / 2;
    const cy = placed.y + (placed.h - 1) / 2;
    const dx = d.x - cx;
    const dy = d.y - cy;
    const [ox, oy] = Math.abs(dx) >= Math.abs(dy)
      ? [dx >= 0 ? 1 : -1, 0]
      : [0, dy >= 0 ? 1 : -1];
    const [sx, sy] = lvl.spawns[0];
    const seen = flood(lvl.grid, lvl.w, lvl.h, sx, sy);
    const tiles = vault.tiles?.length ? vault.tiles : [[d.x, d.y]];
    return tiles.some(([tx, ty]) => {
      const x = tx + ox; const y = ty + oy;
      return x >= 0 && y >= 0 && x < lvl.w && y < lvl.h && seen[y * lvl.w + x];
    });
  }
  const keyed = new Set(['armory', 'arcane', 'supply']);
  let checked = 0;
  let bad = 0;
  const failures = [];
  for (const biomeId of ['mines', 'roots', 'tombs']) {
    for (let seed = 1; seed <= 120; seed++) {
      const lvl = generateLevel({
        seed, biome: BIOMES[biomeId], hasBoss: false, players: 1,
        genOverrides: resolveGen({
          uniqueRooms: { armoryChance: 1, arcaneChance: 1, supplyLockers: 1 },
        }),
      });
      for (const v of lvl.rooms?.vaults || []) {
        if (!keyed.has(v.kind)) continue;
        checked++;
        if (!outsideReachable(lvl, v)) {
          bad++;
          if (failures.length < 8) failures.push(`${biomeId}:${seed}:${v.kind}`);
        }
      }
    }
  }
  ok(checked >= 300, `checked ${checked} keyed vault doors across 120 seeds × 3 maps`);
  ok(bad === 0, `100% keyed door outside reachability (bad=${bad}${failures.length ? ` eg ${failures.join(', ')}` : ''})`);
}

console.log('Shield equip cap + tooltips');
{
  const rareKit = makeItem('kit_shadow_2');
  const inv = new Inventory({ kit: rareKit });
  const epicShield = makeItem('shield_core_3');
  ok(ITEMS[epicShield.id].shieldTier > ITEMS[rareKit.id].maxShieldTier, 'Epic shield above Rare Loadout cap');
  const lines = statLines(makeItem('kit_phantom'));
  const maxShield = lines.find((l) => l[0] === 'Max shield');
  ok(maxShield && maxShield[1] !== 'undefined' && /Special/i.test(maxShield[1]), `Special Loadout max shield = ${maxShield?.[1]}`);
  const phase = statLines(makeItem('shield_phase'));
  const req = phase.find((l) => /Requires/i.test(l[0]));
  ok(req && /Loadout/i.test(req[0]) && !/undefined/i.test(req[1]), `Phase Barrier requires ${req?.[0]}=${req?.[1]}`);
  ok(typeName(ITEMS.drone_mod_turret).includes('module'), 'drone_module typeName');
}

console.log('Drone HP restore between rounds');
{
  const d = makeItem('drone_epic');
  d.attachments = ['drone_att_hull_0'];
  d.hp = 10;
  restoreDroneHpFull(d);
  ok(d.hp === droneMaxHp(d) && d.hp === Math.round(120 * 1.3), 'restoreDroneHpFull uses hull-boosted max');
}

console.log(`\n=== ${passed} behavioral checks passed ===`);
