import { Rng } from '../systems/rng.js';
import { ENEMIES } from '../data/enemies.js';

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

export function generateLevel({ seed, biome, hasBoss, players = 1 }) {
  const rng = new Rng(seed);
  const W = biome.size;
  const H = biome.size;
  let grid = new Uint8Array(W * H);
  const idx = (x, y) => y * W + x;
  const inb = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  const get = (x, y) => (inb(x, y) ? grid[idx(x, y)] : T.WALL);

  // 1. Cellular automata caves
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const border = x < 3 || y < 3 || x >= W - 3 || y >= H - 3;
      grid[idx(x, y)] = border || rng.chance(biome.fill) ? T.WALL : T.FLOOR;
    }
  for (let it = 0; it < 5; it++) {
    const next = new Uint8Array(W * H);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        let n = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) n += get(x + dx, y + dy) === T.WALL ? 1 : 0;
        const border = x < 2 || y < 2 || x >= W - 2 || y >= H - 2;
        next[idx(x, y)] = border || n >= 5 || (it < 3 && n <= 1) ? T.WALL : T.FLOOR;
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
  function carveLine(x0, y0, x1, y1, r = 1) {
    let x = x0;
    let y = y0;
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let i = 0; i <= steps; i++) {
      const t = steps ? i / steps : 0;
      // wobble gives organic corridors
      const wob = Math.sin(i * 0.7 + seed) * 1.2;
      const cx = Math.round(x0 + (x1 - x0) * t + (Math.abs(x1 - x0) < Math.abs(y1 - y0) ? wob : 0));
      const cy = Math.round(y0 + (y1 - y0) * t + (Math.abs(x1 - x0) >= Math.abs(y1 - y0) ? wob : 0));
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++) {
          x = cx + dx;
          y = cy + dy;
          if (x > 1 && y > 1 && x < W - 2 && y < H - 2 && grid[idx(x, y)] === T.WALL) grid[idx(x, y)] = T.FLOOR;
        }
    }
  }
  let regs = regions();
  const main = regs[0];
  for (let i = 1; i < regs.length; i++) {
    const r = regs[i];
    if (r.length < 40) {
      for (const [x, y] of r) grid[idx(x, y)] = T.WALL;
      continue;
    }
    // connect nearest pair (sampled)
    let best = null;
    for (let k = 0; k < 60; k++) {
      const a = rng.pick(r);
      const b = rng.pick(main);
      const d = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
      if (!best || d < best.d) best = { a, b, d };
    }
    carveLine(best.a[0], best.a[1], best.b[0], best.b[1], 1);
  }
  regs = regions();
  for (let i = 1; i < regs.length; i++) for (const [x, y] of regs[i]) grid[idx(x, y)] = T.WALL;
  const floorCells = regs[0];

  const dist2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
  const farFrom = (pts, minD) => (c) => pts.every((p) => dist2(p, c) >= minD * minD);
  const openness = (x, y, r = 2) => {
    let n = 0;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (!isSolid(get(x + dx, y + dy))) n++;
    return n / ((2 * r + 1) ** 2);
  };
  const pickFloor = (pred, tries = 400) => {
    for (let i = 0; i < tries; i++) {
      const c = rng.pick(floorCells);
      if (!isSolid(grid[idx(c[0], c[1])]) && pred(c)) return c;
    }
    return null;
  };

  // 3. Entry zones along the edges, in different quadrants.
  const spawns = [];
  const edgeCells = floorCells.filter(([x, y]) => (x < 14 || y < 14 || x >= W - 14 || y >= H - 14) && openness(x, y, 2) > 0.8);
  rng.shuffle(edgeCells);
  for (const c of edgeCells) {
    if (spawns.length >= 4) break;
    if (spawns.every((s) => dist2(s, c) > 30 * 30)) spawns.push(c);
  }
  while (spawns.length < 4 && spawns.length) spawns.push(spawns[spawns.length - 1]);
  if (!spawns.length) spawns.push(rng.pick(floorCells));
  for (const [sx, sy] of spawns) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (inb(sx + dx, sy + dy)) grid[idx(sx + dx, sy + dy)] = T.PAD;

  // 4. Special rooms
  const reserved = []; // [x,y,w,h] boxes to keep clear
  const overlaps = (x, y, w, h) => reserved.some(([rx, ry, rw, rh]) => x < rx + rw + 2 && x + w + 2 > rx && y < ry + rh + 2 && y + h + 2 > ry);
  const rooms = { vaults: [], breach: [], boss: null };

  function stampRoom(w, h, kind, minSpawnDist) {
    for (let tries = 0; tries < 300; tries++) {
      const c = rng.pick(floorCells);
      const x = c[0] - Math.floor(w / 2);
      const y = c[1] - Math.floor(h / 2);
      if (x < 4 || y < 4 || x + w >= W - 4 || y + h >= H - 4) continue;
      if (!spawns.every((s) => dist2(s, c) >= minSpawnDist * minSpawnDist)) continue;
      if (overlaps(x, y, w, h)) continue;
      // Door side: choose side whose outside tile can reach floor within 6 tiles.
      const sides = rng.shuffle([
        { dx: 0, dy: -1, door: [x + Math.floor(w / 2), y] },
        { dx: 0, dy: 1, door: [x + Math.floor(w / 2), y + h - 1] },
        { dx: -1, dy: 0, door: [x, y + Math.floor(h / 2)] },
        { dx: 1, dy: 0, door: [x + w - 1, y + Math.floor(h / 2)] },
      ]);
      let chosen = null;
      for (const s of sides) {
        for (let d = 1; d <= 7; d++) {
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
      // stamp
      for (let yy = y; yy < y + h; yy++)
        for (let xx = x; xx < x + w; xx++) {
          const edge = yy === y || yy === y + h - 1 || xx === x || xx === x + w - 1;
          grid[idx(xx, yy)] = edge ? T.WALL : kind === 'vault' ? T.VAULT_FLOOR : T.FLOOR;
        }
      const [dxp, dyp] = chosen.door;
      grid[idx(dxp, dyp)] = kind === 'vault' ? T.VAULT_DOOR : T.CRACK;
      if (kind === 'breach') {
        // make the crack two tiles wide where possible
        const sx = chosen.dx === 0 ? dxp + 1 : dxp;
        const sy = chosen.dx === 0 ? dyp : dyp + 1;
        if (inb(sx, sy) && grid[idx(sx, sy)] === T.WALL && sx > x && sx < x + w - 1 + (chosen.dx === 0 ? 0 : 1) && sy > y - 1 && sy < y + h) grid[idx(sx, sy)] = T.CRACK;
      }
      // carve approach corridor
      for (let d = 1; d < chosen.reach; d++) {
        const ox = dxp + chosen.dx * d;
        const oy = dyp + chosen.dy * d;
        grid[idx(ox, oy)] = T.FLOOR;
        const px = ox + (chosen.dx === 0 ? 1 : 0);
        const py = oy + (chosen.dx === 0 ? 0 : 1);
        if (inb(px, py) && grid[idx(px, py)] === T.WALL) grid[idx(px, py)] = T.FLOOR;
      }
      reserved.push([x, y, w, h]);
      const room = { x, y, w, h, cx: x + w / 2, cy: y + h / 2, door: chosen.door, side: [chosen.dx, chosen.dy], kind };
      return room;
    }
    return null;
  }

  // boss arena
  if (hasBoss) {
    for (let tries = 0; tries < 300; tries++) {
      const c = rng.pick(floorCells);
      const r = 10;
      if (c[0] < r + 4 || c[1] < r + 4 || c[0] >= W - r - 4 || c[1] >= H - r - 4) continue;
      if (!spawns.every((s) => dist2(s, c) >= 34 * 34)) continue;
      if (overlaps(c[0] - r, c[1] - r, r * 2, r * 2)) continue;
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++) {
          const d = dx * dx + dy * dy;
          if (d <= r * r) grid[idx(c[0] + dx, c[1] + dy)] = d > (r - 1) * (r - 1) && rng.chance(0.4) ? T.WALL : T.FLOOR;
        }
      reserved.push([c[0] - r, c[1] - r, r * 2, r * 2]);
      rooms.boss = { cx: c[0], cy: c[1], r };
      break;
    }
  }
  const vaultCount = hasBoss ? 1 : rng.int(2, 3);
  for (let i = 0; i < vaultCount; i++) {
    const room = stampRoom(rng.int(7, 9), rng.int(6, 8), 'vault', 24);
    if (room) {
      room.id = 'vault' + i;
      rooms.vaults.push(room);
    }
  }
  const breachCount = rng.int(2, 3);
  for (let i = 0; i < breachCount; i++) {
    const room = stampRoom(rng.int(6, 8), rng.int(5, 7), 'breach', 18);
    if (room) {
      room.id = 'breach' + i;
      rooms.breach.push(room);
    }
  }
  // Collect crack tiles per breach room
  for (const room of rooms.breach) {
    room.cracks = [];
    for (let yy = room.y; yy < room.y + room.h; yy++) for (let xx = room.x; xx < room.x + room.w; xx++) if (grid[idx(xx, yy)] === T.CRACK) room.cracks.push([xx, yy]);
  }

  // Re-check connectivity: the stamping may have cut corridors. Reconnect.
  regs = regions();
  for (let i = 1; i < regs.length; i++) {
    const r = regs[i];
    const insideRoom = reserved.some(([rx, ry, rw, rh]) => r.every(([x, y]) => x >= rx && x < rx + rw && y >= ry && y < ry + rh));
    if (insideRoom) continue;
    if (r.length < 12) {
      for (const [x, y] of r) grid[idx(x, y)] = T.WALL;
      continue;
    }
    let best = null;
    for (let k = 0; k < 80; k++) {
      const a = rng.pick(r);
      const b = rng.pick(regs[0]);
      const d = dist2(a, b);
      if (!best || d < best.d) best = { a, b, d };
    }
    carveLine(best.a[0], best.a[1], best.b[0], best.b[1], 1);
  }

  // Water patches in the Roots biome; rubble patches elsewhere.
  const patchKind = biome.id === 'roots' ? T.WATER : T.RUBBLE;
  for (let i = 0; i < 8; i++) {
    const c = pickFloor(([x, y]) => grid[idx(x, y)] === T.FLOOR && openness(x, y, 2) > 0.9 && !reserved.some(([rx, ry, rw, rh]) => x >= rx - 1 && x < rx + rw + 1 && y >= ry - 1 && y < ry + rh + 1));
    if (!c) continue;
    const r = rng.int(2, 4);
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        const x = c[0] + dx;
        const y = c[1] + dy;
        if (dx * dx + dy * dy <= r * r && inb(x, y) && grid[idx(x, y)] === T.FLOOR && rng.chance(0.8)) grid[idx(x, y)] = patchKind;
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
  const place = (type, minSpawn, minOther, open = 0.85) => {
    const c = pickFloor((c) => notReserved(c) && openness(c[0], c[1], 2) >= open && farFrom(spawns, minSpawn)(c) && farFrom(taken, minOther)(c), 600)
      || pickFloor((c) => notReserved(c) && openness(c[0], c[1], 1) >= 0.7 && farFrom(taken, 8)(c), 600)
      || rng.pick(floorCells);
    taken.push(c);
    const e = { id: `${type}${extracts.length}`, type, x: c[0], y: c[1] };
    extracts.push(e);
    return e;
  };
  place('waypoint', 34, 30);
  place('waypoint', 34, 30);
  place('lift', 30, 24);
  const genCell = pickFloor((c) => notReserved(c) && openness(c[0], c[1], 1) > 0.8 && farFrom(taken, 18)(c), 600) || rng.pick(floorCells);
  taken.push(genCell);
  const generator = { x: genCell[0], y: genCell[1] };
  place('hatch', 22, 16, 0.7);
  const portalSpots = [];
  for (let i = 0; i < 14; i++) {
    const c = pickFloor((c) => notReserved(c) && openness(c[0], c[1], 1) > 0.85 && farFrom(taken, 10)(c), 200);
    if (c) portalSpots.push({ x: c[0], y: c[1] });
  }

  // 6. Containers and props
  const containers = [];
  let cid = 0;
  const addContainer = (x, y, kind, extra = {}) => containers.push({ id: 'c' + cid++, x, y, kind, ...extra });
  const containerCells = [];
  const containerCount = Math.round(22 + biome.size / 8);
  for (let i = 0; i < containerCount; i++) {
    const c = pickFloor((c) => notReserved(c) && farFrom(containerCells, 6)(c) && farFrom(taken, 4)(c) && openness(c[0], c[1], 1) < 0.95 && openness(c[0], c[1], 1) > 0.5, 300);
    if (!c) continue;
    containerCells.push(c);
    const roll = rng.next();
    addContainer(c[0], c[1], roll < 0.55 ? 'crate' : roll < 0.85 ? 'chest' : 'chest_locked');
  }
  for (const v of rooms.vaults) {
    const spots = [[v.x + 2, v.y + 2], [v.x + v.w - 3, v.y + 2], [v.x + Math.floor(v.w / 2), v.y + v.h - 3]];
    spots.forEach(([x, y]) => addContainer(x, y, 'chest', { vault: v.id, quality: 2 }));
  }
  for (const b of rooms.breach) {
    const spots = [[b.x + 2, b.y + 2], [b.x + b.w - 3, b.y + b.h - 3]];
    spots.forEach(([x, y]) => addContainer(x, y, rng.chance(0.5) ? 'chest' : 'crate', { breach: b.id, quality: 1 }));
  }

  const props = [];
  const propCells = [];
  const propCount = Math.round(biome.size * 0.9);
  for (let i = 0; i < propCount; i++) {
    const c = pickFloor((c) => notReserved(c) && farFrom(containerCells, 2)(c) && farFrom(propCells, 3)(c) && farFrom(taken, 4)(c) && openness(c[0], c[1], 1) < 0.9, 200);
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
  const nestCount = Math.round(biome.enemyCount / 3.2);
  const nests = [];
  const total = biome.enemyCount + (players - 1) * 8;
  for (let i = 0; i < nestCount; i++) {
    const c = pickFloor((c) => notReserved(c) && farFrom(spawns, 22)(c) && farFrom(nests, 10)(c) && openness(c[0], c[1], 2) > 0.6, 300);
    if (!c) continue;
    nests.push(c);
  }
  const perNest = Math.max(2, Math.round(total / Math.max(1, nests.length)));
  for (const n of nests) {
    const fam = rng.weighted(famWeights);
    const count = rng.int(perNest - 1, perNest + 1);
    for (let k = 0; k < count; k++) {
      let type = rng.pick(FAMILY_TYPES[fam]);
      if (type === 'turret' && k > 0) type = 'drone';
      if (type === 'golem' && k > 0 && rng.chance(0.6)) type = 'drone';
      const ox = rng.int(-2, 2);
      const oy = rng.int(-2, 2);
      const x = n[0] + ox;
      const y = n[1] + oy;
      if (!inb(x, y) || isSolid(grid[idx(x, y)])) continue;
      if (type === 'swarm') {
        for (let s = 0; s < ENEMIES.swarm.group; s++) enemies.push({ id: 'e' + eid++, type, x: x + rng.float(-0.4, 0.4), y: y + rng.float(-0.4, 0.4) });
      } else enemies.push({ id: 'e' + eid++, type, x, y });
    }
  }
  // Guards near vault doors and extraction points
  for (const v of rooms.vaults) {
    const [dx, dy] = v.door;
    const fam = rng.weighted(famWeights);
    for (let k = 0; k < 2; k++) {
      const x = dx + v.side[0] * 3 + rng.int(-1, 1);
      const y = dy + v.side[1] * 3 + rng.int(-1, 1);
      if (inb(x, y) && !isSolid(grid[idx(x, y)])) enemies.push({ id: 'e' + eid++, type: rng.pick(FAMILY_TYPES[fam]).replace('turret', 'drone'), x, y });
    }
  }
  if (rooms.boss) {
    enemies.push({ id: 'boss', type: biome.boss, x: rooms.boss.cx, y: rooms.boss.cy, boss: true });
  }

  // 8. Lore pages
  const lore = [];
  for (let i = 0; i < 3; i++) {
    const c = pickFloor((c) => notReserved(c) && farFrom(spawns, 12)(c) && farFrom(containerCells, 2)(c) && farFrom(propCells, 1)(c), 200);
    if (c) lore.push({ id: 'lore' + i, x: c[0], y: c[1] });
  }

  // Miasma origin: the point farthest from the average spawn.
  let miasmaOrigin = floorCells[0];
  let bestD = -1;
  const avg = spawns.reduce((a, s) => [a[0] + s[0] / spawns.length, a[1] + s[1] / spawns.length], [0, 0]);
  for (let i = 0; i < 200; i++) {
    const c = rng.pick(floorCells);
    const d = dist2(c, avg);
    if (d > bestD) {
      bestD = d;
      miasmaOrigin = c;
    }
  }

  return { w: W, h: H, grid, spawns, rooms, extracts, generator, portalSpots, containers, props, enemies, lore, miasmaOrigin: { x: miasmaOrigin[0], y: miasmaOrigin[1] }, seed };
}
