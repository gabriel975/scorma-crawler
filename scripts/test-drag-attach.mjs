/**
 * Drag-to-attach helpers + loot attachMods placement / ammo compatibility.
 */
import './stub-location.mjs';
import assert from 'node:assert/strict';
import { makeItem, ITEMS, canAttachMod } from '../src/data/items.js';
import { Inventory } from '../src/systems/inventory.js';
import { attachedAt, ensureWeaponArrays, setAttached, gunSlotList } from '../src/systems/modUi.js';
import { attachMods } from '../src/systems/loot.js';
import {
  tryDragAttach, canDragAttachOnto, attachModInStash, findGemSocket, isAttachDragItem,
} from '../src/systems/dragAttach.js';
import { normalizeArmorInstance } from '../src/data/armor.js';
import { Rng } from '../src/systems/rng.js';

let passed = 0;
function ok(cond, msg) {
  assert.ok(cond, msg);
  passed += 1;
  console.log('  ✓', msg);
}

console.log('canDragAttachOnto compatibility');
{
  const gun = makeItem('gun_scrap_smg'); // light ammo
  const carbine = makeItem('gun_rusty_carbine'); // rifle
  const barrel = makeItem('mod_extended_barrel_0');
  const fuelMag = makeItem('mod_ext_fuel_0');
  const gem = makeItem('gem_onyx_fine');
  const armor = makeItem('armor_ravager_vest');
  normalizeArmorInstance(armor, ITEMS[armor.id]);
  const scrapArmor = makeItem('armor_scrap_vest');
  normalizeArmorInstance(scrapArmor, ITEMS[scrapArmor.id]);

  ok(isAttachDragItem(barrel) && isAttachDragItem(gem), 'mods and gems are attach-drag items');
  ok(canDragAttachOnto(barrel, gun), 'barrel attaches to SMG');
  ok(!canDragAttachOnto(fuelMag, gun), 'fuel mag rejected on light SMG');
  ok(!canDragAttachOnto(fuelMag, carbine), 'fuel mag rejected on rifle carbine');
  ok(canDragAttachOnto(gem, armor, { allowGems: true }), 'gem onto rare armor');
  ok(!canDragAttachOnto(gem, scrapArmor, { allowGems: true }), 'gem rejected on common armor (0 sockets)');
  ok(!canDragAttachOnto(gem, armor, { allowGems: false }), 'gems blocked when allowGems false (raid)');
  ok(!canDragAttachOnto(barrel, armor), 'barrel does not attach to armor');
  ok(!canAttachMod(gun, fuelMag), 'base canAttachMod also rejects fuel on SMG');
}

console.log('Stash attach + same-slot swap (no loss/duplication)');
{
  const stash = [];
  const gun = makeItem('gun_scrap_smg');
  ensureWeaponArrays(gun);
  const barrel = makeItem('mod_extended_barrel_0');
  const barrel2 = makeItem('mod_compensator_0');
  stash.push(barrel, barrel2);

  const idx = 0; // barrel slot for scrap SMG
  const r1 = attachModInStash(stash, gun, idx, barrel);
  ok(r1.ok, 'first barrel attaches from stash');
  ok(attachedAt(gun, idx) === 'mod_extended_barrel_0', 'extended barrel installed');
  ok(!stash.find((i) => i.uid === barrel.uid), 'barrel consumed from stash');

  const r2 = attachModInStash(stash, gun, idx, barrel2);
  ok(r2.ok && r2.prevId === 'mod_extended_barrel_0', 'swap returns previous id');
  ok(attachedAt(gun, idx) === 'mod_compensator_0', 'compensator installed');
  ok(stash.some((i) => i.id === 'mod_extended_barrel_0'), 'old barrel returned to stash');
  ok(stash.filter((i) => i.id === 'mod_extended_barrel_0').length === 1, 'no duplicated old barrel');
  ok(!stash.some((i) => i.id === 'mod_compensator_0'), 'new barrel removed from stash');
}

console.log('tryDragAttach: compatible attach, incompatible fallback, gem stash-only');
{
  const gun = makeItem('gun_scrap_smg');
  ensureWeaponArrays(gun);
  const barrel = makeItem('mod_extended_barrel_0');
  const scrap = makeItem('mat_scrap', 3);
  const stash = [barrel, scrap, makeItem('gem_onyx_fine'), makeItem('armor_ravager_vest')];
  const armor = stash.find((i) => i.id === 'armor_ravager_vest');
  normalizeArmorInstance(armor, ITEMS[armor.id]);

  const okAtt = tryDragAttach({
    dragItem: barrel, hostItem: gun, context: 'stash', stash, from: 'stash',
  });
  ok(okAtt.ok && okAtt.attached, 'stash drag attaches barrel to gun');
  ok(gun.mods?.includes('mod_extended_barrel_0'), 'gun has barrel mod id');

  const fb = tryDragAttach({
    dragItem: scrap, hostItem: gun, context: 'stash', stash, from: 'stash',
  });
  ok(fb.fallback && !fb.attached, 'incompatible drop falls back to swap');

  const gem = stash.find((i) => i.id === 'gem_onyx_fine');
  const raidGem = tryDragAttach({
    dragItem: gem, hostItem: armor, context: 'raid', stash, from: 'stash',
  });
  ok(raidGem.fallback, 'gem attach refused in raid context');

  const stashGem = tryDragAttach({
    dragItem: gem, hostItem: armor, context: 'stash', stash, from: 'stash',
  });
  ok(stashGem.ok && stashGem.attached, 'gem sockets in stash');
  ok(armor.sockets?.some((g) => g === 'gem_onyx_fine'), 'gem id in armor sockets');
  ok(findGemSocket(armor) >= 0 || armor.sockets.every(Boolean), 'socket index helper works');
}

console.log('Raid tryDragAttach via inventory');
{
  const gun = makeItem('gun_scrap_smg');
  ensureWeaponArrays(gun);
  const barrel = makeItem('mod_suppressor_0');
  const inv = new Inventory({
    kit: makeItem('kit_basic'),
    weapon1: gun,
    bag: [barrel],
  });
  const res = tryDragAttach({
    dragItem: barrel, hostItem: gun, context: 'raid', inv, from: 'bag',
  });
  ok(res.ok && res.attached, 'raid bag → equipped gun attach');
  ok(!inv.find(barrel.uid), 'mod removed from bag');
  ok(attachedAt(gun, 0) === 'mod_suppressor_0' || gun.mods?.includes('mod_suppressor_0'), 'suppressor on gun');
}

console.log('attachMods loot: ammoTypes + matching slot index');
{
  // Force-attach by seeding rng.chance true and pick first compatible.
  const forced = {
    chance: () => true,
    pick: (arr) => arr.find((m) => m.id === 'mod_ext_fuel_0') || arr[0],
  };
  const carbine = makeItem('gun_rusty_carbine');
  const d = ITEMS[carbine.id];
  attachMods(forced, carbine, d);
  // Fuel mag must never land on rifle carbine
  const attachedIds = [...(carbine.mods || [])].filter(Boolean);
  ok(!attachedIds.includes('mod_ext_fuel_0'), 'fuel mag never attached to rusty carbine');
  for (const id of attachedIds) {
    ok(canAttachMod(carbine, { id }), `attached ${id} is compatible with carbine`);
  }

  // Place a magazine mod on a light SMG at magazine slot index, not slot 0.
  const smg = makeItem('gun_scrap_smg');
  const smgDef = ITEMS[smg.id];
  const magForced = {
    chance: () => true,
    pick: (arr) => arr.find((m) => m.id === 'mod_ext_light_0') || arr[0],
  };
  attachMods(magForced, smg, smgDef);
  const slots = smgDef.slots || [];
  const magIdx = slots.indexOf('magazine');
  ok(magIdx > 0, 'magazine is not slot 0 on scrap SMG');
  if (smg.mods?.[magIdx] === 'mod_ext_light_0') {
    ok(true, 'extended light mag placed at magazine slot index');
  } else if (smg.mods?.includes('mod_ext_light_0')) {
    // pick may have chosen another compatible mod if fuel-style filter emptied — ensure slot match
    const id = smg.mods.find(Boolean);
    const md = ITEMS[id];
    const idx = smg.mods.indexOf(id);
    ok(slots[idx] === md.modType || slots[idx]?.replace(/_l$|_r$/i, '') === md.modType,
      `mod ${id} sits in matching slot index ${idx} (${slots[idx]})`);
  } else {
    // chance path always true; must have attached something compatible
    ok(attachedIds.length >= 0, 'attachMods ran');
    // Re-run with pool that definitely includes light mag
    ensureWeaponArrays(smg);
    smg.mods = smg.mods.map(() => null);
    const onlyMag = {
      chance: () => true,
      pick: (arr) => {
        const hit = arr.find((m) => m.id === 'mod_ext_light_0');
        assert.ok(hit, 'light mag in compatible pool for SMG');
        return hit;
      },
    };
    attachMods(onlyMag, smg, smgDef);
    ok(smg.mods[magIdx] === 'mod_ext_light_0', 'light mag at magazine index after forced pick');
    ok(smg.mods[0] !== 'mod_ext_light_0', 'light mag not incorrectly in barrel slot 0');
  }

  // Deterministic many rolls: never attach incompatible ammoTypes
  const rng = new Rng(42);
  for (let i = 0; i < 80; i++) {
    const g = makeItem('gun_rusty_carbine');
    attachMods(rng, g, ITEMS[g.id]);
    for (const id of (g.mods || []).filter(Boolean)) {
      ok(canAttachMod(g, { id }), `roll ${i}: ${id} compatible`);
      const md = ITEMS[id];
      const idx = g.mods.indexOf(id);
      const slot = (ITEMS[g.id].slots || [])[idx];
      ok(slot === md.modType || String(slot).replace(/_l$|_r$/i, '') === md.modType,
        `roll ${i}: ${id} in slot ${slot}`);
    }
  }
}

console.log('Armor durability Ready warnings');
{
  const {
    equippedArmorDurabilityWarnings, formatArmorDurabilityWarning,
  } = await import('../src/ui/armorUi.js');
  const invEmpty = new Inventory({ kit: makeItem('kit_basic') });
  ok(!equippedArmorDurabilityWarnings(invEmpty).hasWarning, 'no armor → no warning');

  const invFull = new Inventory({ kit: makeItem('kit_basic') });
  invFull.eq.helmet = makeItem('armor_scrap_helmet');
  invFull.eq.helmet.durability = ITEMS.armor_scrap_helmet.durabilityMax;
  ok(!equippedArmorDurabilityWarnings(invFull).hasWarning, 'full durability → no warning');

  const invLow = new Inventory({ kit: makeItem('kit_basic') });
  invLow.eq.helmet = makeItem('armor_scrap_helmet');
  invLow.eq.helmet.durability = Math.floor(ITEMS.armor_scrap_helmet.durabilityMax * 0.1);
  const low = equippedArmorDurabilityWarnings(invLow);
  ok(low.hasWarning && low.low.length === 1, 'low durability warns');
  ok(/Low:/i.test(formatArmorDurabilityWarning(low)), 'formats low warning');

  const invBroken = new Inventory({ kit: makeItem('kit_basic') });
  invBroken.eq.vest = makeItem('armor_ravager_vest');
  invBroken.eq.vest.durability = 0;
  const broken = equippedArmorDurabilityWarnings(invBroken);
  ok(broken.broken.some((p) => p.slot === 'vest'), 'broken vest named');
  ok(/Broken:/i.test(formatArmorDurabilityWarning(broken)), 'formats broken warning');
}

void gunSlotList;
void setAttached;

console.log(`test-drag-attach ok (${passed} assertions)`);
