// 3D Phase Step A — Renderer adapter contract & pure coordinate/quality helpers.
// Zero dependency on Phaser or Three.js so simulation & headless tests stay engine-agnostic.

export const QUALITY_MODES = Object.freeze(['standard', 'low']);
export const DEFAULT_QUALITY = 'standard';

export const RENDER_METHOD_NAMES = Object.freeze([
  'init',
  'buildWorld',
  'syncEntities',
  'spawnFx',
  'updateCamera',
  'setQuality',
  'dispose',
]);

/** Normalize any user/save quality string to a supported 3D quality mode. */
export function normalizeQuality(mode) {
  return mode === 'low' ? 'low' : DEFAULT_QUALITY;
}

/**
 * Rendering budget settings for the locked-in quality modes.
 * Default on first launch is always `standard`; `low` is toggled manually in Settings.
 */
export function createQualityConfig(mode = DEFAULT_QUALITY) {
  const q = normalizeQuality(mode);
  if (q === 'low') {
    return {
      mode: 'low',
      pixelRatioCap: 1.0,
      shadows: false,
      dynamicLights: 0,
      fogScale: 0.7,
      headBob: false,
      drawDistanceTiles: 14,
    };
  }
  return {
    mode: 'standard',
    pixelRatioCap: 2.0,
    shadows: false,
    dynamicLights: 6,
    fogScale: 1.0,
    headBob: true,
    drawDistanceTiles: 24,
  };
}

/**
 * Map 2D simulation coordinates (pixels, TILE=16) onto the 3D XZ ground plane.
 * Y is vertical elevation (0 = floor, positive = up).
 */
export function worldToXZ(x, y, elevation = 0, scale = 1 / 16) {
  return {
    x: (Number(x) || 0) * scale,
    y: Number(elevation) || 0,
    z: (Number(y) || 0) * scale,
  };
}

/** Validate that a renderer implementation satisfies the Step A seam contract. */
export function assertRendererContract(renderer) {
  if (!renderer || typeof renderer !== 'object') {
    throw new TypeError('Renderer must be an object');
  }
  for (const name of RENDER_METHOD_NAMES) {
    if (typeof renderer[name] !== 'function') {
      throw new TypeError(`Renderer missing required method: ${name}`);
    }
  }
  return renderer;
}

/**
 * Headless no-op renderer for Node unit tests and server/sim ticks.
 * Records lifecycle counts & last quality mode for verification.
 */
export function createNullRenderer(initialQuality = DEFAULT_QUALITY) {
  let quality = createQualityConfig(initialQuality);
  const stats = {
    initialized: false,
    worldBuilt: false,
    syncCalls: 0,
    fxCalls: 0,
    cameraCalls: 0,
    disposed: false,
  };
  return {
    id: 'null',
    get quality() { return quality; },
    get stats() { return stats; },
    init() { stats.initialized = true; },
    buildWorld() { stats.worldBuilt = true; },
    syncEntities() { stats.syncCalls++; },
    spawnFx() { stats.fxCalls++; },
    updateCamera() { stats.cameraCalls++; },
    setQuality(mode) { quality = createQualityConfig(mode); return quality; },
    dispose() { stats.disposed = true; },
  };
}
