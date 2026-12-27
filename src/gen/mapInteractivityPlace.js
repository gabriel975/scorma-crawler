// @ts-check
/**
 * Phase 5 PR3 — place cover, explosives, biome traps, shortcuts, hazard markers.
 * Pure placement helpers for rooms.js (no Phaser).
 */
import {
  coverDefForBiome,
  explosiveDefForBiome,
  trapDefForBiome,
  shortcutDefsForBiome,
  hazardDefForBiome,
  normalizeBiome,
} from '../systems/mapInteractivity.js';

const T = { FLOOR: 0, WALL: 1, WATER: 2, CRACK: 3, VAULT_DOOR: 4, VAULT_FLOOR: 5, RUBBLE: 6, PAD: 7 };

/**
 * @param {object} opts
 * @param {Uint8Array|number[]} opts.grid
 * @param {number} opts.W
 * @param {number} opts.H
 * @param {string} opts.biomeId
 * @param {any} opts.rng
 * @param {Array} opts.placedRooms
 * @param {Array} opts.props
 * @param {Array} opts.spawns
 * @param {Set<string>} [opts.avoid]
 */
export function placeBiomeInteractivity(opts) {
  const {
    grid, W, H, biomeId, rng, placedRooms = [], props = [], spawns = [],
  } = opts;
  const biome = normalizeBiome(biomeId);
  if (!biome || !grid) {
    return {
      cover: [], explosives: [], biomeTraps: [], shortcuts: [],
      hazardMarkers: [], hazardSafe: [], props,
    };
  }

  const idx = (x, y) => y * W + x;
  const inb = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  const isFloor = (x, y) => inb(x, y) && (grid[idx(x, y)] === T.FLOOR || grid[idx(x, y)] === T.PAD || grid[idx(x, y)] === T.RUBBLE || grid[idx(x, y)] === T.VAULT_FLOOR);
  const isWall = (x, y) => inb(x, y) && grid[idx(x, y)] === T.WALL;
  const avoid = new Set(opts.avoid || []);
  for (const s of spawns) {
    if (Array.isArray(s)) avoid.add(`${s[0]},${s[1]}`);
    else if (s && s.x != null) avoid.add(`${s.x},${s.y}`);
  }
  for (const p of props) avoid.add(`${p.x},${p.y}`);

  const wingOf = (x, y) => {
    for (const r of placedRooms) {
      if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return r.wingId || null;
    }
    return null;
  };

  const roomMask = opts.roomMask || null;
  const doorTiles = opts.doorTiles || null;
  const besideDoor = (x, y) => {
    if (!doorTiles) return false;
    if (doorTiles.has(`${x},${y}`)) return true;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      if (doorTiles.has(`${x + dx},${y + dy}`)) return true;
    }
    return false;
  };
  const inRoom = (x, y) => !roomMask || !!roomMask[y * W + x];

  const pickFloors = (pred, n, tries = 400) => {
    const out = [];
    for (let i = 0; i < tries && out.length < n; i++) {
      const x = 2 + (rng.int ? rng.int(0, W - 4) : Math.floor(rng.next() * (W - 4)));
      const y = 2 + (rng.int ? rng.int(0, H - 4) : Math.floor(rng.next() * (H - 4)));
      if (!isFloor(x, y) || avoid.has(`${x},${y}`)) continue;
      if (pred && !pred(x, y)) continue;
      avoid.add(`${x},${y}`);
      out.push([x, y]);
    }
    return out;
  };
  const pickRoomProps = (pred, n, tries = 400) => pickFloors((x, y) => (
    inRoom(x, y) && !besideDoor(x, y) && (!pred || pred(x, y))
  ), n, tries);

  // --- Cover & explosives from dedicated placements (+ convert some props) ---
  const coverDef = coverDefForBiome(biome);
  const expDef = explosiveDefForBiome(biome);
  const cover = [];
  const explosives = [];
  let cid = 0;
  let xid = 0;

  const coverCount = 8 + (rng.int ? rng.int(0, 5) : 3);
  for (const [x, y] of pickRoomProps(() => true, coverCount)) {
    cover.push({
      id: `cv${cid++}`,
      x, y,
      kind: coverDef.kind,
      hp: coverDef.hp,
    });
  }

  const expCount = 5 + (rng.int ? rng.int(0, 3) : 2);
  for (const [x, y] of pickRoomProps((x, y) => wingOf(x, y) !== 'sanctum' || rng.chance?.(0.4), expCount)) {
    explosives.push({
      id: `xp${xid++}`,
      x, y,
      kind: expDef.kind,
    });
  }

  // --- Biome traps ---
  const trapDef = trapDefForBiome(biome);
  const biomeTraps = [];
  const trapCount = 4 + (rng.int ? rng.int(0, 3) : 2);
  let tid = 0;
  for (const [x, y] of pickFloors((x, y) => {
    const w = wingOf(x, y);
    return w === 'inner' || w === 'outer' || w === 'sanctum';
  }, trapCount)) {
    biomeTraps.push({ id: `bt${tid++}`, x, y, kind: trapDef.kind });
  }

  // --- Shortcuts: thin walls between floors (optional cut-throughs) ---
  const shortcuts = [];
  const thinWalls = [];
  for (let y = 2; y < H - 2; y++) {
    for (let x = 2; x < W - 2; x++) {
      if (!isWall(x, y)) continue;
      const ns = isFloor(x, y - 1) && isFloor(x, y + 1);
      const ew = isFloor(x - 1, y) && isFloor(x + 1, y);
      if (!ns && !ew) continue;
      // Skip if either side is a vault floor (keyed rooms)
      const sides = ns
        ? [[x, y - 1], [x, y + 1]]
        : [[x - 1, y], [x + 1, y]];
      if (sides.some(([sx, sy]) => grid[idx(sx, sy)] === T.VAULT_FLOOR)) continue;
      const w0 = wingOf(sides[0][0], sides[0][1]);
      const w1 = wingOf(sides[1][0], sides[1][1]);
      thinWalls.push({
        x, y, ns, ew, w0, w1,
        crossWing: w0 && w1 && w0 !== w1,
      });
    }
  }
  rng.shuffle?.(thinWalls);
  if (!rng.shuffle && thinWalls.length) {
    for (let i = thinWalls.length - 1; i > 0; i--) {
      const j = Math.floor((rng.next?.() ?? Math.random()) * (i + 1));
      [thinWalls[i], thinWalls[j]] = [thinWalls[j], thinWalls[i]];
    }
  }

  const defs = shortcutDefsForBiome(biome);
  let sid = 0;
  const usedWalls = new Set();
  for (const def of defs) {
    let candidate = null;
    if (def.opens === 'one_way') {
      candidate = thinWalls.find((tw) => !usedWalls.has(`${tw.x},${tw.y}`) && tw.crossWing
        && ((tw.w0 === 'inner' && tw.w1 === 'outer') || (tw.w0 === 'outer' && tw.w1 === 'inner')));
    } else if (def.opens === 'breach') {
      candidate = thinWalls.find((tw) => !usedWalls.has(`${tw.x},${tw.y}`) && (tw.w0 === 'inner' || tw.w1 === 'inner'));
    } else {
      candidate = thinWalls.find((tw) => !usedWalls.has(`${tw.x},${tw.y}`) && (tw.w0 === 'inner' || tw.w1 === 'inner' || tw.crossWing));
    }
    if (!candidate) {
      candidate = thinWalls.find((tw) => !usedWalls.has(`${tw.x},${tw.y}`));
    }
    if (!candidate) continue;
    usedWalls.add(`${candidate.x},${candidate.y}`);
    // Optionally include a 2nd adjacent wall tile for a wider door
    const tiles = [[candidate.x, candidate.y]];
    if (candidate.ns && isWall(candidate.x + 1, candidate.y) && isFloor(candidate.x + 1, candidate.y - 1) && isFloor(candidate.x + 1, candidate.y + 1)) {
      tiles.push([candidate.x + 1, candidate.y]);
      usedWalls.add(`${candidate.x + 1},${candidate.y}`);
    } else if (candidate.ew && isWall(candidate.x, candidate.y + 1) && isFloor(candidate.x - 1, candidate.y + 1) && isFloor(candidate.x + 1, candidate.y + 1)) {
      tiles.push([candidate.x, candidate.y + 1]);
      usedWalls.add(`${candidate.x},${candidate.y + 1}`);
    }

    // Interact point on Inner-side floor for one-way / switches
    let ix = candidate.x;
    let iy = candidate.y;
    const preferInner = (sx, sy) => wingOf(sx, sy) === 'inner' || wingOf(sx, sy) === 'sanctum';
    if (candidate.ns) {
      const a = [candidate.x, candidate.y - 1];
      const b = [candidate.x, candidate.y + 1];
      [ix, iy] = preferInner(a[0], a[1]) ? a : (preferInner(b[0], b[1]) ? b : a);
    } else {
      const a = [candidate.x - 1, candidate.y];
      const b = [candidate.x + 1, candidate.y];
      [ix, iy] = preferInner(a[0], a[1]) ? a : (preferInner(b[0], b[1]) ? b : a);
    }
    avoid.add(`${ix},${iy}`);

    shortcuts.push({
      id: `sc${sid++}`,
      kind: def.kind,
      opens: def.opens,
      label: def.label,
      interactTex: def.interactTex,
      gateToward: def.gateToward || 'outer',
      x: ix,
      y: iy,
      tiles,
      open: false,
    });
  }

  // --- Hazard markers ---
  const hazardDef = hazardDefForBiome(biome);
  const hazardMarkers = [];
  const hazardSafe = [];
  if (hazardDef?.id === 'slag_surge') {
    for (const [x, y] of pickFloors((x, y) => wingOf(x, y) === 'outer' || wingOf(x, y) === 'inner', 14)) {
      hazardMarkers.push({ kind: 'slag_lane', x, y });
    }
    // Raised walkways / grated bridges = safe
    for (const [x, y] of pickFloors(() => true, 8)) {
      hazardSafe.push([x, y]);
    }
  } else if (hazardDef?.id === 'spore_bloom') {
    for (const [x, y] of pickFloors((x, y) => wingOf(x, y) !== 'sanctum', 5)) {
      hazardMarkers.push({ kind: 'spore_vent', x, y });
    }
  } else if (hazardDef?.id === 'magma_tremors') {
    for (const [x, y] of pickFloors(() => true, 12)) {
      hazardMarkers.push({ kind: 'lava_crack', x, y });
    }
  } else if (hazardDef?.id === 'astral_rift') {
    for (const [x, y] of pickFloors((x, y) => wingOf(x, y) === 'inner' || wingOf(x, y) === 'sanctum', 4)) {
      hazardMarkers.push({ kind: 'astral_rift', x, y });
    }
    for (const [x, y] of pickFloors(() => true, 10)) {
      hazardSafe.push([x, y]);
    }
  }

  return {
    cover, explosives, biomeTraps, shortcuts, hazardMarkers, hazardSafe, props,
  };
}
