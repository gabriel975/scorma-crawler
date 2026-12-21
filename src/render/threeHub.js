// Step 4 — Playable 3D Bunker / Hub Foundation.
// Pure station layout & interaction helper plus a lightweight Three.js bunker builder.

import * as THREE from 'three';

export const HUB_SIZE = { w: 12, d: 10, h: 3.4 };

export const HUB_STATIONS = Object.freeze([
  { id: 'deploy', label: 'Deploy Gate', key: 'E', x: 0, z: -4.2, color: 0x58c45e },
  { id: 'trader', label: 'Trader', key: 'E', x: -4.6, z: -1.5, color: 0xf0b24a },
  { id: 'workbench', label: 'Workbench', key: 'E', x: -4.6, z: 2.0, color: 0x4aa3ff },
  { id: 'stash', label: 'Stash', key: 'E', x: 4.6, z: -1.5, color: 0xd9a73a },
  { id: 'skills', label: 'Skills Terminal', key: 'E', x: 4.6, z: 2.0, color: 0x9b72ff },
]);

/**
 * Pure helper returning the closest interactive hub station within `maxDist` tiles.
 */
export function findNearestHubStation(x, z, maxDist = 2.4) {
  let best = null;
  let bestD = maxDist;
  for (const s of HUB_STATIONS) {
    const d = Math.hypot(x - s.x, z - s.z);
    if (d <= bestD) {
      bestD = d;
      best = s;
    }
  }
  return best;
}

/**
 * Build a lightweight 3D bunker room with glowing station pedestals.
 * Uses `MeshStandardMaterial` on High quality and `MeshBasicMaterial` on Low.
 */
export function buildHubScene({ quality = 'standard' } = {}) {
  const low = quality === 'low';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x14161b);
  scene.fog = new THREE.Fog(0x14161b, 6, 20);

  const makeMat = (color, extra = {}) => (low
    ? new THREE.MeshBasicMaterial({ color })
    : new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.1, ...extra }));

  const disposables = [];
  const addBox = (w, h, d, color, x, y, z, name = '', extra = {}) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mat = makeMat(color, extra);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    if (name) mesh.name = name;
    scene.add(mesh);
    disposables.push(geo, mat);
    return mesh;
  };

  const { w, d, h } = HUB_SIZE;
  // Floor, ceiling, and 4 bunker walls
  addBox(w, 0.2, d, 0x2c3038, 0, -0.1, 0, 'hub_floor');
  addBox(w, 0.2, d, 0x1d2026, 0, h + 0.1, 0, 'hub_ceiling');
  addBox(w, h, 0.3, 0x3b3f4a, 0, h / 2, -d / 2, 'hub_wall_n');
  addBox(w, h, 0.3, 0x3b3f4a, 0, h / 2, d / 2, 'hub_wall_s');
  addBox(0.3, h, d, 0x353942, -w / 2, h / 2, 0, 'hub_wall_w');
  addBox(0.3, h, d, 0x353942, w / 2, h / 2, 0, 'hub_wall_e');

  // Interactive station pedestals
  for (const s of HUB_STATIONS) {
    addBox(1.2, 1.0, 0.8, 0x262930, s.x, 0.5, s.z, `station_base_${s.id}`);
    addBox(0.8, 0.55, 0.22, s.color, s.x, 1.35, s.z, `station_screen_${s.id}`, {
      emissive: new THREE.Color(s.color),
      emissiveIntensity: 0.45,
    });
  }

  // Lighting
  const ambient = new THREE.AmbientLight(0xb0b8cc, 0.9);
  scene.add(ambient);
  if (!low) {
    const overhead = new THREE.PointLight(0xfff0d4, 2.2, 18, 1.2);
    overhead.position.set(0, h - 0.5, 0);
    scene.add(overhead);
  }

  return {
    scene,
    dispose() {
      for (const item of disposables) item?.dispose?.();
      disposables.length = 0;
    },
  };
}
