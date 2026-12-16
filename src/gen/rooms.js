import { Rng } from '../systems/rng.js';
import { ENEMIES } from '../data/enemies.js';

// Mirror cave.js tile ids (avoid circular import with cave.js).
const T = { FLOOR: 0, WALL: 1, WATER: 2, CRACK: 3, VAULT_DOOR: 4, VAULT_FLOOR: 5, RUBBLE: 6, PAD: 7 };
const isSolid = (t) => t === T.WALL || t === T.CRACK || t === T.VAULT_DOOR;

// Outside / transparent cell in a preset room stamp (irregular shapes).
export const ROOM_EMPTY = 255;

const FAMILY_TYPES = {
  undead: ['zombie', 'zombie', 'skeleton_archer', 'wraith'],
  machines: ['drone', 'drone', 'turret', 'golem'],
  beasts: ['crawler', 'crawler', 'hound', 'swarm'],
  cultists: ['cult_gunner', 'cult_gunner', 'cult_caster'],
};

/** Rotate 0/90/180/270 and optional flipX. Doors/entities transform with the grid. */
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
    const order = ['n', 'e', 's', 'w'];
    let i = order.indexOf(dir);
    if (flipX) i = i === 1 ? 3 : i === 3 ? 1 : i;
    i = (i + rot) % 4;
    return order[i];
  };

  const doors = (preset.doors || []).map((d) => {
    const [x, y] = mapPoint(d.x, d.y);
    return { x, y, dir: mapDir(d.dir || 'n') };
  });
  const remapList = (list, keys = ['x', 'y']) => (list || []).map((it) => {
    const [x, y] = mapPoint(it.x ?? it[0], it.y ?? it[1]);
    if (Array.isArray(it)) return [x, y];
    return { ...it, x, y };
  });

  return {
    ...preset,
    w: outW,
    h: outH,
    grid,
    doors,
    containers: remapList(preset.containers),
    props: remapList(preset.props),
    enemies: remapList(preset.enemies),
    spawns: (preset.spawns || []).map((s) => {
      const [x, y] = mapPoint(s[0], s[1]);
      return [x, y];
    }),
  };
}

function variantsFor(preset, rng) {
  const out = [];
  const rots = preset.allowRotate === false ? [0] : [0, 1, 2, 3];
  const flips = preset.allowFlip === false ? [false] : [false, true];
  for (const rot of rots) for (const flipX of flips) out.push(transformPreset(preset, rot, flipX));
  // Deterministic shuffle
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function makeFiller(rng, wMin, wMax, hMin, hMax) {
  const w = rng.int(wMin, wMax);
  const h = rng.int(hMin, hMax);
  const grid = new Array(w * h).fill(T.WALL);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) grid[y * w + x] = T.FLOOR;
  const doors = [];
  const candidates = [
    { x: Math.floor(w / 2), y: 0, dir: 'n' },
    { x: Math.floor(w / 2), y: h - 1, dir: 's' },
    { x: 0, y: Math.floor(h / 2), dir: 'w' },
    { x: w - 1, y: Math.floor(h / 2), dir: 'e' },
  ];
  for (const d of candidates) {
    grid[d.y * w + d.x] = T.FLOOR;
    doors.push(d);
  }
  return {
    name: 'filler',
    w, h, grid, doors,
    containers: [], props: [], enemies: [], spawns: [],
    allowRotate: true, allowFlip: true,
    biomeWeights: { mines: 1, roots: 1, tombs: 1 },
    countMin: 0, countMax: 99,
  };
}

/**
 * Room-based dungeon generation. Deterministic from seed.
 * Presets come from the editor override layer (sent to clients on start).
 */
function normalizePresetGrid(preset) {
  const grid = preset.grid;
  if (Array.isArray(grid)) return preset;
  if (grid instanceof Uint8Array) return { ...preset, grid: Array.from(grid) };
  if (grid && grid.encoding === 'rle-b64') {
    const bin = atob(grid.data);
    const out = new Array(grid.length || (preset.w * preset.h));
    let o = 0;
    for (let i = 0; i + 1 < bin.length; i += 2) {
      const v = bin.charCodeAt(i);
      const n = bin.charCodeAt(i + 1);
      for (let k = 0; k < n && o < out.length; k++) out[o++] = v;
    }
    return { ...preset, grid: out };
  }
  return preset;
}

export function generateRoomsLevel({ seed, biome, hasBoss, players = 1, G, presets = [] }) {
  presets = (presets || []).map(normalizePresetGrid);
  const rng = new Rng(seed);
  const W = biome.size;
  const H = biome.size;
  const R = G.roomMode || {};
  // Enforce a minimum solid-rock gap so rooms stay distinct even if the slider is low.
  const pad = Math.max(2, R.padding ?? 4);
  const grid = new Uint8Array(W * H);
  grid.fill(T.WALL);
  // 1 = stamped room tile (walls/floors/water/props) — pads never touch; corridors only via doorOpen.
  const roomMask = new Uint8Array(W * H);
  const doorOpen = new Uint8Array(W * H);
  const idx = (x, y) => y * W + x;
  const inb = (x, y) => x >= 0 && y >= 0 && x < W && y < H;

  const placed = []; // {x,y,w,h,doors:[{wx,wy,dir}], presetName, local}

  function overlaps(x, y, w, h) {
    for (const p of placed) {
      if (x < p.x + p.w + pad && x + w + pad > p.x && y < p.y + p.h + pad && y + h + pad > p.y) return true;
    }
    return x < 2 || y < 2 || x + w >= W - 2 || y + h >= H - 2;
  }

  function stamp(preset, x, y) {
    for (let ly = 0; ly < preset.h; ly++)
      for (let lx = 0; lx < preset.w; lx++) {
        const t = preset.grid[ly * preset.w + lx];
        if (t === ROOM_EMPTY) continue;
        const gx = x + lx;
        const gy = y + ly;
        if (!inb(gx, gy)) continue;
        grid[idx(gx, gy)] = t;
        roomMask[idx(gx, gy)] = 1;
      }
    const doors = (preset.doors || []).map((d) => ({ wx: x + d.x, wy: y + d.y, dir: d.dir || 'n' }));
    for (const d of doors) {
      if (!inb(d.wx, d.wy)) continue;
      grid[idx(d.wx, d.wy)] = T.FLOOR;
      // Keep roomMask so pads never stamp into the room; doorOpen lets corridors enter only here.
      doorOpen[idx(d.wx, d.wy)] = 1;
    }
    placed.push({
      x, y, w: preset.w, h: preset.h, doors, presetName: preset.name,
      containers: (preset.containers || []).map((c) => ({ ...c, x: x + c.x, y: y + c.y })),
      props: (preset.props || []).map((p) => ({ ...p, x: x + p.x, y: y + p.y })),
      enemies: (preset.enemies || []).map((e) => ({ ...e, x: x + e.x, y: y + e.y })),
      spawns: (preset.spawns || []).map((s) => [x + s[0], y + s[1]]),
    });
  }

  function carveCell(x, y) {
    if (!inb(x, y) || x <= 1 || y <= 1 || x >= W - 2 || y >= H - 2) return;
    // Protect preset interiors/walls/water; only doorway cells may be carved inside a room footprint.
    if (roomMask[idx(x, y)] && !doorOpen[idx(x, y)]) return;
    const t = grid[idx(x, y)];
    if (t === T.WATER || t === T.VAULT_FLOOR || t === T.VAULT_DOOR || t === T.CRACK) return;
    // Never turn room walls into floor except the doorway itself.
    if (roomMask[idx(x, y)] && t === T.WALL && !doorOpen[idx(x, y)]) return;
    grid[idx(x, y)] = T.FLOOR;
  }

  function tryPlace(preset) {
    for (let tries = 0; tries < (R.placeTries ?? 200); tries++) {
      const x = rng.int(3, W - preset.w - 4);
      const y = rng.int(3, H - preset.h - 4);
      if (overlaps(x, y, preset.w, preset.h)) continue;
      stamp(preset, x, y);
      return true;
    }
    return false;
  }

  // --- choose & place presets ---
  const biomeId = biome.id;
  const usable = (presets || []).filter((p) => (p.biomeWeights?.[biomeId] ?? 1) > 0);
  for (const p of usable) {
    const weight = p.biomeWeights?.[biomeId] ?? 1;
    if (weight <= 0) continue;
    const minC = p.countMin ?? 0;
    const maxC = p.countMax ?? 1;
    const count = rng.int(minC, Math.max(minC, maxC));
    for (let i = 0; i < count; i++) {
      if (rng.chance(Math.min(1, weight))) {
        const vars = variantsFor(p, rng);
        let ok = false;
        for (const v of vars) {
          if (tryPlace(v)) { ok = true; break; }
        }
        if (!ok) break;
      }
    }
  }

  // --- filler rooms (place as many as fit; skip leftovers when rock padding blocks them) ---
  const targetRooms = R.roomCount ?? 6;
  const fillers = Math.max(0, targetRooms - placed.length);
  let miss = 0;
  for (let i = 0; i < fillers; i++) {
    const f = makeFiller(rng, R.fillerWMin ?? 5, R.fillerWMax ?? 11, R.fillerHMin ?? 5, R.fillerHMax ?? 10);
    const vars = variantsFor(f, rng);
    let ok = false;
    for (const v of vars) if (tryPlace(v)) { ok = true; break; }
    if (!ok) {
      miss++;
      if (miss >= 3) break; // map is full under current padding — stop trying
    } else miss = 0;
  }

  if (!placed.length) {
    // Failsafe: one center room so generation never returns a solid wall.
    const f = makeFiller(rng, 8, 10, 8, 10);
    stamp(f, Math.floor((W - f.w) / 2), Math.floor((H - f.h) / 2));
  }

  // --- connect rooms ---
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
    // Fallback centers
    return {
      da: { wx: a.x + Math.floor(a.w / 2), wy: a.y + Math.floor(a.h / 2), dir: 'e' },
      db: { wx: b.x + Math.floor(b.w / 2), wy: b.y + Math.floor(b.h / 2), dir: 'w' },
      d: 0,
    };
  }

  function carveWidth(x0, y0, x1, y1, radius) {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const cx = Math.round(x0 + (x1 - x0) * t);
      const cy = Math.round(y0 + (y1 - y0) * t);
      for (let dy = -radius; dy <= radius; dy++)
        for (let dx = -radius; dx <= radius; dx++) carveCell(cx + dx, cy + dy);
    }
  }

  function carveWinding(x0, y0, x1, y1, radius) {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const wob = Math.sin(i * (R.wobbleFreq ?? 0.55) + seed) * (R.wobbleAmp ?? 1.2);
      const cx = Math.round(x0 + (x1 - x0) * t + (Math.abs(x1 - x0) < Math.abs(y1 - y0) ? wob : 0));
      const cy = Math.round(y0 + (y1 - y0) * t + (Math.abs(x1 - x0) >= Math.abs(y1 - y0) ? wob : 0));
      for (let dy = -radius; dy <= radius; dy++)
        for (let dx = -radius; dx <= radius; dx++) carveCell(cx + dx, cy + dy);
    }
  }

  function carveL(x0, y0, x1, y1, radius) {
    const cornerFirstHoriz = rng.chance(0.5);
    if (cornerFirstHoriz) {
      carveWidth(x0, y0, x1, y0, radius);
      carveWidth(x1, y0, x1, y1, radius);
    } else {
      carveWidth(x0, y0, x0, y1, radius);
      carveWidth(x0, y1, x1, y1, radius);
    }
  }

  function connectDoors(da, db) {
    const wMin = R.corridorWMin ?? 1;
    const wMax = R.corridorWMax ?? 2;
    const radius = rng.int(wMin, Math.max(wMin, wMax));
    const weights = {
      straight: R.wStraight ?? 0.35,
      L: R.wL ?? 0.4,
      winding: R.wWinding ?? 0.25,
    };
    const style = rng.weighted(weights);
    if (style === 'straight') carveWidth(da.wx, da.wy, db.wx, db.wy, radius);
    else if (style === 'L') carveL(da.wx, da.wy, db.wx, db.wy, radius);
    else carveWinding(da.wx, da.wy, db.wx, db.wy, radius);
  }

  // MST by nearest door pairs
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
  }

  // Optional loops
  const loopChance = R.loopChance ?? 0.25;
  for (const e of edges) {
    if (rng.chance(loopChance)) connectDoors(e.pair.da, e.pair.db);
  }

  // Guarantee connectivity: flood from first room, reconnect orphans
  function floodFrom(sx, sy) {
    const seen = new Uint8Array(W * H);
    const stack = [[sx, sy]];
    seen[idx(sx, sy)] = 1;
    while (stack.length) {
      const [cx, cy] = stack.pop();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (!inb(nx, ny) || seen[idx(nx, ny)] || isSolid(grid[idx(nx, ny)])) continue;
        seen[idx(nx, ny)] = 1;
        stack.push([nx, ny]);
      }
    }
    return seen;
  }
  const origin = placed[0];
  let seen = floodFrom(origin.x + Math.floor(origin.w / 2), origin.y + Math.floor(origin.h / 2));
  for (let i = 1; i < n; i++) {
    const p = placed[i];
    const cx = p.x + Math.floor(p.w / 2);
    const cy = p.y + Math.floor(p.h / 2);
    if (seen[idx(cx, cy)]) continue;
    const pair = doorPair(origin, p);
    connectDoors(pair.da, pair.db);
    seen = floodFrom(origin.x + Math.floor(origin.w / 2), origin.y + Math.floor(origin.h / 2));
  }

  // --- harvest floor cells ---
  const floorCells = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!isSolid(grid[idx(x, y)])) floorCells.push([x, y]);
  const dist2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
  const farFrom = (pts, minD) => (c) => pts.every((p) => dist2(p, c) >= minD * minD);
  const pickFloor = (pred, tries = 400) => {
    for (let i = 0; i < tries; i++) {
      const c = rng.pick(floorCells);
      if (pred(c)) return c;
    }
    return null;
  };

  // Spawns: prefer preset spawn markers, else edge pads
  const spawns = [];
  for (const p of placed) for (const s of p.spawns || []) if (spawns.length < 4) spawns.push(s);
  if (spawns.length < 4) {
    const edge = floorCells.filter(([x, y]) => x < 14 || y < 14 || x >= W - 14 || y >= H - 14);
    rng.shuffle(edge);
    for (const c of edge) {
      if (spawns.length >= 4) break;
      if (spawns.every((s) => dist2(s, c) > 30 * 30)) spawns.push(c);
    }
  }
  while (spawns.length < 4 && spawns.length) spawns.push(spawns[spawns.length - 1]);
  if (!spawns.length) spawns.push(rng.pick(floorCells) || [Math.floor(W / 2), Math.floor(H / 2)]);
  for (const [sx, sy] of spawns) {
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const x = sx + dx;
        const y = sy + dy;
        if (!inb(x, y)) continue;
        // Never stamp pads into preset-room footprints (including spawn markers inside rooms).
        if (roomMask[idx(x, y)]) continue;
        const t = grid[idx(x, y)];
        if (t === T.FLOOR || t === T.PAD || t === T.RUBBLE) grid[idx(x, y)] = T.PAD;
      }
  }

  // Special rooms (vault/breach/boss) — stamp into open floor like caves
  const reserved = placed.map((p) => [p.x, p.y, p.w, p.h]);
  const rooms = { vaults: [], breach: [], boss: null };
  const overlapsBox = (x, y, w, h) => reserved.some(([rx, ry, rw, rh]) => x < rx + rw + 2 && x + w + 2 > rx && y < ry + rh + 2 && y + h + 2 > ry);

  function stampRoom(w, h, kind, minSpawnDist) {
    for (let tries = 0; tries < 200; tries++) {
      const c = rng.pick(floorCells);
      const x = c[0] - Math.floor(w / 2);
      const y = c[1] - Math.floor(h / 2);
      if (x < 4 || y < 4 || x + w >= W - 4 || y + h >= H - 4) continue;
      if (!spawns.every((s) => dist2(s, c) >= minSpawnDist * minSpawnDist)) continue;
      if (overlapsBox(x, y, w, h)) continue;
      for (let yy = y; yy < y + h; yy++)
        for (let xx = x; xx < x + w; xx++) {
          const edge = yy === y || yy === y + h - 1 || xx === x || xx === x + w - 1;
          if (inb(xx, yy)) grid[idx(xx, yy)] = edge ? T.WALL : kind === 'vault' ? T.VAULT_FLOOR : T.FLOOR;
        }
      const door = [x + Math.floor(w / 2), y + h - 1];
      grid[idx(door[0], door[1])] = kind === 'vault' ? T.VAULT_DOOR : T.CRACK;
      if (kind === 'breach' && inb(door[0] + 1, door[1])) grid[idx(door[0] + 1, door[1])] = T.CRACK;
      // approach
      for (let d = 1; d <= 4; d++) {
        const oy = door[1] + d;
        if (inb(door[0], oy)) grid[idx(door[0], oy)] = T.FLOOR;
      }
      reserved.push([x, y, w, h]);
      return { x, y, w, h, cx: x + w / 2, cy: y + h / 2, door, side: [0, 1], kind };
    }
    return null;
  }

  if (hasBoss) {
    for (let tries = 0; tries < 200; tries++) {
      const c = rng.pick(floorCells);
      const r = G.rooms?.boss?.radius ?? 10;
      if (c[0] < r + 4 || c[1] < r + 4 || c[0] >= W - r - 4 || c[1] >= H - r - 4) continue;
      if (!spawns.every((s) => dist2(s, c) >= 34 * 34)) continue;
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++) {
          if (dx * dx + dy * dy <= r * r && inb(c[0] + dx, c[1] + dy))
            grid[idx(c[0] + dx, c[1] + dy)] = dx * dx + dy * dy > (r - 1) * (r - 1) && rng.chance(0.4) ? T.WALL : T.FLOOR;
        }
      rooms.boss = { cx: c[0], cy: c[1], r };
      reserved.push([c[0] - r, c[1] - r, r * 2, r * 2]);
      break;
    }
  }
  const V = G.rooms.vault;
  const vaultCount = hasBoss ? V.bossCount : rng.int(V.countMin, V.countMax);
  for (let i = 0; i < vaultCount; i++) {
    const room = stampRoom(rng.int(V.wMin, V.wMax), rng.int(V.hMin, V.hMax), 'vault', V.minSpawnDist);
    if (room) { room.id = 'vault' + i; rooms.vaults.push(room); }
  }
  const Br = G.rooms.breach;
  const breachCount = rng.int(Br.countMin, Br.countMax);
  for (let i = 0; i < breachCount; i++) {
    const room = stampRoom(rng.int(Br.wMin, Br.wMax), rng.int(Br.hMin, Br.hMax), 'breach', Br.minSpawnDist);
    if (room) {
      room.id = 'breach' + i;
      room.cracks = [];
      for (let yy = room.y; yy < room.y + room.h; yy++)
        for (let xx = room.x; xx < room.x + room.w; xx++)
          if (inb(xx, yy) && grid[idx(xx, yy)] === T.CRACK) room.cracks.push([xx, yy]);
      rooms.breach.push(room);
    }
  }

  // Refresh floors after stamps
  floorCells.length = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!isSolid(grid[idx(x, y)]) || grid[idx(x, y)] === T.RUBBLE) floorCells.push([x, y]);

  // Extracts — never inside vault/boss reserved boxes or on vault tiles
  const extracts = [];
  const taken = [...spawns];
  const inReserved = ([x, y]) => reserved.some(([rx, ry, rw, rh]) => x >= rx - 1 && x < rx + rw + 1 && y >= ry - 1 && y < ry + rh + 1);
  const notVaultTile = ([x, y]) => {
    const t = grid[idx(x, y)];
    return t !== T.VAULT_FLOOR && t !== T.VAULT_DOOR && t !== T.CRACK;
  };
  const okExtract = (c) => c && notVaultTile(c) && !inReserved(c) && !isSolid(grid[idx(c[0], c[1])]);
  const place = (type, minSpawn, minOther) => {
    const c = pickFloor((c) => okExtract(c) && farFrom(spawns, minSpawn)(c) && farFrom(taken, minOther)(c), 500)
      || pickFloor((c) => okExtract(c) && farFrom(taken, 8)(c), 500)
      || pickFloor((c) => okExtract(c), 500)
      || floorCells.find((c) => okExtract(c))
      || rng.pick(floorCells);
    if (!c) return;
    taken.push(c);
    extracts.push({ id: `${type}${extracts.length}`, type, x: c[0], y: c[1] });
  };
  place('waypoint', 34, 30);
  place('waypoint', 34, 30);
  place('lift', 30, 24);
  const genCell = pickFloor((c) => okExtract(c) && farFrom(taken, 18)(c), 500)
    || pickFloor((c) => okExtract(c), 500)
    || floorCells.find((c) => okExtract(c))
    || rng.pick(floorCells);
  if (genCell) taken.push(genCell);
  const generator = { x: genCell?.[0] ?? 1, y: genCell?.[1] ?? 1 };
  place('hatch', 22, 16);
  const portalSpots = [];
  for (let i = 0; i < 14; i++) {
    const c = pickFloor((c) => okExtract(c) && farFrom(taken, 10)(c), 200);
    if (c) portalSpots.push({ x: c[0], y: c[1] });
  }

  // Containers / props from presets + procedural fill
  const containers = [];
  let cid = 0;
  for (const p of placed) for (const c of p.containers || []) containers.push({ id: 'c' + cid++, ...c });
  for (const v of rooms.vaults) {
    [[v.x + 2, v.y + 2], [v.x + v.w - 3, v.y + 2]].forEach(([x, y]) => containers.push({ id: 'c' + cid++, x, y, kind: 'chest', vault: v.id, quality: 2 }));
  }
  const C = G.containers;
  const containerCount = Math.round(C.base + biome.size / C.perSize);
  const containerCells = containers.map((c) => [c.x, c.y]);
  for (let i = 0; i < containerCount; i++) {
    const c = pickFloor((c) => farFrom(containerCells, C.minDist)(c) && farFrom(taken, C.minTaken)(c), 200);
    if (!c) continue;
    containerCells.push(c);
    const roll = rng.next();
    containers.push({ id: 'c' + cid++, x: c[0], y: c[1], kind: roll < C.crateChance ? 'crate' : roll < C.chestChance ? 'chest' : 'chest_locked' });
  }

  const props = [];
  for (const p of placed) for (const pr of p.props || []) props.push(pr);
  const propCells = props.map((p) => [p.x, p.y]);
  const propCount = Math.round(biome.size * G.props.density);
  for (let i = 0; i < propCount; i++) {
    const c = pickFloor((c) => farFrom(containerCells, 2)(c) && farFrom(propCells, 3)(c) && farFrom(taken, 4)(c), 150);
    if (!c) continue;
    propCells.push(c);
    props.push({ x: c[0], y: c[1], kind: rng.pick(biome.propSet) });
  }

  // Enemies
  const enemies = [];
  let eid = 0;
  for (const p of placed) for (const e of p.enemies || []) enemies.push({ id: 'e' + eid++, type: e.type || 'zombie', x: e.x, y: e.y });
  const En = G.enemies;
  const nestCount = Math.round(biome.enemyCount / En.nestDivisor);
  const nests = [];
  const total = biome.enemyCount + (players - 1) * En.perExtraPlayer;
  for (let i = 0; i < nestCount; i++) {
    const c = pickFloor((c) => farFrom(spawns, En.nestMinSpawn)(c) && farFrom(nests, En.nestMinDist)(c), 250);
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
        for (let s = 0; s < ENEMIES.swarm.group; s++) enemies.push({ id: 'e' + eid++, type, x: x + rng.float(-0.4, 0.4), y: y + rng.float(-0.4, 0.4) });
      } else enemies.push({ id: 'e' + eid++, type, x, y });
    }
  }
  if (rooms.boss) enemies.push({ id: 'boss', type: biome.boss, x: rooms.boss.cx, y: rooms.boss.cy, boss: true });

  const lore = [];
  for (let i = 0; i < 3; i++) {
    const c = pickFloor((c) => farFrom(spawns, 12)(c), 200);
    if (c) lore.push({ id: 'lore' + i, x: c[0], y: c[1] });
  }

  let miasmaOrigin = floorCells[0] || [1, 1];
  let bestD = -1;
  const avg = spawns.reduce((a, s) => [a[0] + s[0] / spawns.length, a[1] + s[1] / spawns.length], [0, 0]);
  for (let i = 0; i < 200; i++) {
    const c = rng.pick(floorCells);
    const d = dist2(c, avg);
    if (d > bestD) { bestD = d; miasmaOrigin = c; }
  }

  return {
    w: W, h: H, grid, spawns, rooms, extracts, generator, portalSpots,
    containers, props, enemies, lore,
    miasmaOrigin: { x: miasmaOrigin[0], y: miasmaOrigin[1] },
    seed,
    genMode: 'rooms',
  };
}
