// @ts-check
import { isPhoneHudViewport } from './raidHudLayout.js';

const BTN = 44;
const JOY = 88;
const FIRE = 48;
const GAP = 6;
const PAD = 8;
const INTERACT = 50;

/** @typedef {{ left: number, top: number, right: number, bottom: number, label?: string }} LayoutRect */

function safeInset() {
  const s = typeof getComputedStyle !== 'undefined' ? getComputedStyle(document.documentElement) : null;
  const st = (prop) => parseFloat(s?.getPropertyValue(prop) || '0') || 0;
  return {
    top: st('env(safe-area-inset-top)') || st('safe-area-inset-top'),
    bottom: st('env(safe-area-inset-bottom)') || st('safe-area-inset-bottom'),
    left: st('env(safe-area-inset-left)') || st('safe-area-inset-left'),
    right: st('env(safe-area-inset-right)') || st('safe-area-inset-right'),
  };
}

/** @param {string} sel */
function hudRect(sel) {
  const el = document.querySelector(sel);
  if (!el || getComputedStyle(el).display === 'none') return null;
  const b = el.getBoundingClientRect();
  if (b.width < 2 || b.height < 2) return null;
  return { left: b.left, top: b.top, right: b.right, bottom: b.bottom };
}

/**
 * HUD regions touch controls must not cover.
 * @returns {LayoutRect[]}
 */
export function measureTouchForbiddenZones() {
  const zones = [];
  const add = (r, label) => {
    if (r) zones.push({ ...r, label });
  };
  add(hudRect('.hud .hud-tl .minimap'), 'minimap');
  add(hudRect('.hud .hud-bl'), 'vitals');
  add(hudRect('.hud .hud-br'), 'weapons');
  add(hudRect('.hud .hud-top'), 'timer');
  add(hudRect('.hud .hud-tr'), 'hazard');
  add(hudRect('#ui.hud-phone-layout .msgs'), 'msgs');
  add(hudRect('#ui.hud-phone-layout .log'), 'log');
  add(hudRect('.prompt-row'), 'prompt');
  const boss = document.querySelector('.boss-under-timer');
  if (boss && getComputedStyle(boss).display !== 'none') {
    const b = boss.getBoundingClientRect();
    if (b.height > 4) add({ left: b.left, top: b.top, right: b.right, bottom: b.bottom }, 'boss');
  }
  return zones;
}

/** @param {LayoutRect} a @param {LayoutRect} b @param {number} [pad] */
function overlaps(a, b, pad = 4) {
  return !(a.right + pad < b.left || a.left - pad > b.right || a.bottom + pad < b.top || a.top - pad > b.bottom);
}

/** @param {LayoutRect} r @param {number} vw @param {number} vh @param {{ top: number, bottom: number, left: number, right: number }} inset */
function inViewport(r, vw, vh, inset) {
  return r.left >= inset.left - 1
    && r.top >= inset.top - 1
    && r.right <= vw - inset.right + 1
    && r.bottom <= vh - inset.bottom + 1;
}

/**
 * @param {HTMLElement} el
 * @param {number} left
 * @param {number} top
 * @param {number} w
 * @param {number} h
 */
function placeAbs(el, left, top, w, h) {
  el.style.position = 'absolute';
  el.style.left = `${Math.round(left)}px`;
  el.style.top = `${Math.round(top)}px`;
  el.style.right = 'auto';
  el.style.bottom = 'auto';
  el.style.width = `${Math.round(w)}px`;
  el.style.height = `${Math.round(h)}px`;
}

/**
 * @param {Record<string, HTMLElement | null>} els
 */
export function layoutRaidTouchControls(els) {
  const root = els.root;
  if (!root || root.classList.contains('is-hidden')) return;
  if (!isPhoneHudViewport()) {
    root.classList.add('is-hidden');
    return;
  }
  root.classList.remove('is-hidden');

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const inset = safeInset();
  const landscape = typeof matchMedia !== 'undefined'
    && matchMedia('(max-height: 520px) and (orientation: landscape)').matches;
  const forbid = measureTouchForbiddenZones();
  const bl = hudRect('.hud .hud-bl');
  const br = hudRect('.hud .hud-br');
  const minimap = hudRect('.hud .hud-tl .minimap');
  const hudTop = hudRect('.hud .hud-top');
  const hazard = hudRect('.hud .hud-tr');

  const bottomChromeTop = Math.min(bl?.top ?? vh, br?.top ?? vh);
  const stickBottom = bottomChromeTop - GAP;
  const stickTop = stickBottom - JOY;

  const moveLeft = inset.left + PAD;
  const aimLeft = vw - inset.right - PAD - JOY;
  placeAbs(els.moveJoy, moveLeft, stickTop, JOY, JOY);
  placeAbs(els.aimJoy, aimLeft, stickTop, JOY, JOY);

  const fireLeft = aimLeft - GAP - FIRE;
  const fireTop = stickTop + (JOY - FIRE) / 2;
  placeAbs(els.fire, fireLeft, fireTop, FIRE, FIRE);

  const menuX = vw - inset.right - PAD - BTN;
  let menuY = inset.top + PAD;
  const headerFloor = Math.max(hudTop?.bottom ?? 0, hazard?.bottom ?? 0, inset.top + 36);
  menuY = Math.max(menuY, headerFloor + GAP);
  for (const b of [els.pause, els.map, els.inv]) {
    if (b) {
      placeAbs(b, menuX, menuY, BTN, BTN);
      menuY += BTN + 4;
    }
  }

  const interactTop = stickTop - INTERACT - GAP;
  const interactLeft = (moveLeft + aimLeft + JOY) / 2 - INTERACT / 2;
  placeAbs(els.interact, interactLeft, interactTop, INTERACT, INTERACT);

  const leftRailX = inset.left + PAD;
  let leftRailY = (minimap?.bottom ?? hudTop?.bottom ?? inset.top + 100) + GAP + 4;
  const leftRailMax = stickTop - GAP - BTN;
  for (const b of [els.ab1, els.ab2, els.ab3]) {
    if (!b) continue;
    if (leftRailY + BTN > leftRailMax) break;
    placeAbs(b, leftRailX, leftRailY, BTN, BTN);
    leftRailY += BTN + 3;
  }

  let railX = landscape ? (minimap?.right ?? 96) + GAP + 4 : menuX;
  let railY = menuY + (landscape ? 0 : GAP);
  const railMaxY = stickTop - GAP - BTN;
  const railBtns = landscape
    ? [els.dodge, els.sprint, els.melee, els.swap, els.reload, els.wheel, els.quick1, els.quick2, els.quick3]
    : [els.dodge, els.sprint, els.melee, els.swap, els.reload, els.wheel];
  if (!landscape) {
    railX = vw - inset.right - PAD - BTN;
    railY = Math.min(railY, interactTop - GAP - BTN * 2);
    if (railY < headerFloor + GAP) railY = headerFloor + GAP;
  }
  for (const b of railBtns) {
    if (!b) continue;
    if (railY + BTN > railMaxY) break;
    placeAbs(b, railX, railY, BTN, BTN);
    railY += BTN + 3;
  }

  if (!landscape && railY + BTN <= railMaxY) {
    let stripY = bottomChromeTop - BTN - 2;
    let sx = moveLeft + JOY + GAP;
    const stripEnd = aimLeft - GAP;
    for (const b of [els.quick1, els.quick2, els.quick3]) {
      if (!b) continue;
      if (sx + BTN > stripEnd) break;
      placeAbs(b, sx, stripY, BTN, BTN);
      sx += BTN + 3;
    }
  }

  root.dataset.touchLayout = landscape ? 'landscape' : 'portrait';
}

/**
 * @returns {{ ok: boolean, errors: string[], controls: LayoutRect[], forbidden: LayoutRect[] }}
 */
export function auditRaidTouchLayout() {
  const errors = /** @type {string[]} */ ([]);
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const inset = safeInset();
  const forbid = measureTouchForbiddenZones();
  const root = document.querySelector('.raid-touch-controls');
  if (!root || root.classList.contains('is-hidden')) {
    return { ok: false, errors: ['touch overlay hidden or missing'], controls: [], forbidden: forbid };
  }
  const nodes = [...root.querySelectorAll('.raid-touch-btn, .raid-touch-joystick')]
    .filter((el) => getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 2);
  /** @type {LayoutRect[]} */
  const controls = nodes.map((el) => {
    const b = el.getBoundingClientRect();
    const label = (el.textContent || el.className).slice(0, 12);
    return { left: b.left, top: b.top, right: b.right, bottom: b.bottom, label };
  });

  for (const c of controls) {
    if (!inViewport(c, vw, vh, inset)) errors.push(`control ${c.label} outside viewport`);
    for (const f of forbid) {
      if (overlaps(c, f, 2)) errors.push(`control ${c.label} overlaps ${f.label || 'hud'}`);
    }
  }
  for (let i = 0; i < controls.length; i++) {
    for (let j = i + 1; j < controls.length; j++) {
      if (overlaps(controls[i], controls[j], 2)) {
        errors.push(`controls overlap: ${controls[i].label} vs ${controls[j].label}`);
      }
    }
  }
  return { ok: errors.length === 0, errors, controls, forbidden: forbid };
}