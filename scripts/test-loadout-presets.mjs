/**
 * Class loadout presets + Equip Best [Class] unit tests.
 */
import './stub-location.mjs';
import assert from 'node:assert/strict';
import { ITEMS, makeItem } from '../src/data/items.js';
import { Inventory, EQUIP_SLOTS } from '../src/systems/inventory.js';
import {
  ensureLoadoutPresets, saveLoadoutPreset, applyLoadoutPreset,
  equipBestForClass, pickBestArmorForClass, ownedEquipBestClasses,
  summarizeEquipResult, LOADOUT_PRESET_SLOTS, armorClassOf,
} from '../src/systems/loadoutPresets.js';
import { getStashMaxSlots } from '../src/systems/stashCapacity.js';

console.log('test-loadout-presets…');

function blankLoadout(overrides = {}) {
  const lo = { bag: [] };
  for (const s of EQUIP_SLOTS) lo[s] = null;
  return { ...lo, ...overrides };
}

function makeSave(extra = {}) {
  return {
    stash: [],
    stashUpgrades: 0,
    loadout: blankLoadout(),
    loadoutPresets: [],
    ...extra,
  };
}

function makeInv(data) {
  return new Inventory(data.loadout, { slots: 8, weight: 40, ammoWeight: 1 });
}

// Ensure presets pads to LOADOUT_PRESET_SLOTS
{
  const data = makeSave();
  const presets = ensureLoadoutPresets(data);
  assert.equal(presets.length, LOADOUT_PRESET_SLOTS);
  assert.equal(data.loadoutPresets.length, LOADOUT_PRESET_SLOTS);
}

// Equip Best Tank — picks highest-tier owned tank pieces, displaces scrap to stash.
{
  const scrapH = makeItem('armor_scrap_helmet');
  const scrapV = makeItem('armor_scrap_vest');
  const scrapB = makeItem('armor_scrap_boots');
  const tankH = makeItem('armor_ironclad_helmet');
  const tankV = makeItem('armor_juggernaut_vest');
  const tankB = makeItem('armor_ironclad_boots');

  const data = makeSave({
    stash: [tankH, tankV, tankB],
    loadout: blankLoadout({
      helmet: scrapH,
      vest: scrapV,
      boots: scrapB,
    }),
  });
  const inv = makeInv(data);

  assert.ok(ownedEquipBestClasses(data, inv).includes('tank'));
  const best = pickBestArmorForClass(data, inv, 'tank');
  assert.equal(best.count, 3);
  assert.equal(best.vest.id, 'armor_juggernaut_vest'); // epic > uncommon

  const res = equipBestForClass(data, inv, 'tank', { maxSlots: getStashMaxSlots(data) });
  assert.equal(res.ok, true);
  assert.equal(inv.eq.helmet.id, 'armor_ironclad_helmet');
  assert.equal(inv.eq.vest.id, 'armor_juggernaut_vest');
  assert.equal(inv.eq.boots.id, 'armor_ironclad_boots');
  // Displaced scrap returned to stash — nothing lost.
  const stashIds = data.stash.map((i) => i.id).sort();
  assert.ok(stashIds.includes('armor_scrap_helmet'));
  assert.ok(stashIds.includes('armor_scrap_vest'));
  assert.ok(stashIds.includes('armor_scrap_boots'));
  assert.equal(armorClassOf(inv.eq.helmet), 'tank');
  const toast = summarizeEquipResult(res, 'Tank');
  assert.match(toast, /Equipped Tank/);
}

// Save + apply named preset by UID
{
  const h = makeItem('armor_pathfinder_helmet');
  const v = makeItem('armor_pathfinder_vest');
  const b = makeItem('armor_pathfinder_boots');
  const data = makeSave({
    loadout: blankLoadout({ helmet: h, vest: v, boots: b }),
  });
  const inv = makeInv(data);
  const saved = saveLoadoutPreset(data, inv, 0, 'Ranger Run');
  assert.equal(saved.ok, true);
  assert.equal(data.loadoutPresets[0].name, 'Ranger Run');
  assert.equal(data.loadoutPresets[0].armor.helmet.uid, h.uid);

  // Unequip and stash the set, then re-apply preset.
  data.stash.push(inv.eq.helmet, inv.eq.vest, inv.eq.boots);
  inv.eq.helmet = null;
  inv.eq.vest = null;
  inv.eq.boots = null;

  const applied = applyLoadoutPreset(data, inv, 0, { maxSlots: getStashMaxSlots(data) });
  assert.equal(applied.ok, true);
  assert.equal(inv.eq.helmet.uid, h.uid);
  assert.equal(inv.eq.vest.uid, v.uid);
  assert.equal(inv.eq.boots.uid, b.uid);
}

// Stash-full safety: refuse swap that would lose displaced armor
{
  const scrapH = makeItem('armor_scrap_helmet');
  const tankH = makeItem('armor_ironclad_helmet');
  const data = makeSave({
    stashUpgrades: 0,
    stash: [tankH],
    loadout: blankLoadout({ helmet: scrapH }),
  });
  const cap = getStashMaxSlots(data);
  const fillers = Object.values(ITEMS).filter((d) => d.type === 'gun');
  for (let i = data.stash.length; i < cap; i++) {
    const def = fillers[i % fillers.length];
    data.stash.push(makeItem(def.id));
  }
  assert.equal(data.stash.length, cap);
  const inv = makeInv(data);
  const res = equipBestForClass(data, inv, 'tank', { maxSlots: cap });
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'stash_full');
  assert.equal(inv.eq.helmet.id, 'armor_scrap_helmet', 'equipped piece must remain when swap blocked');
  assert.ok(data.stash.some((i) => i.uid === tankH.uid), 'tank piece must still be in stash');
}

console.log('test-loadout-presets OK');
