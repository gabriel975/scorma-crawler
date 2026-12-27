/**
 * Unit tests for DPR-aware render backing size + FPS quality stepping.
 * Run: node scripts/test-render-quality.mjs
 */
import './stub-location.mjs';
import assert from 'node:assert/strict';
import { GAME_WIDTH, GAME_HEIGHT, RENDER_SCALE } from '../src/config.js';
import {
  normalizeGraphicsMode,
  fitCssSize,
  snapBackingSize,
  computeNativeBackingSize,
  computeBackingSize,
  tickAutoQuality,
  AUTO_QUALITY_STEPS,
  PERF_RENDER_SCALE,
  MAX_BACKING_WIDTH,
  MAX_BACKING_HEIGHT,
  FPS_DOWN_HOLD_MS,
  FPS_UP_HOLD_MS,
  RES_SWITCH_COOLDOWN_MS,
  RES_DOWNSCALE_COOLDOWN_MS,
  RES_STEP_BAN_MS,
  LIGHT_MASK_SCALE,
  LIGHT_MASK_WIDTH,
  LIGHT_MASK_HEIGHT,
  RenderQualityController,
} from '../src/systems/renderQuality.js';

assert.equal(PERF_RENDER_SCALE, RENDER_SCALE);
assert.equal(normalizeGraphicsMode('auto'), 'auto');
assert.equal(normalizeGraphicsMode('sharp'), 'auto');
assert.equal(normalizeGraphicsMode(undefined), 'auto');
assert.equal(normalizeGraphicsMode('performance'), 'performance');
assert.equal(normalizeGraphicsMode('perf'), 'performance');

{
  const fit = fitCssSize(1920, 1080);
  assert.ok(Math.abs(fit.w - 1920) < 0.01);
  assert.ok(Math.abs(fit.h - 1080) < 0.01);
}
{
  const fit = fitCssSize(1366, 768);
  assert.ok(Math.abs(fit.w - 1366) < 1);
  assert.ok(Math.abs(fit.h - 768) < 1);
}

{
  const n = computeNativeBackingSize(1920, 1080, 1);
  assert.equal(n.w, 1920);
  assert.equal(n.h, 1080);
  assert.equal(n.renderScale, 4);
}
{
  const n = computeNativeBackingSize(1920, 1080, 2);
  assert.ok(n.w <= MAX_BACKING_WIDTH);
  assert.ok(n.h <= MAX_BACKING_HEIGHT);
  assert.equal(n.w, 1920);
  assert.equal(n.h, 1080);
}
{
  const n = computeNativeBackingSize(1366, 768, 1);
  assert.ok(n.w >= GAME_WIDTH * PERF_RENDER_SCALE);
  assert.ok(n.w <= 1366 + 2);
  assert.ok(Math.abs(n.w / n.h - GAME_WIDTH / GAME_HEIGHT) < 0.02);
  assert.ok(n.renderScale > 2.5 && n.renderScale < 3);
}

{
  const perf = computeBackingSize({ parentW: 1920, parentH: 1080, dpr: 1, mode: 'performance' });
  assert.equal(perf.w, GAME_WIDTH * 2);
  assert.equal(perf.h, GAME_HEIGHT * 2);
  assert.equal(perf.renderScale, 2);
}
{
  const auto0 = computeBackingSize({ parentW: 1920, parentH: 1080, dpr: 1, mode: 'auto', qualityStep: 0 });
  assert.equal(auto0.w, 1920);
  assert.equal(auto0.h, 1080);
  assert.equal(auto0.renderScale, 4);
}
{
  const auto2 = computeBackingSize({ parentW: 1920, parentH: 1080, dpr: 1, mode: 'auto', qualityStep: 2 });
  assert.equal(auto2.w, GAME_WIDTH * PERF_RENDER_SCALE);
  assert.equal(auto2.h, GAME_HEIGHT * PERF_RENDER_SCALE);
}

// World view invariant: backing / renderScale === GAME_*
for (const mode of ['auto', 'performance']) {
  for (const step of [0, 1, 2]) {
    const s = computeBackingSize({ parentW: 1536, parentH: 864, dpr: 1.25, mode, qualityStep: step });
    assert.ok(Math.abs(s.w / s.renderScale - GAME_WIDTH) < 0.01);
    assert.ok(Math.abs(s.h / s.renderScale - GAME_HEIGHT) < 0.01);
  }
}

{
  // FPS down after sustained low fps (wall-clock dt)
  let st = { step: 0, lowMs: 0, highMs: 0, cooldownMs: 0, upBanMs: 0, bannedMinStep: 0 };
  let changed = false;
  for (let i = 0; i < 20 && !changed; i++) {
    const t = tickAutoQuality(st, { fps: 40, dtMs: 100 });
    st = t.state;
    changed = t.changed;
  }
  assert.equal(changed, true);
  assert.equal(st.step, 1);
  assert.ok(st.cooldownMs >= RES_DOWNSCALE_COOLDOWN_MS - 100);
  assert.ok(st.upBanMs >= RES_STEP_BAN_MS - 100);
  assert.equal(st.bannedMinStep, 0);
}
{
  // No up while cooling down
  let st = { step: 1, lowMs: 0, highMs: 0, cooldownMs: RES_SWITCH_COOLDOWN_MS, upBanMs: 0, bannedMinStep: 0 };
  const t = tickAutoQuality(st, { fps: 60, dtMs: 1000 });
  assert.equal(t.changed, false);
  assert.equal(t.step, 1);
}
{
  // Banned sharper step: cannot upscale back while ban is active
  let st = {
    step: 1, lowMs: 0, highMs: 0, cooldownMs: 0,
    upBanMs: RES_STEP_BAN_MS, bannedMinStep: 0,
  };
  let changed = false;
  const frames = Math.ceil(FPS_UP_HOLD_MS / 100) + 5;
  for (let i = 0; i < frames && !changed; i++) {
    const t = tickAutoQuality(st, { fps: 60, dtMs: 100 });
    st = t.state;
    changed = t.changed;
  }
  assert.equal(changed, false, 'must not upscale into a banned step');
  assert.equal(st.step, 1);
}
{
  // After ban expires, upscale is allowed with long hold
  let st = {
    step: 1, lowMs: 0, highMs: 0, cooldownMs: 0,
    upBanMs: 0, bannedMinStep: 0,
  };
  let changed = false;
  const frames = Math.ceil(FPS_UP_HOLD_MS / 100) + 2;
  for (let i = 0; i < frames && !changed; i++) {
    const t = tickAutoQuality(st, { fps: 60, dtMs: 100 });
    st = t.state;
    changed = t.changed;
  }
  assert.equal(changed, true);
  assert.equal(st.step, 0);
  assert.ok(st.cooldownMs >= RES_SWITCH_COOLDOWN_MS - 100);
}
{
  // Need hold time before down
  let st = { step: 0, lowMs: 0, highMs: 0, cooldownMs: 0, upBanMs: 0, bannedMinStep: 0 };
  const t = tickAutoQuality(st, { fps: 40, dtMs: FPS_DOWN_HOLD_MS - 100 });
  assert.equal(t.changed, false);
  assert.equal(t.step, 0);
}
{
  // Huge paused tab gap cannot skip hysteresis in one tick (dt clamped to 250)
  let st = { step: 0, lowMs: 0, highMs: 0, cooldownMs: 0, upBanMs: 0, bannedMinStep: 0 };
  const t = tickAutoQuality(st, { fps: 30, dtMs: 10000 });
  assert.equal(t.changed, false);
  assert.ok(t.state.lowMs <= 250);
}

assert.deepEqual(AUTO_QUALITY_STEPS, [1, 0.75, 0.5]);
assert.equal(snapBackingSize(100).w, GAME_WIDTH * PERF_RENDER_SCALE);
assert.ok(RES_DOWNSCALE_COOLDOWN_MS > RES_SWITCH_COOLDOWN_MS);
assert.ok(FPS_UP_HOLD_MS > FPS_DOWN_HOLD_MS);

{
  // Base mask constants match the performance floor (runtime mask tracks canvas).
  assert.equal(LIGHT_MASK_SCALE, RENDER_SCALE);
  assert.equal(LIGHT_MASK_WIDTH, GAME_WIDTH * RENDER_SCALE);
  assert.equal(LIGHT_MASK_HEIGHT, GAME_HEIGHT * RENDER_SCALE);
}

{
  // Performance → Auto must restore sharp step 0 and clear hysteresis.
  let mode = 'performance';
  const fakeGame = {
    scale: {
      width: 960,
      height: 540,
      resize(w, h) { this.width = w; this.height = h; },
      on() {},
      off() {},
    },
    canvas: { parentElement: { clientWidth: 1920, clientHeight: 1080 } },
    scene: { getScene: () => null, isActive: () => false },
  };
  const ctl = new RenderQualityController(fakeGame, { getMode: () => mode });
  ctl.refresh({ reason: 'init', force: true });
  assert.equal(ctl.qualityStep, AUTO_QUALITY_STEPS.length - 1);
  assert.equal(ctl.current?.w, 960);
  // Simulate FPS ban leftover while on Performance
  ctl.cooldownMs = 9999;
  ctl.upBanMs = 9999;
  ctl.bannedMinStep = 0;
  mode = 'auto';
  const sharp = ctl.refresh({ reason: 'settings', force: true });
  assert.equal(ctl.qualityStep, 0, 'Auto after Performance resets to sharp step');
  assert.equal(sharp.w, 1920);
  assert.equal(ctl.cooldownMs, 0);
  assert.equal(ctl.upBanMs, 0);
}

console.log('test-render-quality: ok');
