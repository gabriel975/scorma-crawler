// @ts-check
/**
 * Held weapons, projectiles, and throwable flight sprites — dark gothic painted.
 */
import {
  ART_SCALE, INK, INK_WIDTH, DETAIL_WIDTH, GOTHIC, rgba, prepStroke, softShadow,
  rimHighlight, emissiveCore, fillGrad, fillRound, strokeInk, detailLine,
  poly, metaBox, ellipseBody, hatchGrain,
} from './common.js';

const HELD_KEYS = [
  'pistol', 'shotgun', 'rifle', 'flamer', 'launcher', 'melee', 'smg', 'carbine', 'heavy',
  'dual_pistol', 'burst', 'marksman', 'auto_shotgun', 'minigun', 'railgun', 'ricochet', 'harpoon',
  'storm', 'ember', 'rime', 'void', 'tremor', 'thorn', 'phase', 'fire', 'arcane', 'nature', 'lightning', 'earth',
];

/** Weathered blued steel / tarnished brass / dark wood stocks. */
const GUN_COLORS = {
  pistol: [GOTHIC.ironHi, GOTHIC.ironDark, GOTHIC.brass],
  shotgun: ['#8a4830', '#3a1810', GOTHIC.brass],
  rifle: ['#4a5a40', '#1a2818', GOTHIC.bone],
  flamer: ['#8a4030', GOTHIC.crimson, GOTHIC.brassHi],
  launcher: [GOTHIC.leatherHi, GOTHIC.leatherDark, GOTHIC.brass],
  melee: [GOTHIC.ironHi, GOTHIC.iron, GOTHIC.bone],
  smg: [GOTHIC.iron, GOTHIC.ironDark, '#8a9098'],
  carbine: ['#3a4a38', '#1a2418', '#7a9078'],
  heavy: [GOTHIC.iron, GOTHIC.obsidian, GOTHIC.brassHi],
  dual_pistol: [GOTHIC.ironHi, GOTHIC.ironDark, GOTHIC.crimsonHi],
  burst: [GOTHIC.ironHi, GOTHIC.ironDark, '#4a7088'],
  marksman: ['#4a5a40', '#1a2818', GOTHIC.bone],
  auto_shotgun: ['#8a4030', '#3a1010', GOTHIC.brassHi],
  minigun: [GOTHIC.ironHi, GOTHIC.ironDark, GOTHIC.brass],
  railgun: ['#4a7088', '#1a3040', '#a8c8d8'],
  ricochet: [GOTHIC.brassHi, GOTHIC.brassDark, '#c9a04a'],
  harpoon: ['#4a6058', '#1a2820', '#88a898'],
};

const MAGIC_COLORS = {
  storm: '#4a7088', ember: '#8a4030', rime: '#6a90a8', void: '#5a3a7a',
  tremor: GOTHIC.brass, thorn: GOTHIC.moss, phase: '#6a4a78', fire: '#8c2a18',
  arcane: '#6a4a88', nature: '#3a6a38', lightning: GOTHIC.brassHi, earth: GOTHIC.leather,
};

/**
 * Draw held gun into a 16×16 art box with the grip near Avatar origin (0.2, 0.5)
 * ≈ (3.2, 8) so rotation keeps the hand on the grip while the barrel aims +X.
 */
function drawGun(ctx, ox, oy, kind) {
  const s = ART_SCALE;
  const [hi, mid, accent] = GUN_COLORS[kind] || GUN_COLORS.pistol;
  // Grip anchor matches held sprite origin (0.2, 0.5).
  // No baked softShadow — it rotates into a blurry vertical streak beside the
  // player when aiming up/down (foot shadow already lives on Avatar).
  const gx = ox + 3.2 * s;
  const gy = oy + 8 * s;

  // Grip under the hand point
  fillRound(ctx, gx - 1.1 * s, gy + 0.4 * s, 2.2 * s, 4 * s, 0.45 * s, mid, INK_WIDTH);

  // Keep held silhouettes compact so up-aim doesn't tower above the helmet.
  const bodyW = kind === 'minigun' || kind === 'heavy' ? 8.5 * s
    : kind === 'smg' || kind === 'pistol' || kind === 'dual_pistol' ? 5.2 * s
      : 7.0 * s;
  // Receiver extends forward (+X) from the grip
  fillGrad(ctx, gx - 1.5 * s, gy - 2 * s, gx + bodyW, gy + 2 * s, hi, mid, '#2a2a34');
  fillRound(ctx, gx - 0.6 * s, gy - 1.5 * s, bodyW, 3.0 * s, 0.65 * s, ctx.fillStyle, INK_WIDTH);

  const barrelLen = kind === 'marksman' || kind === 'railgun' || kind === 'rifle' ? 4.2 * s
    : kind === 'shotgun' || kind === 'auto_shotgun' ? 3.2 * s
      : kind === 'pistol' || kind === 'dual_pistol' ? 2.2 * s : 3.4 * s;
  const barrelX = gx + bodyW * 0.85;
  fillRound(ctx, barrelX, gy - 0.65 * s, barrelLen, 1.3 * s, 0.35 * s, hi, INK_WIDTH);

  if (kind === 'shotgun' || kind === 'auto_shotgun') {
    fillRound(ctx, barrelX, gy + 0.55 * s, barrelLen * 0.9, 1.0 * s, 0.3 * s, mid, DETAIL_WIDTH);
  }
  if (kind === 'flamer') {
    emissiveCore(ctx, barrelX + barrelLen, gy, 2 * s, '#ff8c5a', 0.9);
  }
  if (kind === 'railgun') {
    emissiveCore(ctx, gx + bodyW * 0.45, gy - 0.2 * s, 1.6 * s, '#7fe3ff', 1);
  }
  if (kind === 'minigun') {
    for (let i = 0; i < 3; i++) {
      fillRound(ctx, barrelX, gy - 1.15 * s + i * 1.0 * s, barrelLen, 0.7 * s, 0.2 * s, hi, DETAIL_WIDTH);
    }
  }
  if (kind === 'launcher') {
    fillRound(ctx, gx + bodyW * 0.35, gy - 2.2 * s, 3.5 * s, 2.2 * s, 0.5 * s, mid, INK_WIDTH);
  }
  if (kind === 'harpoon') {
    poly(ctx, [
      [barrelX + barrelLen, gy],
      [barrelX + barrelLen + 2 * s, gy - 0.8 * s],
      [barrelX + barrelLen + 2 * s, gy + 0.8 * s],
    ], accent, INK_WIDTH);
  }
  if (kind === 'melee') {
    // Crowbar: handle at grip, hook forward
    fillGrad(ctx, gx - 1 * s, gy - 1 * s, gx + 10 * s, gy + 1 * s, '#e8eef8', '#8a9098', '#3a4048');
    fillRound(ctx, gx - 0.7 * s, gy - 0.85 * s, 10 * s, 1.7 * s, 0.4 * s, ctx.fillStyle, INK_WIDTH);
    fillRound(ctx, gx + 7.5 * s, gy - 3.2 * s, 1.6 * s, 3.4 * s, 0.4 * s, '#b0b8c8', INK_WIDTH);
  }
  detailLine(ctx, gx + 0.5 * s, gy - 0.15 * s, gx + bodyW * 0.7, gy - 0.15 * s, rgba(accent, 0.7), DETAIL_WIDTH);
  hatchGrain(ctx, gx - 0.6 * s, gy - 1.7 * s, bodyW + barrelLen * 0.45, 3.6 * s, 0.1, 2.8);
  rimHighlight(ctx, gx, gy - 0.5 * s, 3 * s, 1.4 * s, 0.22);
}

/**
 * Magic wand/staff — grip at origin (0.2, 0.5), shaft + orb forward along +X.
 */
function drawMagicHeld(ctx, ox, oy, kind) {
  const s = ART_SCALE;
  const col = MAGIC_COLORS[kind] || '#c98cff';
  const gx = ox + 3.2 * s;
  const gy = oy + 8 * s;
  // Shaft forward from grip
  fillRound(ctx, gx - 0.5 * s, gy - 0.65 * s, 9 * s, 1.3 * s, 0.4 * s, '#5a4030', INK_WIDTH);
  // Grip wrap
  fillRound(ctx, gx - 1.0 * s, gy - 1.1 * s, 2.4 * s, 2.2 * s, 0.45 * s, '#3a2818', INK_WIDTH);
  const orbX = gx + 9.2 * s;
  emissiveCore(ctx, orbX, gy, 3.0 * s, col, 1);
  const g = ctx.createRadialGradient(orbX - s, gy - 0.6 * s, 0, orbX, gy, 2.2 * s);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.4, col);
  g.addColorStop(1, rgba(col, 0.3));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(orbX, gy, 2.0 * s, 0, Math.PI * 2);
  ctx.fill();
  strokeInk(ctx, INK_WIDTH);
  prepStroke(ctx, DETAIL_WIDTH, rgba(col, 0.9));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(orbX + Math.cos(a) * 2.9 * s, gy + Math.sin(a) * 2.9 * s, 0.4 * s, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function heldDrawer(kind) {
  return (ctx, opts = {}) => {
    // Always draw into a full 16×16 box — ignore stub HELD row dimensions.
    const { ox, oy } = metaBox({ ...opts, w: 16, h: 16 }, 16, 16);
    if (MAGIC_COLORS[kind]) drawMagicHeld(ctx, ox, oy, kind);
    else drawGun(ctx, ox, oy, kind);
  };
}

function drawBulletLike(ctx, ox, oy, w, h, color, long = false) {
  const s = ART_SCALE;
  const cx = ox + (w * s) / 2;
  const cy = oy + (h * s) / 2;
  emissiveCore(ctx, cx, cy, Math.max(w, h) * s * 0.45, color, 0.8);
  fillGrad(ctx, cx - 2 * s, cy - s, cx + 2 * s, cy + s, '#ffffff', color, '#3a3040');
  if (long) {
    fillRound(ctx, cx - w * s * 0.4, cy - h * s * 0.25, w * s * 0.8, h * s * 0.5, h * s * 0.2, ctx.fillStyle, DETAIL_WIDTH);
  } else {
    ctx.beginPath();
    ctx.ellipse(cx, cy, Math.max(1.2, w * s * 0.35), Math.max(1.0, h * s * 0.35), 0, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, DETAIL_WIDTH);
  }
}

function drawProjectile(kind) {
  return (ctx, opts = {}) => {
    const defaults = {
      bullet: [4, 3, '#ffd35a', true],
      pellet: [2, 2, '#ffe08a', false],
      arrow: [7, 2, '#d8dde8', true],
      laser: [5, 2, '#7fe3ff', true],
      voidbolt: [4, 4, '#b06bff', false],
      fireball: [4, 4, '#ff8c5a', false],
      iceshard: [4, 4, '#a8e8ff', false],
      grenade: [5, 5, '#6a8a4a', false],
    };
    const [dw, dh, col, long] = defaults[kind] || defaults.bullet;
    const box = metaBox(opts, dw, dh);
    if (kind === 'grenade') {
      softShadow(ctx, box.ox, box.oy + box.H * 0.5, box.W, box.H * 0.4);
      ellipseBody(ctx, box.cx, box.cy, box.W * 0.38, box.H * 0.38, '#5a7a3a');
      fillRound(ctx, box.cx - box.W * 0.12, box.oy + box.H * 0.1, box.W * 0.24, box.H * 0.25, 0.2 * ART_SCALE, '#d8b25a', DETAIL_WIDTH);
      return;
    }
    if (kind === 'fireball') {
      emissiveCore(ctx, box.cx, box.cy, box.W * 0.45, '#ff8c5a', 1);
      ellipseBody(ctx, box.cx, box.cy, box.W * 0.32, box.H * 0.32, '#ffd35a');
      return;
    }
    if (kind === 'iceshard') {
      poly(ctx, [
        [box.cx, box.oy + box.H * 0.08],
        [box.cx + box.W * 0.35, box.cy],
        [box.cx, box.oy + box.H * 0.92],
        [box.cx - box.W * 0.35, box.cy],
      ], '#a8e8ff', INK_WIDTH);
      emissiveCore(ctx, box.cx, box.cy, box.W * 0.2, '#ffffff', 0.7);
      return;
    }
    if (kind === 'voidbolt') {
      emissiveCore(ctx, box.cx, box.cy, box.W * 0.45, '#b06bff', 1);
      ellipseBody(ctx, box.cx, box.cy, box.W * 0.28, box.H * 0.28, '#e8d0ff');
      return;
    }
    if (kind === 'arrow') {
      poly(ctx, [
        [box.ox + box.W * 0.1, box.cy],
        [box.ox + box.W * 0.75, box.cy - box.H * 0.35],
        [box.ox + box.W * 0.75, box.cy + box.H * 0.35],
      ], '#d8dde8', DETAIL_WIDTH);
      detailLine(ctx, box.ox + box.W * 0.15, box.cy, box.ox + box.W * 0.85, box.cy, '#8a9098', DETAIL_WIDTH);
      return;
    }
    drawBulletLike(ctx, box.ox, box.oy, box.w, box.h, col, long);
  };
}

function drawBurn(ctx, opts = {}) {
  const box = metaBox(opts, 4, 4);
  const frame = box.frame % 3;
  const col = ['#ffd35a', '#ff8c5a', '#ff6b3a'][frame];
  emissiveCore(ctx, box.cx, box.cy, box.W * (0.35 + frame * 0.08), col, 1);
  for (let i = 0; i < 3; i++) {
    const a = -Math.PI / 2 + (i - 1) * 0.5;
    poly(ctx, [
      [box.cx, box.cy + box.H * 0.2],
      [box.cx + Math.cos(a) * box.W * 0.35, box.cy - box.H * (0.25 + frame * 0.08)],
      [box.cx + Math.cos(a + 0.4) * box.W * 0.15, box.cy + box.H * 0.05],
    ], col, DETAIL_WIDTH);
  }
}

function drawThrowable(kind) {
  const colors = {
    c_flare: '#ff8c5a',
    c_frag: '#6a8a4a',
    c_smoke: '#9fa7b3',
    c_stun: '#7fe3ff',
    c_incendiary: '#ff6b3a',
  };
  return (ctx, opts = {}) => {
    const box = metaBox(opts, 12, 12);
    const col = colors[kind] || '#c9c6d4';
    softShadow(ctx, box.ox + box.W * 0.15, box.oy + box.H * 0.65, box.W * 0.7, box.H * 0.25);
    if (kind === 'c_flare') {
      fillRound(ctx, box.cx - box.W * 0.12, box.cy - box.H * 0.35, box.W * 0.24, box.H * 0.7, box.W * 0.08, '#d8dde8', INK_WIDTH);
      emissiveCore(ctx, box.cx, box.cy - box.H * 0.35, box.W * 0.28, col, 1);
    } else if (kind === 'c_smoke') {
      ellipseBody(ctx, box.cx, box.cy, box.W * 0.28, box.H * 0.32, '#6a7080');
      emissiveCore(ctx, box.cx, box.cy - box.H * 0.1, box.W * 0.22, col, 0.5);
    } else if (kind === 'c_stun') {
      ellipseBody(ctx, box.cx, box.cy, box.W * 0.3, box.H * 0.3, '#3a6a9a');
      emissiveCore(ctx, box.cx, box.cy, box.W * 0.25, col, 1);
      prepStroke(ctx, DETAIL_WIDTH, col);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(box.cx + Math.cos(a) * box.W * 0.18, box.cy + Math.sin(a) * box.H * 0.18);
        ctx.lineTo(box.cx + Math.cos(a) * box.W * 0.38, box.cy + Math.sin(a) * box.H * 0.38);
        ctx.stroke();
      }
    } else {
      // frag / incendiary can
      ellipseBody(ctx, box.cx, box.cy + box.H * 0.05, box.W * 0.28, box.H * 0.32, kind === 'c_incendiary' ? '#8c3a20' : '#4a6a30');
      fillRound(ctx, box.cx - box.W * 0.12, box.oy + box.H * 0.18, box.W * 0.24, box.H * 0.2, box.W * 0.06, '#d8b25a', DETAIL_WIDTH);
      emissiveCore(ctx, box.cx, box.cy, box.W * 0.18, col, 0.6);
    }
  };
}

/** @type {Record<string, Function>} */
export const WEAPON_DRAWERS = {};
for (const k of HELD_KEYS) WEAPON_DRAWERS[`held_${k}`] = heldDrawer(k);
for (const k of ['bullet', 'pellet', 'arrow', 'laser', 'voidbolt', 'fireball', 'iceshard', 'grenade']) {
  WEAPON_DRAWERS[k] = drawProjectile(k);
}
WEAPON_DRAWERS.burn = drawBurn;
for (const k of ['c_flare', 'c_frag', 'c_smoke', 'c_stun', 'c_incendiary']) {
  WEAPON_DRAWERS[k] = drawThrowable(k);
}
