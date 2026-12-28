/**
 * Minimal Canvas2D stub for Node unit tests (no native canvas dependency).
 * Tracks pixel writes coarsely so canvasPixelDiffRatio can compare drawings.
 */

class Grad {
  constructor() { this.stops = []; }
  addColorStop(o, c) { this.stops.push([o, c]); }
}

function parseColor(c) {
  if (!c || typeof c !== 'string') return [0, 0, 0, 255];
  if (c.startsWith('#')) {
    const h = c.slice(1);
    const full = h.length === 3 ? h.split('').map((x) => x + x).join('') : h.slice(0, 6);
    const n = parseInt(full, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
  }
  const m = c.match(/rgba?\(([^)]+)\)/);
  if (m) {
    const p = m[1].split(',').map((x) => Number(x.trim()));
    return [p[0] | 0, p[1] | 0, p[2] | 0, p[3] == null ? 255 : Math.round(p[3] * 255)];
  }
  return [128, 128, 128, 255];
}

class Ctx {
  constructor(canvas) {
    this.canvas = canvas;
    this.fillStyle = '#000';
    this.strokeStyle = '#000';
    this.lineWidth = 1;
    this.lineJoin = 'miter';
    this.lineCap = 'butt';
    this.globalCompositeOperation = 'source-over';
    this._path = [];
    this._hasPath = false;
    this._ox = 0;
    this._oy = 0;
    /** @type {{ ox: number, oy: number }[]} */
    this._xfStack = [];
  }

  _tx(x) {
    return x + this._ox;
  }

  _ty(y) {
    return y + this._oy;
  }

  createLinearGradient() { return new Grad(); }
  createRadialGradient() { return new Grad(); }

  beginPath() { this._path = []; this._hasPath = true; }
  closePath() { this._path.push(['z']); }
  moveTo(x, y) { this._path.push(['m', this._tx(x), this._ty(y)]); }
  lineTo(x, y) { this._path.push(['l', this._tx(x), this._ty(y)]); }
  arc(x, y, r) {
    const tx = this._tx(x);
    const ty = this._ty(y);
    this._path.push(['a', tx, ty, r]);
    this._stamp(tx - r, ty - r, r * 2, r * 2);
  }
  ellipse(x, y, rx, ry) {
    const tx = this._tx(x);
    const ty = this._ty(y);
    this._path.push(['e', tx, ty, rx, ry]);
    this._stamp(tx - rx, ty - ry, rx * 2, ry * 2);
  }
  arcTo(x1, y1, x2, y2) {
    this._path.push(['l', this._tx(x1), this._ty(y1)]);
    this._path.push(['l', this._tx(x2), this._ty(y2)]);
  }
  bezierCurveTo(cp1x, cp1y, cp2x, cp2y, x, y) {
    const tx = this._tx(x);
    const ty = this._ty(y);
    this._path.push(['b', tx, ty]);
    this._stamp(tx - 2, ty - 2, 4, 4);
  }
  quadraticCurveTo(cpx, cpy, x, y) {
    const tx = this._tx(x);
    const ty = this._ty(y);
    this._path.push(['q', tx, ty]);
    this._stamp(tx - 2, ty - 2, 4, 4);
  }
  scale() {}
  translate(dx, dy = 0) {
    this._ox += dx;
    this._oy += dy;
  }
  rotate() {}
  setTransform() {}
  transform() {}
  rect(x, y, w, h) { this._path.push(['r', this._tx(x), this._ty(y), w, h]); }
  strokeRect(x, y, w, h) { this._stamp(this._tx(x), this._ty(y), w, h, true); }
  fillRect(x, y, w, h) { this._stamp(this._tx(x), this._ty(y), w, h); }
  clearRect(x, y, w, h) {
    const data = this.canvas._data;
    const W = this.canvas.width;
    const x0 = this._tx(x);
    const y0 = this._ty(y);
    for (let yy = Math.max(0, y0 | 0); yy < Math.min(this.canvas.height, (y0 + h) | 0); yy++) {
      for (let xx = Math.max(0, x0 | 0); xx < Math.min(W, (x0 + w) | 0); xx++) {
        const i = (yy * W + xx) * 4;
        data[i] = data[i + 1] = data[i + 2] = data[i + 3] = 0;
      }
    }
  }

  fill() {
    // Approximate fill by stamping path bounds (roundRect uses moveTo/arcTo).
    if (!this._hasPath) return;
    let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
    let stamped = false;
    for (const p of this._path) {
      if (p[0] === 'r') { this._stamp(p[1], p[2], p[3], p[4]); stamped = true; }
      if (p[0] === 'a') { this._stamp(p[1] - p[3], p[2] - p[3], p[3] * 2, p[3] * 2); stamped = true; }
      if (p[0] === 'e') { this._stamp(p[1] - p[3], p[2] - p[4], p[3] * 2, p[4] * 2); stamped = true; }
      if (p[0] === 'm' || p[0] === 'l' || p[0] === 'b' || p[0] === 'q') {
        minX = Math.min(minX, p[1]); minY = Math.min(minY, p[2]);
        maxX = Math.max(maxX, p[1]); maxY = Math.max(maxY, p[2]);
      }
    }
    if (!stamped && minX !== Infinity) {
      this._stamp(minX, minY, Math.max(2, maxX - minX), Math.max(2, maxY - minY));
    }
  }

  _strokeSegment(x1, y1, x2, y2) {
    const lw = Math.max(1, this.lineWidth || 1);
    const dx = x2 - x1;
    const dy = y2 - y1;
    const steps = Math.max(Math.abs(dx), Math.abs(dy), 1);
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const x = x1 + dx * t;
      const y = y1 + dy * t;
      this._stamp(x - lw / 2, y - lw / 2, lw, lw, true);
    }
  }

  stroke() {
    let stamped = false;
    let cx = 0;
    let cy = 0;
    let hasMove = false;
    for (const p of this._path) {
      if (p[0] === 'a') { this._stamp(p[1] - p[3], p[2] - p[3], p[3] * 2, p[3] * 2, true); stamped = true; }
      if (p[0] === 'e') { this._stamp(p[1] - p[3], p[2] - p[4], p[3] * 2, p[4] * 2, true); stamped = true; }
      if (p[0] === 'r') { this._stamp(p[1], p[2], p[3], p[4], true); stamped = true; }
      if (p[0] === 'm') {
        cx = p[1]; cy = p[2]; hasMove = true;
      } else if (p[0] === 'l' && hasMove) {
        this._strokeSegment(cx, cy, p[1], p[2]);
        cx = p[1]; cy = p[2];
        stamped = true;
      } else if (p[0] === 'b' || p[0] === 'q') {
        this._strokeSegment(cx, cy, p[1], p[2]);
        cx = p[1]; cy = p[2];
        stamped = true;
      }
    }
    if (!stamped) {
      let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
      for (const p of this._path) {
        if (p[0] === 'm' || p[0] === 'l' || p[0] === 'b' || p[0] === 'q') {
          minX = Math.min(minX, p[1]); minY = Math.min(minY, p[2]);
          maxX = Math.max(maxX, p[1]); maxY = Math.max(maxY, p[2]);
        }
      }
      if (minX !== Infinity) {
        this._stamp(minX, minY, Math.max(2, maxX - minX), Math.max(2, maxY - minY), true);
      }
    }
  }

  save() {
    this._xfStack.push({ ox: this._ox, oy: this._oy });
  }
  restore() {
    const s = this._xfStack.pop();
    if (s) {
      this._ox = s.ox;
      this._oy = s.oy;
    }
  }
  clip() {}
  drawImage() {}

  _stamp(x, y, w, h, stroke = false) {
    const style = stroke ? this.strokeStyle : this.fillStyle;
    const col = style && style.stops ? parseColor(style.stops[0]?.[1] || '#888') : parseColor(style);
    const data = this.canvas._data;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(W, Math.ceil(x + Math.max(1, w)));
    const y1 = Math.min(H, Math.ceil(y + Math.max(1, h)));
    for (let yy = y0; yy < y1; yy++) {
      for (let xx = x0; xx < x1; xx++) {
        const i = (yy * W + xx) * 4;
        // Simple over
        const a = col[3] / 255;
        data[i] = Math.round(data[i] * (1 - a) + col[0] * a);
        data[i + 1] = Math.round(data[i + 1] * (1 - a) + col[1] * a);
        data[i + 2] = Math.round(data[i + 2] * (1 - a) + col[2] * a);
        data[i + 3] = Math.min(255, data[i + 3] + col[3]);
      }
    }
  }

  getImageData(sx, sy, sw, sh) {
    const W = this.canvas.width;
    const out = new Uint8ClampedArray(sw * sh * 4);
    const src = this.canvas._data;
    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        const si = ((sy + y) * W + (sx + x)) * 4;
        const di = (y * sw + x) * 4;
        out[di] = src[si]; out[di + 1] = src[si + 1]; out[di + 2] = src[si + 2]; out[di + 3] = src[si + 3];
      }
    }
    return { data: out, width: sw, height: sh };
  }

  putImageData(img, dx = 0, dy = 0) {
    const W = this.canvas.width;
    const src = img.data;
    const sw = img.width;
    const sh = img.height;
    const dst = this.canvas._data;
    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        const si = (y * sw + x) * 4;
        const di = ((dy + y) * W + (dx + x)) * 4;
        dst[di] = src[si]; dst[di + 1] = src[si + 1]; dst[di + 2] = src[si + 2]; dst[di + 3] = src[si + 3];
      }
    }
  }
}

export function createCanvas(width, height) {
  const canvas = {
    width,
    height,
    _data: new Uint8ClampedArray(width * height * 4),
    getContext() {
      if (!this._ctx) this._ctx = new Ctx(this);
      return this._ctx;
    },
  };
  return canvas;
}
