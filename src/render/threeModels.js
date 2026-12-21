// Higher-poly 3D enemy, elite, and boss models with distinct silhouettes per archetype.
// Pure Three.js builders (zero DOM dependency) so Node unit tests can verify & dispose them.

import * as THREE from 'three';
import { worldToXZ } from './renderer.js';

function makeMat(color, low = false) {
  return low
    ? new THREE.MeshBasicMaterial({ color })
    : new THREE.MeshLambertMaterial({ color });
}

function addPart(group, geo, color, x, y, z, low, { name = '', rx = 0, ry = 0, rz = 0 } = {}) {
  const mesh = new THREE.Mesh(geo, makeMat(color, low));
  mesh.position.set(x, y, z);
  if (rx || ry || rz) mesh.rotation.set(rx, ry, rz);
  if (name) mesh.name = name;
  group.add(mesh);
  return mesh;
}

/**
 * Build a distinct, higher-poly 3D rig for any enemy type, elite, or boss.
 * Uses `MeshLambertMaterial` on `standard` and `MeshBasicMaterial` on `low`.
 */
export function buildEnemyModel(item = {}, { quality = 'standard' } = {}) {
  const low = quality === 'low';
  const group = new THREE.Group();
  const isBoss = Boolean(item.isBoss || item.boss);
  const isElite = Boolean(item.isElite || item.elite);
  const type = String(item.type || '');
  const seg = low ? 6 : 10;

  if (isBoss || type === 'drill_colossus' || type === 'rootmother' || type === 'tomb_lich') {
    if (type === 'rootmother') {
      group.name = 'model_boss_rootmother';
      addPart(group, new THREE.CylinderGeometry(0.45, 0.85, 1.5, seg), 0x3b4d2e, 0, 0.75, 0, low, { name: 'trunk' });
      addPart(group, new THREE.SphereGeometry(0.75, seg, 8), 0x4f7a38, 0, 1.85, 0, low, { name: 'canopy' });
      addPart(group, new THREE.ConeGeometry(0.28, 0.7, 6), 0x2e4522, -0.6, 1.6, 0, low, { rz: 0.6 });
      addPart(group, new THREE.ConeGeometry(0.28, 0.7, 6), 0x2e4522, 0.6, 1.6, 0, low, { rz: -0.6 });
      addPart(group, new THREE.OctahedronGeometry(0.32, 0), item.coreExposed ? 0xff5c77 : 0x7be06c, 0, 1.15, 0.52, low, { name: 'boss_core' });
      addPart(group, new THREE.TorusGeometry(0.78, 0.08, 6, 12), 0x628c44, 0, 1.45, 0, low, { rx: Math.PI / 2, name: 'crown' });
    } else if (type === 'tomb_lich') {
      group.name = 'model_boss_tomb_lich';
      addPart(group, new THREE.ConeGeometry(0.68, 1.65, seg), 0x322647, 0, 0.9, 0, low, { name: 'robe' });
      addPart(group, new THREE.SphereGeometry(0.36, seg, 8), 0xd8d0e8, 0, 1.92, 0, low, { name: 'skull' });
      addPart(group, new THREE.ConeGeometry(0.24, 0.48, 6), 0x9b72ff, 0, 2.38, 0, low, { name: 'crown' });
      addPart(group, new THREE.TorusGeometry(0.62, 0.06, 6, 12), 0x9b72ff, 0, 1.35, 0, low, { rx: Math.PI / 2, name: 'halo' });
      addPart(group, new THREE.OctahedronGeometry(0.26, 0), item.coreExposed ? 0xff5c77 : 0x7b61ff, 0, 1.25, 0.48, low, { name: 'boss_core' });
      addPart(group, new THREE.SphereGeometry(0.14, 6, 6), 0x5ce1e6, -0.75, 1.45, 0.25, low, { name: 'orb_l' });
      addPart(group, new THREE.SphereGeometry(0.14, 6, 6), 0x5ce1e6, 0.75, 1.45, 0.25, low, { name: 'orb_r' });
    } else {
      // Drill Colossus / default boss
      group.name = 'model_boss_drill';
      addPart(group, new THREE.BoxGeometry(1.3, 1.25, 0.9), 0x6e4a38, 0, 1.05, 0, low, { name: 'body' });
      addPart(group, new THREE.CylinderGeometry(0.45, 0.55, 0.45, seg), 0x453a36, 0, 1.88, 0, low, { name: 'head' });
      addPart(group, new THREE.ConeGeometry(0.26, 0.95, 8), 0xc4b095, -0.82, 1.05, 0.35, low, { rx: Math.PI / 2, name: 'drill_l' });
      addPart(group, new THREE.ConeGeometry(0.26, 0.95, 8), 0xc4b095, 0.82, 1.05, 0.35, low, { rx: Math.PI / 2, name: 'drill_r' });
      addPart(group, new THREE.OctahedronGeometry(0.3, 0), item.coreExposed ? 0xff5c77 : 0x3a1c18, 0, 1.08, 0.52, low, { name: 'boss_core' });
      addPart(group, new THREE.CylinderGeometry(0.35, 0.4, 0.45, 8), 0x2f2a28, -0.45, 0.22, 0, low, { name: 'leg_l' });
      addPart(group, new THREE.CylinderGeometry(0.35, 0.4, 0.45, 8), 0x2f2a28, 0.45, 0.22, 0, low, { name: 'leg_r' });
    }
  } else if (type === 'drone') {
    group.name = 'model_drone';
    addPart(group, new THREE.SphereGeometry(0.3, seg, 8), isElite ? 0xd9a73a : 0x7b8694, 0, 1.18, 0, low, { name: 'hull' });
    addPart(group, new THREE.SphereGeometry(0.11, 6, 6), 0xff5c5c, 0, 1.18, 0.28, low, { name: 'eye' });
    addPart(group, new THREE.BoxGeometry(0.96, 0.05, 0.14), 0x3e444d, 0, 1.48, 0, low, { name: 'rotor' });
    addPart(group, new THREE.TorusGeometry(0.46, 0.04, 5, 10), 0x4f5660, 0, 1.48, 0, low, { rx: Math.PI / 2 });
  } else if (type === 'turret') {
    group.name = 'model_turret';
    addPart(group, new THREE.CylinderGeometry(0.32, 0.45, 0.55, 8), 0x4e5259, 0, 0.28, 0, low, { name: 'base' });
    addPart(group, new THREE.BoxGeometry(0.42, 0.34, 0.44), isElite ? 0xd9a73a : 0x6f7782, 0, 0.72, 0, low, { name: 'head' });
    addPart(group, new THREE.CylinderGeometry(0.06, 0.06, 0.56, 8), 0x2c3036, 0, 0.72, 0.38, low, { rx: Math.PI / 2, name: 'barrel' });
    addPart(group, new THREE.SphereGeometry(0.08, 6, 6), 0xff5252, 0, 0.92, 0.08, low, { name: 'sensor' });
  } else if (type === 'golem' || type === 'foreman_mech') {
    group.name = `model_${type}`;
    const bodyCol = type === 'foreman_mech' ? 0xc27b2e : 0x6f6860;
    const s = isElite ? 1.18 : 1.0;
    addPart(group, new THREE.BoxGeometry(0.76 * s, 0.72 * s, 0.52 * s), bodyCol, 0, 0.92 * s, 0, low, { name: 'torso' });
    addPart(group, new THREE.CylinderGeometry(0.22 * s, 0.26 * s, 0.32 * s, 8), 0x4b4642, 0, 1.42 * s, 0, low, { name: 'head' });
    addPart(group, new THREE.BoxGeometry(0.24 * s, 0.58 * s, 0.24 * s), 0x56504b, -0.52 * s, 0.85 * s, 0, low, { name: 'arm_l' });
    addPart(group, new THREE.BoxGeometry(0.24 * s, 0.58 * s, 0.24 * s), 0x56504b, 0.52 * s, 0.85 * s, 0, low, { name: 'arm_r' });
    addPart(group, new THREE.CylinderGeometry(0.14 * s, 0.16 * s, 0.5 * s, 6), 0x3b3733, -0.2 * s, 0.25 * s, 0, low);
    addPart(group, new THREE.CylinderGeometry(0.14 * s, 0.16 * s, 0.5 * s, 6), 0x3b3733, 0.2 * s, 0.25 * s, 0, low);
  } else if (type === 'wraith' || type === 'cult_caster') {
    group.name = `model_${type}`;
    const robeCol = type === 'wraith' ? 0x5e7c8a : 0x5d2e66;
    const glowCol = type === 'wraith' ? 0x8be9fd : 0xc07aff;
    addPart(group, new THREE.ConeGeometry(0.38, 1.15, seg), robeCol, 0, 0.68, 0, low, { name: 'robe' });
    addPart(group, new THREE.SphereGeometry(0.22, seg, 8), isElite ? 0xffd166 : robeCol, 0, 1.38, 0, low, { name: 'hood' });
    addPart(group, new THREE.OctahedronGeometry(0.14, 0), glowCol, 0.34, 1.12, 0.22, low, { name: 'orb' });
  } else if (type === 'crawler' || type === 'hound' || type === 'swarm') {
    group.name = `model_${type}`;
    const bodyCol = type === 'hound' ? 0x7c4a32 : type === 'swarm' ? 0x5a7d3a : 0x6c4252;
    const s = type === 'swarm' ? 0.65 : isElite ? 1.2 : 1.0;
    addPart(group, new THREE.SphereGeometry(0.28 * s, seg, 8), bodyCol, 0, 0.34 * s, 0, low, { name: 'body' });
    addPart(group, new THREE.SphereGeometry(0.18 * s, 8, 6), bodyCol, 0, 0.42 * s, 0.28 * s, low, { name: 'head' });
    addPart(group, new THREE.ConeGeometry(0.06 * s, 0.22 * s, 5), 0xf0e0c0, -0.09 * s, 0.54 * s, 0.26 * s, low);
    addPart(group, new THREE.ConeGeometry(0.06 * s, 0.22 * s, 5), 0xf0e0c0, 0.09 * s, 0.54 * s, 0.26 * s, low);
  } else if (type === 'sporeweaver') {
    group.name = 'model_sporeweaver';
    addPart(group, new THREE.CylinderGeometry(0.18, 0.28, 0.85, 8), 0x4f6642, 0, 0.42, 0, low, { name: 'stem' });
    addPart(group, new THREE.SphereGeometry(0.46, seg, 8), isElite ? 0xd9a73a : 0x78b85a, 0, 1.0, 0, low, { name: 'cap' });
    addPart(group, new THREE.OctahedronGeometry(0.12, 0), 0xc9ff8a, -0.26, 1.12, 0.28, low);
    addPart(group, new THREE.OctahedronGeometry(0.12, 0), 0xc9ff8a, 0.26, 1.18, 0.22, low);
  } else if (type === 'target_dummy') {
    group.name = 'model_target_dummy';
    addPart(group, new THREE.CylinderGeometry(0.28, 0.32, 0.14, 8), 0x6b533e, 0, 0.07, 0, low);
    addPart(group, new THREE.CylinderGeometry(0.08, 0.08, 1.25, 6), 0x8d6e63, 0, 0.65, 0, low);
    addPart(group, new THREE.CylinderGeometry(0.26, 0.22, 0.58, 8), 0xd4a373, 0, 0.92, 0, low, { name: 'body' });
    addPart(group, new THREE.SphereGeometry(0.19, 8, 6), 0xe6ccb2, 0, 1.38, 0, low, { name: 'head' });
  } else {
    // Humanoids: zombie, skeleton_archer, cult_gunner, dread_knight, fallback
    group.name = isElite ? `model_elite_${type}` : `model_${type || 'enemy'}`;
    const bodyCol = isElite
      ? 0xd9a73a
      : type === 'skeleton_archer'
        ? 0xc8c0b4
        : type === 'cult_gunner'
          ? 0x6c2e48
          : type === 'dread_knight'
            ? 0x3b3545
            : 0x587a52;
    const headCol = type === 'skeleton_archer' ? 0xe8e2d5 : isElite ? 0xf0c954 : 0x76996e;
    const s = type === 'dread_knight' ? 1.16 : isElite ? 1.18 : 1.0;
    addPart(group, new THREE.CylinderGeometry(0.22 * s, 0.2 * s, 0.62 * s, 8), bodyCol, 0, 0.72 * s, 0, low, { name: 'torso' });
    addPart(group, new THREE.SphereGeometry(0.2 * s, seg, 8), headCol, 0, 1.22 * s, 0, low, { name: 'head' });
    addPart(group, new THREE.BoxGeometry(0.12 * s, 0.44 * s, 0.12 * s), bodyCol, -0.28 * s, 0.72 * s, 0, low, { name: 'arm_l' });
    addPart(group, new THREE.BoxGeometry(0.12 * s, 0.44 * s, 0.12 * s), bodyCol, 0.28 * s, 0.72 * s, 0, low, { name: 'arm_r' });
    addPart(group, new THREE.CylinderGeometry(0.08 * s, 0.08 * s, 0.44 * s, 6), 0x3a3232, -0.1 * s, 0.22 * s, 0, low);
    addPart(group, new THREE.CylinderGeometry(0.08 * s, 0.08 * s, 0.44 * s, 6), 0x3a3232, 0.1 * s, 0.22 * s, 0, low);
    if (isElite || type === 'dread_knight') {
      addPart(group, new THREE.TorusGeometry(0.26 * s, 0.035, 5, 10), 0xffd166, 0, 1.52 * s, 0, low, { rx: Math.PI / 2, name: 'halo' });
    }
  }

  group.userData = {
    type,
    isBoss,
    isElite,
    isDrone: type === 'drone',
    isFloat: type === 'wraith' || type === 'tomb_lich' || type === 'cult_caster',
    coreExposed: Boolean(item.coreExposed),
  };
  return group;
}

/** Update idle/walk bobbing, rotor spin, and boss exposed-core tint. */
export function updateEnemyModel(group, item = {}, time = 0) {
  if (!group) return;
  const phase = (Number(item.x) || 0) * 0.13 + (Number(item.y) || 0) * 0.17;
  const bob = group.userData?.isDrone || group.userData?.isFloat
    ? Math.sin(time * 4.5 + phase) * 0.1
    : Math.abs(Math.sin(time * 4 + phase)) * 0.05;
  group.position.y = bob;

  const rotor = group.getObjectByName?.('rotor');
  if (rotor) rotor.rotation.y = time * 14;

  const halo = group.getObjectByName?.('halo');
  if (halo) halo.rotation.z = time * 2;

  if (group.userData?.isBoss) {
    const exposed = Boolean(item.coreExposed);
    if (group.userData.coreExposed !== exposed) {
      group.userData.coreExposed = exposed;
      const core = group.getObjectByName?.('boss_core');
      if (core?.material?.color?.setHex) {
        core.material.color.setHex(exposed ? 0xff5c77 : 0x3a1c18);
      }
    }
  }
}

/** Dispose all geometries & materials belonging to an enemy model group. */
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

function addBlobShadow(group, radius = 0.42) {
  const geo = new THREE.CircleGeometry(radius, 12);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({ color: 0x09080c, transparent: true, opacity: 0.42, depthWrite: false });
  const sh = new THREE.Mesh(geo, mat);
  sh.position.y = 0.02;
  sh.name = 'blob_shadow';
  group.add(sh);
}

/** Manages live 3D enemy/boss models synced from RaidScene snapshots. */
export class ThreeEnemyModelLayer {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'enemy-models-3d';
    this.models = new Map();
    this.hits = new Map();
    this.dying = [];
    this.disposed = false;
  }

  /** Trigger a brief white hit flash and backward knockback tilt on an enemy model. */
  triggerHit(id) {
    if (this.disposed || id == null) return;
    this.hits.set(String(id), 1.0);
  }

  sync(enemies = [], { quality = 'standard', time = 0, dt = 0.016 } = {}) {
    if (this.disposed) return;
    if (quality === 'low') {
      this.clear();
      return;
    }
    const seen = new Set();
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e) continue;
      const key = String(e.id ?? i);
      seen.add(key);
      let model = this.models.get(key);
      if (!model) {
        model = buildEnemyModel(e, { quality });
        addBlobShadow(model, e.isBoss ? 0.95 : e.isElite ? 0.56 : 0.42);
        this.group.add(model);
        this.models.set(key, model);
      }
      const pos = worldToXZ(e.x, e.y, 0);
      model.position.x = pos.x;
      model.position.z = pos.z;
      updateEnemyModel(model, e, time);

      // Hit flash & knockback tilt decay
      let hit = this.hits.get(key) || 0;
      if (hit > 0) {
        hit = Math.max(0, hit - dt * 6.5);
        if (hit <= 0) this.hits.delete(key);
        else this.hits.set(key, hit);
        model.rotation.x = -hit * 0.28;
        for (const ch of model.children) {
          if (ch.name === 'blob_shadow' || !ch.material?.emissive?.setHex) continue;
          ch.material.emissive.setHex(hit > 0.35 ? 0x666666 : 0x000000);
        }
      } else {
        model.rotation.x = 0;
      }
    }
    for (const [k, model] of this.models.entries()) {
      if (!seen.has(k)) {
        this.models.delete(k);
        this.hits.delete(k);
        // Move to dying list for a short collapse/sink animation.
        this.dying.push({ model, life: 0.35, maxLife: 0.35 });
      }
    }
    // Advance dying models
    for (let i = this.dying.length - 1; i >= 0; i--) {
      const d = this.dying[i];
      d.life -= dt;
      if (d.life <= 0) {
        this.group.remove(d.model);
        disposeEnemyModel(d.model);
        this.dying.splice(i, 1);
        continue;
      }
      const p = 1 - d.life / d.maxLife;
      d.model.rotation.x = p * (Math.PI / 2);
      d.model.position.y = -p * 0.35;
      const s = Math.max(0.1, 1 - p * 0.6);
      d.model.scale.setScalar(s);
    }
  }

  clear() {
    for (const model of this.models.values()) {
      this.group.remove(model);
      disposeEnemyModel(model);
    }
    for (const d of this.dying) {
      this.group.remove(d.model);
      disposeEnemyModel(d.model);
    }
    this.models.clear();
    this.hits.clear();
    this.dying = [];
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.clear();
  }
}

/**
 * Build a low-poly 3D teammate character rig holding a simple weapon silhouette.
 */
export function buildRemotePlayerModel({ quality = 'standard' } = {}) {
  const low = quality === 'low';
  const group = new THREE.Group();
  group.name = 'model_remote_player';
  // Suit torso & shoulders
  addPart(group, new THREE.CylinderGeometry(0.22, 0.2, 0.62, low ? 6 : 8), 0x3b8ea5, 0, 0.72, 0, low, { name: 'torso' });
  // Helmet & glowing visor
  addPart(group, new THREE.SphereGeometry(0.2, low ? 6 : 10, 8), 0x4db8cc, 0, 1.24, 0, low, { name: 'head' });
  addPart(group, new THREE.BoxGeometry(0.26, 0.09, 0.08), 0x9cf6ff, 0, 1.26, 0.16, low, { name: 'visor' });
  // Arms & legs
  addPart(group, new THREE.BoxGeometry(0.11, 0.42, 0.11), 0x2c6e80, -0.27, 0.72, 0, low, { name: 'arm_l' });
  addPart(group, new THREE.BoxGeometry(0.11, 0.42, 0.11), 0x2c6e80, 0.27, 0.76, 0.08, low, { name: 'arm_r', rx: -0.5 });
  addPart(group, new THREE.CylinderGeometry(0.08, 0.08, 0.44, 6), 0x243440, -0.1, 0.22, 0, low);
  addPart(group, new THREE.CylinderGeometry(0.08, 0.08, 0.44, 6), 0x243440, 0.1, 0.22, 0, low);
  // Held weapon bar
  addPart(group, new THREE.BoxGeometry(0.07, 0.09, 0.46), 0x2c3036, 0.28, 0.84, 0.3, low, { name: 'weapon' });
  return group;
}

/** Manages live 3D teammate models synced from RaidScene snapshots. */
export class ThreeRemotePlayerLayer {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'remote-models-3d';
    this.models = new Map();
    this.disposed = false;
  }

  sync(players = [], { quality = 'standard', time = 0 } = {}) {
    if (this.disposed) return;
    if (quality === 'low') {
      this.clear();
      return;
    }
    const seen = new Set();
    for (let i = 0; i < players.length; i++) {
      const rp = players[i];
      if (!rp) continue;
      const key = String(rp.id ?? i);
      seen.add(key);
      let model = this.models.get(key);
      if (!model) {
        model = buildRemotePlayerModel({ quality });
        model.name = `remote3d:${key}`;
        this.group.add(model);
        this.models.set(key, model);
      }
      const pos = worldToXZ(rp.x, rp.y, 0);
      model.position.x = pos.x;
      model.position.z = pos.z;
      model.position.y = Math.abs(Math.sin(time * 3.5 + i)) * 0.03;
      if (typeof rp.aim === 'number') {
        model.rotation.y = Math.PI / 2 - rp.aim;
      }
    }
    for (const [k, model] of this.models.entries()) {
      if (!seen.has(k)) {
        this.group.remove(model);
        disposeEnemyModel(model);
        this.models.delete(k);
      }
    }
  }

  clear() {
    for (const model of this.models.values()) {
      this.group.remove(model);
      disposeEnemyModel(model);
    }
    this.models.clear();
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.clear();
  }
}

