import assert from 'assert';
import {
  QUALITY_MODES,
  DEFAULT_QUALITY,
  RENDER_METHOD_NAMES,
  normalizeQuality,
  createQualityConfig,
  worldToXZ,
  assertRendererContract,
  createNullRenderer,
} from '../src/render/renderer.js';
import { PhaserRaidRenderer } from '../src/render/phaserRenderer.js';

// 1. Quality modes (default is always standard; low is manual opt-in)
assert.deepStrictEqual(QUALITY_MODES, ['standard', 'low']);
assert.strictEqual(DEFAULT_QUALITY, 'standard');
assert.strictEqual(normalizeQuality(undefined), 'standard');
assert.strictEqual(normalizeQuality('auto'), 'standard');
assert.strictEqual(normalizeQuality('low'), 'low');

const std = createQualityConfig('standard');
const low = createQualityConfig('low');
assert.strictEqual(std.mode, 'standard');
assert.strictEqual(std.dynamicLights, 6);
assert.strictEqual(std.headBob, true);
assert.strictEqual(low.mode, 'low');
assert.strictEqual(low.dynamicLights, 0);
assert.strictEqual(low.headBob, false);
assert.strictEqual(low.pixelRatioCap, 1.0);
assert.ok(low.drawDistanceTiles < std.drawDistanceTiles);

// 2. 2D logic (pixels, TILE=16) -> 3D XZ plane mapping
assert.deepStrictEqual(worldToXZ(0, 0), { x: 0, y: 0, z: 0 });
assert.deepStrictEqual(worldToXZ(16, 32), { x: 1, y: 0, z: 2 });
assert.deepStrictEqual(worldToXZ(48, 80, 1.5), { x: 3, y: 1.5, z: 5 });

// 3. Renderer contract validation
assert.strictEqual(RENDER_METHOD_NAMES.length, 7);
assert.throws(() => assertRendererContract(null), TypeError);
assert.throws(() => assertRendererContract({ init() {} }), /missing required method/);

// 4. Null headless renderer lifecycle
const nullR = createNullRenderer();
assertRendererContract(nullR);
assert.strictEqual(nullR.quality.mode, 'standard');
nullR.init();
nullR.buildWorld({}, {});
nullR.syncEntities();
nullR.spawnFx('spark', 1, 2, {});
nullR.updateCamera();
nullR.setQuality('low');
nullR.dispose();
assert.strictEqual(nullR.stats.initialized, true);
assert.strictEqual(nullR.stats.worldBuilt, true);
assert.strictEqual(nullR.stats.syncCalls, 1);
assert.strictEqual(nullR.stats.fxCalls, 1);
assert.strictEqual(nullR.stats.cameraCalls, 1);
assert.strictEqual(nullR.stats.disposed, true);
assert.strictEqual(nullR.quality.mode, 'low');

// 5. PhaserRaidRenderer adapter parity & FX forwarding
const fxCalls = [];
const fakeScene = {
  fx: {
    spark(x, y, opts) { fxCalls.push(['spark', x, y, opts]); },
  },
};
const pr = new PhaserRaidRenderer(fakeScene);
assertRendererContract(pr);
assert.strictEqual(pr.id, 'phaser');
assert.strictEqual(pr.quality.mode, 'standard');
pr.init();
assert.strictEqual(pr.ready, true);
pr.buildWorld({}, {});
pr.syncEntities();
pr.spawnFx('spark', 10, 20, { count: 4 });
pr.spawnFx('missing', 0, 0, {}); // safely no-ops
assert.strictEqual(fxCalls.length, 1);
assert.deepStrictEqual(fxCalls[0], ['spark', 10, 20, { count: 4 }]);
pr.setQuality('low');
assert.strictEqual(pr.quality.mode, 'low');
pr.dispose();
assert.strictEqual(pr.ready, false);
assert.strictEqual(pr.disposed, true);

console.log('test-renderer-seam ok');
