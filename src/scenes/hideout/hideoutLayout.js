// @ts-check
import { HIDEOUT_WIDTH, HIDEOUT_HEIGHT } from '../../data/hideout.js';

const DOOR_TOP = 150;
const DOOR_BOTTOM = 218;

/** Top edge of walkable wood floor (matches `floorRegions` in hideoutArt). */
export const HIDEOUT_ROOM_FLOOR_TOP = 98;
/** Player body center must stay on the floor (below room ceiling art). */
export const HIDEOUT_PLAYER_MIN_CENTER_Y = HIDEOUT_ROOM_FLOOR_TOP + 10;

/**
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {{ x: number, y: number, w: number, h: number }[]} walls
 */
function add(walls, x, y, w, h) {
  if (w <= 0 || h <= 0) return;
  walls.push({ x, y, w, h });
}

/** Vertical wall column with center-room doorway when a wing is open. */
/** Solid ceiling across a room interior width (blocks walking into the void above the floor). */
function addRoomCeiling(walls, x, w) {
  add(walls, x, 82, w, 18);
}

function addCenterDivider(walls, x, y0, hTotal, wingOpen) {
  if (!wingOpen) {
    add(walls, x, y0, 8, hTotal);
    return;
  }
  const topH = DOOR_TOP - y0;
  if (topH > 0) add(walls, x, y0, 8, topH);
  const bottomY = DOOR_BOTTOM;
  const bottomH = y0 + hTotal - bottomY;
  if (bottomH > 0) add(walls, x, bottomY, 8, bottomH);
}

/**
 * Static collision rects [x, y, w, h] and door open state from upgrades.
 * @param {{ wing_left?: boolean, wing_right?: boolean }} upgrades
 */
export function buildHideoutCollision(upgrades = {}) {
  const walls = [];
  const wingLeft = !!upgrades.wing_left;
  const wingRight = !!upgrades.wing_right;

  // Outer shell (thick top so players cannot slip into y < 12)
  add(walls, 0, 0, HIDEOUT_WIDTH, 14);
  add(walls, 0, HIDEOUT_HEIGHT - 10, HIDEOUT_WIDTH, 10);
  add(walls, 0, 0, 10, HIDEOUT_HEIGHT);
  add(walls, HIDEOUT_WIDTH - 10, 0, 10, HIDEOUT_HEIGHT);

  // Center room bounds (hub) — top/bottom span full interior width
  addCenterDivider(walls, 120, 90, 130, wingLeft);
  addCenterDivider(walls, 352, 90, 130, wingRight);
  add(walls, 128, 90, 224, 10);
  add(walls, 128, 218, 224, 10);
  addRoomCeiling(walls, 128, 224);

  // Left wing outer
  if (!wingLeft) {
    add(walls, 10, 90, 110, 8);
    add(walls, 10, 218, 110, 8);
    add(walls, 10, 90, 8, 136);
    add(walls, 110, 90, 8, 60);
    add(walls, 110, 158, 8, 68);
  } else {
    add(walls, 10, 90, 8, 136);
    add(walls, 10, 218, 110, 8);
    add(walls, 58, 90, 8, 40);
    add(walls, 58, 168, 8, 58);
    addRoomCeiling(walls, 18, 100);
  }

  // Right wing
  if (!wingRight) {
    add(walls, 362, 90, 108, 8);
    add(walls, 362, 218, 108, 8);
    add(walls, 462, 90, 8, 136);
    add(walls, 362, 90, 8, 60);
    add(walls, 362, 158, 8, 68);
  } else {
    add(walls, 462, 90, 8, 136);
    add(walls, 362, 218, 108, 8);
    add(walls, 414, 90, 8, 40);
    add(walls, 414, 168, 8, 58);
    addRoomCeiling(walls, 362, 100);
  }

  // Station blocks (fixed)
  add(walls, 204, 156, 32, 28);
  add(walls, 152, 156, 28, 28);
  add(walls, 298, 156, 32, 28);
  add(walls, 216, 96, 48, 20);

  return walls;
}

/** @param {number} px @param {number} py @param {{ x: number, y: number, w: number, h: number }[]} walls */
export function pointInWalls(px, py, walls) {
  for (const w of walls) {
    if (px >= w.x && px < w.x + w.w && py >= w.y && py < w.y + w.h) return true;
  }
  return false;
}

export function isWingOpen(upgrades, wing) {
  if (wing === 'left') return !!upgrades?.wing_left;
  if (wing === 'right') return !!upgrades?.wing_right;
  return true;
}

/** Reposition if standing in a locked wing after host snapshot change. */
export function clampToOpenArea(x, y, upgrades) {
  if (x < 118 && !upgrades?.wing_left) return { x: 200, y: 200 };
  if (x > 362 && !upgrades?.wing_right) return { x: 280, y: 200 };
  return { x, y };
}

/** @param {string} slotKey */
export function decorSlotWorld(slotKey) {
  const map = {
    center_w0: { x: 148, y: 112 },
    center_w1: { x: 332, y: 112 },
    center_f0: { x: 180, y: 206 },
    center_f1: { x: 300, y: 206 },
    left_w0: { x: 42, y: 112 },
    left_w1: { x: 86, y: 112 },
    left_f0: { x: 48, y: 200 },
    left_f1: { x: 92, y: 200 },
    right_w0: { x: 394, y: 112 },
    right_w1: { x: 438, y: 112 },
    right_f0: { x: 400, y: 200 },
    right_f1: { x: 444, y: 200 },
  };
  return map[slotKey] || null;
}

export function nearestDecorSlot(wx, wy, slotKeys, maxDist = 22) {
  let best = null;
  let bd = maxDist;
  for (const key of slotKeys) {
    const p = decorSlotWorld(key);
    if (!p) continue;
    const d = Math.hypot(p.x - wx, p.y - wy);
    if (d < bd) { bd = d; best = key; }
  }
  return best;
}