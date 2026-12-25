/**
 * Retest placement fixes. Run: node scripts/retest-placement.mjs
 */
globalThis.location = { search: '' };

const { generateLevel, T } = await import('../src/gen/cave.js');
const { BIOMES } = await import('../src/data/biomes.js');
const { resolveGen } = await import('../src/data/genParams.js');
const sprites = await import('../src/gen/sprites.js');

const SEEDS = 300;
const ROOM_COUNTS = [16, 20, 30];
const BIOME_IDS = ['foundry', 'conservatory', 'catacombs'];
const blocksReach = (t) => t === T.WALL || t === T.VAULT_DOOR;
const isFloor = (t) => t === T.FLOOR || t === T.RUBBLE || t === T.PAD || t === T.WATER || t === T.VAULT_FLOOR;

function flood(lvl, sx, sy, blockCells = null) {
  const { w: W, h: H, grid } = lvl;
  const idx = (x, y) => y * W + x;
  const seen = new Uint8Array(W * H);
  const stack = [[sx, sy]];
  seen[idx(sx, sy)] = 1;
  while (stack.length) {
    const [cx, cy] = stack.pop();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx; const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H || seen[idx(nx, ny)]) continue;
      if (blockCells?.has(`${nx},${ny}`)) continue;
      if (blocksReach(grid[idx(nx, ny)])) continue;
      seen[idx(nx, ny)] = 1;
      stack.push([nx, ny]);
    }
  }
  return seen;
}

function roomReachable(lvl, seen, p) {
  for (let y = p.y; y < p.y + p.h; y++) {
    for (let x = p.x; x < p.x + p.w; x++) {
      if (isFloor(lvl.grid[y * lvl.w + x]) && seen[y * lvl.w + x]) return true;
    }
  }
  return false;
}

function questPts(q) {
  if (!q) return [];
  const out = [];
  for (const s of q.switches || []) out.push([s.x, s.y]);
  for (const s of q.seals || []) out.push([s.x, s.y]);
  for (const p of q.pods || []) out.push([p.x, p.y]);
  if (q.rewardSpot) out.push([q.rewardSpot.x, q.rewardSpot.y]);
  if (q.heartTree) out.push([q.heartTree.x, q.heartTree.y]);
  if (q.plaque) out.push([q.plaque.x, q.plaque.y]);
  return out;
}

const report = {
  pods: {},
  containers: Object.fromEntries(BIOME_IDS.map((b) => [b, { blockedRoutes: 0, samples: [] }])),
  questFloor: Object.fromEntries(BIOME_IDS.map((b) => [b, { bad: 0, samples: [] }])),
  caves: {},
};
const t0 = Date.now();

for (const rc of ROOM_COUNTS) {
  let wallPods = 0; let fewReachable = 0; let totalPods = 0;
  const sampleBad = [];
  process.stderr.write(`roots roomCount=${rc}…\n`);
  for (let seed = 1; seed <= SEEDS; seed++) {
    const lvl = generateLevel({
      seed, biome: BIOMES.roots, hasBoss: false, players: 1,
      genOverrides: resolveGen({ roomMode: { roomCount: rc } }),
    });
    const [sx, sy] = lvl.spawns[0];
    const seen = flood(lvl, sx, sy);
    const pods = lvl.quests?.pods || [];
    totalPods += pods.length;
    let reachable = 0;
    for (const p of pods) {
      const t = lvl.grid[p.y * lvl.w + p.x];
      if (!isFloor(t)) {
        wallPods++;
        if (sampleBad.length < 6) sampleBad.push({ seed, reason: 'wall', p, t });
      } else if (seen[p.y * lvl.w + p.x]) reachable++;
      else if (sampleBad.length < 6) sampleBad.push({ seed, reason: 'unreachable', p });
    }
    if (reachable < 3) {
      fewReachable++;
      if (sampleBad.length < 8) sampleBad.push({ seed, reason: `reachable=${reachable}`, n: pods.length });
    }
    if (rc === 20) {
      checkQuestFloor(lvl, 'conservatory', seen);
      checkContainers(lvl, 'conservatory');
    }
  }
  report.pods[rc] = { seeds: SEEDS, totalPods, wallPods, fewReachable, sampleBad };
}

function checkQuestFloor(lvl, biomeId, seen) {
  for (const [x, y] of questPts(lvl.quests)) {
    const t = lvl.grid[y * lvl.w + x];
    if (!isFloor(t) || !seen[y * lvl.w + x]) {
      report.questFloor[biomeId].bad++;
      if (report.questFloor[biomeId].samples.length < 5) {
        report.questFloor[biomeId].samples.push({ seed: lvl.seed, x, y, t, reach: !!seen[y * lvl.w + x] });
      }
    }
  }
}

function checkContainers(lvl, biomeId) {
  const sealed = new Set(
    (lvl.containers || [])
      .filter((c) => c.reliquaryInner || c.vineLocked || c.reliquaryMain)
      .map((c) => `${c.x},${c.y}`),
  );
  const block = new Set((lvl.containers || []).map((c) => `${c.x},${c.y}`));
  const [sx, sy] = lvl.spawns[0];
  const seenFree = flood(lvl, sx, sy, null);
  const seen = flood(lvl, sx, sy, block);
  const must = [
    ...(lvl.extracts || []).map((e) => [e.x, e.y, 'extract']),
    ...questPts(lvl.quests).map(([x, y]) => [x, y, 'quest']),
  ];
  for (const [x, y] of must) {
    if (sealed.has(`${x},${y}`)) continue;
    if (seenFree[y * lvl.w + x] && !seen[y * lvl.w + x]) {
      report.containers[biomeId].blockedRoutes++;
      if (report.containers[biomeId].samples.length < 6) {
        report.containers[biomeId].samples.push({ seed: lvl.seed, x, y });
      }
      return;
    }
  }
  for (const p of (lvl.placedRooms || []).filter((r) => (
    ['foreman_office', 'heart_tree', 'reliquary', 'waypoint', 'hatch', 'spawn'].includes(r.type || r.roomType)
  ))) {
    if (roomReachable(lvl, seenFree, p) && !roomReachable(lvl, seen, p)) {
      report.containers[biomeId].blockedRoutes++;
      if (report.containers[biomeId].samples.length < 6) {
        report.containers[biomeId].samples.push({ seed: lvl.seed, room: p.type || p.roomType });
      }
      return;
    }
  }
  for (const e of lvl.extracts || []) {
    if ((lvl.containers || []).some((c) => c.x === e.x && c.y === e.y)) {
      report.containers[biomeId].blockedRoutes++;
      if (report.containers[biomeId].samples.length < 6) {
        report.containers[biomeId].samples.push({ seed: lvl.seed, contOn: e.type });
      }
      return;
    }
  }
}

for (const biomeId of ['foundry', 'catacombs']) {
  process.stderr.write(`${biomeId}…\n`);
  for (let seed = 1; seed <= SEEDS; seed++) {
    const lvl = generateLevel({
      seed, biome: BIOMES[biomeId], hasBoss: false, players: 1,
      genOverrides: resolveGen({}),
    });
    const [sx, sy] = lvl.spawns[0];
    checkQuestFloor(lvl, biomeId, flood(lvl, sx, sy));
    checkContainers(lvl, biomeId);
  }
}

for (const biomeId of BIOME_IDS) {
  let missing = 0; let incomplete = 0;
  const samples = [];
  for (let seed = 1; seed <= 50; seed++) {
    const lvl = generateLevel({
      seed, biome: BIOMES[biomeId], hasBoss: false, players: 1,
      genOverrides: resolveGen({ mode: 'caves' }),
    });
    if (!lvl.quests) { missing++; continue; }
    const q = lvl.quests;
    let ok = true;
    if ((biomeId === 'mines' || biomeId === 'foundry') && (q.switches?.length || 0) < 3) ok = false;
    if ((biomeId === 'roots' || biomeId === 'conservatory') && ((q.pods?.length || 0) < 3 || !q.heartTree)) ok = false;
    if ((biomeId === 'tombs' || biomeId === 'catacombs') && ((q.seals?.length || 0) < 3 || !q.plaque)) ok = false;
    if (!ok) {
      incomplete++;
      if (samples.length < 3) samples.push({ seed, pods: q.pods?.length, switches: q.switches?.length, seals: q.seals?.length });
    }
  }
  report.caves[biomeId] = { missing, incomplete, samples };
}

report.meta = {
  ms: Date.now() - t0,
  rootsPodDeco: (BIOMES.roots.propSet || []).includes('pod'),
  hasORE_ELEVATOR: !!sprites.ORE_ELEVATOR,
  oreDiffersWaypoint: JSON.stringify(sprites.ORE_ELEVATOR) !== JSON.stringify(sprites.WAYPOINT),
};

console.log(JSON.stringify(report, null, 2));
const fail =
  Object.values(report.pods).some((p) => p.wallPods > 0 || p.fewReachable > 0)
  || Object.values(report.questFloor).some((q) => q.bad > 0)
  || Object.values(report.containers).some((c) => c.blockedRoutes > 0)
  || Object.values(report.caves).some((c) => c.missing > 0 || c.incomplete > 0)
  || report.meta.rootsPodDeco
  || !report.meta.hasORE_ELEVATOR
  || !report.meta.oreDiffersWaypoint;
process.stderr.write(fail ? 'FAIL\n' : 'PASS\n');
process.exit(fail ? 1 : 0);
