import { T } from './cave.js';

/** Small rectangular arena for the Training Ground. Mines palette via biome. */
export function generateTrainingLevel({ seed = 1, players = 1 } = {}) {
  const W = 36;
  const H = 28;
  const grid = new Uint8Array(W * H);
  const idx = (x, y) => y * W + x;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const border = x === 0 || y === 0 || x === W - 1 || y === H - 1;
      grid[idx(x, y)] = border ? T.WALL : T.FLOOR;
    }
  // Interior cover blocks
  for (const [cx, cy] of [[12, 10], [23, 10], [12, 18], [23, 18], [18, 14]]) {
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const x = cx + dx;
        const y = cy + dy;
        if (x > 0 && y > 0 && x < W - 1 && y < H - 1) grid[idx(x, y)] = T.WALL;
      }
  }

  const midX = Math.floor(W / 2);
  const midY = Math.floor(H / 2);
  // Flat [x,y] list — RaidScene.spawnFor indexes by team into this array.
  const spawns = [];
  for (let t = 0; t < Math.max(4, players); t++) {
    const ox = (t % 2 === 0 ? -1 : 1) * (4 + Math.floor(t / 2) * 2);
    const oy = (t < 2 ? 1 : -1) * 6;
    spawns.push([midX + ox, midY + oy]);
  }

  const dummySpots = [
    [midX - 8, midY - 4],
    [midX + 8, midY - 4],
    [midX - 8, midY + 4],
    [midX + 8, midY + 4],
    [midX, midY - 7],
    [midX, midY + 7],
  ];
  const enemies = dummySpots.map(([x, y], i) => ({
    type: 'target_dummy', x, y, id: `dummy_${i}`,
  }));

  return {
    w: W,
    h: H,
    grid,
    spawns,
    rooms: { special: [] },
    extracts: [],
    generator: null,
    portalSpots: [],
    containers: [],
    props: [
      { kind: 'barrel', x: 6, y: 6 },
      { kind: 'barrel', x: W - 7, y: 6 },
      { kind: 'lamp_post', x: midX, y: 3 },
      { kind: 'lamp_post', x: midX, y: H - 4 },
    ],
    enemies,
    lore: [],
    quests: [],
    placedRooms: [],
    miasmaOrigin: { x: 1, y: 1 },
    seed,
    genMode: 'training',
  };
}
