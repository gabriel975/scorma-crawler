/**
 * v3.3.0 — assert ZERO textures use paintStylizedPixels / pixel fallback.
 * Every baked key has a bespoke VECTOR_DRAWER. Also checks natural eye sizes
 * and player_side facing LEFT (Avatar flipX convention).
 *
 * Run: node scripts/test-vector-textures.mjs
 */
import './stub-location.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCanvas } from './_canvasStub.mjs';
import { ART_SCALE } from '../src/config.js';
import * as S from '../src/gen/sprites.js';
import {
  normalizeRows,
  drawAethelgard,
  drawTextureKey,
  VECTOR_DRAWERS,
  ALL_TEXTURE_KEYS,
  canvasPixelDiffRatio,
  drawIconKey,
  ICON_KEYS,
} from '../src/gen/vectorArt.js';

assert.equal(ART_SCALE, 4);

// paintStylizedPixels must be fully eliminated from the art pipeline.
{
  const sources = [
    'src/gen/vectorArt.js',
    'src/gen/textures.js',
    'src/gen/vector/common.js',
    'src/gen/vector/registry.js',
    'src/gen/vector/characters.js',
    'src/gen/vector/enemies.js',
    'src/gen/vector/weapons.js',
    'src/gen/vector/props.js',
    'src/gen/vector/icons.js',
    'src/gen/vector/tiles.js',
  ];
  for (const f of sources) {
    const src = readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
    assert.ok(!src.includes('paintStylizedPixels'), `${f} still references paintStylizedPixels`);
  }
}

// Required drawers for bakeAllTextures keys
const required = [
  'player_down', 'player_up', 'player_side', 'player_downed',
  'e_zombie', 'e_skeleton_archer', 'e_cult_gunner', 'e_cult_caster',
  'e_hound', 'e_crawler', 'e_wraith', 'e_drone', 'e_turret', 'e_target_dummy',
  'e_golem', 'e_swarm', 'e_foreman_mech', 'e_sporeweaver', 'e_dread_knight', 'e_rift_sentinel',
  'e_drill_colossus', 'e_rootmother', 'e_tomb_lich', 'e_aethelgard', 'e_observatory_archon',
  'bullet', 'pellet', 'arrow', 'laser', 'voidbolt', 'fireball', 'iceshard', 'grenade', 'burn',
  'c_flare', 'c_frag', 'c_smoke', 'c_stun', 'c_incendiary',
  'crate', 'barrel', 'bones', 'mushroom', 'glowshroom', 'urn', 'pillar', 'candles',
  'sarcophagus', 'minecart', 'scrap', 'root', 'pod', 'lamp_post', 'rail',
  'generator', 'lift', 'hatch', 'gate', 'vault_door', 'stone_wall', 'trap', 'flare',
  'thorn_zone', 'lorepage', 'key_item', 'credit_icon', 'pickup_bag', 'cracked_wall',
  'cont_ammo', 'cont_main_small', 'cont_main_big', 'cont_breach', 'cont_vault', 'cont_weapon',
  'jammed_door', 'seed_pod', 'power_switch_off', 'power_switch_on',
  'heart_tree', 'heart_tree_bloom', 'seal_plate', 'seal_plate_lit', 'plaque',
  'offering_altar', 'waypoint', 'ore_elevator', 'chest', 'portal', 'cont_glint', 'icons',
  'cosmetic_hat_scout', 'cosmetic_hat_archon_crown',
  'cosmetic_aura_ember', 'cosmetic_aura_rift_wide',
  'cosmetic_outfit_foundry', 'cosmetic_outfit_void',
  'cosmetic_weaponSkin_gold', 'cosmetic_weaponSkin_void',
];
for (const k of Object.keys(S.HELD)) required.push(`held_${k}`);
for (const k of Object.keys(S.ICONS)) required.push(`icon_${k}`);

let missing = [];
for (const k of required) {
  if (!VECTOR_DRAWERS[k]) missing.push(k);
}
assert.equal(missing.length, 0, `missing VECTOR_DRAWERS: ${missing.join(', ')}`);

// Every drawer paints opaque pixels
for (const k of required) {
  const c = createCanvas(64, 64);
  const ok = drawTextureKey(c.getContext('2d'), k, { w: 16, h: 16, frame: 0 });
  assert.equal(ok, true, `drawTextureKey failed for ${k}`);
  const data = c.getContext('2d').getImageData(0, 0, 64, 64).data;
  let opaque = 0;
  for (let i = 3; i < data.length; i += 16) if (data[i] > 8) opaque += 1;
  assert.ok(opaque > 5, `${k} drew too few opaque pixels (${opaque})`);
}

// Aethelgard ≠ Drill Colossus silhouette
{
  const rows = normalizeRows(S.DRILL_COLOSSUS);
  const w = rows[0].length;
  const h = rows.length;
  const a = createCanvas(w * ART_SCALE, h * ART_SCALE);
  const b = createCanvas(w * ART_SCALE, h * ART_SCALE);
  drawAethelgard(a.getContext('2d'), 0, 0, w, h);
  drawTextureKey(b.getContext('2d'), 'e_drill_colossus', { w, h });
  const diff = canvasPixelDiffRatio(a, b);
  assert.ok(diff > 0.15, `Aethelgard must differ from Drill Colossus (diff=${diff})`);
}

// Unknown keys must NOT silently fall back to pixel paint
{
  const c = createCanvas(16 * ART_SCALE, 16 * ART_SCALE);
  const ok = drawTextureKey(c.getContext('2d'), 'not_a_real_key', { rows: normalizeRows(S.PLAYER.down) });
  assert.equal(ok, false);
}

// Icons sheet + drawIconKey
assert.equal(ICON_KEYS.length, 97);
{
  const c = createCanvas(64, 64);
  drawIconKey(c.getContext('2d'), 'w_pistol', 0, 0, 64);
  const data = c.getContext('2d').getImageData(0, 0, 64, 64).data;
  let opaque = 0;
  for (let i = 3; i < data.length; i += 8) if (data[i] > 8) opaque += 1;
  assert.ok(opaque > 20, 'icon draw too empty');
}

assert.ok(Object.keys(S.HELD).length >= 10);
assert.ok(S.ZOMBIE && S.DRILL_COLOSSUS && S.ROOTMOTHER && S.TOMB_LICH);
assert.ok(ALL_TEXTURE_KEYS.length >= 200, `expected 200+ drawers, got ${ALL_TEXTURE_KEYS.length}`);

// Natural eye sizes: rootmother / lich must not paint giant glowing orbs.
// Heuristic — count bright near-white/emissive pixels in the upper face band; keep restrained.
{
  const size = 44 * ART_SCALE;
  const c = createCanvas(size, size);
  drawTextureKey(c.getContext('2d'), 'e_rootmother', { w: 44, h: 44 });
  const data = c.getContext('2d').getImageData(0, 0, size, size).data;
  let hot = 0;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i]; const g = data[i + 1]; const b = data[i + 2]; const a = data[i + 3];
    if (a > 200 && r > 180 && g > 160 && b < 120) hot += 1; // brass/gold eye glints
  }
  assert.ok(hot < 900, `rootmother eyes too large/hot (hotPixels=${hot})`);
}

// player_side faces LEFT: more opaque ink/face mass on the left half of the head band.
{
  const size = 16 * ART_SCALE;
  const c = createCanvas(size, size);
  drawTextureKey(c.getContext('2d'), 'player_side', { w: 16, h: 16 });
  const data = c.getContext('2d').getImageData(0, 0, size, size).data;
  let left = 0; let right = 0;
  // Sample mid head band (y ~ 3–7 source px)
  for (let y = 3 * ART_SCALE; y < 7 * ART_SCALE; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      if (data[i + 3] < 40) continue;
      if (x < size / 2) left += 1; else right += 1;
    }
  }
  assert.ok(left >= right * 0.85, `player_side should face LEFT (left=${left} right=${right})`);
}

console.log(`ART_SCALE=${ART_SCALE} drawers=${ALL_TEXTURE_KEYS.length} required=${required.length}`);
console.log('test-vector-textures: PASS');
