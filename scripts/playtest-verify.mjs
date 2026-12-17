/**
 * Verify playtest bugfixes across 50 seeds × 3 biomes (+ caves smoke).
 * Run: node scripts/playtest-verify.mjs
 */
globalThis.location = { search: '' };

const { generateLevel } = await import('../src/gen/cave.js');
const { BIOMES } = await import('../src/data/biomes.js');
const { resolveGen } = await import('../src/data/genParams.js');
const { T } = await import('../src/gen/cave.js');

const SEEDS = 50;
const biomes = ['mines', 'roots', 'tombs'];

function floodReachable(lvl, sx, sy) {
  const { w: W, h: H, grid } = lvl;
  const idx = (x, y) => y * W + x;
  const blocks = (t) => t === T.WALL || t === T.VAULT_DOOR; // CRACK passable
  const seen = new Uint8Array(W * H);
  const stack = [[sx, sy]];
  seen[idx(sx, sy)] = 1;
  while (stack.length) {
    const [cx, cy] = stack.pop();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx; const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H || seen[idx(nx, ny)]) continue;
      if (blocks(grid[idx(nx, ny)])) continue;
      seen[idx(nx, ny)] = 1;
      stack.push([nx, ny]);
    }
  }
  return seen;
}

function roomAt(lvl, x, y) {
  return (lvl.placedRooms || []).find((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
}

function checkSeed(biomeId, seed, genOverrides = null) {
  const biome = BIOMES[biomeId];
  const lvl = generateLevel({
    seed, biome, hasBoss: false, players: 1,
    genOverrides: genOverrides || resolveGen({}),
  });
  const issues = [];
  const spawn = lvl.spawns[0];
  const seen = floodReachable(lvl, spawn[0], spawn[1]);
  const reach = (x, y) => !!seen[y * lvl.w + x];

  // Reachability of extracts
  for (const e of lvl.extracts || []) {
    if (!reach(e.x, e.y)) issues.push(`extract ${e.type} unreachable`);
  }

  // Hatch placement
  const hatch = (lvl.extracts || []).find((e) => e.type === 'hatch');
  if (hatch) {
    const host = roomAt(lvl, hatch.x, hatch.y);
    const bad = ['spawn', 'waypoint', 'foreman_office', 'heart_tree', 'reliquary'];
    if (host && bad.includes(host.type || host.roomType)) {
      issues.push(`hatch in ${host.type || host.roomType}`);
    }
  } else issues.push('no hatch');

  // Stacked containers
  const seenC = new Set();
  for (const c of lvl.containers || []) {
    const k = `${c.x},${c.y}`;
    if (seenC.has(k)) issues.push(`stacked container @${k}`);
    seenC.add(k);
  }

  // Vault / ammo_depot weapon ban
  for (const c of lvl.containers || []) {
    const host = roomAt(lvl, c.x, c.y);
    const rt = host?.type || host?.roomType;
    if (c.kind === 'weapon' && (rt === 'vault' || rt === 'ammo_depot')) {
      issues.push(`weapon in ${rt}`);
    }
  }

  // Counts
  const ammo = (lvl.containers || []).filter((c) => c.kind === 'ammo').length;
  const weapons = (lvl.containers || []).filter((c) => c.kind === 'weapon').length;
  const normals = (lvl.placedRooms || []).filter((r) => (r.type || r.roomType) === 'normal').length;

  // Roots pods
  let pods = 0;
  if (biomeId === 'roots') {
    pods = lvl.quests?.pods?.length || 0;
    if (pods < 3) issues.push(`pods=${pods}<3`);
  }

  // Reliquary all doors jammed
  if (biomeId === 'tombs') {
    const reliq = (lvl.placedRooms || []).find((r) => (r.type || r.roomType) === 'reliquary');
    const breach = (lvl.rooms?.breach || []).find((b) => b.reliquary);
    if (reliq && breach) {
      // Count CRACK tiles on perimeter that match door cells — use cracks array
      if (!breach.cracks || breach.cracks.length < 1) issues.push('reliquary no jammed doors');
    }
  }

  return {
    issues,
    ammo,
    weapons,
    normals,
    pods,
    rooms: (lvl.placedRooms || []).length,
    hatchOk: !issues.some((i) => i.startsWith('hatch')),
    stacked: issues.filter((i) => i.startsWith('stacked')).length,
  };
}

const summary = {};
for (const biomeId of biomes) {
  let reachFail = 0;
  let hatchBad = 0;
  let stacked = 0;
  let lowAmmo = 0;
  let ammoSum = 0;
  let weaponSum = 0;
  let lowNormals = 0;
  let lowPods = 0;
  let podsSum = 0;
  const issueSamples = [];
  for (let s = 1; s <= SEEDS; s++) {
    const r = checkSeed(biomeId, s);
    ammoSum += r.ammo;
    weaponSum += r.weapons;
    podsSum += r.pods;
    if (r.issues.some((i) => i.includes('unreachable'))) reachFail++;
    if (!r.hatchOk) hatchBad++;
    stacked += r.stacked;
    if (r.ammo < 2) lowAmmo++;
    if (r.normals < 6) lowNormals++;
    if (biomeId === 'roots' && r.pods < 3) lowPods++;
    if (r.issues.length && issueSamples.length < 5) issueSamples.push({ seed: s, issues: r.issues });
  }
  summary[biomeId] = {
    reachFail, hatchBad, stacked, lowAmmo, lowNormals, lowPods,
    avgAmmo: +(ammoSum / SEEDS).toFixed(2),
    avgWeapons: +(weaponSum / SEEDS).toFixed(2),
    avgPods: biomeId === 'roots' ? +(podsSum / SEEDS).toFixed(2) : undefined,
    issueSamples,
  };
}

// Caves smoke
const caveIssues = [];
for (const biomeId of biomes) {
  try {
    const lvl = generateLevel({
      seed: 42, biome: BIOMES[biomeId], hasBoss: false, players: 1,
      genOverrides: resolveGen({ mode: 'caves' }),
    });
    if (!lvl.extracts?.some((e) => e.type === 'waypoint')) caveIssues.push(`${biomeId}: no waypoint`);
    if (!lvl.extracts?.some((e) => e.type === 'hatch')) caveIssues.push(`${biomeId}: no hatch`);
    if (lvl.extracts?.some((e) => e.type === 'lift')) caveIssues.push(`${biomeId}: still has lift`);
  } catch (e) {
    caveIssues.push(`${biomeId}: CRASH ${e.message}`);
  }
}

// Reliquary bypass check: from outside, can we enter without forcing CRACK?
let reliqBypass = 0;
for (let s = 1; s <= SEEDS; s++) {
  const biome = BIOMES.tombs;
  const lvl = generateLevel({ seed: s, biome, hasBoss: false, players: 1, genOverrides: resolveGen({}) });
  const reliq = (lvl.placedRooms || []).find((r) => (r.type || r.roomType) === 'reliquary');
  if (!reliq) continue;
  // Flood treating CRACK as blocking
  const { w: W, h: H, grid } = lvl;
  const idx = (x, y) => y * W + x;
  const blocksHard = (t) => t === T.WALL || t === T.VAULT_DOOR || t === T.CRACK;
  const seen = new Uint8Array(W * H);
  const [sx, sy] = lvl.spawns[0];
  const stack = [[sx, sy]];
  seen[idx(sx, sy)] = 1;
  while (stack.length) {
    const [cx, cy] = stack.pop();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx; const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H || seen[idx(nx, ny)]) continue;
      if (blocksHard(grid[idx(nx, ny)])) continue;
      seen[idx(nx, ny)] = 1;
      stack.push([nx, ny]);
    }
  }
  const innerX = reliq.x + Math.floor(reliq.w / 2);
  const innerY = reliq.y + Math.floor(reliq.h / 2);
  if (seen[idx(innerX, innerY)]) reliqBypass++;
}

// Room count extremes
const extreme = {};
for (const count of [16, 30]) {
  let fail = 0;
  let openPatches = 0;
  for (let s = 1; s <= 20; s++) {
    const lvl = generateLevel({
      seed: s, biome: BIOMES.roots, hasBoss: false, players: 1,
      genOverrides: resolveGen({ roomMode: { roomCount: count } }),
    });
    const hatch = lvl.extracts?.find((e) => e.type === 'hatch');
    const spawn = lvl.spawns[0];
    const seen = floodReachable(lvl, spawn[0], spawn[1]);
    if (hatch && !seen[hatch.y * lvl.w + hatch.x]) fail++;
    // Rough open-floor metric: largest contiguous non-roomMask floor — approximate via floor/wall ratio
    let floor = 0;
    for (let i = 0; i < lvl.grid.length; i++) if (lvl.grid[i] === T.FLOOR || lvl.grid[i] === T.RUBBLE || lvl.grid[i] === T.PAD) floor++;
    const ratio = floor / lvl.grid.length;
    if (ratio > 0.45) openPatches++;
  }
  extreme[count] = { hatchUnreachable: fail, openHeavy: openPatches };
}

console.log(JSON.stringify({ summary, caveIssues, reliqBypass, extreme }, null, 2));
