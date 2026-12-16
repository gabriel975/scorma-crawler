import { h, clear, ui } from './dom.js';
import { ITEMS } from '../data/items.js';
import { iconUrl } from '../gen/textures.js';

// Hold-Q radial quick-use wheel. Built from the consumables currently in the bag.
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
    this.items = items.slice(0, 8);
    this.hot = -1;
    const n = Math.max(1, this.items.length);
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
      p.setAttribute('class', 'seg' + (i < this.items.length ? '' : ' dead'));
      svg.appendChild(p);
      this.segs.push(p);
    }
    el.appendChild(svg);
    this.items.forEach((it, i) => {
      const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
      const d = ITEMS[it.id];
      el.appendChild(h('div.wi', { style: { left: `${150 + Math.cos(a) * 96}px`, top: `${150 + Math.sin(a) * 96}px` } }, h('img', { src: iconUrl(d.icon, 3) }), h('span', `x${it.charges ?? it.qty}`)));
    });
    this.center = h('div.wc', this.items.length ? 'Release Q to use' : 'No quick-use items');
    el.appendChild(this.center);
    ui().appendChild(el);
    this.el = el;
    void n;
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
      if (hot >= this.items.length) hot = -1;
    }
    if (hot !== this.hot) {
      this.hot = hot;
      this.segs.forEach((s, i) => s.classList.toggle('hot', i === hot));
      this.center.textContent = hot >= 0 ? ITEMS[this.items[hot].id].name : this.items.length ? 'Release Q to use' : 'No quick-use items';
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
