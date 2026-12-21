// Wave C (#6) — Minimal-draw-call blocky low-poly 3D enemy & boss models.
// Pure Three.js builders (zero DOM dependency) so Node unit tests can verify & dispose them.

import * as THREE from 'three';

function makeMat(color, low = false) {
  return low
    ? new THREE.MeshBasicMaterial({ color })
    : new THREE.MeshLambertMaterial({ color });
}

function addBox(group, w, h, d, color, x, y, z, low, name = '') {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), makeMat(color, low));
  mesh.position.set(x, y, z);
  if (name) mesh.name = name;
  group.add(mesh);
  return mesh;
}

/**
 * Build a blocky low-poly 3D rig for an enemy, elite, drone, or boss.
 * Uses `MeshLambertMaterial` on `standard` and `MeshBasicMaterial` on `low`.
 */
export function buildEnemyModel(item = {}, { quality = 'standard' } = {}) {
  const low = quality === 'low';
  const group = new THREE.Group();
  const isBoss = Boolean(item.isBoss || item.boss);
  const isElite = Boolean(item.isElite || item.elite);
  const type = String(item.type || '');
  const isDrone = type.includes('drone') || type.includes('turret') || type.includes('bot');

  if (isBoss) {
    group.name = 'model_boss';
    addBox(group, 1.35, 1.45, 0.85, 0x6c162e, 0, 1.05, 0, low, 'body');
    addBox(group, 0.65, 0.55, 0.55, 0x9c2240, 0, 1.98, 0, low, 'head');
    addBox(group, 0.16, 0.32, 0.16, 0xe0c097, -0.36, 2.25, 0, low, 'horn_l');
    addBox(group, 0.16, 0.32, 0.16, 0xe0c097, 0.36, 2.25, 0, low, 'horn_r');
    addBox(group, 0.5, 0.38, 0.12, item.coreExposed ? 0xff5c77 : 0x3a0c18, 0, 1.1, 0.45, low, 'boss_core');
    addBox(group, 0.9, 0.35, 0.65, 0x3d0c18, 0, 0.18, 0, low, 'base');
  } else if (isDrone) {
    group.name = 'model_drone';
    addBox(group, 0.62, 0.42, 0.62, isElite ? 0xd9a73a : 0x7b8694, 0, 1.15, 0, low, 'body');
    addBox(group, 0.28, 0.18, 0.12, 0xff5c5c, 0, 1.15, 0.32, low, 'eye');
    addBox(group, 0.92, 0.08, 0.22, 0x3e444d, 0, 1.42, 0, low, 'rotor');
  } else {
    group.name = isElite ? 'model_elite' : 'model_enemy';
    const bodyCol = isElite ? 0xd9a73a : 0xb83c3c;
    const headCol = isElite ? 0xf0c954 : 0xd45a5a;
    const s = isElite ? 1.2 : 1.0;
    addBox(group, 0.56 * s, 0.62 * s, 0.34 * s, bodyCol, 0, 0.72 * s, 0, low, 'body');
    addBox(group, 0.4 * s, 0.38 * s, 0.36 * s, headCol, 0, 1.22 * s, 0, low, 'head');
    addBox(group, 0.24 * s, 0.08 * s, 0.06 * s, 0xfff3b0, 0, 1.25 * s, 0.19 * s, low, 'eyes');
    addBox(group, 0.42 * s, 0.42 * s, 0.28 * s, 0x3c2c2c, 0, 0.21 * s, 0, low, 'legs');
  }

  group.userData = {
    isBoss,
    isElite,
    isDrone,
    coreExposed: Boolean(item.coreExposed),
  };
  return group;
}

/**
 * Update bobbing motion and boss exposed-core tint.
 */
export function updateEnemyModel(group, item = {}, time = 0) {
  if (!group) return;
  const phase = (Number(item.x) || 0) * 0.13 + (Number(item.y) || 0) * 0.17;
  const bob = group.userData?.isDrone
    ? Math.sin(time * 5 + phase) * 0.1
    : Math.abs(Math.sin(time * 4 + phase)) * 0.05;
  group.position.y = bob;

  if (group.userData?.isBoss) {
    const exposed = Boolean(item.coreExposed);
    if (group.userData.coreExposed !== exposed) {
      group.userData.coreExposed = exposed;
      const core = group.getObjectByName?.('boss_core');
      if (core?.material?.color?.setHex) {
        core.material.color.setHex(exposed ? 0xff5c77 : 0x3a0c18);
      }
    }
  }
}

/**
 * Dispose all geometries & materials belonging to an enemy model group.
 */
export function disposeEnemyModel(group) {
  if (!group) return;
  for (const child of group.children) {
    child.geometry?.dispose?.();
    if (Array.isArray(child.material)) {
      for (const m of child.material) m?.dispose?.();
    } else {
      child.material?.dispose?.();
    }
  }
}
