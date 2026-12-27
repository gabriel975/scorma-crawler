// @ts-check
/**
 * DPR-aware raid render resolution.
 *
 * World view stays GAME_WIDTH×GAME_HEIGHT (480×270). Camera zoom = backingW / GAME_WIDTH
 * so the visible map area never changes. Hitboxes stay in world units.
 *
 * Modes (save.settings.graphics):
 *   - 'auto' (default): sharp backing ≈ CSS fit × devicePixelRatio, capped at 1920×1080;
 *     steps down when FPS stays below 60, steps up slowly when stable.
 *   - 'performance': fixed RENDER_SCALE (960×540).
 */
import { GAME_WIDTH, GAME_HEIGHT, RENDER_SCALE } from '../config.js';

/** Max backing-store pixels (school-laptop friendly; avoids 4K fill-rate). */
export const MAX_BACKING_WIDTH = 1920;
export const MAX_BACKING_HEIGHT = 1080;

/** Floor / performance mode size. */
export const PERF_RENDER_SCALE = RENDER_SCALE; // 2 → 960×540

/**
 * Base darkness-mask scale (960×540). At runtime the mask matches the live
 * canvas size on a zoom=1 overlay camera so soft lights stay aligned; Auto
 * quality steps shrink the canvas (and thus the mask) for school-laptop FPS.
 */
export const LIGHT_MASK_SCALE = RENDER_SCALE;
export const LIGHT_MASK_WIDTH = GAME_WIDTH * LIGHT_MASK_SCALE;
export const LIGHT_MASK_HEIGHT = GAME_HEIGHT * LIGHT_MASK_SCALE;

/** Discrete quality fractions of the native auto target (1 = sharpest). */
export const AUTO_QUALITY_STEPS = [1, 0.75, 0.5];

/** Sustained low FPS before stepping down (wall-clock). */
export const FPS_DOWN_THRESHOLD = 52;
export const FPS_DOWN_HOLD_MS = 1200;

/** Sustained good FPS before stepping up (stricter than down — avoids oscillation). */
export const FPS_UP_THRESHOLD = 58;
export const FPS_UP_HOLD_MS = 8000;

/** Cooldown after any resolution change (wall-clock). */
export const RES_SWITCH_COOLDOWN_MS = 5000;
/** Extra cooldown after a downscale before an upscale is allowed. */
export const RES_DOWNSCALE_COOLDOWN_MS = 12000;
/** After leaving a quality step via downscale, refuse to return there for this long. */
export const RES_STEP_BAN_MS = 20000;

/** Ignore tiny parent changes (sub-pixel / browser chrome jitter). */
export const RESIZE_EPSILON_PX = 8;

/**
 * @typedef {'auto' | 'performance'} GraphicsMode
 */

/**
 * @param {unknown} raw
 * @returns {GraphicsMode}
 */
export function normalizeGraphicsMode(raw) {
  const s = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (s === 'performance' || s === 'perf' || s === 'low') return 'performance';
  // 'auto', 'sharp', 'high', missing → auto
  return 'auto';
}

/**
 * Letterbox CSS size for 16:9 game aspect inside a parent.
 * @param {number} parentW
 * @param {number} parentH
 */
export function fitCssSize(parentW, parentH) {
  const pw = Math.max(1, parentW || 1);
  const ph = Math.max(1, parentH || 1);
  const aspect = GAME_WIDTH / GAME_HEIGHT;
  let w = pw;
  let h = pw / aspect;
  if (h > ph) {
    h = ph;
    w = ph * aspect;
  }
  return { w, h };
}

/**
 * Snap to even integers while preserving GAME aspect (height derived from width).
 * @param {number} w
 * @returns {{ w: number, h: number, renderScale: number }}
 */
export function snapBackingSize(w) {
  let bw = Math.max(GAME_WIDTH * PERF_RENDER_SCALE, Math.round(w / 2) * 2);
  let bh = Math.round((bw * GAME_HEIGHT) / GAME_WIDTH / 2) * 2;
  // Cap after snap
  if (bw > MAX_BACKING_WIDTH || bh > MAX_BACKING_HEIGHT) {
    const s = Math.min(MAX_BACKING_WIDTH / bw, MAX_BACKING_HEIGHT / bh);
    bw = Math.max(GAME_WIDTH * PERF_RENDER_SCALE, Math.round((bw * s) / 2) * 2);
    bh = Math.round((bw * GAME_HEIGHT) / GAME_WIDTH / 2) * 2;
  }
  return { w: bw, h: bh, renderScale: bw / GAME_WIDTH };
}

/**
 * Native (sharpest) backing size for the current display, before quality stepping.
 * @param {number} parentW
 * @param {number} parentH
 * @param {number} [dpr]
 */
export function computeNativeBackingSize(parentW, parentH, dpr = 1) {
  const fit = fitCssSize(parentW, parentH);
  const d = Number.isFinite(dpr) && dpr > 0 ? Math.min(Math.max(dpr, 0.5), 3) : 1;
  return snapBackingSize(fit.w * d);
}

/**
 * Backing size for a graphics mode + auto quality step index.
 * @param {{
 *   parentW: number,
 *   parentH: number,
 *   dpr?: number,
 *   mode?: GraphicsMode | string,
 *   qualityStep?: number,
 * }} opts
 */
export function computeBackingSize(opts) {
  const mode = normalizeGraphicsMode(opts.mode);
  if (mode === 'performance') {
    return {
      w: GAME_WIDTH * PERF_RENDER_SCALE,
      h: GAME_HEIGHT * PERF_RENDER_SCALE,
      renderScale: PERF_RENDER_SCALE,
      mode,
      qualityStep: AUTO_QUALITY_STEPS.length - 1,
    };
  }
  const native = computeNativeBackingSize(opts.parentW, opts.parentH, opts.dpr);
  const steps = AUTO_QUALITY_STEPS;
  let step = opts.qualityStep | 0;
  if (step < 0) step = 0;
  if (step >= steps.length) step = steps.length - 1;
  const frac = steps[step];
  const sized = snapBackingSize(native.w * frac);
  // Never below performance floor
  if (sized.w < GAME_WIDTH * PERF_RENDER_SCALE) {
    return {
      w: GAME_WIDTH * PERF_RENDER_SCALE,
      h: GAME_HEIGHT * PERF_RENDER_SCALE,
      renderScale: PERF_RENDER_SCALE,
      mode,
      qualityStep: step,
      native,
    };
  }
  return { ...sized, mode, qualityStep: step, native };
}

/**
 * Pure FPS quality-step state machine (no Phaser).
 * `dtMs` must be wall-clock elapsed (not game-time) so heavy frames still accumulate.
 * @param {{
 *   step: number,
 *   lowMs: number,
 *   highMs: number,
 *   cooldownMs: number,
 *   upBanMs?: number,
 *   bannedMinStep?: number,
 * }} state
 * @param {{ fps: number, dtMs: number, maxStep?: number }} sample
 * @returns {{
 *   state: {
 *     step: number, lowMs: number, highMs: number, cooldownMs: number,
 *     upBanMs: number, bannedMinStep: number,
 *   },
 *   changed: boolean,
 *   step: number,
 * }}
 */
export function tickAutoQuality(state, sample) {
  const maxStep = sample.maxStep ?? (AUTO_QUALITY_STEPS.length - 1);
  // Clamp so a long tab-throttle pause cannot skip hysteresis in one tick.
  const dtMs = Math.min(250, Math.max(0, sample.dtMs || 0));
  let step = Math.min(maxStep, Math.max(0, state.step | 0));
  let lowMs = state.lowMs || 0;
  let highMs = state.highMs || 0;
  let cooldownMs = Math.max(0, (state.cooldownMs || 0) - dtMs);
  let upBanMs = Math.max(0, (state.upBanMs || 0) - dtMs);
  let bannedMinStep = state.bannedMinStep | 0;
  if (upBanMs <= 0) bannedMinStep = 0;
  let changed = false;
  const fps = sample.fps;

  if (cooldownMs > 0) {
    // While cooling down, decay hold meters so we don't instantly switch again.
    lowMs = Math.max(0, lowMs - dtMs * 0.25);
    highMs = Math.max(0, highMs - dtMs * 0.25);
  } else if (Number.isFinite(fps)) {
    if (fps < FPS_DOWN_THRESHOLD && step < maxStep) {
      lowMs += dtMs;
      highMs = 0;
      if (lowMs >= FPS_DOWN_HOLD_MS) {
        const left = step;
        step += 1;
        changed = true;
        lowMs = 0;
        highMs = 0;
        cooldownMs = RES_DOWNSCALE_COOLDOWN_MS;
        // Refuse returning to the failed (sharper) step for a while.
        bannedMinStep = left;
        upBanMs = RES_STEP_BAN_MS;
      }
    } else if (fps >= FPS_UP_THRESHOLD && step > 0) {
      const nextUp = step - 1;
      const banned = upBanMs > 0 && nextUp <= bannedMinStep;
      if (banned) {
        highMs = 0;
        lowMs = Math.max(0, lowMs - dtMs);
      } else {
        highMs += dtMs;
        lowMs = 0;
        if (highMs >= FPS_UP_HOLD_MS) {
          step -= 1;
          changed = true;
          lowMs = 0;
          highMs = 0;
          cooldownMs = RES_SWITCH_COOLDOWN_MS;
        }
      }
    } else {
      lowMs = Math.max(0, lowMs - dtMs);
      highMs = Math.max(0, highMs - dtMs);
    }
  }

  return {
    state: { step, lowMs, highMs, cooldownMs, upBanMs, bannedMinStep },
    changed,
    step,
  };
}

/**
 * Read parent size + DPR from the browser (safe under SSR / tests).
 * @param {HTMLElement | null | undefined} parent
 */
export function readDisplayMetrics(parent) {
  const el = parent
    || (typeof document !== 'undefined' ? document.getElementById('game') : null);
  let parentW = 1280;
  let parentH = 720;
  if (el?.clientWidth && el?.clientHeight) {
    parentW = el.clientWidth;
    parentH = el.clientHeight;
  } else if (typeof window !== 'undefined') {
    parentW = window.innerWidth || parentW;
    parentH = window.innerHeight || parentH;
  }
  const dpr = typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1;
  return { parentW, parentH, dpr };
}

/**
 * Apply backing size to a live Phaser game + sync raid camera / screen-space FX.
 * @param {any} game Phaser.Game
 * @param {{ w: number, h: number, renderScale: number }} size
 * @param {{ force?: boolean }} [opts]
 * @returns {boolean} whether the game size changed
 */
export function applyBackingSize(game, size, opts = {}) {
  if (!game?.scale || !size?.w || !size?.h) return false;
  const curW = game.scale.width;
  const curH = game.scale.height;
  const same = Math.abs(curW - size.w) < 1 && Math.abs(curH - size.h) < 1;
  if (same && !opts.force) {
    syncRaidScreenSpace(game, size.renderScale);
    return false;
  }
  game.scale.resize(size.w, size.h);
  syncRaidScreenSpace(game, size.renderScale);
  return true;
}

/**
 * Camera zoom + darkRT/haze layout for the active Raid scene.
 * @param {any} game
 * @param {number} [renderScale]
 */
export function syncRaidScreenSpace(game, renderScale) {
  const raid = game?.scene?.getScene?.('Raid');
  if (!raid || !game?.scene?.isActive?.('Raid')) return;
  const cam = raid.cameras?.main;
  if (!cam) return;
  const rs = renderScale
    || (game.scale?.width ? game.scale.width / GAME_WIDTH : PERF_RENDER_SCALE);
  cam.setZoom(rs);
  cam.setRoundPixels(false);
  layoutScreenSpaceOverlay(raid, rs);
}

/**
 * Mark a Game Object as overlay-only (hidden from main, shown on RaidOverlay).
 * Phaser cameraFilter bits = cameras that IGNORE the object.
 * @param {any} scene
 * @param {any} obj
 */
export function markOverlayOnly(scene, obj) {
  if (!obj || !scene?._overlayCam) return;
  const ov = scene._overlayCam;
  let filter = 0;
  for (const c of scene.cameras.cameras) {
    if (c && c !== ov) filter |= c.id;
  }
  obj.cameraFilter = filter;
}

/**
 * Hide a world object from the overlay camera (keep on main).
 * @param {any} scene
 * @param {any} obj
 */
export function markWorldOnly(scene, obj) {
  if (!obj || !scene?._overlayCam) return;
  obj.cameraFilter |= scene._overlayCam.id;
}

/**
 * Ensure a zoom=1 overlay camera exists that only draws darkRT (+ optional haze).
 * Main-camera zoom must not transform the fog texture — that caused the light pool
 * to drift downward at zoom>2.
 * @param {any} scene RaidScene
 */
export function ensureOverlayCamera(scene) {
  if (!scene?.cameras) return null;
  const main = scene.cameras.main;
  const w = scene.scale?.width || main?.width || LIGHT_MASK_WIDTH;
  const h = scene.scale?.height || main?.height || LIGHT_MASK_HEIGHT;
  let cam = scene._overlayCam;
  if (!cam || !cam.scene) {
    cam = scene.cameras.add(0, 0, w, h);
    cam.setName('RaidOverlay');
    cam.setZoom(1);
    cam.setScroll(0, 0);
    cam.setRoundPixels(false);
    scene._overlayCam = cam;
    if (!scene._overlayHooked) {
      scene._overlayHooked = true;
      scene.events.on('addedtoscene', (go) => {
        if (!go || go === scene.darkRT || go === scene.atmosphere?.haze) return;
        markWorldOnly(scene, go);
      });
    }
  } else if (Math.abs(cam.width - w) > 0.5 || Math.abs(cam.height - h) > 0.5) {
    cam.setSize(w, h);
  }
  cam.setZoom(1);
  cam.setScroll(0, 0);

  const keep = new Set([scene.darkRT, scene.atmosphere?.haze].filter(Boolean));
  const kids = scene.children?.list;
  if (kids?.length) {
    for (let i = 0; i < kids.length; i++) {
      const c = kids[i];
      if (!c) continue;
      if (keep.has(c)) markOverlayOnly(scene, c);
      else markWorldOnly(scene, c);
    }
  }
  for (const o of keep) markOverlayOnly(scene, o);
  return cam;
}

/**
 * Position/size darkRT + biome haze under a zoom=1 overlay camera.
 * Mask buffer matches the live canvas (1:1 pixels) so cutouts never drift when
 * zoom≠2; Auto quality steps still cap fill-rate by shrinking the canvas.
 * @param {any} scene RaidScene
 * @param {number} renderScale
 */
export function layoutScreenSpaceOverlay(scene, renderScale) {
  const rs = renderScale || PERF_RENDER_SCALE;
  const w = Math.max(2, Math.round(scene.scale?.width || (GAME_WIDTH * rs)));
  const h = Math.max(2, Math.round(scene.scale?.height || (GAME_HEIGHT * rs)));

  ensureOverlayCamera(scene);

  if (scene.darkRT) {
    const rt = scene.darkRT;
    // 1:1 with canvas on the zoom=1 overlay camera.
    if (typeof rt.resize === 'function'
      && (Math.abs(rt.width - w) > 0.5 || Math.abs(rt.height - h) > 0.5)) {
      rt.resize(w, h);
    }
    const dt = rt.texture;
    if (dt && typeof dt.setIsSpriteTexture === 'function') dt.setIsSpriteTexture(false);
    rt.setScrollFactor(0);
    rt.setOrigin(0.5, 0.5);
    rt.setPosition(w / 2, h / 2);
    rt.setScale(1);
  }

  const haze = scene.atmosphere?.haze;
  if (haze) {
    if (typeof haze.setSize === 'function') haze.setSize(w, h);
    haze.setScrollFactor(0);
    haze.setOrigin(0.5, 0.5);
    haze.setPosition(w / 2, h / 2);
    haze.setScale(1);
  }

  // Paint space uses live camera zoom (world → canvas pixels).
  scene._renderScale = rs;
  scene._lightMaskScale = rs;
}

/**
 * Keep overlay camera + fog layout in sync after resize / quality changes.
 * @param {any} scene
 */
export function syncOverlayToCamera(scene) {
  if (!scene) return;
  layoutScreenSpaceOverlay(scene, scene._renderScale || PERF_RENDER_SCALE);
}

/**
 * Controller bound to one Phaser.Game instance.
 */
export class RenderQualityController {
  /**
   * @param {any} game
   * @param {{ getMode: () => GraphicsMode | string }} opts
   */
  constructor(game, opts) {
    this.game = game;
    this.getMode = opts.getMode;
    /** @type {number} */
    this.qualityStep = 0;
    this.lowMs = 0;
    this.highMs = 0;
    this.cooldownMs = 0;
    this.upBanMs = 0;
    this.bannedMinStep = 0;
    /** @type {GraphicsMode | null} */
    this._lastMode = null;
    /** @type {number | null} */
    this._lastFpsWall = null;
    /** @type {{ w: number, h: number, renderScale: number } | null} */
    this.current = null;
    this._onResize = () => {
      if (this._applying) return;
      this.refresh({ reason: 'resize' });
    };
    this._bound = false;
    this._applying = false;
  }

  /** Clear FPS hysteresis so an explicit Auto switch can return to sharp. */
  resetAutoHysteresis() {
    this.lowMs = 0;
    this.highMs = 0;
    this.cooldownMs = 0;
    this.upBanMs = 0;
    this.bannedMinStep = 0;
    this._lastFpsWall = null;
  }

  bind() {
    if (this._bound || !this.game) return;
    this._bound = true;
    this.game.scale?.on?.('resize', this._onResize);
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', this._onResize);
      window.addEventListener('orientationchange', this._onResize);
    }
    this.refresh({ reason: 'init', force: true });
  }

  unbind() {
    if (!this._bound) return;
    this._bound = false;
    this.game?.scale?.off?.('resize', this._onResize);
    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', this._onResize);
      window.removeEventListener('orientationchange', this._onResize);
    }
  }

  /**
   * Recompute + apply from display + settings.
   * @param {{ reason?: string, force?: boolean, qualityStep?: number }} [opts]
   */
  refresh(opts = {}) {
    if (this._applying) return this.current;
    const mode = normalizeGraphicsMode(this.getMode());
    const prevMode = this._lastMode;
    if (mode === 'performance') {
      this.qualityStep = AUTO_QUALITY_STEPS.length - 1;
    } else if (opts.qualityStep != null) {
      this.qualityStep = opts.qualityStep | 0;
    } else if (prevMode === 'performance' && mode === 'auto') {
      // Explicit Performance → Auto: restore sharpest and clear stale cooldowns/bans.
      this.qualityStep = 0;
      this.resetAutoHysteresis();
    } else if (
      (opts.reason === 'settings' || opts.reason === 'settings-auto')
      && mode === 'auto'
      && opts.qualityStep == null
    ) {
      // Settings save to Auto (even if already Auto): prefer sharp unless FPS steps later.
      this.qualityStep = 0;
      this.resetAutoHysteresis();
    }

    const parent = this.game?.canvas?.parentElement || (typeof document !== 'undefined' ? document.getElementById('game') : null);
    const { parentW, parentH, dpr } = readDisplayMetrics(parent);
    const size = computeBackingSize({
      parentW, parentH, dpr, mode, qualityStep: this.qualityStep,
    });

    // Skip no-op resize jitter
    if (this.current && !opts.force) {
      if (Math.abs(this.current.w - size.w) < RESIZE_EPSILON_PX
        && Math.abs(this.current.h - size.h) < RESIZE_EPSILON_PX
        && prevMode === mode) {
        syncRaidScreenSpace(this.game, size.renderScale);
        this._lastMode = mode;
        return this.current;
      }
    }

    this._applying = true;
    try {
      applyBackingSize(this.game, size, { force: !!opts.force });
      this.current = size;
      this.qualityStep = size.qualityStep ?? this.qualityStep;
      this._lastMode = mode;
    } finally {
      this._applying = false;
    }
    return size;
  }

  /**
   * Call from RaidScene update while mode === 'auto'.
   * Uses wall-clock elapsed so a choking frame rate still accumulates hold/cooldown.
   * @param {number} _dtSec unused (kept for call-site compat)
   * @param {number} fps
   */
  updateAutoFps(_dtSec, fps) {
    if (normalizeGraphicsMode(this.getMode()) !== 'auto') return null;
    const now = (typeof performance !== 'undefined' && performance.now)
      ? performance.now()
      : Date.now();
    const wallDt = this._lastFpsWall != null ? (now - this._lastFpsWall) : 16;
    this._lastFpsWall = now;
    const tick = tickAutoQuality(
      {
        step: this.qualityStep,
        lowMs: this.lowMs,
        highMs: this.highMs,
        cooldownMs: this.cooldownMs,
        upBanMs: this.upBanMs,
        bannedMinStep: this.bannedMinStep,
      },
      { fps, dtMs: wallDt },
    );
    this.qualityStep = tick.step;
    this.lowMs = tick.state.lowMs;
    this.highMs = tick.state.highMs;
    this.cooldownMs = tick.state.cooldownMs;
    this.upBanMs = tick.state.upBanMs;
    this.bannedMinStep = tick.state.bannedMinStep;
    if (tick.changed) {
      return this.refresh({ reason: 'fps', force: true, qualityStep: tick.step });
    }
    return null;
  }
}

/** @type {RenderQualityController | null} */
let _controller = null;

/**
 * @param {any} game
 * @param {{ getMode: () => GraphicsMode | string }} opts
 */
export function initRenderQuality(game, opts) {
  _controller?.unbind?.();
  _controller = new RenderQualityController(game, opts);
  _controller.bind();
  return _controller;
}

export function getRenderQuality() {
  return _controller;
}

/** Force re-apply after settings change. */
export function refreshRenderQuality(opts = {}) {
  return _controller?.refresh({ force: true, ...opts }) ?? null;
}
