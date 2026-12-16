import { Rng } from '../systems/rng.js';
import { ENEMIES } from '../data/enemies.js';
import {
  ROOM_TEMPLATES,
  normalizeTemplate,
  templatesOfType,
  RT,
} from '../data/roomTemplates.js';

// Mirror cave.js tile ids (avoid circular import with cave.js).
const T = { FLOOR: 0, WALL: 1, WATER: 2, CRACK: 3, VAULT_DOOR: 4, VAULT_FLOOR: 5, RUBBLE: 6, PAD: 7 };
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

const SPECIAL_BY_BIOME = {
  mines: ['ammo_depot', 'collapsed_shaft', 'foreman_office'],
  roots: ['nest_chamber', 'glowshroom_grotto', 'overgrown_armory', 'heart_tree'],
  tombs: ['crypt_candles', 'offering_altar', 'reliquary'],
};

const QUEST_HELPERS = {
  mines: ['power_switch', 'power_switch', 'power_switch'],
  roots: [],
  tombs: ['seal_plate', 'seal_plate', 'seal_plate', 'plaque'],
};

/** Infer roomType from editor preset name when missing. */
export function inferRoomType(preset) {
  if (preset.roomType) return preset.roomType;
  const n = String(preset.name || preset.id || '').toLowerCase();
  const rules = [
    [/spawn|entrance/, 'spawn'],
    [/waypoint|extract/, 'waypoint'],
    [/hatch/, 'hatch'],
    [/vault|locked/, 'vault'],
    [/breach|break/, 'breach'],
    [/boss|arena/, 'boss'],
    [/ammo|depot/, 'ammo_depot'],
    [/collapsed|shaft/, 'collapsed_shaft'],
    [/foreman|office/, 'foreman_office'],
    [/nest/, 'nest_chamber'],
    [/glow|grotto/, 'glowshroom_grotto'],
    [/armory|armoury/, 'overgrown_armory'],
    [/heart|tree/, 'heart_tree'],
    [/crypt|candle/, 'crypt_candles'],
    [/offering|altar/, 'offering_altar'],
    [/reliquary|relic/, 'reliquary'],
    [/power|switch/, 'power_switch'],
    [/seal|plate/, 'seal_plate'],
    [/plaque|order/, 'plaque'],
  ];
  for (const [re, type] of rules) if (re.test(n)) return type;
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
      spawns: remapList(spots.spawns),
      weaponEligible: !!spots.weaponEligible,
    },
    containers: remapList(preset.containers),
    props: remapList(preset.props),
    enemies: remapList(preset.enemies),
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

function normalizePresetGrid(preset) {
  const grid = preset.grid;
  if (Array.isArray(grid) && !(grid.length && Array.isArray(grid[0]))) {
    return normalizeTemplate({ ...preset, roomType: inferRoomType(preset) });
  }
  if (grid instanceof Uint8Array) {
    return normalizeTemplate({ ...preset, grid: Array.from(grid), roomType: inferRoomType(preset) });
  }
  if (grid && grid.encoding === 'rle-b64') {
    const bin = atob(grid.data);
    const out = new Array(grid.length || (preset.w * preset.h));
    let o = 0;
    for (let i = 0; i + 1 < bin.length; i += 2) {
      const v = bin.charCodeAt(i);
      const n = bin.charCodeAt(i + 1);
      for (let k = 0; k < n && o < out.length; k++) out[o++] = v;
    }
    return normalizeTemplate({ ...preset, grid: out, roomType: inferRoomType(preset) });
  }
  return normalizeTemplate({ ...preset, roomType: inferRoomType(preset) });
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
export function generateRoomsLevel({ seed, biome, hasBoss, players = 1, G, presets = [] }) {
  const editorPresets = (presets || []).map(normalizePresetGrid);
  const rng = new Rng(seed);
  const W = biome.size;
  const H = biome.size;
  const R = G.roomMode || {};
  const pad = Math.max(3, R.padding ?? 4);
  const grid = new Uint8Array(W * H);
  grid.fill(T.WALL);
  const roomMask = new Uint8Array(W * H);
  const doorOpen = new Uint8Array(W * H);
  const idx = (x, y) => y * W + x;
  const inb = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  const usedIds = new Set();
  const placed = [];

  function overlaps(x, y, w, h) {
    for (const p of placed) {
      if (x < p.x + p.w + pad && x + w + pad > p.x && y < p.y + p.h + pad && y + h + pad > p.y) return true;
    }
    return x < 2 || y < 2 || x + w >= W - 2 || y + h >= H - 2;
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
        grid[idx(d.wx, d.wy)] = T.FLOOR;
        doorOpen[idx(d.wx, d.wy)] = 1;
        roomMask[idx(d.wx, d.wy)] = 1;
      } else {
        grid[idx(d.wx, d.wy)] = T.WALL;
        doorOpen[idx(d.wx, d.wy)] = 0;
        roomMask[idx(d.wx, d.wy)] = 1;
      }
    }
    const spots = preset.spots || {};
    const entry = {
      x, y, w: preset.w, h: preset.h, doors,
      presetName: preset.name,
      roomType: meta.roomType || preset.roomType || 'normal',
      id: meta.id || `${preset.roomType || 'room'}_${placed.length}`,
      weaponEligible: !!(spots.weaponEligible || meta.weaponEligible),
      spots: {
        containers: (spots.containers || []).map((c) => ({ ...c, x: x + c.x, y: y + c.y })),
        quest: (spots.quest || []).map((q) => ({ ...q, x: x + q.x, y: y + q.y })),
        props: (spots.props || []).map((p) => ({ ...p, x: x + p.x, y: y + p.y })),
        spawns: (spots.spawns || []).map((s) => ({ x: x + (s.x ?? s[0]), y: y + (s.y ?? s[1]) })),
      },
      containers: (preset.containers || []).map((c) => ({ ...c, x: x + c.x, y: y + c.y })),
      props: (preset.props || []).map((p) => ({ ...p, x: x + p.x, y: y + p.y })),
      enemies: (preset.enemies || []).map((e) => ({ ...e, x: x + e.x, y: y + e.y })),
      spawns: (preset.spawns || []).map((s) => [x + s[0], y + s[1]]),
    };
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
    || pickTemplate('spawn', biome.id, rng, usedIds);
  const edgePlace = (preset) => {
    const side = rng.int(0, 3); // 0N 1E 2S 3W
    const margin = 3;
    if (side === 0) return [rng.int(margin, W - preset.w - margin), margin];
    if (side === 1) return [W - preset.w - margin, rng.int(margin, H - preset.h - margin)];
    if (side === 2) return [rng.int(margin, W - preset.w - margin), H - preset.h - margin];
    return [margin, rng.int(margin, H - preset.h - margin)];
  };
  let spawnRoom = placeWithVariants(spawnTpl, { roomType: 'spawn', id: 'spawn0' }, edgePlace);
  if (!spawnRoom && spawnTpl) {
    spawnRoom = stamp(spawnTpl, 3, Math.floor((H - spawnTpl.h) / 2), { roomType: 'spawn', id: 'spawn0' });
  }

  // --- Special rooms (0-1 each) ---
  const specials = SPECIAL_BY_BIOME[biome.id] || [];
  for (const type of specials) {
    const fromEditor = editorPresets.find((p) => p.roomType === type && !usedIds.has(p.id));
    const tpl = fromEditor || pickTemplate(type, biome.id, rng, usedIds);
    placeWithVariants(tpl, { roomType: type, id: type });
  }

  // Quest helpers
  for (const type of (QUEST_HELPERS[biome.id] || [])) {
    const tpl = pickTemplate(type, biome.id, rng, usedIds);
    placeWithVariants(tpl, { roomType: type });
  }

  // Waypoint + hatch dedicated rooms
  const wpTpl = editorPresets.find((p) => p.roomType === 'waypoint') || pickTemplate('waypoint', biome.id, rng, usedIds);
  placeWithVariants(wpTpl, { roomType: 'waypoint', id: 'waypoint_room' });
  const hatchInOther = rng.chance(0.35);
  let hatchRoom = null;
  if (!hatchInOther) {
    const hTpl = editorPresets.find((p) => p.roomType === 'hatch') || pickTemplate('hatch', biome.id, rng, usedIds);
    hatchRoom = placeWithVariants(hTpl, { roomType: 'hatch', id: 'hatch_room' });
  }

  // Vault / breach as room types
  const V = G.rooms.vault;
  const vaultCount = hasBoss ? (V.bossCount ?? 1) : rng.int(V.countMin, V.countMax);
  for (let i = 0; i < vaultCount; i++) {
    const tpl = pickTemplate('vault', biome.id, rng, usedIds);
    placeWithVariants(tpl, { roomType: 'vault', id: 'vault' + i });
  }
  const Br = G.rooms.breach;
  const breachCount = rng.int(Br.countMin, Br.countMax);
  for (let i = 0; i < breachCount; i++) {
    const tpl = pickTemplate('breach', biome.id, rng, usedIds);
    placeWithVariants(tpl, { roomType: 'breach', id: 'breach' + i });
  }
  if (hasBoss) {
    const tpl = pickTemplate('boss', biome.id, rng, usedIds);
    placeWithVariants(tpl, { roomType: 'boss', id: 'boss_room' });
  }

  // Editor presets that weren't used as specials
  for (const p of editorPresets) {
    if (usedIds.has(p.id)) continue;
    if (['spawn', 'waypoint', 'hatch', ...specials].includes(p.roomType)) continue;
    const minC = p.countMin ?? 0;
    const maxC = p.countMax ?? 1;
    const count = rng.int(minC, Math.max(minC, maxC));
    for (let i = 0; i < count; i++) {
      if (!rng.chance(Math.min(1, p.biomeWeights?.[biome.id] ?? 1))) continue;
      if (!placeWithVariants(p, { roomType: p.roomType || 'normal' })) break;
    }
  }

  // Normal / filler rooms up to roomCount
  const targetRooms = R.roomCount ?? 12;
  const normalPool = [
    ...ROOM_TEMPLATES.filter((t) => t.roomType === 'normal' && (t.biomeWeights?.[biome.id] ?? 0) > 0),
  ];
  let miss = 0;
  while (placed.length < targetRooms && miss < 3) {
    const tpl = normalPool.length ? normalPool[rng.int(0, normalPool.length - 1)] : null;
    if (!tpl) break;
    if (placeWithVariants(tpl, { roomType: 'normal' })) miss = 0;
    else miss++;
  }

  if (!placed.length) {
    const f = pickTemplate('normal', biome.id, rng, usedIds) || ROOM_TEMPLATES[0];
    stamp(f, Math.floor((W - f.w) / 2), Math.floor((H - f.h) / 2), { roomType: 'normal' });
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

  function hallwayWidth() {
    const lo = R.hallwayWidthMin ?? 2;
    const hi = R.hallwayWidthMax ?? 3;
    return rng.int(lo, Math.max(lo, hi));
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
    const half = Math.floor((width - 1) / 2);
    const extra = (width - 1) % 2;
    if (horiz) {
      for (let d = -half; d <= half + extra; d++) carveCell(cx, cy + d);
    } else {
      for (let d = -half; d <= half + extra; d++) carveCell(cx + d, cy);
    }
  }

  function carveWidth(x0, y0, x1, y1, width) {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    const horiz = Math.abs(x1 - x0) >= Math.abs(y1 - y0);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const cx = Math.round(x0 + (x1 - x0) * t);
      const cy = Math.round(y0 + (y1 - y0) * t);
      carveStrip(cx, cy, horiz, width);
    }
  }

  function carveWinding(x0, y0, x1, y1, width) {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    const horizDominant = Math.abs(x1 - x0) >= Math.abs(y1 - y0);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const wob = Math.sin(i * (R.wobbleFreq ?? 0.55) + seed) * (R.wobbleAmp ?? 1.2);
      const cx = Math.round(x0 + (x1 - x0) * t + (horizDominant ? 0 : wob));
      const cy = Math.round(y0 + (y1 - y0) * t + (horizDominant ? wob : 0));
      carveStrip(cx, cy, horizDominant, width);
    }
  }

  function carveL(x0, y0, x1, y1, width) {
    if (rng.chance(0.5)) {
      carveWidth(x0, y0, x1, y0, width);
      carveWidth(x1, y0, x1, y1, width);
    } else {
      carveWidth(x0, y0, x0, y1, width);
      carveWidth(x0, y1, x1, y1, width);
    }
  }

  function connectDoors(da, db) {
    const width = hallwayWidth();
    const style = rng.weighted({
      straight: R.wStraight ?? 0.35,
      L: R.wL ?? 0.4,
      winding: R.wWinding ?? 0.25,
    });
    if (style === 'straight') carveWidth(da.wx, da.wy, db.wx, db.wy, width);
    else if (style === 'L') carveL(da.wx, da.wy, db.wx, db.wy, width);
    else carveWinding(da.wx, da.wy, db.wx, db.wy, width);
  }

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
  const loopChance = R.loopChance ?? 0.2;
  for (const e of edges) {
    if (rng.chance(loopChance)) connectDoors(e.pair.da, e.pair.db);
  }

  // --- Vault / breach door stamping inside those rooms ---
  const rooms = { vaults: [], breach: [], boss: null, special: [], all: placed.map((p) => ({
    id: p.id, type: p.roomType, x: p.x, y: p.y, w: p.w, h: p.h,
    cx: p.x + p.w / 2, cy: p.y + p.h / 2, weaponEligible: p.weaponEligible,
  })) };

  for (const p of placed) {
    if (p.roomType === 'vault') {
      // Outer vault door = VAULT_DOOR on first doorway; interior vault floor
      for (let ly = 1; ly < p.h - 1; ly++)
        for (let lx = 1; lx < p.w - 1; lx++) {
          const gx = p.x + lx; const gy = p.y + ly;
          if (roomMask[idx(gx, gy)] && grid[idx(gx, gy)] === T.FLOOR) grid[idx(gx, gy)] = T.VAULT_FLOOR;
        }
      const d = p.doors[0];
      if (d) {
        grid[idx(d.wx, d.wy)] = T.VAULT_DOOR;
        doorOpen[idx(d.wx, d.wy)] = 0; // vault door blocks until unlocked
      }
      rooms.vaults.push({
        id: p.id, x: p.x, y: p.y, w: p.w, h: p.h,
        cx: p.x + p.w / 2, cy: p.y + p.h / 2,
        door: d ? [d.wx, d.wy] : [p.x + Math.floor(p.w / 2), p.y + p.h - 1],
        side: [0, 1], kind: 'vault',
      });
    }
    if (p.roomType === 'breach') {
      const cracks = [];
      for (const d of p.doors) {
        grid[idx(d.wx, d.wy)] = T.CRACK; // jammed door
        doorOpen[idx(d.wx, d.wy)] = 0;
        cracks.push([d.wx, d.wy]);
      }
      if (!cracks.length) {
        const dx = p.x + Math.floor(p.w / 2);
        const dy = p.y + p.h - 1;
        grid[idx(dx, dy)] = T.CRACK;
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
      // Outer jammed door on first doorway; inner vault marker in center
      const d = p.doors[0];
      if (d) {
        grid[idx(d.wx, d.wy)] = T.CRACK;
        doorOpen[idx(d.wx, d.wy)] = 0;
      }
      rooms.breach.push({
        id: p.id + '_jam', x: p.x, y: p.y, w: p.w, h: p.h,
        cx: p.x + p.w / 2, cy: p.y + p.h / 2,
        door: d ? [d.wx, d.wy] : [p.x, p.y],
        side: [0, 1], kind: 'breach', cracks: d ? [[d.wx, d.wy]] : [],
        reliquary: true,
      });
    }
    if (SPECIAL_BY_BIOME[biome.id]?.includes(p.roomType) || QUEST_HELPERS[biome.id]?.includes(p.roomType)) {
      rooms.special.push({ id: p.id, type: p.roomType, x: p.x, y: p.y, w: p.w, h: p.h, spots: p.spots });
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
        // width-2 nudge
        if (ox !== 0) { carveCell(tx, ty - 1); carveCell(tx, ty + 1); }
        else { carveCell(tx - 1, ty); carveCell(tx + 1, ty); }
        return true;
      };
      if (!tryStep(nx, ny)) {
        // side search
        let found = false;
        for (const [sx, sy] of (ox !== 0 ? [[nx, ny - 1], [nx, ny + 1], [nx, ny - 2], [nx, ny + 2]] : [[nx - 1, ny], [nx + 1, ny], [nx - 2, ny], [nx + 2, ny]])) {
          if (tryStep(sx, sy)) { nx = sx; ny = sy; found = true; break; }
        }
        if (!found) {
          // Fall back to any adjacent carvable cell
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

  function forceConnectRoom(p, reachSeen) {
    // Prefer connecting via this room's own doors out to the main reachable component
    const doors = (p.doors && p.doors.length) ? p.doors : [{
      wx: p.x + Math.floor(p.w / 2), wy: p.y + p.h - 1, dir: 's',
    }];
    for (const d of doors) {
      if (tunnelDoorToReachable(d, reachSeen)) return true;
    }
    // Fallback: classic door-to-door carve toward spawn
    const pair = doorPair(originRoom, p);
    connectDoors(pair.da, pair.db);
    return false;
  }

  let seen = floodFrom(originX, originY);
  for (let pass = 0; pass < 6; pass++) {
    let orphan = false;
    for (const p of placed) {
      const cx = p.x + Math.floor(p.w / 2);
      const cy = p.y + Math.floor(p.h / 2);
      // Vault interiors sit behind vault doors — only require a doorway approach reachable
      if (p.roomType === 'vault') {
        const d = p.doors[0];
        const doorReach = d && [...[[0, 0], [0, 1], [0, -1], [1, 0], [-1, 0]]].some(([dx, dy]) => inb(d.wx + dx, d.wy + dy) && seen[idx(d.wx + dx, d.wy + dy)]);
        if (doorReach) continue;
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

  let hatchCell = null;
  if (hatchRoom) {
    const qx = hatchRoom.spots.quest?.[0];
    hatchCell = qx ? [qx.x, qx.y] : [hatchRoom.x + Math.floor(hatchRoom.w / 2), hatchRoom.y + Math.floor(hatchRoom.h / 2)];
  } else {
    const normals = placed.filter((p) => p.roomType === 'normal' || p.roomType === 'hatch');
    const safe = placed.filter((p) => !['vault', 'breach', 'boss', 'reliquary'].includes(p.roomType));
    const host = (normals.length ? rng.pick(normals) : null)
      || (safe.length ? rng.pick(safe) : null)
      || placed[0];
    hatchCell = [host.x + Math.floor(host.w / 2), host.y + Math.floor(host.h / 2)];
  }
  if (hatchCell) {
    if (!reachable(hatchCell[0], hatchCell[1])) {
      const host = hatchRoom || placed.find((p) => p.x <= hatchCell[0] && hatchCell[0] < p.x + p.w && p.y <= hatchCell[1] && hatchCell[1] < p.y + p.h) || originRoom;
      const pair = doorPair(originRoom, host);
      connectDoors(pair.da, pair.db);
      seen = floodFrom(spawns[0][0], spawns[0][1]);
    }
    grid[idx(hatchCell[0], hatchCell[1])] = T.FLOOR;
    extracts.push({ id: 'hatch0', type: 'hatch', x: hatchCell[0], y: hatchCell[1] });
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

  function addContainer(x, y, kind, extra = {}) {
    if (!inb(x, y) || isSolid(grid[idx(x, y)])) return;
    containers.push({ id: 'c' + cid++, x, y, kind, ...extra });
    containerCells.push([x, y]);
  }

  // Room-placed containers from spots
  for (const p of placed) {
    if (p.roomType === 'ammo_depot') {
      for (const s of p.spots.containers || []) addContainer(s.x, s.y, 'ammo');
      continue;
    }
    if (p.roomType === 'vault') {
      for (const s of (p.spots.containers || []).slice(0, 3)) addContainer(s.x, s.y, 'vault', { vault: p.id, quality: 2 });
      continue;
    }
    if (p.roomType === 'breach') {
      for (const s of (p.spots.containers || []).slice(0, 2)) addContainer(s.x, s.y, 'breach', { breach: p.id, quality: 1 });
      continue;
    }
    if (p.roomType === 'reliquary') {
      const spots = p.spots.containers || [];
      if (spots[0]) addContainer(spots[0].x, spots[0].y, 'vault', { vault: p.id, quality: 2, reliquaryMain: true });
      if (spots[1]) addContainer(spots[1].x, spots[1].y, 'weapon', { reliquaryInner: true, sealed: true, quality: 3 });
      else addContainer(p.x + Math.floor(p.w / 2), p.y + Math.floor(p.h / 2), 'weapon', { reliquaryInner: true, sealed: true, quality: 3 });
      continue;
    }
    if (p.roomType === 'foreman_office' || p.roomType === 'overgrown_armory') {
      // weapon-eligible; weapon roll later
    }
    // BIG main containers in rooms
    for (const s of p.spots.containers || []) {
      if (s.kind === 'ammo') addContainer(s.x, s.y, 'ammo');
      else if (s.kind === 'weapon') addContainer(s.x, s.y, 'weapon');
      else addContainer(s.x, s.y, 'main_big');
    }
  }

  // Ammo containers
  const ammoTarget = C.ammoPerMap ?? 3;
  for (let i = containers.filter((c) => c.kind === 'ammo').length; i < ammoTarget; i++) {
    const ammoRooms = placed.filter((p) => p.roomType === 'normal' || p.roomType === 'ammo_depot');
    const room = (ammoRooms.length ? rng.pick(ammoRooms) : rng.pick(placed));
    if (!room) break;
    const c = pickFloor((c) => farFrom(containerCells, C.minDist ?? 5)(c) && c[0] > room.x && c[0] < room.x + room.w && c[1] > room.y && c[1] < room.y + room.h, 80);
    if (c) addContainer(c[0], c[1], 'ammo');
  }

  // SMALL mains in hallways only
  const smallTarget = C.mainSmallBase ?? 8;
  for (let i = 0; i < smallTarget; i++) {
    const c = pickFloor((c) => farFrom(containerCells, C.minDist ?? 5)(c) && farFrom(spawns, 8)(c), 200, hallCells.length ? hallCells : floorCells);
    if (c) addContainer(c[0], c[1], 'main_small');
  }

  // BIG mains fill in rooms
  const bigTarget = C.mainBigBase ?? 10;
  for (let i = containers.filter((c) => c.kind === 'main_big').length; i < bigTarget; i++) {
    const roomsPool = placed.filter((p) => ['normal', 'foreman_office', 'nest_chamber', 'crypt_candles'].includes(p.roomType));
    const room = roomsPool.length ? rng.pick(roomsPool) : rng.pick(placed);
    const c = pickFloor((c) => (
      farFrom(containerCells, C.minDist ?? 5)(c)
      && c[0] > room.x && c[0] < room.x + room.w
      && c[1] > room.y && c[1] < room.y + room.h
      && roomMask[idx(c[0], c[1])]
    ), 100);
    if (c) addContainer(c[0], c[1], 'main_big');
  }

  // Weapon containers: eligible rooms only
  const weaponChance = C.weaponChance ?? G.specialRoomChances?.chanceEach ?? 0.35;
  for (const p of placed) {
    const eligible = p.weaponEligible || ['foreman_office', 'overgrown_armory', 'reliquary'].includes(p.roomType);
    if (!eligible) continue;
    if (p.roomType === 'reliquary') continue; // already placed
    if (!rng.chance(weaponChance) && p.roomType === 'normal') continue;
    if (p.roomType === 'overgrown_armory' || p.roomType === 'foreman_office' || rng.chance(weaponChance)) {
      const spot = p.spots.containers?.[0];
      const c = spot ? [spot.x, spot.y] : [p.x + Math.floor(p.w / 2), p.y + Math.floor(p.h / 2)];
      addContainer(c[0], c[1], 'weapon', {
        vineLocked: p.roomType === 'overgrown_armory',
      });
    }
  }

  // --- Props (no fake containers) ---
  const FAKE = new Set(['crate', 'urn', 'sarcophagus', 'minecart', 'chest']);
  const propSet = (biome.propSet || []).filter((k) => !FAKE.has(k));
  const props = [];
  for (const p of placed) {
    for (const pr of p.props || []) {
      if (!FAKE.has(pr.kind)) props.push(pr);
    }
    for (const pr of p.spots.props || []) {
      const kind = propSet.length ? rng.pick(propSet) : 'bones';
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
  const propCount = Math.round(biome.size * (G.props?.density ?? 0.5) * 0.55);
  for (let i = 0; i < propCount; i++) {
    const c = pickFloor((c) => farFrom(containerCells, 2)(c) && farFrom(propCells, 3)(c) && farFrom(spawns, 4)(c), 120);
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
        for (let s = 0; s < ENEMIES.swarm.group; s++) enemies.push({ id: 'e' + eid++, type, x: x + rng.float(-0.4, 0.4), y: y + rng.float(-0.4, 0.4) });
      } else enemies.push({ id: 'e' + eid++, type, x, y });
    }
  }
  if (rooms.boss) enemies.push({ id: 'boss', type: biome.boss, x: rooms.boss.cx, y: rooms.boss.cy, boss: true });

  // --- Quest placement data ---
  const quests = buildQuestData(biome.id, placed, rng);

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

  const lore = [];
  for (let i = 0; i < 3; i++) {
    const c = pickFloor((c) => farFrom(spawns, 12)(c) && reachable(c[0], c[1]), 200);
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

  // Re-assert doors after corridor reconnect / reachability carves
  for (const p of placed) {
    for (let di = 0; di < p.doors.length; di++) {
      const d = p.doors[di];
      if (!inb(d.wx, d.wy)) continue;
      if (p.roomType === 'vault' && di === 0) {
        grid[idx(d.wx, d.wy)] = T.VAULT_DOOR;
        doorOpen[idx(d.wx, d.wy)] = 0;
      } else if ((p.roomType === 'breach' || p.roomType === 'reliquary') && di === 0) {
        grid[idx(d.wx, d.wy)] = T.CRACK;
        doorOpen[idx(d.wx, d.wy)] = 0;
      } else {
        grid[idx(d.wx, d.wy)] = T.FLOOR;
        doorOpen[idx(d.wx, d.wy)] = 1;
      }
    }
  }

  return {
    w: W, h: H, grid, spawns, rooms,
    extracts,
    generator: null,
    portalSpots: [],
    containers, props, enemies, lore, quests,
    placedRooms: placed.map((p) => ({
      id: p.id, type: p.roomType, x: p.x, y: p.y, w: p.w, h: p.h,
      weaponEligible: p.weaponEligible,
    })),
    miasmaOrigin: { x: miasmaOrigin[0], y: miasmaOrigin[1] },
    seed,
    genMode: 'rooms',
  };
}

function buildQuestData(biomeId, placed, rng) {
  if (biomeId === 'mines') {
    const switches = placed.filter((p) => p.roomType === 'power_switch').slice(0, 3);
    // If fewer than 3 rooms, use quest spots from normals
    while (switches.length < 3) {
      const n = placed.find((p) => p.roomType === 'normal' && !switches.includes(p));
      if (!n) break;
      switches.push(n);
    }
    const foreman = placed.find((p) => p.roomType === 'foreman_office');
    return {
      id: 'mines_ore',
      title: 'Restart the Ore Line',
      steps: 3,
      progress: 0,
      switches: switches.slice(0, 3).map((p, i) => {
        const q = p.spots?.quest?.[0];
        return { id: 'sw' + i, x: q?.x ?? (p.x + Math.floor(p.w / 2)), y: q?.y ?? (p.y + Math.floor(p.h / 2)), on: false };
      }),
      rewardSpot: foreman
        ? { x: foreman.spots?.quest?.[0]?.x ?? (foreman.x + Math.floor(foreman.w / 2)), y: foreman.spots?.quest?.[0]?.y ?? (foreman.y + Math.floor(foreman.h / 2)) }
        : null,
      rewardRoomId: foreman?.id || null,
    };
  }
  if (biomeId === 'roots') {
    const heart = placed.find((p) => p.roomType === 'heart_tree');
    const nests = placed.filter((p) => p.roomType === 'nest_chamber');
    const pods = [];
    for (const p of placed) {
      if (p.roomType === 'normal' && rng.chance(0.25)) {
        const q = p.spots?.quest?.[0] || { x: p.x + 2, y: p.y + 2 };
        pods.push({ x: q.x, y: q.y, looted: false });
      }
    }
    return {
      id: 'roots_heart',
      title: 'Feed the Heart',
      steps: 3,
      progress: 0,
      seedsNeeded: 3,
      planted: 0,
      heartTree: heart
        ? { x: heart.spots?.quest?.[0]?.x ?? (heart.x + Math.floor(heart.w / 2)), y: heart.spots?.quest?.[0]?.y ?? (heart.y + Math.floor(heart.h / 2)) }
        : null,
      pods,
      nestRoomIds: nests.map((n) => n.id),
    };
  }
  if (biomeId === 'tombs') {
    const seals = placed.filter((p) => p.roomType === 'seal_plate').slice(0, 3);
    const plaque = placed.find((p) => p.roomType === 'plaque');
    const reliq = placed.find((p) => p.roomType === 'reliquary');
    const symbols = [0, 1, 2];
    rng.shuffle(symbols);
    const order = [0, 1, 2];
    rng.shuffle(order);
    return {
      id: 'tombs_seals',
      title: 'Light the Seals',
      steps: 3,
      progress: 0,
      seals: seals.slice(0, 3).map((p, i) => {
        const q = p.spots?.quest?.[0];
        return { id: 'seal' + i, x: q?.x ?? (p.x + Math.floor(p.w / 2)), y: q?.y ?? (p.y + Math.floor(p.h / 2)), symbol: symbols[i] };
      }),
      order,
      pressed: [],
      plaque: plaque
        ? { x: plaque.spots?.quest?.[0]?.x ?? (plaque.x + Math.floor(plaque.w / 2)), y: plaque.spots?.quest?.[0]?.y ?? (plaque.y + Math.floor(plaque.h / 2)), order }
        : null,
      reliquaryInner: reliq
        ? { x: reliq.x + Math.floor(reliq.w / 2), y: reliq.y + Math.floor(reliq.h / 2), roomId: reliq.id }
        : null,
    };
  }
  return null;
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
  return out;
}
