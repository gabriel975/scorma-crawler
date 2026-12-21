// Step 2 — True 3D Physics & Verticality helpers (pure, zero DOM/WebGL dependency).
// Handles vertical velocity, gravity, jumping, ramp/ledge ground sampling, and headshot checks.

export const GRAVITY = 22; // tiles/sec^2
export const JUMP_VELOCITY = 7.4; // tiles/sec (~1.24 tile peak jump height)
export const EYE_HEIGHT_BASE = 1.35;
export const HEADSHOT_MULT = 1.65;

/**
 * Create a lightweight vertical body state for an actor in 3D space.
 */
export function createVerticalBody(groundY = 0) {
  return {
    y: groundY,
    vy: 0,
    grounded: true,
    coyoteTime: 0,
  };
}

/**
 * Advance vertical position/velocity for a 3D actor with gravity, jumping, and coyote time.
 */
export function stepVerticalBody(body, dt = 0, groundY = 0, jumpJust = false) {
  if (!body) return body;
  const step = Math.max(0, Math.min(0.05, Number(dt) || 0));

  if (body.grounded) {
    body.coyoteTime = 0.08;
  } else {
    body.coyoteTime = Math.max(0, (body.coyoteTime || 0) - step);
  }

  if (jumpJust && (body.grounded || body.coyoteTime > 0)) {
    body.vy = JUMP_VELOCITY;
    body.grounded = false;
    body.coyoteTime = 0;
  }

  if (!body.grounded) {
    body.vy -= GRAVITY * step;
    body.y += body.vy * step;
  }

  if (body.y <= groundY) {
    body.y = groundY;
    body.vy = 0;
    body.grounded = true;
  } else {
    body.grounded = false;
  }

  return body;
}

/**
 * Sample floor elevation (in 3D tiles) from an optional elevation map (`{ w, h, heights }`).
 * Returns 0 when no heightmap is present (flat legacy maps).
 */
export function sampleElevation(heightMap, worldX = 0, worldY = 0, tileSize = 16) {
  if (!heightMap?.heights || !heightMap.w || !heightMap.h) return 0;
  const tx = Math.floor(worldX / tileSize);
  const ty = Math.floor(worldY / tileSize);
  if (tx < 0 || ty < 0 || tx >= heightMap.w || ty >= heightMap.h) return 0;
  return Number(heightMap.heights[ty * heightMap.w + tx]) || 0;
}

/**
 * Check whether a vertical aim pitch at `distance` (in 3D tiles) intersects a target's head zone.
 */
export function isHeadshotHit(eyeY, pitch, distance, targetBaseY = 0, targetHeight = 1.4) {
  if (!(distance > 0.05)) return false;
  const hitY = eyeY + Math.tan(pitch) * distance;
  const headBottom = targetBaseY + targetHeight * 0.72;
  const headTop = targetBaseY + targetHeight * 1.12;
  return hitY >= headBottom && hitY <= headTop;
}
