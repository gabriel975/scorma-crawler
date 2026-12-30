// @ts-check
import { isPhoneHudViewport } from './raidHudLayout.js';

const BTN = 44;
const JOY = 96;
const FIRE = 56;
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

/** @returns {LayoutRect[]} */
export function measureTouchForbiddenZones() {
  const zones = [];
  const add = (r, label) => { if (r) zones.push({ ...r, label }); };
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
 * @param {{ left?: number, top?: number, right?: number, bottom?: number, w: number, h: number }} box
 */
function placeBox(el, box) {
  el.style.position = 'absolute';
  el.style.width = `${box.w}px`;
  el.style.height = `${box.h}px`;
  if (box.left != null) {
    el.style.left = `${Math.round(box.left)}px`;
    el.style.right = 'auto';
  } else {
    el.style.left = 'auto';
    el.style.right = `${Math.round(box.right)}px`;
  }
  if (box.top != null) {
    el.style.top = `${Math.round(box.top)}px`;
    el.style.bottom = 'auto';
  } else {
    el.style.top = 'auto';
    el.style.bottom = `${Math.round(box.bottom)}px`;
  }
}

/** @param {LayoutRect[]} placed @param {LayoutRect} rect @param {LayoutRect[]} forbid */
function fits(rect, placed, forbid) {
  for (const p of placed) {
    if (overlaps(rect, p, 3)) return false;
  }
  for (const f of forbid) {
    if (overlaps(rect, f, 2)) return false;
  }
  return true;
}

/**
 * @param {HTMLElement | null | undefined} el
 * @param {LayoutRect} rect
 * @param {LayoutRect[]} placed
 * @param {{ left?: number, top?: number, right?: number, bottom?: number, w: number, h: number }} box
 */
function forcePlace(el, rect, placed, visible, box) {
  if (!el) return;
  placeBox(el, box);
  placed.push(rect);
  visible.add(el);
}

function tryPlace(el, rect, placed, forbid, visible, box) {
  if (!el || !fits(rect, placed, forbid)) return false;
  placeBox(el, box);
  placed.push(rect);
  visible.add(el);
  return true;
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
  const log = hudRect('#ui.hud-phone-layout .log');

  const chromeTop = Math.min(bl?.top ?? vh, br?.top ?? vh);
  let stickTopY = chromeTop - GAP - JOY;
  if (stickTopY < inset.top + PAD) stickTopY = inset.top + PAD;
  const stickBottomCss = Math.max(inset.bottom + PAD, vh - chromeTop + GAP);

  /** @type {LayoutRect[]} */
  const placed = [];
  /** @type {Set<HTMLElement>} */
  const visible = new Set();

  const moveRight = inset.left + PAD;
  forcePlace(els.moveJoy, {
    left: moveRight, top: stickTopY, right: moveRight + JOY, bottom: stickTopY + JOY,
  }, placed, visible, { left: moveRight, top: stickTopY, w: JOY, h: JOY });

  let aimLeft = vw - inset.right - PAD - JOY;
  if (landscape && log) {
    aimLeft = Math.min(aimLeft, log.left - GAP - JOY);
    aimLeft = Math.max(aimLeft, moveRight + JOY + GAP + FIRE + GAP);
  }
  forcePlace(els.aimJoy, {
    left: aimLeft, top: stickTopY, right: aimLeft + JOY, bottom: stickTopY + JOY,
  }, placed, visible, { left: aimLeft, top: stickTopY, w: JOY, h: JOY });

  const fireCandidates = [
    { left: aimLeft - GAP - FIRE, top: stickTopY + JOY - FIRE },
    { left: aimLeft - GAP - FIRE, top: stickTopY + (JOY - FIRE) / 2 },
    { left: aimLeft + (JOY - FIRE) / 2, top: stickTopY - FIRE - GAP },
  ];
  let firePlaced = false;
  for (const c of fireCandidates) {
    const r = { left: c.left, top: c.top, right: c.left + FIRE, bottom: c.top + FIRE };
    if (tryPlace(els.fire, r, placed, forbid, visible, { left: c.left, top: c.top, w: FIRE, h: FIRE })) {
      firePlaced = true;
      break;
    }
  }
  if (!firePlaced && els.fire) els.fire.style.display = 'none';

  const fireBox = els.fire && visible.has(els.fire)
    ? (() => {
      const b = els.fire.getBoundingClientRect();
      return { left: b.left, top: b.top, right: b.right, bottom: b.bottom };
    })()
    : null;

  let menuTop = Math.max(inset.top + PAD, (hudTop?.bottom ?? inset.top + 40) + GAP);
  if (log && !landscape) menuTop = Math.max(menuTop, log.bottom + GAP);
  const menuRight = inset.right + PAD;
  let t = menuTop;
  if (landscape) {
    let mx = vw - menuRight - BTN;
    for (const b of [els.inv, els.map, els.pause]) {
      if (!b) continue;
      const r = { left: mx, top: menuTop, right: mx + BTN, bottom: menuTop + BTN };
      if (tryPlace(b, r, placed, forbid, visible, { left: mx, top: menuTop, w: BTN, h: BTN })) mx -= BTN + 4;
      else mx -= BTN + 4;
    }
    t = menuTop + BTN + GAP;
  } else {
    for (const b of [els.pause, els.map, els.inv]) {
      if (!b) continue;
      const r = { left: vw - menuRight - BTN, top: t, right: vw - menuRight, bottom: t + BTN };
      if (tryPlace(b, r, placed, forbid, visible, { right: menuRight, top: t, w: BTN, h: BTN })) t += BTN + 4;
      else t += BTN + 4;
    }
    for (const b of [els.pause, els.map, els.inv]) {
      if (!b || visible.has(b)) continue;
      const r = { left: vw - menuRight - BTN, top: t, right: vw - menuRight, bottom: t + BTN };
      forcePlace(b, r, placed, visible, { right: menuRight, top: t, w: BTN, h: BTN });
      t += BTN + 4;
    }
  }

  const stripTop = stickTopY - BTN - 4;
  const stripLeft = moveRight + JOY + GAP;
  const stripRight = (fireBox?.left ?? aimLeft) - GAP;
  const stripBtns = [els.quick1, els.quick2, els.quick3, els.reload, els.swap, els.wheel];
  const stripRows = landscape ? 2 : 2;
  let stripCeiling = stripTop;
  let sx = stripLeft;
  let row = 0;
  for (const b of stripBtns) {
    if (!b) continue;
    let placedBtn = false;
    for (let attempt = 0; attempt < stripRows && !placedBtn; attempt += 1) {
      if (sx + BTN > stripRight) {
        row += 1;
        sx = stripLeft;
        if (row >= stripRows) break;
      }
      const rowTop = stripTop - row * (BTN + 3);
      if (rowTop < inset.top + PAD) break;
      const r = { left: sx, top: rowTop, right: sx + BTN, bottom: rowTop + BTN };
      if (tryPlace(b, r, placed, forbid, visible, { left: sx, top: rowTop, w: BTN, h: BTN })) {
        sx += BTN + 3;
        stripCeiling = Math.min(stripCeiling, rowTop);
        placedBtn = true;
      } else {
        row += 1;
        sx = stripLeft;
      }
    }
  }

  const utilMax = stripCeiling - GAP;
  const utilTop = Math.max(t + GAP, (minimap?.bottom ?? inset.top + 72) + GAP);
  const abLeft = Math.max(inset.left + PAD, (minimap?.right ?? 96) + GAP);
  let ay = utilTop;
  for (const b of [els.ab1, els.ab2, els.ab3]) {
    if (!b) continue;
    if (ay + BTN > utilMax) break;
    const r = { left: abLeft, top: ay, right: abLeft + BTN, bottom: ay + BTN };
    if (tryPlace(b, r, placed, forbid, visible, { left: abLeft, top: ay, w: BTN, h: BTN })) ay += BTN + 3;
    else ay += BTN + 3;
  }

  let rdx = vw - menuRight - BTN;
  let rdy = t;
  for (const b of [els.dodge, els.sprint, els.melee]) {
    if (!b) continue;
    if (rdy + BTN > utilMax) break;
    const r = { left: rdx, top: rdy, right: rdx + BTN, bottom: rdy + BTN };
    if (tryPlace(b, r, placed, forbid, visible, { right: menuRight, top: rdy, w: BTN, h: BTN })) rdy += BTN + 3;
    else rdy += BTN + 3;
  }

  const gearX = fireBox ? fireBox.left : aimLeft - GAP - BTN;
  let gearY = fireBox ? fireBox.top - GAP - BTN : stickTopY - BTN - GAP;
  for (const b of stripBtns.filter((x) => x && !visible.has(x))) {
    if (!b) continue;
    if (gearY < inset.top + PAD) break;
    const r = { left: gearX, top: gearY, right: gearX + BTN, bottom: gearY + BTN };
    if (tryPlace(b, r, placed, forbid, visible, { left: gearX, top: gearY, w: BTN, h: BTN })) gearY -= BTN + 3;
    else gearY -= BTN + 3;
  }

  const interactCandidates = [
    { left: (moveRight + JOY + aimLeft) / 2 - INTERACT / 2, top: stripCeiling - INTERACT - GAP },
    { left: moveRight + JOY + GAP, top: stickTopY - INTERACT - GAP },
    { left: moveRight, top: stickTopY - INTERACT - GAP },
    { left: abLeft + BTN + GAP, top: utilTop },
  ];
  for (const c of interactCandidates) {
    const r = {
      left: c.left, top: c.top, right: c.left + INTERACT, bottom: c.top + INTERACT,
    };
    if (tryPlace(els.interact, r, placed, forbid, visible, { left: c.left, top: c.top, w: INTERACT, h: INTERACT })) break;
  }
  if (els.interact && !visible.has(els.interact)) {
    const left = Math.max(moveRight + JOY + GAP, (moveRight + aimLeft) / 2 - INTERACT / 2);
    const top = Math.max(inset.top + PAD, stickTopY - INTERACT - GAP);
    const r = { left, top, right: left + INTERACT, bottom: top + INTERACT };
    if (fits(r, placed, forbid)) {
      tryPlace(els.interact, r, placed, forbid, visible, { left, top, w: INTERACT, h: INTERACT });
    } else {
      forcePlace(els.interact, r, placed, visible, { left, top, w: INTERACT, h: INTERACT });
    }
  }

  for (const el of Object.values(els)) {
    if (!el || el === root) continue;
    el.style.display = visible.has(el) ? '' : 'none';
  }

  root.dataset.touchLayout = landscape ? 'landscape' : 'portrait';
  root.style.setProperty('--touch-stick-bottom', `${stickBottomCss}px`);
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
    const label = (el.textContent || el.className).trim().slice(0, 16);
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