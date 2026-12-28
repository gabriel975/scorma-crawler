/**
 * Layered armor: 51 pieces × poses × damaged, look compositor, hat priority.
 * Run: node scripts/test-layered-armor.mjs
 */
import './stub-location.mjs';
import assert from 'node:assert/strict';
import { createCanvas } from './_canvasStub.mjs';
import { ART_SCALE } from '../src/config.js';
import { ARMOR_PIECES, ARMOR_SETS, ARMOR_SLOTS, pieceById } from '../src/data/armor.js';
import {
  ARMOR_SET_IDS,
  drawArmorBoots,
  drawArmorVest,
  drawArmorHelmet,
  drawArmorPiece,
} from '../src/gen/pixel/armorLayers.js';
import { drawPlayer, drawPlayerDowned, clothesForOutfit } from '../src/gen/pixel/player.js';
import {
  emptyLook,
  lookFromEquipment,
  lookFromNet,
  lookCacheKey,
  drawLookFrame,
  drawLookPortrait,
} from '../src/gen/playerLook.js';
import { appearanceFromSave, portraitOptsFromAppearance } from '../src/gen/appearance.js';

assert.equal(ART_SCALE, 4);
assert.equal(ARMOR_PIECES.length, 51, '51 armor pieces');
assert.equal(Object.keys(ARMOR_SETS).length, 17, '17 armor sets');
assert.deepEqual([...ARMOR_SET_IDS].sort(), Object.keys(ARMOR_SETS).sort());

function countOpaque(canvas) {
  const { data, width, height } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
  let n = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] > 20) n += 1;
  return { n, w: width, h: height };
}

function paint(draw) {
  const w = 16 * ART_SCALE;
  const c = createCanvas(w, w);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, w);
  draw(ctx);
  return countOpaque(c);
}

// Armorless base has opaque pixels and no crash
{
  const base = paint((ctx) => drawPlayer(ctx, 'down', 0));
  assert.ok(base.n > 80, `armorless base should paint (opaque=${base.n})`);
  const side = paint((ctx) => drawPlayer(ctx, 'side', 0));
  assert.ok(side.n > 60, 'side base paints');
  const up = paint((ctx) => drawPlayer(ctx, 'up', 0));
  assert.ok(up.n > 60, 'up base paints');
  const downed = paint((ctx) => drawPlayerDowned(ctx));
  assert.ok(downed.n > 60, 'downed base paints');
}

// Every set × slot × pose × damaged paints something (no silent missing drawers)
const poses = /** @type {const} */ (['down', 'up', 'side']);
let pieceDraws = 0;
for (const setId of ARMOR_SET_IDS) {
  for (const slot of ARMOR_SLOTS) {
    const id = `armor_${setId}_${slot}`;
    assert.ok(pieceById(id), `missing piece def ${id}`);
    for (const dir of poses) {
      for (const dmg of [false, true]) {
        const r = paint((ctx) => drawArmorPiece(ctx, setId, slot, dir, 0, dmg));
        assert.ok(r.n > 5, `${id} ${dir} dmg=${dmg} should paint (opaque=${r.n})`);
        pieceDraws += 1;
      }
    }
  }
}
assert.equal(pieceDraws, 17 * 3 * 3 * 2, '51 pieces × 3 dirs × 2 damage states');

// Full look composite: mixed sets
{
  const look = {
    ...emptyLook(),
    helmetSet: 'titan',
    vestSet: 'shadowstep',
    bootsSet: 'scrap',
    helmetDmg: false,
    vestDmg: true,
    bootsDmg: false,
  };
  const mixed = paint((ctx) => drawLookFrame(ctx, look, 'down', 0));
  assert.ok(mixed.n > 100, 'mixed look paints');
  const key = lookCacheKey(look);
  assert.ok(key.includes('titan') && key.includes('shadowstep') && key.includes('scrap'));
}

// Hat hides helmet in look key
{
  const withHat = { ...emptyLook(), helmetSet: 'ironclad', hideHelmet: true, hat: 'hat_scout' };
  const noHat = { ...emptyLook(), helmetSet: 'ironclad', hideHelmet: false, hat: 'hat_none' };
  assert.notEqual(lookCacheKey(withHat), lookCacheKey(noHat));
}

// lookFromEquipment / lookFromNet
{
  const eq = {
    helmet: { id: 'armor_ironclad_helmet', durability: 0 },
    vest: { id: 'armor_pathfinder_vest', durability: 40 },
    boots: null,
  };
  const look = lookFromEquipment(eq, { hat: 'hat_none', outfit: 'outfit_none', aura: 'aura_none', weaponSkin: 'weaponSkin_none' });
  assert.equal(look.helmetSet, 'ironclad');
  assert.equal(look.helmetDmg, true);
  assert.equal(look.vestSet, 'pathfinder');
  assert.equal(look.bootsSet, null);

  const net = lookFromNet({
    ih: 'armor_titan_helmet', iv: 'armor_titan_vest', ib: 'armor_titan_boots',
    dh: 10, dv: 0, db: 5,
    cos: { hat: 'hat_scout', outfit: 'outfit_foundry', aura: 'aura_none', weaponSkin: 'weaponSkin_none' },
  });
  assert.equal(net.helmetSet, 'titan');
  assert.equal(net.vestDmg, true);
  assert.equal(net.hideHelmet, true);
  assert.ok(clothesForOutfit('outfit_foundry').tunic !== clothesForOutfit('outfit_none').tunic);
}

// Appearance portrait opts
{
  const opts = portraitOptsFromAppearance({
    cos: { hat: 'hat_archon_crown', outfit: 'outfit_void', aura: 'aura_ember', weaponSkin: 'weaponSkin_none' },
    ih: 'armor_archmage_helmet', iv: 'armor_archmage_vest', ib: 'armor_archmage_boots',
    dh: 1, dv: 1, db: 0,
  });
  assert.equal(opts.helmetSet, 'archmage');
  assert.equal(opts.bootsDmg, true);
  assert.equal(opts.hideHelmet, true);
}

// DOM portrait: transparent backing, no #0f0d12 plate or dark inter-pixel seams
{
  const look = lookFromEquipment(null, {
    outfit: 'outfit_none', hat: 'hat_none', aura: 'aura_none', weaponSkin: 'weaponSkin_none',
  });
  const size = 128;
  const c = createCanvas(size, size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ff00ff';
  ctx.fillRect(0, 0, size, size);
  drawLookPortrait(ctx, size, look);
  const { data } = ctx.getImageData(0, 0, size, size);
  let magenta = 0;
  let portraitBg = 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const r = data[i]; const g = data[i + 1]; const b = data[i + 2]; const a = data[i + 3];
      if (a < 8) {
        magenta += 1;
        continue;
      }
      if (r === 15 && g === 13 && b === 18) portraitBg += 1;
    }
  }
  assert.ok(magenta > size * size * 0.35, 'portrait canvas should stay largely transparent');
  assert.equal(portraitBg, 0, 'portrait must not paint the old #0f0d12 plate');
}

// Named drawers exist
assert.equal(typeof drawArmorBoots, 'function');
assert.equal(typeof drawArmorVest, 'function');
assert.equal(typeof drawArmorHelmet, 'function');
assert.equal(typeof appearanceFromSave, 'function');

console.log('test-layered-armor: PASS');
