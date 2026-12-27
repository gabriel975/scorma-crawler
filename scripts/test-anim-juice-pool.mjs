/**
 * Regression: projectile trail / afterimage pools must not reuse Images whose
 * Phaser scene was cleared (scene.stop destroys children). That path threw:
 *   Uncaught TypeError: Cannot read properties of undefined (reading 'sys')
 *   at setTexture → spawnTrail → Projectile.update → updateEntities
 *
 * Run: node scripts/test-anim-juice-pool.mjs
 */
import './stub-location.mjs';
import assert from 'node:assert/strict';
import { save } from '../src/systems/save.js';
import {
  AnimJuice,
  ensureAnimJuice,
  isLiveGameObject,
} from '../src/systems/animJuice.js';
import { MAX_TRAIL_SEGMENTS, MAX_AFTERIMAGES } from '../src/scenes/raid/constants.js';
import { readFileSync } from 'node:fs';

if (save.data?.settings) save.data.settings.lowFx = false;

function makeImg(scene, x, y, key, frame = 0) {
  const img = {
    scene,
    x,
    y,
    texture: { key },
    frame: { name: frame },
    flipX: false,
    flipY: false,
    rotation: 0,
    depth: 10,
    active: true,
    visible: true,
    destroyed: false,
    setTexture(nextKey, nextFrame) {
      if (!this.scene || !this.scene.sys) {
        throw new TypeError("Cannot read properties of undefined (reading 'sys')");
      }
      this.texture = { key: nextKey };
      if (nextFrame != null) this.frame = { name: nextFrame };
      return this;
    },
    setActive(v) { this.active = v; return this; },
    setVisible(v) { this.visible = v; return this; },
    setPosition(nx, ny) { this.x = nx; this.y = ny; return this; },
    setTint() { return this; },
    setAlpha() { return this; },
    setDepth(d) { this.depth = d; return this; },
    setScale() { return this; },
    setFlipX(v) { this.flipX = !!v; return this; },
    setFlipY(v) { this.flipY = !!v; return this; },
    setRotation(r) { this.rotation = r; return this; },
    destroy() {
      this.scene = undefined;
      this.active = false;
      this.destroyed = true;
    },
  };
  return img;
}

function makeScene() {
  /** @type {any} */
  const scene = {
    animJuice: null,
    add: {
      image(x, y, key, frame) {
        return makeImg(scene, x, y, key, frame);
      },
    },
    sys: { textures: { get: () => ({}) } },
  };
  return scene;
}

let passed = 0;
function ok(cond, msg) {
  assert.ok(cond, msg);
  passed += 1;
  console.log('  ✓', msg);
}

console.log('isLiveGameObject');
{
  const scene = makeScene();
  const live = makeImg(scene, 0, 0, 'px4');
  ok(isLiveGameObject(live), 'live image passes');
  live.destroy();
  ok(!isLiveGameObject(live), 'destroyed image fails');
  ok(!isLiveGameObject(null), 'null fails');
}

console.log('Raid restart via teardown: ensureAnimJuice recreates');
{
  const scene = makeScene();
  const juice = ensureAnimJuice(scene);
  ok(juice instanceof AnimJuice, 'ensureAnimJuice creates AnimJuice');

  for (let i = 0; i < MAX_TRAIL_SEGMENTS + 20; i++) {
    juice.spawnTrail(i, i, { color: 0xb06bff, scale: 0.55, life: 0.16 });
  }
  ok(juice.trailCount === MAX_TRAIL_SEGMENTS, 'trail cap respected');

  // teardownVisualEngine path
  juice.destroy();
  scene.animJuice = null;
  ok(juice.destroyed, 'juice marked destroyed');

  const juice2 = ensureAnimJuice(scene);
  ok(juice2 !== juice, 'ensureAnimJuice recreates after teardown');
  let crashed = false;
  try {
    for (let i = 0; i < 30; i++) juice2.spawnTrail(i, i, { color: 0xffd35a });
  } catch (e) {
    crashed = true;
    console.error(e);
  }
  ok(!crashed, 'spawnTrail on fresh juice does not throw');
  ok(juice2.trailCount > 0, 'new trails spawned on fresh juice');
}

console.log('Stale pool (pre-fix path): dead Images must not crash spawnTrail');
{
  const scene = makeScene();
  const juice = ensureAnimJuice(scene);

  // Fill + recycle like Scrap SMG spray (many short-lived bullets).
  for (let i = 0; i < MAX_TRAIL_SEGMENTS + 20; i++) {
    juice.spawnTrail(i, i, { color: 0xb06bff, scale: 0.55, life: 0.16 });
  }
  juice.update(1); // age everything out into the pool
  ok(juice.trailCount === 0, 'aged trails recycled');
  ok(juice.trailPool.length > 0, 'pool has recycled segments');

  // Phaser scene.stop destroys display objects; old teardown left animJuice stale.
  for (const t of [...juice.trails, ...juice.trailPool]) t.destroy();
  ok(juice.trailPool.length > 0, 'stale pool still holds destroyed refs');

  // Bug: spawnTrail → setTexture → reading undefined.sys
  // Fix: _acquirePooled discards dead entries and creates fresh Images.
  let crashed = false;
  try {
    for (let i = 0; i < 40; i++) juice.spawnTrail(i, i, { color: 0xffd35a });
  } catch (e) {
    crashed = true;
    console.error(e);
  }
  ok(!crashed, 'spawnTrail with destroyed pool entries does not throw');
  ok(juice.trailCount > 0, 'fresh trails created after discarding dead pool');
  ok([...juice.trails, ...juice.trailPool].every(isLiveGameObject), 'active+pooled trails are live');
}

console.log('teardownVisualEngine clears animJuice');
{
  const src = readFileSync(new URL('../src/scenes/RaidScene.js', import.meta.url), 'utf8');
  ok(src.includes('this.animJuice?.destroy'), 'teardownVisualEngine destroys animJuice');
  ok(/this\.animJuice\s*=\s*null/.test(src), 'teardownVisualEngine nulls animJuice');
}

console.log('Afterimage pool survives destroyed leftovers');
{
  const scene = makeScene();
  const juice = ensureAnimJuice(scene);
  const body = makeImg(scene, 10, 20, 'player_down', 0);
  for (let i = 0; i < MAX_AFTERIMAGES + 5; i++) juice.spawnAfterimage(body, i * 10);
  ok(juice.afterimageCount === MAX_AFTERIMAGES, 'afterimage cap respected');
  // Inject a dead pooled ghost (simulates partial scene teardown).
  const dead = makeImg(scene, 0, 0, 'px4');
  dead.destroy();
  juice.afterimagePool.push(dead);
  let crashed = false;
  try {
    juice.spawnAfterimage(body, 0);
  } catch (e) {
    crashed = true;
    console.error(e);
  }
  ok(!crashed, 'spawnAfterimage skips destroyed pool entries');
}

console.log('Effects particle acquire skips dead pool entries');
{
  const fxSrc = readFileSync(new URL('../src/systems/effects.js', import.meta.url), 'utf8');
  ok(fxSrc.includes('cand.scene.sys'), 'Effects._acquireParticle checks scene.sys');
  ok(fxSrc.includes('p.destroyed'), 'Effects._releaseParticle rejects destroyed');
}

console.log(`test-anim-juice-pool: PASS (${passed} checks)`);
