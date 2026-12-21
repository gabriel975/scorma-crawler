// 3D Phase Step B — Three.js core & instanced world renderer implementing the Step A Renderer contract.
// Supports Standard (hemisphere + headlamp point light) and Low-quality 3D mode (unlit basic materials,
// pixelRatioCap <= 1.0, shorter fog/draw distance). Flat single-height rooms (verticality comes in Phase 5).

import * as THREE from 'three';
import { DEFAULT_QUALITY, createQualityConfig, worldToXZ } from './renderer.js';
import {
  WALL_HEIGHT,
  CEILING_HEIGHT,
  resolveBiomeColors,
  buildWorldInstances,
  computeFogRange,
} from './threeWorld.js';

export class ThreeRaidRenderer {
  constructor(opts = {}) {
    this.id = 'three';
    this.container = opts.container || null;
    this.quality = createQualityConfig(opts.quality || DEFAULT_QUALITY);
    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.worldGroup = null;
    this.headlamp = null;
    this.hemiLight = null;
    this.colors = resolveBiomeColors(null);
    this.instanceCounts = { floors: 0, walls: 0, ceilings: 0 };
    this.ready = false;
    this.disposed = false;
    this._disposables = [];
  }

  init() {
    if (this.ready) return;
    this.scene = new THREE.Scene();
    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);

    const width = this.container?.clientWidth || 1280;
    const height = this.container?.clientHeight || 720;
    this.camera = new THREE.PerspectiveCamera(75, width / Math.max(1, height), 0.1, this.quality.drawDistanceTiles + 4);
    this.camera.position.set(1, 1.35, 1);

    if (typeof document !== 'undefined' && this.container) {
      this.renderer = new THREE.WebGLRenderer({ antialias: this.quality.mode !== 'low', powerPreference: 'default' });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.quality.pixelRatioCap));
      this.renderer.setSize(width, height);
      this.renderer.shadowMap.enabled = false;
      this.renderer.domElement.className = 'three-canvas';
      this.container.appendChild(this.renderer.domElement);
    }

    this._applyLighting();
    this.ready = true;
    this.disposed = false;
  }

  _applyLighting() {
    if (!this.scene) return;
    if (this.hemiLight) {
      this.scene.remove(this.hemiLight);
      this.hemiLight = null;
    }
    if (this.headlamp) {
      this.scene.remove(this.headlamp);
      this.headlamp = null;
    }
    if (this.quality.mode === 'standard') {
      this.hemiLight = new THREE.HemisphereLight(0xdcd6e8, 0x1a1820, 0.85);
      this.headlamp = new THREE.PointLight(0xfff1d6, 2.2, 16, 1.6);
      this.headlamp.position.copy(this.camera.position);
      this.scene.add(this.hemiLight, this.headlamp);
    }
  }

  _clearWorld() {
    if (!this.worldGroup) return;
    while (this.worldGroup.children.length) {
      this.worldGroup.remove(this.worldGroup.children[0]);
    }
    for (const d of this._disposables) {
      try { d.dispose(); } catch (_) { /* ignore */ }
    }
    this._disposables = [];
    this.instanceCounts = { floors: 0, walls: 0, ceilings: 0 };
  }

  _makeMaterial(hex) {
    const color = new THREE.Color(hex);
    const mat = this.quality.mode === 'low'
      ? new THREE.MeshBasicMaterial({ color })
      : new THREE.MeshLambertMaterial({ color });
    this._disposables.push(mat);
    return mat;
  }

  buildWorld(level, biome) {
    if (!this.scene || !this.worldGroup) this.init();
    this._clearWorld();
    this.colors = resolveBiomeColors(biome);

    const bg = new THREE.Color(this.colors.bg);
    this.scene.background = bg;
    const { near, far } = computeFogRange(this.quality, 1);
    this.scene.fog = new THREE.Fog(bg, near, far);

    const { floors, walls, ceilings } = buildWorldInstances(level);
    const dummy = new THREE.Object3D();

    if (floors.length) {
      const geo = new THREE.PlaneGeometry(1, 1);
      geo.rotateX(-Math.PI / 2);
      const mesh = new THREE.InstancedMesh(geo, this._makeMaterial(this.colors.floor), floors.length);
      for (let i = 0; i < floors.length; i++) {
        dummy.position.set(floors[i].x, 0, floors[i].z);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      this.worldGroup.add(mesh);
      this._disposables.push(geo);
    }

    if (walls.length) {
      const geo = new THREE.BoxGeometry(1, WALL_HEIGHT, 1);
      const mesh = new THREE.InstancedMesh(geo, this._makeMaterial(this.colors.wall), walls.length);
      for (let i = 0; i < walls.length; i++) {
        dummy.position.set(walls[i].x, WALL_HEIGHT / 2, walls[i].z);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      this.worldGroup.add(mesh);
      this._disposables.push(geo);
    }

    if (ceilings.length) {
      const geo = new THREE.PlaneGeometry(1, 1);
      geo.rotateX(Math.PI / 2);
      const mesh = new THREE.InstancedMesh(geo, this._makeMaterial(this.colors.ceiling), ceilings.length);
      for (let i = 0; i < ceilings.length; i++) {
        dummy.position.set(ceilings[i].x, CEILING_HEIGHT, ceilings[i].z);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      this.worldGroup.add(mesh);
      this._disposables.push(geo);
    }

    this.instanceCounts = {
      floors: floors.length,
      walls: walls.length,
      ceilings: ceilings.length,
    };
  }

  syncEntities() {
    // Populated in Step D (billboarded enemies, elites, bosses, pickups, projectiles).
  }

  spawnFx() {
    // Populated in Step D (3D hit particles, muzzle flashes, boss telegraph decals).
  }

  updateCamera(state = {}) {
    if (!this.camera) return;
    if (typeof state.x === 'number' && typeof state.y === 'number') {
      const pos = worldToXZ(state.x, state.y, state.eyeHeight ?? 1.35);
      this.camera.position.set(pos.x, pos.y, pos.z);
    }
    if (typeof state.yaw === 'number') {
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = state.yaw;
      if (typeof state.pitch === 'number') this.camera.rotation.x = state.pitch;
    }
    if (this.headlamp) this.headlamp.position.copy(this.camera.position);
    if (this.renderer && this.scene) this.renderer.render(this.scene, this.camera);
  }

  setQuality(mode) {
    this.quality = createQualityConfig(mode);
    if (this.camera) {
      this.camera.far = this.quality.drawDistanceTiles + 4;
      this.camera.updateProjectionMatrix();
    }
    if (this.renderer) {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.quality.pixelRatioCap));
    }
    if (this.scene?.fog) {
      const { near, far } = computeFogRange(this.quality, 1);
      this.scene.fog.near = near;
      this.scene.fog.far = far;
    }
    this._applyLighting();
    return this.quality;
  }

  resize(width, height) {
    if (!this.camera || !this.renderer) return;
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  dispose() {
    this._clearWorld();
    if (this.renderer) {
      this.renderer.domElement?.remove?.();
      this.renderer.dispose();
      this.renderer = null;
    }
    this.scene = null;
    this.camera = null;
    this.worldGroup = null;
    this.headlamp = null;
    this.hemiLight = null;
    this.ready = false;
    this.disposed = true;
  }
}
