/**
 * Unit tests for zoom-normalized screen-shake intensity.
 * Run: node scripts/test-screen-shake.mjs
 */
import './stub-location.mjs';
import assert from 'node:assert/strict';
import { RENDER_SCALE } from '../src/config.js';
import {
  shakeIntensityFactor,
  SHAKE_STRENGTH,
  KICK_SCROLL_NUDGE,
} from '../src/systems/effects.js';

assert.equal(SHAKE_STRENGTH, 0.5);
assert.equal(KICK_SCROLL_NUDGE, 0.075);

// At reference zoom (v3.5.0 / Performance = 2): half strength only.
assert.equal(shakeIntensityFactor(RENDER_SCALE), 0.5);
assert.equal(shakeIntensityFactor(2), 0.5);

// Sharp Auto at 1920×1080 → zoom 4: linear 1/zoom so on-screen matches Performance.
assert.equal(shakeIntensityFactor(4), 0.25);

// Intermediate Auto (~1366 → zoom ≈ 2.8458)
{
  const z = 1366 / 480;
  const f = shakeIntensityFactor(z);
  assert.ok(Math.abs(f - 0.5 * (2 / z)) < 1e-9);
}

// Invalid / missing zoom falls back to reference (still half strength).
assert.equal(shakeIntensityFactor(0), 0.5);
assert.equal(shakeIntensityFactor(NaN), 0.5);
assert.equal(shakeIntensityFactor(-1), 0.5);

// Theoretical on-screen CSS amplitude ∝ intensity * factor * zoom * cssW
// must be identical across zooms for a fixed cssW.
function peakCssAmp(intensity, zoom, cssW) {
  return intensity * shakeIntensityFactor(zoom) * zoom * cssW;
}
{
  const I = 0.012;
  const cssW = 1920;
  const a2 = peakCssAmp(I, 2, cssW);
  const a4 = peakCssAmp(I, 4, cssW);
  const a1366 = peakCssAmp(I, 1366 / 480, cssW);
  assert.ok(Math.abs(a2 - a4) < 1e-6, `zoom2 vs zoom4 CSS amp: ${a2} vs ${a4}`);
  assert.ok(Math.abs(a2 - a1366) < 1e-6, `zoom2 vs 1366 CSS amp: ${a2} vs ${a1366}`);
  // Half of unnormalized v3.5.0 (factor=1 at zoom 2): peak = I * 1 * 2 * cssW
  const v350 = I * 1 * 2 * cssW;
  assert.ok(Math.abs(a2 - 0.5 * v350) < 1e-6, `expected half of v3.5.0, got ${a2 / v350}`);
}

// Squared proposal would NOT match across modes — document the rejection.
{
  const squared = (z) => 0.5 * (2 / z) ** 2;
  const I = 0.012;
  const cssW = 1920;
  const a2 = I * squared(2) * 2 * cssW;
  const a4 = I * squared(4) * 4 * cssW;
  assert.ok(Math.abs(a2 - a4) > 1, 'squared formula must diverge on-screen (sanity)');
}

console.log('test-screen-shake: ok');
