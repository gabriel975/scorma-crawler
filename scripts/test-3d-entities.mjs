// Unit tests for 3D Phase Step D: ThreeEntityLayer & threeTelegraphs (no WebGL required).

import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ThreeEntityLayer, applyNearestFilter } from '../src/render/threeEntities.js';
import {
  TELEGRAPH_SHAPES,
  buildTelegraphMesh,
  updateTelegraphs,
  disposeTelegraphs,
} from '../src/render/threeTelegraphs.js';

// 1. Nearest-neighbor filter helper
{
  const tex = new THREE.Texture();
  applyNearestFilter(tex);
  assert.equal(tex.magFilter, THREE.NearestFilter, 'magFilter must be NearestFilter');
  assert.equal(tex.minFilter, THREE.NearestFilter, 'minFilter must be NearestFilter');
  assert.equal(tex.generateMipmaps, false, 'mipmaps must be disabled for crisp pixel art');
  tex.dispose();
}

// 2. ThreeEntityLayer add / update / remove & elite/boss scaling
{
  const layer = new ThreeEntityLayer();
  assert.equal(layer.entities.size, 0);

  layer.syncEntities({
    enemies: [
      { id: 'e1', x: 16, y: 32 },
      { id: 'e2', x: 48, y: 32, isElite: true },
      { id: 'b1', x: 80, y: 64, isBoss: true, coreExposed: true },
    ],
    remotePlayers: [{ id: 'p2', x: 16, y: 16 }],
    pickups: [{ id: 'k1', x: 32, y: 32 }],
    doors: [{ id: 'd1', x: 64, y: 16 }],
    props: [{ id: 'r1', x: 0, y: 0 }],
    projectiles: [{ id: 'pr1', x: 16, y: 16 }],
  });

  assert.equal(layer.entities.size, 7, 'should create 7 entity visuals');
  assert.equal(layer.projectiles.size, 1, 'should create 1 projectile mesh');

  const normal = layer.entities.get('enemies:e1').sprite;
  const elite = layer.entities.get('enemies:e2');
  const boss = layer.entities.get('enemies:b1').sprite;

  assert.ok(Math.abs(normal.position.x - 1) < 1e-6, 'worldToXZ x mapping');
  assert.ok(Math.abs(normal.position.z - 2) < 1e-6, 'worldToXZ z mapping');
  assert.ok(elite.sprite.scale.x > normal.scale.x, 'elite must scale larger than normal');
  assert.ok(elite.halo, 'elite must have a golden halo sprite');
  assert.ok(boss.scale.x > elite.sprite.scale.x, 'boss must scale larger than elite');
  assert.equal(boss.userData.coreExposed, true, 'boss exposed-core flag preserved');

  // Update position & remove most entities
  layer.syncEntities({
    enemies: [{ id: 'e1', x: 32, y: 48 }],
    projectiles: [{ id: 'pr1', x: 64, y: 32 }],
  });
  assert.equal(layer.entities.size, 1, 'removed entities must be cleaned up');
  assert.ok(Math.abs(normal.position.x - 2) < 1e-6, 'updated entity position x');
  assert.ok(Math.abs(normal.position.z - 3) < 1e-6, 'updated entity position z');
  const pr1 = layer.projectiles.get('pr1');
  assert.ok(Math.abs(pr1.position.x - 4) < 1e-6, 'updated projectile position x');

  // Remove projectile
  layer.syncEntities({ enemies: [], projectiles: [] });
  assert.equal(layer.entities.size, 0);
  assert.equal(layer.projectiles.size, 0);

  // Particles spawn, move, expire
  layer.spawnParticles(16, 16, { count: 4, life: 0.2, speed: 2 });
  assert.equal(layer.particles.length, 4);
  const startY = layer.particles[0].mesh.position.y;
  layer.update(0.05);
  assert.equal(layer.particles.length, 4, 'particles alive after 0.05s');
  assert.notEqual(layer.particles[0].mesh.position.y, startY, 'particles move on update');
  layer.update(0.3);
  assert.equal(layer.particles.length, 0, 'particles expire after lifetime');

  // Clean dispose
  layer.dispose();
  assert.equal(layer.disposed, true);
  assert.equal(layer.entities.size, 0);
  assert.equal(layer.projectiles.size, 0);
  assert.equal(layer.particles.length, 0);
}

// 3. Telegraphs for all 4 shapes + update + dispose
{
  const group = new THREE.Group();
  for (const shape of TELEGRAPH_SHAPES) {
    const tg = buildTelegraphMesh({ id: `t-${shape}`, shape, x: 32, y: 48, radius: 32, length: 64, width: 16 });
    assert.ok(tg.children.some((c) => c.name === 'telegraph-floor'), `${shape} has floor decal`);
    assert.ok(tg.children.some((c) => c.name === 'telegraph-rim'), `${shape} has vertical rim`);
    assert.ok(Math.abs(tg.position.x - 2) < 1e-6, `${shape} worldToXZ x`);
    assert.ok(Math.abs(tg.position.z - 3) < 1e-6, `${shape} worldToXZ z`);
  }

  updateTelegraphs(group, [
    { id: 'tg1', shape: 'line', x: 16, y: 16, length: 48, width: 12, progress: 0.5 },
    { id: 'tg2', shape: 'ring', x: 32, y: 32, innerRadius: 16, outerRadius: 48, progress: 0.8 },
  ], 1.25);
  assert.equal(group.children.length, 2, 'updateTelegraphs adds 2 groups');
  assert.equal(group.children[0].userData.progress, 0.5);

  updateTelegraphs(group, [
    { id: 'tg1', shape: 'line', x: 16, y: 16, length: 48, width: 12, progress: 0.9 },
  ], 1.5);
  assert.equal(group.children.length, 1, 'updateTelegraphs removes expired telegraph');
  assert.equal(group.children[0].userData.progress, 0.9);

  disposeTelegraphs(group);
  assert.equal(group.children.length, 0, 'disposeTelegraphs clears all children');
}

console.log('test-3d-entities: ALL CHECKS PASSED');
