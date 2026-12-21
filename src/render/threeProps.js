// Wave B (#1 & #4) — Instanced biome props & low-poly 3D doors/containers.
// Pure layout helper `buildBiomeProps` has zero DOM/WebGL dependency for Node tests.

import * as THREE from 'three';
import { T, isSolid } from '../gen/cave.js';
import { WALL_HEIGHT, CEILING_HEIGHT } from './threeWorld.js';
import { worldToXZ } from './renderer.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministically scatter lightweight wall-side & ceiling props for Mines, Roots, and Tombs.
 * Never blocks walkable centers or doorways.
 */
export function buildBiomeProps(level, biome, seed = 1337) {
  const w = level?.w | 0;
  const h = level?.h | 0;
  const grid = level?.grid;
  const pillars = [];
  const accents = [];
  if (w <= 0 || h <= 0 || !grid) return { pillars, accents };

  const rng = mulberry32(seed);
  const id = biome?.id || 'mines';
  const at = (tx, ty) => (tx < 0 || ty < 0 || tx >= w || ty >= h ? T.WALL : grid[ty * w + tx]);

  for (let ty = 1; ty < h - 1; ty++) {
    for (let tx = 1; tx < w - 1; tx++) {
      if (isSolid(at(tx, ty))) continue;
      const nWall = isSolid(at(tx, ty - 1));
      const sWall = isSolid(at(tx, ty + 1));
      const wWall = isSolid(at(tx - 1, ty));
      const eWall = isSolid(at(tx + 1, ty));
      const wallCount = (nWall ? 1 : 0) + (sWall ? 1 : 0) + (wWall ? 1 : 0) + (eWall ? 1 : 0);
      if (wallCount === 0) continue;

      // Corner/wall-hugging pillars (keep clear of 1-tile doorways)
      if (wallCount >= 2 && rng() < 0.22) {
        const ox = wWall ? -0.34 : eWall ? 0.34 : 0;
        const oz = nWall ? -0.34 : sWall ? 0.34 : 0;
        pillars.push({ x: tx + 0.5 + ox, z: ty + 0.5 + oz, biome: id });
      } else if (rng() < 0.14) {
        // Wall-hugging accent (ore vein / mushroom / brazier cap / hanging vine)
        const ox = wWall ? -0.4 : eWall ? 0.4 : 0;
        const oz = nWall ? -0.4 : sWall ? 0.4 : 0;
        accents.push({
          x: tx + 0.5 + ox,
          z: ty + 0.5 + oz,
          y: id === 'roots' && rng() < 0.5 ? CEILING_HEIGHT - 0.35 : 0.28,
          biome: id,
        });
      }
    }
  }
  return { pillars, accents };
}

/**
 * Populate instanced biome props into `parentGroup` (2 draw calls total).
 * Skipped on `low` quality. Returns array of disposable resources.
 */
export function populateBiomePropMeshes(parentGroup, level, biome, quality = 'standard') {
  const disposables = [];
  if (!parentGroup || quality === 'low') return disposables;

  const { pillars, accents } = buildBiomeProps(level, biome);
  const id = biome?.id || 'mines';
  const dummy = new THREE.Object3D();

  if (pillars.length) {
    const pillarCol = id === 'roots' ? 0x3b4d34 : id === 'tombs' ? 0x625a6e : 0x5c432e;
    const geo = new THREE.BoxGeometry(0.24, WALL_HEIGHT, 0.24);
    const mat = new THREE.MeshLambertMaterial({ color: pillarCol });
    const mesh = new THREE.InstancedMesh(geo, mat, pillars.length);
    for (let i = 0; i < pillars.length; i++) {
      dummy.position.set(pillars[i].x, WALL_HEIGHT / 2, pillars[i].z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    parentGroup.add(mesh);
    disposables.push(geo, mat);
  }

  if (accents.length) {
    const accentCol = id === 'roots' ? 0x5fd475 : id === 'tombs' ? 0x9b72ff : 0xf0b24a;
    const geo = new THREE.BoxGeometry(0.2, 0.22, 0.2);
    const mat = new THREE.MeshBasicMaterial({ color: accentCol });
    const mesh = new THREE.InstancedMesh(geo, mat, accents.length);
    for (let i = 0; i < accents.length; i++) {
      dummy.position.set(accents[i].x, accents[i].y, accents[i].z);
      dummy.rotation.set(0, i * 0.6, 0);
      dummy.scale.set(1, id === 'roots' && accents[i].y > 1 ? 2.2 : 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    parentGroup.add(mesh);
    disposables.push(geo, mat);
  }

  return disposables;
}

/**
 * Low-poly 3D doors & loot containers synced from raid snapshots.
 */
export class ThreePropLayer {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'three-props';
    this.doors = new Map();
    this.containers = new Map();
    this._doorGeo = new THREE.BoxGeometry(0.96, 1.9, 0.18);
    this._doorMat = new THREE.MeshLambertMaterial({ color: 0x6e4e37 });
    this._boxGeo = new THREE.BoxGeometry(0.62, 0.42, 0.46);
    this._stdMat = new THREE.MeshLambertMaterial({ color: 0x737680 });
    this._rareMat = new THREE.MeshLambertMaterial({ color: 0xc9a227 });
    this.disposed = false;
  }

  sync(doors = [], props = []) {
    if (this.disposed) return;

    const seenDoors = new Set();
    for (let i = 0; i < doors.length; i++) {
      const d = doors[i];
      if (!d || d.open) continue;
      const key = String(d.id ?? i);
      seenDoors.add(key);
      let mesh = this.doors.get(key);
      if (!mesh) {
        mesh = new THREE.Mesh(this._doorGeo, this._doorMat);
        mesh.name = `door3d:${key}`;
        this.group.add(mesh);
        this.doors.set(key, mesh);
      }
      const pos = worldToXZ(d.x, d.y, 0.95);
      mesh.position.set(pos.x, pos.y, pos.z);
    }
    for (const [k, mesh] of this.doors.entries()) {
      if (!seenDoors.has(k)) {
        this.group.remove(mesh);
        this.doors.delete(k);
      }
    }

    const seenBoxes = new Set();
    for (let i = 0; i < props.length; i++) {
      const p = props[i];
      if (!p || p.kind === 'extract') continue;
      const key = String(p.id ?? i);
      seenBoxes.add(key);
      let mesh = this.containers.get(key);
      const rare = p.kind === 'vault' || p.kind === 'armory' || p.kind === 'arcane';
      if (!mesh) {
        mesh = new THREE.Mesh(this._boxGeo, rare ? this._rareMat : this._stdMat);
        mesh.name = `box3d:${key}`;
        this.group.add(mesh);
        this.containers.set(key, mesh);
      }
      const pos = worldToXZ(p.x, p.y, 0.21);
      mesh.position.set(pos.x, pos.y, pos.z);
      const s = Number(p.scale) || 1;
      mesh.scale.set(s, s, s);
    }
    for (const [k, mesh] of this.containers.entries()) {
      if (!seenBoxes.has(k)) {
        this.group.remove(mesh);
        this.containers.delete(k);
      }
    }
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (const m of this.doors.values()) this.group.remove(m);
    for (const m of this.containers.values()) this.group.remove(m);
    this.doors.clear();
    this.containers.clear();
    this._doorGeo.dispose();
    this._doorMat.dispose();
    this._boxGeo.dispose();
    this._stdMat.dispose();
    this._rareMat.dispose();
  }
}
