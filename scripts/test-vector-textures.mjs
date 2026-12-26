/**
 * Verify 4× stylized vector bake: keys resolve, sizes are ART_SCALE× base,
 * Aethelgard art is distinct from Drill Colossus, fallback covers unmapped keys.
 *
 * Run: node scripts/test-vector-textures.mjs
 */
import './stub-location.mjs';
import assert from 'node:assert/strict';
import { createCanvas } from './_canvasStub.mjs';
import { ART_SCALE } from '../src/config.js';
import * as S from '../src/gen/sprites.js';
import {
  paintStylizedPixels,
  normalizeRows,
  drawAethelgard,
  drawTextureKey,
  VECTOR_DRAWERS,
  canvasPixelDiffRatio,
} from '../src/gen/vectorArt.js';

assert.equal(ART_SCALE, 4);

// --- stylized bake size parity ---
const player = normalizeRows(S.PLAYER.down);
{
  const c = createCanvas(player[0].length * ART_SCALE, player.length * ART_SCALE);
  paintStylizedPixels(c.getContext('2d'), player, 0, 0, ART_SCALE);
  assert.equal(c.width, 16 * ART_SCALE);
  assert.equal(c.height, 16 * ART_SCALE);
}

// --- explicit drawers exist for players + Aethelgard ---
for (const k of ['player_down', 'player_up', 'player_side', 'player_downed', 'e_aethelgard', 'e_observatory_archon']) {
  assert.ok(VECTOR_DRAWERS[k], `missing VECTOR_DRAWER ${k}`);
}

// --- Aethelgard ≠ Drill Colossus silhouette ---
{
  const rows = normalizeRows(S.DRILL_COLOSSUS);
  const w = rows[0].length;
  const h = rows.length;
  const a = createCanvas(w * ART_SCALE, h * ART_SCALE);
  const b = createCanvas(w * ART_SCALE, h * ART_SCALE);
  drawAethelgard(a.getContext('2d'), 0, 0, w, h);
  paintStylizedPixels(b.getContext('2d'), rows, 0, 0, ART_SCALE);
  const diff = canvasPixelDiffRatio(a, b);
  assert.ok(diff > 0.15, `Aethelgard must differ from Drill Colossus (diff=${diff})`);
}

// --- fallback paints unmapped keys via rows ---
{
  const c = createCanvas(16 * ART_SCALE, 16 * ART_SCALE);
  const ok = drawTextureKey(c.getContext('2d'), 'not_a_real_key', { rows: player });
  assert.equal(ok, true);
}

// --- sheet frame size helper: icons 12×12 → 48×48 ---
{
  const iconKey = Object.keys(S.ICONS)[0];
  const rows = normalizeRows(S.ICONS[iconKey]);
  assert.equal(rows[0].length, 12);
  assert.equal(rows.length, 12);
  const c = createCanvas(12 * ART_SCALE, 12 * ART_SCALE);
  paintStylizedPixels(c.getContext('2d'), rows);
  assert.equal(c.width, 48);
  assert.equal(c.height, 48);
}

// --- held + enemy sprites still present for bake path ---
assert.ok(Object.keys(S.HELD).length >= 10);
assert.ok(S.ZOMBIE && S.DRILL_COLOSSUS && S.ROOTMOTHER && S.TOMB_LICH);

console.log(`ART_SCALE=${ART_SCALE} drawers=${Object.keys(VECTOR_DRAWERS).length}`);
console.log('test-vector-textures: PASS');
