import { el, clear, btn, fieldRow, colorInput, raidScene } from '../util.js';
import { setTextureOverride, applyTextureOverrides, getEditorState, getTextureFrames } from '../store.js';

const KEYS = [
  'player_down', 'player_up', 'player_side', 'player_downed',
  'crate', 'barrel', 'chest', 'bones', 'mushroom', 'glowshroom', 'urn', 'pillar', 'candles',
  'minecart', 'scrap', 'root', 'pod', 'lamp_post', 'rail', 'generator', 'lift', 'hatch', 'gate',
  'vault_door', 'zombie', 'drone', 'turret', 'hound', 'wraith', 'bullet', 'fireball',
];

export function renderPixelTab(root) {
  clear(root);
  let key = KEYS[0];
  let tool = 'pencil';
  let color = '#ffffff';
  let zoom = 12;
  let undo = [];
  let redo = [];
  let frames = null;
  let pixels = null;
  let painting = false;
  const canvas = el('canvas', { class: 'ed-preview', style: { width: '100%', maxHeight: '360px' } });
  const colorEl = colorInput(color, (c) => { color = c; });
  const sel = el('select', { onChange: (e) => { key = e.target.value; load(); } },
    ...KEYS.map((k) => el('option', { value: k }, k)));

  root.append(
    el('div', { class: 'ed-muted' }, 'Edit generated textures. Overrides stored as PNG data URLs (with spritesheet frames when present). Drag to paint; eyedropper updates the swatch.'),
    el('div', { class: 'ed-row' }, sel, btn('Reload', load), btn('Apply live', () => {
      commit();
      const s = raidScene() || window.__scorma?.game?.scene?.getScene?.('Boot') || window.__scorma?.game?.scene?.scenes?.[0];
      if (s) applyTextureOverrides(s);
    }, 'primary')),
    el('div', { class: 'ed-row' },
      ...['pencil', 'eraser', 'fill', 'eyedropper'].map((t) => btn(t, () => { tool = t; })),
      colorEl,
      btn('Undo', () => {
        if (!undo.length) return;
        redo.push(clonePixels(pixels));
        pixels = undo.pop();
        paint();
      }),
      btn('Redo', () => {
        if (!redo.length) return;
        undo.push(clonePixels(pixels));
        pixels = redo.pop();
        paint();
      }),
    ),
    fieldRow('Zoom', (() => {
      const i = el('input', { type: 'range', min: '4', max: '24', value: String(zoom) });
      i.addEventListener('input', () => { zoom = Number(i.value); paint(); });
      return i;
    })()),
    canvas,
    btn('Save override', () => { commit(); }, 'primary'),
  );

  function applyAt(ev) {
    if (!pixels) return;
    const { x, y } = pos(ev);
    if (tool === 'eyedropper') {
      const i = (y * pixels.w + x) * 4;
      color = '#' + [0, 1, 2].map((o) => pixels.data[i + o].toString(16).padStart(2, '0')).join('');
      colorEl.value = color;
      return;
    }
    if (tool === 'fill') {
      pushUndo();
      flood(x, y, parseColor(color));
      paint();
      return;
    }
    stamp(x, y, tool === 'eraser' ? [0, 0, 0, 0] : parseColor(color));
    paint();
  }

  canvas.addEventListener('pointerdown', (ev) => {
    if (!pixels) return;
    canvas.setPointerCapture?.(ev.pointerId);
    painting = tool !== 'eyedropper' && tool !== 'fill';
    if (painting) pushUndo();
    applyAt(ev);
  });
  canvas.addEventListener('pointermove', (ev) => {
    if (!painting || !pixels || ev.buttons !== 1) return;
    applyAt(ev);
  });
  canvas.addEventListener('pointerup', () => { painting = false; });
  canvas.addEventListener('pointercancel', () => { painting = false; });

  function pos(ev) {
    const rect = canvas.getBoundingClientRect();
    const sx = canvas.width / rect.width;
    const sy = canvas.height / rect.height;
    return {
      x: Math.max(0, Math.min(pixels.w - 1, Math.floor(((ev.clientX - rect.left) * sx) / zoom))),
      y: Math.max(0, Math.min(pixels.h - 1, Math.floor(((ev.clientY - rect.top) * sy) / zoom))),
    };
  }

  function parseColor(hex) {
    const h = hex.replace('#', '');
    const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
  }

  function stamp(x, y, rgba) {
    const i = (y * pixels.w + x) * 4;
    pixels.data[i] = rgba[0]; pixels.data[i + 1] = rgba[1]; pixels.data[i + 2] = rgba[2]; pixels.data[i + 3] = rgba[3];
  }

  function flood(sx, sy, rgba) {
    const w = pixels.w, h = pixels.h, d = pixels.data;
    const i0 = (sy * w + sx) * 4;
    const target = [d[i0], d[i0 + 1], d[i0 + 2], d[i0 + 3]];
    if (target.every((v, i) => v === rgba[i])) return;
    const stack = [[sx, sy]];
    const seen = new Set();
    while (stack.length) {
      const [x, y] = stack.pop();
      const k = y * w + x;
      if (seen.has(k) || x < 0 || y < 0 || x >= w || y >= h) continue;
      const i = k * 4;
      if (!(d[i] === target[0] && d[i + 1] === target[1] && d[i + 2] === target[2] && d[i + 3] === target[3])) continue;
      seen.add(k);
      stamp(x, y, rgba);
      stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
  }

  function clonePixels(p) {
    return { w: p.w, h: p.h, data: new Uint8ClampedArray(p.data) };
  }

  function pushUndo() {
    undo.push(clonePixels(pixels));
    if (undo.length > 30) undo.shift();
    redo = [];
  }

  function paint() {
    if (!pixels) return;
    canvas.width = pixels.w * zoom;
    canvas.height = pixels.h * zoom;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const img = new ImageData(new Uint8ClampedArray(pixels.data), pixels.w, pixels.h);
    const off = document.createElement('canvas');
    off.width = pixels.w; off.height = pixels.h;
    off.getContext('2d').putImageData(img, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(off, 0, 0, canvas.width, canvas.height);
  }

  function commit() {
    if (!pixels) return;
    const off = document.createElement('canvas');
    off.width = pixels.w; off.height = pixels.h;
    off.getContext('2d').putImageData(new ImageData(pixels.data, pixels.w, pixels.h), 0, 0);
    const dataUrl = off.toDataURL('image/png');
    const scene = window.__scorma?.game?.scene?.scenes?.find((sc) => sc.textures?.exists(key));
    const liveFrames = scene ? getTextureFrames(scene, key) : null;
    setTextureOverride(key, dataUrl, frames || liveFrames);
  }

  async function load() {
    undo = [];
    redo = [];
    frames = null;
    const existing = getEditorState().textures[key];
    if (existing) {
      const dataUrl = typeof existing === 'string' ? existing : existing.dataUrl;
      frames = typeof existing === 'object' ? (existing.frames || null) : null;
      const img = new Image();
      await new Promise((res) => { img.onload = res; img.src = dataUrl; });
      const off = document.createElement('canvas');
      off.width = img.width; off.height = img.height;
      const ctx = off.getContext('2d');
      ctx.drawImage(img, 0, 0);
      pixels = { w: img.width, h: img.height, data: ctx.getImageData(0, 0, img.width, img.height).data };
      paint();
      return;
    }
    const scene = window.__scorma?.game?.scene?.scenes?.find((sc) => sc.textures?.exists(key));
    if (scene?.textures?.exists(key)) {
      const tex = scene.textures.get(key);
      frames = getTextureFrames(scene, key);
      const src = tex.getSourceImage();
      const off = document.createElement('canvas');
      off.width = src.width; off.height = src.height;
      const ctx = off.getContext('2d');
      try { ctx.drawImage(src, 0, 0); } catch (e) { /* tainted */ }
      pixels = { w: src.width, h: src.height, data: ctx.getImageData(0, 0, src.width, src.height).data };
      paint();
      return;
    }
    pixels = { w: 16, h: 16, data: new Uint8ClampedArray(16 * 16 * 4) };
    paint();
  }

  load();
}
