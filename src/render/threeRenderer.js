// 3D Phase Step F — Integrated Three.js first-person renderer uniting Steps B–E:
//   - Step B: instanced floors/walls/ceilings + biome palettes (`threeWorld.js`)
//   - Step C: pointer-lock first-person controls + low-poly 3D weapon viewmodels
//   - Step D: billboarded entity sprites, pooled projectiles/particles, boss telegraphs
//   - Step E: pooled dynamic lights (max 6 standard / 0 low), modifier fog, perf monitor
// Default quality is always `standard`; `low` is manually toggled in Settings.

import * as THREE from 'three';
import { DEFAULT_QUALITY, createQualityConfig, worldToXZ } from './renderer.js';
import {
  resolveBiomeColors,
  buildWorldInstances,
  computeFogRange,
  getCeilingHeightForBiome,
  buildElevationMap,
} from './threeWorld.js';
import { FirstPersonControls } from './firstPersonControls.js';
import { buildWeaponViewmodel, updateViewmodelAnim, disposeViewmodel } from './viewmodels.js';
import { ThreeEntityLayer } from './threeEntities.js';
import { updateTelegraphs, disposeTelegraphs } from './threeTelegraphs.js';
import { ThreeLightingRig, computeEnvironmentFog } from './threeLighting.js';
import { createPerfMonitor } from './threePerf.js';
import {
  createTileTexture,
  createTileBumpMap,
  createTileRoughnessMap,
  createEntityTextureFactory,
} from './threeTextures.js';
import { ThreeOverlay } from './threeOverlay.js';
import { populateBiomePropMeshes, ThreePropLayer } from './threeProps.js';
import { ThreeEnemyModelLayer, ThreeRemotePlayerLayer } from './threeModels.js';

export class ThreeRaidRenderer {
  constructor(opts = {}) {
    this.id = 'three';
    this.container = opts.container || null;
    this.quality = createQualityConfig(opts.quality || DEFAULT_QUALITY);
    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.worldGroup = null;
    this.telegraphGroup = null;
    this.controls = new FirstPersonControls({
      quality: this.quality.mode,
      headBob: this.quality.headBob,
    });
    this.entities = new ThreeEntityLayer({ textureFactory: createEntityTextureFactory() });
    this.enemyModels = new ThreeEnemyModelLayer();
    this.remoteModels = new ThreeRemotePlayerLayer();
    this.props = new ThreePropLayer();
    this.lightingRig = null;
    this.viewmodel = null;
    this.viewmodelType = null;
    this.perf = createPerfMonitor();
    this.headlamp = null;
    this.hemiLight = null;
    this.biome = null;
    this.colors = resolveBiomeColors(null);
    this.instanceCounts = { floors: 0, walls: 0, ceilings: 0 };
    this.ready = false;
    this.disposed = false;
    this._disposables = [];
    this._lastTime = 0;
  }

  init() {
    if (this.ready) return;
    this.scene = new THREE.Scene();
    this.worldGroup = new THREE.Group();
    this.biomePropsGroup = new THREE.Group();
    this.telegraphGroup = new THREE.Group();
    this.scene.add(
      this.worldGroup,
      this.biomePropsGroup,
      this.telegraphGroup,
      this.entities.group,
      this.enemyModels.group,
      this.remoteModels.group,
      this.props.group,
    );

    const width = this.container?.clientWidth || 1280;
    const height = this.container?.clientHeight || 720;
    this.camera = new THREE.PerspectiveCamera(
      this.controls.fov,
      width / Math.max(1, height),
      0.1,
      this.quality.drawDistanceTiles + 4,
    );
    this.camera.position.set(1, 1.35, 1);
    this.scene.add(this.camera);

    this.lightingRig = new ThreeLightingRig(this.scene, { quality: this.quality.mode });

    if (typeof document !== 'undefined' && this.container) {
      try {
        this.renderer = new THREE.WebGLRenderer({
          antialias: this.quality.mode !== 'low',
          powerPreference: 'default',
          // Prefer hardware; browsers still fall back to SwiftShader when needed.
          failIfMajorPerformanceCaveat: false,
        });
      } catch (err) {
        this.ready = false;
        throw err;
      }
      if (!this.renderer?.getContext?.()) {
        this.renderer?.dispose?.();
        this.renderer = null;
        this.ready = false;
        throw new Error('WebGL context unavailable');
      }
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.quality.pixelRatioCap));
      this.renderer.setSize(width, height);
      this.renderer.shadowMap.enabled = false;
      this.renderer.toneMapping = this.quality.mode === 'low' ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.15;
      this.renderer.domElement.className = 'three-canvas';
      this.container.appendChild(this.renderer.domElement);
    }

    this._applyLighting();
    this.overlay = new ThreeOverlay(this.container);
    this.ready = true;
    this.disposed = false;
  }

  _applyLighting() {
    if (!this.scene) return;
    if (this.ambientLight) {
      this.scene.remove(this.ambientLight);
      this.ambientLight = null;
    }
    if (this.hemiLight) {
      this.scene.remove(this.hemiLight);
      this.hemiLight = null;
    }
    if (this.headlamp) {
      this.scene.remove(this.headlamp);
      this.headlamp = null;
    }
    if (this.quality.mode === 'standard') {
      // Bright enough for school-laptop SwiftShader / software WebGL — avoid pitch-black ceilings.
      this.ambientLight = new THREE.AmbientLight(0xa8a4b4, 0.85);
      this.hemiLight = new THREE.HemisphereLight(0xe8e4f0, 0x6a6678, 1.15);
      this.headlamp = new THREE.PointLight(0xfff1d6, 3.2, 22, 1.35);
      this.headlamp.position.copy(this.camera.position);
      this.scene.add(this.ambientLight, this.hemiLight, this.headlamp);
    } else {
      // Low quality: unlit materials still need a bit of ambient so fog doesn't crush contrast.
      this.ambientLight = new THREE.AmbientLight(0x9a96a6, 0.7);
      this.scene.add(this.ambientLight);
    }
    this.lightingRig?.update?.({
      cameraPos: this.camera?.position,
      sources: [],
      quality: this.quality.mode,
      time: this._lastTime,
    });
  }

  _clearWorld() {
    if (!this.worldGroup) return;
    while (this.worldGroup.children.length) {
      this.worldGroup.remove(this.worldGroup.children[0]);
    }
    if (this.biomePropsGroup) {
      while (this.biomePropsGroup.children.length) {
        this.biomePropsGroup.remove(this.biomePropsGroup.children[0]);
      }
    }
    for (const d of this._disposables) {
      try { d.dispose(); } catch (_) { /* ignore */ }
    }
    this._disposables = [];
    this.instanceCounts = { floors: 0, walls: 0, ceilings: 0 };
  }

  _makeMaterial(hex, { doubleSide = false, unlit = false, map = null, bumpMap = null, roughnessMap = null, bumpScale = 0.04, roughness = 0.85, metalness = 0.08 } = {}) {
    const color = new THREE.Color(map ? '#ffffff' : hex);
    const side = doubleSide ? THREE.DoubleSide : THREE.FrontSide;
    const isLow = this.quality.mode === 'low';
    const params = map ? { color, side, map } : { color, side };
    let mat;
    if (unlit || isLow) {
      mat = new THREE.MeshBasicMaterial(params);
    } else {
      mat = new THREE.MeshStandardMaterial({
        ...params,
        roughness,
        metalness,
        ...(bumpMap ? { bumpMap, bumpScale } : {}),
        ...(roughnessMap ? { roughnessMap } : {}),
      });
    }
    this._disposables.push(mat);
    if (map) this._disposables.push(map);
    if (bumpMap) this._disposables.push(bumpMap);
    if (roughnessMap) this._disposables.push(roughnessMap);
    return mat;
  }

  buildWorld(level, biome) {
    if (!this.scene || !this.worldGroup) this.init();
    this._clearWorld();
    this.biome = biome || null;
    this.colors = resolveBiomeColors(biome);

    const bg = new THREE.Color(this.colors.bg);
    this.scene.background = bg;
    const { near, far } = computeFogRange(this.quality, 1);
    this.scene.fog = new THREE.Fog(bg, near, far);

    const { floors, walls, ceilings } = buildWorldInstances(level);
    const dummy = new THREE.Object3D();
    const isHigh = this.quality.mode !== 'low';

    if (floors.length) {
      const geo = new THREE.PlaneGeometry(1, 1);
      geo.rotateX(-Math.PI / 2);
      const map = createTileTexture('floor', this.colors);
      const bumpMap = isHigh ? createTileBumpMap('floor') : null;
      const roughnessMap = isHigh ? createTileRoughnessMap('floor') : null;
      const mesh = new THREE.InstancedMesh(
        geo,
        this._makeMaterial(this.colors.floor, { map, bumpMap, roughnessMap, bumpScale: 0.035, roughness: 0.78, metalness: 0.06 }),
        floors.length,
      );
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

    const ceilH = getCeilingHeightForBiome(biome);
    this.ceilingHeight = ceilH;
    this.elevationMap = buildElevationMap(level);

    if (walls.length) {
      const geo = new THREE.BoxGeometry(1, ceilH, 1);
      const map = createTileTexture('wall', this.colors);
      const bumpMap = isHigh ? createTileBumpMap('wall') : null;
      const roughnessMap = isHigh ? createTileRoughnessMap('wall') : null;
      const mesh = new THREE.InstancedMesh(
        geo,
        this._makeMaterial(this.colors.wall, { map, bumpMap, roughnessMap, bumpScale: 0.055, roughness: 0.88, metalness: 0.05 }),
        walls.length,
      );
      for (let i = 0; i < walls.length; i++) {
        dummy.position.set(walls[i].x, ceilH / 2, walls[i].z);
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
      const map = createTileTexture('ceiling', this.colors);
      // Unlit + double-sided so downward-facing ceilings never go pitch black.
      const mesh = new THREE.InstancedMesh(
        geo,
        this._makeMaterial(this.colors.ceiling, { doubleSide: true, unlit: true, map }),
        ceilings.length,
      );
      for (let i = 0; i < ceilings.length; i++) {
        dummy.position.set(ceilings[i].x, ceilH, ceilings[i].z);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      this.worldGroup.add(mesh);
      this._disposables.push(geo);
    }

    const propDisposables = populateBiomePropMeshes(this.biomePropsGroup, level, biome, this.quality.mode);
    this._disposables.push(...propDisposables);

    // Ambient floating dust / spores / embers (High quality only).
    if (this.quality.mode !== 'low' && this.biomePropsGroup) {
      const count = 220;
      const positions = new Float32Array(count * 3);
      const maxW = Math.max(8, level?.w || 40);
      const maxH = Math.max(8, level?.h || 40);
      for (let i = 0; i < count; i++) {
        positions[i * 3] = Math.random() * maxW;
        positions[i * 3 + 1] = 0.2 + Math.random() * (ceilH - 0.35);
        positions[i * 3 + 2] = Math.random() * maxH;
      }
      const pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const bId = biome?.id || 'mines';
      const pCol = bId === 'roots' ? 0x7ef092 : bId === 'tombs' ? 0xc8c0e8 : 0xffbe63;
      const pMat = new THREE.PointsMaterial({ color: pCol, size: 0.08, transparent: true, opacity: 0.65, depthWrite: false });
      this._ambientDust = new THREE.Points(pGeo, pMat);
      this._ambientDust.name = 'ambient_dust';
      this.biomePropsGroup.add(this._ambientDust);
      this._disposables.push(pGeo, pMat);
    } else {
      this._ambientDust = null;
    }

    this.instanceCounts = {
      floors: floors.length,
      walls: walls.length,
      ceilings: ceilings.length,
    };
  }

  /** Equip/replace the low-poly 3D first-person weapon viewmodel attached to the camera. */
  setWeaponViewmodel(itemType = 'gun', opts = {}) {
    if (!this.camera) return null;
    if (this.viewmodel) {
      this.camera.remove(this.viewmodel);
      disposeViewmodel(this.viewmodel);
      this.viewmodel = null;
    }
    this.viewmodelType = itemType;
    this.viewmodel = buildWeaponViewmodel(itemType, {
      ...opts,
      quality: this.quality.mode,
    });
    this.camera.add(this.viewmodel);
    return this.viewmodel;
  }

  /** Sync billboarded entities, projectiles, boss telegraphs, pooled lights, and modifier fog. */
  syncEntities(snapshot = {}, opts = {}) {
    if (!this.ready) return;
    const dt = opts.dt ?? 0.016;
    const time = opts.time ?? this._lastTime;
    this._lastTime = time;

    const isStandard = this.quality.mode !== 'low';
    const spriteSnap = isStandard
      ? { ...snapshot, enemies: [], remotePlayers: [], doors: [], props: [] }
      : snapshot;
    this.entities.syncEntities(spriteSnap, { quality: this.quality.mode });
    this.enemyModels?.sync?.(snapshot.enemies || [], { quality: this.quality.mode, time, dt });
    this.remoteModels?.sync?.(snapshot.remotePlayers || [], { quality: this.quality.mode, time });
    this.props?.sync?.(snapshot.doors || [], snapshot.props || [], time, snapshot.obstacles || []);
    if (dt > 0) this.entities.update(dt);

    if (this.telegraphGroup && Array.isArray(snapshot.telegraphs)) {
      updateTelegraphs(this.telegraphGroup, snapshot.telegraphs, time);
    }

    if (Array.isArray(snapshot.lights) && this.lightingRig) {
      this.lightingRig.update({
        cameraPos: this.camera?.position,
        sources: snapshot.lights,
        quality: this.quality.mode,
        time,
      });
    }

    if (this.scene?.fog && (opts.mods || opts.inMiasma != null)) {
      const env = computeEnvironmentFog({
        biome: this.biome,
        quality: this.quality.mode,
        mods: opts.mods,
        inMiasma: !!opts.inMiasma,
      });
      this.scene.fog.color.set(env.color);
      this.scene.fog.near = env.near;
      this.scene.fog.far = env.far;
      if (this.scene.background && typeof this.scene.background.set === 'function') {
        this.scene.background.set(env.color);
      }
    }
    if (this.overlay) {
      this._lastEnemies = snapshot.enemies || [];
      this.overlay.update(dt, this.camera, this._lastEnemies);
    }
  }

  spawnFx(kind, x, y, opts = {}) {
    if (kind === 'enemyHit' && opts.id != null) {
      this.enemyModels?.triggerHit?.(opts.id);
      return;
    }
    if (kind === 'damage') {
      this.overlay?.spawnDamageNumber?.(x, y, opts.text ?? '', opts.color ?? '#ffffff', Boolean(opts.crit));
      return;
    }
    if (kind === 'tracer' && opts.toX != null && opts.toY != null) {
      const fromPos = worldToXZ(x, y, opts.elevation ?? 0.9);
      const toPos = worldToXZ(opts.toX, opts.toY, opts.elevation ?? 0.9);
      this.entities.spawnTracer(fromPos, toPos, {
        color: opts.color ?? 0xffe066,
        life: opts.life ?? (this.quality.mode === 'low' ? 0.06 : 0.09),
      });
      return;
    }
    if (kind === 'particles' || kind === 'spark' || kind === 'blood' || kind === 'explosion') {
      const pos = worldToXZ(x, y, opts.elevation ?? 0.8);
      this.entities.spawnParticles(pos, {
        count: opts.count ?? (kind === 'explosion' ? 16 : 6),
        color: opts.color ?? (kind === 'blood' ? 0x8c1f2e : 0xffaa44),
        life: opts.life ?? 0.35,
      });
    }
  }

  updateCamera(state = {}) {
    if (!this.camera) return;
    if (typeof state.dtMs === 'number') this.perf.recordFrame(state.dtMs);
    if (typeof state.x === 'number' && typeof state.y === 'number') {
      const pos = worldToXZ(state.x, state.y, state.eyeHeight ?? 1.35);
      this.camera.position.set(pos.x, pos.y, pos.z);
    }
    const yaw = typeof state.yaw === 'number' ? state.yaw : this.controls.yaw;
    const pitch = typeof state.pitch === 'number' ? state.pitch : this.controls.pitch;
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = yaw;
    this.camera.rotation.x = pitch;
    this.camera.rotation.z = typeof state.roll === 'number' ? state.roll : 0;

    // Sprint FOV kick (smooth lerp)
    const baseFov = this.controls.fov || 72;
    const targetFov = baseFov + (state.sprinting ? 8 : 0);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * 0.14;
      this.camera.updateProjectionMatrix();
    }

    if (this._ambientDust) {
      this._ambientDust.position.y = Math.sin(this._lastTime * 0.6) * 0.18;
    }

    if (this.viewmodel) {
      updateViewmodelAnim(this.viewmodel, {
        recoil: state.recoil ?? 0,
        reloadT: state.reloadT ?? 0,
        bobX: state.bobX ?? 0,
        bobY: state.bobY ?? 0,
        dt: state.dt ?? 0.016,
      });
    }

    if (this.headlamp) this.headlamp.position.copy(this.camera.position);
    if (this.renderer && this.scene) this.renderer.render(this.scene, this.camera);
  }

  setQuality(mode) {
    this.quality = createQualityConfig(mode);
    this.controls.headBob = this.quality.headBob;
    this.controls.quality = this.quality.mode;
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
    this.controls?.releasePointerLock?.();
    this.controls?.detach?.();
    if (this.viewmodel) {
      this.camera?.remove(this.viewmodel);
      disposeViewmodel(this.viewmodel);
      this.viewmodel = null;
    }
    if (this.telegraphGroup) {
      disposeTelegraphs(this.telegraphGroup);
      this.telegraphGroup = null;
    }
    this.entities?.dispose?.();
    this.enemyModels?.dispose?.();
    this.remoteModels?.dispose?.();
    this.props?.dispose?.();
    this.lightingRig?.dispose?.();
    this.lightingRig = null;
    this.overlay?.dispose?.();
    this.overlay = null;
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
