// @ts-check
/**
 * Phase 5 PR2 — Outer / Inner / Sanctum wing zoning for room-and-hallway maps.
 *
 * Wings are axis-aligned bands along the map depth from the spawn edge:
 *   Outer  — spawn edges, safer looting, supply rooms
 *   Inner  — landmarks, keyed rooms, shortcuts
 *   Sanctum — far side: vaults, boss arena, deep hatch
 */

export const WING_IDS = ['outer', 'inner', 'sanctum'];

export const WING_META = {
  outer: { wingId: 'outer', wingName: 'Outer Wing', short: 'Outer' },
  inner: { wingId: 'inner', wingName: 'Inner Wing', short: 'Inner' },
  sanctum: { wingId: 'sanctum', wingName: 'Sanctum', short: 'Sanctum' },
};

/** Main connectors between wings should be this wide (tiles). */
export const WING_CONNECTOR_WIDTH = 4;

/**
 * Infer spawn-side from a room near the map edge.
 * @param {{ x: number, y: number, w: number, h: number }} spawnRoom
 * @param {number} W
 * @param {number} H
 * @returns {'n'|'e'|'s'|'w'}
 */
export function inferSpawnSide(spawnRoom, W, H) {
  if (!spawnRoom) return 'w';
  const cx = spawnRoom.x + spawnRoom.w / 2;
  const cy = spawnRoom.y + spawnRoom.h / 2;
  const dN = cy;
  const dS = H - cy;
  const dW = cx;
  const dE = W - cx;
  const min = Math.min(dN, dS, dW, dE);
  if (min === dN) return 'n';
  if (min === dS) return 's';
  if (min === dE) return 'e';
  return 'w';
}

/**
 * Build wing band rectangles for a map given spawn side.
 * Depth axis runs from spawn edge → opposite edge.
 *
 * @param {number} W
 * @param {number} H
 * @param {'n'|'e'|'s'|'w'} spawnSide
 * @returns {{
 *   spawnSide: string,
 *   bands: { outer: Rect, inner: Rect, sanctum: Rect },
 *   depthAxis: 'x'|'y',
 *   depthGrowing: boolean,
 * }}
 *
 * @typedef {{ x0: number, y0: number, x1: number, y1: number }} Rect
 */
export function buildWingLayout(W, H, spawnSide = 'w') {
  const margin = 2;
  /** @type {Rect} */
  let outer;
  /** @type {Rect} */
  let inner;
  /** @type {Rect} */
  let sanctum;
  let depthAxis = 'x';
  let depthGrowing = true;

  if (spawnSide === 'w' || spawnSide === 'e') {
    depthAxis = 'x';
    const usable = W - margin * 2;
    const a = Math.floor(usable / 3);
    const b = Math.floor(usable / 3);
    const c = usable - a - b;
    if (spawnSide === 'w') {
      depthGrowing = true;
      outer = { x0: margin, y0: margin, x1: margin + a, y1: H - margin };
      inner = { x0: margin + a, y0: margin, x1: margin + a + b, y1: H - margin };
      sanctum = { x0: margin + a + b, y0: margin, x1: margin + a + b + c, y1: H - margin };
    } else {
      depthGrowing = false;
      sanctum = { x0: margin, y0: margin, x1: margin + c, y1: H - margin };
      inner = { x0: margin + c, y0: margin, x1: margin + c + b, y1: H - margin };
      outer = { x0: margin + c + b, y0: margin, x1: margin + c + b + a, y1: H - margin };
    }
  } else {
    depthAxis = 'y';
    const usable = H - margin * 2;
    const a = Math.floor(usable / 3);
    const b = Math.floor(usable / 3);
    const c = usable - a - b;
    if (spawnSide === 'n') {
      depthGrowing = true;
      outer = { x0: margin, y0: margin, x1: W - margin, y1: margin + a };
      inner = { x0: margin, y0: margin + a, x1: W - margin, y1: margin + a + b };
      sanctum = { x0: margin, y0: margin + a + b, x1: W - margin, y1: margin + a + b + c };
    } else {
      depthGrowing = false;
      sanctum = { x0: margin, y0: margin, x1: W - margin, y1: margin + c };
      inner = { x0: margin, y0: margin + c, x1: W - margin, y1: margin + c + b };
      outer = { x0: margin, y0: margin + c + b, x1: W - margin, y1: margin + c + b + a };
    }
  }

  return {
    spawnSide,
    bands: { outer, inner, sanctum },
    depthAxis,
    depthGrowing,
  };
}

/**
 * @param {Rect} band
 * @param {number} w room width
 * @param {number} h room height
 * @returns {boolean}
 */
export function roomFitsInBand(band, w, h) {
  return (band.x1 - band.x0) >= w + 1 && (band.y1 - band.y0) >= h + 1;
}

/**
 * Random top-left placement attempt inside a wing band.
 * @param {Rect} band
 * @param {number} rw
 * @param {number} rh
 * @param {{ int: (a: number, b: number) => number }} rng
 * @returns {[number, number]|null}
 */
export function randomPointInBand(band, rw, rh, rng) {
  const maxX = band.x1 - rw;
  const maxY = band.y1 - rh;
  if (maxX < band.x0 || maxY < band.y0) return null;
  const x = rng.int(band.x0, Math.max(band.x0, maxX));
  const y = rng.int(band.y0, Math.max(band.y0, maxY));
  return [x, y];
}

/**
 * Which wing contains the center of a room footprint.
 * @param {number} cx
 * @param {number} cy
 * @param {ReturnType<typeof buildWingLayout>} layout
 * @returns {'outer'|'inner'|'sanctum'}
 */
export function wingAt(cx, cy, layout) {
  for (const id of WING_IDS) {
    const b = layout.bands[id];
    if (cx >= b.x0 && cx < b.x1 && cy >= b.y0 && cy < b.y1) return id;
  }
  // Fallback by depth fraction
  const { depthAxis, depthGrowing, bands } = layout;
  const outer = bands.outer;
  const sanctum = bands.sanctum;
  if (depthAxis === 'x') {
    if (depthGrowing) {
      if (cx < outer.x1) return 'outer';
      if (cx >= sanctum.x0) return 'sanctum';
      return 'inner';
    }
    if (cx >= outer.x0) return 'outer';
    if (cx < sanctum.x1) return 'sanctum';
    return 'inner';
  }
  if (depthGrowing) {
    if (cy < outer.y1) return 'outer';
    if (cy >= sanctum.y0) return 'sanctum';
    return 'inner';
  }
  if (cy >= outer.y0) return 'outer';
  if (cy < sanctum.y1) return 'sanctum';
  return 'inner';
}

/**
 * Tag a placed room with wing metadata.
 * @param {{ x: number, y: number, w: number, h: number }} room
 * @param {ReturnType<typeof buildWingLayout>} layout
 * @param {string} [forcedWing]
 */
export function assignRoomWing(room, layout, forcedWing = null) {
  const cx = room.x + room.w / 2;
  const cy = room.y + room.h / 2;
  const wingId = forcedWing && WING_META[forcedWing] ? forcedWing : wingAt(cx, cy, layout);
  const meta = WING_META[wingId] || WING_META.inner;
  room.wingId = meta.wingId;
  room.wingName = meta.wingName;
  return room;
}

/**
 * Preferred wing for a room type / landmark.
 * @param {string} roomType
 * @param {string} [landmarkWing]
 */
export function preferredWingForRoom(roomType, landmarkWing = null) {
  if (landmarkWing && WING_META[landmarkWing]) return landmarkWing;
  if (roomType === 'spawn' || roomType === 'waypoint' || roomType === 'supply_locker' || roomType === 'ammo_depot') {
    return 'outer';
  }
  if (roomType === 'boss' || roomType === 'hatch' || roomType === 'vault') return 'sanctum';
  if (
    roomType === 'armory'
    || roomType === 'arcane_shrine'
    || roomType === 'breach'
    || roomType === 'foreman_office'
    || roomType === 'heart_tree'
    || roomType === 'reliquary'
  ) {
    return 'inner';
  }
  return null; // any
}

/**
 * Whether two rooms sit in different wings (connector should be wide).
 * @param {{ wingId?: string }} a
 * @param {{ wingId?: string }} b
 */
export function isCrossWing(a, b) {
  return !!(a?.wingId && b?.wingId && a.wingId !== b.wingId);
}

/**
 * Minimap / HUD label for a wing id.
 * @param {string} wingId
 */
export function wingLabel(wingId) {
  return WING_META[wingId]?.wingName || 'Inner Wing';
}

/**
 * Summarize wings present on a generated level (for tests / HUD).
 * @param {Array<{ wingId?: string, type?: string, roomType?: string, landmarkName?: string }>} placedRooms
 */
export function summarizeWings(placedRooms = []) {
  const present = new Set();
  const landmarks = [];
  for (const p of placedRooms) {
    if (p.wingId) present.add(p.wingId);
    const name = p.landmarkName || null;
    if (name) landmarks.push({ name, wingId: p.wingId, type: p.type || p.roomType });
  }
  return {
    wings: WING_IDS.filter((id) => present.has(id)),
    hasAllWings: WING_IDS.every((id) => present.has(id)),
    landmarks,
  };
}
