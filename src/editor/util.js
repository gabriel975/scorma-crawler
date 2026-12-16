export function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'class') n.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(n.style, v);
    else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2).toLowerCase(), v);
    else if (v != null) n.setAttribute(k, v);
  }
  for (const c of kids.flat()) {
    if (c == null || c === false) continue;
    n.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
  }
  return n;
}

export function clear(n) {
  while (n.firstChild) n.removeChild(n.firstChild);
}

export function raidScene() {
  return window.__scorma?.game?.scene?.getScene?.('Raid');
}

export function fieldRow(label, input) {
  return el('div', { class: 'ed-row' }, el('label', {}, label), input);
}

export function numInput(value, onChange, { min, max, step } = {}) {
  const i = el('input', { type: 'number', value: String(value) });
  if (min != null) i.min = min;
  if (max != null) i.max = max;
  if (step != null) i.step = step;
  i.addEventListener('change', () => onChange(Number(i.value)));
  return i;
}

export function textInput(value, onChange, { live = false } = {}) {
  const i = el('input', { type: 'text', value: value ?? '' });
  i.addEventListener(live ? 'input' : 'change', () => onChange(i.value));
  return i;
}

export function colorInput(value, onChange) {
  const i = el('input', { type: 'color', value: /^#[0-9a-fA-F]{6}$/.test(value) ? value : '#ffffff' });
  i.addEventListener('input', () => onChange(i.value));
  return i;
}

export function btn(label, onClick, cls = '') {
  return el('button', { class: `ed-btn ${cls}`, onClick }, label);
}

export const TILE_COLORS = {
  0: '#4a3d31', 1: '#2e2620', 2: '#1c2a33', 3: '#c08a3a', 4: '#ffd35a', 5: '#6b593a', 6: '#564838', 7: '#7a6450',
};

export function drawLevel(canvas, level, scale = 2) {
  if (!level) return;
  const w = level.w;
  const h = level.h;
  canvas.width = w * scale;
  canvas.height = h * scale;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      ctx.fillStyle = TILE_COLORS[level.grid[y * w + x]] || '#000';
      ctx.fillRect(x * scale, y * scale, scale, scale);
    }
  const mark = (x, y, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(x * scale, y * scale, scale, scale);
  };
  for (const s of level.spawns || []) mark(s[0], s[1], '#4aa3ff');
  for (const e of level.extracts || []) mark(e.x, e.y, e.type === 'hatch' ? '#7fd0ff' : e.type === 'lift' ? '#7cf09a' : '#ffd35a');
  if (level.generator) mark(level.generator.x, level.generator.y, '#ff7a2e');
  for (const c of level.containers || []) mark(c.x, c.y, '#c9a062');
  for (const e of level.enemies || []) mark(Math.floor(e.x), Math.floor(e.y), e.boss ? '#e03b3b' : '#ff8b8b');
}
