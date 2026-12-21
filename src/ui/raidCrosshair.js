/**
 * Tactical raid crosshair: DOM overlay locked to the OS pointer.
 * Pure helpers are exported for unit tests; RaidCrosshair owns DOM/cursor state.
 */

export const CROSSHAIR = {
  GAP_MIN: 3,
  GAP_MAX: 16,
  ARM: 7,
  DOT: 1.5,
  RELOAD_R: 14,
  BLOOM_PER_SHOT: 0.38,
  BLOOM_DECAY: 2.8,
  BLOOM_MAX: 1,
  HIT_MS: 110,
};

/** Whether the custom reticle should replace the OS cursor. */
export function shouldShowRaidCrosshair(state = {}) {
  if (!state.raidActive) return false;
  if (!state.pointerInside) return false;
  if (state.finished || state.spectating) return false;
  if (state.paused || state.inventoryOpen || state.wheelOpen) return false;
  if (state.overlayOpen || state.deathPanel || state.bigMap) return false;
  if (state.dead || state.extracted) return false;
  return true;
}

/**
 * Convert weapon spread (degrees) + fire bloom into a tidy reticle half-gap in CSS px.
 * Bloom is 0–1; higher values open the gap slightly after recent shots.
 */
export function clampSpreadGap(spreadDeg = 0, bloom = 0) {
  const b = Math.max(0, Math.min(CROSSHAIR.BLOOM_MAX, bloom));
  const spread = Math.max(0, Number(spreadDeg) || 0);
  const bloomMul = 1 + b * 0.9;
  const raw = CROSSHAIR.GAP_MIN + Math.min(28, spread) * 0.42 * bloomMul;
  return Math.max(CROSSHAIR.GAP_MIN, Math.min(CROSSHAIR.GAP_MAX, raw));
}

export function stepBloom(bloom = 0, dt = 0, fired = false) {
  let b = Math.max(0, Number(bloom) || 0);
  if (fired) b += CROSSHAIR.BLOOM_PER_SHOT;
  b -= CROSSHAIR.BLOOM_DECAY * Math.max(0, dt);
  return Math.max(0, Math.min(CROSSHAIR.BLOOM_MAX, b));
}

export function crosshairGeometry({ spreadDeg = 0, bloom = 0, reloadProgress = 0 } = {}) {
  const gap = clampSpreadGap(spreadDeg, bloom);
  const reload = Math.max(0, Math.min(1, Number(reloadProgress) || 0));
  return {
    gap,
    arm: CROSSHAIR.ARM,
    dot: CROSSHAIR.DOT,
    reloadR: CROSSHAIR.RELOAD_R,
    reloadProgress: reload,
    reloading: reload > 0 && reload < 1,
  };
}

const NS = 'http://www.w3.org/2000/svg';

function svgEl(name, attrs = {}) {
  const el = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

export class RaidCrosshair {
  constructor() {
    this.el = null;
    this.arms = null;
    this.dot = null;
    this.reloadArc = null;
    this.hitEl = null;
    this.bloom = 0;
    this.px = 0;
    this.py = 0;
    // Assume inside until mouseleave/blur; deploy clicks leave the pointer over the game.
    this.pointerInside = typeof document === 'undefined' ? true : document.hasFocus();
    this.visible = false;
    this.hitUntil = 0;
    this._mounted = false;
    this._onMove = (e) => {
      this.px = e.clientX;
      this.py = e.clientY;
      this.pointerInside = true;
    };
    this._onLeave = () => {
      this.pointerInside = false;
    };
  }

  mount() {
    if (this._mounted) return;
    this._mounted = true;
    const root = document.createElement('div');
    root.className = 'raid-crosshair';
    root.setAttribute('aria-hidden', 'true');
    root.hidden = true;

    const svg = svgEl('svg', { viewBox: '-24 -24 48 48', width: '48', height: '48' });
    // Shadow pass (dark outline) then light cyan/white ticks.
    const gShadow = svgEl('g', { class: 'xh-shadow' });
    const gLight = svgEl('g', { class: 'xh-light' });
    this.arms = { shadow: [], light: [] };
    for (const dir of ['n', 's', 'e', 'w']) {
      const s = svgEl('line', { class: `xh-arm xh-${dir}`, 'stroke-linecap': 'square' });
      const l = svgEl('line', { class: `xh-arm xh-${dir}`, 'stroke-linecap': 'square' });
      gShadow.appendChild(s);
      gLight.appendChild(l);
      this.arms.shadow.push(s);
      this.arms.light.push(l);
    }
    this.dot = {
      shadow: svgEl('circle', { class: 'xh-dot', cx: 0, cy: 0, r: CROSSHAIR.DOT + 0.6 }),
      light: svgEl('circle', { class: 'xh-dot', cx: 0, cy: 0, r: CROSSHAIR.DOT }),
    };
    gShadow.appendChild(this.dot.shadow);
    gLight.appendChild(this.dot.light);

    const circ = 2 * Math.PI * CROSSHAIR.RELOAD_R;
    this.reloadArc = svgEl('circle', {
      class: 'xh-reload',
      cx: 0,
      cy: 0,
      r: CROSSHAIR.RELOAD_R,
      fill: 'none',
      'stroke-dasharray': String(circ),
      'stroke-dashoffset': String(circ),
      transform: 'rotate(-90)',
      visibility: 'hidden',
    });
    svg.appendChild(gShadow);
    svg.appendChild(this.reloadArc);
    svg.appendChild(gLight);

    this.hitEl = svgEl('g', { class: 'xh-hit', visibility: 'hidden' });
    this.hitEl.appendChild(svgEl('line', { x1: -5, y1: -5, x2: -2, y2: -2 }));
    this.hitEl.appendChild(svgEl('line', { x1: 5, y1: -5, x2: 2, y2: -2 }));
    this.hitEl.appendChild(svgEl('line', { x1: -5, y1: 5, x2: -2, y2: 2 }));
    this.hitEl.appendChild(svgEl('line', { x1: 5, y1: 5, x2: 2, y2: 2 }));
    svg.appendChild(this.hitEl);

    root.appendChild(svg);
    this.el = root;
    // Mount outside #ui so inventory/menu pointer-events rules never capture the reticle.
    (document.getElementById('app') || document.body).appendChild(root);

    window.addEventListener('pointermove', this._onMove, { passive: true });
    window.addEventListener('pointerdown', this._onMove, { passive: true });
    document.documentElement.addEventListener('mouseleave', this._onLeave);
    window.addEventListener('blur', this._onLeave);
  }

  destroy() {
    if (!this._mounted) return;
    this._mounted = false;
    window.removeEventListener('pointermove', this._onMove);
    window.removeEventListener('pointerdown', this._onMove);
    document.documentElement.removeEventListener('mouseleave', this._onLeave);
    window.removeEventListener('blur', this._onLeave);
    this.setCursorHidden(false);
    this.el?.remove();
    this.el = null;
    this.arms = null;
    this.dot = null;
    this.reloadArc = null;
    this.hitEl = null;
    this.visible = false;
    this.bloom = 0;
  }

  pulseHit() {
    this.hitUntil = (typeof performance !== 'undefined' ? performance.now() : Date.now()) + CROSSHAIR.HIT_MS;
  }

  setCursorHidden(hidden) {
    const game = document.getElementById('game');
    const app = document.getElementById('app');
    if (hidden) {
      game?.classList.add('raid-cursor-none');
      app?.classList.add('raid-cursor-none');
    } else {
      game?.classList.remove('raid-cursor-none');
      app?.classList.remove('raid-cursor-none');
    }
  }

  /**
   * @param {object} state combat / overlay flags + weapon feedback
   * @param {number} [dt] seconds
   */
  sync(state = {}, dt = 0) {
    if (!this._mounted) this.mount();
    const centered = !!state.centered;
    const show = shouldShowRaidCrosshair({
      ...state,
      pointerInside: centered ? true : (this.pointerInside && state.pointerInside !== false),
    });
    this.bloom = stepBloom(this.bloom, dt, !!(show && state.fired));
    const geom = crosshairGeometry({
      spreadDeg: state.spreadDeg || 0,
      bloom: this.bloom,
      reloadProgress: state.reloadProgress || 0,
    });

    if (show !== this.visible) {
      this.visible = show;
      this.el.hidden = !show;
      this.setCursorHidden(show);
    } else if (show) {
      this.setCursorHidden(true);
    } else {
      this.setCursorHidden(false);
    }

    if (!show) return;

    if (centered) {
      this.el.style.transform = 'translate(50vw, 50vh) translate(-50%, -50%)';
    } else {
      this.el.style.transform = `translate(${this.px}px, ${this.py}px) translate(-50%, -50%)`;
    }
    this._layoutArms(geom.gap, geom.arm);

    const circ = 2 * Math.PI * geom.reloadR;
    if (state.reloading) {
      this.reloadArc.setAttribute('visibility', 'visible');
      this.reloadArc.setAttribute('stroke-dashoffset', String(circ * (1 - geom.reloadProgress)));
    } else {
      this.reloadArc.setAttribute('visibility', 'hidden');
      this.reloadArc.setAttribute('stroke-dashoffset', String(circ));
    }

    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const hitOn = now < this.hitUntil;
    this.hitEl.setAttribute('visibility', hitOn ? 'visible' : 'hidden');
    this.el.classList.toggle('hit', hitOn);
  }

  _layoutArms(gap, arm) {
    const dirs = [
      { x1: 0, y1: -gap - arm, x2: 0, y2: -gap }, // n
      { x1: 0, y1: gap, x2: 0, y2: gap + arm }, // s
      { x1: gap, y1: 0, x2: gap + arm, y2: 0 }, // e
      { x1: -gap - arm, y1: 0, x2: -gap, y2: 0 }, // w
    ];
    for (let i = 0; i < 4; i++) {
      const d = dirs[i];
      for (const line of [this.arms.shadow[i], this.arms.light[i]]) {
        line.setAttribute('x1', d.x1);
        line.setAttribute('y1', d.y1);
        line.setAttribute('x2', d.x2);
        line.setAttribute('y2', d.y2);
      }
    }
  }
}
