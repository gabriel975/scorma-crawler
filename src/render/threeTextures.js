// Crisp 16x16 procedural pixel-art tile textures for the 3D dungeon world.
// Returns null safely in headless Node (no document), keeping Node unit tests dependency-free.

import * as THREE from 'three';

function shadeHex(hex, delta) {
  const n = parseInt(String(hex || '#6e7074').replace('#', ''), 16);
  const clamp = (v) => Math.max(0, Math.min(255, v));
  const r = clamp(((n >> 16) & 0xff) + delta);
  const g = clamp(((n >> 8) & 0xff) + delta);
  const b = clamp((n & 0xff) + delta);
  return `rgb(${r},${g},${b})`;
}

/**
 * Create a nearest-neighbor Three.js CanvasTexture for `floor`, `wall`, or `ceiling`.
 * Returns null when running without a DOM canvas (Node unit tests).
 */
export function createTileTexture(kind, colors = {}) {
  if (typeof document === 'undefined') return null;
  const size = 16;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const base = kind === 'floor'
    ? (colors.floor || '#4a4c50')
    : kind === 'ceiling'
      ? (colors.ceiling || '#2a2c30')
      : (colors.wall || '#6e7074');

  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  if (kind === 'wall') {
    // Running-bond stone bricks with crisp mortar lines
    ctx.fillStyle = shadeHex(base, -26);
    ctx.fillRect(0, 0, size, 1);
    ctx.fillRect(0, 8, size, 1);
    ctx.fillRect(0, 15, size, 1);
    ctx.fillRect(7, 1, 1, 7);
    ctx.fillRect(15, 1, 1, 7);
    ctx.fillRect(3, 9, 1, 6);
    ctx.fillRect(11, 9, 1, 6);
    // Top bevel highlights
    ctx.fillStyle = shadeHex(base, 18);
    ctx.fillRect(1, 1, 5, 1);
    ctx.fillRect(9, 1, 5, 1);
    ctx.fillRect(5, 9, 5, 1);
    // Subtle speckle grain
    ctx.fillStyle = shadeHex(base, -12);
    ctx.fillRect(2, 4, 2, 1);
    ctx.fillRect(10, 5, 2, 1);
    ctx.fillRect(6, 12, 2, 1);
    ctx.fillRect(13, 11, 1, 2);
  } else if (kind === 'floor') {
    // Flagstone slab border + subtle worn speckles
    const alt = colors.floorAlt || shadeHex(base, 10);
    ctx.fillStyle = shadeHex(base, -20);
    ctx.fillRect(0, 0, size, 1);
    ctx.fillRect(0, 0, 1, size);
    ctx.fillStyle = alt;
    ctx.fillRect(2, 2, 5, 5);
    ctx.fillRect(9, 9, 5, 5);
    ctx.fillStyle = shadeHex(base, 14);
    ctx.fillRect(1, 1, 6, 1);
    ctx.fillRect(8, 8, 6, 1);
    ctx.fillStyle = shadeHex(base, -10);
    ctx.fillRect(4, 11, 2, 1);
    ctx.fillRect(11, 3, 2, 1);
  } else {
    // Dark ceiling rafters / panel seams for clear overhead depth
    ctx.fillStyle = shadeHex(base, -16);
    ctx.fillRect(0, 0, size, 1);
    ctx.fillRect(0, 8, size, 1);
    ctx.fillRect(0, 0, 1, size);
    ctx.fillStyle = shadeHex(base, 14);
    ctx.fillRect(1, 1, size - 2, 1);
    ctx.fillRect(1, 9, size - 2, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  if (kind === 'wall') {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 2);
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Create a procedural grayscale PBR bump map (`CanvasTexture`) for `floor`, `wall`, or `ceiling`.
 * Mortar/seams are dark (recessed), stone faces are bright (raised). Safe no-op in Node.
 */
export function createTileBumpMap(kind) {
  if (typeof document === 'undefined') return null;
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#c8c8c8';
  ctx.fillRect(0, 0, size, size);

  if (kind === 'wall') {
    ctx.fillStyle = '#383838';
    ctx.fillRect(0, 0, size, 4);
    ctx.fillRect(0, 32, size, 4);
    ctx.fillRect(0, 60, size, 4);
    ctx.fillRect(28, 4, 4, 28);
    ctx.fillRect(60, 4, 4, 28);
    ctx.fillRect(12, 36, 4, 24);
    ctx.fillRect(44, 36, 4, 24);
    // Raised bevel highlights
    ctx.fillStyle = '#ececec';
    ctx.fillRect(2, 5, 24, 3);
    ctx.fillRect(34, 5, 24, 3);
    ctx.fillRect(18, 37, 24, 3);
  } else if (kind === 'floor') {
    ctx.fillStyle = '#404040';
    ctx.fillRect(0, 0, size, 3);
    ctx.fillRect(0, 0, 3, size);
    ctx.fillRect(31, 0, 2, size);
    ctx.fillRect(0, 31, size, 2);
    ctx.fillStyle = '#e0e0e0';
    ctx.fillRect(5, 5, 22, 22);
    ctx.fillRect(36, 36, 22, 22);
  } else {
    ctx.fillStyle = '#484848';
    ctx.fillRect(0, 0, size, 4);
    ctx.fillRect(0, 32, size, 4);
    ctx.fillRect(0, 0, 4, size);
  }

  // Subtle surface grit
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  for (let i = 0; i < 64; i++) {
    const x = (i * 19 + 7) % size;
    const y = (i * 31 + 11) % size;
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  if (kind === 'wall') {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 2);
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Create a procedural grayscale PBR roughness map (`CanvasTexture`).
 * Lighter values = rougher/matte; darker values = slightly smoother/damp highlights.
 */
export function createTileRoughnessMap(kind) {
  if (typeof document === 'undefined') return null;
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = kind === 'floor' ? '#b8b8b8' : kind === 'wall' ? '#d4d4d4' : '#e6e6e6';
  ctx.fillRect(0, 0, size, size);

  if (kind === 'floor') {
    // Slightly smoother damp patches on flagstones
    ctx.fillStyle = '#787878';
    ctx.fillRect(8, 10, 18, 14);
    ctx.fillRect(38, 36, 16, 18);
  } else if (kind === 'wall') {
    // Rougher mortar lines
    ctx.fillStyle = '#f2f2f2';
    ctx.fillRect(0, 0, size, 4);
    ctx.fillRect(0, 32, size, 4);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  if (kind === 'wall') {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 2);
  }
  tex.needsUpdate = true;
  return tex;
}

function applyPixelOutline(ctx, size, outlineColor = '#14121a') {
  const img = ctx.getImageData(0, 0, size, size);
  const data = img.data;
  const isOpaque = (x, y) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return false;
    return data[(y * size + x) * 4 + 3] > 20;
  };
  ctx.fillStyle = outlineColor;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (isOpaque(x, y)) continue;
      if (isOpaque(x - 1, y) || isOpaque(x + 1, y) || isOpaque(x, y - 1) || isOpaque(x, y + 1)) {
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
}

function makeSpriteCanvas(drawFn) {
  const size = 16;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, size, size);
  drawFn(ctx);
  applyPixelOutline(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function drawHumanoid(ctx, body, accent, eye = '#fff3b0') {
  // Head
  ctx.fillStyle = body;
  ctx.fillRect(5, 2, 6, 5);
  ctx.fillStyle = accent;
  ctx.fillRect(5, 1, 6, 1);
  // Eyes
  ctx.fillStyle = eye;
  ctx.fillRect(6, 4, 1, 1);
  ctx.fillRect(9, 4, 1, 1);
  // Torso
  ctx.fillStyle = body;
  ctx.fillRect(4, 7, 8, 5);
  ctx.fillStyle = accent;
  ctx.fillRect(6, 8, 4, 2);
  // Arms & legs
  ctx.fillStyle = shadeHex(body, -28);
  ctx.fillRect(2, 7, 2, 4);
  ctx.fillRect(12, 7, 2, 4);
  ctx.fillRect(5, 12, 2, 3);
  ctx.fillRect(9, 12, 2, 3);
}

function drawBoss(ctx, coreExposed) {
  // Broad horned silhouette
  ctx.fillStyle = '#6c162e';
  ctx.fillRect(2, 3, 12, 10);
  ctx.fillStyle = '#9c2240';
  ctx.fillRect(3, 4, 10, 8);
  // Horns
  ctx.fillStyle = '#e0c097';
  ctx.fillRect(1, 1, 2, 3);
  ctx.fillRect(13, 1, 2, 3);
  // Glowing eyes
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(4, 5, 2, 2);
  ctx.fillRect(10, 5, 2, 2);
  // Core chest plate
  ctx.fillStyle = coreExposed ? '#ff5c77' : '#3a0c18';
  ctx.fillRect(6, 8, 4, 3);
  if (coreExposed) {
    ctx.fillStyle = '#fff0f3';
    ctx.fillRect(7, 9, 2, 1);
  }
  // Base legs
  ctx.fillStyle = '#480d1e';
  ctx.fillRect(3, 13, 4, 2);
  ctx.fillRect(9, 13, 4, 2);
}

/**
 * Create a cached `textureFactory(kind, item)` for `ThreeEntityLayer`.
 * Uses `THREE.NearestFilter` pixel-art sprites and returns null safely in Node.
 */
export function createEntityTextureFactory() {
  const cache = new Map();
  return (kind, item) => {
    if (typeof document === 'undefined') return null;
    let key = 'prop';
    if (kind === 'enemies') {
      if (item?.isBoss || item?.boss) key = item?.coreExposed ? 'boss_core' : 'boss';
      else if (item?.isElite || item?.elite) key = 'elite';
      else key = 'enemy';
    } else if (kind === 'remotePlayers') {
      key = 'player';
    } else if (kind === 'pickups') {
      key = item?.credits ? 'pickup_credits' : 'pickup_item';
    } else if (kind === 'doors') {
      key = 'door';
    } else if (kind === 'props') {
      if (item?.kind === 'extract') key = item?.color === 0x58c45e ? 'extract_active' : 'extract';
      else if (item?.kind === 'vault' || item?.kind === 'armory' || item?.kind === 'arcane') key = 'container_rare';
      else key = 'container';
    }

    if (cache.has(key)) return cache.get(key);

    let tex = null;
    if (key === 'enemy') tex = makeSpriteCanvas((ctx) => drawHumanoid(ctx, '#c94040', '#8f2626'));
    else if (key === 'elite') tex = makeSpriteCanvas((ctx) => drawHumanoid(ctx, '#e6b83c', '#8c5e14', '#ffffff'));
    else if (key === 'boss') tex = makeSpriteCanvas((ctx) => drawBoss(ctx, false));
    else if (key === 'boss_core') tex = makeSpriteCanvas((ctx) => drawBoss(ctx, true));
    else if (key === 'player') tex = makeSpriteCanvas((ctx) => drawHumanoid(ctx, '#4db8cc', '#277080', '#ffffff'));
    else if (key === 'pickup_credits') {
      tex = makeSpriteCanvas((ctx) => {
        ctx.fillStyle = '#e0a82e';
        ctx.fillRect(4, 4, 8, 8);
        ctx.fillStyle = '#ffe07a';
        ctx.fillRect(5, 5, 6, 6);
        ctx.fillStyle = '#b07814';
        ctx.fillRect(7, 6, 2, 4);
      });
    } else if (key === 'pickup_item') {
      tex = makeSpriteCanvas((ctx) => {
        ctx.fillStyle = '#47a86b';
        ctx.fillRect(4, 5, 8, 7);
        ctx.fillStyle = '#80ed99';
        ctx.fillRect(5, 6, 6, 5);
        ctx.fillStyle = '#c8f7d6';
        ctx.fillRect(6, 7, 2, 2);
      });
    } else if (key === 'door') {
      tex = makeSpriteCanvas((ctx) => {
        ctx.fillStyle = '#5c4033';
        ctx.fillRect(1, 0, 14, 16);
        ctx.fillStyle = '#8d6e63';
        ctx.fillRect(3, 2, 10, 12);
        ctx.fillStyle = '#402c22';
        ctx.fillRect(4, 3, 8, 4);
        ctx.fillRect(4, 9, 8, 4);
        ctx.fillStyle = '#ffd166';
        ctx.fillRect(11, 8, 1, 2);
      });
    } else if (key === 'container' || key === 'container_rare') {
      const rare = key === 'container_rare';
      tex = makeSpriteCanvas((ctx) => {
        ctx.fillStyle = rare ? '#8f6b18' : '#58585e';
        ctx.fillRect(2, 5, 12, 9);
        ctx.fillStyle = rare ? '#e0b844' : '#94949c';
        ctx.fillRect(3, 6, 10, 7);
        ctx.fillStyle = '#2e2e32';
        ctx.fillRect(2, 8, 12, 1);
        ctx.fillStyle = rare ? '#fff2a6' : '#d8d8de';
        ctx.fillRect(7, 7, 2, 3);
      });
    } else if (key === 'extract' || key === 'extract_active') {
      const active = key === 'extract_active';
      tex = makeSpriteCanvas((ctx) => {
        ctx.fillStyle = active ? '#2d8a34' : '#2a5f9e';
        ctx.fillRect(2, 2, 12, 12);
        ctx.fillStyle = active ? '#66e06e' : '#5caeff';
        ctx.fillRect(4, 4, 8, 8);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(7, 5, 2, 6);
        ctx.fillRect(5, 7, 6, 2);
      });
    }

    cache.set(key, tex);
    return tex;
  };
}

