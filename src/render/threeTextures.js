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
  tex.needsUpdate = true;
  return tex;
}
