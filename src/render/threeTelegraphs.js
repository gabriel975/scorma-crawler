// 3D Phase Step D — Eye-level readable 3D telegraph builders for Phase 6 boss attacks.
// Supports `line`, `circle`, `cone`, and `ring` with a floor decal + subtle vertical rim.

import * as THREE from 'three';
import { worldToXZ } from './renderer.js';

const TILE_SCALE = 1 / 16;
const FLOOR_Y = 0.03;
const RIM_HEIGHT = 0.28;

export const TELEGRAPH_SHAPES = Object.freeze(['line', 'circle', 'cone', 'ring']);

function toUnits(value, fallback = 1) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n * TILE_SCALE : fallback;
}

function makeFloorMaterial(color, opacity = 0.35) {
  return new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
}

function makeRimMaterial(color, opacity = 0.55) {
  return new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
}

/**
 * Build a 3D telegraph group containing a floor decal and a subtle vertical rim
 * so boss attacks remain clearly readable from first-person eye level.
 */
export function buildTelegraphMesh(telegraph = {}) {
  const shape = TELEGRAPH_SHAPES.includes(telegraph.shape) ? telegraph.shape : 'circle';
  const color = telegraph.color ?? 0xff4d6d;
  const group = new THREE.Group();
  group.name = `telegraph:${shape}:${telegraph.id ?? 'anon'}`;
  group.userData = {
    id: telegraph.id != null ? String(telegraph.id) : null,
    shape,
    progress: Math.max(0, Math.min(1, Number(telegraph.progress) || 0)),
  };

  const pos = worldToXZ(telegraph.x, telegraph.y, 0);
  group.position.set(pos.x, 0, pos.z);
  const angle = Number(telegraph.angle) || 0;
  group.rotation.y = -angle;

  const floorMat = makeFloorMaterial(color, 0.32);
  const rimMat = makeRimMaterial(color, 0.58);

  if (shape === 'line') {
    const length = toUnits(telegraph.length ?? telegraph.range, 6);
    const width = toUnits(telegraph.width, 0.9);
    const floorGeo = new THREE.PlaneGeometry(length, width);
    floorGeo.rotateX(-Math.PI / 2);
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.set(length * 0.5, FLOOR_Y, 0);
    floor.name = 'telegraph-floor';

    const rimGeo = new THREE.PlaneGeometry(length, RIM_HEIGHT);
    const rimL = new THREE.Mesh(rimGeo, rimMat);
    rimL.position.set(length * 0.5, RIM_HEIGHT * 0.5, -width * 0.5);
    rimL.name = 'telegraph-rim';

    const rimR = new THREE.Mesh(rimGeo, rimMat);
    rimR.position.set(length * 0.5, RIM_HEIGHT * 0.5, width * 0.5);
    rimR.name = 'telegraph-rim';

    group.add(floor, rimL, rimR);
  } else if (shape === 'cone') {
    const radius = toUnits(telegraph.radius ?? telegraph.range, 4.5);
    const spread = Math.max(0.15, Math.min(Math.PI * 1.9, Number(telegraph.spread ?? telegraph.arc) || Math.PI / 3));
    const floorGeo = new THREE.CircleGeometry(radius, 20, -spread * 0.5, spread);
    floorGeo.rotateX(-Math.PI / 2);
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.y = FLOOR_Y;
    floor.name = 'telegraph-floor';

    const rimGeo = new THREE.CylinderGeometry(radius, radius, RIM_HEIGHT, 20, 1, true, -spread * 0.5 + Math.PI / 2, spread);
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.position.y = RIM_HEIGHT * 0.5;
    rim.name = 'telegraph-rim';

    group.add(floor, rim);
  } else if (shape === 'ring') {
    const outerRadius = toUnits(telegraph.outerRadius ?? telegraph.radius, 3.5);
    const innerRadius = Math.min(
      outerRadius * 0.9,
      toUnits(telegraph.innerRadius, outerRadius * 0.55 / TILE_SCALE),
    );
    const floorGeo = new THREE.RingGeometry(innerRadius, outerRadius, 28);
    floorGeo.rotateX(-Math.PI / 2);
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.y = FLOOR_Y;
    floor.name = 'telegraph-floor';

    const rimGeo = new THREE.CylinderGeometry(outerRadius, outerRadius, RIM_HEIGHT, 28, 1, true);
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.position.y = RIM_HEIGHT * 0.5;
    rim.name = 'telegraph-rim';

    group.add(floor, rim);
  } else {
    // circle
    const radius = toUnits(telegraph.radius, 2.2);
    const floorGeo = new THREE.CircleGeometry(radius, 24);
    floorGeo.rotateX(-Math.PI / 2);
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.y = FLOOR_Y;
    floor.name = 'telegraph-floor';

    const rimGeo = new THREE.CylinderGeometry(radius, radius, RIM_HEIGHT, 24, 1, true);
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.position.y = RIM_HEIGHT * 0.5;
    rim.name = 'telegraph-rim';

    group.add(floor, rim);
  }

  return group;
}

function disposeObject3D(obj) {
  const seenGeo = new Set();
  const seenMat = new Set();
  obj.traverse((child) => {
    if (child.geometry && !seenGeo.has(child.geometry)) {
      seenGeo.add(child.geometry);
      child.geometry.dispose?.();
    }
    if (child.material && !seenMat.has(child.material)) {
      seenMat.add(child.material);
      child.material.dispose?.();
    }
  });
}

/**
 * Sync a container group with the current list of active telegraphs,
 * updating progress, pulse alpha, and removing expired telegraphs.
 */
export function updateTelegraphs(group, telegraphs = [], time = 0) {
  if (!group) return;
  const list = Array.isArray(telegraphs) ? telegraphs : [];
  const existing = new Map();
  for (const child of group.children) {
    if (child.userData?.id != null) {
      existing.set(child.userData.id, child);
    }
  }

  const seen = new Set();
  const pulse = 0.5 + 0.5 * Math.sin(time * 8);

  for (let i = 0; i < list.length; i++) {
    const t = list[i];
    if (!t) continue;
    const id = t.id != null ? String(t.id) : `${t.shape || 'circle'}:${i}`;
    seen.add(id);

    let meshGroup = existing.get(id);
    if (!meshGroup || meshGroup.userData?.shape !== (TELEGRAPH_SHAPES.includes(t.shape) ? t.shape : 'circle')) {
      if (meshGroup) {
        group.remove(meshGroup);
        disposeObject3D(meshGroup);
      }
      meshGroup = buildTelegraphMesh({ ...t, id });
      group.add(meshGroup);
    } else {
      const pos = worldToXZ(t.x, t.y, 0);
      meshGroup.position.set(pos.x, 0, pos.z);
      meshGroup.rotation.y = -(Number(t.angle) || 0);
    }

    const progress = Math.max(0, Math.min(1, Number(t.progress) || 0));
    meshGroup.userData.progress = progress;
    const floorAlpha = 0.18 + progress * 0.42 + pulse * 0.08;
    const rimAlpha = 0.35 + progress * 0.45 + pulse * 0.12;
    const rimScaleY = 0.8 + progress * 0.8 + pulse * 0.2;

    for (const child of meshGroup.children) {
      if (child.name === 'telegraph-floor' && child.material) {
        child.material.opacity = Math.min(0.95, floorAlpha);
      } else if (child.name === 'telegraph-rim' && child.material) {
        child.material.opacity = Math.min(0.98, rimAlpha);
        child.scale.y = rimScaleY;
      }
    }
  }

  for (const [id, child] of existing.entries()) {
    if (!seen.has(id)) {
      group.remove(child);
      disposeObject3D(child);
    }
  }
}

/** Dispose all telegraph meshes and materials inside a group. */
export function disposeTelegraphs(group) {
  if (!group) return;
  for (const child of [...group.children]) {
    disposeObject3D(child);
    group.remove(child);
  }
}
