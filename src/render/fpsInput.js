// Pure helpers bridging FirstPersonControls ↔ RaidScene 2D simulation input.
// Kept dependency-free for Node unit tests.

/**
 * Convert Three.js camera yaw into the 2D simulation aim angle used by Player
 * (`atan2(dy, dx)` in pixel space where +X is right and +Y is down/south).
 *
 * Convention matches RaidScene.sync3dRenderer:
 *   threeYaw = -aim - PI/2  ⇒  aim = -threeYaw - PI/2
 */
export function aimFromYaw(yaw = 0) {
  const y = Number.isFinite(yaw) ? yaw : 0;
  return -y - Math.PI / 2;
}

/** Inverse of aimFromYaw — used when seeding FPS controls from an existing 2D aim. */
export function yawFromAim(aim = 0) {
  const a = Number.isFinite(aim) ? aim : 0;
  return -a - Math.PI / 2;
}

/**
 * Map a camera-relative move vector `{ dx, dz }` (Three XZ) onto RaidScene
 * WASD axes `{ mx, my }` (2D pixel X/Y). Three +X → 2D +X, Three +Z → 2D +Y.
 */
export function moveAxesFromLook(move = { dx: 0, dz: 0 }) {
  const dx = Number(move?.dx) || 0;
  const dz = Number(move?.dz) || 0;
  return { mx: dx, my: dz };
}

/**
 * Build a distant aim point ahead of the player for spells/projectiles that need
 * world coordinates (not just an angle).
 */
export function aimPointFromYaw(x, y, yaw, dist = 120) {
  const aim = aimFromYaw(yaw);
  return {
    aim,
    aimX: (Number(x) || 0) + Math.cos(aim) * dist,
    aimY: (Number(y) || 0) + Math.sin(aim) * dist,
  };
}

/** Normalize graphics mode from save/settings. Default is 2D top-down; 3D is optional. */
export function normalizeGraphicsMode(mode) {
  return mode === '3d' ? '3d' : '2d';
}
