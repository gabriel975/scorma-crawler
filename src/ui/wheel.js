import { h, clear, ui } from './dom.js';
import { ITEMS } from '../data/items.js';
import { iconUrl } from '../gen/textures.js';

// Hold-Q radial quick-use wheel. Built only from equipped Quick Use slots
// (empty slots appear empty; bag/safe items never appear).
export const WHEEL_SLOTS = 8;
export const WHEEL_MAX_SLOTS = 9;
export const WHEEL_INNER = 52;
export const WHEEL_OUTER = 140;
export const WHEEL_ICON_R = 96;
export const WHEEL_SIZE = 300;

/**
 * Hit-test in SVG/viewBox space (origin at wheel center, +y down).
 * Returns slot index or -1. Matches the annular wedges drawn by Wheel.show.
 */
export function hitTestWheel(ux, uy, items, {
  slots = null,
  inner = WHEEL_INNER,
  outer = WHEEL_OUTER,
} = {}) {
  const dist = Math.hypot(ux, uy);
  if (dist < inner || dist > outer || !items.length) return -1;
  const count = slots ?? Math.max(WHEEL_SLOTS, Math.min(WHEEL_MAX_SLOTS, items.length));
  let a = Math.atan2(uy, ux) + Math.PI / 2;
  if (a < 0) a += Math.PI * 2;
  let hot = Math.round((a / (Math.PI * 2)) * count) % count;
  if (hot >= items.length || !items[hot]) return -1;
  return hot;
}

/** Client/page → SVG user units via the wheel SVG's screen CTM (or rect fallback). */
export function clientToWheelLocal(svg, el, clientX, clientY) {
  const ctm = svg?.getScreenCTM?.();
  if (ctm) {
    try {
      const pt = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
      return { x: pt.x, y: pt.y };
    } catch (_) {
      /* fall through */
    }
  }
  const rect = el.getBoundingClientRect();
  const scaleX = WHEEL_SIZE / Math.max(1e-6, rect.width);
  const scaleY = WHEEL_SIZE / Math.max(1e-6, rect.height);
  return {
    x: (clientX - (rect.left + rect.width / 2)) * scaleX,
    y: (clientY - (rect.top + rect.height / 2)) * scaleY,
  };
}

export class Wheel {
  constructor() {
    this.el = null;
    this.svg = null;
    this.items = [];
    this.slotCount = WHEEL_SLOTS;
    this.hot = -1;
  }

  get open() {
    return !!this.el;
  }

  show(items) {
    this.hide();
    // Preserve empty slots (null); support all active quick-use slots (up to 9).
    this.items = items.slice(0, WHEEL_MAX_SLOTS);
    const slotCount = Math.max(WHEEL_SLOTS, this.items.length);
    this.slotCount = slotCount;
    this.hot = -1;
    const el = h('div.wheel');
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', `${-WHEEL_SIZE / 2} ${-WHEEL_SIZE / 2} ${WHEEL_SIZE} ${WHEEL_SIZE}`);
    this.segs = [];
    for (let i = 0; i < slotCount; i++) {
      const a0 = ((i - 0.5) / slotCount) * Math.PI * 2 - Math.PI / 2;
      const a1 = ((i + 0.5) / slotCount) * Math.PI * 2 - Math.PI / 2;
      const R = WHEEL_OUTER;
      const r = WHEEL_INNER;
      const p = document.createElementNS(ns, 'path');
      const d = `M ${Math.cos(a0) * r} ${Math.sin(a0) * r} L ${Math.cos(a0) * R} ${Math.sin(a0) * R} A ${R} ${R} 0 0 1 ${Math.cos(a1) * R} ${Math.sin(a1) * R} L ${Math.cos(a1) * r} ${Math.sin(a1) * r} A ${r} ${r} 0 0 0 ${Math.cos(a0) * r} ${Math.sin(a0) * r} Z`;
      p.setAttribute('d', d);
      const inRange = i < this.items.length;
      const filled = inRange && this.items[i];
      p.setAttribute('class', 'seg' + (inRange ? (filled ? '' : ' empty') : ' dead'));
      svg.appendChild(p);
      this.segs.push(p);
    }
    el.appendChild(svg);
    this.svg = svg;
    this.items.forEach((it, i) => {
      const a = (i / slotCount) * Math.PI * 2 - Math.PI / 2;
      const style = {
        left: `${WHEEL_SIZE / 2 + Math.cos(a) * WHEEL_ICON_R}px`,
        top: `${WHEEL_SIZE / 2 + Math.sin(a) * WHEEL_ICON_R}px`,
      };
      if (!it) {
        el.appendChild(h('div.wi.empty', { style }, h('span.muted', '·')));
        return;
      }
      const d = ITEMS[it.id];
      el.appendChild(h('div.wi', { style }, h('img', { src: iconUrl(d.icon, 3) }), h('span', `x${it.charges ?? it.qty}`)));
    });
    const any = this.items.some(Boolean);
    this.center = h('div.wc', any ? 'Release Q to ready' : 'No quick-use items');
    el.appendChild(this.center);
    ui().appendChild(el);
    this.el = el;
  }

  /**
   * Hover/selection from viewport client coordinates.
   * Must be relative to the wheel's own on-screen geometry (not the Phaser canvas
   * center) — letterboxing makes those diverge whenever the window aspect ≠ 16:9.
   */
  update(clientX, clientY) {
    if (!this.el) return;
    const local = clientToWheelLocal(this.svg, this.el, clientX, clientY);
    const hot = hitTestWheel(local.x, local.y, this.items, { slots: this.slotCount });
    if (hot !== this.hot) {
      this.hot = hot;
      this.segs.forEach((s, i) => s.classList.toggle('hot', i === hot));
      const any = this.items.some(Boolean);
      this.center.textContent = hot >= 0 ? ITEMS[this.items[hot].id].name : any ? 'Release Q to ready' : 'No quick-use items';
    }
  }

  hide() {
    const sel = this.hot >= 0 ? this.items[this.hot] : null;
    if (this.el) {
      clear(this.el);
      this.el.remove();
    }
    this.el = null;
    this.svg = null;
    this.hot = -1;
    return sel;
  }
}
