/**
 * Stash displayed-value + Shift-click quick-transfer routing (lobby + raid).
 */
import './stub-location.mjs';
import assert from 'node:assert/strict';
import { makeItem, itemValue, ITEMS } from '../src/data/items.js';
import { Inventory } from '../src/systems/inventory.js';
import { ensureWeaponArrays, attachedAt } from '../src/systems/modUi.js';
import { findAttachSlot } from '../src/systems/raidMods.js';
import {
  sumDisplayedItemValues,
  addToStash,
  routeStashToLoadout,
  transferStashToLoadout,
  transferLoadoutToStash,
  routeRaidBagItem,
  transferRaidBagToEquip,
  transferRaidEquipToBag,
  transferLootToInventory,
} from '../src/systems/quickTransfer.js';
import { matchesStashFilter } from '../src/data/categories.js';

let passed = 0;
function ok(cond, msg) {
  assert.ok(cond, msg);
  passed += 1;
  console.log('  ✓', msg);
}

console.log('Displayed stash value (filtered + stacks + attachments)');
{
  const gun = makeItem('gun_scrap_smg');
  ensureWeaponArrays(gun);
  gun.mods = gun.mods || [];
  // Attach a barrel id for value contribution (itemValue reads mods array).
  const barrelId = 'mod_extended_barrel_0';
  ok(!!ITEMS[barrelId], 'barrel mod exists');
  gun.mods[0] = barrelId;

  const bandages = makeItem('c_bandage', 5);
  const scrap = makeItem('mat_scrap', 10);
  const items = [gun, bandages, scrap];

  const expected = itemValue(gun) + itemValue(bandages) + itemValue(scrap);
  ok(sumDisplayedItemValues(items) === expected, 'sums qty + attachment value');
  ok(itemValue(bandages) === (ITEMS.c_bandage.value || 0) * 5, 'stack qty multiplies value');

  // Filtered subset: weapons only
  const weapons = items.filter((it) => matchesStashFilter(ITEMS[it.id], 'weapons'));
  ok(weapons.length === 1 && weapons[0].id === 'gun_scrap_smg', 'filter keeps weapon');
  ok(sumDisplayedItemValues(weapons) === itemValue(gun), 'filtered total matches weapon only');

  // Materials filter
  const mats = items.filter((it) => matchesStashFilter(ITEMS[it.id], 'materials'));
  ok(mats.some((m) => m.id === 'mat_scrap'), 'materials filter includes scrap');
  ok(sumDisplayedItemValues(mats) === itemValue(scrap), 'materials total is scrap only');
}

console.log('addToStash stacks stackables');
{
  const stash = [makeItem('c_bandage', 2)];
  addToStash(stash, makeItem('c_bandage', 3));
  ok(stash.length === 1, 'merged into one stack');
  ok(stash[0].qty === 5, 'qty summed');
  addToStash(stash, makeItem('mat_scrap', 1));
  ok(stash.length === 2, 'different id stays separate');
}

console.log('Lobby Shift-click: stash → loadout routing');
{
  const inv = new Inventory({
    kit: makeItem('kit_basic'),
    weapon1: null,
    weapon2: null,
    weapon3: null,
    bag: [],
  });
  const pistol = makeItem('gun_service_pistol');
  ok(routeStashToLoadout(inv, pistol).slot === 'weapon1', 'weapon → first empty weapon slot');

  inv.eq.weapon1 = makeItem('gun_scrap_smg');
  ok(routeStashToLoadout(inv, pistol).slot === 'weapon2', 'weapon → next empty weapon slot');

  inv.eq.weapon2 = makeItem('gun_rusty_carbine');
  inv.eq.weapon3 = makeItem('gun_trench_smg');
  ok(routeStashToLoadout(inv, pistol).type === 'bag', 'weapon falls back to bag when slots full');

  const vest = makeItem('armor_scrap_vest');
  ok(routeStashToLoadout(inv, vest).slot === 'vest', 'armor vest → gear slot');
  inv.eq.vest = makeItem('armor_scrap_vest');
  ok(routeStashToLoadout(inv, makeItem('armor_scrap_vest')).type === 'bag', 'occupied vest → bag');

  inv.eq.quick1 = makeItem('c_bandage', 1);
  const stackRoute = routeStashToLoadout(inv, makeItem('c_bandage', 2));
  ok(stackRoute.type === 'stack-quick' && stackRoute.slot === 'quick1', 'quick-use stacks into matching slot');

  const fragRoute = routeStashToLoadout(inv, makeItem('c_frag', 1));
  ok(fragRoute.type === 'equip' && fragRoute.slot === 'quick2', 'quick-use → first empty quick slot');

  ok(routeStashToLoadout(inv, makeItem('mat_scrap', 3)).type === 'bag', 'materials → bag');
}

console.log('Lobby Shift-click transfers mutate stash/inv');
{
  const stash = [makeItem('gun_service_pistol'), makeItem('c_bandage', 2), makeItem('mat_scrap', 4)];
  const inv = new Inventory({ kit: makeItem('kit_basic'), bag: [] });

  const gun = stash[0];
  const r1 = transferStashToLoadout(stash, inv, gun);
  ok(r1.ok && inv.eq.weapon1?.uid === gun.uid, 'stash weapon equipped to weapon1');
  ok(!stash.find((i) => i.uid === gun.uid), 'removed from stash');

  const band = stash.find((i) => i.id === 'c_bandage');
  const r2 = transferStashToLoadout(stash, inv, band);
  ok(r2.ok && inv.eq.quick1?.id === 'c_bandage', 'bandage into quick1');

  const scrap = stash.find((i) => i.id === 'mat_scrap');
  const r3 = transferStashToLoadout(stash, inv, scrap);
  ok(r3.ok && inv.bag.some((b) => b?.id === 'mat_scrap'), 'scrap into bag');

  // Reverse: equipped → stash
  const back = transferLoadoutToStash(stash, inv, inv.eq.weapon1.uid);
  ok(back.ok && !inv.eq.weapon1, 'weapon unequipped');
  ok(stash.some((i) => i.id === 'gun_service_pistol'), 'weapon back in stash');

  // Bag → stash stacks
  const bagBandUid = inv.eq.quick1.uid;
  transferLoadoutToStash(stash, inv, bagBandUid);
  const bandStacks = stash.filter((i) => i.id === 'c_bandage');
  ok(bandStacks.length >= 1, 'bandage returned to stash');
}

console.log('Raid Shift-click: bag ↔ equip / attach / loot');
{
  const gun = makeItem('gun_scrap_smg');
  ensureWeaponArrays(gun);
  const barrel = makeItem('mod_extended_barrel_0');
  const inv = new Inventory({
    kit: makeItem('kit_basic'),
    weapon1: gun,
    bag: [makeItem('gun_service_pistol'), makeItem('c_bandage', 2), barrel, makeItem('armor_scrap_vest')],
  });

  const pistol = inv.bag.find((b) => b?.id === 'gun_service_pistol');
  const rPistol = transferRaidBagToEquip(inv, pistol);
  ok(rPistol.ok && inv.eq.weapon2?.id === 'gun_service_pistol', 'bag weapon → empty weapon slot');

  const band = inv.bag.find((b) => b?.id === 'c_bandage');
  const rBand = transferRaidBagToEquip(inv, band);
  ok(rBand.ok && inv.eq.quick1?.id === 'c_bandage' && inv.eq.quick1.qty === 2, 'bag bandage → quick');

  const vest = inv.bag.find((b) => b?.id === 'armor_scrap_vest');
  const rVest = transferRaidBagToEquip(inv, vest);
  ok(rVest.ok && inv.eq.vest?.id === 'armor_scrap_vest', 'bag vest → armor slot');

  const barrelLive = inv.bag.find((b) => b?.id === 'mod_extended_barrel_0');
  const plan = routeRaidBagItem(inv, barrelLive, { activeSlot: 'weapon1' });
  ok(plan.type === 'attach' && plan.weapon?.uid === inv.eq.weapon1?.uid, 'attachment prefers active weapon');
  const rAtt = transferRaidBagToEquip(inv, barrelLive, { activeSlot: 'weapon1' });
  const liveGun = inv.eq.weapon1;
  ok(rAtt.ok && (attachedAt(liveGun, 0) === 'mod_extended_barrel_0' || liveGun.mods?.includes('mod_extended_barrel_0')),
    'barrel attached to active gun');

  // Equipped → bag
  const rBack = transferRaidEquipToBag(inv, inv.eq.weapon2.uid);
  ok(rBack.ok && !inv.eq.weapon2, 'weapon moved to bag');
  ok(inv.bag.some((b) => b?.id === 'gun_service_pistol'), 'pistol in bag');

  // Loot panel → inventory via addLoot (fills first empty weapon slot).
  const loot = [makeItem('gun_trench_smg'), makeItem('c_flare', 1)];
  ok(!inv.eq.weapon2 && !inv.eq.weapon3, 'weapon2/3 empty before loot take');
  const lootGun = loot[0];
  const rLoot = transferLootToInventory(inv, loot, lootGun.uid);
  ok(rLoot.ok && (inv.eq.weapon2?.id === 'gun_trench_smg' || inv.eq.weapon3?.id === 'gun_trench_smg'),
    'loot weapon uses direct pickup routing');
  ok(!loot.find((i) => i.uid === lootGun.uid), 'removed from loot list');

  const flare = loot[0];
  transferLootToInventory(inv, loot, flare.uid);
  ok(
    [...inv.activeQuickSlots()].some((s) => inv.eq[s]?.id === 'c_flare')
      || inv.bag.some((b) => b?.id === 'c_flare'),
    'loot flare routed to quick/bag',
  );
  ok(loot.length === 0, 'loot list emptied');
}

console.log(`test-inventory-qol ok (${passed} assertions)`);
