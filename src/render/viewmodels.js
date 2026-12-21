// 3D Phase Step C — Low-poly 3D weapon viewmodel builders using Three.js.
// Minimal draw calls (simple boxes/cylinders), colored per tier/element.

import * as THREE from 'three';

const TIER_COLORS = {
  1: 0x8d959e,
  2: 0x56a868,
  3: 0x4c90d9,
  4: 0xa266d6,
  5: 0xe6a23c,
};

const ELEMENT_COLORS = {
  fire: 0xff6b35,
  ice: 0x5ce1e6,
  lightning: 0xf9dc5c,
  void: 0x9b5de5,
  arcane: 0x7b61ff,
  poison: 0x67c23a,
};

function resolvePrimaryColor(itemType, opts = {}) {
  if (opts.color !== undefined) return opts.color;
  if (itemType === 'magic' && opts.element && ELEMENT_COLORS[opts.element]) {
    return ELEMENT_COLORS[opts.element];
  }
  if (opts.tier && TIER_COLORS[opts.tier]) {
    return TIER_COLORS[opts.tier];
  }
  if (itemType === 'melee') return 0xb83c32; // classic crowbar red
  if (itemType === 'magic') return 0x7b61ff;
  return 0x707880;
}

function makeMat(color, lowQuality = false) {
  return lowQuality
    ? new THREE.MeshBasicMaterial({ color })
    : new THREE.MeshLambertMaterial({ color });
}

function addPart(group, geo, color, pos, rot, lowQuality) {
  const mesh = new THREE.Mesh(geo, makeMat(color, lowQuality));
  if (pos) mesh.position.set(pos[0], pos[1], pos[2]);
  if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
  group.add(mesh);
  return mesh;
}

/**
 * Builds a low-poly 3D weapon viewmodel (`'gun'`, `'magic'`, `'melee'`).
 * Returns a `THREE.Group` with `userData.basePos`, `userData.baseRot`, `userData.itemType`.
 */
export function buildWeaponViewmodel(itemType = 'gun', opts = {}) {
  const type = itemType === 'magic' || itemType === 'melee' ? itemType : 'gun';
  const low = opts.quality === 'low';
  const accent = resolvePrimaryColor(type, opts);
  const darkMetal = 0x2c3036;
  const group = new THREE.Group();
  group.name = `viewmodel_${type}`;

  if (type === 'gun') {
    // Receiver body
    addPart(group, new THREE.BoxGeometry(0.11, 0.12, 0.42), accent, [0, 0, 0], null, low);
    // Barrel
    addPart(group, new THREE.CylinderGeometry(0.022, 0.022, 0.28, 6), darkMetal, [0, 0.025, -0.32], [Math.PI / 2, 0, 0], low);
    // Grip
    addPart(group, new THREE.BoxGeometry(0.07, 0.16, 0.09), darkMetal, [0, -0.11, 0.12], [-0.22, 0, 0], low);
    // Muzzle flash (hidden until firing; uses makeMat to stay within material & draw-call invariants)
    const flash = addPart(group, new THREE.OctahedronGeometry(0.08, 0), 0xffe066, [0, 0.025, -0.49], null, low);
    flash.visible = false;
    flash.name = 'muzzle_flash';
  } else if (type === 'magic') {
    // Staff shaft
    addPart(group, new THREE.CylinderGeometry(0.02, 0.026, 0.62, 6), 0x4b3b2c, [0, -0.06, -0.08], [0.25, 0, 0], low);
    // Metal collar
    addPart(group, new THREE.CylinderGeometry(0.045, 0.032, 0.05, 6), darkMetal, [0, 0.19, -0.14], [0.25, 0, 0], low);
    // Glowing crystal head
    addPart(group, new THREE.BoxGeometry(0.09, 0.14, 0.09), accent, [0, 0.26, -0.16], [0.35, Math.PI / 4, 0.15], low);
  } else {
    // Melee crowbar
    addPart(group, new THREE.BoxGeometry(0.038, 0.038, 0.56), accent, [0, 0, -0.08], [0.1, 0, 0], low);
    // Bent prying hook
    addPart(group, new THREE.BoxGeometry(0.038, 0.12, 0.06), darkMetal, [0, 0.04, -0.35], [-0.5, 0, 0], low);
    // Grip wrap & collar
    addPart(group, new THREE.BoxGeometry(0.048, 0.048, 0.16), 0x1d1f23, [0, -0.015, 0.14], [0.1, 0, 0], low);
    addPart(group, new THREE.BoxGeometry(0.052, 0.052, 0.03), darkMetal, [0, -0.005, 0.05], [0.1, 0, 0], low);
  }

  const basePos = { x: 0.28, y: -0.24, z: -0.48 };
  const baseRot = { x: 0, y: 0, z: 0 };
  group.position.set(basePos.x, basePos.y, basePos.z);
  group.rotation.set(baseRot.x, baseRot.y, baseRot.z);
  group.scale.setScalar(0.62);
  group.userData = {
    itemType: type,
    tier: opts.tier ?? 1,
    element: opts.element ?? null,
    basePos,
    baseRot,
  };
  return group;
}

/**
 * Applies crisp recoil kick, reload dip/tilt, muzzle flash pulse, and head-bob offsets to a viewmodel group.
 */
export function updateViewmodelAnim(group, { recoil = 0, reloadT = 0, bobX = 0, bobY = 0 } = {}) {
  if (!group || !group.userData?.basePos || !group.userData?.baseRot) return;
  const { basePos, baseRot } = group.userData;
  const r = Math.max(0, Math.min(1, Number.isFinite(recoil) ? recoil : 0));
  const rel = Math.max(0, Math.min(1, Number.isFinite(reloadT) ? reloadT : 0));
  const reloadWave = Math.sin(rel * Math.PI);
  const bx = Number.isFinite(bobX) ? bobX : 0;
  const by = Number.isFinite(bobY) ? bobY : 0;

  group.position.set(
    basePos.x + bx,
    basePos.y + by - reloadWave * 0.16 + r * 0.02,
    basePos.z + r * 0.1 + reloadWave * 0.06,
  );
  group.rotation.set(
    baseRot.x + r * 0.28 - reloadWave * 0.65,
    baseRot.y,
    baseRot.z - reloadWave * 0.25,
  );

  const flash = group.getObjectByName?.('muzzle_flash');
  if (flash) {
    const show = r > 0.68;
    flash.visible = show;
    if (show) {
      const s = 0.7 + (r - 0.68) * 2.2;
      flash.scale.setScalar(s);
      flash.rotation.z = r * 12;
    }
  }
}

/**
 * Disposes all child geometries and materials belonging to a viewmodel group.
 */
export function disposeViewmodel(group) {
  if (!group) return;
  for (const child of group.children || []) {
    if (child.geometry && typeof child.geometry.dispose === 'function') {
      child.geometry.dispose();
    }
    if (child.material) {
      if (Array.isArray(child.material)) {
        for (const m of child.material) m?.dispose?.();
      } else if (typeof child.material.dispose === 'function') {
        child.material.dispose();
      }
    }
  }
  if (typeof group.clear === 'function') group.clear();
}
