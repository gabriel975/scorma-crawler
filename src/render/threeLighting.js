// 3D Phase Step E — Pooled dynamic lighting & modifier-aware environment fog.
// Zero auto-quality switching: `standard` pools up to 6 dynamic PointLights; `low` uses 0.

import * as THREE from 'three';
import { DEFAULT_QUALITY, createQualityConfig } from './renderer.js';
import { resolveBiomeColors, computeFogRange } from './threeWorld.js';

export const MAX_POOLED_LIGHTS_STANDARD = 6;
export const MAX_POOLED_LIGHTS_LOW = 0;

/** Max active pooled dynamic lights for a quality mode string or config object. */
export function getLightPoolCap(quality) {
  const mode = typeof quality === 'string' ? quality : (quality?.mode || DEFAULT_QUALITY);
  return mode === 'low' ? MAX_POOLED_LIGHTS_LOW : MAX_POOLED_LIGHTS_STANDARD;
}

/**
 * Blend two RGB hex colors (`#rrggbb` or numeric 0xrrggbb) by `t` in [0, 1].
 * Returns a lowercase `#rrggbb` string.
 */
function blendHex(hexA, hexB, t) {
  const a = typeof hexA === 'number' ? hexA : parseInt(String(hexA || '#101214').replace('#', ''), 16);
  const b = typeof hexB === 'number' ? hexB : parseInt(String(hexB || '#101214').replace('#', ''), 16);
  const k = Math.max(0, Math.min(1, t));
  const ar = (a >> 16) & 0xff, ag = (a >> 8) & 0xff, ab = a & 0xff;
  const br = (b >> 16) & 0xff, bg = (b >> 8) & 0xff, bb = b & 0xff;
  const r = Math.round(ar + (br - ar) * k);
  const g = Math.round(ag + (bg - ag) * k);
  const bl = Math.round(ab + (bb - ab) * k);
  return `#${((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1)}`;
}

/**
 * Check whether a modifier list/map includes a modifier matching `id` or `name`.
 */
function hasMod(mods, key) {
  if (!mods) return false;
  if (typeof mods === 'object' && !Array.isArray(mods)) {
    if (mods[key]) return true;
    if (key === 'blackout' && typeof mods.visionMul === 'number' && mods.visionMul < 1) return true;
    return false;
  }
  if (Array.isArray(mods)) {
    return mods.some((m) => (
      typeof m === 'string'
        ? m.toLowerCase().includes(key)
        : (m?.id === key || String(m?.name || '').toLowerCase().includes(key))
    ));
  }
  return false;
}

/**
 * Compute environment fog `{ color, near, far }` incorporating biome palette,
 * quality config, Phase 7 Blackout (`visionMul: 0.6`), Toxic Air (greenish tint),
 * and miasma (purple/biome haze).
 */
export function computeEnvironmentFog({ biome, quality, mods, inMiasma = false } = {}) {
  const qCfg = typeof quality === 'object' && quality !== null
    ? quality
    : createQualityConfig(quality || DEFAULT_QUALITY);
  const colors = resolveBiomeColors(biome);

  let color = colors.bg;
  let visionMul = 1;

  if (mods && typeof mods === 'object' && !Array.isArray(mods) && typeof mods.visionMul === 'number') {
    visionMul = mods.visionMul;
  } else if (hasMod(mods, 'blackout')) {
    visionMul = 0.6;
  }

  // Blackout darkens fog toward near-black.
  if (visionMul < 1) {
    color = blendHex(color, '#050608', Math.min(0.7, (1 - visionMul) * 1.2));
  }

  // Toxic Air shifts fog toward a sickly greenish tint.
  if (hasMod(mods, 'toxic')) {
    color = blendHex(color, '#2e5e2e', 0.45);
  }

  // Miasma adds a dense purple/biome haze and pulls fog closer.
  if (inMiasma) {
    const miasmaTint = biome?.miasmaColor || blendHex('#6b2d8b', colors.accent, 0.25);
    color = blendHex(color, miasmaTint, 0.55);
    visionMul = Math.min(visionMul, 0.55);
  }

  const { near, far } = computeFogRange(qCfg, visionMul);
  return { color, near, far };
}

/**
 * Select the closest up-to-`cap` light sources to `cameraPos` by squared 3D distance.
 */
export function selectClosestSources(cameraPos, sources, cap) {
  if (!cap || cap <= 0 || !Array.isArray(sources) || !sources.length) return [];
  const cx = cameraPos?.x ?? 0;
  const cy = cameraPos?.y ?? 0;
  const cz = cameraPos?.z ?? 0;

  return sources
    .map((s) => {
      const dx = (s.x ?? 0) - cx;
      const dy = (s.y ?? 0) - cy;
      const dz = (s.z ?? 0) - cz;
      return { s, distSq: dx * dx + dy * dy + dz * dz };
    })
    .sort((a, b) => a.distSq - b.distSq)
    .slice(0, cap)
    .map((entry) => entry.s);
}

export class ThreeLightingRig {
  constructor(scene = null, opts = {}) {
    this.scene = scene;
    this.quality = createQualityConfig(opts.quality || DEFAULT_QUALITY);
    this.pool = [];
    this.activeCount = 0;
    this.disposed = false;
    this._ensurePool(getLightPoolCap(this.quality));
  }

  _ensurePool(cap) {
    while (this.pool.length < cap) {
      const light = new THREE.PointLight(0xfff1d6, 0, 10, 1.6);
      light.visible = false;
      this.pool.push(light);
      if (this.scene && typeof this.scene.add === 'function') {
        this.scene.add(light);
      }
    }
    for (let i = cap; i < this.pool.length; i++) {
      this.pool[i].intensity = 0;
      this.pool[i].visible = false;
    }
  }

  /**
   * Update pooled dynamic lights from candidate sources (candles, flares, extracts, miasma glow).
   * Returns the number of active lights applied.
   */
  update({ cameraPos = { x: 0, y: 0, z: 0 }, sources = [], quality, time = 0 } = {}) {
    if (this.disposed) return 0;
    if (quality !== undefined) {
      this.quality = typeof quality === 'object' && quality !== null
        ? quality
        : createQualityConfig(quality);
    }

    const cap = getLightPoolCap(this.quality);
    this._ensurePool(cap);

    const chosen = selectClosestSources(cameraPos, sources, cap);
    for (let i = 0; i < this.pool.length; i++) {
      const light = this.pool[i];
      if (i < chosen.length) {
        const src = chosen[i];
        const flicker = src.flicker
          ? 1 + Math.sin(time * (src.flickerSpeed ?? 7.5) + i * 1.9) * (src.flickerAmp ?? 0.08)
          : 1;
        light.position.set(src.x ?? 0, src.y ?? 0.8, src.z ?? 0);
        if (light.color && typeof light.color.set === 'function') {
          light.color.set(src.color ?? 0xffb86c);
        }
        light.intensity = Math.max(0, (src.intensity ?? 1.5) * flicker);
        light.distance = src.distance ?? 10;
        light.visible = true;
      } else {
        light.intensity = 0;
        light.visible = false;
      }
    }

    this.activeCount = chosen.length;
    return this.activeCount;
  }

  dispose() {
    for (const light of this.pool) {
      if (this.scene && typeof this.scene.remove === 'function') {
        this.scene.remove(light);
      }
      if (typeof light.dispose === 'function') {
        try { light.dispose(); } catch (_) { /* ignore */ }
      }
    }
    this.pool = [];
    this.activeCount = 0;
    this.scene = null;
    this.disposed = true;
  }
}
