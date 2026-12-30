// @ts-check
import { isTouchPrimaryDevice } from './touch/touchDevice.js';
import { bindVirtualJoystick } from './touch/virtualJoystick.js';
import { setRaidTouchActive } from './touch/raidTouchState.js';
import { auditRaidTouchLayout, layoutRaidTouchControls } from './raidTouchLayout.js';

/**
 * @typedef {object} TouchCombatSnapshot
 * @property {number} mx
 * @property {number} my
 * @property {number} aimX
 * @property {number} aimY
 * @property {boolean} fire
 * @property {boolean} fireJust
 * @property {boolean} melee
 * @property {boolean} meleeJust
 * @property {boolean} sprint
 * @property {boolean} dodgeJust
 * @property {boolean} reloadJust
 * @property {boolean} swapJust
 * @property {boolean} interact
 * @property {boolean} interactJust
 * @property {boolean} ability1
 * @property {boolean} ability2
 * @property {boolean} ability3
 * @property {number | null} quickSlotJust
 * @property {boolean} wheelHeld
 * @property {boolean} suppressPhaserPointer
 */

function btn(label, cls = '') {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = `raid-touch-btn ${cls}`.trim();
  el.textContent = label;
  return el;
}

function joy() {
  const el = document.createElement('div');
  el.className = 'raid-touch-joystick';
  el.innerHTML = '<div class="touch-joystick-knob"></div>';
  return el;
}

export function shouldMountRaidTouchControls() {
  return isTouchPrimaryDevice();
}

export class RaidTouchControls {
  /** @param {import('../scenes/RaidScene.js').default} scene */
  constructor(scene) {
    this.scene = scene;
    this.root = null;
    this.enabled = false;
    this.playing = false;
    this.move = { x: 0, y: 0 };
    this.aim = { x: 0, y: 0 };
    this._fire = false;
    this._prevFire = false;
    this._melee = false;
    this._prevMelee = false;
    this._sprint = false;
    this._interact = false;
    this._interactJust = false;
    this._interactDownAt = 0;
    this._wheel = false;
    this._just = /** @type {Record<string, boolean>} */ ({});
    this._joyBindings = [];
    this._resize = () => this.scheduleLayout();
    this._canvasTouchBlock = (e) => {
      if (this.playing) e.preventDefault();
    };
  }

  mount() {
    if (!shouldMountRaidTouchControls() || this.root) return false;
    const root = document.createElement('div');
    root.className = 'raid-touch-controls is-hidden';
    this.root = root;
    this.els = {
      root,
      moveJoy: joy(),
      aimJoy: joy(),
      fire: btn('Fire', 'is-fire'),
      melee: btn('Bash', ''),
      interact: btn('Use', 'is-interact'),
      dodge: btn('Dodge', ''),
      sprint: btn('Run', ''),
      reload: btn('Rld', ''),
      swap: btn('Swap', ''),
      wheel: btn('Wheel', ''),
      inv: btn('Inv', ''),
      map: btn('Map', ''),
      pause: btn('|||', ''),
      quick1: btn('Q1', ''),
      quick2: btn('Q2', ''),
      quick3: btn('Q3', ''),
      ab1: btn('Z', ''),
      ab2: btn('X', ''),
      ab3: btn('C', ''),
    };
    const fill = document.createElement('div');
    fill.className = 'fill-bar';
    this.els.interact.appendChild(fill);
    this.interactFill = fill;

    for (const el of Object.values(this.els)) {
      if (el && el !== root) root.appendChild(el);
    }
    document.body.appendChild(root);

    this._joyBindings.push(bindVirtualJoystick(this.els.moveJoy, (v) => { this.move = v; }));
    this._joyBindings.push(bindVirtualJoystick(this.els.aimJoy, (v) => { this.aim = v; }));

    this._bindHold(this.els.fire, 'fire');
    this._bindHold(this.els.melee, 'melee');
    this._bindHold(this.els.sprint, 'sprint');
    this._bindHold(this.els.wheel, 'wheel');

    this._bindTap(this.els.dodge, 'dodge');
    this._bindTap(this.els.reload, 'reload');
    this._bindTap(this.els.swap, 'swap');
    this._bindTap(this.els.quick1, 'quick1');
    this._bindTap(this.els.quick2, 'quick2');
    this._bindTap(this.els.quick3, 'quick3');
    this._bindTap(this.els.ab1, 'ab1');
    this._bindTap(this.els.ab2, 'ab2');
    this._bindTap(this.els.ab3, 'ab3');

    this._bindInteract(this.els.interact);

    this.els.inv.addEventListener('pointerdown', (e) => this._menuTap(e, () => this._toggleInventory()));
    this.els.map.addEventListener('pointerdown', (e) => this._menuTap(e, () => this._toggleMap()));
    this.els.pause.addEventListener('pointerdown', (e) => this._menuTap(e, () => this.scene.handleEsc?.()));

    root.classList.add('is-playing');
    document.body.classList.add('raid-touch-playing');
    const canvas = this.scene.game?.canvas;
    canvas?.addEventListener('touchstart', this._canvasTouchBlock, { passive: false });
    canvas?.addEventListener('touchmove', this._canvasTouchBlock, { passive: false });

    window.addEventListener('resize', this._resize);
    this.enabled = true;
    setRaidTouchActive(true);
    this.scheduleLayout();
    return true;
  }

  destroy() {
    if (!this.root) return;
    setRaidTouchActive(false);
    this.enabled = false;
    window.removeEventListener('resize', this._resize);
    const canvas = this.scene.game?.canvas;
    canvas?.removeEventListener('touchstart', this._canvasTouchBlock);
    canvas?.removeEventListener('touchmove', this._canvasTouchBlock);
    document.body.classList.remove('raid-touch-playing');
    this.root.remove();
    this.root = null;
    this._joyBindings = [];
  }

  layoutNow() {
    if (!this.root || this.root.classList.contains('is-hidden')) return;
    layoutRaidTouchControls(this.els);
    if (typeof window !== 'undefined') {
      window.__scormaTouchLayoutAudit = () => auditRaidTouchLayout();
    }
  }

  scheduleLayout() {
    if (!this.root) return;
    if (this._layRaf) cancelAnimationFrame(this._layRaf);
    this._layRaf = requestAnimationFrame(() => {
      this._layRaf = 0;
      this.layoutNow();
    });
  }

  setPlaying(on) {
    this.playing = !!on;
    if (!this.root) return;
    this.root.classList.toggle('is-hidden', !this.playing);
    if (this.playing) this.scheduleLayout();
  }

  /** @param {number} progress 0..1 */
  setInteractHoldProgress(progress) {
    if (this.interactFill) {
      this.interactFill.style.height = `${Math.round(Math.max(0, Math.min(1, progress)) * 100)}%`;
    }
  }

  _menuTap(e, fn) {
    e.preventDefault();
    e.stopPropagation();
    fn();
  }

  _toggleInventory() {
    const s = this.scene;
    if (s.finished || s.spectating || s.paused) return;
    s.raidInv?.toggle();
    s.blockCombatInput?.();
  }

  _toggleMap() {
    const s = this.scene;
    if (s.finished || s.spectating) return;
    s.hud?.toggleBigMap?.();
    s.blockCombatInput?.();
  }

  _bindHold(el, key) {
    const down = (e) => {
      e.preventDefault();
      e.stopPropagation();
      el.classList.add('is-down');
      if (key === 'fire') this._fire = true;
      else if (key === 'melee') this._melee = true;
      else if (key === 'sprint') this._sprint = true;
      else if (key === 'wheel') this._wheel = true;
    };
    const up = (e) => {
      el.classList.remove('is-down');
      if (key === 'fire') this._fire = false;
      else if (key === 'melee') this._melee = false;
      else if (key === 'sprint') this._sprint = false;
      else if (key === 'wheel') this._wheel = false;
      if (e?.type === 'pointerup' || e?.type === 'pointercancel') {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('pointerleave', (e) => { if (e.buttons === 0) up(e); });
  }

  _bindTap(el, key) {
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      el.classList.add('is-down');
      this._just[key] = true;
    });
    const up = (e) => {
      el.classList.remove('is-down');
      e.preventDefault();
      e.stopPropagation();
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  }

  _bindInteract(el) {
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      el.classList.add('is-down');
      this._interact = true;
      this._interactDownAt = performance.now();
    });
    const up = (e) => {
      e.preventDefault();
      e.stopPropagation();
      el.classList.remove('is-down');
      const held = performance.now() - this._interactDownAt;
      if (held < 220) this._interactJust = true;
      this._interact = false;
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('pointerleave', (e) => { if (e.buttons === 0) up(e); });
  }

  _takeJust(key) {
    if (this._just[key]) {
      this._just[key] = false;
      return true;
    }
    return false;
  }

  /**
   * Per-frame combat snapshot for gatherInput / wheelInput.
   * @param {{ x: number, y: number }} me
   * @returns {TouchCombatSnapshot | null}
   */
  consumeCombat(me) {
    if (!this.enabled || !this.playing) return null;

    const aimLen = Math.hypot(this.aim.x, this.aim.y);
    let aimX = me.x + 120;
    let aimY = me.y;
    if (aimLen > 0.15) {
      aimX = me.x + (this.aim.x / aimLen) * 160;
      aimY = me.y + (this.aim.y / aimLen) * 160;
    }

    const fireJust = this._fire && !this._prevFire;
    const meleeJust = this._melee && !this._prevMelee;
    this._prevFire = this._fire;
    this._prevMelee = this._melee;

    let quickSlotJust = null;
    if (this._takeJust('quick1')) quickSlotJust = 0;
    else if (this._takeJust('quick2')) quickSlotJust = 1;
    else if (this._takeJust('quick3')) quickSlotJust = 2;

    const out = {
      mx: this.move.x,
      my: this.move.y,
      aimX,
      aimY,
      fire: this._fire,
      fireJust,
      melee: this._melee,
      meleeJust,
      sprint: this._sprint,
      dodgeJust: this._takeJust('dodge'),
      reloadJust: this._takeJust('reload'),
      swapJust: this._takeJust('swap'),
      interact: this._interact,
      interactJust: this._interactJust,
      ability1: this._takeJust('ab1'),
      ability2: this._takeJust('ab2'),
      ability3: this._takeJust('ab3'),
      quickSlotJust,
      wheelHeld: this._wheel,
      suppressPhaserPointer: true,
    };
    this._interactJust = false;
    return out;
  }

  syncRaidState(scene) {
    const me = scene.me;
    const play = !scene.finished
      && !scene.spectating
      && me
      && !me.dead
      && !me.extracted
      && !me.downed;
    this.setPlaying(play);
  }
}

export { isRaidTouchActive } from './touch/raidTouchState.js';