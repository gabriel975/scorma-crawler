/**
 * Raid QoL: mid-raid attachments, direct slot pickup routing, combat UI fire-gate.
 */
import './stub-location.mjs';
import assert from 'assert';
import { makeItem, gunStats, ITEMS } from '../src/data/items.js';
import { Inventory } from '../src/systems/inventory.js';
import {
  attachModInRaid, detachModInRaid, findAttachSlot, syncWeaponMag, stashOrOverflow,
} from '../src/systems/raidMods.js';
import { attachedAt, ensureWeaponArrays, setAttached } from '../src/systems/modUi.js';
import { resolveCombatPointer } from '../src/systems/raidCombatGate.js';

let passed = 0;
function ok(cond, msg) {
  assert.ok(cond, msg);
  passed += 1;
  console.log('  ✓', msg);
}

console.log('Mid-raid attach / swap / detach');
{
  const gun = makeItem('gun_scrap_smg');
  gun.mag = 10;
  ensureWeaponArrays(gun);
  const barrel = makeItem('mod_extended_barrel_0');
  const barrel2 = makeItem('mod_extended_barrel_1');
  const magMod = makeItem('mod_ext_light_0');

  const inv = new Inventory({
    kit: makeItem('kit_basic'),
    weapon1: gun,
    bag: [barrel, barrel2, magMod],
  });

  const barrelIdx = findAttachSlot(gun, barrel);
  ok(barrelIdx >= 0, 'finds barrel slot');
  const baseRange = gunStats(gun).range;
  const r1 = attachModInRaid(inv, gun, barrelIdx, barrel);
  ok(r1.ok && !r1.overflow, 'attach extended barrel from bag');
  ok(attachedAt(gun, barrelIdx) === 'mod_extended_barrel_0', 'barrel installed');
  ok(gunStats(gun).range > baseRange, 'stats update after attach (range)');
  ok(!inv.find(barrel.uid), 'barrel consumed from inventory');

  // Swap with improved barrel — previous returns to bag
  const r2 = attachModInRaid(inv, gun, barrelIdx, barrel2);
  ok(r2.ok, 'swap barrel');
  ok(attachedAt(gun, barrelIdx) === 'mod_extended_barrel_1', 'improved barrel installed');
  ok(!!inv.find(r2.prevId ? inv.allItems().find((i) => i.id === 'mod_extended_barrel_0')?.uid : null)
    || inv.allItems().some((i) => i.id === 'mod_extended_barrel_0'),
  'old barrel returned to bag');

  const magIdx = findAttachSlot(gun, magMod);
  ok(magIdx >= 0, 'finds magazine slot');
  const beforeMag = gunStats(gun).mag;
  const r3 = attachModInRaid(inv, gun, magIdx, magMod);
  ok(r3.ok, 'attach extended mag');
  ok(gunStats(gun).mag > beforeMag, 'mag capacity increased');
  syncWeaponMag(gun);
  ok(gun.mag <= gunStats(gun).mag, 'live mag clamped to new capacity');

  // Detach into bag
  const r4 = detachModInRaid(inv, gun, magIdx);
  ok(r4.ok && !r4.overflow, 'detach mag into bag');
  ok(!attachedAt(gun, magIdx), 'mag slot empty');
  ok(inv.allItems().some((i) => i.id === 'mod_ext_light_0'), 'detached mag in inventory');
}

console.log('Detach with full bag → overflow (no item loss)');
{
  const gun = makeItem('gun_scrap_smg');
  ensureWeaponArrays(gun);
  const barrel = makeItem('mod_extended_barrel_0');
  const inv = new Inventory({
    kit: makeItem('kit_basic'), // 10 bag slots
    weapon1: gun,
    bag: [
      makeItem('ammo_light', 10),
      makeItem('ammo_rifle', 10),
      makeItem('mat_scrap', 5),
      makeItem('c_bandage', 1),
      makeItem('c_flare', 1),
      makeItem('c_frag', 1),
      makeItem('mat_cloth', 1),
      makeItem('mat_fiber', 1),
      makeItem('mat_bone', 1),
      makeItem('mat_powder', 1),
    ],
  });
  ok(inv.firstFreeBagSlot() < 0, 'bag starts full');
  // Install barrel without going through inventory (simulate already attached)
  const idx = findAttachSlot(gun, barrel);
  setAttached(gun, idx, barrel.id);
  ok(attachedAt(gun, idx) === barrel.id, 'barrel pre-installed');

  const r = detachModInRaid(inv, gun, idx);
  ok(r.ok, 'detach succeeds with full bag');
  ok(!!r.overflow && r.overflow.id === barrel.id, 'overflow carries detached attachment');
  ok(!attachedAt(gun, idx), 'slot cleared');
  ok(!inv.allItems().some((i) => i.id === barrel.id), 'not silently eaten by bag');
  // stashOrOverflow contract
  const again = stashOrOverflow(inv, makeItem('mod_extended_barrel_0'));
  ok(!!again, 'stashOrOverflow returns item when bag full');
}

console.log('Direct pickup routing: weapons');
{
  const inv = new Inventory({
    kit: makeItem('kit_basic'),
    weapon1: makeItem('gun_scrap_smg'),
    weapon2: null,
    weapon3: null,
    bag: [],
  });
  const pistol = makeItem('gun_service_pistol');
  ok(inv.canFitLoot(pistol), 'canFitLoot true with empty weapon slot');
  const left = inv.addLoot(pistol);
  ok(left === 0, 'weapon fully taken');
  ok(inv.eq.weapon2?.id === 'gun_service_pistol', 'weapon went to first empty weapon slot');
  ok(inv.bagCount() === 0, 'did not go into bag');

  // Fill remaining weapon slots then fall back to bag
  inv.addLoot(makeItem('gun_rusty_carbine'));
  ok(inv.eq.weapon3?.id === 'gun_rusty_carbine', 'third weapon slot filled');
  const extra = makeItem('gun_trench_smg');
  ok(inv.canFitLoot(extra), 'bag fallback available');
  inv.addLoot(extra);
  ok(inv.bag.some((b) => b?.id === 'gun_trench_smg'), 'fourth weapon falls back to bag');
}

console.log('Direct pickup routing: quick-use');
{
  const inv = new Inventory({
    kit: makeItem('kit_basic'), // 3 quick slots
    quick1: makeItem('c_bandage', 1),
    quick2: null,
    quick3: null,
    bag: [],
  });
  // Stack into existing quick slot
  const more = makeItem('c_bandage', 2);
  const max = ITEMS.c_bandage.stack || 1;
  ok(max > 1, 'bandages stack');
  inv.addLoot(more);
  ok(inv.eq.quick1.qty === 3, 'stacked into existing quick-use slot');
  ok(!inv.eq.quick2, 'did not open new quick slot while stack had room');

  // Empty quick slot next
  const frag = makeItem('c_frag', 1);
  inv.addLoot(frag);
  ok(inv.eq.quick2?.id === 'c_frag', 'throwable into first empty quick slot');

  // Fill remaining quick then bag
  inv.addLoot(makeItem('c_flare', 1));
  ok(inv.eq.quick3?.id === 'c_flare', 'third quick slot filled');
  const spare = makeItem('c_smoke', 1);
  inv.addLoot(spare);
  ok(inv.bag.some((b) => b?.id === 'c_smoke'), 'quick-use falls back to bag when slots full');
}

console.log('Combat pointer gate (inventory clicks must not fire)');
{
  // Inventory open + mouse down over UI → no fire
  let g = resolveCombatPointer({
    uiBlocking: true, pointerOverUi: true, suppressUseClick: false, leftDown: true,
  });
  ok(!g.fire && g.uiBlock && g.suppressUseClick, 'inventory open blocks fire and latches suppress');

  // Still holding after close → still suppressed
  g = resolveCombatPointer({
    uiBlocking: false, pointerOverUi: false, suppressUseClick: true, leftDown: true,
  });
  ok(!g.fire && g.suppressUseClick, 'mouse still down after close does not fire');

  // Full release clears suppress
  g = resolveCombatPointer({
    uiBlocking: false, pointerOverUi: false, suppressUseClick: true, leftDown: false, rightDown: false,
  });
  ok(!g.suppressUseClick && !g.fire, 'mouse-up clears suppress without firing');

  // Fresh press after release fires
  g = resolveCombatPointer({
    uiBlocking: false, pointerOverUi: false, suppressUseClick: false, leftDown: true,
  });
  ok(g.fire, 'normal click fires when no UI');

  // Pointer over inventory panel alone (without uiBlocking flag) still blocks
  g = resolveCombatPointer({
    uiBlocking: false, pointerOverUi: true, suppressUseClick: false, leftDown: true,
  });
  ok(!g.fire && g.uiBlock, 'pointer over overlay blocks fire');
}

console.log(`test-raid-qol ok (${passed} assertions)`);
