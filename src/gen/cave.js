import { Rng } from '../systems/rng.js';
import { ENEMIES } from '../data/enemies.js';
import { resolveGen } from '../data/genParams.js';
import { legacyQuestBiomeId } from '../data/biomes.js';
import { generateRoomsLevel, buildCaveQuests } from './rooms.js';

// Tile kinds stored in the level grid.
export const T = { FLOOR: 0, WALL: 1, WATER: 2, CRACK: 3, VAULT_DOOR: 4, VAULT_FLOOR: 5, RUBBLE: 6, PAD: 7 };
export const isSolid = (t) => t === T.WALL || t === T.CRACK || t === T.VAULT_DOOR;
export const blocksSight = (t) => t === T.WALL || t === T.CRACK || t === T.VAULT_DOOR;

const FAMILY_TYPES = {
  undead: ['zombie', 'zombie', 'skeleton_archer', 'wraith'],
  machines: ['drone', 'drone', 'turret', 'golem'],
  beasts: ['crawler', 'crawler', 'hound', 'swarm'],
  cultists: ['cult_gunner', 'cult_gunner', 'cult_caster'],
};

/** Minimum safe CA birthWall — values ≤4 tend to seal the map. */
export const BIRTH_WALL_MIN = 5;
export const BIRTH_WALL_MAX = 7;

export function generateLevel({ seed, biome, hasBoss, players = 1, genOverrides = null, presetRooms = null, eliteMul = 1 }) {
  // Always clone so clamp / roomMode never mutate GEN_DEFAULTS (caves parity).
  const G = resolveGen(genOverrides || {});
  // Clamp unsafe CA knobs (defaults stay at 5 — clamp is a no-op for shipped values).
  if (G.map?.ca && typeof G.map.ca.birthWall === 'number') {
    G.map.ca.birthWall = Math.max(BIRTH_WALL_MIN, Math.min(BIRTH_WALL_MAX, G.map.ca.birthWall));
  }
  if ((G.mode || 'caves') === 'rooms') {
    return generateRoomsLevel({ seed, biome, hasBoss, players, G, presets: presetRooms || [], eliteMul });
  }
  const rng = new Rng(seed);
  const W = biome.size;
  const H = biome.size;
  let grid = new Uint8Array(W * H);
  const idx = (x, y) => y * W + x;
  const inb = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  const get = (x, y) => (inb(x, y) ? grid[idx(x, y)] : T.WALL);

  // 1. Cellular automata caves
  const bi = G.map.borderInit;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const border = x < bi || y < bi || x >= W - bi || y >= H - bi;
      grid[idx(x, y)] = border || rng.chance(biome.fill) ? T.WALL : T.FLOOR;
    }
  const ca = G.map.ca;
  const bs = G.map.borderSmooth;
  for (let it = 0; it < ca.iterations; it++) {
    const next = new Uint8Array(W * H);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        let n = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) n += get(x + dx, y + dy) === T.WALL ? 1 : 0;
        const border = x < bs || y < bs || x >= W - bs || y >= H - bs;
        next[idx(x, y)] = border || n >= ca.birthWall || (it < ca.fillTinyIters && n <= ca.fillTinyMax) ? T.WALL : T.FLOOR;
      }
    grid = next;
  }

  // 2. Regions: keep the largest, connect the mid-sized ones, fill the tiny ones.
  function regions() {
    const seen = new Uint8Array(W * H);
    const out = [];
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        if (seen[idx(x, y)] || isSolid(grid[idx(x, y)])) continue;
        const cells = [];
        const stack = [[x, y]];
        seen[idx(x, y)] = 1;
        while (stack.length) {
          const [cx, cy] = stack.pop();
          cells.push([cx, cy]);
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = cx + dx;
            const ny = cy + dy;
            if (inb(nx, ny) && !seen[idx(nx, ny)] && !isSolid(grid[idx(nx, ny)])) {
              seen[idx(nx, ny)] = 1;
              stack.push([nx, ny]);
            }
          }
        }
        out.push(cells);
      }
    return out.sort((a, b) => b.length - a.length);
  }
  function carveLine(x0, y0, x1, y1, r = G.corridor.radius) {
    let x = x0;
    let y = y0;
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    const m = G.corridor.margin;
    for (let i = 0; i <= steps; i++) {
      const t = steps ? i / steps : 0;
      const wob = Math.sin(i * G.corridor.wobbleFreq + seed) * G.corridor.wobbleAmp;
      const cx = Math.round(x0 + (x1 - x0) * t + (Math.abs(x1 - x0) < Math.abs(y1 - y0) ? wob : 0));
      const cy = Math.round(y0 + (y1 - y0) * t + (Math.abs(x1 - x0) >= Math.abs(y1 - y0) ? wob : 0));
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++) {
          x = cx + dx;
          y = cy + dy;
          if (x > m - 1 && y > m - 1 && x < W - m && y < H - m && grid[idx(x, y)] === T.WALL) grid[idx(x, y)] = T.FLOOR;
        }
    }
  }
  let regs = regions();
  const main = regs[0];
  for (let i = 1; i < regs.length; i++) {
    const r = regs[i];
    if (r.length < G.regions.tinyFill) {
      for (const [x, y] of r) grid[idx(x, y)] = T.WALL;
      continue;
    }
    let best = null;
    for (let k = 0; k < G.regions.connectSamples; k++) {
      const a = rng.pick(r);
      const b = rng.pick(main);
      const d = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
      if (!best || d < best.d) best = { a, b, d };
    }
    carveLine(best.a[0], best.a[1], best.b[0], best.b[1], G.corridor.radius);
  }
  regs = regions();
  for (let i = 1; i < regs.length; i++) for (const [x, y] of regs[i]) grid[idx(x, y)] = T.WALL;
  let genWarning = null;
  const minFloor = Math.max(48, Math.floor(W * H * 0.02));
  if (!regs.length || !regs[0] || regs[0].length < minFloor) {
    genWarning = 'Cave too closed (floor region too small). Raise birthWall toward 5–7 or lower biome fill / border.';
    // Fallback chamber so spawns/extracts always land on reachable floor (defaults never hit this).
    const cx = Math.floor(W / 2);
    const cy = Math.floor(H / 2);
    for (let y = cy - 10; y <= cy + 10; y++)
      for (let x = cx - 10; x <= cx + 10; x++)
        if (inb(x, y) && x > 1 && y > 1 && x < W - 2 && y < H - 2) grid[idx(x, y)] = T.FLOOR;
    regs = regions();
  }
  const floorCells = regs[0] || [];

  const dist2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
  const farFrom = (pts, minD) => (c) => pts.every((p) => dist2(p, c) >= minD * minD);
  const openness = (x, y, r = G.pick.opennessDefaultR) => {
    let n = 0;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (!isSolid(get(x + dx, y + dy))) n++;
    return n / ((2 * r + 1) ** 2);
  };
  const pickFloor = (pred, tries = G.pick.defaultTries) => {
    for (let i = 0; i < tries; i++) {
      const c = rng.pick(floorCells);
      if (!isSolid(grid[idx(c[0], c[1])]) && pred(c)) return c;
    }
    return null;
  };

  // 3. Entry zones along the edges, in different quadrants.
  const spawns = [];
  const eb = G.spawns.edgeBand;
  const edgeCells = floorCells.filter(([x, y]) => (x < eb || y < eb || x >= W - eb || y >= H - eb) && openness(x, y, G.spawns.opennessR) > G.spawns.opennessMin);
  rng.shuffle(edgeCells);
  for (const c of edgeCells) {
    if (spawns.length >= G.spawns.count) break;
    if (spawns.every((s) => dist2(s, c) > G.spawns.minDist * G.spawns.minDist)) spawns.push(c);
  }
  while (spawns.length < G.spawns.count && spawns.length) spawns.push(spawns[spawns.length - 1]);
  if (!spawns.length) spawns.push(rng.pick(floorCells));
  const pr = G.spawns.padRadius;
  for (const [sx, sy] of spawns) for (let dy = -pr; dy <= pr; dy++) for (let dx = -pr; dx <= pr; dx++) if (inb(sx + dx, sy + dy)) grid[idx(sx + dx, sy + dy)] = T.PAD;

  // 4. Special rooms
  const reserved = [];
  const pad = G.rooms.reservedPad;
  const overlaps = (x, y, w, h) => reserved.some(([rx, ry, rw, rh]) => x < rx + rw + pad && x + w + pad > rx && y < ry + rh + pad && y + h + pad > ry);
  const rooms = { vaults: [], breach: [], boss: null };
  const em = G.rooms.edgeMargin;

  function stampRoom(w, h, kind, minSpawnDist) {
    for (let tries = 0; tries < G.rooms.stampTries; tries++) {
      const c = rng.pick(floorCells);
      const x = c[0] - Math.floor(w / 2);
      const y = c[1] - Math.floor(h / 2);
      if (x < em || y < em || x + w >= W - em || y + h >= H - em) continue;
      if (!spawns.every((s) => dist2(s, c) >= minSpawnDist * minSpawnDist)) continue;
      if (overlaps(x, y, w, h)) continue;
      const sides = rng.shuffle([
        { dx: 0, dy: -1, door: [x + Math.floor(w / 2), y] },
        { dx: 0, dy: 1, door: [x + Math.floor(w / 2), y + h - 1] },
        { dx: -1, dy: 0, door: [x, y + Math.floor(h / 2)] },
        { dx: 1, dy: 0, door: [x + w - 1, y + Math.floor(h / 2)] },
      ]);
      let chosen = null;
      for (const s of sides) {
        for (let d = 1; d <= G.rooms.doorReachMax; d++) {
          const ox = s.door[0] + s.dx * d;
          const oy = s.door[1] + s.dy * d;
          if (!inb(ox, oy)) break;
          const inRoom = ox >= x && ox < x + w && oy >= y && oy < y + h;
          if (!inRoom && !isSolid(grid[idx(ox, oy)])) {
            chosen = { ...s, reach: d };
            break;
          }
        }
        if (chosen) break;
      }
      if (!chosen) continue;
      for (let yy = y; yy < y + h; yy++)
        for (let xx = x; xx < x + w; xx++) {
          const edge = yy === y || yy === y + h - 1 || xx === x || xx === x + w - 1;
          grid[idx(xx, yy)] = edge ? T.WALL : kind === 'vault' ? T.VAULT_FLOOR : T.FLOOR;
        }
      const [dxp, dyp] = chosen.door;
      grid[idx(dxp, dyp)] = kind === 'vault' ? T.VAULT_DOOR : T.CRACK;
      if (kind === 'breach') {
        const sx = chosen.dx === 0 ? dxp + 1 : dxp;
        const sy = chosen.dx === 0 ? dyp : dyp + 1;
        if (inb(sx, sy) && grid[idx(sx, sy)] === T.WALL && sx > x && sx < x + w - 1 + (chosen.dx === 0 ? 0 : 1) && sy > y - 1 && sy < y + h) grid[idx(sx, sy)] = T.CRACK;
      }
      for (let d = 1; d < chosen.reach; d++) {
        const ox = dxp + chosen.dx * d;
        const oy = dyp + chosen.dy * d;
        grid[idx(ox, oy)] = T.FLOOR;
        const px = ox + (chosen.dx === 0 ? 1 : 0);
        const py = oy + (chosen.dx === 0 ? 0 : 1);
        if (inb(px, py) && grid[idx(px, py)] === T.WALL) grid[idx(px, py)] = T.FLOOR;
      }
      reserved.push([x, y, w, h]);
      return { x, y, w, h, cx: x + w / 2, cy: y + h / 2, door: chosen.door, side: [chosen.dx, chosen.dy], kind };
    }
    return null;
  }

  if (hasBoss) {
    const B = G.rooms.boss;
    for (let tries = 0; tries < B.tries; tries++) {
      const c = rng.pick(floorCells);
      const r = B.radius;
      if (c[0] < r + B.edgeMargin || c[1] < r + B.edgeMargin || c[0] >= W - r - B.edgeMargin || c[1] >= H - r - B.edgeMargin) continue;
      if (!spawns.every((s) => dist2(s, c) >= B.minSpawnDist * B.minSpawnDist)) continue;
      if (overlaps(c[0] - r, c[1] - r, r * 2, r * 2)) continue;
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++) {
          const d = dx * dx + dy * dy;
          if (d <= r * r) grid[idx(c[0] + dx, c[1] + dy)] = d > (r - 1) * (r - 1) && rng.chance(B.rimWallChance) ? T.WALL : T.FLOOR;
        }
      reserved.push([c[0] - r, c[1] - r, r * 2, r * 2]);
      rooms.boss = { cx: c[0], cy: c[1], r };
      break;
    }
  }
  const V = G.rooms.vault;
  const vaultCount = hasBoss ? V.bossCount : rng.int(V.countMin, V.countMax);
  for (let i = 0; i < vaultCount; i++) {
    const room = stampRoom(rng.int(V.wMin, V.wMax), rng.int(V.hMin, V.hMax), 'vault', V.minSpawnDist);
    if (room) {
      room.id = 'vault' + i;
      rooms.vaults.push(room);
    }
  }
  const Br = G.rooms.breach;
  const breachCount = rng.int(Br.countMin, Br.countMax);
  for (let i = 0; i < breachCount; i++) {
    const room = stampRoom(rng.int(Br.wMin, Br.wMax), rng.int(Br.hMin, Br.hMax), 'breach', Br.minSpawnDist);
    if (room) {
      room.id = 'breach' + i;
      rooms.breach.push(room);
    }
  }
  for (const room of rooms.breach) {
    room.cracks = [];
    for (let yy = room.y; yy < room.y + room.h; yy++) for (let xx = room.x; xx < room.x + room.w; xx++) if (grid[idx(xx, yy)] === T.CRACK) room.cracks.push([xx, yy]);
  }

  regs = regions();
  for (let i = 1; i < regs.length; i++) {
    const r = regs[i];
    const insideRoom = reserved.some(([rx, ry, rw, rh]) => r.every(([x, y]) => x >= rx && x < rx + rw && y >= ry && y < ry + rh));
    if (insideRoom) continue;
    if (r.length < G.regions.reconnectTinyFill) {
      for (const [x, y] of r) grid[idx(x, y)] = T.WALL;
      continue;
    }
    let best = null;
    for (let k = 0; k < G.regions.reconnectSamples; k++) {
      const a = rng.pick(r);
      const b = rng.pick(regs[0]);
      const d = dist2(a, b);
      if (!best || d < best.d) best = { a, b, d };
    }
    carveLine(best.a[0], best.a[1], best.b[0], best.b[1], G.corridor.radius);
  }

  const patchKind = (biome.id === 'roots' || biome.id === 'conservatory') ? T.WATER : T.RUBBLE;
  const P = G.patches;
  for (let i = 0; i < P.count; i++) {
    const c = pickFloor(([x, y]) => grid[idx(x, y)] === T.FLOOR && openness(x, y, P.opennessR) > P.opennessMin && !reserved.some(([rx, ry, rw, rh]) => x >= rx - 1 && x < rx + rw + 1 && y >= ry - 1 && y < ry + rh + 1));
    if (!c) continue;
    const r = rng.int(P.radiusMin, P.radiusMax);
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        const x = c[0] + dx;
        const y = c[1] + dy;
        if (dx * dx + dy * dy <= r * r && inb(x, y) && grid[idx(x, y)] === T.FLOOR && rng.chance(P.density)) grid[idx(x, y)] = patchKind;
      }
  }

  const freshFloor = () => {
    const out = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (grid[idx(x, y)] === T.FLOOR || grid[idx(x, y)] === T.RUBBLE) out.push([x, y]);
    return out;
  };
  floorCells.length = 0;
  floorCells.push(...freshFloor());
  const inReserved = ([x, y]) => reserved.some(([rx, ry, rw, rh]) => x >= rx - 1 && x < rx + rw + 1 && y >= ry - 1 && y < ry + rh + 1);
  const notReserved = (c) => !inReserved(c);

  // 5. Extraction points
  const extracts = [];
  const taken = [...spawns];
  const Ex = G.extraction;
  const place = (type, minSpawn, minOther, open = 0.85) => {
    const c = pickFloor((c) => notReserved(c) && openness(c[0], c[1], 2) >= open && farFrom(spawns, minSpawn)(c) && farFrom(taken, minOther)(c), Ex.pickTries)
      || pickFloor((c) => notReserved(c) && openness(c[0], c[1], 1) >= Ex.fallbackOpen && farFrom(taken, Ex.fallbackMinOther)(c), Ex.pickTries)
      || rng.pick(floorCells);
    taken.push(c);
    const e = { id: `${type}${extracts.length}`, type, x: c[0], y: c[1] };
    extracts.push(e);
    return e;
  };
  // Match rooms extracts: one Waypoint + one Hatch (no lift/generator/portals).
  const wp = Ex.waypoint || { minSpawn: 34, minOther: 30, open: 0.85 };
  const ht = Ex.hatch || { minSpawn: 22, minOther: 16, open: 0.7 };
  place('waypoint', wp.minSpawn, wp.minOther, wp.open);
  place('hatch', ht.minSpawn, ht.minOther, ht.open);
  const generator = null;
  const portalSpots = [];

  // 6. Containers and props
  const containers = [];
  let cid = 0;
  const addContainer = (x, y, kind, extra = {}) => containers.push({ id: 'c' + cid++, x, y, kind, ...extra });
  const containerCells = [];
  const C = G.containers;
  // Best-effort modern container kinds for caves mode.
  const ammoTarget = C.ammoPerMap ?? 3;
  const smallTarget = C.mainSmallBase ?? 8;
  const bigTarget = C.mainBigBase ?? 10;
  const placeKind = (kind, extra = {}) => {
    const c = pickFloor((c) => notReserved(c) && farFrom(containerCells, C.minDist ?? 5)(c) && farFrom(taken, C.minTaken ?? 4)(c) && openness(c[0], c[1], 1) < (C.openMax ?? 0.95) && openness(c[0], c[1], 1) > (C.openMin ?? 0.5), 300);
    if (!c) return;
    containerCells.push(c);
    addContainer(c[0], c[1], kind, extra);
  };
  for (let i = 0; i < ammoTarget; i++) placeKind('ammo');
  for (let i = 0; i < smallTarget; i++) placeKind('main_small');
  for (let i = 0; i < bigTarget; i++) placeKind('main_big');
  if (rng.chance(C.weaponChance ?? 0.12)) placeKind('weapon');
  for (const v of rooms.vaults) {
    const spots = [[v.x + 2, v.y + 2], [v.x + v.w - 3, v.y + 2], [v.x + Math.floor(v.w / 2), v.y + v.h - 3]];
    spots.forEach(([x, y]) => {
      if (containerCells.some((c) => c[0] === x && c[1] === y)) return;
      containerCells.push([x, y]);
      addContainer(x, y, 'vault', { vault: v.id, quality: C.vaultQuality ?? 2 });
    });
  }
  for (const b of rooms.breach) {
    const spots = [[b.x + 2, b.y + 2], [b.x + b.w - 3, b.y + b.h - 3]];
    spots.forEach(([x, y]) => {
      if (containerCells.some((c) => c[0] === x && c[1] === y)) return;
      containerCells.push([x, y]);
      addContainer(x, y, 'breach', { breach: b.id, quality: C.breachQuality ?? 1 });
    });
  }

  const props = [];
  const propCells = [];
  const Pr = G.props;
  const propCount = Math.round(biome.size * Pr.density);
  for (let i = 0; i < propCount; i++) {
    const c = pickFloor((c) => notReserved(c) && farFrom(containerCells, Pr.minContainer)(c) && farFrom(propCells, Pr.minDist)(c) && farFrom(taken, Pr.minTaken)(c) && openness(c[0], c[1], 1) < Pr.openMax, 200);
    if (!c) continue;
    propCells.push(c);
    props.push({ x: c[0], y: c[1], kind: rng.pick(biome.propSet) });
  }
  for (const v of rooms.vaults) {
    props.push({ x: v.x + 1, y: v.y + 1, kind: 'candles' });
    props.push({ x: v.x + v.w - 2, y: v.y + 1, kind: 'candles' });
  }

  // 7. Enemies in nests
  const enemies = [];
  let eid = 0;
  const famWeights = biome.families;
  const En = G.enemies;
  const nestCount = Math.round(biome.enemyCount / En.nestDivisor);
  const nests = [];
  const total = biome.enemyCount + (players - 1) * En.perExtraPlayer;
  for (let i = 0; i < nestCount; i++) {
    const c = pickFloor((c) => notReserved(c) && farFrom(spawns, En.nestMinSpawn)(c) && farFrom(nests, En.nestMinDist)(c) && openness(c[0], c[1], 2) > En.nestOpenMin, 300);
    if (!c) continue;
    nests.push(c);
  }
  const perNest = Math.max(En.perNestMin, Math.round(total / Math.max(1, nests.length)));
  for (const n of nests) {
    const fam = rng.weighted(famWeights);
    const count = rng.int(perNest - 1, perNest + 1);
    for (let k = 0; k < count; k++) {
      let type = rng.pick(FAMILY_TYPES[fam]);
      if (type === 'turret' && k > 0) type = 'drone';
      if (type === 'golem' && k > 0 && rng.chance(En.golemDemoteChance)) type = 'drone';
      const ox = rng.int(-En.nestJitter, En.nestJitter);
      const oy = rng.int(-En.nestJitter, En.nestJitter);
      const x = n[0] + ox;
      const y = n[1] + oy;
      if (!inb(x, y) || isSolid(grid[idx(x, y)])) continue;
      if (type === 'swarm') {
        for (let s = 0; s < ENEMIES.swarm.group; s++) enemies.push({ id: 'e' + eid++, type, x: x + rng.float(-0.4, 0.4), y: y + rng.float(-0.4, 0.4), nest: true });
      } else enemies.push({ id: 'e' + eid++, type, x, y, nest: true });
    }
  }
  for (const v of rooms.vaults) {
    const [dx, dy] = v.door;
    const fam = rng.weighted(famWeights);
    for (let k = 0; k < En.vaultGuards; k++) {
      const x = dx + v.side[0] * En.vaultGuardOffset + rng.int(-1, 1);
      const y = dy + v.side[1] * En.vaultGuardOffset + rng.int(-1, 1);
      if (inb(x, y) && !isSolid(grid[idx(x, y)])) enemies.push({ id: 'e' + eid++, type: rng.pick(FAMILY_TYPES[fam]).replace('turret', 'drone'), x, y });
    }
  }
  if (rooms.boss) {
    enemies.push({ id: 'boss', type: biome.boss, x: rooms.boss.cx, y: rooms.boss.cy, boss: true });
  }

  // 8. Lore pages
  const lore = [];
  const L = G.lore;
  for (let i = 0; i < L.count; i++) {
    const c = pickFloor((c) => notReserved(c) && farFrom(spawns, L.minSpawn)(c) && farFrom(containerCells, L.minContainer)(c) && farFrom(propCells, L.minProp)(c), 200);
    if (c) lore.push({ id: 'lore' + i, x: c[0], y: c[1] });
  }

  let miasmaOrigin = floorCells[0];
  let bestD = -1;
  const avg = spawns.reduce((a, s) => [a[0] + s[0] / spawns.length, a[1] + s[1] / spawns.length], [0, 0]);
  for (let i = 0; i < G.miasma.samples; i++) {
    const c = rng.pick(floorCells);
    const d = dist2(c, avg);
    if (d > bestD) {
      bestD = d;
      miasmaOrigin = c;
    }
  }

  // Best-effort quest objects on reachable floor (caves has no room stamps).
  const reachSeen = (() => {
    const seen = new Uint8Array(W * H);
    const [sx, sy] = spawns[0];
    const stack = [[sx, sy]];
    seen[idx(sx, sy)] = 1;
    while (stack.length) {
      const [cx, cy] = stack.pop();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx; const ny = cy + dy;
        if (!inb(nx, ny) || seen[idx(nx, ny)]) continue;
        if (isSolid(grid[idx(nx, ny)])) continue;
        seen[idx(nx, ny)] = 1;
        stack.push([nx, ny]);
      }
    }
    return seen;
  })();
  const walkOk = (x, y) => inb(x, y) && !!reachSeen[idx(x, y)] && !isSolid(grid[idx(x, y)]);
  const pickWalkGlobal = (avoid) => {
    const c = pickFloor((c) => walkOk(c[0], c[1]) && !avoid.has(`${c[0]},${c[1]}`), 600);
    return c ? { x: c[0], y: c[1] } : null;
  };
  const quests = buildCaveQuests(legacyQuestBiomeId(biome.id) || biome.id, rng, {
    pickWalkInRoom: () => null,
    pickWalkGlobal,
    walkOk,
  });

  return {
    w: W, h: H, grid, spawns, rooms, extracts, generator, portalSpots, containers, props, enemies, lore,
    quests,
    miasmaOrigin: { x: miasmaOrigin[0], y: miasmaOrigin[1] }, seed,
    genWarning,
    genMode: 'caves',
  };
}
