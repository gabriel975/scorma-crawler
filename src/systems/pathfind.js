// @ts-check
// Grid A* with a node budget. Returns a list of [tx, ty] (excluding the start) or null.
class Heap {
  constructor() {
    this.a = [];
  }
  push(n) {
    const a = this.a;
    a.push(n);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p].f <= a[i].f) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }
  pop() {
    const a = this.a;
    const top = a[0];
    const last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && a[l].f < a[m].f) m = l;
        if (r < a.length && a[r].f < a[m].f) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top;
  }
  get size() {
    return this.a.length;
  }
}

let _pathBudget = 3;

export function resetPathBudget(maxCalls = 3) {
  _pathBudget = Math.max(0, maxCalls | 0);
}

export function canSpendPathBudget() {
  if (_pathBudget <= 0) return false;
  _pathBudget -= 1;
  return true;
}

export function findPath(w, h, passable, sx, sy, tx, ty, budget = 2500) {
  if (sx === tx && sy === ty) return [];
  if (!passable(tx, ty)) {
    // Snap the target to the nearest passable neighbor.
    let found = null;
    for (let r = 1; r <= 2 && !found; r++)
      for (let dy = -r; dy <= r && !found; dy++)
        for (let dx = -r; dx <= r && !found; dx++) if (passable(tx + dx, ty + dy)) found = [tx + dx, ty + dy];
    if (!found) return null;
    [tx, ty] = found;
  }
  const key = (x, y) => y * w + x;
  const open = new Heap();
  const came = new Map();
  const g = new Map();
  const start = key(sx, sy);
  const goal = key(tx, ty);
  g.set(start, 0);
  const hfn = (x, y) => {
    const dx = Math.abs(x - tx);
    const dy = Math.abs(y - ty);
    return Math.max(dx, dy) + 0.41 * Math.min(dx, dy);
  };
  open.push({ k: start, x: sx, y: sy, f: hfn(sx, sy) });
  const closed = new Set();
  let n = 0;
  while (open.size) {
    const cur = open.pop();
    if (cur.k === goal) {
      const path = [];
      let k = goal;
      while (k !== start) {
        path.push([k % w, Math.floor(k / w)]);
        k = came.get(k);
      }
      return path.reverse();
    }
    if (closed.has(cur.k)) continue;
    closed.add(cur.k);
    if (++n > budget) return null;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = cur.x + dx;
        const ny = cur.y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        if (!passable(nx, ny)) continue;
        // no corner cutting
        if (dx && dy && (!passable(cur.x + dx, cur.y) || !passable(cur.x, cur.y + dy))) continue;
        const nk = key(nx, ny);
        if (closed.has(nk)) continue;
        const ng = g.get(cur.k) + (dx && dy ? 1.41 : 1);
        if (ng < (g.get(nk) ?? Infinity)) {
          g.set(nk, ng);
          came.set(nk, cur.k);
          open.push({ k: nk, x: nx, y: ny, f: ng + hfn(nx, ny) });
        }
      }
  }
  return null;
}
