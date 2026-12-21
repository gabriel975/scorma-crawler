import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  FirstPersonControls,
  MAX_PITCH,
  MIN_FOV,
  MAX_FOV,
  DEFAULT_FOV,
  DEFAULT_SENSITIVITY,
  clampPitch,
  clampFov,
  moveVectorFromKeys,
  headBobOffset,
} from '../src/render/firstPersonControls.js';
import {
  buildWeaponViewmodel,
  updateViewmodelAnim,
  disposeViewmodel,
} from '../src/render/viewmodels.js';

const approx = (a, b, eps = 1e-5) => assert.ok(Math.abs(a - b) <= eps, `Expected ${a} ≈ ${b}`);

// 1. Defaults & clamps
{
  const ctrl = new FirstPersonControls();
  assert.equal(ctrl.yaw, 0);
  assert.equal(ctrl.pitch, 0);
  assert.equal(ctrl.sensitivity, DEFAULT_SENSITIVITY);
  assert.equal(ctrl.fov, DEFAULT_FOV);
  assert.equal(ctrl.headBob, true);
  assert.equal(ctrl.locked, false);

  assert.equal(clampPitch(5), MAX_PITCH);
  assert.equal(clampPitch(-5), -MAX_PITCH);
  assert.equal(clampPitch(NaN), 0);

  assert.equal(clampFov(30), MIN_FOV);
  assert.equal(clampFov(150), MAX_FOV);
  assert.equal(ctrl.setFov(90), 90);
  assert.equal(ctrl.setFov(999), MAX_FOV);
  assert.equal(ctrl.setFov(10), MIN_FOV);
}

// 2. Mouse delta & pitch clamp & overlay gating
{
  let overlayOpen = false;
  const ctrl = new FirstPersonControls({ yaw: 0, pitch: 0 });
  ctrl._isOverlayOpen = () => overlayOpen;

  assert.equal(ctrl.applyMouseDelta(100, -50), true);
  approx(ctrl.yaw, -100 * DEFAULT_SENSITIVITY);
  approx(ctrl.pitch, 50 * DEFAULT_SENSITIVITY);

  // Extreme vertical delta clamps to ±1.45
  ctrl.applyMouseDelta(0, -100000);
  assert.equal(ctrl.pitch, MAX_PITCH);
  ctrl.applyMouseDelta(0, 100000);
  assert.equal(ctrl.pitch, -MAX_PITCH);

  // Overlay blocks mouse-look updates
  const prevYaw = ctrl.yaw;
  const prevPitch = ctrl.pitch;
  overlayOpen = true;
  assert.equal(ctrl.applyMouseDelta(500, 500), false);
  assert.equal(ctrl.yaw, prevYaw);
  assert.equal(ctrl.pitch, prevPitch);
  assert.equal(ctrl.applyMouseDelta(500, 500, { isOverlayOpen: true }), false);
}

// 3. Camera-yaw WASD movement (no Arrow/J+L turn keys)
{
  // yaw = 0 -> forward is (0, -1), right is (1, 0)
  let v = moveVectorFromKeys({ w: true }, 0);
  approx(v.dx, 0); approx(v.dz, -1);

  v = moveVectorFromKeys({ s: true }, 0);
  approx(v.dx, 0); approx(v.dz, 1);

  v = moveVectorFromKeys({ d: true }, 0);
  approx(v.dx, 1); approx(v.dz, 0);

  v = moveVectorFromKeys({ a: true }, 0);
  approx(v.dx, -1); approx(v.dz, 0);

  // Diagonal normalized
  v = moveVectorFromKeys(new Set(['KeyW', 'KeyD']), 0);
  approx(Math.hypot(v.dx, v.dz), 1);
  approx(v.dx, Math.SQRT1_2);
  approx(v.dz, -Math.SQRT1_2);

  // yaw = +PI/2 -> forward is (-1, 0), right is (0, -1)
  v = moveVectorFromKeys({ forward: true }, Math.PI / 2);
  approx(v.dx, -1); approx(v.dz, 0);
  v = moveVectorFromKeys({ right: true }, Math.PI / 2);
  approx(v.dx, 0); approx(v.dz, -1);

  // Arrow / J / L keys produce no movement
  v = moveVectorFromKeys({ ArrowLeft: true, ArrowRight: true, j: true, l: true }, 0);
  assert.equal(v.dx, 0);
  assert.equal(v.dz, 0);
}

// 4. Head-bob & low quality
{
  const off = headBobOffset(4, 1.0, false);
  assert.deepEqual(off, { x: 0, y: 0 });

  const idle = headBobOffset(0, 1.0, true);
  assert.deepEqual(idle, { x: 0, y: 0 });

  const moving = headBobOffset(4, 0.25, true);
  assert.ok(moving.x !== 0 || moving.y !== 0, 'Expected non-zero head-bob when moving and enabled');

  const lowCtrl = new FirstPersonControls({ quality: 'low' });
  assert.equal(lowCtrl.headBob, false);
  assert.deepEqual(lowCtrl.headBobOffset(4, 0.25), { x: 0, y: 0 });

  lowCtrl.setQuality('standard');
  assert.equal(lowCtrl.headBob, true);
}

// 5. Weapon viewmodels: build, animate, dispose for all 3 types
{
  for (const type of ['gun', 'magic', 'melee']) {
    const std = buildWeaponViewmodel(type, { tier: 3, element: 'ice', quality: 'standard' });
    assert.ok(std instanceof THREE.Group, `${type} should return THREE.Group`);
    assert.equal(std.userData.itemType, type);
    assert.ok(std.children.length >= 2 && std.children.length <= 4, `${type} should use minimal draw calls`);
    for (const child of std.children) {
      assert.ok(child.material instanceof THREE.MeshLambertMaterial, `${type} standard should use MeshLambertMaterial`);
    }

    const basePos = { ...std.userData.basePos };
    updateViewmodelAnim(std, { recoil: 0.8, reloadT: 0.5, bobX: 0.02, bobY: -0.01 });
    assert.notEqual(std.position.z, basePos.z, `${type} recoil/reload should move z`);
    assert.notEqual(std.position.y, basePos.y, `${type} bob/reload should move y`);
    assert.notEqual(std.rotation.x, 0, `${type} recoil/reload should pitch weapon`);

    let geoDisposed = 0;
    let matDisposed = 0;
    for (const child of std.children) {
      const og = child.geometry.dispose.bind(child.geometry);
      const om = child.material.dispose.bind(child.material);
      child.geometry.dispose = () => { geoDisposed += 1; og(); };
      child.material.dispose = () => { matDisposed += 1; om(); };
    }
    const count = std.children.length;
    disposeViewmodel(std);
    assert.equal(geoDisposed, count, `${type} should dispose all geometries`);
    assert.equal(matDisposed, count, `${type} should dispose all materials`);
    assert.equal(std.children.length, 0, `${type} should clear children`);

    const low = buildWeaponViewmodel(type, { quality: 'low' });
    for (const child of low.children) {
      assert.ok(child.material instanceof THREE.MeshBasicMaterial, `${type} low should use MeshBasicMaterial`);
    }
    disposeViewmodel(low);
  }
}

console.log('test-3d-controls: ALL CHECKS PASSED');
