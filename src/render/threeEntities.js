// 3D Phase Step D — Billboarded Entities, Projectiles & 3D Hit Particles.
// Uses THREE.Sprite (Y-axis billboards) with NearestFilter for crisp pixel art
// and lightweight pooled meshes for projectiles and particles.

import * as THREE from 'three';
import { worldToXZ } from './renderer.js';

const DEFAULT_COLORS = Object.freeze({
  enemy: 0xd94848,
  elite: 0xffd166,
  boss: 0xb52b4f,
  bossCore: 0xff5c77,
  player: 0x56cfe1,
  pickup: 0x80ed99,
  door: 0x8d6e63,
  prop: 0x9e9e9e,
  projectile: 0xffe066,
  particle: 0xffaa44,
});

/** Enforce crisp nearest-neighbor filtering on any Three.js texture. */
export function applyNearestFilter(texture) {
  if (!texture) return texture;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

function makeSpriteMaterial(color, opts = {}) {
  const params = {
    color,
    transparent: true,
    opacity: opts.opacity ?? 1,
    depthWrite: false,
  };
  if (opts.map) {
    params.map = applyNearestFilter(opts.map);
  }
  return new THREE.SpriteMaterial(params);
}

function resolveEntityColor(kind, item) {
  if (item?.color != null) return item.color;
  if (kind === 'enemies') {
    if (item?.isBoss || item?.boss) {
      return item?.coreExposed ? DEFAULT_COLORS.bossCore : DEFAULT_COLORS.boss;
    }
    if (item?.isElite || item?.elite) return DEFAULT_COLORS.elite;
    return DEFAULT_COLORS.enemy;
  }
  if (kind === 'remotePlayers') return DEFAULT_COLORS.player;
  if (kind === 'pickups') return DEFAULT_COLORS.pickup;
  if (kind === 'doors') return DEFAULT_COLORS.door;
  if (kind === 'props') return DEFAULT_COLORS.prop;
  return 0xffffff;
}

function resolveEntityScale(kind, item) {
  const base = Number(item?.scale) || 1;
  if (kind === 'enemies') {
    if (item?.isBoss || item?.boss) {
      return { x: 1.9 * base, y: 2.1 * base, z: 1 };
    }
    if (item?.isElite || item?.elite) {
      return { x: 1.25 * base, y: 1.35 * base, z: 1 };
    }
    return { x: 0.9 * base, y: 1.0 * base, z: 1 };
  }
  if (kind === 'remotePlayers') return { x: 0.85 * base, y: 1.1 * base, z: 1 };
  if (kind === 'pickups') return { x: 0.45 * base, y: 0.45 * base, z: 1 };
  if (kind === 'doors') return { x: 1.0 * base, y: 1.6 * base, z: 1 };
  if (kind === 'props') return { x: 0.7 * base, y: 0.7 * base, z: 1 };
  return { x: base, y: base, z: 1 };
}

function resolveElevation(kind, item, scaleY) {
  if (item?.elevation != null) return Number(item.elevation) || 0;
  if (kind === 'pickups') return 0.35;
  return scaleY * 0.5;
}

export class ThreeEntityLayer {
  constructor(opts = {}) {
    this.group = new THREE.Group();
    this.group.name = 'entity-layer';

    /** @type {Map<string, { sprite: THREE.Sprite, halo?: THREE.Sprite, kind: string }>} */
    this.entities = new Map();
    /** @type {Map<string, THREE.Mesh>} */
    this.projectiles = new Map();
    /** @type {Array<{ mesh: THREE.Mesh, vx: number, vy: number, vz: number, life: number, maxLife: number, gravity: number }>} */
    this.particles = [];

    this._projectileGeo = new THREE.SphereGeometry(0.14, 6, 6);
    this._projectileMatCache = new Map();
    this._particleGeo = new THREE.BoxGeometry(0.08, 0.08, 0.08);
    this._particlePool = [];
    this._textures = new Set();
    this.textureFactory = opts.textureFactory || null;
    this.disposed = false;
  }

  _getProjectileMaterial(color) {
    const key = Number(color) || DEFAULT_COLORS.projectile;
    let mat = this._projectileMatCache.get(key);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({ color: key });
      this._projectileMatCache.set(key, mat);
    }
    return mat;
  }

  _getOrCreateEntity(key, kind, item) {
    let entry = this.entities.get(key);
    if (!entry) {
      const map = this.textureFactory ? this.textureFactory(kind, item) : item?.texture || null;
      if (map) this._textures.add(map);
      const color = resolveEntityColor(kind, item);
      const mat = makeSpriteMaterial(color, { map, opacity: item?.opacity ?? 1 });
      const sprite = new THREE.Sprite(mat);
      sprite.name = `${kind}:${item?.id ?? key}`;
      sprite.userData = { id: item?.id ?? key, kind };
      this.group.add(sprite);
      entry = { sprite, kind };
      this.entities.set(key, entry);
    }
    return entry;
  }

  _updateEntityEntry(entry, kind, item) {
    const { sprite } = entry;
    const scale = resolveEntityScale(kind, item);
    sprite.scale.set(scale.x, scale.y, scale.z);

    const elev = resolveElevation(kind, item, scale.y);
    const pos = worldToXZ(item?.x, item?.y, elev);
    sprite.position.set(pos.x, pos.y, pos.z);

    const color = resolveEntityColor(kind, item);
    if (sprite.material?.color?.setHex) {
      sprite.material.color.setHex(color);
    }
    if (item?.opacity != null && sprite.material) {
      sprite.material.opacity = item.opacity;
    }

    const isElite = kind === 'enemies' && Boolean(item?.isElite || item?.elite);
    if (isElite && !entry.halo) {
      const haloMat = makeSpriteMaterial(DEFAULT_COLORS.elite, { opacity: 0.35 });
      const halo = new THREE.Sprite(haloMat);
      halo.name = `halo:${item?.id ?? sprite.userData.id}`;
      this.group.add(halo);
      entry.halo = halo;
    } else if (!isElite && entry.halo) {
      this.group.remove(entry.halo);
      entry.halo.material?.dispose();
      entry.halo = undefined;
    }

    if (entry.halo) {
      entry.halo.position.set(pos.x, pos.y, pos.z);
      entry.halo.scale.set(scale.x * 1.35, scale.y * 1.25, 1);
    }

    const isBoss = kind === 'enemies' && Boolean(item?.isBoss || item?.boss);
    const coreExposed = Boolean(item?.coreExposed);
    if (isBoss && this.textureFactory && sprite.userData.coreExposed !== coreExposed) {
      const nextMap = this.textureFactory(kind, item);
      if (nextMap && sprite.material && sprite.material.map !== nextMap) {
        this._textures.add(nextMap);
        sprite.material.map = applyNearestFilter(nextMap);
        sprite.material.needsUpdate = true;
      }
    }
    sprite.userData.isElite = isElite;
    sprite.userData.isBoss = isBoss;
    sprite.userData.coreExposed = coreExposed;
    if (kind === 'pickups') {
      const t = (typeof performance !== 'undefined' ? performance.now() : Date.now()) * 0.004;
      sprite.position.y = pos.y + Math.sin(t + pos.x * 2 + pos.z * 2) * 0.06;
    } else if (kind === 'props' && item?.kind === 'extract' && item?.color === 0x58c45e) {
      const t = (typeof performance !== 'undefined' ? performance.now() : Date.now()) * 0.005;
      const pulse = 1 + Math.sin(t) * 0.07;
      sprite.scale.set(scale.x * pulse, scale.y * pulse, scale.z);
    }
  }

  _removeEntity(key) {
    const entry = this.entities.get(key);
    if (!entry) return;
    this.group.remove(entry.sprite);
    entry.sprite.material?.dispose();
    if (entry.halo) {
      this.group.remove(entry.halo);
      entry.halo.material?.dispose();
    }
    this.entities.delete(key);
  }

  _syncCategory(kind, items, seenKeys) {
    if (!Array.isArray(items)) return;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (!item) continue;
      const id = item.id != null ? String(item.id) : `${i}`;
      const key = `${kind}:${id}`;
      seenKeys.add(key);
      const entry = this._getOrCreateEntity(key, kind, item);
      this._updateEntityEntry(entry, kind, item);
    }
  }

  _syncProjectiles(items) {
    const seen = new Set();
    if (Array.isArray(items)) {
      for (let i = 0; i < items.length; i++) {
        const p = items[i];
        if (!p) continue;
        const id = p.id != null ? String(p.id) : String(i);
        seen.add(id);
        let mesh = this.projectiles.get(id);
        const color = p.color ?? DEFAULT_COLORS.projectile;
        if (!mesh) {
          mesh = new THREE.Mesh(this._projectileGeo, this._getProjectileMaterial(color));
          mesh.name = `projectile:${id}`;
          mesh.userData = { id, kind: 'projectile' };
          this.group.add(mesh);
          this.projectiles.set(id, mesh);
        } else if (mesh.material !== this._getProjectileMaterial(color)) {
          mesh.material = this._getProjectileMaterial(color);
        }
        const pos = worldToXZ(p.x, p.y, p.elevation ?? 0.65);
        mesh.position.set(pos.x, pos.y, pos.z);
        const s = Number(p.scale) || 1;
        mesh.scale.set(s, s, s);
      }
    }

    for (const [id, mesh] of this.projectiles.entries()) {
      if (!seen.has(id)) {
        this.group.remove(mesh);
        this.projectiles.delete(id);
      }
    }
  }

  /**
   * Synchronize all world entities and projectiles from a simulation snapshot.
   */
  syncEntities(snapshot = {}, { quality } = {}) {
    if (this.disposed) return;
    const seenKeys = new Set();
    this._syncCategory('enemies', snapshot.enemies, seenKeys);
    this._syncCategory('remotePlayers', snapshot.remotePlayers || snapshot.players, seenKeys);
    this._syncCategory('pickups', snapshot.pickups, seenKeys);
    this._syncCategory('doors', snapshot.doors, seenKeys);
    this._syncCategory('props', snapshot.props, seenKeys);

    for (const key of Array.from(this.entities.keys())) {
      if (!seenKeys.has(key)) {
        this._removeEntity(key);
      }
    }

    this._syncProjectiles(snapshot.projectiles);
    this._lastQuality = quality?.mode || quality || 'standard';
  }

  /**
   * Spawn lightweight 3D hit particles at 2D simulation coordinates (x, y).
   */
  spawnParticles(x, y, opts = {}) {
    if (this.disposed) return;
    const count = Math.max(1, Math.min(32, Math.floor(opts.count ?? 6)));
    const color = opts.color ?? DEFAULT_COLORS.particle;
    const speed = Number(opts.speed) || 2.5;
    const life = Number(opts.life) || 0.45;
    const gravity = opts.gravity != null ? Number(opts.gravity) : 4.5;
    const basePos = worldToXZ(x, y, opts.elevation ?? 0.6);

    for (let i = 0; i < count; i++) {
      let mesh = this._particlePool.pop();
      if (!mesh) {
        const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 });
        mesh = new THREE.Mesh(this._particleGeo, mat);
        mesh.name = 'particle';
      } else {
        mesh.material.color.setHex(color);
        mesh.material.opacity = 1;
        mesh.visible = true;
      }
      const angle = (Math.PI * 2 * i) / count;
      mesh.position.set(basePos.x, basePos.y, basePos.z);
      mesh.scale.set(1, 1, 1);
      this.group.add(mesh);

      this.particles.push({
        mesh,
        vx: Math.cos(angle) * speed * (0.6 + ((i * 37) % 10) / 20),
        vy: speed * 0.6 + ((i * 17) % 10) / 10,
        vz: Math.sin(angle) * speed * (0.6 + ((i * 29) % 10) / 20),
        life,
        maxLife: life,
        gravity,
      });
    }
  }

  /** Spawn a short-lived 3D tracer streak between two world XZ points. */
  spawnTracer(fromPos, toPos, { color = 0xffe066, life = 0.09 } = {}) {
    if (this.disposed || !fromPos || !toPos) return;
    if (!this._tracers) this._tracers = [];
    const geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(fromPos.x, fromPos.y ?? 0.9, fromPos.z),
      new THREE.Vector3(toPos.x, toPos.y ?? 0.9, toPos.z),
    ]);
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9 });
    const line = new THREE.Line(geo, mat);
    this.group.add(line);
    this._tracers.push({ line, life, maxLife: life });
  }

  /**
   * Advance active particles & tracers and recycle expired meshes into the pool.
   */
  update(dt = 0) {
    if (this.disposed || dt <= 0) return;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.group.remove(p.mesh);
        p.mesh.visible = false;
        this._particlePool.push(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(0.04, p.mesh.position.y + p.vy * dt);
      p.mesh.position.z += p.vz * dt;
      const ratio = Math.max(0, p.life / p.maxLife);
      p.mesh.material.opacity = ratio;
      p.mesh.scale.set(ratio, ratio, ratio);
    }
    if (this._tracers) {
      for (let i = this._tracers.length - 1; i >= 0; i--) {
        const t = this._tracers[i];
        t.life -= dt;
        if (t.life <= 0) {
          this.group.remove(t.line);
          t.line.geometry?.dispose?.();
          t.line.material?.dispose?.();
          this._tracers.splice(i, 1);
          continue;
        }
        t.line.material.opacity = Math.max(0, t.life / t.maxLife);
      }
    }
  }

  /** Free all geometries, materials, and tracked textures. */
  dispose() {
    if (this.disposed) return;
    this.disposed = true;

    for (const key of Array.from(this.entities.keys())) {
      this._removeEntity(key);
    }
    for (const mesh of this.projectiles.values()) {
      this.group.remove(mesh);
    }
    this.projectiles.clear();

    for (const p of this.particles) {
      this.group.remove(p.mesh);
      p.mesh.material?.dispose();
    }
    this.particles = [];

    if (this._tracers) {
      for (const t of this._tracers) {
        this.group.remove(t.line);
        t.line.geometry?.dispose?.();
        t.line.material?.dispose?.();
      }
      this._tracers = [];
    }

    for (const mesh of this._particlePool) {
      mesh.material?.dispose();
    }
    this._particlePool = [];

    for (const mat of this._projectileMatCache.values()) {
      mat.dispose();
    }
    this._projectileMatCache.clear();

    this._projectileGeo.dispose();
    this._particleGeo.dispose();

    for (const tex of this._textures) {
      tex?.dispose?.();
    }
    this._textures.clear();
  }
}
