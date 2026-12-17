import { generateLevel } from '../src/gen/cave.js';
import { BIOMES } from '../src/data/biomes.js';

const T = { FLOOR: 0, WALL: 1, WATER: 2, CRACK: 3, VAULT_DOOR: 4, VAULT_FLOOR: 5, RUBBLE: 6, PAD: 7 };
const blocksReach = (t) => t === T.WALL || t === T.VAULT_DOOR;

function flood(level, sx, sy) {
  const { w, h, grid } = level;
  const seen = new Uint8Array(w * h);
  const stack = [[sx, sy]];
  seen[sy * w + sx] = 1;
  while (stack.length) {
    const [cx, cy] = stack.pop();
    for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const i = ny * w + nx;
      if (seen[i] || blocksReach(grid[i])) continue;
      seen[i] = 1;
      stack.push([nx, ny]);
    }
  }
  return seen;
}

const results = {};
for (const biome of Object.values(BIOMES)) {
  let failReach = 0, failExtract = 0, failQuest = 0, openish = 0;
  let edgeSpawn = 0, hasWaypointRoom = 0;
  const samples = [];
  for (let seed = 1; seed <= 50; seed++) {
    const level = generateLevel({ seed, biome, hasBoss: false, players: 1 });
    const sp = level.spawns[0];
    const band = 8;
    if (sp[0] < band || sp[1] < band || sp[0] >= level.w - band || sp[1] >= level.h - band) edgeSpawn++;
    if ((level.placedRooms || []).some(r => r.type === 'waypoint')) hasWaypointRoom++;
    const seen = flood(level, sp[0], sp[1]);
    const must = [
      ...level.extracts.map(e => [e.x, e.y]),
      ...(level.quests?.switches || []).map(s => [s.x, s.y]),
      ...(level.quests?.seals || []).map(s => [s.x, s.y]),
      level.quests?.rewardSpot ? [level.quests.rewardSpot.x, level.quests.rewardSpot.y] : null,
      level.quests?.heartTree ? [level.quests.heartTree.x, level.quests.heartTree.y] : null,
      level.quests?.plaque ? [level.quests.plaque.x, level.quests.plaque.y] : null,
      level.quests?.reliquaryInner ? [level.quests.reliquaryInner.x, level.quests.reliquaryInner.y] : null,
    ].filter(Boolean);
    let bad = false;
    for (const [x, y] of must) {
      if (!seen[y * level.w + x]) { bad = true; break; }
    }
    if (bad) failReach++;
    if (!level.extracts.find(e => e.type === 'waypoint') || !level.extracts.find(e => e.type === 'hatch')) failExtract++;
    if (!level.quests) failQuest++;
    const floors = [...level.grid].filter(t => t === 0 || t === 7 || t === 5 || t === 6).length;
    const open = floors / (level.w * level.h);
    if (open > 0.45) openish++;
    if (seed <= 3 || bad) samples.push({
      seed, rooms: level.placedRooms?.length, open: +open.toFixed(3),
      quest: level.quests?.id, extracts: level.extracts.map(e => e.type),
      spawn: sp, reachFail: bad,
      kinds: Object.fromEntries(
        Object.entries((level.containers || []).reduce((a, c) => ((a[c.kind] = (a[c.kind] || 0) + 1), a), {}))
      ),
      fakeProps: (level.props || []).filter(p => ['crate','urn','sarcophagus','minecart'].includes(p.kind)).length,
    });
  }
  results[biome.id] = { failReach, failExtract, failQuest, openish, edgeSpawn, hasWaypointRoom, samples };
}
console.log(JSON.stringify(results, null, 2));
