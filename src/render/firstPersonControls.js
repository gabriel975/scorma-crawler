// 3D Phase Step C — Pure / browser-safe first-person controls.
// Pointer-lock mouse-look only (no Arrow/J+L turn keys). Default quality is `standard`;
// `low` quality disables head-bob.

export const MAX_PITCH = 1.45;
export const DEFAULT_SENSITIVITY = 0.0022;
export const MIN_FOV = 70;
export const MAX_FOV = 100;
export const DEFAULT_FOV = 75;

export function clampPitch(pitch) {
  if (!Number.isFinite(pitch)) return 0;
  return Math.max(-MAX_PITCH, Math.min(MAX_PITCH, pitch));
}

export function clampFov(fov) {
  if (!Number.isFinite(fov)) return DEFAULT_FOV;
  return Math.max(MIN_FOV, Math.min(MAX_FOV, fov));
}

function isKeyDown(keys, ...names) {
  if (!keys) return false;
  if (typeof keys.has === 'function') {
    return names.some((n) => keys.has(n));
  }
  return names.some((n) => Boolean(keys[n]));
}

/**
 * Maps WASD / forward / back / strafe inputs to a normalized 2D world direction
 * `{ dx, dz }` in Three.js Y-up camera-yaw space (yaw=0 looks down -Z).
 */
export function moveVectorFromKeys(keys, yaw = 0) {
  let fwd = 0;
  let strafe = 0;
  if (isKeyDown(keys, 'forward', 'w', 'W', 'KeyW')) fwd += 1;
  if (isKeyDown(keys, 'back', 's', 'S', 'KeyS')) fwd -= 1;
  if (isKeyDown(keys, 'right', 'd', 'D', 'KeyD')) strafe += 1;
  if (isKeyDown(keys, 'left', 'a', 'A', 'KeyA')) strafe -= 1;

  if (fwd === 0 && strafe === 0) return { dx: 0, dz: 0 };

  const sinY = Math.sin(yaw);
  const cosY = Math.cos(yaw);
  // Forward = (-sinY, -cosY), Right = (cosY, -sinY)
  let dx = -sinY * fwd + cosY * strafe;
  let dz = -cosY * fwd - sinY * strafe;
  const len = Math.hypot(dx, dz);
  if (len > 0) {
    dx /= len;
    dz /= len;
  }
  return { dx, dz };
}

/**
 * Subtle sinusoidal viewmodel/camera head-bob offset `{ x, y }`.
 * Returns `{ x: 0, y: 0 }` when disabled or stationary.
 */
export function headBobOffset(speed, time, enabled = true) {
  if (!enabled || !Number.isFinite(speed) || speed <= 0.01) {
    return { x: 0, y: 0 };
  }
  const amp = Math.min(1, speed / 4) * 0.035;
  const t = Number.isFinite(time) ? time : 0;
  return {
    x: Math.cos(t * 7.5) * amp * 0.6,
    y: Math.sin(t * 15) * amp,
  };
}

export class FirstPersonControls {
  constructor(opts = {}) {
    this.yaw = Number.isFinite(opts.yaw) ? opts.yaw : 0;
    this.pitch = clampPitch(opts.pitch ?? 0);
    this.sensitivity = Number.isFinite(opts.sensitivity) ? opts.sensitivity : DEFAULT_SENSITIVITY;
    this.fov = clampFov(opts.fov ?? DEFAULT_FOV);
    this.headBob = opts.quality === 'low' ? false : (opts.headBob ?? true);
    this.locked = false;

    this._el = null;
    this._onLockChange = null;
    this._isOverlayOpen = null;
    this._boundPointerLockChange = null;
    this._boundMouseMove = null;
    this._boundKeyDown = null;
  }

  setFov(fov) {
    this.fov = clampFov(fov);
    return this.fov;
  }

  setQuality(mode) {
    this.headBob = mode !== 'low';
    return this.headBob;
  }

  _overlayActive(override) {
    if (override !== undefined) return Boolean(override);
    return typeof this._isOverlayOpen === 'function' ? Boolean(this._isOverlayOpen()) : false;
  }

  applyMouseDelta(dx, dy, opts = {}) {
    if (this._overlayActive(opts.isOverlayOpen)) return false;
    const mx = Number.isFinite(dx) ? dx : 0;
    const my = Number.isFinite(dy) ? dy : 0;
    this.yaw -= mx * this.sensitivity;
    this.pitch = clampPitch(this.pitch - my * this.sensitivity);
    return true;
  }

  moveVectorFromKeys(keys) {
    return moveVectorFromKeys(keys, this.yaw);
  }

  headBobOffset(speed, time) {
    return headBobOffset(speed, time, this.headBob);
  }

  _setLocked(next) {
    const val = Boolean(next);
    if (this.locked === val) return;
    this.locked = val;
    if (typeof this._onLockChange === 'function') {
      this._onLockChange(val);
    }
  }

  attachPointerLock(el, { onLockChange, isOverlayOpen } = {}) {
    this.detachPointerLock();
    this._el = el || null;
    this._onLockChange = typeof onLockChange === 'function' ? onLockChange : null;
    this._isOverlayOpen = typeof isOverlayOpen === 'function' ? isOverlayOpen : null;

    if (typeof document === 'undefined') return;

    this._boundPointerLockChange = () => {
      const isLocked = Boolean(this._el && document.pointerLockElement === this._el);
      if (isLocked && this._overlayActive()) {
        this.releasePointerLock();
        return;
      }
      this._setLocked(isLocked);
    };

    this._boundMouseMove = (e) => {
      if (!this.locked) return;
      if (this._overlayActive()) {
        this.releasePointerLock();
        return;
      }
      this.applyMouseDelta(e.movementX || 0, e.movementY || 0);
    };

    this._boundKeyDown = (e) => {
      if (e.key === 'Escape' && this.locked) {
        this.releasePointerLock();
      }
    };

    document.addEventListener('pointerlockchange', this._boundPointerLockChange);
    document.addEventListener('mousemove', this._boundMouseMove);
    document.addEventListener('keydown', this._boundKeyDown);
  }

  requestPointerLock() {
    if (!this._el || this._overlayActive()) return false;
    if (typeof this._el.requestPointerLock === 'function') {
      try {
        const res = this._el.requestPointerLock();
        if (res && typeof res.catch === 'function') res.catch(() => {});
      } catch (_) {
        return false;
      }
      return true;
    }
    return false;
  }

  releasePointerLock() {
    if (typeof document !== 'undefined' && typeof document.exitPointerLock === 'function' && document.pointerLockElement) {
      document.exitPointerLock();
    }
    this._setLocked(false);
  }

  detachPointerLock() {
    if (typeof document !== 'undefined') {
      if (this._boundPointerLockChange) {
        document.removeEventListener('pointerlockchange', this._boundPointerLockChange);
      }
      if (this._boundMouseMove) {
        document.removeEventListener('mousemove', this._boundMouseMove);
      }
      if (this._boundKeyDown) {
        document.removeEventListener('keydown', this._boundKeyDown);
      }
    }
    this._boundPointerLockChange = null;
    this._boundMouseMove = null;
    this._boundKeyDown = null;
    this._el = null;
    this._onLockChange = null;
    this._isOverlayOpen = null;
    this.locked = false;
  }

  /** Alias used by ThreeRaidRenderer.dispose(). */
  detach() {
    this.releasePointerLock();
    this.detachPointerLock();
  }
}
