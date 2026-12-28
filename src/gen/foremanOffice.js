// @ts-check
/**
 * Foreman Office indicator lights sit on a continuous solid wall, never in a doorway.
 */

const TILE = 16;

/**
 * @param {{ x: number, y: number, w: number, h: number }} office
 * @param {Uint8Array|number[]} grid
 * @param {number} W
 * @param {Array<{ x: number, y: number }>} desks
 * @returns {Array<{ wx: number, wy: number, tx: number, ty: number }>}
 */
export function foremanLightLayout(office, grid, W, desks) {
  const solidWall = (x, y) => {
    if (x < office.x || y < office.y || x >= office.x + office.w || y >= office.y + office.h) return false;
    return grid[y * W + x] === 1;
  };
  const deskX = desks.length ? desks.reduce((s, p) => s + p.x, 0) / desks.length : office.x + office.w / 2;
  const deskY = desks.length ? desks.reduce((s, p) => s + p.y, 0) / desks.length : office.y + office.h / 2;
  const sides = [
    { horizontal: true, fixed: office.y, from: office.x, to: office.x + office.w, inwardX: 0, inwardY: 1 },
    { horizontal: true, fixed: office.y + office.h - 1, from: office.x, to: office.x + office.w, inwardX: 0, inwardY: -1 },
    { horizontal: false, fixed: office.x, from: office.y, to: office.y + office.h, inwardX: 1, inwardY: 0 },
    { horizontal: false, fixed: office.x + office.w - 1, from: office.y, to: office.y + office.h, inwardX: -1, inwardY: 0 },
  ];
  const runs = [];
  for (const side of sides) {
    let run = [];
    for (let i = side.from; i <= side.to; i++) {
      const x = side.horizontal ? i : side.fixed;
      const y = side.horizontal ? side.fixed : i;
      if (i < side.to && solidWall(x, y)) run.push({ x, y });
      else {
        if (run.length >= 3) runs.push({ side, tiles: run });
        run = [];
      }
    }
  }
  runs.sort((a, b) => {
    const mid = (run) => run.tiles[Math.floor(run.tiles.length / 2)];
    const da = Math.hypot(mid(a).x - deskX, mid(a).y - deskY);
    const db = Math.hypot(mid(b).x - deskX, mid(b).y - deskY);
    return da - db || b.tiles.length - a.tiles.length;
  });
  const chosen = runs[0];
  if (!chosen) return [];
  const start = Math.max(0, Math.floor((chosen.tiles.length - 3) / 2));
  return chosen.tiles.slice(start, start + 3).map((tile) => ({
    tx: tile.x,
    ty: tile.y,
    wx: tile.x * TILE + 8 + chosen.side.inwardX * 4,
    wy: tile.y * TILE + 8 + chosen.side.inwardY * 4,
  }));
}
