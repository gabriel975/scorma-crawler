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
 * Multi-part low-poly 3D doors, loot chests, and extraction beacons synced from raid snapshots.
 */
export class ThreePropLayer {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'three-props';
    this.doors = new Map();
    this.containers = new Map();
    this.extracts = new Map();
    this.obstacles = new Map();

    // Solid obstacle geometries & materials (barrel, pillar, lamp_post)
    this._barrelBodyGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.68, 10);
    this._barrelBandGeo = new THREE.CylinderGeometry(0.295, 0.295, 0.08, 10);
    this._barrelMat = new THREE.MeshLambertMaterial({ color: 0x7c4f2d });
    this._ironMat = new THREE.MeshLambertMaterial({ color: 0x2c3038 });
    this._pillarColGeo = new THREE.CylinderGeometry(0.28, 0.32, WALL_HEIGHT, 8);
    this._pillarCapGeo = new THREE.BoxGeometry(0.76, 0.18, 0.76);
    this._pillarMat = new THREE.MeshLambertMaterial({ color: 0x626068 });
    this._lampPoleGeo = new THREE.CylinderGeometry(0.06, 0.08, 1.85, 8);
    this._lampHeadGeo = new THREE.OctahedronGeometry(0.2, 0);
    this._lampGlowMat = new THREE.MeshBasicMaterial({ color: 0xffd166 });

    // Door geometries & materials
    this._doorSlabGeo = new THREE.BoxGeometry(0.92, 1.9, 0.14);
    this._doorFrameGeo = new THREE.BoxGeometry(1.04, 2.02, 0.2);
    this._doorMat = new THREE.MeshLambertMaterial({ color: 0x6e4e37 });
    this._frameMat = new THREE.MeshLambertMaterial({ color: 0x3b3532 });

    // Chest geometries & materials
    this._chestBaseGeo = new THREE.BoxGeometry(0.62, 0.3, 0.44);
    this._chestLidGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.62, 8, 1, false, 0, Math.PI);
    this._chestLidGeo.rotateZ(Math.PI / 2);
    this._latchGeo = new THREE.BoxGeometry(0.1, 0.12, 0.06);
    this._stdMat = new THREE.MeshLambertMaterial({ color: 0x6c727d });
    this._rareMat = new THREE.MeshLambertMaterial({ color: 0xb88b1e });
    this._supplyMat = new THREE.MeshLambertMaterial({ color: 0x4c7852 });
    this._latchMat = new THREE.MeshLambertMaterial({ color: 0xf2d16b });

    // Extract beacon geometries & materials
    this._padGeo = new THREE.CylinderGeometry(0.62, 0.72, 0.16, 10);
    this._padMat = new THREE.MeshLambertMaterial({ color: 0x2c3440 });
    this._beaconGeo = new THREE.OctahedronGeometry(0.26, 0);
    this._ringGeo = new THREE.TorusGeometry(0.55, 0.045, 6, 14);
    this._ringGeo.rotateX(Math.PI / 2);
    this._extractIdleMat = new THREE.MeshBasicMaterial({ color: 0x4aa3ff });
    this._extractActiveMat = new THREE.MeshBasicMaterial({ color: 0x58c45e });
    this.disposed = false;
  }

  _buildChest(kind) {
    const g = new THREE.Group();
    const rare = kind === 'vault' || kind === 'armory' || kind === 'arcane';
    const supply = kind === 'supply' || kind === 'med' || kind === 'crate';
    const mat = rare ? this._rareMat : supply ? this._supplyMat : this._stdMat;
    const base = new THREE.Mesh(this._chestBaseGeo, mat);
    base.position.y = 0.15;
    const lid = new THREE.Mesh(this._chestLidGeo, mat);
    lid.position.y = 0.3;
    lid.name = 'lid';
    const latch = new THREE.Mesh(this._latchGeo, this._latchMat);
    latch.position.set(0, 0.28, 0.23);
    latch.name = 'latch';
    g.add(base, lid, latch);
    return g;
  }

  _buildDoor() {
    const g = new THREE.Group();
    const frame = new THREE.Mesh(this._doorFrameGeo, this._frameMat);
    frame.position.y = 1.01;
    const slab = new THREE.Mesh(this._doorSlabGeo, this._doorMat);
    slab.position.y = 0.95;
    slab.name = 'slab';
    g.add(frame, slab);
    return g;
  }

  _buildExtract(active) {
    const g = new THREE.Group();
    const pad = new THREE.Mesh(this._padGeo, this._padMat);
    pad.position.y = 0.08;
    const mat = active ? this._extractActiveMat : this._extractIdleMat;
    const crystal = new THREE.Mesh(this._beaconGeo, mat);
    crystal.position.y = 0.85;
    crystal.name = 'crystal';
    const ring = new THREE.Mesh(this._ringGeo, mat);
    ring.position.y = 0.22;
    ring.name = 'ring';
    g.add(pad, crystal, ring);
    g.userData.active = active;
    return g;
  }

  _buildObstacle(kind) {
    const g = new THREE.Group();
    if (kind === 'barrel') {
      const body = new THREE.Mesh(this._barrelBodyGeo, this._barrelMat);
      body.position.y = 0.34;
      const top = new THREE.Mesh(this._barrelBandGeo, this._ironMat);
      top.position.y = 0.56;
      const bot = new THREE.Mesh(this._barrelBandGeo, this._ironMat);
      bot.position.y = 0.14;
      g.add(body, top, bot);
    } else if (kind === 'lamp_post') {
      const pole = new THREE.Mesh(this._lampPoleGeo, this._ironMat);
      pole.position.y = 0.925;
      const head = new THREE.Mesh(this._lampHeadGeo, this._lampGlowMat);
      head.position.y = 1.92;
      g.add(pole, head);
    } else {
      // pillar
      const col = new THREE.Mesh(this._pillarColGeo, this._pillarMat);
      col.position.y = WALL_HEIGHT / 2;
      const base = new THREE.Mesh(this._pillarCapGeo, this._pillarMat);
      base.position.y = 0.09;
      const cap = new THREE.Mesh(this._pillarCapGeo, this._pillarMat);
      cap.position.y = WALL_HEIGHT - 0.09;
      g.add(col, base, cap);
    }
    return g;
  }

  sync(doors = [], props = [], time = 0, obstacles = []) {
    if (this.disposed) return;

    const seenDoors = new Set();
    for (let i = 0; i < doors.length; i++) {
      const d = doors[i];
      if (!d) continue;
      const key = String(d.id ?? i);
      seenDoors.add(key);
      let g = this.doors.get(key);
      if (!g) {
        g = this._buildDoor();
        g.name = `door3d:${key}`;
        this.group.add(g);
        this.doors.set(key, g);
      }
      const pos = worldToXZ(d.x, d.y, 0);
      g.position.set(pos.x, 0, pos.z);
      g.rotation.y = d.rotated ? Math.PI / 2 : 0;
      // Smoothly slide door slab upward when open.
      const slab = g.getObjectByName?.('slab');
      if (slab) {
        const targetY = d.open ? 2.85 : 0.95;
        slab.position.y += (targetY - slab.position.y) * 0.18;
      }
    }
    for (const [k, g] of this.doors.entries()) {
      if (!seenDoors.has(k)) {
        this.group.remove(g);
        this.doors.delete(k);
      }
    }

    const seenBoxes = new Set();
    const seenExtracts = new Set();
    for (let i = 0; i < props.length; i++) {
      const p = props[i];
      if (!p) continue;
      const key = String(p.id ?? i);
      if (p.kind === 'extract') {
        seenExtracts.add(key);
        const active = p.color === 0x58c45e;
        let g = this.extracts.get(key);
        if (!g) {
          g = this._buildExtract(active);
          g.name = `extract3d:${key}`;
          this.group.add(g);
          this.extracts.set(key, g);
        }
        const pos = worldToXZ(p.x, p.y, 0);
        g.position.set(pos.x, 0, pos.z);
        const crystal = g.getObjectByName?.('crystal');
        const ring = g.getObjectByName?.('ring');
        const mat = active ? this._extractActiveMat : this._extractIdleMat;
        if (crystal) {
          crystal.material = mat;
          crystal.position.y = 0.85 + Math.sin(time * 3.5) * 0.12;
          crystal.rotation.y = time * 1.8;
        }
        if (ring) {
          ring.material = mat;
          const pulse = 1 + Math.sin(time * 4) * 0.08;
          ring.scale.set(pulse, pulse, 1);
        }
        continue;
      }
      seenBoxes.add(key);
      let g = this.containers.get(key);
      if (!g) {
        g = this._buildChest(p.kind);
        g.name = `box3d:${key}`;
        this.group.add(g);
        this.containers.set(key, g);
      }
      const pos = worldToXZ(p.x, p.y, 0);
      g.position.set(pos.x, 0, pos.z);
      const s = Number(p.scale) || 1;
      g.scale.set(s, s, s);
      // Smoothly tilt lid open when container has been looted.
      const lid = g.getObjectByName?.('lid');
      if (lid) {
        const targetRot = p.opened ? -1.1 : 0;
        lid.rotation.x += (targetRot - lid.rotation.x) * 0.2;
      }
      const latch = g.getObjectByName?.('latch');
      if (latch) latch.visible = !p.opened;
    }
    for (const [k, g] of this.containers.entries()) {
      if (!seenBoxes.has(k)) {
        this.group.remove(g);
        this.containers.delete(k);
      }
    }
    for (const [k, g] of this.extracts.entries()) {
      if (!seenExtracts.has(k)) {
        this.group.remove(g);
        this.extracts.delete(k);
      }
    }

    const seenObs = new Set();
    for (let i = 0; i < obstacles.length; i++) {
      const o = obstacles[i];
      if (!o) continue;
      const key = String(o.id ?? i);
      seenObs.add(key);
      let g = this.obstacles.get(key);
      if (!g) {
        g = this._buildObstacle(o.kind);
        g.name = `obs3d:${key}`;
        this.group.add(g);
        this.obstacles.set(key, g);
      }
      const pos = worldToXZ(o.x, o.y, 0);
      g.position.set(pos.x, 0, pos.z);
    }
    for (const [k, g] of this.obstacles.entries()) {
      if (!seenObs.has(k)) {
        this.group.remove(g);
        this.obstacles.delete(k);
      }
    }
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (const g of this.doors.values()) this.group.remove(g);
    for (const g of this.containers.values()) this.group.remove(g);
    for (const g of this.extracts.values()) this.group.remove(g);
    for (const g of this.obstacles.values()) this.group.remove(g);
    this.doors.clear();
    this.containers.clear();
    this.extracts.clear();
    this.obstacles.clear();
    this._barrelBodyGeo.dispose();
    this._barrelBandGeo.dispose();
    this._barrelMat.dispose();
    this._ironMat.dispose();
    this._pillarColGeo.dispose();
    this._pillarCapGeo.dispose();
    this._pillarMat.dispose();
    this._lampPoleGeo.dispose();
    this._lampHeadGeo.dispose();
    this._lampGlowMat.dispose();
    this._doorSlabGeo.dispose();
    this._doorFrameGeo.dispose();
    this._doorMat.dispose();
    this._frameMat.dispose();
    this._chestBaseGeo.dispose();
    this._chestLidGeo.dispose();
    this._latchGeo.dispose();
    this._stdMat.dispose();
    this._rareMat.dispose();
    this._supplyMat.dispose();
    this._latchMat.dispose();
    this._padGeo.dispose();
    this._padMat.dispose();
    this._beaconGeo.dispose();
    this._ringGeo.dispose();
    this._extractIdleMat.dispose();
    this._extractActiveMat.dispose();
  }
}
