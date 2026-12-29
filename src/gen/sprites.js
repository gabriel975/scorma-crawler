// Original pixel art for Scorma Crawler, authored as character maps (see palette.js).
// Rows shorter than the widest row are padded with transparency when baked.

// ---------- Player (16x16): down / up / side(left). Right is flipped. ----------
export const PLAYER = {
  down: [
    '................',
    '.....000000.....',
    '....0aaaaaa0....',
    '...0aaaaaaaa0...',
    '...0aa6666aa0...',
    '...06666666a0...',
    '...0660660660...',
    '...0666666660...',
    '....06677660....',
    '...00dddddd00...',
    '..0c0dddddd0c0..',
    '..0c0dd00dd0c0..',
    '..06.0dddd0.60..',
    '.....0d00d0.....',
    '.....0a00a0.....',
    '.....00..00.....',
  ],
  up: [
    '................',
    '.....000000.....',
    '....0aaaaaa0....',
    '...0aaaaaaaa0...',
    '...0aaaaaaaa0...',
    '...0aaaaaaaa0...',
    '...0aaaaaaaa0...',
    '....0aaaaaa0....',
    '....00666600....',
    '...0ddcccccd0...',
    '..0d0ccccccc0d0.',
    '..0d0ccrrccc0d0.',
    '..06.0ccccc0.60.',
    '.....0d00d0.....',
    '.....0a00a0.....',
    '.....00..00.....',
  ],
  side: [
    '................',
    '.....000000.....',
    '....0aaaaaa0....',
    '...0aaaaaaaa0...',
    '...0aaaaaaaa0...',
    '...06666aaaa0...',
    '...0606666aa0...',
    '...0666666a0....',
    '....06676600....',
    '....0ddddd0c0...',
    '...0dddddd0cc0..',
    '...06ddddd0cc0..',
    '...00dddd00c0...',
    '.....0d0d0......',
    '.....0a0a0......',
    '.....00.00......',
  ],
};

// Downed player (lying) 16x16
export const PLAYER_DOWNED = [
  '................',
  '................',
  '................',
  '................',
  '................',
  '..000000000000..',
  '.0aaaa0dddddd00.',
  '0aaaaa06ddddddc0',
  '0a66aa06ddddddc0',
  '.0666a0dddddd00.',
  '..000000d00d00..',
  '........0a00a0..',
  '........00..00..',
  '................',
  '................',
  '................',
];

// ---------- Enemies ----------
export const ZOMBIE = [
  '................',
  '.....000000.....',
  '....0gggggg0....',
  '...0gghhhhgg0...',
  '...0g0hhh0hg0...',
  '...0ghhhhhhg0...',
  '...0ghh00hhg0...',
  '....0hhhhhh0....',
  '...008888800....',
  '..0h0888888000..',
  '..0h0808880.h0..',
  '..0h0888880.h0..',
  '..00.088880.0...',
  '.....08008......',
  '.....0g00g0.....',
  '.....00..00.....',
];

export const SKELETON = [
  '................',
  '.....000000.....',
  '....05555550....',
  '...0555555550...',
  '...0501550150...',
  '...0555555550...',
  '...0505050550...',
  '....05555550....',
  '.....055550.....',
  '..0a.05555500...',
  '..0a05505550a0..',
  '..0a05555550a0..',
  '..0a.0555500....',
  '..0a.05005......',
  '..0..05005......',
  '.....00.00......',
];

export const WRAITH = [
  '................',
  '.....000000.....',
  '....0dddddd0....',
  '...0dddddddd0...',
  '...0d0ffff0d0...',
  '...0df0ff0fd0...',
  '...0dffffffd0...',
  '....0dffffd0....',
  '...0ddddddddd0..',
  '..0dddffffddd0..',
  '..0ddffffffdd0..',
  '..0dddffffddd0..',
  '...0dddddddd0...',
  '...0d0dddd0d0...',
  '....0.0dd0.0....',
  '.......00.......',
];

export const DRONE = [
  '............',
  '..00....00..',
  '.0uu0..0uu0.',
  '..0vv00vv0..',
  '...0vvvv0...',
  '..0vvkkvv0..',
  '..0vvkkvv0..',
  '...0vvvv0...',
  '..0vv00vv0..',
  '.0uu0..0uu0.',
  '..00....00..',
  '............',
];

// Turret faces right (angle 0) so it can be rotated toward targets.
export const TURRET = [
  '................',
  '.....000000.....',
  '....0vvvvvv0....',
  '...0vvvvvvvv0...',
  '..0vvv0000vvv0..',
  '..0vv0uuuu0vv0..',
  '..0vv0uukk0uuu00',
  '..0vv0uukk0uuuu0',
  '..0vv0uuuu0uuu00',
  '..0vvv0000vvv0..',
  '...0vvvvvvvv0...',
  '....0vvvvvv0....',
  '.....000000.....',
  '................',
  '................',
  '................',
];

export const GOLEM = [
  '......0000000000......',
  '.....0vvvvvvvvvv0.....',
  '....0vvuuuuuuuuvv0....',
  '....0vu0uuuuuu0uv0....',
  '....0vuullllluuuv0....',
  '....0vvuuuuuuuuvv0....',
  '.....0vvvvvvvvvv0.....',
  '..0000vvvvvvvvvv0000..',
  '.0vvv0vvvvvvvvvv0vvv0.',
  '.0vuv0vvuullluuv0vuv0.',
  '.0vuv0vvullllluv0vuv0.',
  '.0vuv0vvuullluuv0vuv0.',
  '.0vuv0vvvvvvvvvv0vuv0.',
  '.0vvv0vvvvvvvvvv0vvv0.',
  '..000.0vvvvvvvv0.000..',
  '......0vvv00vvv0......',
  '......0vvv0.0vvv0.....',
  '.....0vvvv0.0vvvv0....',
  '.....0vvvv0.0vvvv0....',
  '.....0vvvv0.0vvvv0....',
  '.....000000.000000....',
  '......................',
];

export const CRAWLER = [
  '..............',
  '.0..0....0..0.',
  '0w0.0w00w0.0w0',
  '.0w0wwwwww0w0.',
  '..0wwwwwwww0..',
  '..0w4wwww4w0..',
  '..0wwwwwwww0..',
  '.0w0wwwwww0w0.',
  '0w0.0wwww0.0w0',
  '.0..0w00w0..0.',
  '....0w0.0w0...',
  '....00...00...',
  '..............',
  '..............',
];

export const HOUND = [
  '................',
  '................',
  '.00.........00..',
  '0bb0.......0bb0.',
  '0bbb0000000bbb0.',
  '.0bbbbbbbbbbb0..',
  '.0bibbbbbbbib0..',
  '.0bbbbbbbbbbb0..',
  '..0b0bbbbb0b0...',
  '..0b00bbb00b0...',
  '..0a0.0a0.0a0...',
  '..00..00..00....',
  '................',
  '................',
  '................',
  '................',
];

export const SWARM = [
  '............',
  '.0.0....0.0.',
  '0111.00.1110',
  '.0kk0.011k0.',
  '0111.01111.0',
  '.0.0.0kk10..',
  '...0.01110..',
  '.0.0..0.0.0.',
  '0111......0.',
  '.0k10.0.0...',
  '0111.01110..',
  '.0.0.0k110..',
];

export const CULT_GUNNER = [
  '................',
  '.....000000.....',
  '....0jjjjjj0....',
  '...0jjjjjjjj0...',
  '...0jj6666jj0...',
  '...0j066660j0...',
  '...0j060600j0...',
  '....0j6666j0....',
  '...00jjjjjj00...',
  '..0j0jjjjjj0j0..',
  '..0j0jjjjjj0j0..',
  '..00.0jjjj0.00..',
  '..0s.0jjjj0.....',
  '..0s..0j0j0.....',
  '......0j0j0.....',
  '......00.00.....',
];

export const CULT_CASTER = [
  '................',
  '.....000000.....',
  '....0oooooo0....',
  '...0oooooooo0...',
  '...0oo0000oo0...',
  '...0o0pp0pp0o0..',
  '...0o000000o0...',
  '....0oooooo0....',
  '...00oooooo00...',
  '..0p0oooooo0p0..',
  '..0p0oo8ooo0p0..',
  '..0p0oooooo0p0..',
  '..00.0oooo0.00..',
  '.....0oooo0.....',
  '.....0oooo0.....',
  '.....000000.....',
];

// Bosses are composed from primitives.
function canvas(w, h) {
  const g = Array.from({ length: h }, () => Array(w).fill('.'));
  const rect = (x, y, rw, rh, ch) => {
    for (let yy = y; yy < y + rh; yy++) for (let xx = x; xx < x + rw; xx++) if (g[yy] && xx >= 0 && xx < w) g[yy][xx] = ch;
  };
  const box = (x, y, rw, rh, fill, line = '0') => {
    rect(x, y, rw, rh, line);
    rect(x + 1, y + 1, rw - 2, rh - 2, fill);
  };
  const disc = (cx, cy, r, ch) => {
    for (let yy = -r; yy <= r; yy++) for (let xx = -r; xx <= r; xx++) if (xx * xx + yy * yy <= r * r + r * 0.5) rect(cx + xx, cy + yy, 1, 1, ch);
  };
  const ring = (cx, cy, r, ch) => {
    for (let yy = -r; yy <= r; yy++) for (let xx = -r; xx <= r; xx++) {
      const d = xx * xx + yy * yy;
      if (d <= r * r + r * 0.5 && d >= (r - 1) * (r - 1) + (r - 1) * 0.5) rect(cx + xx, cy + yy, 1, 1, ch);
    }
  };
  const set = (x, y, ch) => rect(x, y, 1, 1, ch);
  return { g, rect, box, disc, ring, set, rows: () => g.map((r) => r.join('')) };
}

// Drill Colossus 44x44, faces right.
export const DRILL_COLOSSUS = (() => {
  const c = canvas(44, 44);
  // tracks
  c.box(4, 2, 30, 8, 's');
  c.box(4, 34, 30, 8, 's');
  for (let x = 6; x < 32; x += 3) { c.rect(x, 4, 1, 4, 'v'); c.rect(x, 36, 1, 4, 'v'); }
  // hull
  c.box(2, 9, 32, 26, 'v');
  c.rect(3, 10, 30, 1, 'u');
  c.rect(3, 10, 1, 24, 'u');
  c.box(8, 14, 16, 16, '2');
  c.disc(16, 22, 5, '0');
  c.disc(16, 22, 4, 'l');
  c.disc(15, 21, 2, 'm');
  // vents
  for (let y = 12; y < 32; y += 4) c.rect(27, y, 4, 1, '2');
  // drill
  c.box(32, 15, 6, 14, 'u');
  for (let x = 38; x < 44; x++) {
    const h = Math.max(1, Math.round(14 - (x - 37) * 2.3));
    const y = 22 - Math.floor(h / 2);
    c.rect(x, y, 1, h, x % 2 ? 'w' : 'u');
    c.set(x, y, '0');
    c.set(x, y + h - 1, '0');
  }
  // exhaust stacks
  c.box(5, 11, 4, 4, '1');
  c.box(5, 29, 4, 4, '1');
  return c.rows();
})();

// Rootmother 44x44
export const ROOTMOTHER = (() => {
  const c = canvas(44, 44);
  c.disc(22, 22, 19, '0');
  c.disc(22, 22, 18, 'r');
  c.disc(22, 22, 14, 't');
  // roots radiating
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    for (let d = 10; d < 22; d++) {
      const x = Math.round(22 + Math.cos(a) * d);
      const y = Math.round(22 + Math.sin(a) * d);
      c.set(x, y, d < 19 ? 'a' : '0');
      if (d % 4 === 0) c.set(x + 1, y, 'h');
    }
  }
  c.disc(22, 22, 9, '0');
  c.disc(22, 22, 8, 'g');
  c.disc(22, 22, 6, 'h');
  c.disc(22, 22, 4, '0');
  c.disc(22, 22, 3, 'm');
  c.disc(22, 22, 1, '0');
  // pods
  for (const [x, y] of [[8, 12], [34, 10], [10, 33], [35, 33]]) { c.disc(x, y, 3, '0'); c.disc(x, y, 2, 'i'); }
  return c.rows();
})();

// Tomb Lich 32x32
export const TOMB_LICH = (() => {
  const c = canvas(32, 32);
  // robe
  c.rect(9, 10, 14, 20, '0');
  c.rect(10, 11, 12, 18, '8');
  c.rect(12, 12, 8, 16, '9');
  for (let y = 24; y < 30; y += 2) { c.set(11, y, '0'); c.set(20, y, '0'); }
  // shoulders
  c.box(5, 11, 6, 5, '8');
  c.box(21, 11, 6, 5, '8');
  // arms
  c.rect(4, 15, 2, 9, '0');
  c.rect(26, 15, 2, 9, '0');
  c.disc(5, 25, 2, 'p');
  c.disc(27, 25, 2, 'p');
  // skull
  c.disc(16, 7, 5, '0');
  c.disc(16, 7, 4, '5');
  c.rect(13, 7, 2, 2, 'p');
  c.rect(17, 7, 2, 2, 'p');
  c.rect(14, 10, 4, 1, '0');
  // crown
  c.rect(11, 2, 10, 1, 'm');
  for (let x = 11; x <= 21; x += 2) c.rect(x, 0, 1, 3, 'm');
  c.rect(11, 3, 10, 1, '0');
  return c.rows();
})();

// Aethelgard 44x44 — tall shattered humanoid (NOT a drill-tank). Same canvas as Colossus for bake size.
// Hitbox still comes from BOSSES.aethelgard.size; sprite footprint stays 44×44.
function makeAethelgard() {
  const c = canvas(44, 44);
  const cx = 22;

  // Broken astrolabe arcs (behind) — open crescent, never a hull rail.
  for (const pair of [[20, 'm'], [16, 'c'], [13, 't']]) {
    const r = /** @type {number} */ (pair[0]);
    const ch = /** @type {string} */ (pair[1]);
    for (let a = 0; a < 22; a++) {
      const ang = -1.15 + (a / 22) * Math.PI * 1.4;
      if (a >= 9 && a <= 12) continue;
      const x = Math.round(cx + Math.cos(ang) * r);
      const y = Math.round(14 + Math.sin(ang) * (r * 0.42));
      c.set(x, y, ch);
    }
  }

  // Elongated helm (tapered, not a square mask).
  c.rect(18, 1, 8, 1, 'n');
  c.rect(17, 2, 10, 1, 'm');
  c.rect(16, 3, 12, 2, '0');
  c.rect(17, 3, 10, 7, 't');
  c.rect(18, 4, 8, 5, 'c');
  c.rect(19, 5, 2, 2, 'f');
  c.rect(23, 5, 2, 2, 'f');
  c.rect(20, 8, 4, 1, '0');
  // Crown spikes seated flush on helm.
  for (const x of [18, 21, 24]) {
    c.set(x, 0, 'n');
    c.set(x, 1, 'm');
    c.set(x, 2, 'm');
  }

  // Tapered / fractured torso (diamond-ish — not a Colossus rectangle).
  // Shoulders wide → waist narrow → hips wider.
  for (let y = 11; y < 27; y++) {
    const t = (y - 11) / 16;
    const half = Math.round(7 - Math.abs(t - 0.45) * 6);
    const x0 = cx - half;
    c.rect(x0, y, half * 2, 1, '0');
    c.rect(x0 + 1, y, half * 2 - 2, 1, y % 3 === 0 ? 'c' : 't');
  }
  // Jagged fracture bites out of the silhouette
  for (const [x, y] of [[15, 14], [16, 15], [28, 16], [27, 17], [18, 22], [25, 23]]) {
    c.set(x, y, '.');
    c.set(x, y + 1, '0');
  }
  // Void core
  c.disc(cx, 18, 4, '0');
  c.disc(cx, 18, 3, 'o');
  c.disc(cx, 18, 2, 'p');
  c.set(cx - 1, 17, 'f');

  // Angled pauldron shards (diagonal, not box shoulders).
  for (let i = 0; i < 5; i++) {
    c.rect(9 + i, 12 + i, 3, 2, '0');
    c.rect(10 + i, 12 + i, 2, 1, 'm');
    c.rect(30 - i, 12 + i, 3, 2, '0');
    c.rect(30 - i, 12 + i, 2, 1, 'm');
  }

  // Thin connected arms (no drill).
  for (let y = 17; y < 30; y++) {
    c.set(10, y, '0');
    c.set(11, y, 't');
    c.set(32, y, '0');
    c.set(33, y, 't');
  }
  c.rect(9, 29, 4, 3, 'm');
  c.rect(31, 29, 4, 3, 'm');
  c.set(10, 30, 'o');
  c.set(33, 30, 'p');

  // Vertical ring-staff (left of body) — upright, not a lateral cone.
  c.rect(5, 8, 2, 22, '0');
  c.rect(5, 9, 1, 20, 'c');
  for (const y of [10, 16, 22]) {
    c.disc(6, y, 2, '0');
    c.disc(6, y, 1, y === 16 ? 'p' : 'm');
  }

  // Digitigrade / staggered legs (asymmetric stance).
  c.rect(17, 26, 4, 1, '0');
  c.rect(18, 27, 3, 10, 't');
  c.rect(17, 36, 4, 2, '0');
  c.rect(17, 37, 5, 3, 'm');
  c.rect(24, 26, 4, 1, '0');
  c.rect(25, 27, 3, 8, 't');
  c.rect(26, 35, 3, 2, '0');
  c.rect(25, 36, 5, 4, 'm');

  // Falling shard debris
  for (const [x, y] of [[3, 32], [8, 38], [12, 41], [34, 34], [38, 39]]) {
    c.set(x, y, 't');
    c.set(x + 1, y, 'm');
  }

  return c.rows();
}

// Observatory Archon 44x44 — floating celestial torso + constellation rings (no legs, no drill).
function makeObservatoryArchon() {
  const c = canvas(44, 44);
  const cx = 22;

  // Outer constellation ring (full circle — signature vs Aethelgard's arcs).
  for (let a = 0; a < 48; a++) {
    const ang = (a / 48) * Math.PI * 2;
    const x = Math.round(cx + Math.cos(ang) * 19);
    const y = Math.round(18 + Math.sin(ang) * 14);
    c.set(x, y, a % 5 === 0 ? 'p' : 'o');
    if (a % 6 === 0) c.set(x, y, 'f');
  }
  // Inner ring
  for (let a = 0; a < 32; a++) {
    const ang = (a / 32) * Math.PI * 2 + 0.2;
    const x = Math.round(cx + Math.cos(ang) * 12);
    const y = Math.round(18 + Math.sin(ang) * 9);
    c.set(x, y, a % 4 === 0 ? 'm' : 'c');
  }

  // Floating hooded bust (no bipedal legs).
  c.box(14, 6, 16, 6, '0');
  c.rect(15, 7, 14, 4, 'p');
  c.rect(17, 5, 10, 3, 'o'); // tall astral crown band seated on hood
  for (const x of [17, 20, 23, 26]) {
    c.rect(x, 3, 1, 3, 'm');
    c.set(x, 2, 'n');
  }
  c.disc(cx, 12, 5, '0');
  c.disc(cx, 12, 4, '5');
  c.rect(19, 11, 2, 2, 'p');
  c.rect(23, 11, 2, 2, 'p');

  // Suspended torso shard with bright core
  c.box(15, 16, 14, 12, '0');
  c.rect(16, 17, 12, 10, 'c');
  c.rect(18, 18, 8, 8, 'o');
  c.disc(cx, 22, 4, '0');
  c.disc(cx, 22, 3, 'p');
  c.disc(cx, 21, 2, 'f');

  // Floating shoulder orbs (not pauldrons / not treads)
  c.disc(10, 18, 4, '0');
  c.disc(10, 18, 3, 'o');
  c.disc(10, 18, 1, 'f');
  c.disc(34, 18, 4, '0');
  c.disc(34, 18, 3, 'o');
  c.disc(34, 18, 1, 'f');

  // Downward vapor trail / void legs (silhouette taper — no greaves)
  for (let y = 28; y < 42; y++) {
    const w = Math.max(2, 10 - Math.floor((y - 28) * 0.7));
    c.rect(cx - Math.floor(w / 2), y, w, 1, y % 2 ? 'o' : 'p');
    c.set(cx - Math.floor(w / 2), y, '0');
    c.set(cx + Math.floor(w / 2), y, '0');
  }
  c.disc(cx, 40, 2, 'f');

  // Orbiting mote accents
  for (const [x, y] of [[4, 12], [40, 10], [6, 28], [38, 30], [22, 1]]) {
    c.set(x, y, 'f');
    c.set(x + 1, y, 'p');
  }

  return c.rows();
}

export const AETHELGARD = makeAethelgard();

export const OBSERVATORY_ARCHON = makeObservatoryArchon();

// ---------- Projectiles ----------
export const BULLET = ['.mm.', 'mnnm', '.mm.'];
export const PELLET = ['mm', 'mm'];
export const ARROW = ['5555550', '.0...00'];
export const LASER = ['kkkkk', 'lllll'];
export const VOIDBOLT = ['.oo.', 'oppo', 'oppo', '.oo.'];
export const FIREBALL = ['.ll.', 'lmml', 'lmml', '.ll.'];
export const ICESHARD = ['..f.', '.ff.', 'f5f.', '.f..'];
export const GRENADE = ['.000.', '0vvv0', '0vkv0', '0vvv0', '.000.'];
export const SPARK = ['#'];

// ---------- Props (16x16 unless noted) ----------
export const CRATE = [
  '................', '.00000000000000.', '.0cccccccccccc0.', '.0cbccccccccbc0.',
  '.0ccbccccccbcc0.', '.0cccbccccbccc0.', '.0ccccbccbcccc0.', '.0cccccbbccccc0.',
  '.0cccccbbccccc0.', '.0ccccbccbcccc0.', '.0cccbccccbccc0.', '.0ccbccccccbcc0.',
  '.0cbccccccccbc0.', '.0cccccccccccc0.', '.00000000000000.', '................',
];
export const CHEST_CLOSED = [
  '................', '................', '...0000000000...', '..0bbbbbbbbbb0..',
  '.0bbbbbbbbbbbb0.', '.0bbbbbbbbbbbb0.', '.0rrrrrrrrrrrr0.', '.0mmmmmmmmmmmm0.',
  '.0rrrrr0mrrrrr0.', '.0rrrrr0mrrrrr0.', '.0rrrrrrrrrrrr0.', '.0rrrrrrrrrrrr0.',
  '.0rrrrrrrrrrrr0.', '..000000000000..', '................', '................',
];
export const CHEST_OPEN = [
  '................', '..000000000000..', '.0111111111111.0', '.0111111111111.0',
  '.0111111111111.0', '.0bbbbbbbbbbbb0.', '.0rrrrrrrrrrrr0.', '.0rrrrrrrrrrrr0.',
  '.0rrrrrrrrrrrr0.', '.0rrrrrrrrrrrr0.', '.0rrrrrrrrrrrr0.', '.0rrrrrrrrrrrr0.',
  '.0rrrrrrrrrrrr0.', '..000000000000..', '................', '................',
];
export const CHEST_LOCKED = CHEST_CLOSED.map((r, i) => (i === 7 ? '.0mmmmm00mmmmm0.' : i === 8 ? '.0rrrr0mm0rrrr0.' : i === 9 ? '.0rrrr0mm0rrrr0.' : i === 10 ? '.0rrrrr00rrrrr0.' : r));

// New room-mode containers (16x16). Old crate/chest sprites kept for compat.
export const CONT_AMMO = [
  '................', '..000000000000..', '.0vvvvvvvvvvvv0.', '.0vggggggggggv0.',
  '.0vg00000000gv0.', '.0vg0mmmmmm0gv0.', '.0vg0m0000m0gv0.', '.0vg0mmmmmm0gv0.',
  '.0vg00000000gv0.', '.0vggggggggggv0.', '.0v0000000000v0.', '.0vvvvvvvvvvvv0.',
  '..0vv0....0vv0..', '..000......000..', '................', '................',
];
export const CONT_MAIN_SMALL = [
  '................', '................', '....00000000....', '...0cccccccc0...',
  '..0cbccccccbc0..', '..0ccbbbbbbcc0..', '..0cccccccccc0..', '..0cc00000ccc0..',
  '..0cc0mmmm0cc0..', '..0cc00000ccc0..', '..0cccccccccc0..', '...0cccccccc0...',
  '....00000000....', '................', '................', '................',
];
export const CONT_MAIN_BIG = [
  '................', '.00000000000000.', '.0bbbbbbbbbbbb0.', '.0bccccccccccb0.',
  '.0bcrrrrrrrrcb0.', '.0bcrrrrrrrrcb0.', '.0bcrr0mm0rrcb0.', '.0bcrrrrrrrrcb0.',
  '.0bcrrrrrrrrcb0.', '.0bccccccccccb0.', '.0bbbbbbbbbbbb0.', '.0b0000000000b0.',
  '.0bbbbbbbbbbbb0.', '.00000000000000.', '................', '................',
];
export const CONT_BREACH = [
  '................', '.00000000000000.', '.0tttt2ttttttt0.', '.0t2ttttttt2tt0.',
  '.0ttt2kk2ttttt0.', '.0tttt222ttttt0.', '.0ttt2ss2tt2tt0.', '.0tttttttttttt0.',
  '.0tt2ttt2ttttt0.', '.0ttttt2ttt2tt0.', '.0t2tttttttttt0.', '.0tttttt2ttttt0.',
  '.0tt2ttttttt2t0.', '.00000000000000.', '................', '................',
];
export const CONT_VAULT = [
  '................', '.00000000000000.', '.0oooooooooooo0.', '.0oppppppppppo0.',
  '.0opmmmmmmmmmo0.', '.0opm000000mpo0.', '.0opm0mmmm0mpo0.', '.0opm0m##m0mpo0.',
  '.0opm0mmmm0mpo0.', '.0opm000000mpo0.', '.0opmmmmmmmmmo0.', '.0oppppppppppo0.',
  '.0oooooooooooo0.', '.00000000000000.', '................', '................',
];
export const CONT_WEAPON = [
  '................', '.00000000000000.', '.0ssssssssssss0.', '.0s2222222222s0.',
  '.0s2vvvvvvvv2s0.', '.0s2v000000v2s0.', '.0s2v0mmmm0v2s0.', '.0s2v0vvvv0v2s0.',
  '.0s2v000000v2s0.', '.0s2vvvvvvvv2s0.', '.0s222rrrr222s0.', '.0ssssrrrrssss0.',
  '.0ssssssssssss0.', '.00000000000000.', '................', '................',
];
export const JAMMED_DOOR = [
  '0000000000000000', '0vvvvvvvvvvvvvv0', '0v222222222222v0', '0v2uuuuuuuuuu2v0',
  '0v2u00000000u2v0', '0v2u0kkkkkk0u2v0', '0v2u0k2222k0u2v0', '0v2u0k2mm2k0u2v0',
  '0v2u0k2mm2k0u2v0', '0v2u0k2222k0u2v0', '0v2u0kkkkkk0u2v0', '0v2u00000000u2v0',
  '0v2uuuuuuuuuu2v0', '0v222222222222v0', '0vvvvvvvvvvvvvv0', '0000000000000000',
];
/** Random raid event — distinct from loot crates (olive supply pod). */
export const RAID_SUPPLY_CRATE = [
  '................', '....00000000....', '...0gggggggg0...', '..0gryyyyyrg0..', '..0gyywwyyrg0..',
  '..0gyywwyyrg0..', '..0gyyyyyyrg0..', '..0gggggggg0..', '..0g000000g0..', '..0gggggggg0..',
  '...0gggggggg0...', '....00000000....', '................', '................', '................', '................',
];
/** Traveling merchant — hooded trader silhouette. */
export const RAID_MERCHANT = [
  '................', '.....0mm0.....', '....0mmmm0....', '...0mmmmmm0...', '...0mpppp0....',
  '...0mpppp0....', '...0mmmmmm0...', '..0bbbbbbb0...', '..0bbyyybb0...', '..0bbbbbbb0...',
  '...0nnnnn0....', '...0n0.0n0....', '...0nnnnn0....', '....00000.....', '................', '................',
];

export const CONT_GLINT = [
  [
    '................', '................', '.......#........', '......n#n.......',
    '.....#n#n#......', '......n#n.......', '.......#........', '................',
    '................', '................', '................', '................',
    '................', '................', '................', '................',
  ],
  [
    '................', '......n.n.......', '.....#...#......', '...n.......n....',
    '..#.........#...', '...n.......n....', '.....#...#......', '......n.n.......',
    '................', '................', '................', '................',
    '................', '................', '................', '................',
  ],
  [
    '................', '................', '................', '.......n........',
    '......n#n.......', '.....#n#n#......', '......n#n.......', '.......n........',
    '................', '................', '................', '................',
    '................', '................', '................', '................',
  ],
];

// Debris drum — rusty/dented so it reads as prop clutter, not a loot barrel.
export const BARREL = [
  '................', '....00000000....', '...0vvvvvvvv0...', '..0v22222222v0..',
  '..0v200000002v..', '..0v2222u2222v..', '..0v222uu2222v..', '..0v22u22u222v..',
  '..0v222uu2222v..', '..0v2222u2222v..', '..0v200000002v..', '..0v22222222v0..',
  '..0vvvvvvvvvv0..', '...0vvvvvvvv0...', '....00000000....', '................',
];
export const BONES = [
  '................', '................', '................', '...00...........',
  '..0550..000.....', '..05550.0550....', '...0550.0550....', '....055555550...',
  '.....0555550.0..', '......0550..050.', '.......00..0550.', '...........055.0',
  '..........0550..', '...........00...', '................', '................',
];
export const MUSHROOM = [
  '................', '................', '......0000......', '....00qqqq00....',
  '...0qqqq5qqq0...', '..0qq5qqqqqqq0..', '..0qqqqqqqq5q0..', '..00000000000...',
  '....0cccc0......', '....0cccc0......', '....0cccc0......', '.....0cc0.......',
  '.....0cc0.......', '.....0000.......', '................', '................',
];
export const GLOWSHROOM = [
  '................', '................', '......0000......', '....00zzzz00....',
  '...0zzzz#zzz0...', '..0zz#zzzzzzz0..', '..0zzzzzzzz#z0..', '..00000000000...',
  '....0yyyy0......', '....0yyyy0......', '....0yyyy0......', '.....0yy0.......',
  '.....0yy0.......', '.....0000.......', '................', '................',
];
export const URN = [
  '................', '......0000......', '.....0cccc0.....', '......0cc0......',
  '.....0cccc0.....', '....0cccccc0....', '...0cccbbccc0...', '...0ccbccbcc0...',
  '...0ccbccbcc0...', '...0cccbbccc0...', '...0cccccccc0...', '....0cccccc0....',
  '.....0cccc0.....', '......0000......', '................', '................',
];
export const PILLAR = [
  '................', '....00000000....', '...0uuuuuuuu0...', '...0u4444444u0..',
  '....0444444u0...', '....04444440....', '....04444440....', '....04444440....',
  '....04444440....', '....04444440....', '....04444440....', '....0444444u0...',
  '...0u4444444u0..', '...0uuuuuuuuu0..', '....000000000...', '................',
];
export const CANDLES = [
  '................', '................', '................', '.......m........',
  '...m...l..m.....', '...l..055.l.....', '..055.055055....', '..055.055055....',
  '..055.055055....', '..055.055055....', '..000.000000....', '................',
  '................', '................', '................', '................',
];
export const SARCOPHAGUS = [
  '................', '.00000000000000.', '.0uuuuuuuuuuuu0.', '.0u444444444uu0.',
  '.0u4mmmmmmmm4u0.', '.0u4m444444m4u0.', '.0u4m4mmmm4m4u0.', '.0u4m4mppm4m4u0.',
  '.0u4m4mppm4m4u0.', '.0u4m4mmmm4m4u0.', '.0u4m444444m4u0.', '.0u4mmmmmmmm4u0.',
  '.0u444444444uu0.', '.0uuuuuuuuuuuu0.', '.00000000000000.', '................',
];
export const MINECART = [
  '................', '................', '..000000000000..', '.0ssssssssssss0.',
  '.0s2222222222s0.', '.0s2222222222s0.', '.0s2221122222s0.', '.0s2211112222s0.',
  '.0s2222222222s0.', '.0ssssssssssss0.', '..000000000000..', '..0vv0....0vv0..',
  '..0vv0....0vv0..', '...00......00...', '................', '................',
];
export const SCRAP = [
  '................', '................', '................', '.....0....00....',
  '....0v0..0vv0...', '...0vvv00vvvv0..', '..0vvvvvvvvvv0..', '..0vuvvvvvuvv0..',
  '.0vvvvvvvvvvvv0.', '.0vvvvvvvvvvvv0.', '..00vvvvvvvv00..', '....00000000....',
  '................', '................', '................', '................',
];
export const ROOT = [
  '................', '......0.........', '.....0a0...0....', '....0aaa0.0a0...',
  '...0aaaa00aa0...', '..0aaaaaaaaa0...', '.0aaaaaaaaaaa0..', '.0aaaa0aaaaaa0..',
  '.0aaa0.0aaaaa0..', '..0a0...0aaa0...', '..0a0....0a0....', '..0a0....0a0....',
  '...0......0.....', '................', '................', '................',
];
// Decorative root bulb (muted greens) — distinct from quest seed_pod.
export const POD = [
  '................', '................', '.....000000.....', '....0aaaaaa0....',
  '...0aa5555aa0...', '...0a555555a0...', '..0a55550555a0..', '..0a55500055a0..',
  '..0a55550555a0..', '...0a555555a0...', '...0aa5555aa0...', '....0aaaaaa0....',
  '.....000000.....', '................', '................', '................',
];
// Quest Heart Seed pod — bright magenta/pink so it reads as an interactable.
export const SEED_POD = [
  '................', '......0.0.......', '.....0p0p0......', '....0ppppp0.....',
  '...0pp8888pp0...', '..0pp888888pp0..', '..0p88888888p0..', '..0p88800888p0..',
  '..0p88888888p0..', '..0pp888888pp0..', '...0pp8888pp0...', '....0pppppp0....',
  '.....000000.....', '................', '................', '................',
];
export const POWER_SWITCH_OFF = [
  '................', '..000000000000..', '.0vvvvvvvvvvvv0.', '.0v2222222222v0.',
  '.0v2000000002v0.', '.0v20uuuuuu02v0.', '.0v20u0000u02v0.', '.0v20u0rr0u02v0.',
  '.0v20u0rr0u02v0.', '.0v20u0000u02v0.', '.0v20uuuuuu02v0.', '.0v2000000002v0.',
  '.0v2222222222v0.', '.0vvvvvvvvvvvv0.', '..000000000000..', '................',
];
export const POWER_SWITCH_ON = [
  '................', '..000000000000..', '.0vvvvvvvvvvvv0.', '.0v2222222222v0.',
  '.0v2000000002v0.', '.0v20uuuuuu02v0.', '.0v20u0000u02v0.', '.0v20u0nn0u02v0.',
  '.0v20u0nn0u02v0.', '.0v20u0000u02v0.', '.0v20uuuuuu02v0.', '.0v2000000002v0.',
  '.0v2222222222v0.', '.0vvvvvvvvvvvv0.', '..000000000000..', '................',
];
export const HEART_TREE = [
  '................', '......0a0.......', '....0aaaaa0.....', '...0aa555aa0....',
  '..0aa55555aa0...', '..0a5555555a0...', '...0a55555a0....', '....0a555a0.....',
  '.....0aaa0......', '......0a0.......', '......0a0.......', '.....0aaa0......',
  '....0aaaaa0.....', '...0aaaaaaa0....', '....0000000.....', '................',
];
export const HEART_TREE_BLOOM = [
  '................', '....0p0a0p0.....', '...0ppaaaapp0...', '..0paa555aap0...',
  '.0paa55555aap0..', '.0pa5555555ap0..', '..0pa55555ap0...', '...0pa555ap0....',
  '....0paaaap0....', '.....0aaa0......', '......0a0.......', '.....0aaa0......',
  '....0aaaaa0.....', '...0aaaaaaa0....', '....0000000.....', '................',
];
export const SEAL_PLATE = [
  '................', '..000000000000..', '.0uuuuuuuuuuuu0.', '.0u4444444444u0.',
  '.0u4mmmmmmmm4u0.', '.0u4m000000m4u0.', '.0u4m0mmmm0m4u0.', '.0u4m0m00m0m4u0.',
  '.0u4m0m00m0m4u0.', '.0u4m0mmmm0m4u0.', '.0u4m000000m4u0.', '.0u4mmmmmmmm4u0.',
  '.0u4444444444u0.', '.0uuuuuuuuuuuu0.', '..000000000000..', '................',
];
export const SEAL_PLATE_LIT = [
  '................', '..000000000000..', '.0uuuuuuuuuuuu0.', '.0u4444444444u0.',
  '.0u4mmmmmmmm4u0.', '.0u4mnnnnnnm4u0.', '.0u4mnmnmnm4u0.', '.0u4mnm00nm4u0.',
  '.0u4mnm00nm4u0.', '.0u4mnmnmnm4u0.', '.0u4mnnnnnnm4u0.', '.0u4mmmmmmmm4u0.',
  '.0u4444444444u0.', '.0uuuuuuuuuuuu0.', '..000000000000..', '................',
];
export const PLAQUE = [
  '................', '..000000000000..', '.0ssssssssssss0.', '.0s2222222222s0.',
  '.0s2mmmmmmmm2s0.', '.0s2m000000m2s0.', '.0s2m0mmmm0m2s0.', '.0s2m0m00m0m2s0.',
  '.0s2m0mmmm0m2s0.', '.0s2m000000m2s0.', '.0s2mmmmmmmm2s0.', '.0s2222222222s0.',
  '.0ssssssssssss0.', '..000000000000..', '................', '................',
];
export const OFFERING_ALTAR = [
  '................', '....00000000....', '...0mmmmmmmm0...', '..0m44444444m0..',
  '..0m4nnnnnn4m0..', '..0m4nmmmmn4m0..', '..0m4nm00mn4m0..', '..0m4nmmmmn4m0..',
  '..0m4nnnnnn4m0..', '..0m44444444m0..', '..0mmmmmmmmmm0..', '...0uuuuuuuu0...',
  '...0uuuuuuuu0...', '....00000000....', '................', '................',
];
// Waypoint extract pad (not the old lift cage).
export const WAYPOINT = [
  '................', '..000000000000..', '.0mmmmmmmmmmmm0.', '.0m2222222222m0.',
  '.0m2nnnnnnnn2m0.', '.0m2n000000n2m0.', '.0m2n0mmmm0n2m0.', '.0m2n0m00m0n2m0.',
  '.0m2n0m00m0n2m0.', '.0m2n0mmmm0n2m0.', '.0m2n000000n2m0.', '.0m2nnnnnnnn2m0.',
  '.0m2222222222m0.', '.0mmmmmmmmmmmm0.', '..000000000000..', '................',
];
// Mines ore-line reward elevator (distinct from Waypoint).
export const ORE_ELEVATOR = [
  '................', '..000000000000..', '.0vvvvvvvvvvvv0.', '.0vttttttttttv0.',
  '.0vt00000000tv0.', '.0vt0kkkkkk0tv0.', '.0vt0kttttk0tv0.', '.0vt0kt00tk0tv0.',
  '.0vt0kt00tk0tv0.', '.0vt0kttttk0tv0.', '.0vt0kkkkkk0tv0.', '.0vt00000000tv0.',
  '.0vttttttttttv0.', '.0vvvvvvvvvvvv0.', '..000000000000..', '................',
];
export const LAMP_POST = [
  '................', '......0000......', '.....0mmmm0.....', '.....0mnnm0.....',
  '.....0mmmm0.....', '......0000......', '.......00.......', '.......00.......',
  '.......00.......', '.......00.......', '.......00.......', '.......00.......',
  '......0000......', '.....0vvvv0.....', '.....000000.....', '................',
];
export const DESK = [
  '................',
  '.00000000000000.',
  '0bbbbbbbbbbbbbb0',
  '0bccccccccccccb0',
  '0bbbbbbbbbbbbbb0',
  '0b0cccccccccc0b0',
  '0b0c........c0b0',
  '0b0c........c0b0',
  '0b0cccccccccc0b0',
  '0bbbbbbbbbbbbbb0',
  '.0bb0......0bb0.',
  '.0000......0000.',
  '................',
  '................',
  '................',
  '................',
];
export const CHAIR = [
  '................',
  '...0000000000...',
  '..0rrrrrrrrrr0..',
  '..0r44444444r0..',
  '..0rrrrrrrrrr0..',
  '...0rrrrrrrr0...',
  '...0r000000r0...',
  '..0rrrrrrrrrr0..',
  '..0rr0....0rr0..',
  '..0r0......0r0..',
  '..000......000..',
  '................',
  '................',
  '................',
  '................',
  '................',
];
export const PAPERS = [
  '................',
  '..00000000......',
  '.0555555550.....',
  '.0511111150.....',
  '.0555555550.....',
  '.0511511150.....',
  '.0555555550.....',
  '..00000000......',
  '.....00000000...',
  '....0555555550..',
  '....0511111150..',
  '....0555555550..',
  '....0511511150..',
  '....0555555550..',
  '.....00000000...',
  '................',
];
export const FILES = [
  '..000000000000..',
  '.0cccccccccccc0.',
  '.0c0cccccccc0c0.',
  '.0cccccccccccc0.',
  '.0aaaaaaaaaaaa0.',
  '.0a0aaaaaaaa0a0.',
  '.0aaaaaaaaaaaa0.',
  '.0bbbbbbbbbbbb0.',
  '.0b0bbbbbbbb0b0.',
  '.0bbbbbbbbbbbb0.',
  '.0dddddddddddd0.',
  '.0d0dddddddd0d0.',
  '.0dddddddddddd0.',
  '..000000000000..',
  '................',
  '................',
];
export const BOOKSHELF = [
  '.00000000000000.',
  '0bbbbbbbbbbbbbb0',
  '0b55rr44aa55rrb0',
  '0b55rr44aa55rrb0',
  '0bbbbbbbbbbbbbb0',
  '0b44aa55rr44aab0',
  '0b44aa55rr44aab0',
  '0bbbbbbbbbbbbbb0',
  '0brr55aa44rr55b0',
  '0brr55aa44rr55b0',
  '0bbbbbbbbbbbbbb0',
  '0b55aa44rr55aab0',
  '0b55aa44rr55aab0',
  '0bbbbbbbbbbbbbb0',
  '.00000000000000.',
  '................',
];
export const OFFICE_LAMP = [
  '................',
  '.....000000.....',
  '....0mmnnmm0....',
  '....0mnnnnm0....',
  '....0mmnnmm0....',
  '.....0mmmm0.....',
  '......0000......',
  '.......00.......',
  '.......00.......',
  '......0000......',
  '.....0vvvv0.....',
  '....0vvvvvv0....',
  '.....000000.....',
  '................',
  '................',
  '................',
];
export const OFFICE_LIGHT_RED = [
  '................',
  '................',
  '.....000000.....',
  '....0jjjjjj0....',
  '....0jkkkkj0....',
  '....0jkkkkj0....',
  '....0jjjjjj0....',
  '.....000000.....',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
];
export const OFFICE_LIGHT_GREEN = [
  '................',
  '................',
  '.....000000.....',
  '....0gggggg0....',
  '....0ghhhhg0....',
  '....0ghhhhg0....',
  '....0gggggg0....',
  '.....000000.....',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
];
export const RAIL = [
  '................', '................', '................', '................',
  '.sssssssssssssss', '.s..s..s..s..s..', '.s..s..s..s..s..', 'ssssssssssssssss',
  '.s..s..s..s..s..', '.s..s..s..s..s..', '.sssssssssssssss', '................',
  '................', '................', '................', '................',
];
export const LOREPAGE = ['.00000.', '.05555.', '.051550', '.055150', '.055550', '.051150', '.055550', '.000000'];
export const KEY_ITEM = ['..000...', '.0mmm0..', '.0m0m0..', '.0mmm0..', '..0m0...', '..0m00..', '..0m0m0.', '..0000..'];
export const CREDIT_ICON = ['..0000..', '.0mmmm0.', '0mm0mmm0', '0m0mm000', '0m0mm000', '0mm0mmm0', '.0mmmm0.', '..0000..'];
export const PICKUP_BAG = [
  '................', '................', '................', '......0000......',
  '.....0bbbb0.....', '....0bbbbbb0....', '...0bbbbbbbb0...', '...0bbbbbbbb0...',
  '...0bbrrrrbb0...', '...0bbbbbbbb0...', '...0bbbbbbbb0...', '....0bbbbbb0....',
  '.....000000.....', '................', '................', '................',
];
export const GENERATOR = [
  '........................', '..00000000000000000000..', '.0vvvvvvvvvvvvvvvvvvvv0.', '.0v2222222222222222222v0',
  '.0v2uuuuuuu22uuuuuuu22v0', '.0v2u00000u22u00000u22v0', '.0v2u0kkk0u22u0kkk0u22v0', '.0v2u0kkk0u22u0kkk0u22v0',
  '.0v2u00000u22u00000u22v0', '.0v2uuuuuuu22uuuuuuu22v0', '.0v2222222222222222222v0', '.0vvvvvvvvvvvvvvvvvvvv0.',
  '.0v0000000000000000000v0', '.0v0ssssssssssssssssss0v', '.0v0s0s0s0s0s0s0s0s0ss0v', '.0v0ssssssssssssssssss0v',
  '.0v0000000000000000000v0', '.0vvvvvvvvvvvvvvvvvvvv0.', '..00000000000000000000..', '...0vv0..........0vv0...',
  '...0vv0..........0vv0...', '...0000..........0000...', '........................', '........................',
];
export const LIFT = (() => {
  const c = canvas(32, 32);
  c.box(0, 0, 32, 32, 'v');
  c.box(2, 2, 28, 28, '2');
  for (let i = 4; i < 28; i += 4) { c.rect(i, 3, 1, 26, '1'); c.rect(3, i, 26, 1, '1'); }
  c.box(12, 12, 8, 8, 'm');
  c.rect(14, 14, 4, 4, 'n');
  for (const [x, y] of [[2, 2], [27, 2], [2, 27], [27, 27]]) { c.rect(x, y, 3, 3, 'u'); c.set(x + 1, y + 1, '0'); }
  return c.rows();
})();
export const HATCH = [
  '0000000000000000', '0vvvvvvvvvvvvvv0', '0v000000000000v0', '0v0uuuuuuuuuu0v0',
  '0v0u22222222u0v0', '0v0u2uuuuuu2u0v0', '0v0u2u0000u2u0v0', '0v0u2u0mm0u2u0v0',
  '0v0u2u0mm0u2u0v0', '0v0u2u0000u2u0v0', '0v0u2uuuuuu2u0v0', '0v0u22222222u0v0',
  '0v0uuuuuuuuuu0v0', '0v000000000000v0', '0vvvvvvvvvvvvv0', '0000000000000000',
];
export const PORTAL_FRAMES = [0, 1, 2].map((f) => {
  const c = canvas(24, 24);
  c.ring(12, 12, 11 - f, 'o');
  c.ring(12, 12, 9 - f, 'p');
  c.ring(12, 12, 7 + f, 'q');
  c.disc(12, 12, 5 - f, '8');
  c.disc(12, 12, 2, '#');
  return c.rows();
});
export const GATE = (() => {
  const c = canvas(32, 24);
  c.box(0, 0, 32, 24, '2');
  c.box(2, 2, 28, 20, 'u');
  for (let x = 6; x < 28; x += 5) c.rect(x, 3, 2, 18, 's');
  c.box(12, 8, 8, 8, 'm');
  c.rect(14, 10, 4, 4, '0');
  return c.rows();
})();
export const VAULT_DOOR = [
  '0000000000000000', '0vvvvvvvvvvvvvv0', '0vuuuuuuuuuuuuv0', '0vu0000000000uv0',
  '0vu0mmmmmmmm0uv0', '0vu0m000000m0uv0', '0vu0m0mmmm0m0uv0', '0vu0m0m00m0m0uv0',
  '0vu0m0m00m0m0uv0', '0vu0m0mmmm0m0uv0', '0vu0m000000m0uv0', '0vu0mmmmmmmm0uv0',
  '0vu0000000000uv0', '0vuuuuuuuuuuuuv0', '0vvvvvvvvvvvvvv0', '0000000000000000',
];
export const CRACKED_WALL = [
  '3333333333333333', '3322332233223323', '3233203322332232', '3323023233203233',
  '3233302233023223', '3322330332302332', '3323233033033323', '3233322303303233',
  '3323323303302332', '3322332230332323', '3233233033023223', '3323323302303233',
  '3233322330332332', '3322332233033323', '3323233223302233', '3333333333333333',
];
export const STONE_WALL = [
  '.00000000000000.', '0uuuuuuuuuuuuuu0', '0u4444u444u444u0', '0u4444u444u444u0',
  '0uuuuuuuuuuuuuu0', '0u44u4444u4444u0', '0u44u4444u4444u0', '0uuuuuuuuuuuuuu0',
  '0u444u444u4444u0', '0u444u444u4444u0', '0uuuuuuuuuuuuuu0', '0u4444u4444u44u0',
  '0u4444u4444u44u0', '0uuuuuuuuuuuuuu0', '.00000000000000.', '................',
];
export const TRAP = ['..0......0..', '.050....050.', '.050.00.050.', '.0500550050.', '.0555555550.', '..05555550..', '..05555550..', '.0555555550.', '.0500550050.', '.050.00.050.', '.050....050.', '..0......0..'];
export const FLARE = ['..m..', '.mnm.', 'mnnnm', '.mnm.', '..k..', '..k..'];
export const THORN_ZONE = (() => {
  const c = canvas(24, 24);
  c.ring(12, 12, 11, 'g');
  c.ring(12, 12, 10, 'h');
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    c.set(Math.round(12 + Math.cos(a) * 6), Math.round(12 + Math.sin(a) * 6), 'i');
  }
  return c.rows();
})();
export const BURN = [
  ['..l.', '.lml', 'lmnl', '.ll.'],
  ['.l..', 'lml.', 'lnml', '.ll.'],
  ['..l.', '.ml.', 'lnml', 'lll.'],
];

// ---------- Weapon sprites held in hand (face right) ----------
// Keys must cover every gunType / magic element used by ITEMS (see heldTextureFor).
export const HELD = {
  pistol: ['0000000.', '0vvvvvv0', '00v0v000', '..000...'],
  shotgun: ['000000000000', '0rrvvvvvvvv0', '00r0vvvvvv00', '..00000000..'],
  rifle: ['..000000000000', '000vvvvvvvvvv0', '0rr0vv000000..', '00r0vv0.......', '..0000........'],
  flamer: ['.0000000000.', '0ttvvvvvvvl0', '0tt0vvv0000.', '00000000....'],
  launcher: ['.00000000000', '0vvvvuuuuuu0', '0vv0vuuuuuu0', '0000.0000000'],
  melee: ['......0000', '0000uuuuu0', '0bb0uuu000', '0000000...'],
  // Compact automatic — short receiver, high front sight
  smg: ['00000000..', '0vvvvvvv0.', '0v00vvv00.', '000.0v0...', '....000...'],
  // Mid-length workhorse carbine
  carbine: ['.00000000000.', '00vvvvvvvvvv0', '0rr0vv00000..', '00r0vv0......', '..0000.......'],
  // Slow slugger — thick short barrel, heavy stock
  heavy: ['0000000000..', '0vvvvvvvvv0.', '0rrvvv00000.', '00rvv0......', '.00000......'],
  // Twin pistols stacked (L/R)
  dual_pistol: ['00000.00000.', '0vvvv00vvvv0', '00v0v000v0v0', '..000...000.'],
  // Burst rifle with triple muzzle vents
  burst: ['..00000000000.', '000vvvvvvvvvm0', '0rr0vv0000vmm0', '00r0vv0...000.', '..0000........'],
  // Long precision marksman rifle
  marksman: ['...0000000000000', '.00vvvvvvvvvvvv0', '0rr0vv00000000..', '00r0vv0.........', '..0000..........'],
  // Drum-fed auto shotgun
  auto_shotgun: ['000000000000.', '0rrvvvvvvvvv0', '0rr0vvvvkkvv0', '00r0000kk000.', '..000..000...'],
  // Multi-barrel minigun
  minigun: ['.000000000000.', '0vvvvvvvvvvvv0', '0vv0wwwwwwvv0.', '0vv0vvvvvvvv0.', '0000.0000000..'],
  // Railgun — long glowing charge rail
  railgun: ['....000000000000', '..00vvvvvvvvvvz0', '000vvvvvvvvvvzz0', '0rr0vv00000000..', '00r000..........'],
  // Ricochet rifle — yellow bounce tip
  ricochet: ['..000000000000.', '000vvvvvvvvvvm0', '0rr0vv00000mm0.', '00r0vv0...000..', '..0000.........'],
  // Harpoon grapple — spear tip + cable spool
  harpoon: ['......000000000.', '00000uuuuuuuumm0', '0bbb0uuuuuuumm0.', '00000uu0000000..', '.....000........'],
  // Legacy magic schools (kept for editor / old saves)
  storm: ['.0000000000.', '0aaaaaaa0f#0', '0aaaaaaa0ff0', '.0000000000.'],
  ember: ['.0000000000.', '0aaaaaaa0lm0', '0aaaaaaa0ll0', '.0000000000.'],
  rime: ['.0000000000.', '0aaaaaaa0f50', '0aaaaaaa0ff0', '.0000000000.'],
  void: ['.0000000000.', '0aaaaaaa0op0', '0aaaaaaa0oo0', '.0000000000.'],
  tremor: ['.0000000000.', '0aaaaaaa0cb0', '0aaaaaaa0cc0', '.0000000000.'],
  thorn: ['.0000000000.', '0aaaaaaa0hi0', '0aaaaaaa0hh0', '.0000000000.'],
  phase: ['.0000000000.', '0aaaaaaa0qp0', '0aaaaaaa0qq0', '.0000000000.'],
  // Element wands (current magic heldTextureFor keys)
  fire: ['.0000000000.', '0aaaaaaa0lm0', '0aaaaaaa0ll0', '.0000000000.'],
  arcane: ['.0000000000.', '0aaaaaaa0p#0', '0aaaaaaa0pp0', '.0000000000.'],
  nature: ['.0000000000.', '0aaaaaaa0hi0', '0aaaaaaa0hh0', '.0000000000.'],
  lightning: ['.0000000000.', '0aaaaaaa0f#0', '0aaaaaaa0mm0', '.0000000000.'],
  earth: ['.0000000000.', '0aaaaaaa0cb0', '0aaaaaaa0cc0', '.0000000000.'],
};

// ---------- Inventory icons (12x12) ----------
export const ICONS = {
  w_pistol: ['............', '............', '............', '.0000000....', '0vvvvvvv0...', '0vv00vvv00..', '00v0.0000...', '.0v0........', '.0v0........', '.000........', '............', '............'],
  w_shotgun: ['............', '............', '.000000000..', '0rrvvvvvvv0.', '0rr0vvvvvv0.', '00r0000000..', '.0r0........', '.0r0........', '.000........', '............', '............', '............'],
  w_rifle: ['............', '..000000000.', '.0vvvvvvvvv0', '0rr0vv0000v0', '0rr0vv0..00.', '00r0vv0.....', '.0r0000.....', '.0r0........', '.000........', '............', '............', '............'],
  w_flamer: ['............', '..0000000...', '.0tttvvvvl0.', '.0ttt0vvll0.', '.0ttt0vvvl0.', '.0000000000.', '..0t0.......', '..0t0.......', '..000.......', '............', '............', '............'],
  w_launcher: ['............', '............', '.0000000000.', '0vvvvuuuuuu0', '0vvv0uuuuuu0', '0vvv0uuuuuu0', '00000000000.', '..0v0.......', '..000.......', '............', '............', '............'],
  w_melee: ['..........0.', '.........0u0', '........0uu0', '.......0uu0.', '......0uu0..', '.....0uu0...', '....0uu0....', '.0000uu0....', '0bb0000.....', '0bbb0.......', '.000........', '............'],
  m_storm: ['.....f......', '....ff......', '...ff.......', '..ffff......', '.....ff.....', '....ff......', '...ff.......', '..0a0.......', '..0a0.......', '..0a0.......', '..0a0.......', '..000.......'],
  m_ember: ['.....l......', '....lml.....', '...lmml.....', '...lmnml....', '..lmnnml....', '..lmmmml....', '...llll.....', '....0a0.....', '....0a0.....', '....0a0.....', '....0a0.....', '....000.....'],
  m_rime: ['.....f......', '....f5f.....', '...f555f....', '..f55555f...', '...f555f....', '....f5f.....', '.....f......', '....0a0.....', '....0a0.....', '....0a0.....', '....0a0.....', '....000.....'],
  m_void: ['............', '....000.....', '...0ppp0....', '..0poooop0..', '..0po8oop0..', '..0poooop0..', '...0ppp0....', '....0a0.....', '....0a0.....', '....0a0.....', '....0a0.....', '....000.....'],
  m_tremor: ['............', '....000.....', '...0ccc0....', '..0cbbbc0...', '..0cbbbc0...', '..0cbbbc0...', '...0ccc0....', '....0a0.....', '....0a0.....', '....0a0.....', '....0a0.....', '....000.....'],
  m_thorn: ['............', '.....h......', '....hih.....', '...hihih....', '..hhhihhh...', '...h.i.h....', '.....i......', '....0a0.....', '....0a0.....', '....0a0.....', '....0a0.....', '....000.....'],
  m_phase: ['............', '....0q0.....', '...0qpq0....', '..0qp#pq0...', '..0qp#pq0...', '...0qpq0....', '....0q0.....', '....0a0.....', '....0a0.....', '....0a0.....', '....0a0.....', '....000.....'],
  // Element icons used by rework magic (icon: m_${element})
  m_fire: ['.....l......', '....lml.....', '...lmnl.....', '..lmnnml....', '..lmmmml....', '...llll.....', '....0a0.....', '....0a0.....', '....0a0.....', '....0a0.....', '....000.....', '............'],
  m_arcane: ['............', '....0p0.....', '...0p#p0....', '..0ppppp0...', '..0p#p#p0...', '..0ppppp0...', '...0ppp0....', '....0a0.....', '....0a0.....', '....0a0.....', '....000.....', '............'],
  m_nature: ['............', '.....h......', '....hih.....', '...hihih....', '..hhihihh...', '...h.i.h....', '.....i......', '....0a0.....', '....0a0.....', '....0a0.....', '....000.....', '............'],
  m_lightning: ['.....m......', '....mm......', '...mm.......', '..mmmm......', '.....mm.....', '....mm......', '...mm.......', '..0a0.......', '..0a0.......', '..0a0.......', '..000.......', '............'],
  m_earth: ['............', '....000.....', '...0ccc0....', '..0cbbbc0...', '..0cbbbc0...', '..0cbbbc0...', '...0ccc0....', '....0a0.....', '....0a0.....', '....0a0.....', '....000.....', '............'],
  t_lockpick: ['............', '.0..........', '0u0.........', '0u0..0......', '0u0.0u0.....', '.0u0u0u0....', '..0u0.0u0...', '...0...0u0..', '........0u0.', '.........0u0', '..........0.', '............'],
  t_torch: ['.....m......', '....mnm.....', '...mnnlm....', '....lll.....', '....0a0.....', '....0a0.....', '....0a0.....', '....0a0.....', '....0a0.....', '....0a0.....', '....000.....', '............'],
  t_rope: ['............', '..0000000...', '.0ccccccc0..', '.0c00000c0..', '.0c0...0c0..', '.0c0...0c0..', '.0c0...0c0..', '.0c00000c0..', '.0ccccccc0..', '..0000000...', '............', '............'],
  t_trap: ['............', '..0......0..', '.050....050.', '.050.00.050.', '.0500550050.', '.0555555550.', '..05555550..', '.0555555550.', '.0500550050.', '.050....050.', '..0......0..', '............'],
  k_basic: ['............', '............', '....0000....', '...0cccc0...', '..0cccccc0..', '..0cccccc0..', '..0crrrrc0..', '..0cccccc0..', '..0cccccc0..', '...000000...', '............', '............'],
  k_shadow: ['............', '....0000....', '...088880...', '..08888880..', '..08888880..', '..08899880..', '..08888880..', '..08888880..', '..08888880..', '...000000...', '............', '............'],
  k_heavy: ['...000000...', '..0vvvvvv0..', '.0vvvvvvvv0.', '.0vvuuuuvv0.', '.0vvvvvvvv0.', '.0vvvvvvvv0.', '.0vv0000vv0.', '.0vvvvvvvv0.', '.0vvvvvvvv0.', '.0vvvvvvvv0.', '..00000000..', '............'],
  k_arcane: ['............', '....0000....', '...0oooo0...', '..0oooooo0..', '..0oppppo0..', '..0op#ppo0..', '..0oppppo0..', '..0oooooo0..', '..0oooooo0..', '...000000...', '............', '............'],
  k_scout: ['............', '....0000....', '...0gggg0...', '..0gggggg0..', '..0gghhgg0..', '..0ghhhhg0..', '..0gggggg0..', '..0gggggg0..', '..0gggggg0..', '...000000...', '............', '............'],
  k_medic: ['............', '....0000....', '...055550...', '..055kk550..', '..05kkkk50..', '..05k##k50..', '..05kkkk50..', '..055kk550..', '..05555550..', '...000000...', '............', '............'],
  k_gunner: ['............', '....0000....', '...0vvvv0...', '..0vvvvvv0..', '..0vvmmvv0..', '..0vmmmmv0..', '..0vvvvvv0..', '..0vvvvvv0..', '..0vvvvvv0..', '...000000...', '............', '............'],
  s_shield: ['............', '.0000000000.', '0eeeeeeeeee0', '0eeffffffee0', '0eefeeeefee0', '0eefeeeefee0', '.0efffffe0..', '.0eeeeeee0..', '..0eeeee0...', '...0eee0....', '....0e0.....', '.....0......'],

  a_helmet: ['............', '...000000...', '..0uuuuuu0..', '.0uuwwwwuu0.', '.0uu0uu0uu0.', '.0uuuuuuuu0.', '.0uuu00uuu0.', '..0uuuuuu0..', '...000000...', '............', '............', '............'],
  a_vest: ['............', '..00....00..', '.0uu0..0uu0.', '.0uuuuuuuu0.', '.0uuwuuuwu0.', '.0uuuuuuuu0.', '.0uuu00uuu0.', '.0uuuuuuuu0.', '..0uuuuuu0..', '...000000...', '............', '............'],
  a_boots: ['............', '............', '..000..000..', '.0uu0..0uu0.', '.0uu0..0uu0.', '.0uuu00uuu0.', '.0uuuuuuuu0.', '.0uwwwwwwu0.', '..00000000..', '............', '............', '............'],
  gem_ruby: ['............', '.....00.....', '....0kk0....', '...0k##k0...', '..0kkkkkk0..', '.0kkjkkjkk0.', '..0kkkkkk0..', '...0jkkj0...', '....0jj0....', '.....00.....', '............', '............'],
  gem_sapphire: ['............', '.....00.....', '....0ee0....', '...0e##e0...', '..0eeeeee0..', '.0eefeefee0.', '..0eeeeee0..', '...0deee0...', '....0dd0....', '.....00.....', '............', '............'],
  gem_amethyst: ['............', '.....00.....', '....0pp0....', '...0p##p0...', '..0pppppp0..', '.0ppoppopp0.', '..0pppppp0..', '...0oppo0...', '....0oo0....', '.....00.....', '............', '............'],
  gem_onyx: ['............', '.....00.....', '....0330....', '...03##30...', '..03333330..', '.0332332330.', '..03333330..', '...023320...', '....0220....', '.....00.....', '............', '............'],
  gem_emerald: ['............', '.....00.....', '....0hh0....', '...0h##h0...', '..0hhhhhh0..', '.0hhihhihh0.', '..0hhhhhh0..', '...0ghhg0...', '....0gg0....', '.....00.....', '............', '............'],
  gem_topaz: ['............', '.....00.....', '....0mm0....', '...0m##m0...', '..0mmmmmm0..', '.0mmnmmnmm0.', '..0mmmmmm0..', '...0lmmm0...', '....0ll0....', '.....00.....', '............', '............'],  c_bandage: ['............', '............', '..00000000..', '.0555555550.', '.05k5555k50.', '.0555kk5550.', '.0555kk5550.', '.05k5555k50.', '.0555555550.', '..00000000..', '............', '............'],
  c_medkit: ['............', '....0000....', '..00rrrr00..', '.0555555550.', '.0555kk5550.', '.055kkkk550.', '.055kkkk550.', '.0555kk5550.', '.0555555550.', '..00000000..', '............', '............'],
  c_cell_s: ['............', '....0000....', '...0eeee0...', '...0effe0...', '...0effe0...', '...0effe0...', '...0effe0...', '...0effe0...', '...0eeee0...', '....0000....', '............', '............'],
  c_cell_l: ['....0000....', '...0eeee0...', '..0eeffee0..', '..0ef##fe0..', '..0ef##fe0..', '..0ef##fe0..', '..0ef##fe0..', '..0ef##fe0..', '..0eeffee0..', '...0eeee0...', '....0000....', '............'],
  c_stim: ['..........0.', '.........0u0', '........0u#0', '.......0uu0.', '......0kk0..', '.....0kkk0..', '....0kkk0...', '...0kkk0....', '..0kkk0.....', '.0550.......', '.000........', '............'],
  c_mana: ['............', '.....00.....', '....0cc0....', '....0cc0....', '...0pppp0...', '..0pppppp0..', '..0pp#ppp0..', '..0pppppp0..', '..0pppppp0..', '...0pppp0...', '....0000....', '............'],
  c_mana_g: ['............', '.....00.....', '....0pp0....', '....0pp0....', '...0pppp0...', '..0pppppp0..', '..0p###pp0..', '..0pppppp0..', '..0pppppp0..', '...0pppp0...', '....0000....', '............'],
  c_frag: ['............', '.....00.....', '....0uu0....', '...000000...', '..0vvvvvv0..', '.0vvv0vvvv0.', '.0vv0v0vvv0.', '.0vvv0vvvv0.', '.0vvvvvvvv0.', '..0vvvvvv0..', '...000000...', '............'],
  c_flare: ['............', '.....m......', '....mnm.....', '...mnnnm....', '....mnm.....', '.....k......', '.....k......', '.....k......', '.....k......', '.....0......', '............', '............'],
  c_antidote: ['............', '.....00.....', '....0cc0....', '....0cc0....', '...0hhhh0...', '..0hhhhhh0..', '..0hh#hhh0..', '..0hhhhhh0..', '..0hhhhhh0..', '...0hhhh0...', '....0000....', '............'],
  c_field_dressing: ['............', '............', '..00000000..', '.0555555550.', '.0555kk5550.', '.05k5555k50.', '.0555kk5550.', '.05k5555k50.', '.0555555550.', '..00000000..', '............', '............'],
  c_restorative_tonic: ['............', '.....00.....', '....0pp0....', '....0hh0....', '...0phhp0...', '..0phhpp0...', '..0phhpp0...', '...0phhp0...', '....0hh0....', '....0000....', '............', '............'],
  c_emergency_kit: ['............', '....0000....', '..00rrrr00..', '.0555rr550.', '.055r##r550.', '.055rrrr550.', '.055rrrr550.', '.0555555550.', '..00000000..', '............', '............', '............'],
  c_scouts_elixir: ['............', '.....00.....', '....0gg0....', '...0g##g0...', '..0gggggg0..', '.0ggpggpgg0.', '..0gggggg0..', '...0gggg0...', '....0gg0....', '.....00.....', '............', '............'],
  c_smoke: ['............', '.....00.....', '....0330....', '...000000...', '..04444440..', '.0444444440.', '.0444444440.', '.0444444440.', '.0444444440.', '..04444440..', '...000000...', '............'],
  c_stun: ['............', '.....00.....', '....0mm0....', '...000000...', '..0ffffff0..', '.0fff0ffff0.', '.0ff0m0fff0.', '.0fff0ffff0.', '.0ffffffff0.', '..0ffffff0..', '...000000...', '............'],
  c_incendiary: ['............', '.....00.....', '....0ll0....', '...000000...', '..0llllll0..', '.0lll0llll0.', '.0ll0k0lll0.', '.0lll0llll0.', '.0llllllll0.', '..0llllll0..', '...000000...', '............'],
  c_heartbloom: ['............', '.....h......', '....hih.....', '...hiqih....', '..hiiqiih...', '...hiqih....', '....hih.....', '.....a......', '....0a0.....', '....0a0.....', '....000.....', '............'],
  mt_scrap: ['............', '...0....0...', '..0v0..0v0..', '..0vv00vv0..', '.0vvvvvvvv0.', '.0vuvvvvuv0.', '..0vvvvvv0..', '...0vvvv0...', '....0000....', '............', '............', '............'],
  mt_cloth: ['............', '............', '.00000......', '0888880.....', '088888800...', '.0888888800.', '..0888888880', '...08888880.', '....088880..', '.....0000...', '............', '............'],
  mt_bone: ['............', '.00.........', '0550........', '0555000.....', '.055555000..', '..0555555500', '....0555550.', '......05550.', '.......0550.', '........00..', '............', '............'],
  mt_fiber: ['............', '..0...0.....', '.0a0.0a0....', '.0a0.0a0....', '..0a0a0.....', '...0a0......', '...0a0......', '..0a0a0.....', '.0a0.0a0....', '.0a0.0a0....', '..0...0.....', '............'],
  mt_powder: ['............', '............', '....00......', '...0ss0.....', '..0ssss0....', '..0ssss0....', '.0ssssss0...', '.0ssssss0...', '0ssssssss0..', '0ssssssss0..', '.00000000...', '............'],
  mt_circuit: ['............', '.0000000000.', '0h00000000h0', '0h0hhhhhh0h0', '0h0h0000h0h0', '0h0h0mm0h0h0', '0h0h0mm0h0h0', '0h0h0000h0h0', '0h0hhhhhh0h0', '0h00000000h0', '.0000000000.', '............'],
  mt_crystal: ['............', '.....0......', '....0p0.....', '....0p0.....', '...0ppp0....', '...0p#p0....', '..0ppppp0...', '..0ppppp0...', '..0ppppp0...', '...0ppp0....', '....000.....', '............'],
  mt_void: ['............', '....0000....', '...088880...', '..08o88o80..', '..0888888o..', '..088#8880..', '..0o888880..', '..08o88o80..', '...088880...', '....0000....', '............', '............'],
  mt_heart_seed: ['............', '.....00.....', '....0hh0....', '...0hihh0...', '...0hiqh0...', '...0hihh0...', '....0hh0....', '.....aa.....', '.....0a0....', '.....00.....', '............', '............'],
  // Rework materials
  mt_scrap_parts: ['............', '..0....0....', '.0v0..0v0...', '.0vv00vv0...', '0vvvvvvvv0..', '0vmmvvmmv0..', '.0vvvvvv0...', '..0vvvv0....', '...0000.....', '............', '............', '............'],
  mt_arcane_dust: ['............', '.....p......', '....p#p.....', '...ppppp....', '..pp#p#pp...', '...ppppp....', '....p#p.....', '.....p......', '............', '............', '............', '............'],
  mt_volatile_oil: ['............', '.....00.....', '....0ll0....', '...0llll0...', '..0llllll0..', '..0ll00ll0..', '..0llllll0..', '..0llllll0..', '...0llll0...', '....0000....', '............', '............'],
  mt_med: ['............', '....0000....', '...055550...', '..05k55k50..', '..055kk550..', '..055kk550..', '..05k55k50..', '..05555550..', '...000000...', '............', '............', '............'],
  mt_kevlar: ['............', '..0000000...', '.0ccccccc0..', '.0c0c0c0c0..', '.0ccccccc0..', '.0c0c0c0c0..', '.0ccccccc0..', '.0c0c0c0c0..', '.0ccccccc0..', '..0000000...', '............', '............'],
  mt_std_parts: ['............', '..0....0....', '.0u0..0u0...', '.0uu00uu0...', '0uuuuuuuu0..', '0uvvuuuvu0..', '.0uuuuuu0...', '..0uuuu0....', '...0000.....', '............', '............', '............'],
  mt_rune_stone: ['............', '....0000....', '...0cccc0...', '..0c0000c0..', '..0c0pp0c0..', '..0c0pp0c0..', '..0c0000c0..', '..0cccccc0..', '...0cccc0...', '....0000....', '............', '............'],
  mt_alloy: ['............', '...00000....', '..0vvvvv0...', '.0vvvvvvv0..', '.0vwwwwwv0..', '.0vvvvvvv0..', '.0vwwwwwv0..', '.0vvvvvvv0..', '..0vvvvv0...', '...00000....', '............', '............'],
  mt_prec_parts: ['............', '..0....0....', '.0w0..0w0...', '.0ww00ww0...', '0wwwwwwww0..', '0wmmwwmmw0..', '.0wwwwww0...', '..0wwww0....', '...0000.....', '............', '............', '............'],
  mt_servo: ['............', '....0000....', '...0vvvv0...', '..0v0000v0..', '..0v0mm0v0..', '..0v0mm0v0..', '..0v0000v0..', '..0vvvvvv0..', '...0vvvv0...', '....0000....', '............', '............'],
  mt_carbon: ['............', '..0000000...', '.011111110..', '.010101010..', '.011111110..', '.010101010..', '.011111110..', '.010101010..', '.011111110..', '..0000000...', '............', '............'],
  mt_master_parts: ['............', '..0....0....', '.0m0..0m0...', '.0mm00mm0...', '0mmmmmmmm0..', '0mwwmmwwm0..', '.0mmmmmm0...', '..0mmmm0....', '...0000.....', '............', '............', '............'],
  mt_ai: ['............', '....0000....', '...0hhhh0...', '..0h0000h0..', '..0h0mm0h0..', '..0h0##0h0..', '..0h0mm0h0..', '..0h0000h0..', '...0hhhh0...', '....0000....', '............', '............'],
  mt_titan: ['............', '.....0......', '....0m0.....', '...0mmm0....', '..0m###m0...', '..0mmmmm0...', '..0m###m0...', '...0mmm0....', '....0m0.....', '.....0......', '............', '............'],
  mt_relic: ['............', '....0000....', '...0oooo0...', '..0oppppo0..', '..0op##po0..', '..0op##po0..', '..0oppppo0..', '..0oooooo0..', '...0oooo0...', '....0000....', '............', '............'],
  // Blueprint scrolls (Epic purple / Legendary gold) — unmistakable schematic sheet
  bp: ['............', '.0000000000.', '0pppppppppp0', '0p0p0p0p0pp0', '0pppppppppp0', '0p0000000pp0', '0p0fffff0pp0', '0p0f0f0f0pp0', '0p0fffff0pp0', '0pppppppppp0', '.0000000000.', '............'],
  bp_leg: ['............', '.0000000000.', '0mmmmmmmmmm0', '0m0m0m0m0mm0', '0mmmmmmmmmm0', '0m0000000mm0', '0m0nnnnn0mm0', '0m0n0n0n0mm0', '0m0nnnnn0mm0', '0mmmmmmmmmm0', '.0000000000.', '............'],
  a_light: ['............', '............', '............', '............', '..0m0.0m0...', '..0m0.0m0...', '..0m0.0m0...', '..0v0.0v0...', '..0v0.0v0...', '..000.000...', '............', '............'],
  a_shell: ['............', '............', '............', '..0k0.0k0...', '..0k0.0k0...', '..0k0.0k0...', '..0k0.0k0...', '..0m0.0m0...', '..0m0.0m0...', '..000.000...', '............', '............'],
  a_rifle: ['............', '............', '..0m0.0m0...', '..0m0.0m0...', '..0m0.0m0...', '..0m0.0m0...', '..0v0.0v0...', '..0v0.0v0...', '..0v0.0v0...', '..000.000...', '............', '............'],
  a_heavy: ['............', '............', '..0l0.0l0...', '..0l0.0l0...', '..0l0.0l0...', '..0v0.0v0...', '..0v0.0v0...', '..0v0.0v0...', '..0v0.0v0...', '..000.000...', '............', '............'],
  a_fuel: ['............', '....0000....', '...0kkkk0...', '..0kkkkkk0..', '..0kkkkkk0..', '..0kk00kk0..', '..0kk00kk0..', '..0kkkkkk0..', '..0kkkkkk0..', '...000000...', '............', '............'],
  a_grenade: ['............', '....0000....', '...0vvvv0...', '...0vvvv0...', '...0vvvv0...', '...0kkkk0...', '...0kkkk0...', '...0vvvv0...', '...0vvvv0...', '....0000....', '............', '............'],
  drone: ['............', '..00....00..', '.0uu0..0uu0.', '..0vv00vv0..', '...0vvvv0...', '..0vvkkvv0..', '..0vvkkvv0..', '...0vvvv0...', '..0vv00vv0..', '.0uu0..0uu0.', '..00....00..', '............'],
  key: ['............', '...0000.....', '..0mmmm0....', '..0m00m0....', '..0mmmm0....', '...0mm0.....', '...0mm0.....', '...0mmm0....', '...0mm0.....', '...0mmm0....', '...0000.....', '............'],
  key_hatch: ['............', '...0000.....', '..0zzzz0....', '..0z00z0....', '..0zzzz0....', '...0zz0.....', '...0zz0.....', '...0zzz0....', '...0zz0.....', '...0zzz0....', '...0000.....', '............'],
  mod_barrel: ['............', '............', '............', '............', '.0000000000.', '0vvvvvvvvvv0', '0vvuuuuuuvv0', '0vvvvvvvvvv0', '.0000000000.', '............', '............', '............'],
  mod_magazine: ['............', '............', '...00000....', '..0vvvvv0...', '..0v0v0v0...', '..0vvvvv0...', '..0v0v0v0...', '..0vvvvv0...', '..0v0v0v0...', '..0vvvvv0...', '...00000....', '............'],
  mod_scope: ['............', '............', '............', '..00000000..', '.0vvvvvvvv0.', '0vvf00000vv0', '0vvf0f0f0vv0', '.0vvvvvvvv0.', '..00000000..', '............', '............', '............'],
  mod_stock: ['............', '............', '............', '......0000..', '....00rrrr0.', '..00rrrrrr0.', '.0rrrrrrrr0.', '.0rrrr00000.', '.0rrr0......', '.00000......', '............', '............'],
  mod_grip: ['............', '............', '............', '....0000....', '....0rr0....', '....0rr0....', '....0rr0....', '....0rr0....', '...0rrrr0...', '...0rrrr0...', '...000000...', '............'],
  mod_toolmod: ['............', '............', '....0.......', '...0u0.0....', '..0u0u0u0...', '...0uuu0....', '....0u0.....', '...0uuu0....', '..0u0.0u0...', '.0u0...0....', '..0.........', '............'],
  rune: ['............', '....0000....', '...0cccc0...', '..0cc00cc0..', '..0c0pp0c0..', '..0c0pp0c0..', '..0cc00cc0..', '..0cccccc0..', '...0cccc0...', '....0000....', '............', '............'],
  lore: ['............', '..0000000...', '..0555555...', '..05115550..', '..05555550..', '..05111150..', '..05555550..', '..05111150..', '..05555550..', '..05111550..', '..00000000..', '............'],
  credit: ['............', '....0000....', '...0mmmm0...', '..0mm0mmm0..', '..0m0mm000..', '..0m0mm000..', '..0m0mm000..', '..0mm0mmm0..', '...0mmmm0...', '....0000....', '............', '............'],
};
