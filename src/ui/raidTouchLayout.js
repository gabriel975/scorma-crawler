// @ts-check
import { isPhoneHudViewport } from './raidHudLayout.js';

const BTN = 44;
const JOY = 96;
const FIRE = 56;
const GAP = 6;
const PAD = 8;
const INTERACT = 52;
const BTN_GAP = 6;

/** @typedef {{ left: number, top: number, right: number, bottom: number, label?: string }} LayoutRect */

/** Core overlay controls — duplicate HUD actions (weapons/quick/abilities/melee) are not mounted. */
export const RAID_TOUCH_CORE_ROLES = [
  'move', 'aim', 'fire', 'use', 'dodge', 'reload', 'run', 'wheel', 'inv', 'map', 'pause',
];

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

  const fireLeft = aimLeft - GAP - FIRE;
  const fireTop = stickTopY + JOY - FIRE;
  forcePlace(els.fire, {
    left: fireLeft, top: fireTop, right: fireLeft + FIRE, bottom: fireTop + FIRE,
  }, placed, visible, { left: fireLeft, top: fireTop, w: FIRE, h: FIRE });

  let menuTop = Math.max(inset.top + PAD, (hudTop?.bottom ?? inset.top + 40) + GAP);
  if (log && !landscape) menuTop = Math.max(menuTop, log.bottom + GAP);
  const menuRight = inset.right + PAD;

  if (landscape) {
    let mx = vw - menuRight - BTN;
    for (const b of [els.inv, els.map, els.pause]) {
      if (!b) continue;
      const r = { left: mx, top: menuTop, right: mx + BTN, bottom: menuTop + BTN };
      forcePlace(b, r, placed, visible, { left: mx, top: menuTop, w: BTN, h: BTN });
      mx -= BTN + BTN_GAP;
    }
  } else {
    let ty = menuTop;
    for (const b of [els.pause, els.map, els.inv]) {
      if (!b) continue;
      const r = { left: vw - menuRight - BTN, top: ty, right: vw - menuRight, bottom: ty + BTN };
      forcePlace(b, r, placed, visible, { right: menuRight, top: ty, w: BTN, h: BTN });
      ty += BTN + BTN_GAP;
    }
  }

  const channelLeft = moveRight + JOY + GAP;
  const channelRight = fireLeft - GAP;
  const channelW = Math.max(0, channelRight - channelLeft);
  const rowSpan = 2 * BTN + BTN_GAP;
  const oneRowSpan = 4 * BTN + 3 * BTN_GAP;
  const useStackH = INTERACT + BTN_GAP;
  let combatBaseY = stickTopY - BTN - GAP;

  const placeCombatRow = (rowBtns, rowY) => {
    const list = rowBtns.filter(Boolean);
    const span = list.length * BTN + Math.max(0, list.length - 1) * BTN_GAP;
    let x = channelLeft + Math.max(0, (channelW - span) / 2);
    for (const b of list) {
      const r = { left: x, top: rowY, right: x + BTN, bottom: rowY + BTN };
      forcePlace(b, r, placed, visible, { left: x, top: rowY, w: BTN, h: BTN });
      x += BTN + BTN_GAP;
    }
  };

  if (channelW >= oneRowSpan) {
    placeCombatRow([els.dodge, els.reload, els.sprint, els.wheel], combatBaseY);
  } else {
    combatBaseY = stickTopY - rowSpan - GAP;
    placeCombatRow([els.dodge, els.reload], combatBaseY);
    placeCombatRow([els.sprint, els.wheel], combatBaseY + BTN + BTN_GAP);
  }

  const placeUse = (left, top) => {
    const r = {
      left, top, right: left + INTERACT, bottom: top + INTERACT,
    };
    if (tryPlace(els.interact, r, placed, forbid, visible, {
      left, top, w: INTERACT, h: INTERACT,
    })) return true;
    forcePlace(els.interact, r, placed, visible, { left, top, w: INTERACT, h: INTERACT });
    return true;
  };

  if (landscape) {
    const useY = combatBaseY - INTERACT - GAP;
    /** @type {[number, number][]} */
    const useTries = [
      [channelLeft + Math.max(0, (channelW - INTERACT) / 2), useY],
      [channelRight - INTERACT, useY],
      [channelLeft, useY],
      [fireLeft - INTERACT - GAP, stickTopY + Math.max(0, (JOY - INTERACT) / 2)],
    ];
    let placedUse = false;
    for (const [ux, uy] of useTries) {
      if (tryPlace(els.interact, {
        left: ux, top: uy, right: ux + INTERACT, bottom: uy + INTERACT,
      }, placed, forbid, visible, { left: ux, top: uy, w: INTERACT, h: INTERACT })) {
        placedUse = true;
        break;
      }
    }
    if (!placedUse) placeUse(useTries[0][0], useTries[0][1]);
  } else {
    const useLeft = moveRight;
    let useTop = combatBaseY - useStackH;
    if (!tryPlace(els.interact, {
      left: useLeft, top: useTop, right: useLeft + INTERACT, bottom: useTop + INTERACT,
    }, placed, forbid, visible, { left: useLeft, top: useTop, w: INTERACT, h: INTERACT })) {
      useTop = stickTopY - INTERACT - GAP;
      placeUse(useLeft, useTop);
    } else {
      visible.add(els.interact);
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

  for (const role of RAID_TOUCH_CORE_ROLES) {
    const el = root.querySelector(`[data-touch-role="${role}"]`);
    if (!el) {
      errors.push(`core control missing: ${role}`);
      continue;
    }
    if (getComputedStyle(el).display === 'none' || el.getBoundingClientRect().width < 2) {
      errors.push(`core control hidden: ${role}`);
    }
  }

  const nodes = [...root.querySelectorAll('.raid-touch-btn, .raid-touch-joystick')]
    .filter((el) => getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 2);
  /** @type {LayoutRect[]} */
  const controls = nodes.map((el) => {
    const b = el.getBoundingClientRect();
    const label = el.getAttribute('data-touch-role')
      || (el.textContent || el.className).trim().slice(0, 16);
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