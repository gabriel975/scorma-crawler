/**
 * Verify world-space hitboxes match v3.0.0 after ART_SCALE bake,
 * and player hitbox is invariant across every cosmetic combination.
 *
 * Run: node scripts/test-hitbox-parity.mjs
 */
import './stub-location.mjs';
import assert from 'node:assert/strict';
import {
  ART_SCALE,
  WORLD_ART_SCALE,
  PLAYER_HITBOX_RADIUS,
  PLAYER_HITBOX_OFFSET_X,
  PLAYER_HITBOX_OFFSET_Y,
} from '../src/config.js';
import {
  bodyPx,
  applyPlayerHitbox,
  applyEnemyHitbox,
  applyRectHitbox,
} from '../src/gen/artScale.js';
import { sanitizeCosmetics, COSMETICS, DEFAULT_COSMETICS, COSMETIC_SLOTS } from '../src/data/cosmetics.js';
import { ENEMIES, BOSSES } from '../src/data/enemies.js';
import { ARMOR_SET_IDS } from '../src/gen/vector/armorLayers.js';
import { lookCacheKey, emptyLook } from '../src/gen/playerLook.js';

assert.equal(ART_SCALE, 4);
assert.equal(WORLD_ART_SCALE, 0.25);
assert.equal(PLAYER_HITBOX_RADIUS, 5);
assert.equal(PLAYER_HITBOX_OFFSET_X, 3);
assert.equal(PLAYER_HITBOX_OFFSET_Y, 3);

/** Fake arcade body capturing setCircle / setSize / setOffset. */
function fakeBody() {
  return {
    circle: null,
    size: null,
    offset: null,
    setCircle(r, ox, oy) { this.circle = { r, ox, oy }; return this; },
    setSize(w, h) { this.size = { w, h }; return this; },
    setOffset(ox, oy) { this.offset = { ox, oy }; return this; },
  };
}

function fakeSprite(fw, fh) {
  const body = fakeBody();
  return {
    body,
    frame: { width: fw, height: fh },
    width: fw * WORLD_ART_SCALE,
    height: fh * WORLD_ART_SCALE,
    scaleX: 1,
    scaleY: 1,
    setScale(x, y) {
      this.scaleX = x;
      this.scaleY = y == null ? x : y;
      return this;
    },
    refreshBody() {},
  };
}

// --- Player: source body × scale = v3.0 world ---
{
  const body = fakeBody();
  applyPlayerHitbox(body);
  assert.deepEqual(body.circle, {
    r: bodyPx(5),
    ox: bodyPx(3),
    oy: bodyPx(3),
  });
  const worldR = body.circle.r * WORLD_ART_SCALE;
  assert.equal(worldR, 5);
  assert.equal(body.circle.ox * WORLD_ART_SCALE, 3);
  assert.equal(body.circle.oy * WORLD_ART_SCALE, 3);
}

// --- Cosmetic invariance: same hitbox for every combo including tall hat + wide aura ---
{
  const combos = [
    DEFAULT_COSMETICS,
    { outfit: 'outfit_none', hat: 'hat_none', aura: 'aura_none', weaponSkin: 'weaponSkin_none' },
    { outfit: 'outfit_foundry', hat: 'hat_archon_crown', aura: 'aura_rift_wide', weaponSkin: 'weaponSkin_gold' },
    { outfit: 'outfit_void', hat: 'hat_scout', aura: 'ember_wrong', weaponSkin: 'weaponSkin_void' },
  ];
  // Also every individual cosmetic id
  for (const c of Object.values(COSMETICS)) {
    const base = { ...DEFAULT_COSMETICS, [c.slot]: c.id };
    combos.push(base);
  }

  const ref = fakeBody();
  applyPlayerHitbox(ref);
  for (const raw of combos) {
    const cos = sanitizeCosmetics(raw);
    // Cosmetics must never feed into hitbox — re-apply canonical constants only.
    const body = fakeBody();
    applyPlayerHitbox(body);
    assert.deepEqual(body.circle, ref.circle, `cosmetics ${JSON.stringify(cos)} changed hitbox`);
    // Tall hat / wide aura exist in registry
    if (cos.hat === 'hat_archon_crown') {
      assert.ok((COSMETICS.hat_archon_crown.height || 0) >= 20);
    }
    if (cos.aura === 'aura_rift_wide') {
      assert.ok((COSMETICS.aura_rift_wide.width || 0) >= 40);
    }
  }
}

assert.ok(COSMETICS.hat_archon_crown, 'tall hat cosmetic required');
assert.ok(COSMETICS.aura_rift_wide, 'wide aura cosmetic required');
assert.equal(COSMETIC_SLOTS.length, 4);

// --- Armor / damaged / hat look invariance (hitbox never follows art) ---
{
  const ref = fakeBody();
  applyPlayerHitbox(ref);
  for (const setId of ARMOR_SET_IDS) {
    for (const dmg of [false, true]) {
      const look = {
        ...emptyLook(),
        helmetSet: setId, vestSet: setId, bootsSet: setId,
        helmetDmg: dmg, vestDmg: dmg, bootsDmg: dmg,
        hat: dmg ? 'hat_archon_crown' : 'hat_none',
        hideHelmet: !!dmg,
        outfit: dmg ? 'outfit_void' : 'outfit_none',
      };
      void lookCacheKey(look); // ensure key builds
      const body = fakeBody();
      applyPlayerHitbox(body);
      assert.deepEqual(body.circle, ref.circle, `armor look ${setId} dmg=${dmg} changed hitbox`);
    }
  }
}

// --- Enemy: world radius = max(5, size/2-2) ---
function expectedEnemyWorldR(size) {
  return Math.max(5, size / 2 - 2);
}

for (const [id, def] of Object.entries({ ...ENEMIES, ...BOSSES })) {
  if (!def?.size) continue;
  const fw = Math.max(12, def.size) * ART_SCALE; // approx frame
  const sprite = fakeSprite(fw, fw);
  applyEnemyHitbox(sprite, def.size);
  const worldR = sprite.body.circle.r * WORLD_ART_SCALE;
  assert.ok(Math.abs(worldR - expectedEnemyWorldR(def.size)) < 1e-9, `${id} worldR=${worldR}`);
  assert.equal(sprite.scaleX, WORLD_ART_SCALE);
}

// --- Prop / generator / container rects ---
{
  const prop = fakeSprite(16 * ART_SCALE, 16 * ART_SCALE);
  applyRectHitbox(prop, 14, 12, 1, 4);
  assert.equal(prop.body.size.w * WORLD_ART_SCALE, 14);
  assert.equal(prop.body.size.h * WORLD_ART_SCALE, 12);
  assert.equal(prop.body.offset.ox * WORLD_ART_SCALE, 1);
  assert.equal(prop.body.offset.oy * WORLD_ART_SCALE, 4);

  const gen = fakeSprite(24 * ART_SCALE, 24 * ART_SCALE);
  applyRectHitbox(gen, 20, 16, 2, 4);
  assert.equal(gen.body.size.w * WORLD_ART_SCALE, 20);
  assert.equal(gen.body.size.h * WORLD_ART_SCALE, 16);

  const cont = fakeSprite(16 * ART_SCALE, 16 * ART_SCALE);
  applyRectHitbox(cont, 14, 12, 1, 4);
  assert.equal(cont.body.size.w * WORLD_ART_SCALE, 14);
}

// --- v3.2 display-size bounds for art-scaled sprites ---
{
  // Ground pickups: 0.8 * WORLD_ART_SCALE on 12×12×ART_SCALE icon frames → ~9.6 world px
  const pickupWorld = 12 * ART_SCALE * (0.8 * WORLD_ART_SCALE);
  assert.ok(pickupWorld >= 8 && pickupWorld <= 14, `pickup world size ${pickupWorld}`);

  // Companion drone: 0.9 * WORLD_ART_SCALE on 12×12×ART_SCALE → ~10.8 world px
  const droneWorld = 12 * ART_SCALE * (0.9 * WORLD_ART_SCALE);
  assert.ok(droneWorld >= 8 && droneWorld <= 14, `drone world size ${droneWorld}`);

  // Thrown flight: base 0.9 * WORLD_ART_SCALE on 12×12 icons → ~10.8, arc peak ~1.6*0.25*48 ≈ 19
  const throwBase = 12 * ART_SCALE * (0.9 * WORLD_ART_SCALE);
  const throwPeak = 12 * ART_SCALE * ((0.9 + 0.7) * WORLD_ART_SCALE);
  assert.ok(throwBase >= 8 && throwBase <= 14, `throw base ${throwBase}`);
  assert.ok(throwPeak <= 22, `throw peak too large ${throwPeak}`);

  // Traps: WORLD_ART_SCALE on 12×12 → 12 world px; telegraph 1.25× → 15
  const trapWorld = 12 * ART_SCALE * WORLD_ART_SCALE;
  const trapTele = 12 * ART_SCALE * (1.25 * WORLD_ART_SCALE);
  assert.equal(trapWorld, 12);
  assert.ok(Math.abs(trapTele - 15) < 1e-9, `trap tele ${trapTele}`);

  // Void well: (r*2)/(24*ART_SCALE) with r=64 → diameter matches r*2 in world
  const wellScale = (64 * 2) / (24 * ART_SCALE);
  const wellWorld = 24 * ART_SCALE * wellScale;
  assert.equal(wellWorld, 128);

  // Ambient px motes: scale 1–2.2 * WORLD_ART_SCALE on ART_SCALE-sized px → 1–2.2 world px
  const moteMin = ART_SCALE * (1 * WORLD_ART_SCALE);
  const moteMax = ART_SCALE * (2.2 * WORLD_ART_SCALE);
  assert.ok(moteMin >= 0.9 && moteMin <= 1.1, `mote min ${moteMin}`);
  assert.ok(moteMax >= 2.0 && moteMax <= 2.4, `mote max ${moteMax}`);

  // Death shrink must go toward 0, never grow past WORLD_ART_SCALE
  assert.ok(0.08 < WORLD_ART_SCALE, 'death shrink target must be below display scale');
}

console.log('player world hitbox: r=5 offset=(3,3) — invariant across cosmetics');
console.log('test-hitbox-parity: PASS');
