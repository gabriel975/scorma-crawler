import { h, clear, ui } from './dom.js';
import { ITEMS } from '../data/items.js';
import { iconUrl } from '../gen/textures.js';

// Hold-Q radial quick-use wheel. Built only from equipped Quick Use slots
// (empty slots appear empty; bag/safe items never appear).
export class Wheel {
  constructor() {
    this.el = null;
    this.items = [];
    this.hot = -1;
  }

  get open() {
    return !!this.el;
  }

  show(items) {
    this.hide();
    // Preserve empty slots (null); truncate to 8 wedges max.
    this.items = items.slice(0, 8);
    this.hot = -1;
    const el = h('div.wheel');
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '-150 -150 300 300');
    this.segs = [];
    for (let i = 0; i < 8; i++) {
      const a0 = ((i - 0.5) / 8) * Math.PI * 2 - Math.PI / 2;
      const a1 = ((i + 0.5) / 8) * Math.PI * 2 - Math.PI / 2;
      const R = 140;
      const r = 52;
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
    this.items.forEach((it, i) => {
      const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
      const style = { left: `${150 + Math.cos(a) * 96}px`, top: `${150 + Math.sin(a) * 96}px` };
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

  // dx, dy: pointer offset from the screen center in CSS pixels.
  update(dx, dy) {
    if (!this.el) return;
    const dist = Math.hypot(dx, dy);
    let hot = -1;
    if (dist > 28 && this.items.length) {
      let a = Math.atan2(dy, dx) + Math.PI / 2;
      if (a < 0) a += Math.PI * 2;
      hot = Math.round((a / (Math.PI * 2)) * 8) % 8;
      if (hot >= this.items.length || !this.items[hot]) hot = -1;
    }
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
    this.hot = -1;
    return sel;
  }
}
