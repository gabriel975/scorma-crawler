// @ts-check
// Small seeded PRNG (mulberry32). Raids are generated from a shared seed so every peer in a
// multiplayer room builds the identical cave, props and loot without transferring the map.
export class Rng {
  constructor(seed) {
    this.s = (seed >>> 0) || 0x9e3779b9;
  }

  next() {
    let t = (this.s += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  float(min = 0, max = 1) {
    return min + (max - min) * this.next();
  }

  int(min, max) {
    return Math.floor(this.float(min, max + 1));
  }

  chance(p) {
    return this.next() < p;
  }

  pick(arr) {
    return arr[Math.floor(this.next() * arr.length)];
  }

  weighted(entries) {
    // entries: [{ w, v }] or object { key: weight }
    const list = Array.isArray(entries) ? entries : Object.entries(entries).map(([v, w]) => ({ v, w }));
    let total = 0;
    for (const e of list) total += e.w;
    let r = this.next() * total;
    for (const e of list) {
      r -= e.w;
      if (r <= 0) return e.v;
    }
    return list[list.length - 1].v;
  }

  shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  fork() {
    return new Rng(Math.floor(this.next() * 0xffffffff));
  }
}

export function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function randomSeed() {
  return Math.floor(Math.random() * 0xffffffff) >>> 0;
}

let uidCounter = 0;
export function uid() {
  uidCounter++;
  return Date.now().toString(36) + '-' + uidCounter.toString(36) + '-' + Math.floor(Math.random() * 1e6).toString(36);
}
