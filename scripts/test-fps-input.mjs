import assert from 'node:assert/strict';
import {
  aimFromYaw,
  yawFromAim,
  moveAxesFromLook,
  aimPointFromYaw,
  normalizeGraphicsMode,
} from '../src/render/fpsInput.js';
import { moveVectorFromKeys } from '../src/render/firstPersonControls.js';
import { buildLive3dSnapshot } from '../src/render/live3dBridge.js';

const approx = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b}`);

// Round-trip aim ↔ yaw
{
  for (const aim of [0, Math.PI / 2, -Math.PI / 4, Math.PI]) {
    approx(aimFromYaw(yawFromAim(aim)), aim);
  }
  // aim 0 (+X) → yaw -PI/2
  approx(yawFromAim(0), -Math.PI / 2);
}

// Camera-relative move maps onto 2D axes
{
  const forward = moveAxesFromLook(moveVectorFromKeys({ w: true }, 0));
  approx(forward.mx, 0);
  approx(forward.my, -1);

  const right = moveAxesFromLook(moveVectorFromKeys({ d: true }, 0));
  approx(right.mx, 1);
  approx(right.my, 0);

  // Facing +X in 2D (yaw = -PI/2): W should move +X
  const east = moveAxesFromLook(moveVectorFromKeys({ w: true }, -Math.PI / 2));
  approx(east.mx, 1);
  approx(east.my, 0);
}

// Aim point ahead of player
{
  const p = aimPointFromYaw(100, 200, -Math.PI / 2, 50);
  approx(p.aim, 0);
  approx(p.aimX, 150);
  approx(p.aimY, 200);
}

assert.equal(normalizeGraphicsMode('2d'), '2d');
assert.equal(normalizeGraphicsMode('3d'), '3d');
assert.equal(normalizeGraphicsMode(undefined), '2d');
assert.equal(normalizeGraphicsMode('auto'), '2d');

// Snapshot includes containers + extract props
{
  const snap = buildLive3dSnapshot({
    enemies: new Map(),
    remote: new Map(),
    pickups: new Map(),
    doors: new Map(),
    containers: new Map([
      ['c1', { id: 'c1', wx: 16, wy: 32, kind: 'crate', opened: false }],
      ['c2', { id: 'c2', wx: 48, wy: 32, kind: 'vault', opened: true }],
    ]),
    extractPoints: [
      { id: 'e1', x: 80, y: 80, active: true, used: false },
      { id: 'e2', x: 90, y: 90, used: true },
    ],
    projectiles: [],
    candleLights: [],
    lights: [],
    time_: 0,
    boss: null,
  });
  assert.equal(snap.props.length, 3);
  assert.ok(snap.props.some((p) => p.id === 'cont_c1'));
  assert.ok(snap.props.some((p) => p.id === 'extract_e1'));
  assert.ok(snap.props.some((p) => p.id === 'cont_c2' && p.opened === true));
  assert.ok(!snap.props.some((p) => p.id === 'extract_e2'));
}

console.log('test-fps-input: ALL CHECKS PASSED');
