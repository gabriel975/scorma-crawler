/**
 * Unit tests for raid crosshair visibility + spread/bloom geometry.
 * Run via npm test.
 */
import assert from 'assert';
import {
  shouldShowRaidCrosshair,
  clampSpreadGap,
  stepBloom,
  crosshairGeometry,
  CROSSHAIR,
} from '../src/ui/raidCrosshair.js';

// --- Visibility: active raid combat shows crosshair ---
assert.strictEqual(
  shouldShowRaidCrosshair({
    raidActive: true,
    pointerInside: true,
    finished: false,
    spectating: false,
    paused: false,
    inventoryOpen: false,
    wheelOpen: false,
    overlayOpen: false,
    deathPanel: false,
    bigMap: false,
    dead: false,
    extracted: false,
  }),
  true,
  'active raid combat shows crosshair',
);

// --- Visibility: overlays / menus restore OS cursor ---
const base = {
  raidActive: true,
  pointerInside: true,
  finished: false,
  spectating: false,
  paused: false,
  inventoryOpen: false,
  wheelOpen: false,
  overlayOpen: false,
  deathPanel: false,
  bigMap: false,
  dead: false,
  extracted: false,
};

assert.strictEqual(shouldShowRaidCrosshair({ ...base, inventoryOpen: true }), false, 'inventory hides crosshair');
assert.strictEqual(shouldShowRaidCrosshair({ ...base, paused: true }), false, 'pause menu hides crosshair');
assert.strictEqual(shouldShowRaidCrosshair({ ...base, wheelOpen: true }), false, 'quick-use wheel hides crosshair');
assert.strictEqual(shouldShowRaidCrosshair({ ...base, overlayOpen: true }), false, 'modal overlay hides crosshair');
assert.strictEqual(shouldShowRaidCrosshair({ ...base, deathPanel: true }), false, 'death summary hides crosshair');
assert.strictEqual(shouldShowRaidCrosshair({ ...base, bigMap: true }), false, 'big map hides crosshair');
assert.strictEqual(shouldShowRaidCrosshair({ ...base, spectating: true }), false, 'spectate hides crosshair');
assert.strictEqual(shouldShowRaidCrosshair({ ...base, finished: true }), false, 'finished raid hides crosshair');
assert.strictEqual(shouldShowRaidCrosshair({ ...base, dead: true }), false, 'dead player hides crosshair');
assert.strictEqual(shouldShowRaidCrosshair({ ...base, extracted: true }), false, 'extracted hides crosshair');
assert.strictEqual(shouldShowRaidCrosshair({ ...base, pointerInside: false }), false, 'mouseleave hides crosshair');
assert.strictEqual(shouldShowRaidCrosshair({ ...base, raidActive: false }), false, 'lobby/hub hides crosshair');

// --- Geometry / spread clamping ---
const tight = clampSpreadGap(0, 0);
const mid = clampSpreadGap(8, 0);
const wide = clampSpreadGap(40, 0);
assert.ok(tight >= CROSSHAIR.GAP_MIN && tight <= CROSSHAIR.GAP_MAX, 'zero spread stays in clamp');
assert.ok(mid > tight, 'higher spread opens gap');
assert.ok(wide >= mid, 'very high spread does not shrink');
assert.ok(clampSpreadGap(999, 0) <= CROSSHAIR.GAP_MAX, 'extreme spread stays within GAP_MAX');
assert.strictEqual(clampSpreadGap(999, 0), clampSpreadGap(100, 0), 'spread contribution saturates');
assert.strictEqual(clampSpreadGap(-5, 0), CROSSHAIR.GAP_MIN, 'negative spread clamps to GAP_MIN');

const bloomed = clampSpreadGap(8, 1);
assert.ok(bloomed >= mid, 'fire bloom opens gap');
assert.ok(bloomed <= CROSSHAIR.GAP_MAX, 'bloomed gap still clamped');
assert.strictEqual(clampSpreadGap(999, 1), CROSSHAIR.GAP_MAX, 'max bloom + extreme spread hits GAP_MAX');

assert.strictEqual(stepBloom(0, 0, false), 0);
assert.ok(stepBloom(0, 0, true) > 0, 'shot adds bloom');
assert.ok(stepBloom(1, 1, false) < 1, 'bloom decays over time');
assert.strictEqual(stepBloom(CROSSHAIR.BLOOM_MAX, 0, true), CROSSHAIR.BLOOM_MAX, 'bloom clamps at max');

const geom = crosshairGeometry({ spreadDeg: 12, bloom: 0.5, reloadProgress: 0.4 });
assert.ok(geom.gap >= CROSSHAIR.GAP_MIN && geom.gap <= CROSSHAIR.GAP_MAX);
assert.strictEqual(geom.reloadProgress, 0.4);
assert.strictEqual(geom.reloading, true);
assert.ok(geom.arm > 0 && geom.dot > 0);

const idle = crosshairGeometry({ spreadDeg: 4, bloom: 0, reloadProgress: 0 });
assert.strictEqual(idle.reloading, false);

console.log('test-raid-crosshair: ok');
