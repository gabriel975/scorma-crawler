import { el, clear, btn, fieldRow, colorInput, raidScene } from '../util.js';
import { setTextureOverride, applyTextureOverrides, getEditorState } from '../store.js';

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
  let pixels = null; // {w,h,data:Uint8ClampedArray}
  const canvas = el('canvas', { class: 'ed-preview', style: { width: '100%', maxHeight: '360px' } });
  const sel = el('select', { onChange: (e) => { key = e.target.value; load(); } },
    ...KEYS.map((k) => el('option', { value: k }, k)));

  root.append(
    el('div', { class: 'ed-muted' }, 'Edit generated textures. Overrides stored as PNG data URLs in the export.'),
    el('div', { class: 'ed-row' }, sel, btn('Reload', load), btn('Apply live', () => {
      commit();
      const s = raidScene() || window.__scorma?.game?.scene?.getScene?.('Boot');
      if (s) applyTextureOverrides(s);
      else applyTextureOverrides(window.__scorma?.game?.scene?.scenes?.[0]);
    }, 'primary')),
    el('div', { class: 'ed-row' },
      ...['pencil', 'eraser', 'fill', 'eyedropper'].map((t) => btn(t, () => { tool = t; })),
      colorInput(color, (c) => { color = c; }),
      btn('Undo', () => { if (undo.length) { pixels = undo.pop(); paint(); } }),
    ),
    fieldRow('Zoom', (() => {
      const i = el('input', { type: 'range', min: '4', max: '24', value: String(zoom) });
      i.addEventListener('input', () => { zoom = Number(i.value); paint(); });
      return i;
    })()),
    canvas,
    btn('Save override', () => { commit(); }, 'primary'),
  );

  canvas.addEventListener('pointerdown', (ev) => {
    if (!pixels) return;
    const { x, y } = pos(ev);
    pushUndo();
    if (tool === 'eyedropper') {
      const i = (y * pixels.w + x) * 4;
      color = '#' + [0, 1, 2].map((o) => pixels.data[i + o].toString(16).padStart(2, '0')).join('');
    } else if (tool === 'fill') flood(x, y, parseColor(color));
    else stamp(x, y, tool === 'eraser' ? [0, 0, 0, 0] : parseColor(color));
    paint();
  });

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

  function pushUndo() {
    undo.push({ w: pixels.w, h: pixels.h, data: new Uint8ClampedArray(pixels.data) });
    if (undo.length > 30) undo.shift();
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
    setTextureOverride(key, off.toDataURL('image/png'));
  }

  async function load() {
    undo = [];
    const existing = getEditorState().textures[key];
    if (existing) {
      const img = new Image();
      await new Promise((res) => { img.onload = res; img.src = existing; });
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
      const src = tex.getSourceImage();
      const off = document.createElement('canvas');
      off.width = src.width; off.height = src.height;
      const ctx = off.getContext('2d');
      try { ctx.drawImage(src, 0, 0); } catch (e) { /* tainted */ }
      pixels = { w: src.width, h: src.height, data: ctx.getImageData(0, 0, src.width, src.height).data };
      paint();
      return;
    }
    // blank 16x16
    pixels = { w: 16, h: 16, data: new Uint8ClampedArray(16 * 16 * 4) };
    paint();
  }

  load();
}
