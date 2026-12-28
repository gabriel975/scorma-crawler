import { Rng } from '../systems/rng.js';
import { ENEMIES, BIOME_ELITES } from '../data/enemies.js';
import { LORE } from '../data/lore.js';
import {
  ROOM_TEMPLATES,
  normalizeTemplate,
  templatesOfType,
  RT,
} from '../data/roomTemplates.js';
import { landmarksForBiome } from '../data/landmarks.js';
import { resolveBiomeId, legacyQuestBiomeId } from '../data/biomes.js';
import {
  buildWingLayout,
  inferSpawnSide,
  randomPointInBand,
  assignRoomWing,
  preferredWingForRoom,
  isCrossWing,
  WING_CONNECTOR_WIDTH,
  WING_META,
} from './wings.js';
import { placeBiomeInteractivity } from './mapInteractivityPlace.js';
import { buildPropForbidden, clearPropsFromPassages, clearInteractivesFromPassages, propSpotAllowed } from './propClearance.js';

// Mirror cave.js tile ids (avoid circular import with cave.js).
const T = { FLOOR: 0, WALL: 1, WATER: 2, CRACK: 3, VAULT_DOOR: 4, VAULT_FLOOR: 5, RUBBLE: 6, PAD: 7 };

/** Rebuild the Foreman Office furniture after passage clearance so rotation cannot scatter it. */
function arrangeForemanOffices(props, ctx) {
  const { grid, W, H, roomMask, doorTiles, placed, containers } = ctx;
  const forbidden = buildPropForbidden(grid, W, H, roomMask, doorTiles);
  const solidAt = (x, y) => x < 0 || y < 0 || x >= W || y >= H || isSolid(grid[y * W + x]);
  for (const room of placed) {
    if (room.roomType !== 'foreman_office') continue;
    for (let i = props.length - 1; i >= 0; i--) {
      const p = props[i];
      if (p.x >= room.x && p.x < room.x + room.w && p.y >= room.y && p.y < room.y + room.h) props.splice(i, 1);
    }
    const taken = new Set([
      ...props.map((p) => `${p.x},${p.y}`),
      ...(containers || []).map((c) => `${c.x},${c.y}`),
    ]);
    const floor = [];
    const deskWalls = [];
    for (let y = room.y + 1; y < room.y + room.h - 1; y++) {
      for (let x = room.x + 1; x < room.x + room.w - 1; x++) {
        const t = grid[y * W + x];
        if (t === T.WALL) deskWalls.push({ x, y });
        else if ((t === T.FLOOR || t === T.PAD || t === T.RUBBLE) && propSpotAllowed(x, y, forbidden, roomMask, W) && !taken.has(`${x},${y}`)) {
          floor.push({ x, y });
        }
      }
    }
    if (!floor.length) continue;
    const block = deskWalls.length
      ? {
        x: deskWalls.reduce((s, p) => s + p.x, 0) / deskWalls.length,
        y: deskWalls.reduce((s, p) => s + p.y, 0) / deskWalls.length,
      }
      : { x: room.x + room.w / 2, y: room.y + room.h / 2 };
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    let front = dirs[0];
    let frontScore = -1;
    for (const [dx, dy] of dirs) {
      let score = 0;
      for (const wall of deskWalls) {
        const nx = Math.round(wall.x + dx);
        const ny = Math.round(wall.y + dy);
        if (floor.some((s) => s.x === nx && s.y === ny)) score += 3;
        if (floor.some((s) => s.x === nx + dx && s.y === ny + dy)) score += 1;
      }
      if (score > frontScore) {
        frontScore = score;
        front = [dx, dy];
      }
    }
    const [fx, fy] = front;
    const sx = -fy;
    const sy = fx;
    const free = new Map(floor.map((s) => [`${s.x},${s.y}`, s]));
    const takeAt = (x, y) => {
      const key = `${x},${y}`;
      const spot = free.get(key);
      if (!spot) return null;
      free.delete(key);
      const idx = floor.findIndex((s) => s.x === x && s.y === y);
      if (idx >= 0) floor.splice(idx, 1);
      return spot;
    };
    const takeBest = (rank) => {
      let best = null;
      let bestScore = Infinity;
      for (const spot of free.values()) {
        const score = rank(spot);
        if (score < bestScore) {
          bestScore = score;
          best = spot;
        }
      }
      return best ? takeAt(best.x, best.y) : null;
    };
    const put = (kind, spot, extra = null) => {
      if (!spot) return null;
      const prop = extra ? { x: spot.x, y: spot.y, kind, ...extra } : { x: spot.x, y: spot.y, kind };
      props.push(prop);
      taken.add(`${spot.x},${spot.y}`);
      return prop;
    };
    const besideBlock = (s) => deskWalls.some((w) => Math.abs(w.x - s.x) + Math.abs(w.y - s.y) === 1);
    const frontOfBlock = (s) => (s.x - block.x) * fx + (s.y - block.y) * fy;
    const openAround = (x, y) => [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => free.has(`${x + dx},${y + dy}`)).length;
    const deskRank = (s) => (besideBlock(s) ? 0 : 8) + (frontOfBlock(s) > 0.1 ? 0 : 4) + Math.hypot(s.x - block.x, s.y - block.y) - openAround(s.x, s.y) * 0.2;
    const deskA = takeBest(deskRank);
    const deskB = deskA
      ? (takeAt(deskA.x + sx, deskA.y + sy) || takeAt(deskA.x - sx, deskA.y - sy) || takeBest((s) => Math.hypot(s.x - deskA.x, s.y - deskA.y) * 4 + deskRank(s)))
      : takeBest(deskRank);
    put('desk', deskA);
    put('desk', deskB);
    const desks = [deskA, deskB].filter(Boolean);
    const deskCenter = desks.length
      ? { x: desks.reduce((n, d) => n + d.x, 0) / desks.length, y: desks.reduce((n, d) => n + d.y, 0) / desks.length }
      : block;
    const adjacentToDesk = (s) => desks.some((d) => Math.abs(d.x - s.x) + Math.abs(d.y - s.y) === 1);
    const chairSpot = takeBest((s) => {
      const front = (s.x - deskCenter.x) * fx + (s.y - deskCenter.y) * fy;
      return (adjacentToDesk(s) ? 0 : 20) + (front > 0.1 ? 0 : 8) + Math.hypot(s.x - deskCenter.x, s.y - deskCenter.y);
    });
    let facing = 's';
    if (chairSpot && desks.length) {
      const target = desks.slice().sort((a, b) => Math.hypot(a.x - chairSpot.x, a.y - chairSpot.y) - Math.hypot(b.x - chairSpot.x, b.y - chairSpot.y))[0];
      const dx = target.x - chairSpot.x;
      const dy = target.y - chairSpot.y;
      facing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'e' : 'w') : (dy > 0 ? 's' : 'n');
    }
    put('chair', chairSpot, { facing });
    const besideDesk = (sign) => takeBest((s) => {
      const side = (s.x - deskCenter.x) * sx * sign + (s.y - deskCenter.y) * sy * sign;
      return (adjacentToDesk(s) ? 0 : 100) + (side > 0.1 ? 0 : 6) + Math.hypot(s.x - deskCenter.x, s.y - deskCenter.y);
    });
    const papersBeside = besideDesk(1);
    const lampBeside = papersBeside && adjacentToDesk(papersBeside) ? besideDesk(-1) : null;
    if (papersBeside && adjacentToDesk(papersBeside)) put('papers', papersBeside);
    else if (deskA) props.push({ x: deskA.x, y: deskA.y, kind: 'papers', onDesk: true });
    if (lampBeside && adjacentToDesk(lampBeside)) put('office_lamp', lampBeside);
    else {
      const host = (deskB && (!papersBeside || deskB.x !== papersBeside.x || deskB.y !== papersBeside.y)) ? deskB : deskA;
      if (host) props.push({ x: host.x, y: host.y, kind: 'office_lamp', onDesk: true });
    }
    const wallish = (s) => solidAt(s.x - 1, s.y) || solidAt(s.x + 1, s.y) || solidAt(s.x, s.y - 1) || solidAt(s.x, s.y + 1);
    const wallRank = (s) => Math.hypot(s.x - block.x, s.y - block.y);
    put('bookshelf', takeBest((s) => (wallish(s) ? 0 : 6) + wallRank(s)));
    put('bookshelf', takeBest((s) => (wallish(s) ? 0 : 6) - wallRank(s)));
    put('files', takeBest((s) => (wallish(s) ? 0 : 6) + wallRank(s)));
    put('files', takeBest((s) => (wallish(s) ? 0 : 6) + wallRank(s) + 0.01));
  }
}
const isSolid = (t) => t === T.WALL || t === T.CRACK || t === T.VAULT_DOOR;
// Jammed doors (CRACK) are passable for reachability planning.
const blocksReach = (t) => t === T.WALL || t === T.VAULT_DOOR;

export const ROOM_EMPTY = RT.EMPTY;

const FAMILY_TYPES = {
  undead: ['zombie', 'zombie', 'skeleton_archer', 'wraith'],
  machines: ['drone', 'drone', 'turret', 'golem'],
  beasts: ['crawler', 'crawler', 'hound', 'swarm'],
  cultists: ['cult_gunner', 'cult_gunner', 'cult_caster'],
};

const FOUNDRY_SPECIALS = ['ammo_depot', 'collapsed_shaft', 'foreman_office'];
const CONSERVATORY_SPECIALS = ['nest_chamber', 'glowshroom_grotto', 'overgrown_armory', 'heart_tree'];
const CATACOMBS_SPECIALS = ['crypt_candles', 'offering_altar', 'reliquary'];

// Observatory dials/chart are placed via buildQuestData walk fallbacks so the
// 19×19 Archon boss arena is never crowded out of the sanctum wing.
const SPECIAL_BY_BIOME = {
  foundry: FOUNDRY_SPECIALS,
  conservatory: CONSERVATORY_SPECIALS,
  catacombs: CATACOMBS_SPECIALS,
  observatory: [],
  mines: FOUNDRY_SPECIALS,
  roots: CONSERVATORY_SPECIALS,
  tombs: CATACOMBS_SPECIALS,
};

const QUEST_HELPERS = {
  foundry: ['power_switch', 'power_switch', 'power_switch'],
  conservatory: [],
  catacombs: ['seal_plate', 'seal_plate', 'seal_plate', 'plaque'],
  observatory: [],
  mines: ['power_switch', 'power_switch', 'power_switch'],
  roots: [],
  tombs: ['seal_plate', 'seal_plate', 'seal_plate', 'plaque'],
};

/** Special room types only valid in a given biome (editor name inference). */
const SPECIAL_TYPE_BIOMES = {
  ammo_depot: ['mines', 'foundry'],
  collapsed_shaft: ['mines', 'foundry'],
  foreman_office: ['mines', 'foundry'],
  nest_chamber: ['roots', 'conservatory'],
  glowshroom_grotto: ['roots', 'conservatory'],
  overgrown_armory: ['roots', 'conservatory'],
  heart_tree: ['roots', 'conservatory'],
  crypt_candles: ['tombs', 'catacombs'],
  offering_altar: ['tombs', 'catacombs'],
  reliquary: ['tombs', 'catacombs'],
  power_switch: ['mines', 'foundry'],
  seal_plate: ['tombs', 'catacombs'],
  plaque: ['tombs', 'catacombs'],
  orrery_dial: ['observatory'],
  star_chart: ['observatory'],
  fractured_archive: ['observatory'],
  landmark: ['foundry', 'conservatory', 'catacombs', 'observatory', 'mines', 'roots', 'tombs'],
};

/** Infer roomType from editor preset name when missing. biomeId scopes specials. */
export function inferRoomType(preset, biomeId = null) {
  if (preset.roomType) {
    const allowed = SPECIAL_TYPE_BIOMES[preset.roomType];
    if (biomeId && allowed && !allowed.includes(biomeId)) {
      // Keep as weapon-eligible normal when a biome-locked special is used elsewhere.
      if (preset.roomType === 'overgrown_armory' || preset.roomType === 'foreman_office') {
        preset.weaponEligible = true;
      }
      return 'normal';
    }
    return preset.roomType;
  }
  const n = String(preset.name || preset.id || '').toLowerCase();
  const rules = [
    [/spawn|entrance/, 'spawn', null],
    [/waypoint|extract|lift/, 'waypoint', null],
    [/hatch/, 'hatch', null],
    [/vault|locked/, 'vault', null],
    [/breach|break/, 'breach', null],
    [/boss|arena/, 'boss', null],
    [/ammo|depot/, 'ammo_depot', ['mines', 'foundry']],
    [/collapsed|shaft/, 'collapsed_shaft', ['mines', 'foundry']],
    [/foreman|office/, 'foreman_office', ['mines', 'foundry']],
    [/nest/, 'nest_chamber', ['roots', 'conservatory']],
    [/glow|grotto/, 'glowshroom_grotto', ['roots', 'conservatory']],
    [/armory|armoury/, 'overgrown_armory', ['roots', 'conservatory']],
    [/heart|tree/, 'heart_tree', ['roots', 'conservatory']],
    [/crypt|candle/, 'crypt_candles', ['tombs', 'catacombs']],
    [/offering|altar/, 'offering_altar', ['tombs', 'catacombs']],
    [/reliquary|relic/, 'reliquary', ['tombs', 'catacombs']],
    [/power|switch/, 'power_switch', ['mines', 'foundry']],
    [/seal|plate/, 'seal_plate', ['tombs', 'catacombs']],
    [/plaque|order/, 'plaque', ['tombs', 'catacombs']],
    [/landmark/, 'landmark', null],
  ];
  for (const [re, type, biomes] of rules) {
    if (!re.test(n)) continue;
    if (biomes && biomeId && !biomes.includes(biomeId)) {
      if (type === 'overgrown_armory' || type === 'foreman_office') preset.weaponEligible = true;
      return 'normal';
    }
    return type;
  }
  return 'normal';
}

/** Rotate 0/90/180/270 and optional flipX. */
export function transformPreset(preset, rot, flipX) {
  const srcW = preset.w;
  const srcH = preset.h;
  const cells = [];
  for (let y = 0; y < srcH; y++)
    for (let x = 0; x < srcW; x++) cells.push({ x, y, t: preset.grid[y * srcW + x] });

  const mapPoint = (x, y) => {
    let nx = flipX ? srcW - 1 - x : x;
    let ny = y;
    let w = srcW;
    let h = srcH;
    for (let r = 0; r < rot; r++) {
      const tx = ny;
      const ty = w - 1 - nx;
      nx = tx;
      ny = ty;
      const tw = h;
      h = w;
      w = tw;
    }
    return [nx, ny, w, h];
  };

  let outW = srcW;
  let outH = srcH;
  if (rot % 2 === 1) {
    outW = srcH;
    outH = srcW;
  }
  const grid = new Array(outW * outH).fill(ROOM_EMPTY);
  for (const c of cells) {
    const [nx, ny] = mapPoint(c.x, c.y);
    grid[ny * outW + nx] = c.t;
  }

  const mapDir = (dir) => {
    // Point transform is 90° CCW (y-down); rotate facing the same way (n→w→s→e).
    const order = ['n', 'e', 's', 'w'];
    let i = order.indexOf(dir);
    if (i < 0) i = 0;
    if (flipX) i = i === 1 ? 3 : i === 3 ? 1 : i;
    i = (i + 3 * (rot & 3)) % 4;
    return order[i];
  };

  const doors = (preset.doors || []).map((d) => {
    const [x, y] = mapPoint(d.x, d.y);
    return { x, y, dir: mapDir(d.dir || 'n') };
  });
  const remapList = (list) => (list || []).map((it) => {
    const [x, y] = mapPoint(it.x ?? it[0], it.y ?? it[1]);
    if (Array.isArray(it)) return [x, y];
    return { ...it, x, y };
  });
  const spots = preset.spots || {};
  return {
    ...preset,
    w: outW,
    h: outH,
    grid,
    doors,
    spots: {
      containers: remapList(spots.containers),
      quest: remapList(spots.quest),
      props: remapList(spots.props),
      lights: remapList(spots.lights),
      spawns: remapList(spots.spawns),
      weaponEligible: !!spots.weaponEligible,
    },
    containers: remapList(preset.containers),
    props: remapList(preset.props),
    enemies: remapList(preset.enemies),
    exits: remapList(preset.exits),
    spawns: (preset.spawns || spots.spawns || []).map((s) => {
      const pt = Array.isArray(s) ? s : [s.x, s.y];
      const [x, y] = mapPoint(pt[0], pt[1]);
      return [x, y];
    }),
  };
}

function variantsFor(preset, rng) {
  const out = [];
  const rots = preset.allowRotate === false ? [0] : [0, 1, 2, 3];
  const flips = preset.allowFlip === false ? [false] : [false, true];
  for (const rot of rots) for (const flipX of flips) out.push(transformPreset(preset, rot, flipX));
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function normalizePresetGrid(preset, biomeId = null) {
  const copy = { ...preset };
  const roomType = inferRoomType(copy, biomeId);
  const withType = {
    ...copy,
    roomType,
    weaponEligible: !!(copy.weaponEligible || copy.spots?.weaponEligible),
  };
  const grid = withType.grid;
  if (Array.isArray(grid) && !(grid.length && Array.isArray(grid[0]))) {
    return normalizeTemplate(withType);
  }
  if (grid instanceof Uint8Array) {
    return normalizeTemplate({ ...withType, grid: Array.from(grid) });
  }
  if (grid && grid.encoding === 'rle-b64') {
    const bin = atob(grid.data);
    const out = new Array(grid.length || (withType.w * withType.h));
    let o = 0;
    for (let i = 0; i + 1 < bin.length; i += 2) {
      const v = bin.charCodeAt(i);
      const n = bin.charCodeAt(i + 1);
      for (let k = 0; k < n && o < out.length; k++) out[o++] = v;
    }
    return normalizeTemplate({ ...withType, grid: out });
  }
  return normalizeTemplate(withType);
}

function pickTemplate(type, biomeId, rng, usedIds) {
  let pool = templatesOfType(type).filter((t) => (t.biomeWeights?.[biomeId] ?? 0) > 0);
  if (!pool.length) pool = templatesOfType(type);
  if (!pool.length) return null;
  const fresh = pool.filter((t) => !usedIds.has(t.id));
  const list = fresh.length ? fresh : pool;
  return list[rng.int(0, list.length - 1)];
}

/**
 * Room-and-hallway dungeon generation. Default for all biomes.
 * Deterministic from seed. Editor presets merge into the template stamp pipeline.
 */
export function generateRoomsLevel({ seed, biome, hasBoss, players = 1, G, presets = [], eliteMul = 1 }) {
  const R = G.roomMode || {};
  const targetRooms = Math.max(18, R.roomCount ?? 28);
  const minNormals = Math.max(6, R.minNormalRooms ?? 10);
  // Canonical biome id (legacy mines/roots/tombs → foundry/conservatory/catacombs).
  const biomeKey = resolveBiomeId(biome?.id || biome);
  const questBiomeKey = legacyQuestBiomeId(biomeKey) || biomeKey;
  // Tighter footprint: more rooms on a smaller canvas (Round 4).
  const mapScale = Math.max(0.85, 0.62 + targetRooms / 55);
  const W = Math.round(biome.size * mapScale);
  const H = Math.round(biome.size * mapScale);
  const editorPresets = (presets || []).map((p) => normalizePresetGrid(p, biomeKey));
  /** @type {ReturnType<typeof buildWingLayout>|null} */
  let wingLayout = null;
  const rng = new Rng(seed);
  const wingBandPlace = (wingId) => (preset) => {
    if (!wingLayout || !wingId || !wingLayout.bands[wingId]) return null;
    return randomPointInBand(wingLayout.bands[wingId], preset.w, preset.h, rng);
  };
  // Larger biomes need more edge margin so wing bands don't hug the border
  // (border-hugging doors create stub alcoves that fail dead-end validators).
  const pad = Math.max(biomeKey === 'observatory' ? 5 : 3, R.padding ?? 4);
  const grid = new Uint8Array(W * H);
  grid.fill(T.WALL);
  const roomMask = new Uint8Array(W * H);
  const doorOpen = new Uint8Array(W * H);
  const idx = (x, y) => y * W + x;
  const inb = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  const usedIds = new Set();
  const placed = [];

  const edgeMargin = biomeKey === 'observatory' ? 4 : 2;
  function overlaps(x, y, w, h) {
    for (const p of placed) {
      if (x < p.x + p.w + pad && x + w + pad > p.x && y < p.y + p.h + pad && y + h + pad > p.y) return true;
    }
    return x < edgeMargin || y < edgeMargin || x + w >= W - edgeMargin || y + h >= H - edgeMargin;
  }

  /**
   * Tiles that form a doorway span along the wall (primary + one adjacent).
   * openDoorway carves these as floor; locked rooms must seal every tile in the span
   * so players cannot walk around a single door/lock in a 2-wide opening.
   */
  function doorwaySpanTiles(wx, wy, dir) {
    const tiles = [[wx, wy]];
    if (!inb(wx, wy)) return tiles;
    const along = (dir === 'n' || dir === 's')
      ? [[1, 0], [-1, 0]]
      : [[0, 1], [0, -1]];
    for (const [dx, dy] of along) {
      const nx = wx + dx;
      const ny = wy + dy;
      if (!inb(nx, ny) || !roomMask[idx(nx, ny)]) continue;
      tiles.push([nx, ny]);
      break;
    }
    return tiles;
  }

  /** Mark a 2-tile-wide doorway on the room perimeter. */
  function openDoorway(wx, wy, dir) {
    const tiles = doorwaySpanTiles(wx, wy, dir);
    for (const [tx, ty] of tiles) {
      grid[idx(tx, ty)] = T.FLOOR;
      doorOpen[idx(tx, ty)] = 1;
      roomMask[idx(tx, ty)] = 1;
    }
    return tiles;
  }

  /** Stamp a blocking door tile across the full doorway span. */
  function sealDoorwaySpan(wx, wy, dir, tile) {
    const tiles = doorwaySpanTiles(wx, wy, dir);
    for (const [tx, ty] of tiles) {
      grid[idx(tx, ty)] = tile;
      doorOpen[idx(tx, ty)] = 0;
    }
    return tiles;
  }

  function stamp(preset, x, y, meta = {}) {
    for (let ly = 0; ly < preset.h; ly++)
      for (let lx = 0; lx < preset.w; lx++) {
        const t = preset.grid[ly * preset.w + lx];
        if (t === ROOM_EMPTY) continue;
        const gx = x + lx;
        const gy = y + ly;
        if (!inb(gx, gy)) continue;
        // Map template tiles: only FLOOR/WALL/WATER from templates; specials stamped later.
        let tile = t;
        if (t === RT.FLOOR) tile = T.FLOOR;
        else if (t === RT.WALL) tile = T.WALL;
        else if (t === RT.WATER) tile = T.WATER;
        grid[idx(gx, gy)] = tile;
        roomMask[idx(gx, gy)] = 1;
      }
    const allDoors = (preset.doors || []).map((d) => ({ wx: x + d.x, wy: y + d.y, dir: d.dir || 'n', lx: d.x, ly: d.y }));
    let doors = allDoors.slice();
    // Spawn rooms: keep only 1-2 doorways; seal the rest as walls.
    if ((meta.roomType || preset.roomType) === 'spawn' && doors.length > 2) {
      rng.shuffle(doors);
      doors = doors.slice(0, rng.int(1, 2));
    }
    const keep = new Set(doors.map((d) => `${d.wx},${d.wy}`));
    for (const d of allDoors) {
      if (!inb(d.wx, d.wy)) continue;
      if (keep.has(`${d.wx},${d.wy}`)) {
        // Doorways are 2 tiles wide along the wall.
        openDoorway(d.wx, d.wy, d.dir);
      } else {
        grid[idx(d.wx, d.wy)] = T.WALL;
        doorOpen[idx(d.wx, d.wy)] = 0;
        roomMask[idx(d.wx, d.wy)] = 1;
      }
    }
    const spots = preset.spots || {};
    const roomType = meta.roomType || preset.roomType || 'normal';
    const entry = {
      x, y, w: preset.w, h: preset.h, doors,
      presetName: preset.name,
      roomType,
      id: meta.id || `${preset.roomType || 'room'}_${placed.length}`,
      weaponEligible: !!(spots.weaponEligible || meta.weaponEligible || preset.weaponEligible),
      landmarkName: meta.landmarkName || preset.landmarkName || null,
      wing: meta.wing || preset.wing || null,
      spots: {
        containers: (spots.containers || []).map((c) => ({ ...c, x: x + c.x, y: y + c.y })),
        quest: (spots.quest || []).map((q) => ({ ...q, x: x + q.x, y: y + q.y })),
        props: (spots.props || []).map((p) => ({ ...p, x: x + p.x, y: y + p.y })),
        lights: (spots.lights || []).map((p) => ({ ...p, x: x + p.x, y: y + p.y })),
        spawns: (spots.spawns || []).map((s) => ({ x: x + (s.x ?? s[0]), y: y + (s.y ?? s[1]) })),
      },
      containers: (preset.containers || []).map((c) => ({ ...c, x: x + c.x, y: y + c.y })),
      props: (preset.props || []).map((p) => ({ ...p, x: x + p.x, y: y + p.y })),
      enemies: (preset.enemies || []).map((e) => ({ ...e, x: x + e.x, y: y + e.y })),
      exits: (preset.exits || []).map((e) => ({ ...e, x: x + e.x, y: y + e.y, type: e.type || 'exit_small' })),
      spawns: (preset.spawns || []).map((s) => [x + s[0], y + s[1]]),
    };
    if (wingLayout) {
      assignRoomWing(entry, wingLayout, meta.wing || preferredWingForRoom(roomType, preset.wing));
    }
    placed.push(entry);
    if (preset.id) usedIds.add(preset.id);
    return entry;
  }

  function tryPlace(preset, meta = {}, placeFn = null) {
    const tries = R.placeTries ?? 240;
    for (let t = 0; t < tries; t++) {
      let x; let y;
      if (placeFn) {
        const p = placeFn(preset);
        if (!p) continue;
        [x, y] = p;
      } else {
        x = rng.int(3, W - preset.w - 4);
        y = rng.int(3, H - preset.h - 4);
      }
      if (overlaps(x, y, preset.w, preset.h)) continue;
      return stamp(preset, x, y, meta);
    }
    return null;
  }

  function placeWithVariants(template, meta = {}, placeFn = null) {
    if (!template) return null;
    const vars = variantsFor(template, rng);
    for (const v of vars) {
      const hit = tryPlace(v, meta, placeFn);
      if (hit) return hit;
    }
    return null;
  }

  // --- Spawn room on outer edge (inward-facing doors) ---
  const spawnTpl = editorPresets.find((p) => p.roomType === 'spawn')
    || pickTemplate('spawn', biomeKey, rng, usedIds);
  const edgePlace = (preset) => {
    const side = rng.int(0, 3); // 0N 1E 2S 3W
    const margin = 3;
    if (side === 0) return [rng.int(margin, W - preset.w - margin), margin];
    if (side === 1) return [W - preset.w - margin, rng.int(margin, H - preset.h - margin)];
    if (side === 2) return [rng.int(margin, W - preset.w - margin), H - preset.h - margin];
    return [margin, rng.int(margin, H - preset.h - margin)];
  };
  let spawnRoom = placeWithVariants(spawnTpl, { roomType: 'spawn', id: 'spawn0', wing: 'outer' }, edgePlace);
  if (!spawnRoom && spawnTpl) {
    spawnRoom = stamp(spawnTpl, 3, Math.floor((H - spawnTpl.h) / 2), { roomType: 'spawn', id: 'spawn0', wing: 'outer' });
  }

  // Wing bands from spawn edge → far sanctum.
  const spawnSide = inferSpawnSide(spawnRoom, W, H);
  wingLayout = buildWingLayout(W, H, spawnSide);
  if (spawnRoom) assignRoomWing(spawnRoom, wingLayout, 'outer');

  // --- Special rooms (0-1 each) ---
  const specials = SPECIAL_BY_BIOME[biomeKey] || SPECIAL_BY_BIOME[questBiomeKey] || [];
  for (const type of specials) {
    const fromEditor = editorPresets.find((p) => p.roomType === type && !usedIds.has(p.id));
    const tpl = fromEditor || pickTemplate(type, biomeKey, rng, usedIds);
    const wing = preferredWingForRoom(type);
    placeWithVariants(tpl, { roomType: type, id: type, wing }, wing ? wingBandPlace(wing) : null)
      || placeWithVariants(tpl, { roomType: type, id: type, wing });
  }

  // Handcrafted landmarks — place at least 4 of the biome's 6 in matching wings.
  const landmarkPool = landmarksForBiome(biomeKey)
    .map((raw) => normalizeTemplate(raw))
    .filter((t) => !usedIds.has(t.id));
  rng.shuffle(landmarkPool);
  const landmarkTarget = Math.min(6, Math.max(4, landmarkPool.length >= 4 ? 4 + (rng.chance(0.5) ? 1 : 0) + (rng.chance(0.35) ? 1 : 0) : landmarkPool.length));
  let landmarksPlaced = 0;
  for (const tpl of landmarkPool) {
    if (landmarksPlaced >= landmarkTarget) break;
    const wing = tpl.wing || 'inner';
    const hit = placeWithVariants(
      tpl,
      { roomType: 'landmark', id: tpl.id, wing, landmarkName: tpl.landmarkName || tpl.name },
      wingBandPlace(wing),
    ) || placeWithVariants(
      tpl,
      { roomType: 'landmark', id: tpl.id, wing, landmarkName: tpl.landmarkName || tpl.name },
    );
    if (hit) landmarksPlaced++;
  }

  // Quest helpers
  for (const type of (QUEST_HELPERS[biomeKey] || QUEST_HELPERS[questBiomeKey] || [])) {
    const tpl = pickTemplate(type, biomeKey, rng, usedIds);
    const wing = preferredWingForRoom(type) || 'inner';
    placeWithVariants(tpl, { roomType: type, wing }, wingBandPlace(wing))
      || placeWithVariants(tpl, { roomType: type, wing });
  }

  // Waypoint (Outer) + hatch dedicated rooms in Sanctum
  const wpTpl = editorPresets.find((p) => p.roomType === 'waypoint') || pickTemplate('waypoint', biomeKey, rng, usedIds);
  placeWithVariants(wpTpl, { roomType: 'waypoint', id: 'waypoint_room', wing: 'outer' }, wingBandPlace('outer'))
    || placeWithVariants(wpTpl, { roomType: 'waypoint', id: 'waypoint_room', wing: 'outer' });
  const hatchInOther = rng.chance(0.35);
  let hatchRoom = null;
  if (!hatchInOther) {
    const hTpl = editorPresets.find((p) => p.roomType === 'hatch') || pickTemplate('hatch', biomeKey, rng, usedIds);
    hatchRoom = placeWithVariants(hTpl, { roomType: 'hatch', id: 'hatch_room', wing: 'sanctum' }, wingBandPlace('sanctum'))
      || placeWithVariants(hTpl, { roomType: 'hatch', id: 'hatch_room', wing: 'sanctum' });
  }

  // Vault / breach as room types
  const V = G.rooms.vault;
  const vaultCount = hasBoss ? (V.bossCount ?? 1) : rng.int(V.countMin, V.countMax);
  for (let i = 0; i < vaultCount; i++) {
    const tpl = pickTemplate('vault', biomeKey, rng, usedIds);
    placeWithVariants(tpl, { roomType: 'vault', id: 'vault' + i, wing: 'sanctum' }, wingBandPlace('sanctum'))
      || placeWithVariants(tpl, { roomType: 'vault', id: 'vault' + i, wing: 'sanctum' });
  }
  // Unique keyed rooms only when dedicated templates exist — never fall back to
  // vault (VAULT_DOOR) which can trap hatch/extract markers behind locked doors.
  const U = G.uniqueRooms || G.specialRoomChances || {};
  const placeUnique = (type, roomType, id) => {
    const tpl = pickTemplate(type, biomeKey, rng, usedIds);
    if (!tpl) return;
    const wing = preferredWingForRoom(roomType) || 'inner';
    placeWithVariants(tpl, { roomType, id, wing }, wingBandPlace(wing))
      || placeWithVariants(tpl, { roomType, id, wing });
  };
  if (rng.chance(U.armoryChance ?? 0.5)) placeUnique('armory', 'armory', 'armory0');
  if (rng.chance(U.arcaneChance ?? 0.5)) placeUnique('arcane_shrine', 'arcane_shrine', 'arcane0');
  const supplyN = U.supplyLockers ?? 0;
  for (let i = 0; i < supplyN; i++) placeUnique('supply_locker', 'supply_locker', 'supply' + i);
  const Br = G.rooms.breach;
  const breachCount = rng.int(Br.countMin, Br.countMax);
  for (let i = 0; i < breachCount; i++) {
    const tpl = pickTemplate('breach', biomeKey, rng, usedIds);
    placeWithVariants(tpl, { roomType: 'breach', id: 'breach' + i, wing: 'inner' }, wingBandPlace('inner'))
      || placeWithVariants(tpl, { roomType: 'breach', id: 'breach' + i, wing: 'inner' });
  }
  if (hasBoss) {
    const tpl = pickTemplate('boss', biomeKey, rng, usedIds);
    placeWithVariants(tpl, { roomType: 'boss', id: 'boss_room', wing: 'sanctum' }, wingBandPlace('sanctum'))
      || placeWithVariants(tpl, { roomType: 'boss', id: 'boss_room', wing: 'sanctum' });
  }

  // Editor presets that weren't used as specials
  for (const p of editorPresets) {
    if (usedIds.has(p.id)) continue;
    if (['spawn', 'waypoint', 'hatch', 'landmark', ...specials].includes(p.roomType)) continue;
    const minC = p.countMin ?? 0;
    const maxC = p.countMax ?? 1;
    const count = rng.int(minC, Math.max(minC, maxC));
    for (let i = 0; i < count; i++) {
      if (!rng.chance(Math.min(1, p.biomeWeights?.[biomeKey] ?? p.biomeWeights?.[biome.id] ?? 1))) continue;
      if (!placeWithVariants(p, { roomType: p.roomType || 'normal' })) break;
    }
  }

  // Normal / filler rooms: hit targetRooms and guarantee minNormals
  const normalPool = [
    ...ROOM_TEMPLATES.filter((t) => t.roomType === 'normal' && (t.biomeWeights?.[biomeKey] ?? 0) > 0),
  ];
  const normalCount = () => placed.filter((p) => p.roomType === 'normal').length;
  let miss = 0;
  while ((placed.length < targetRooms || normalCount() < minNormals) && miss < 8) {
    const tpl = normalPool.length ? normalPool[rng.int(0, normalPool.length - 1)] : null;
    if (!tpl) break;
    // Bias normals across wings so each band has content.
    const wingBias = ['outer', 'inner', 'sanctum'][rng.int(0, 2)];
    if (placeWithVariants(tpl, { roomType: 'normal', wing: wingBias }, wingBandPlace(wingBias))
      || placeWithVariants(tpl, { roomType: 'normal' })) miss = 0;
    else miss++;
  }

  if (!placed.length) {
    const f = pickTemplate('normal', biomeKey, rng, usedIds) || ROOM_TEMPLATES[0];
    stamp(f, Math.floor((W - f.w) / 2), Math.floor((H - f.h) / 2), { roomType: 'normal' });
  }

  // Ensure every placed room has a wing tag.
  for (const p of placed) {
    if (!p.wingId && wingLayout) assignRoomWing(p, wingLayout, p.wing || null);
  }

  // --- Connect rooms with hallways (never carve room walls except doorways) ---
  const n = placed.length;
  const parent = Array.from({ length: n }, (_, i) => i);
  const find = (a) => (parent[a] === a ? a : (parent[a] = find(parent[a])));
  const unite = (a, b) => { parent[find(a)] = find(b); };

  function doorPair(a, b) {
    let best = null;
    for (const da of a.doors) for (const db of b.doors) {
      const d = (da.wx - db.wx) ** 2 + (da.wy - db.wy) ** 2;
      if (!best || d < best.d) best = { da, db, d };
    }
    if (best) return best;
    return {
      da: { wx: a.x + Math.floor(a.w / 2), wy: a.y + Math.floor(a.h / 2), dir: 'e' },
      db: { wx: b.x + Math.floor(b.w / 2), wy: b.y + Math.floor(b.h / 2), dir: 'w' },
      d: 0,
    };
  }

  function hallwayWidth(forceWide = false) {
    // Always at least 3 tiles wide (Round 4 / smoke-fix).
    // Cross-wing connectors stay 4 tiles for clearer sightlines.
    if (forceWide) return Math.max(WING_CONNECTOR_WIDTH, R.hallwayWidthMax ?? 4);
    const lo = Math.max(3, R.hallwayWidthMin ?? 3);
    const hi = Math.max(lo, R.hallwayWidthMax ?? 4);
    return rng.int(lo, hi);
  }

  /** Find owning placed room for a world door tile. */
  function roomForDoor(door) {
    if (!door) return null;
    return placed.find((p) => (p.doors || []).some((d) => d.wx === door.wx && d.wy === door.wy)) || null;
  }

  function carveCell(x, y) {
    if (!inb(x, y) || x <= 1 || y <= 1 || x >= W - 2 || y >= H - 2) return;
    if (roomMask[idx(x, y)] && !doorOpen[idx(x, y)]) return;
    const t = grid[idx(x, y)];
    if (t === T.WATER || t === T.VAULT_FLOOR || t === T.VAULT_DOOR || t === T.CRACK) return;
    if (roomMask[idx(x, y)] && t === T.WALL && !doorOpen[idx(x, y)]) return;
    grid[idx(x, y)] = T.FLOOR;
  }

  function carveStrip(cx, cy, horiz, width) {
    const w = Math.max(3, width | 0);
    const half = Math.floor((w - 1) / 2);
    const extra = (w - 1) % 2;
    if (horiz) {
      for (let d = -half; d <= half + extra; d++) carveCell(cx, cy + d);
    } else {
      for (let d = -half; d <= half + extra; d++) carveCell(cx + d, cy);
    }
  }

  /** Square blob so L-corners / turns never pinch below `width`. */
  function carveBlob(cx, cy, width) {
    const w = Math.max(3, width | 0);
    const half = Math.floor((w - 1) / 2);
    const extra = (w - 1) % 2;
    for (let dy = -half; dy <= half + extra; dy++)
      for (let dx = -half; dx <= half + extra; dx++)
        carveCell(cx + dx, cy + dy);
  }

  function carveWidth(x0, y0, x1, y1, width) {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const cx = Math.round(x0 + (x1 - x0) * t);
      const cy = Math.round(y0 + (y1 - y0) * t);
      // Local direction: prefer the step from previous sample so turns stay thick.
      let horiz = Math.abs(x1 - x0) >= Math.abs(y1 - y0);
      if (i > 0) {
        const px = Math.round(x0 + (x1 - x0) * ((i - 1) / steps));
        const py = Math.round(y0 + (y1 - y0) * ((i - 1) / steps));
        horiz = Math.abs(cx - px) >= Math.abs(cy - py);
      }
      carveStrip(cx, cy, horiz, width);
    }
  }

  function carveWinding(x0, y0, x1, y1, width) {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    let prevX = x0; let prevY = y0;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const wob = Math.sin(i * (R.wobbleFreq ?? 0.55) + seed) * (R.wobbleAmp ?? 1.2);
      const horizDominant = Math.abs(x1 - x0) >= Math.abs(y1 - y0);
      const cx = Math.round(x0 + (x1 - x0) * t + (horizDominant ? 0 : wob));
      const cy = Math.round(y0 + (y1 - y0) * t + (horizDominant ? wob : 0));
      const horiz = i === 0 ? horizDominant : Math.abs(cx - prevX) >= Math.abs(cy - prevY);
      carveStrip(cx, cy, horiz, width);
      if (i > 0 && (cx !== prevX && cy !== prevY)) carveBlob(cx, cy, width);
      prevX = cx; prevY = cy;
    }
  }

  function carveL(x0, y0, x1, y1, width) {
    if (rng.chance(0.5)) {
      carveWidth(x0, y0, x1, y0, width);
      carveBlob(x1, y0, width);
      carveWidth(x1, y0, x1, y1, width);
    } else {
      carveWidth(x0, y0, x0, y1, width);
      carveBlob(x0, y1, width);
      carveWidth(x0, y1, x1, y1, width);
    }
  }

  function connectDoors(da, db) {
    const ra = roomForDoor(da);
    const rb = roomForDoor(db);
    const width = hallwayWidth(isCrossWing(ra, rb));
    const maxLen = R.hallwayMaxLength ?? 16;
    const dist = Math.max(Math.abs(db.wx - da.wx), Math.abs(db.wy - da.wy));
    // Cap hallway length by inserting midpoints along an L path when doors are far apart.
    const points = [[da.wx, da.wy]];
    if (dist > maxLen) {
      const midX = Math.round((da.wx + db.wx) / 2);
      const midY = Math.round((da.wy + db.wy) / 2);
      if (rng.chance(0.5)) {
        points.push([midX, da.wy]);
        points.push([midX, midY]);
        points.push([db.wx, midY]);
      } else {
        points.push([da.wx, midY]);
        points.push([midX, midY]);
        points.push([midX, db.wy]);
      }
    } else {
      const style = rng.weighted({
        straight: R.wStraight ?? 0.35,
        L: R.wL ?? 0.4,
        winding: R.wWinding ?? 0.25,
      });
      if (style === 'straight') {
        carveWidth(da.wx, da.wy, db.wx, db.wy, width);
        return;
      }
      if (style === 'L') {
        carveL(da.wx, da.wy, db.wx, db.wy, width);
        return;
      }
      carveWinding(da.wx, da.wy, db.wx, db.wy, width);
      return;
    }
    points.push([db.wx, db.wy]);
    for (let i = 0; i < points.length - 1; i++) {
      const [x0, y0] = points[i];
      const [x1, y1] = points[i + 1];
      // Subdivide any remaining long segment.
      const seg = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
      if (seg <= maxLen) carveWidth(x0, y0, x1, y1, width);
      else {
        const steps = Math.ceil(seg / maxLen);
        for (let s = 0; s < steps; s++) {
          const t0 = s / steps;
          const t1 = (s + 1) / steps;
          carveWidth(
            Math.round(x0 + (x1 - x0) * t0), Math.round(y0 + (y1 - y0) * t0),
            Math.round(x0 + (x1 - x0) * t1), Math.round(y0 + (y1 - y0) * t1),
            width,
          );
        }
      }
    }
  }

  /** Doors actually used by MST / loop hallways — unused mouths must not keep stub alcoves. */
  const usedDoors = new Set();
  const doorKey = (d) => (d ? `${d.wx},${d.wy}` : '');
  const markUsedDoor = (d) => { if (d) usedDoors.add(doorKey(d)); };

  const edges = [];
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      const pair = doorPair(placed[i], placed[j]);
      edges.push({ i, j, d: pair.d, pair });
    }
  edges.sort((a, b) => a.d - b.d);
  for (const e of edges) {
    if (find(e.i) === find(e.j)) continue;
    unite(e.i, e.j);
    connectDoors(e.pair.da, e.pair.db);
    markUsedDoor(e.pair.da);
    markUsedDoor(e.pair.db);
  }
  // Fewer loops at high room counts so the map stays readable (near-zero at 30).
  const baseLoop = R.loopChance ?? 0.2;
  const overMin = Math.max(0, targetRooms - 16);
  const loopScale = Math.max(0.04, Math.pow(0.82, overMin));
  const loopChance = baseLoop * loopScale;
  for (const e of edges) {
    if (!rng.chance(loopChance)) continue;
    connectDoors(e.pair.da, e.pair.db);
    markUsedDoor(e.pair.da);
    markUsedDoor(e.pair.db);
  }

  /**
   * Seal doorway spans that were never linked into a hallway.
   * Templates expose 2–4 doors; MST uses ~1 per leaf — leaving the rest open made
   * fixDeadEnds carve 3×3 dead-end stub alcoves off every unused mouth.
   * Keyed rooms always keep door[0] for the vault approach.
   */
  {
    const keyed = new Set(['vault', 'armory', 'arcane_shrine', 'supply_locker']);
    for (const p of placed) {
      const kept = [];
      for (let di = 0; di < (p.doors || []).length; di++) {
        const d = p.doors[di];
        const mustKeep = keyed.has(p.roomType) && di === 0;
        if (usedDoors.has(doorKey(d)) || mustKeep) {
          kept.push(d);
          continue;
        }
        for (const [tx, ty] of doorwaySpanTiles(d.wx, d.wy, d.dir)) {
          if (!inb(tx, ty)) continue;
          grid[idx(tx, ty)] = T.WALL;
          doorOpen[idx(tx, ty)] = 0;
          roomMask[idx(tx, ty)] = 1;
        }
      }
      if (!kept.length && (p.doors || []).length) {
        let best = p.doors[0];
        let bestScore = Infinity;
        for (const d of p.doors) {
          const score = Math.abs(d.wx - W / 2) + Math.abs(d.wy - H / 2);
          if (score < bestScore) { bestScore = score; best = d; }
        }
        kept.push(best);
        openDoorway(best.wx, best.wy, best.dir);
      }
      p.doors = kept;
    }
  }

  // --- Vault / breach door stamping inside those rooms ---
  const rooms = { vaults: [], breach: [], boss: null, special: [], all: placed.map((p) => ({
    id: p.id, type: p.roomType, x: p.x, y: p.y, w: p.w, h: p.h,
    cx: p.x + p.w / 2, cy: p.y + p.h / 2, weaponEligible: p.weaponEligible,
  })) };

  // Normalize every door facing to point outside its room (guards against rotate/flip dir bugs).
  for (const p of placed) {
    for (const d of p.doors || []) {
      const cx = p.x + (p.w - 1) / 2;
      const cy = p.y + (p.h - 1) / 2;
      const dx = d.wx - cx;
      const dy = d.wy - cy;
      if (Math.abs(dx) >= Math.abs(dy)) d.dir = dx >= 0 ? 'e' : 'w';
      else d.dir = dy >= 0 ? 's' : 'n';
    }
  }

  for (const p of placed) {
    if (p.roomType === 'vault' || p.roomType === 'armory' || p.roomType === 'arcane_shrine' || p.roomType === 'supply_locker') {
      // Outer key door = VAULT_DOOR across the full doorway span; interior vault floor
      for (let ly = 1; ly < p.h - 1; ly++)
        for (let lx = 1; lx < p.w - 1; lx++) {
          const gx = p.x + lx; const gy = p.y + ly;
          if (roomMask[idx(gx, gy)] && grid[idx(gx, gy)] === T.FLOOR) grid[idx(gx, gy)] = T.VAULT_FLOOR;
        }
      const d = p.doors[0];
      let doorTiles = d
        ? sealDoorwaySpan(d.wx, d.wy, d.dir, T.VAULT_DOOR)
        : [[p.x + Math.floor(p.w / 2), p.y + p.h - 1]];
      if (!d) {
        const [dx, dy] = doorTiles[0];
        grid[idx(dx, dy)] = T.VAULT_DOOR;
        doorOpen[idx(dx, dy)] = 0;
      }
      const kind = p.roomType === 'vault' ? 'vault'
        : p.roomType === 'armory' ? 'armory'
          : p.roomType === 'arcane_shrine' ? 'arcane'
            : 'supply';
      rooms.vaults.push({
        id: p.id, x: p.x, y: p.y, w: p.w, h: p.h,
        cx: p.x + p.w / 2, cy: p.y + p.h / 2,
        door: doorTiles[0],
        tiles: doorTiles,
        side: [0, 1], kind,
      });
    }
    if (p.roomType === 'breach') {
      const cracks = [];
      for (const d of p.doors) {
        // Jam the full 2-wide doorway so nothing walks around the lock.
        for (const [tx, ty] of sealDoorwaySpan(d.wx, d.wy, d.dir, T.CRACK)) {
          cracks.push([tx, ty]);
        }
      }
      if (!cracks.length) {
        const dx = p.x + Math.floor(p.w / 2);
        const dy = p.y + p.h - 1;
        grid[idx(dx, dy)] = T.CRACK;
        doorOpen[idx(dx, dy)] = 0;
        cracks.push([dx, dy]);
      }
      rooms.breach.push({
        id: p.id, x: p.x, y: p.y, w: p.w, h: p.h,
        cx: p.x + p.w / 2, cy: p.y + p.h / 2,
        door: cracks[0], side: [0, 1], kind: 'breach', cracks,
      });
    }
    if (p.roomType === 'boss') {
      rooms.boss = { cx: p.x + p.w / 2, cy: p.y + p.h / 2, r: Math.min(p.w, p.h) / 2 };
    }
    if (p.roomType === 'reliquary') {
      // Jam EVERY doorway (full span) so the room can't be bypassed.
      const cracks = [];
      for (const d of p.doors) {
        for (const [tx, ty] of sealDoorwaySpan(d.wx, d.wy, d.dir, T.CRACK)) {
          cracks.push([tx, ty]);
        }
      }
      if (!cracks.length) {
        const dx = p.x + Math.floor(p.w / 2);
        const dy = p.y + p.h - 1;
        grid[idx(dx, dy)] = T.CRACK;
        doorOpen[idx(dx, dy)] = 0;
        cracks.push([dx, dy]);
      }
      rooms.breach.push({
        id: p.id + '_jam', x: p.x, y: p.y, w: p.w, h: p.h,
        cx: p.x + p.w / 2, cy: p.y + p.h / 2,
        door: cracks[0],
        side: [0, 1], kind: 'breach', cracks,
        reliquary: true,
      });
    }
    if (
      SPECIAL_BY_BIOME[biomeKey]?.includes(p.roomType)
      || QUEST_HELPERS[biomeKey]?.includes(p.roomType)
      || p.roomType === 'landmark'
    ) {
      rooms.special.push({
        id: p.id, type: p.roomType, x: p.x, y: p.y, w: p.w, h: p.h, spots: p.spots,
        wingId: p.wingId, landmarkName: p.landmarkName || null,
      });
    }
  }

  // --- Reachability flood (jammed doors = passable) ---
  function floodFrom(sx, sy) {
    const seen = new Uint8Array(W * H);
    if (!inb(sx, sy)) return seen;
    const stack = [[sx, sy]];
    seen[idx(sx, sy)] = 1;
    while (stack.length) {
      const [cx, cy] = stack.pop();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (!inb(nx, ny) || seen[idx(nx, ny)]) continue;
        if (blocksReach(grid[idx(nx, ny)])) continue;
        seen[idx(nx, ny)] = 1;
        stack.push([nx, ny]);
      }
    }
    return seen;
  }

  const originRoom = spawnRoom || placed[0];
  let originX = originRoom.x + Math.floor(originRoom.w / 2);
  let originY = originRoom.y + Math.floor(originRoom.h / 2);

  /** Carve a short tunnel from a room door out through solid rock until it hits the reachable flood. */
  function tunnelDoorToReachable(door, reachSeen) {
    if (!door || !inb(door.wx, door.wy)) return false;
    if (grid[idx(door.wx, door.wy)] !== T.VAULT_DOOR) {
      grid[idx(door.wx, door.wy)] = T.FLOOR;
      doorOpen[idx(door.wx, door.wy)] = 1;
    }
    const dir = door.dir || 's';
    const ox = dir === 'e' ? 1 : dir === 'w' ? -1 : 0;
    const oy = dir === 's' ? 1 : dir === 'n' ? -1 : 0;
    // Walk outward from the door; carve rock that isn't another room's wall.
    let x = door.wx;
    let y = door.wy;
    for (let step = 0; step < 80; step++) {
      // Prefer stepping outward; if blocked by a foreign room, search sideways
      let nx = x + ox;
      let ny = y + oy;
      const tryStep = (tx, ty) => {
        if (!inb(tx, ty) || tx <= 1 || ty <= 1 || tx >= W - 2 || ty >= H - 2) return false;
        if (roomMask[idx(tx, ty)] && !doorOpen[idx(tx, ty)]) return false;
        carveCell(tx, ty);
        // Keep reconnect tunnels ≥3 tiles wide.
        if (ox !== 0) { carveCell(tx, ty - 1); carveCell(tx, ty + 1); }
        else { carveCell(tx - 1, ty); carveCell(tx + 1, ty); }
        return true;
      };
      if (!tryStep(nx, ny)) {
        // Contiguous side search only (no ±2 skips — those left discontinuous tunnels
        // that reported success while the room stayed unreachable).
        let found = false;
        for (const [sx, sy] of (ox !== 0
          ? [[nx, ny - 1], [nx, ny + 1]]
          : [[nx - 1, ny], [nx + 1, ny]])) {
          if (tryStep(sx, sy)) { nx = sx; ny = sy; found = true; break; }
        }
        if (!found) {
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            if (tryStep(x + dx, y + dy)) { nx = x + dx; ny = y + dy; found = true; break; }
          }
        }
        if (!found) break;
      }
      x = nx; y = ny;
      if (reachSeen[idx(x, y)]) return true;
      // Also succeed if a neighbor is already reachable
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (inb(x + dx, y + dy) && reachSeen[idx(x + dx, y + dy)]) return true;
      }
    }
    return false;
  }

  function roomCenterReachable(p, reachSeen) {
    const cx = p.x + Math.floor(p.w / 2);
    const cy = p.y + Math.floor(p.h / 2);
    return !!(inb(cx, cy) && reachSeen[idx(cx, cy)]);
  }

  function forceConnectRoom(p, reachSeen) {
    // Prefer connecting via this room's own doors out to the main reachable component
    const doors = (p.doors && p.doors.length) ? p.doors.slice() : [{
      wx: p.x + Math.floor(p.w / 2), wy: p.y + p.h - 1, dir: 's',
    }];
    for (const d of doors) {
      tunnelDoorToReachable(d, reachSeen);
      if (roomCenterReachable(p, floodFrom(originX, originY))) return true;
    }
    // Try a fresh mouth on every side — border/island doors often point the wrong way.
    const midX = Math.min(p.x + p.w - 2, Math.max(p.x + 1, p.x + Math.floor(p.w / 2)));
    const midY = Math.min(p.y + p.h - 2, Math.max(p.y + 1, p.y + Math.floor(p.h / 2)));
    for (const fresh of [
      { wx: midX, wy: p.y, dir: 'n' },
      { wx: midX, wy: p.y + p.h - 1, dir: 's' },
      { wx: p.x, wy: midY, dir: 'w' },
      { wx: p.x + p.w - 1, wy: midY, dir: 'e' },
    ]) {
      if ((p.doors || []).some((d) => d.wx === fresh.wx && d.wy === fresh.wy)) continue;
      openDoorway(fresh.wx, fresh.wy, fresh.dir);
      p.doors = [...(p.doors || []), fresh];
      tunnelDoorToReachable(fresh, reachSeen);
      if (roomCenterReachable(p, floodFrom(originX, originY))) return true;
    }
    // Fallback: classic door-to-door carve toward spawn
    const pair = doorPair(originRoom, p);
    connectDoors(pair.da, pair.db);
    return roomCenterReachable(p, floodFrom(originX, originY));
  }

  function doorOutDelta(dir) {
    return dir === 'e' ? [1, 0] : dir === 'w' ? [-1, 0] : dir === 's' ? [0, 1] : [0, -1];
  }

  /** Outward step from a door on room `p` — prefer geometry over stored dir (safer after rotate/flip). */
  function geometricOutDelta(door, p) {
    const cx = p.x + (p.w - 1) / 2;
    const cy = p.y + (p.h - 1) / 2;
    const dx = door.wx - cx;
    const dy = door.wy - cy;
    if (Math.abs(dx) >= Math.abs(dy)) return [dx >= 0 ? 1 : -1, 0];
    return [0, dy >= 0 ? 1 : -1];
  }

  function facingFromDelta(ox, oy) {
    if (ox > 0) return 'e';
    if (ox < 0) return 'w';
    if (oy > 0) return 's';
    return 'n';
  }

  /** Correct a placed door's facing to point outside its room. */
  function ensureDoorFacesOut(door, p) {
    const [ox, oy] = geometricOutDelta(door, p);
    door.dir = facingFromDelta(ox, oy);
    return [ox, oy];
  }

  /** Outside tiles immediately beyond a doorway span (geometric outward). */
  function doorOutsideTiles(door, p) {
    if (!door) return [];
    const [ox, oy] = p ? geometricOutDelta(door, p) : doorOutDelta(door.dir);
    const out = [];
    for (const [tx, ty] of doorwaySpanTiles(door.wx, door.wy, door.dir)) {
      const x = tx + ox;
      const y = ty + oy;
      if (inb(x, y)) out.push([x, y]);
    }
    return out;
  }

  function vaultApproachReachable(p, reachSeen) {
    const d = p.doors?.[0];
    if (!d) return false;
    return doorOutsideTiles(d, p).some(([x, y]) => reachSeen[idx(x, y)]);
  }

  /** Carve a 3-wide outward stub, then BFS-carve around rooms until an outside tile hits the spawn flood. */
  function reconnectVaultApproach(p, reachSeen) {
    const d = p.doors?.[0];
    if (!d) return false;
    const [ox, oy] = ensureDoorFacesOut(d, p);
    const horiz = ox !== 0;
    for (const [tx, ty] of doorwaySpanTiles(d.wx, d.wy, d.dir)) {
      for (let step = 1; step <= 5; step++) {
        const nx = tx + ox * step;
        const ny = ty + oy * step;
        if (!inb(nx, ny) || nx <= 1 || ny <= 1 || nx >= W - 2 || ny >= H - 2) break;
        if (roomMask[idx(nx, ny)] && !doorOpen[idx(nx, ny)]) break;
        if (horiz) {
          for (const oy2 of [-1, 0, 1]) carveCell(nx, ny + oy2);
        } else {
          for (const ox2 of [-1, 0, 1]) carveCell(nx + ox2, ny);
        }
      }
    }
    tunnelDoorToReachable(d, reachSeen);

    const starts = doorOutsideTiles(d, p);
    for (const [sx, sy] of starts) carveCell(sx, sy);

    // BFS through carvable non-room cells (never through vault interiors) to the spawn flood.
    const canTraverse = (x, y) => {
      if (!inb(x, y) || x < 1 || y < 1 || x > W - 2 || y > H - 2) return false;
      if (roomMask[idx(x, y)] && !doorOpen[idx(x, y)]) return false;
      const t = grid[idx(x, y)];
      if (t === T.VAULT_FLOOR || t === T.VAULT_DOOR) return false;
      return true;
    };
    const parent = new Map();
    const q = [];
    for (const [sx, sy] of starts) {
      if (!canTraverse(sx, sy) && !(inb(sx, sy) && !blocksReach(grid[idx(sx, sy)]))) continue;
      // Ensure mouth is floor even near borders.
      if (inb(sx, sy) && grid[idx(sx, sy)] === T.WALL) grid[idx(sx, sy)] = T.FLOOR;
      const k = `${sx},${sy}`;
      if (parent.has(k)) continue;
      parent.set(k, null);
      q.push([sx, sy]);
    }
    let found = null;
    while (q.length) {
      const [x, y] = q.shift();
      if (reachSeen[idx(x, y)]) { found = [x, y]; break; }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        const k = `${nx},${ny}`;
        if (parent.has(k) || !canTraverse(nx, ny)) continue;
        parent.set(k, [x, y]);
        q.push([nx, ny]);
      }
    }
    if (found) {
      let cur = found;
      while (cur) {
        const [x, y] = cur;
        if (grid[idx(x, y)] === T.WALL || grid[idx(x, y)] === T.RUBBLE) {
          grid[idx(x, y)] = T.FLOOR;
        } else {
          carveCell(x, y);
        }
        // Keep a ≥3-wide corridor where borders allow.
        for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const tx = x + ax; const ty = y + ay;
          if (!canTraverse(tx, ty)) continue;
          if (grid[idx(tx, ty)] === T.WALL) grid[idx(tx, ty)] = T.FLOOR;
          else carveCell(tx, ty);
        }
        const pk = `${x},${y}`;
        cur = parent.get(pk);
      }
      return true;
    }

    // Last resort: door-to-door toward spawn (may still fail near packed vaults).
    tunnelDoorToReachable(d, reachSeen);
    forceConnectRoom(p, reachSeen);
    return false;
  }

  let seen = floodFrom(originX, originY);
  for (let pass = 0; pass < 6; pass++) {
    let orphan = false;
    for (const p of placed) {
      const cx = p.x + Math.floor(p.w / 2);
      const cy = p.y + Math.floor(p.h / 2);
      // Vault interiors sit behind vault doors — require an outward approach tile reachable
      if (p.roomType === 'vault' || p.roomType === 'armory' || p.roomType === 'arcane_shrine' || p.roomType === 'supply_locker') {
        if (vaultApproachReachable(p, seen)) continue;
        orphan = true;
        reconnectVaultApproach(p, seen);
        seen = floodFrom(originX, originY);
        continue;
      } else if (seen[idx(cx, cy)]) continue;
      orphan = true;
      forceConnectRoom(p, seen);
      seen = floodFrom(originX, originY);
    }
    if (!orphan) break;
  }

  // --- Spawns in spawn room ---
  const spawns = [];
  if (spawnRoom) {
    const marks = [
      ...(spawnRoom.spawns || []),
      ...(spawnRoom.spots.spawns || []).map((s) => [s.x, s.y]),
    ];
    for (const s of marks) if (spawns.length < 4) spawns.push(s);
    // Fill remaining with floor tiles inside spawn room
    const floors = [];
    for (let ly = 1; ly < spawnRoom.h - 1; ly++)
      for (let lx = 1; lx < spawnRoom.w - 1; lx++) {
        const gx = spawnRoom.x + lx; const gy = spawnRoom.y + ly;
        if (grid[idx(gx, gy)] === T.FLOOR) floors.push([gx, gy]);
      }
    rng.shuffle(floors);
    for (const c of floors) {
      if (spawns.length >= 4) break;
      if (spawns.every((s) => (s[0] - c[0]) ** 2 + (s[1] - c[1]) ** 2 > 4)) spawns.push(c);
    }
  }
  while (spawns.length < 4 && spawns.length) spawns.push([...spawns[spawns.length - 1]]);
  if (!spawns.length) spawns.push([originX, originY]);

  // Pads outside room footprints
  for (const [sx, sy] of spawns) {
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const x = sx + dx; const y = sy + dy;
        if (!inb(x, y) || roomMask[idx(x, y)]) continue;
        const t = grid[idx(x, y)];
        if (t === T.FLOOR || t === T.PAD || t === T.RUBBLE) grid[idx(x, y)] = T.PAD;
      }
  }

  seen = floodFrom(spawns[0][0], spawns[0][1]);
  const reachable = (x, y) => inb(x, y) && !!seen[idx(x, y)];

  // --- Extracts: waypoint in waypoint room; hatch in hatch room or random normal ---
  const extracts = [];
  const wpRoom = placed.find((p) => p.roomType === 'waypoint');
  if (wpRoom) {
    const qx = wpRoom.spots.quest?.[0];
    const ex = qx ? [qx.x, qx.y] : [wpRoom.x + Math.floor(wpRoom.w / 2), wpRoom.y + Math.floor(wpRoom.h / 2)];
    // Force floor + reachable reconnect if needed
    if (!reachable(ex[0], ex[1])) {
      const pair = doorPair(originRoom, wpRoom);
      connectDoors(pair.da, pair.db);
      seen = floodFrom(spawns[0][0], spawns[0][1]);
    }
    grid[idx(ex[0], ex[1])] = T.FLOOR;
    extracts.push({ id: 'waypoint0', type: 'waypoint', x: ex[0], y: ex[1] });
  }

  // Preset hatch markers are preferred positions (still only one hatch).
  const hatchPrefs = [];
  const exitSmallMarks = [];
  for (const p of placed) {
    for (const e of p.exits || []) {
      if (e.type === 'hatch') hatchPrefs.push({ x: e.x, y: e.y, room: p });
      else if (e.type === 'exit_small') exitSmallMarks.push({ x: e.x, y: e.y, room: p });
    }
  }

  let hatchCell = null;
  const hatchForbidden = new Set(['spawn', 'waypoint', 'foreman_office', 'heart_tree', 'reliquary', 'vault', 'breach', 'boss', 'armory', 'arcane_shrine', 'supply_locker']);
  if (hatchPrefs.length) {
    const pick = hatchPrefs.find((h) => !hatchForbidden.has(h.room.roomType) && h.room.wingId === 'sanctum')
      || hatchPrefs.find((h) => !hatchForbidden.has(h.room.roomType))
      || hatchPrefs[0];
    hatchCell = [pick.x, pick.y];
  } else if (hatchRoom && !hatchForbidden.has(hatchRoom.roomType)) {
    const qx = hatchRoom.spots.quest?.[0];
    hatchCell = qx ? [qx.x, qx.y] : [hatchRoom.x + Math.floor(hatchRoom.w / 2), hatchRoom.y + Math.floor(hatchRoom.h / 2)];
  } else {
    // Prefer sanctum normals for deep hatch, else any normal / hatch room.
    const sanctumNormals = placed.filter((p) => p.roomType === 'normal' && p.wingId === 'sanctum');
    const normals = sanctumNormals.length ? sanctumNormals : placed.filter((p) => p.roomType === 'normal');
    const hatchHosts = placed.filter((p) => p.roomType === 'hatch');
    const host = (normals.length ? rng.pick(normals) : null)
      || (hatchHosts.length ? rng.pick(hatchHosts) : null);
    if (host) hatchCell = [host.x + Math.floor(host.w / 2), host.y + Math.floor(host.h / 2)];
  }
  if (hatchCell) {
    if (!reachable(hatchCell[0], hatchCell[1])) {
      const host = hatchRoom
        || placed.find((p) => p.x <= hatchCell[0] && hatchCell[0] < p.x + p.w && p.y <= hatchCell[1] && hatchCell[1] < p.y + p.h)
        || originRoom;
      const pair = doorPair(originRoom, host);
      connectDoors(pair.da, pair.db);
      seen = floodFrom(spawns[0][0], spawns[0][1]);
    }
    grid[idx(hatchCell[0], hatchCell[1])] = T.FLOOR;
    extracts.push({ id: 'hatch0', type: 'hatch', x: hatchCell[0], y: hatchCell[1] });
  }

  // exit_small markers → additional extract spots (not extra hatches).
  let exitSmallId = 0;
  for (const m of exitSmallMarks) {
    // Skip if it coincides with the hatch we already placed.
    if (hatchCell && m.x === hatchCell[0] && m.y === hatchCell[1]) continue;
    if (!reachable(m.x, m.y)) {
      const host = m.room || placed.find((p) => m.x >= p.x && m.x < p.x + p.w && m.y >= p.y && m.y < p.y + p.h) || originRoom;
      forceConnectRoom(host, seen);
      seen = floodFrom(spawns[0][0], spawns[0][1]);
    }
    grid[idx(m.x, m.y)] = T.FLOOR;
    extracts.push({ id: `exit_small${exitSmallId++}`, type: 'exit_small', x: m.x, y: m.y });
  }

  // Final reachability pass: reconnect rooms that own extracts/quest spots via doorways
  seen = floodFrom(spawns[0][0], spawns[0][1]);
  const mustReach = [
    ...extracts.map((e) => [e.x, e.y]),
    ...placed.flatMap((p) => (p.spots.quest || []).map((q) => [q.x, q.y])),
  ];
  for (let pass = 0; pass < 4; pass++) {
    let missed = false;
    for (const [x, y] of mustReach) {
      if (reachable(x, y)) continue;
      missed = true;
      const host = placed.find((p) => x >= p.x && x < p.x + p.w && y >= p.y && y < p.y + p.h);
      if (host) forceConnectRoom(host, seen);
      else {
        // Spot in hallway/rock: carve toward nearest reachable
        let nearest = null; let best = Infinity;
        for (let yy = 0; yy < H; yy++) for (let xx = 0; xx < W; xx++) {
          if (!seen[idx(xx, yy)]) continue;
          const d = (xx - x) ** 2 + (yy - y) ** 2;
          if (d < best) { best = d; nearest = [xx, yy]; }
        }
        if (nearest) carveWidth(nearest[0], nearest[1], x, y, 2);
      }
      seen = floodFrom(spawns[0][0], spawns[0][1]);
    }
    if (!missed) break;
  }

  // Floor harvest
  const floorCells = [];
  const hallCells = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = grid[idx(x, y)];
    if (!isSolid(t) && t !== T.VAULT_FLOOR) {
      floorCells.push([x, y]);
      if (!roomMask[idx(x, y)]) hallCells.push([x, y]);
    }
  }
  const dist2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
  const farFrom = (pts, minD) => (c) => pts.every((p) => dist2(p, c) >= minD * minD);
  const pickFloor = (pred, tries = 400, pool = floorCells) => {
    for (let i = 0; i < tries; i++) {
      const c = rng.pick(pool);
      if (c && pred(c)) return c;
    }
    return null;
  };

  // --- Containers ---
  const C = G.containers || {};
  const containers = [];
  let cid = 0;
  const containerCells = [];

  // Doorway span tiles (and the tile just outside each door) must stay clear.
  const doorTiles = new Set();
  for (const p of placed) {
    for (const d of p.doors || []) {
      for (const [tx, ty] of doorwaySpanTiles(d.wx, d.wy, d.dir)) {
        doorTiles.add(`${tx},${ty}`);
      }
      const ox = d.dir === 'e' ? 1 : d.dir === 'w' ? -1 : 0;
      const oy = d.dir === 's' ? 1 : d.dir === 'n' ? -1 : 0;
      doorTiles.add(`${d.wx + ox},${d.wy + oy}`);
    }
  }

  const walkOk = (x, y) => {
    if (!inb(x, y)) return false;
    const t = grid[idx(x, y)];
    if (isSolid(t) || t === T.VAULT_DOOR) return false;
    return reachable(x, y);
  };
  const pickWalkInRoom = (p, prefer = null) => {
    if (prefer && walkOk(prefer.x, prefer.y) && roomMask[idx(prefer.x, prefer.y)]) {
      return { x: prefer.x, y: prefer.y };
    }
    const cands = [];
    for (let y = p.y; y < p.y + p.h; y++) {
      for (let x = p.x; x < p.x + p.w; x++) {
        if (!walkOk(x, y) || !roomMask[idx(x, y)]) continue;
        if (doorTiles.has(`${x},${y}`)) continue;
        cands.push({ x, y });
      }
    }
    return cands.length ? rng.pick(cands) : null;
  };
  const pickWalkGlobal = (avoid) => {
    const c = pickFloor((c) => walkOk(c[0], c[1]) && !doorTiles.has(`${c[0]},${c[1]}`) && !avoid.has(`${c[0]},${c[1]}`), 500);
    return c ? { x: c[0], y: c[1] } : null;
  };

  // Quest data before containers so we can keep loot off quest interactables.
  const quests = buildQuestData(questBiomeKey, placed, rng, { pickWalkInRoom, pickWalkGlobal, walkOk });
  // Snap special-room altar center onto reachable floor for quest spacing.
  for (const p of placed) {
    if (p.roomType !== 'offering_altar') continue;
    const snapped = pickWalkInRoom(p, { x: p.x + Math.floor(p.w / 2), y: p.y + Math.floor(p.h / 2) });
    if (snapped) {
      p.altarSpot = snapped;
    }
  }
  const questCells = questReachSpots(quests);
  for (const p of placed) {
    if (['offering_altar', 'power_switch', 'seal_plate', 'plaque', 'heart_tree'].includes(p.roomType)) {
      const q = p.altarSpot || p.spots?.quest?.[0];
      const pt = q
        ? [q.x, q.y]
        : [p.x + Math.floor(p.w / 2), p.y + Math.floor(p.h / 2)];
      if (walkOk(pt[0], pt[1])) questCells.push(pt);
    }
  }

  const extractTiles = new Set(extracts.map((e) => `${e.x},${e.y}`));

  function cellTaken(x, y) {
    return containerCells.some((c) => c[0] === x && c[1] === y);
  }
  function nearQuest(x, y, minD = 2) {
    return questCells.some(([qx, qy]) => (qx - x) ** 2 + (qy - y) ** 2 < minD * minD);
  }
  /** Hallway cells need a bypass (≥3 walkable neighbors); room cells OK if not doorways. */
  function placementSafe(x, y) {
    if (doorTiles.has(`${x},${y}`)) return false;
    if (extractTiles.has(`${x},${y}`)) return false;
    let n = 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx; const ny = y + dy;
      if (!inb(nx, ny)) continue;
      const t = grid[idx(nx, ny)];
      if (!isSolid(t) && t !== T.VAULT_DOOR) n++;
    }
    if (!roomMask[idx(x, y)] && n < 3) return false;
    return true;
  }
  function addContainer(x, y, kind, extra = {}, opts = {}) {
    if (!inb(x, y) || isSolid(grid[idx(x, y)])) return false;
    if (cellTaken(x, y)) return false;
    if (extractTiles.has(`${x},${y}`)) return false;
    if (!opts.allowQuest && nearQuest(x, y, 2)) return false;
    if (!opts.allowDoor && !placementSafe(x, y)) return false;
    containers.push({ id: 'c' + cid++, x, y, kind, ...extra });
    containerCells.push([x, y]);
    return true;
  }

  // Room-placed containers from spots
  for (const p of placed) {
    if (p.roomType === 'ammo_depot') {
      for (const s of p.spots.containers || []) addContainer(s.x, s.y, 'ammo');
      continue;
    }
    if (p.roomType === 'vault') {
      // Vault: vault caches only — never weapon racks. Cap 1 per vault room.
      for (const s of (p.spots.containers || []).slice(0, 1)) addContainer(s.x, s.y, 'vault', { vault: p.id, quality: 2 });
      continue;
    }
    if (p.roomType === 'armory') {
      const spots = p.spots.containers || [];
      if (spots[0]) addContainer(spots[0].x, spots[0].y, 'armory', { vault: p.id, quality: 2 });
      else addContainer(p.x + Math.floor(p.w / 2), p.y + Math.floor(p.h / 2), 'armory', { vault: p.id, quality: 2 });
      if (spots[1]) addContainer(spots[1].x, spots[1].y, 'weapon', { quality: 2 });
      continue;
    }
    if (p.roomType === 'arcane_shrine') {
      const spots = p.spots.containers || [];
      if (spots[0]) addContainer(spots[0].x, spots[0].y, 'arcane', { vault: p.id, quality: 2 });
      else addContainer(p.x + Math.floor(p.w / 2), p.y + Math.floor(p.h / 2), 'arcane', { vault: p.id, quality: 2 });
      continue;
    }
    if (p.roomType === 'supply_locker') {
      const spots = p.spots.containers || [];
      if (spots[0]) addContainer(spots[0].x, spots[0].y, 'supply', { vault: p.id, quality: 0 });
      else addContainer(p.x + Math.floor(p.w / 2), p.y + Math.floor(p.h / 2), 'supply', { vault: p.id, quality: 0 });
      if (spots[1]) addContainer(spots[1].x, spots[1].y, 'ammo');
      continue;
    }
    if (p.roomType === 'breach') {
      for (const s of (p.spots.containers || []).slice(0, 1)) addContainer(s.x, s.y, 'breach', { breach: p.id, quality: 1 });
      continue;
    }
    if (p.roomType === 'reliquary') {
      const spots = p.spots.containers || [];
      if (spots[0]) addContainer(spots[0].x, spots[0].y, 'vault', { vault: p.id, quality: 2, reliquaryMain: true }, { allowQuest: true });
      // Guaranteed sealed inner weapon rack
      if (spots[1]) addContainer(spots[1].x, spots[1].y, 'weapon', { reliquaryInner: true, sealed: true, quality: 3 }, { allowQuest: true });
      else {
        const cx = p.x + Math.floor(p.w / 2);
        const cy = p.y + Math.floor(p.h / 2);
        if (!addContainer(cx, cy, 'weapon', { reliquaryInner: true, sealed: true, quality: 3 }, { allowQuest: true })) {
          addContainer(cx + 1, cy, 'weapon', { reliquaryInner: true, sealed: true, quality: 3 }, { allowQuest: true });
        }
      }
      continue;
    }
    if (p.roomType === 'overgrown_armory') {
      // Guaranteed vine-locked weapon; skip generic spot fill for weapons
      const spot = p.spots.containers?.[0];
      const c = spot ? [spot.x, spot.y] : [p.x + Math.floor(p.w / 2), p.y + Math.floor(p.h / 2)];
      addContainer(c[0], c[1], 'weapon', { vineLocked: true }, { allowQuest: true });
      for (const s of (p.spots.containers || []).slice(1)) {
        if (s.kind === 'weapon') continue;
        addContainer(s.x, s.y, s.kind === 'ammo' ? 'ammo' : 'main_big');
      }
      continue;
    }
    if (p.roomType === 'foreman_office') {
      // Keep the authored office containers even when a quest marker sits nearby.
      for (const s of p.spots.containers || []) {
        if (s.kind === 'weapon') continue;
        const kind = s.kind === 'ammo' ? 'ammo' : 'main_big';
        if (addContainer(s.x, s.y, kind, {}, { allowQuest: true })) continue;
        const fallback = pickWalkInRoom(p);
        if (fallback) addContainer(fallback.x, fallback.y, kind, {}, { allowQuest: true });
      }
      continue;
    }
    // Skip auto main_big from every room spot — fill to budget below (Round 4 ~16 total).
    for (const s of p.spots.containers || []) {
      if (s.kind === 'ammo') addContainer(s.x, s.y, 'ammo');
      // weapon / main handled by fill targets
    }
  }

  const isSmall = (k) => k === 'ammo' || k === 'main_small';
  const isBig = (k) => k === 'main_big' || k === 'breach' || k === 'vault' || k === 'weapon' || k === 'armory' || k === 'arcane' || k === 'supply';
  const smallCap = C.smallCap ?? 8;
  const bigCap = C.bigCap ?? 8;
  const countSmall = () => containers.filter((c) => isSmall(c.kind)).length;
  const countBig = () => containers.filter((c) => isBig(c.kind)).length;

  // Ammo containers — fill toward small budget
  const ammoTarget = Math.min(C.ammoPerMap ?? 3, smallCap);
  for (let tries = 0; containers.filter((c) => c.kind === 'ammo').length < ammoTarget && countSmall() < smallCap && tries < 80; tries++) {
    const ammoRooms = placed.filter((p) => ['normal', 'ammo_depot', 'crypt_candles', 'nest_chamber', 'foreman_office'].includes(p.roomType));
    const room = (ammoRooms.length ? rng.pick(ammoRooms) : rng.pick(placed.filter((p) => p.roomType === 'normal')));
    if (!room) break;
    const c = pickFloor((c) => (
      farFrom(containerCells, C.minDist ?? 4)(c)
      && !nearQuest(c[0], c[1], 2)
      && c[0] > room.x && c[0] < room.x + room.w
      && c[1] > room.y && c[1] < room.y + room.h
    ), 80) || pickFloor((c) => farFrom(containerCells, 3)(c) && !nearQuest(c[0], c[1], 2), 120, hallCells.length ? hallCells : floorCells);
    if (c) addContainer(c[0], c[1], 'ammo');
  }

  // SMALL mains in hallways only
  const smallTarget = Math.min(C.mainSmallBase ?? 5, smallCap);
  for (let i = containers.filter((c) => c.kind === 'main_small').length; i < smallTarget && countSmall() < smallCap; i++) {
    const c = pickFloor((c) => farFrom(containerCells, C.minDist ?? 5)(c) && farFrom(spawns, 8)(c) && !nearQuest(c[0], c[1], 2), 200, hallCells.length ? hallCells : floorCells);
    if (c) addContainer(c[0], c[1], 'main_small');
  }

  // BIG mains fill in rooms (budget remaining after vault/breach)
  const bigTarget = C.mainBigBase ?? 4;
  for (let i = containers.filter((c) => c.kind === 'main_big').length; i < bigTarget && countBig() < bigCap; i++) {
    const roomsPool = placed.filter((p) => ['normal', 'foreman_office', 'nest_chamber', 'crypt_candles'].includes(p.roomType));
    const room = roomsPool.length ? rng.pick(roomsPool) : rng.pick(placed);
    if (!room) break;
    const c = pickFloor((c) => (
      farFrom(containerCells, C.minDist ?? 5)(c)
      && !nearQuest(c[0], c[1], 2)
      && c[0] > room.x && c[0] < room.x + room.w
      && c[1] > room.y && c[1] < room.y + room.h
      && roomMask[idx(c[0], c[1])]
    ), 100);
    if (c) addContainer(c[0], c[1], 'main_big');
  }

  // Weapon containers: Armory + Reliquary already guaranteed above.
  // Soft target ~0.3–0.6 extras/raid: at most one more (Foreman preferred).
  const weaponChance = C.weaponChance ?? 0.12;
  const foremanChance = C.foremanWeaponChance ?? 0.55;
  const weaponCandidates = placed.filter((p) => (
    p.roomType !== 'reliquary' && p.roomType !== 'overgrown_armory'
    && p.roomType !== 'vault' && p.roomType !== 'ammo_depot'
    && p.roomType !== 'armory' && p.roomType !== 'arcane_shrine' && p.roomType !== 'supply_locker'
    && (p.roomType === 'foreman_office' || p.weaponEligible)
  ));
  weaponCandidates.sort((a, b) => (b.roomType === 'foreman_office' ? 1 : 0) - (a.roomType === 'foreman_office' ? 1 : 0));
  let extraWeapons = 0;
  for (const p of weaponCandidates) {
    if (extraWeapons >= 1 || countBig() >= bigCap) break;
    const chance = p.roomType === 'foreman_office' ? foremanChance : weaponChance;
    if (!rng.chance(chance)) continue;
    const freeSpot = (p.spots.containers || []).find((s) => !cellTaken(s.x, s.y));
    const c = freeSpot
      ? [freeSpot.x, freeSpot.y]
      : pickFloor((cell) => (
        !cellTaken(cell[0], cell[1])
        && !nearQuest(cell[0], cell[1], 2)
        && cell[0] > p.x && cell[0] < p.x + p.w
        && cell[1] > p.y && cell[1] < p.y + p.h
      ), 40) || [p.x + Math.floor(p.w / 2) + 1, p.y + Math.floor(p.h / 2)];
    if (addContainer(c[0], c[1], 'weapon')) extraWeapons++;
  }

  // Reachability with containers treated as solid — relocate any that trap routes
  // or seal off floor tiles (e.g. two diagonal containers cutting a corner).
  function floodWithContainers() {
    const block = new Set(containerCells.map(([x, y]) => `${x},${y}`));
    const seenC = new Uint8Array(W * H);
    const [sx, sy] = spawns[0];
    const stack = [[sx, sy]];
    seenC[idx(sx, sy)] = 1;
    while (stack.length) {
      const [cx, cy] = stack.pop();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx; const ny = cy + dy;
        if (!inb(nx, ny) || seenC[idx(nx, ny)]) continue;
        if (block.has(`${nx},${ny}`)) continue;
        const t = grid[idx(nx, ny)];
        if (blocksReach(t)) continue;
        seenC[idx(nx, ny)] = 1;
        stack.push([nx, ny]);
      }
    }
    return seenC;
  }
  function walkableInRoom(p) {
    // Prefer quest/altar spots, else any reachable floor inside the stamp.
    const prefer = p.altarSpot || p.spots?.quest?.[0];
    if (prefer && walkOk(prefer.x, prefer.y)) return [prefer.x, prefer.y];
    for (let y = p.y; y < p.y + p.h; y++) {
      for (let x = p.x; x < p.x + p.w; x++) {
        if (walkOk(x, y) && roomMask[idx(x, y)]) return [x, y];
      }
    }
    return null;
  }
  const criticalPts = [
    ...extracts.map((e) => [e.x, e.y]),
    ...questReachSpots(quests),
    ...placed
      .filter((p) => ['foreman_office', 'heart_tree', 'reliquary', 'waypoint', 'hatch'].includes(p.roomType))
      .map((p) => walkableInRoom(p))
      .filter(Boolean),
  ];
  function criticalOk(seenC) {
    return criticalPts.every(([x, y]) => inb(x, y) && !!seenC[idx(x, y)]);
  }
  // Floor reachable without containers (baseline for cut-off detection).
  const seenFree = floodFrom(spawns[0][0], spawns[0][1]);
  function cutOffCount(seenC) {
    const block = new Set(containerCells.map(([x, y]) => `${x},${y}`));
    let n = 0;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (!seenFree[idx(x, y)]) continue;
        if (block.has(`${x},${y}`)) continue;
        if (blocksReach(grid[idx(x, y)])) continue;
        if (!seenC[idx(x, y)]) n++;
      }
    }
    return n;
  }
  function placementScoreOk(seenC) {
    return criticalOk(seenC) && cutOffCount(seenC) === 0;
  }
  function tryRelocateContainer(c, i) {
    const ci = containerCells.findIndex((p) => p[0] === c.x && p[1] === c.y);
    if (ci < 0) return false;
    const seenBefore = floodWithContainers();
    const before = cutOffCount(seenBefore);
    const critBefore = criticalOk(seenBefore);
    containerCells.splice(ci, 1);
    const seenWithout = floodWithContainers();
    const after = cutOffCount(seenWithout);
    const critAfter = criticalOk(seenWithout);
    const helps = (after < before) || (!critBefore && critAfter);
    if (!helps) {
      containerCells.splice(ci, 0, [c.x, c.y]);
      return false;
    }
    const neu = pickFloor((cell) => (
      !cellTaken(cell[0], cell[1])
      && placementSafe(cell[0], cell[1])
      && !nearQuest(cell[0], cell[1], 2)
      && farFrom(spawns, 6)(cell)
    ), 400);
    if (neu) {
      c.x = neu[0]; c.y = neu[1];
      containerCells.push(neu);
      const seenNew = floodWithContainers();
      if (placementScoreOk(seenNew) || cutOffCount(seenNew) < before) {
        return true;
      }
      // New spot still seals — drop instead of keeping the offender.
      containerCells.pop();
      containers.splice(i, 1);
      return true;
    }
    containers.splice(i, 1);
    return true;
  }

  // Trim to ~8 small / ~8 big if special rooms overshot the budget.
  const officeRoom = placed.find((p) => p.roomType === 'foreman_office');
  const inForemanOffice = (c) => !!officeRoom
    && c.x >= officeRoom.x && c.x < officeRoom.x + officeRoom.w
    && c.y >= officeRoom.y && c.y < officeRoom.y + officeRoom.h;
  function trimContainers(pred, cap) {
    while (containers.filter((c) => pred(c.kind)).length > cap) {
      // Prefer removing fill kinds over vault/breach/weapon. Keep the office containers.
      const order = ['main_big', 'main_small', 'ammo', 'weapon', 'breach', 'vault'];
      let removed = false;
      for (const kind of order) {
        if (!pred(kind)) continue;
        const i = containers.findIndex((c) => c.kind === kind && !inForemanOffice(c));
        if (i < 0) continue;
        const c = containers[i];
        const ci = containerCells.findIndex((p) => p[0] === c.x && p[1] === c.y);
        if (ci >= 0) containerCells.splice(ci, 1);
        containers.splice(i, 1);
        removed = true;
        break;
      }
      if (!removed) break;
    }
  }
  trimContainers(isSmall, smallCap);
  trimContainers(isBig, bigCap);

  let seenC = floodWithContainers();
  // Pass 1: reopen critical routes; Pass 2: clear any sealed-off floor tiles.
  for (let pass = 0; pass < 4 && !placementScoreOk(seenC); pass++) {
    for (let i = containers.length - 1; i >= 0; i--) {
      if (placementScoreOk(seenC)) break;
      const c = containers[i];
      // Skip sealed/reliquary/armory guaranteed caches inside their rooms.
      if (c.reliquaryInner || c.vineLocked || c.reliquaryMain) continue;
      if (tryRelocateContainer(c, i)) {
        seenC = floodWithContainers();
      }
    }
    seenC = floodWithContainers();
  }

  // --- Props (no fake containers) ---
  const FAKE = new Set(['crate', 'urn', 'sarcophagus', 'minecart', 'chest', 'pod']);
  const propSet = (biome.propSet || []).filter((k) => !FAKE.has(k));
  const props = [];
  for (const p of placed) {
    for (const pr of p.props || []) {
      if (!FAKE.has(pr.kind)) props.push(pr);
    }
    for (const pr of p.spots.props || []) {
      const kind = pr.kind || (propSet.length ? rng.pick(propSet) : 'bones');
      props.push({ x: pr.x, y: pr.y, kind });
    }
    // Special room prop flavor
    if (p.roomType === 'glowshroom_grotto') {
      props.push({ x: p.x + Math.floor(p.w / 2), y: p.y + Math.floor(p.h / 2), kind: 'glowshroom' });
    }
    if (p.roomType === 'crypt_candles') {
      for (const s of p.spots.props || []) props.push({ x: s.x, y: s.y, kind: 'candles' });
    }
  }
  const propCells = props.map((p) => [p.x, p.y]);
  const propForbidden = buildPropForbidden(grid, W, H, roomMask, doorTiles);
  const officeTiles = new Set();
  for (const p of placed) {
    if (p.roomType !== 'foreman_office') continue;
    for (let y = p.y; y < p.y + p.h; y++) {
      for (let x = p.x; x < p.x + p.w; x++) officeTiles.add(`${x},${y}`);
    }
  }
  const propCount = Math.round(biome.size * (G.props?.density ?? 0.5) * 0.55);
  for (let i = 0; i < propCount; i++) {
    const c = pickFloor((c) => (
      farFrom(containerCells, 2)(c)
      && farFrom(propCells, 3)(c)
      && farFrom(spawns, 4)(c)
      && !officeTiles.has(`${c[0]},${c[1]}`)
      && propSpotAllowed(c[0], c[1], propForbidden, roomMask, W)
    ), 120);
    if (!c || !propSet.length) continue;
    propCells.push(c);
    props.push({ x: c[0], y: c[1], kind: rng.pick(propSet) });
  }

  // --- Enemies ---
  const enemies = [];
  let eid = 0;
  for (const p of placed) {
    for (const e of p.enemies || []) enemies.push({ id: 'e' + eid++, type: e.type || 'zombie', x: e.x, y: e.y });
    if (p.roomType === 'nest_chamber') {
      // Dense nest
      for (let k = 0; k < 8; k++) {
        const ox = rng.int(1, p.w - 2);
        const oy = rng.int(1, p.h - 2);
        const type = rng.pick(FAMILY_TYPES.beasts);
        enemies.push({ id: 'e' + eid++, type, x: p.x + ox, y: p.y + oy, nest: true });
      }
    }
  }
  const En = G.enemies;
  const nestCount = Math.round(biome.enemyCount / En.nestDivisor);
  const nests = [];
  const total = biome.enemyCount + (players - 1) * En.perExtraPlayer;
  for (let i = 0; i < nestCount; i++) {
    const c = pickFloor((c) => farFrom(spawns, En.nestMinSpawn)(c) && farFrom(nests, En.nestMinDist)(c) && reachable(c[0], c[1]), 250);
    if (!c) continue;
    nests.push(c);
  }
  const perNest = Math.max(En.perNestMin, Math.round(total / Math.max(1, nests.length)));
  for (const nst of nests) {
    const fam = rng.weighted(biome.families);
    const count = rng.int(perNest - 1, perNest + 1);
    for (let k = 0; k < count; k++) {
      let type = rng.pick(FAMILY_TYPES[fam]);
      if (type === 'turret' && k > 0) type = 'drone';
      const ox = rng.int(-En.nestJitter, En.nestJitter);
      const oy = rng.int(-En.nestJitter, En.nestJitter);
      const x = nst[0] + ox;
      const y = nst[1] + oy;
      if (!inb(x, y) || isSolid(grid[idx(x, y)])) continue;
      if (type === 'swarm') {
        for (let s = 0; s < ENEMIES.swarm.group; s++) enemies.push({ id: 'e' + eid++, type, x: x + rng.float(-0.4, 0.4), y: y + rng.float(-0.4, 0.4), nest: true });
      } else enemies.push({ id: 'e' + eid++, type, x, y, nest: true });
    }
  }
  // Veteran promotion: ~12% of non-swarm, non-elite standard room enemies (scaled by raid tier eliteMul)
  const vetChance = eliteMul > 1 ? Math.min(0.6, 0.12 * eliteMul) : 0.12;
  for (const e of enemies) {
    if (e.boss || e.elite || e.type === 'swarm' || e.type === 'target_dummy') continue;
    if (ENEMIES[e.type]?.elite) continue;
    if (rng.chance(vetChance)) e.elite = true;
  }
  // Bespoke biome elites: 1-2 per raid in non-spawn rooms (scaled by raid tier eliteMul)
  const biomeElites = BIOME_ELITES[biomeKey] || BIOME_ELITES[questBiomeKey] || [];
  if (biomeElites.length) {
    const excludedRooms = new Set(['spawn', 'vault', 'armory', 'arcane_shrine', 'supply_locker', 'boss']);
    const candidates = placed.filter((p) => !excludedRooms.has(p.roomType));
    rng.shuffle(candidates);
    const baseElites = rng.int(1, 2);
    const targetElites = eliteMul > 1 ? Math.min(4, Math.round(baseElites * eliteMul)) : baseElites;
    let spawnedElites = 0;
    const trySpawnEliteIn = (p, minDist) => {
      for (let tries = 0; tries < 24; tries++) {
        const rx = rng.int(p.x + 1, p.x + p.w - 2);
        const ry = rng.int(p.y + 1, p.y + p.h - 2);
        if (!inb(rx, ry) || isSolid(grid[idx(rx, ry)])) continue;
        if (!reachable(rx, ry)) continue;
        if (!farFrom(spawns, minDist)([rx, ry])) continue;
        const type = rng.pick(biomeElites);
        enemies.push({ id: 'e' + eid++, type, x: rx, y: ry, nest: true, elite: true });
        return true;
      }
      return false;
    };
    for (const p of candidates) {
      if (spawnedElites >= targetElites) break;
      if (trySpawnEliteIn(p, En.nestMinSpawn)) spawnedElites++;
    }
    if (spawnedElites === 0) {
      for (const p of candidates) {
        if (trySpawnEliteIn(p, 6)) {
          spawnedElites++;
          break;
        }
      }
    }
  }
  if (rooms.boss) enemies.push({ id: 'boss', type: biome.boss, x: rooms.boss.cx, y: rooms.boss.cy, boss: true });

  // Validate quest spots reachable; reconnect via door tunnels if needed
  seen = floodFrom(spawns[0][0], spawns[0][1]);
  for (const spot of questReachSpots(quests)) {
    if (seen[idx(spot[0], spot[1])]) continue;
    const host = placed.find((p) => p.x <= spot[0] && spot[0] < p.x + p.w && p.y <= spot[1] && spot[1] < p.y + p.h);
    if (host) {
      forceConnectRoom(host, seen);
      seen = floodFrom(spawns[0][0], spawns[0][1]);
    }
  }

  // Prefer floor lore near biome-tagged special rooms (and turrets / boss when tagged).
  const lorePrefs = LORE.filter((l) => (l.map === biomeKey || l.map === questBiomeKey || l.map === biome.id) && l.room).map((l) => l.room);
  const prefOrder = [];
  for (const rt of lorePrefs) {
    if (!prefOrder.includes(rt)) prefOrder.push(rt);
  }
  for (let i = prefOrder.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [prefOrder[i], prefOrder[j]] = [prefOrder[j], prefOrder[i]];
  }
  const usedLoreRooms = new Set();
  const loreCells = [];
  const lore = [];
  const pickLoreNearRoom = (rt) => {
    if (rt === 'turret') {
      const turrets = enemies.filter((e) => e.type === 'turret');
      if (!turrets.length) return null;
      const t = rng.pick(turrets);
      const tx = Math.floor(t.x);
      const ty = Math.floor(t.y);
      return pickFloor(
        (c) => farFrom(spawns, 8)(c) && farFrom(loreCells, 6)(c) && reachable(c[0], c[1])
          && (c[0] - tx) ** 2 + (c[1] - ty) ** 2 <= 36,
        120,
      );
    }
    const room = placed.find((p) => p.roomType === rt);
    if (!room) return null;
    const spot = pickWalkInRoom(room);
    if (!spot) return null;
    if (!farFrom(spawns, 6)([spot.x, spot.y]) || !farFrom(loreCells, 4)([spot.x, spot.y])) return null;
    return [spot.x, spot.y];
  };
  for (let i = 0; i < 3; i++) {
    let c = null;
    let roomTag = null;
    for (const rt of prefOrder) {
      if (usedLoreRooms.has(rt)) continue;
      c = pickLoreNearRoom(rt);
      if (c) {
        roomTag = rt;
        usedLoreRooms.add(rt);
        break;
      }
    }
    if (!c) {
      c = pickFloor((cell) => farFrom(spawns, 12)(cell) && farFrom(loreCells, 8)(cell) && reachable(cell[0], cell[1]), 200);
    }
    if (c) {
      loreCells.push(c);
      lore.push({ id: 'lore' + i, x: c[0], y: c[1], room: roomTag || undefined });
    }
  }

  let miasmaOrigin = floorCells[0] || [1, 1];
  let bestD = -1;
  const avg = spawns.reduce((a, s) => [a[0] + s[0] / spawns.length, a[1] + s[1] / spawns.length], [0, 0]);
  for (let i = 0; i < 200; i++) {
    const c = rng.pick(floorCells);
    const d = dist2(c, avg);
    if (d > bestD) { bestD = d; miasmaOrigin = c; }
  }

  // Re-assert doors after corridor reconnect / reachability carves
  function reassertLockedDoors() {
    for (const p of placed) {
      for (let di = 0; di < p.doors.length; di++) {
        const d = p.doors[di];
        if (!inb(d.wx, d.wy)) continue;
        if ((p.roomType === 'vault' || p.roomType === 'armory' || p.roomType === 'arcane_shrine' || p.roomType === 'supply_locker') && di === 0) {
          sealDoorwaySpan(d.wx, d.wy, d.dir, T.VAULT_DOOR);
        } else if (p.roomType === 'breach' || p.roomType === 'reliquary') {
          // All breach/reliquary doorway spans stay jammed.
          sealDoorwaySpan(d.wx, d.wy, d.dir, T.CRACK);
        } else {
          openDoorway(d.wx, d.wy, d.dir);
        }
      }
    }
  }
  reassertLockedDoors();

  // Fix dead-end hallways / orphan doorways: every doorway must lead into a hallway or room.
  fixDeadEnds(grid, W, H, roomMask, doorOpen, placed, rng);
  sealHallwayDeadEnds(grid, W, H, roomMask);
  ensureMinHallwayWidth(grid, W, H, roomMask, doorOpen, 3);
  // Reconcile: thickening can leave stubs; seal then re-thicken once more without another dead-end carve pass.
  sealHallwayDeadEnds(grid, W, H, roomMask);
  ensureMinHallwayWidth(grid, W, H, roomMask, doorOpen, 3);
  sealIsolatedHallCells(grid, W, H, roomMask);

  // Hallway passes must not leave walkable gaps beside locked doors.
  reassertLockedDoors();

  // Final invariant: every vault/keyed door's outside tile must be reachable from spawn.
  // Hallway dead-end sealing can strand approaches after the mid-gen orphan pass.
  {
    const [sx, sy] = spawns[0];
    let reach = floodFrom(sx, sy);
    for (let pass = 0; pass < 8; pass++) {
      let fixed = false;
      for (const p of placed) {
        if (p.roomType !== 'vault' && p.roomType !== 'armory'
          && p.roomType !== 'arcane_shrine' && p.roomType !== 'supply_locker') continue;
        if (vaultApproachReachable(p, reach)) continue;
        reconnectVaultApproach(p, reach);
        reassertLockedDoors();
        reach = floodFrom(sx, sy);
        fixed = true;
      }
      if (!fixed) break;
    }
  }

  // Drop leftover short cul-de-sacs (3-wide unused-door / thicken stubs).
  sealShortHallwayStubs(grid, W, H, roomMask, placed, 15);
  sealHallwayDeadEnds(grid, W, H, roomMask);
  sealIsolatedHallCells(grid, W, H, roomMask);
  reassertLockedDoors();

  // Stub sealing can isolate a room — reconnect all orphans, then prune tips only.
  {
    const [sx, sy] = spawns[0];
    let reach = floodFrom(sx, sy);
    for (let pass = 0; pass < 8; pass++) {
      let fixed = false;
      for (const p of placed) {
        const cx = p.x + Math.floor(p.w / 2);
        const cy = p.y + Math.floor(p.h / 2);
        if (p.roomType === 'vault' || p.roomType === 'armory'
          || p.roomType === 'arcane_shrine' || p.roomType === 'supply_locker') {
          if (vaultApproachReachable(p, reach)) continue;
          reconnectVaultApproach(p, reach);
          reassertLockedDoors();
          reach = floodFrom(sx, sy);
          fixed = true;
          continue;
        }
        if (reach[idx(cx, cy)]) continue;
        forceConnectRoom(p, reach);
        reassertLockedDoors();
        reach = floodFrom(sx, sy);
        fixed = true;
      }
      if (!fixed) break;
    }
  }
  sealHallwayDeadEnds(grid, W, H, roomMask);
  ensureMinHallwayWidth(grid, W, H, roomMask, doorOpen, 3);
  sealHallwayDeadEnds(grid, W, H, roomMask);
  sealShortHallwayStubs(grid, W, H, roomMask, placed, 15);
  sealHallwayDeadEnds(grid, W, H, roomMask);
  sealIsolatedHallCells(grid, W, H, roomMask);
  reassertLockedDoors();
  // Door-closing stub seal may isolate a room — reconnect once with no further stub seal.
  {
    const [sx, sy] = spawns[0];
    let reach = floodFrom(sx, sy);
    for (let pass = 0; pass < 6; pass++) {
      let fixed = false;
      for (const p of placed) {
        const cx = p.x + Math.floor(p.w / 2);
        const cy = p.y + Math.floor(p.h / 2);
        if (p.roomType === 'vault' || p.roomType === 'armory'
          || p.roomType === 'arcane_shrine' || p.roomType === 'supply_locker') {
          if (vaultApproachReachable(p, reach)) continue;
          reconnectVaultApproach(p, reach);
          reassertLockedDoors();
          reach = floodFrom(sx, sy);
          fixed = true;
          continue;
        }
        if (reach[idx(cx, cy)]) continue;
        forceConnectRoom(p, reach);
        reassertLockedDoors();
        reach = floodFrom(sx, sy);
        fixed = true;
      }
      if (!fixed) break;
    }
  }
  sealHallwayDeadEnds(grid, W, H, roomMask);
  // Final stub sweep after reconnect (skips stubs that would remove a room's last door).
  sealShortHallwayStubs(grid, W, H, roomMask, placed, 18);
  sealHallwayDeadEnds(grid, W, H, roomMask);
  sealIsolatedHallCells(grid, W, H, roomMask);
  ensureMinHallwayWidth(grid, W, H, roomMask, doorOpen, 3);
  sealHallwayDeadEnds(grid, W, H, roomMask);
  // One more stub pass after thicken — observatory maps are large enough that
  // width expand can recreate short edge alcoves.
  sealShortHallwayStubs(grid, W, H, roomMask, placed, 22);
  sealHallwayDeadEnds(grid, W, H, roomMask);
  sealIsolatedHallCells(grid, W, H, roomMask);
  reassertLockedDoors();

  // Drop doorway records whose outward tile is no longer walkable after stub sealing.
  // (Validators treat those as orphan doors even when the room stays reachable.)
  {
    const walk = (x, y) => inb(x, y) && isWalk(grid[idx(x, y)]);
    const dirs = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
    for (const p of placed) {
      if (p.roomType === 'vault' || p.roomType === 'armory'
        || p.roomType === 'arcane_shrine' || p.roomType === 'supply_locker') {
        continue;
      }
      // Breach / reliquary: ensure jammed mouths have approach floor; drop edge-facing
      // orphans that cannot be approached (map border / solid rock).
      if (p.roomType === 'breach' || p.roomType === 'reliquary') {
        const kept = [];
        for (const d of p.doors || []) {
          const [dx, dy] = dirs[d.dir] || [0, -1];
          let ox = d.wx + dx;
          let oy = d.wy + dy;
          if (!walk(ox, oy)) {
            for (let step = 0; step < 6; step++) {
              if (!inb(ox, oy) || ox <= 1 || oy <= 1 || ox >= W - 2 || oy >= H - 2) break;
              if (roomMask[idx(ox, oy)] && !doorOpen[idx(ox, oy)]) break;
              if (grid[idx(ox, oy)] === T.VAULT_DOOR) break;
              grid[idx(ox, oy)] = T.FLOOR;
              doorOpen[idx(ox, oy)] = 1;
              if (walk(ox + dx, oy + dy) || step === 5) break;
              ox += dx;
              oy += dy;
            }
          }
          if (walk(d.wx, d.wy) && walk(d.wx + dx, d.wy + dy)) kept.push(d);
        }
        p.doors = kept;
        continue;
      }
      p.doors = (p.doors || []).filter((d) => {
        const [dx, dy] = dirs[d.dir] || [0, -1];
        return walk(d.wx, d.wy) && walk(d.wx + dx, d.wy + dy);
      });
    }
  }

  // Keep vault/breach metadata in sync with the final sealed spans (sprites + open/breach clear all tiles).
  for (const v of rooms.vaults) {
    const p = placed.find((x) => x.id === v.id);
    const d = p?.doors?.[0];
    if (!d) continue;
    v.tiles = doorwaySpanTiles(d.wx, d.wy, d.dir);
    v.door = v.tiles[0];
  }
  for (const b of rooms.breach) {
    const baseId = b.reliquary ? String(b.id).replace(/_jam$/, '') : b.id;
    const p = placed.find((x) => x.id === baseId);
    if (!p?.doors?.length) continue;
    const cracks = [];
    for (const d of p.doors) {
      for (const tile of doorwaySpanTiles(d.wx, d.wy, d.dir)) cracks.push(tile);
    }
    if (cracks.length) {
      b.cracks = cracks;
      b.door = cracks[0];
    }
  }

  const interact = placeBiomeInteractivity({
    grid, W, H, biomeId: biomeKey, rng,
    placedRooms: placed.map((p) => ({
      x: p.x, y: p.y, w: p.w, h: p.h, wingId: p.wingId || null,
    })),
    props, spawns,
    roomMask,
    doorTiles,
  });

  const occupied = new Set([
    ...containers.map((c) => `${c.x},${c.y}`),
    ...spawns.map((s) => `${s[0]},${s[1]}`),
  ]);
  const clearedProps = clearPropsFromPassages(props, {
    grid, W, H, roomMask, doorTiles, occupied,
  });
  props.length = 0;
  props.push(...clearedProps);
  arrangeForemanOffices(props, { grid, W, H, roomMask, doorTiles, placed, containers });
  const clearedCover = clearInteractivesFromPassages(interact.cover, {
    grid, W, H, roomMask, doorTiles, occupied: new Set(occupied),
  });
  const clearedExplosives = clearInteractivesFromPassages(interact.explosives, {
    grid, W, H, roomMask, doorTiles, occupied: new Set(occupied),
  });
  interact.cover = clearedCover;
  interact.explosives = clearedExplosives;

  return {
    w: W, h: H, grid, spawns, rooms,
    extracts,
    generator: null,
    portalSpots: [],
    containers, props, enemies, lore, quests,
    cover: interact.cover,
    explosives: interact.explosives,
    biomeTraps: interact.biomeTraps,
    shortcuts: interact.shortcuts,
    hazardMarkers: interact.hazardMarkers,
    hazardSafe: interact.hazardSafe,
    wings: wingLayout ? {
      spawnSide: wingLayout.spawnSide,
      bands: wingLayout.bands,
      labels: Object.fromEntries(Object.entries(WING_META).map(([k, v]) => [k, v.wingName])),
    } : null,
    placedRooms: placed.map((p) => ({
      id: p.id, type: p.roomType, x: p.x, y: p.y, w: p.w, h: p.h,
      weaponEligible: p.weaponEligible,
      altarSpot: p.altarSpot || null,
      spots: p.spots || null,
      doors: (p.doors || []).map((d) => ({ x: d.wx, y: d.wy, dir: d.dir })),
      wingId: p.wingId || null,
      wingName: p.wingName || (p.wingId && WING_META[p.wingId]?.wingName) || null,
      landmarkName: p.landmarkName || null,
    })),
    miasmaOrigin: { x: miasmaOrigin[0], y: miasmaOrigin[1] },
    seed,
    genMode: 'rooms',
    biomeId: biomeKey,
  };
}

/**
 * Expand hallway cells whose local cross-section is thinner than `minW`.
 * Local width = min(NS contiguous walkable span, EW contiguous walkable span).
 */
function ensureMinHallwayWidth(grid, W, H, roomMask, doorOpen, minW = 3) {
  const idx = (x, y) => y * W + x;
  const inb = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  const walk = (x, y) => inb(x, y) && isWalk(grid[idx(x, y)]);
  const spanNS = (x, y) => {
    let n = 1;
    for (let yy = y - 1; walk(x, yy); yy--) n++;
    for (let yy = y + 1; walk(x, yy); yy++) n++;
    return n;
  };
  const spanEW = (x, y) => {
    let n = 1;
    for (let xx = x - 1; walk(xx, y); xx--) n++;
    for (let xx = x + 1; walk(xx, y); xx++) n++;
    return n;
  };
  const carve = (x, y) => {
    if (!inb(x, y) || x <= 1 || y <= 1 || x >= W - 2 || y >= H - 2) return;
    if (roomMask[idx(x, y)] && !(doorOpen && doorOpen[idx(x, y)])) return;
    const t = grid[idx(x, y)];
    if (t === T.WATER || t === T.VAULT_FLOOR || t === T.VAULT_DOOR || t === T.CRACK) return;
    grid[idx(x, y)] = T.FLOOR;
  };
  for (let pass = 0; pass < 6; pass++) {
    let changed = false;
    for (let y = 2; y < H - 2; y++)
      for (let x = 2; x < W - 2; x++) {
        if (!walk(x, y) || roomMask[idx(x, y)]) continue;
        const ns = spanNS(x, y);
        const ew = spanEW(x, y);
        const local = Math.min(ns, ew);
        if (local >= minW) continue;
        // Expand along the short axis. Also stitch along the long axis so new cells
        // are never degree-1 stubs (which seal / connectivity checks would reject).
        if (ns <= ew) {
          for (let d = 1; d <= Math.ceil((minW - ns) / 2) + 1; d++) {
            for (const oy of [-d, d]) {
              carve(x, y + oy);
              carve(x - 1, y + oy);
              carve(x + 1, y + oy);
            }
          }
        } else {
          for (let d = 1; d <= Math.ceil((minW - ew) / 2) + 1; d++) {
            for (const ox of [-d, d]) {
              carve(x + ox, y);
              carve(x + ox, y - 1);
              carve(x + ox, y + 1);
            }
          }
        }
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) carve(x + dx, y + dy);
        changed = true;
      }
    if (!changed) break;
  }
}

/** Report mid-hallway cells thinner than minW (for tests).
 * Skips map-border band and cells abutting a room (2-wide door mouths can read as 2).
 */
export function validateHallwayMinWidth(level, minW = 3) {
  const { w: W, h: H, grid, placedRooms = [] } = level;
  const idx = (x, y) => y * W + x;
  const inb = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  // Full room footprints (walls included) — room walls are not carvable hallway rock.
  const roomMask = new Uint8Array(W * H);
  for (const p of placedRooms) {
    for (let y = p.y; y < p.y + p.h; y++)
      for (let x = p.x; x < p.x + p.w; x++) {
        if (inb(x, y)) roomMask[idx(x, y)] = 1;
      }
  }
  const walk = (x, y) => inb(x, y) && isWalk(grid[idx(x, y)]);
  const carvableRock = (x, y) => inb(x, y) && x > 1 && y > 1 && x < W - 2 && y < H - 2
    && !walk(x, y) && !roomMask[idx(x, y)];
  const thin = [];
  for (let y = 4; y < H - 4; y++)
    for (let x = 4; x < W - 4; x++) {
      if (!walk(x, y) || roomMask[idx(x, y)]) continue;
      let touchesRoom = false;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (inb(x + dx, y + dy) && roomMask[idx(x + dx, y + dy)]) touchesRoom = true;
      }
      if (touchesRoom) continue; // doorway mouth — doors are 2 wide by design
      let ns = 1; let ew = 1;
      for (let yy = y - 1; walk(x, yy); yy--) ns++;
      for (let yy = y + 1; walk(x, yy); yy++) ns++;
      for (let xx = x - 1; walk(xx, y); xx--) ew++;
      for (let xx = x + 1; walk(xx, y); xx++) ew++;
      if (Math.min(ns, ew) >= minW) continue;
      // Only fail when we could still carve rock to thicken (not pinched between room walls).
      const shortIsNS = ns <= ew;
      const expandable = shortIsNS
        ? carvableRock(x, y - 1) || carvableRock(x, y + 1) || carvableRock(x, y - 2) || carvableRock(x, y + 2)
        : carvableRock(x - 1, y) || carvableRock(x + 1, y) || carvableRock(x - 2, y) || carvableRock(x + 2, y);
      if (expandable) thin.push({ x, y, ns, ew });
    }
  return { ok: thin.length === 0, thin };
}

/** Seal hallway cells with zero walkable neighbors (orphans from thicken). */
function sealIsolatedHallCells(grid, W, H, roomMask) {
  const idx = (x, y) => y * W + x;
  const inb = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  for (let y = 1; y < H - 1; y++)
    for (let x = 1; x < W - 1; x++) {
      if (!isWalk(grid[idx(x, y)]) || roomMask[idx(x, y)]) continue;
      let n = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (inb(x + dx, y + dy) && isWalk(grid[idx(x + dx, y + dy)])) n++;
      }
      if (n === 0) grid[idx(x, y)] = T.WALL;
    }
}

/** Seal hallway cells with ≤1 walkable neighbor that do not abut a room tile. */
function sealHallwayDeadEnds(grid, W, H, roomMask) {
  const idx = (x, y) => y * W + x;
  const inb = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  for (let pass = 0; pass < 32; pass++) {
    let changed = false;
    for (let y = 1; y < H - 1; y++)
      for (let x = 1; x < W - 1; x++) {
        if (!isWalk(grid[idx(x, y)]) || roomMask[idx(x, y)]) continue;
        let n = 0;
        let touchesRoom = false;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx; const ny = y + dy;
          if (!inb(nx, ny)) continue;
          if (isWalk(grid[idx(nx, ny)])) {
            n++;
            if (roomMask[idx(nx, ny)]) touchesRoom = true;
          }
        }
        if (n === 0 || (n <= 1 && !touchesRoom)) {
          grid[idx(x, y)] = T.WALL;
          changed = true;
        }
      }
    if (!changed) break;
  }
}

/**
 * Seal short hallway islands / single-room cul-de-sacs that degree-1 sealing cannot
 * prune (3-wide stubs). When a stub only touches one room, also wall-shut the
 * abutting doorway so validation does not see an orphan mouth.
 */
function sealShortHallwayStubs(grid, W, H, roomMask, placed, maxCells = 15) {
  const idx = (x, y) => y * W + x;
  const inb = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  const roomById = new Map(placed.map((p) => [p.id, p]));
  const roomAt = (x, y) => {
    for (const p of placed) {
      if (x >= p.x && x < p.x + p.w && y >= p.y && y < p.y + p.h) return p.id;
    }
    return null;
  };
  // Walkable-in-bounds mask (matches validateNoTinyDeadEndStubs).
  const walkRoom = new Uint8Array(W * H);
  for (const p of placed) {
    for (let y = p.y; y < p.y + p.h; y++)
      for (let x = p.x; x < p.x + p.w; x++) {
        if (!inb(x, y)) continue;
        if (isWalk(grid[idx(x, y)])) walkRoom[idx(x, y)] = 1;
      }
  }
  const seen = new Uint8Array(W * H);
  for (let y = 1; y < H - 1; y++)
    for (let x = 1; x < W - 1; x++) {
      if (!isWalk(grid[idx(x, y)]) || walkRoom[idx(x, y)] || seen[idx(x, y)]) continue;
      const cells = [];
      const q = [[x, y]];
      seen[idx(x, y)] = 1;
      let touchesLocked = false;
      const touchedRooms = new Set();
      while (q.length) {
        const [cx, cy] = q.shift();
        cells.push([cx, cy]);
        const t = grid[idx(cx, cy)];
        if (t === T.VAULT_DOOR || t === T.CRACK) touchesLocked = true;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = cx + dx; const ny = cy + dy;
          if (!inb(nx, ny)) continue;
          const ni = idx(nx, ny);
          if (walkRoom[ni]) {
            const rt = grid[ni];
            if (rt === T.VAULT_DOOR || rt === T.CRACK) touchesLocked = true;
            const rid = roomAt(nx, ny);
            if (rid) touchedRooms.add(rid);
            continue;
          }
          if (!isWalk(grid[ni]) || seen[ni]) continue;
          if (roomMask[ni] && grid[ni] === T.WALL) continue;
          const ht = grid[ni];
          if (ht === T.VAULT_DOOR || ht === T.CRACK) touchesLocked = true;
          seen[ni] = 1;
          q.push([nx, ny]);
        }
      }
      if (touchesLocked) continue;
      if (cells.length === 0 || cells.length > maxCells) continue;
      if (touchedRooms.size > 1) continue;
      const stubCells = new Set(cells.map(([cx, cy]) => `${cx},${cy}`));
      // If sealing would remove a room's last non-keyed door, skip — reconnect needs it.
      if (touchedRooms.size === 1) {
        const p = roomById.get([...touchedRooms][0]);
        if (p?.doors?.length) {
          const keyed = p.roomType === 'vault' || p.roomType === 'armory'
            || p.roomType === 'arcane_shrine' || p.roomType === 'supply_locker';
          let remaining = 0;
          for (let di = 0; di < p.doors.length; di++) {
            const d = p.doors[di];
            if (keyed && di === 0) { remaining++; continue; }
            const dirs = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
            const [dx, dy] = dirs[d.dir] || [0, -1];
            const ox = d.wx + dx; const oy = d.wy + dy;
            const abutsStub = stubCells.has(`${ox},${oy}`)
              || [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([ax, ay]) => stubCells.has(`${ox + ax},${oy + ay}`));
            if (!abutsStub) remaining++;
          }
          if (remaining === 0) continue;
        }
      }
      for (const [cx, cy] of cells) grid[idx(cx, cy)] = T.WALL;
      if (touchedRooms.size !== 1) continue;
      const p = roomById.get([...touchedRooms][0]);
      if (!p?.doors?.length) continue;
      const keyed = p.roomType === 'vault' || p.roomType === 'armory'
        || p.roomType === 'arcane_shrine' || p.roomType === 'supply_locker';
      const kept = [];
      for (let di = 0; di < p.doors.length; di++) {
        const d = p.doors[di];
        if (keyed && di === 0) { kept.push(d); continue; }
        const dirs = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
        const [dx, dy] = dirs[d.dir] || [0, -1];
        const ox = d.wx + dx; const oy = d.wy + dy;
        const abutsStub = stubCells.has(`${ox},${oy}`)
          || [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([ax, ay]) => stubCells.has(`${ox + ax},${oy + ay}`));
        if (!abutsStub) { kept.push(d); continue; }
        const span = [[d.wx, d.wy]];
        const along = (d.dir === 'n' || d.dir === 's') ? [[1, 0], [-1, 0]] : [[0, 1], [0, -1]];
        for (const [ax, ay] of along) {
          const tx = d.wx + ax; const ty = d.wy + ay;
          if (inb(tx, ty) && roomMask[idx(tx, ty)]) { span.push([tx, ty]); break; }
        }
        for (const [tx, ty] of span) grid[idx(tx, ty)] = T.WALL;
      }
      p.doors = kept.length ? kept : (keyed ? p.doors.slice(0, 1) : []);
    }
}

/** Walkable for dead-end checks (floor-like tiles). */
function isWalk(t) {
  return t === T.FLOOR || t === T.PAD || t === T.RUBBLE || t === T.WATER || t === T.VAULT_FLOOR || t === T.CRACK || t === T.VAULT_DOOR;
}

/**
 * Validate hallway connectivity: no hallway stub ends in nothing.
 * A degree-1 hallway cell is allowed only when it abuts a room-edge floor (doorway).
 * Returns { ok, deadEnds }.
 */
export function validateHallwayConnectivity(level) {
  const { w: W, h: H, grid, placedRooms = [] } = level;
  const idx = (x, y) => y * W + x;
  const inb = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  // Prefer exact room footprints (walkable tiles inside placed room bounds).
  const roomMask = new Uint8Array(W * H);
  for (const p of placedRooms) {
    for (let y = p.y; y < p.y + p.h; y++)
      for (let x = p.x; x < p.x + p.w; x++) {
        if (!inb(x, y)) continue;
        if (isWalk(grid[idx(x, y)])) roomMask[idx(x, y)] = 1;
      }
  }
  const deadEnds = [];
  for (let y = 1; y < H - 1; y++)
    for (let x = 1; x < W - 1; x++) {
      if (!isWalk(grid[idx(x, y)]) || roomMask[idx(x, y)]) continue;
      let n = 0;
      let touchesRoom = false;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx; const ny = y + dy;
        if (!inb(nx, ny)) continue;
        if (isWalk(grid[idx(nx, ny)])) {
          n++;
          if (roomMask[idx(nx, ny)]) touchesRoom = true;
        }
      }
      if (n === 0 || (n <= 1 && !touchesRoom)) deadEnds.push([x, y]);
    }
  // Every recorded doorway must have an outward hallway or room floor.
  const orphanDoors = [];
  for (const p of placedRooms) {
    for (const d of p.doors || []) {
      const dirs = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
      const [dx, dy] = dirs[d.dir] || [0, -1];
      const ox = d.x + dx; const oy = d.y + dy;
      if (!inb(d.x, d.y) || !isWalk(grid[idx(d.x, d.y)])) {
        orphanDoors.push([d.x, d.y]);
        continue;
      }
      if (!inb(ox, oy) || !isWalk(grid[idx(ox, oy)])) orphanDoors.push([d.x, d.y]);
    }
  }
  return { ok: deadEnds.length === 0 && orphanDoors.length === 0, deadEnds, orphanDoors };
}

/**
 * Reject tiny dead-end stub rooms / alcoves:
 *  1. Placed footprints with outer ≤5×5 (interior ≤3×3).
 *  2. Short hallway components that touch only one room (unused-door stub alcoves).
 * Locked-door approaches (vault / crack) are exempt.
 */
export function validateNoTinyDeadEndStubs(level, opts = {}) {
  const maxStubCells = opts.maxStubCells ?? 18;
  const { w: W, h: H, grid, placedRooms = [] } = level;
  const idx = (x, y) => y * W + x;
  const inb = (x, y) => x >= 0 && y >= 0 && x < W && y < H;

  const tinyRooms = [];
  for (const p of placedRooms) {
    if (p.w <= 5 && p.h <= 5) tinyRooms.push({ id: p.id, type: p.type, w: p.w, h: p.h });
  }

  const roomMask = new Uint8Array(W * H);
  for (const p of placedRooms) {
    for (let y = p.y; y < p.y + p.h; y++)
      for (let x = p.x; x < p.x + p.w; x++) {
        if (!inb(x, y)) continue;
        if (isWalk(grid[idx(x, y)])) roomMask[idx(x, y)] = 1;
      }
  }

  const seen = new Uint8Array(W * H);
  const stubs = [];
  for (let y = 1; y < H - 1; y++)
    for (let x = 1; x < W - 1; x++) {
      if (!isWalk(grid[idx(x, y)]) || roomMask[idx(x, y)] || seen[idx(x, y)]) continue;
      const cells = [];
      const q = [[x, y]];
      seen[idx(x, y)] = 1;
      let touchesLocked = false;
      const touchedRooms = new Set();
      while (q.length) {
        const [cx, cy] = q.shift();
        cells.push([cx, cy]);
        const t = grid[idx(cx, cy)];
        if (t === T.VAULT_DOOR || t === T.CRACK) touchesLocked = true;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = cx + dx; const ny = cy + dy;
          if (!inb(nx, ny)) continue;
          const ni = idx(nx, ny);
          if (roomMask[ni]) {
            for (const p of placedRooms) {
              if (nx >= p.x && nx < p.x + p.w && ny >= p.y && ny < p.y + p.h) {
                touchedRooms.add(p.id);
                break;
              }
            }
            const rt = grid[ni];
            if (rt === T.VAULT_DOOR || rt === T.CRACK) touchesLocked = true;
            continue;
          }
          if (!isWalk(grid[ni]) || seen[ni]) continue;
          const ht = grid[ni];
          if (ht === T.VAULT_DOOR || ht === T.CRACK) touchesLocked = true;
          seen[ni] = 1;
          q.push([nx, ny]);
        }
      }
      if (touchesLocked) continue;
      if (cells.length > 0 && cells.length <= maxStubCells && touchedRooms.size <= 1) {
        stubs.push({ size: cells.length, rooms: [...touchedRooms], at: cells[0] });
      }
    }

  return { ok: tinyRooms.length === 0 && stubs.length === 0, tinyRooms, stubs };
}

/**
 * Full rooms-mode sanity: no hallway dead-ends, no tiny stub alcoves,
 * spawn/extract present, and non-keyed rooms reachable from spawn.
 */
export function validateRoomsLevelIntegrity(level) {
  const conn = validateHallwayConnectivity(level);
  const stubs = validateNoTinyDeadEndStubs(level);
  const placed = level.placedRooms || [];
  const types = new Set(placed.map((p) => p.type));
  const hasSpawn = types.has('spawn') || (level.spawns && level.spawns.length > 0);
  const hasExtract = (level.extracts && level.extracts.length > 0) || types.has('waypoint') || types.has('hatch');
  const missing = [];
  if (!hasSpawn) missing.push('spawn');
  if (!hasExtract) missing.push('extract');
  if (!placed.length) missing.push('rooms');

  let connected = true;
  if (level.spawns?.length && level.grid) {
    const { w: W, h: H, grid } = level;
    const idx = (x, y) => y * W + x;
    const inb = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
    const [sx, sy] = level.spawns[0];
    const seen = new Uint8Array(W * H);
    const q = [[sx, sy]];
    if (inb(sx, sy)) seen[idx(sx, sy)] = 1;
    while (q.length) {
      const [x, y] = q.shift();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx; const ny = y + dy;
        if (!inb(nx, ny) || seen[idx(nx, ny)]) continue;
        const t = grid[idx(nx, ny)];
        if (t === T.WALL || t === T.VAULT_DOOR) continue;
        seen[idx(nx, ny)] = 1;
        q.push([nx, ny]);
      }
    }
    for (const p of placed) {
      if (p.type === 'vault' || p.type === 'armory' || p.type === 'arcane_shrine' || p.type === 'supply_locker') {
        const d = (p.doors || [])[0];
        if (!d) continue;
        const dirs = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
        const [ox, oy] = dirs[d.dir] || [0, -1];
        const ax = d.x + ox; const ay = d.y + oy;
        if (!inb(ax, ay) || !seen[idx(ax, ay)]) { connected = false; break; }
        continue;
      }
      const cx = p.x + Math.floor(p.w / 2);
      const cy = p.y + Math.floor(p.h / 2);
      if (inb(cx, cy) && isWalk(grid[idx(cx, cy)]) && !seen[idx(cx, cy)]) {
        connected = false;
        break;
      }
    }
    for (const e of level.extracts || []) {
      if (inb(e.x, e.y) && !seen[idx(e.x, e.y)]) { connected = false; break; }
    }
  }
  return {
    ok: conn.ok && stubs.ok && missing.length === 0 && connected,
    connectivity: conn,
    stubs,
    missing,
    connected,
  };
}

function fixDeadEnds(grid, W, H, roomMask, doorOpen, placed, rng) {
  const idx = (x, y) => y * W + x;
  const inb = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  const walk = (x, y) => inb(x, y) && isWalk(grid[idx(x, y)]);

  // Ensure every doorway has a single outward ≥3-wide mouth step.
  // Only one step: deeper straight stubs become dead-end 3×3 alcoves when the
  // real hallway L-turns or winds away from door.dir immediately.
  for (const p of placed) {
    for (const d of p.doors || []) {
      const dirs = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
      const [dx, dy] = dirs[d.dir] || [0, -1];
      const horiz = dx !== 0; // outward along x → strip is vertical (perpendicular)
      const nx = d.wx + dx;
      const ny = d.wy + dy;
      if (!inb(nx, ny) || nx <= 1 || ny <= 1 || nx >= W - 2 || ny >= H - 2) continue;
      if (roomMask[idx(nx, ny)] && !doorOpen[idx(nx, ny)]) continue;
      if (horiz) {
        for (const oy of [-1, 0, 1]) {
          const tx = nx; const ty = ny + oy;
          if (!inb(tx, ty) || tx <= 1 || ty <= 1 || tx >= W - 2 || ty >= H - 2) continue;
          if (roomMask[idx(tx, ty)] && !doorOpen[idx(tx, ty)]) continue;
          if (!walk(tx, ty)) grid[idx(tx, ty)] = T.FLOOR;
        }
      } else {
        for (const ox of [-1, 0, 1]) {
          const tx = nx + ox; const ty = ny;
          if (!inb(tx, ty) || tx <= 1 || ty <= 1 || tx >= W - 2 || ty >= H - 2) continue;
          if (roomMask[idx(tx, ty)] && !doorOpen[idx(tx, ty)]) continue;
          if (!walk(tx, ty)) grid[idx(tx, ty)] = T.FLOOR;
        }
      }
    }
  }

  // Seal hallway stubs (≤1 walkable neighbor) unless they abut a doorway or vault door.
  for (let pass = 0; pass < 24; pass++) {
    let changed = false;
    for (let y = 1; y < H - 1; y++)
      for (let x = 1; x < W - 1; x++) {
        if (!walk(x, y) || roomMask[idx(x, y)]) continue;
        let n = 0;
        let touchesDoor = doorOpen[idx(x, y)] || grid[idx(x, y)] === T.VAULT_DOOR;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx; const ny = y + dy;
          if (!inb(nx, ny)) continue;
          if (doorOpen[idx(nx, ny)] || grid[idx(nx, ny)] === T.VAULT_DOOR) touchesDoor = true;
          if (walk(nx, ny)) n++;
        }
        if (n > 1) continue;
        if (touchesDoor && n >= 1) continue; // legitimate hallway terminus at a door / vault mouth
        // Try one-step carve toward a nearby door first.
        let carved = false;
        for (const p of placed) {
          for (const d of p.doors || []) {
            const dist = Math.abs(d.wx - x) + Math.abs(d.wy - y);
            if (dist > 10 || dist < 1) continue;
            const sx = Math.sign(d.wx - x);
            const sy = Math.sign(d.wy - y);
            if (sx && inb(x + sx, y) && (!roomMask[idx(x + sx, y)] || doorOpen[idx(x + sx, y)])) {
              if (!walk(x + sx, y)) { grid[idx(x + sx, y)] = T.FLOOR; carved = true; break; }
            }
            if (sy && inb(x, y + sy) && (!roomMask[idx(x, y + sy)] || doorOpen[idx(x, y + sy)])) {
              if (!walk(x, y + sy)) { grid[idx(x, y + sy)] = T.FLOOR; carved = true; break; }
            }
          }
          if (carved) break;
        }
        if (!carved) {
          grid[idx(x, y)] = T.WALL;
          changed = true;
        } else changed = true;
      }
    if (!changed) break;
  }
  void rng;
}

/**
 * Place quest interactables only on reachable floor.
 * `walk`: { pickWalkInRoom(room, prefer?), pickWalkGlobal(avoidSet), walkOk(x,y) }
 */
export function buildQuestData(biomeId, placed, rng, walk = null) {
  const avoid = new Set();
  const take = (spot) => {
    if (!spot) return null;
    avoid.add(`${spot.x},${spot.y}`);
    return spot;
  };
  const snapRoom = (p, prefer) => {
    if (!walk) {
      const q = prefer || p.spots?.quest?.[0];
      if (q) return { x: q.x, y: q.y };
      return { x: p.x + Math.floor(p.w / 2), y: p.y + Math.floor(p.h / 2) };
    }
    const pref = prefer || p.spots?.quest?.[0] || {
      x: p.x + Math.floor(p.w / 2),
      y: p.y + Math.floor(p.h / 2),
    };
    return walk.pickWalkInRoom(p, pref) || walk.pickWalkGlobal(avoid);
  };

  if (biomeId === 'mines' || biomeId === 'foundry') {
    const switches = placed.filter((p) => p.roomType === 'power_switch').slice(0, 3);
    while (switches.length < 3) {
      const n = placed.find((p) => p.roomType === 'normal' && !switches.includes(p));
      if (!n) break;
      switches.push(n);
    }
    const foreman = placed.find((p) => p.roomType === 'foreman_office');
    const switchSpots = [];
    for (let i = 0; i < Math.min(3, switches.length); i++) {
      const spot = take(snapRoom(switches[i]));
      if (spot) switchSpots.push({ id: 'sw' + i, x: spot.x, y: spot.y, on: false });
    }
    while (switchSpots.length < 3 && walk) {
      const spot = take(walk.pickWalkGlobal(avoid));
      if (!spot) break;
      switchSpots.push({ id: 'sw' + switchSpots.length, x: spot.x, y: spot.y, on: false });
    }
    const reward = foreman ? take(snapRoom(foreman)) : (walk ? take(walk.pickWalkGlobal(avoid)) : null);
    return {
      id: 'mines_ore',
      title: 'Restart the Furnace Line',
      steps: 3,
      progress: 0,
      switches: switchSpots,
      rewardSpot: reward,
      rewardRoomId: foreman?.id || null,
    };
  }
  if (biomeId === 'roots' || biomeId === 'conservatory') {
    const heart = placed.find((p) => p.roomType === 'heart_tree');
    const nests = placed.filter((p) => p.roomType === 'nest_chamber');
    const needed = 3;
    const pods = [];
    const usedRooms = new Set();
    const tryPodIn = (p) => {
      if (!p || usedRooms.has(p.id)) return false;
      const spot = snapRoom(p);
      if (!spot) return false;
      usedRooms.add(p.id);
      take(spot);
      pods.push({ x: spot.x, y: spot.y, looted: false });
      return true;
    };
    const normals = placed.filter((p) => p.roomType === 'normal');
    rng.shuffle(normals);
    for (const p of normals) {
      if (pods.length >= needed) break;
      tryPodIn(p);
    }
    for (const p of normals) {
      if (pods.length >= needed + 2) break;
      if (usedRooms.has(p.id)) continue;
      if (rng.chance(0.2)) tryPodIn(p);
    }
    const fillers = placed.filter((p) => (
      !['spawn', 'waypoint', 'heart_tree', 'vault', 'breach', 'boss', 'armory', 'arcane_shrine', 'supply_locker'].includes(p.roomType)
      && !usedRooms.has(p.id)
    ));
    rng.shuffle(fillers);
    for (const p of fillers) {
      if (pods.length >= needed) break;
      tryPodIn(p);
    }
    // Guarantee ≥3 reachable pods even if rooms fail (hallways / global floor).
    while (pods.length < needed && walk) {
      const spot = take(walk.pickWalkGlobal(avoid));
      if (!spot) break;
      pods.push({ x: spot.x, y: spot.y, looted: false });
    }
    let heartSpot = heart ? take(snapRoom(heart)) : null;
    if (!heartSpot && walk) heartSpot = take(walk.pickWalkGlobal(avoid));
    return {
      id: 'roots_heart',
      title: 'Feed the Heart',
      steps: needed,
      progress: 0,
      seedsNeeded: needed,
      planted: 0,
      heartTree: heartSpot,
      pods,
      nestRoomIds: nests.map((n) => n.id),
    };
  }
  if (biomeId === 'tombs' || biomeId === 'catacombs') {
    const seals = placed.filter((p) => p.roomType === 'seal_plate').slice(0, 3);
    const plaque = placed.find((p) => p.roomType === 'plaque');
    const reliq = placed.find((p) => p.roomType === 'reliquary');
    const symbols = [0, 1, 2];
    rng.shuffle(symbols);
    const order = [0, 1, 2];
    rng.shuffle(order);
    const sealSpots = [];
    for (let i = 0; i < Math.min(3, seals.length); i++) {
      const spot = take(snapRoom(seals[i]));
      if (spot) sealSpots.push({ id: 'seal' + i, x: spot.x, y: spot.y, symbol: symbols[i] });
    }
    while (sealSpots.length < 3 && walk) {
      const spot = take(walk.pickWalkGlobal(avoid));
      if (!spot) break;
      sealSpots.push({ id: 'seal' + sealSpots.length, x: spot.x, y: spot.y, symbol: symbols[sealSpots.length] ?? sealSpots.length % 3 });
    }
    let plaqueSpot = plaque ? take(snapRoom(plaque)) : null;
    if (!plaqueSpot && walk) plaqueSpot = take(walk.pickWalkGlobal(avoid));
    const reliqSpot = reliq ? take(snapRoom(reliq)) : null;
    return {
      id: 'tombs_seals',
      title: 'Light the Seals',
      steps: 3,
      progress: 0,
      seals: sealSpots,
      order,
      pressed: [],
      plaque: plaqueSpot ? { ...plaqueSpot, order } : null,
      reliquaryInner: reliqSpot
        ? { x: reliqSpot.x, y: reliqSpot.y, roomId: reliq.id }
        : null,
    };
  }
  if (biomeId === 'observatory') {
    const dials = placed.filter((p) => p.roomType === 'orrery_dial').slice(0, 3);
    const chart = placed.find((p) => p.roomType === 'star_chart');
    const archive = placed.find((p) => p.roomType === 'fractured_archive')
      || placed.find((p) => p.roomType === 'landmark' && /archive/i.test(p.landmarkId || p.id || ''));
    const symbols = [0, 1, 2];
    rng.shuffle(symbols);
    const order = [0, 1, 2];
    rng.shuffle(order);
    const dialSpots = [];
    for (let i = 0; i < Math.min(3, dials.length); i++) {
      const spot = take(snapRoom(dials[i]));
      if (spot) dialSpots.push({ id: 'dial' + i, x: spot.x, y: spot.y, symbol: symbols[i] });
    }
    while (dialSpots.length < 3 && walk) {
      const spot = take(walk.pickWalkGlobal(avoid));
      if (!spot) break;
      dialSpots.push({
        id: 'dial' + dialSpots.length,
        x: spot.x,
        y: spot.y,
        symbol: symbols[dialSpots.length] ?? dialSpots.length % 3,
      });
    }
    let chartSpot = chart ? take(snapRoom(chart)) : null;
    if (!chartSpot && walk) chartSpot = take(walk.pickWalkGlobal(avoid));
    const archiveSpot = archive ? take(snapRoom(archive)) : (walk ? take(walk.pickWalkGlobal(avoid)) : null);
    return {
      id: 'observatory_orrery',
      title: 'Align the Orrery',
      steps: 3,
      progress: 0,
      seals: dialSpots,
      dials: dialSpots,
      order,
      pressed: [],
      plaque: chartSpot ? { ...chartSpot, order } : null,
      reliquaryInner: archiveSpot
        ? { x: archiveSpot.x, y: archiveSpot.y, roomId: archive?.id || null }
        : null,
      archiveVault: archiveSpot
        ? { x: archiveSpot.x, y: archiveSpot.y, roomId: archive?.id || null }
        : null,
    };
  }
  return null;
}

/** Best-effort quest placement for caves mode (no room stamps). */
export function buildCaveQuests(biomeId, rng, walk) {
  return buildQuestData(biomeId, [], rng, walk);
}

function questReachSpots(quests) {
  if (!quests) return [];
  const out = [];
  for (const s of quests.switches || []) out.push([s.x, s.y]);
  if (quests.rewardSpot) out.push([quests.rewardSpot.x, quests.rewardSpot.y]);
  if (quests.heartTree) out.push([quests.heartTree.x, quests.heartTree.y]);
  for (const s of quests.seals || []) out.push([s.x, s.y]);
  if (quests.plaque) out.push([quests.plaque.x, quests.plaque.y]);
  if (quests.reliquaryInner) out.push([quests.reliquaryInner.x, quests.reliquaryInner.y]);
  for (const p of quests.pods || []) out.push([p.x, p.y]);
  return out;
}
