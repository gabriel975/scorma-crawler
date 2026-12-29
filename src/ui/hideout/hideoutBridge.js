// @ts-check
import { app } from '../../app.js';
import { save } from '../../systems/save.js';
import { layoutHideoutGame, syncHideoutCamera } from '../../systems/hideoutRender.js';
import { hideoutPublicSnapshot } from '../../systems/hideout.js';
import { net as liveNet } from '../../net/net.js';
import {
  HIDEOUT_HEIGHT, HIDEOUT_WIDTH, HIDEOUT_STATIONS, hideoutSlotKeys, HIDEOUT_DECORATIONS,
} from '../../data/hideout.js';
import { fitCssSize, refreshRenderQuality } from '../../systems/renderQuality.js';
import { worldToViewport } from '../raidNameLabel.js';
import { nearestDecorSlot } from '../../scenes/hideout/hideoutLayout.js';
import { getHideout, placeDecoration } from '../../systems/hideout.js';

let active = false;
let stashScreen = null;
let labelRoot = null;
/** @type {Map<string, HTMLElement>} */
const labels = new Map();
/** @type {Map<string, HTMLElement>} */
const stationLabels = new Map();
let joystick = null;
let resizeObs = null;

export function isHideoutActive() {
  return active;
}

export function startHideout(screen) {
  if (!app.game) return;
  stashScreen = screen;
  active = true;
  document.getElementById('app')?.classList.add('hub-hideout');
  document.getElementById('game')?.classList.add('hub-hideout-canvas');
  const stash = document.querySelector('.stash');
  stash?.classList.add('hub-hideout');

  ensureLabelLayer();
  ensureJoystick();

  const snap = resolveDisplaySnapshot();
  const scenes = app.game.scene;
  if (scenes.isActive('Hideout')) {
    scenes.getScene('Hideout').bridge = makeBridge();
    scenes.getScene('Hideout').applyPublicSnapshot?.(snap);
    scenes.wake('Hideout', { bridge: makeBridge(), snapshot: snap });
  } else {
    scenes.run('Hideout', { bridge: makeBridge(), snapshot: snap });
    const hs = scenes.getScene('Hideout');
    if (hs?.events) {
      hs.events.once('create', () => {
        layoutHideoutViewport();
        requestAnimationFrame(() => layoutHideoutViewport());
      });
    }
  }
  if (scenes.isActive('Boot')) scenes.sleep('Boot');
  layoutHideoutViewport();
  requestAnimationFrame(() => layoutHideoutViewport());
  bindResize();
  syncNetHideout(true);
}

export function resetGameViewport() {
  document.getElementById('app')?.classList.remove(
    'hub-hideout',
    'hub-hideout-landscape-phone',
    'hub-hideout-map-open',
    'hub-hideout-preraid-open',
  );
  const gameEl = document.getElementById('game');
  if (gameEl) {
    gameEl.classList.remove('hub-hideout-canvas');
    gameEl.style.position = 'absolute';
    gameEl.style.left = '0';
    gameEl.style.top = '0';
    gameEl.style.right = '0';
    gameEl.style.bottom = '0';
    gameEl.style.width = '100%';
    gameEl.style.height = '100%';
  }
  const parent = gameEl?.parentElement;
  if (parent && app.game?.scale) {
    app.game.scale.parent = parent;
  }
  refreshRenderQuality({ reason: 'hideout-exit', force: true });
  app.game?.scale?.refresh?.();
  app.game?.scale?.updateBounds?.();
}

export function stopHideout() {
  if (!active && !app.game?.scene?.isActive('Hideout')) return;
  active = false;
  stashScreen = null;
  document.getElementById('app')?.classList.remove('hub-hideout');
  document.getElementById('game')?.classList.remove('hub-hideout-canvas');
  document.querySelector('.stash')?.classList.remove('hub-hideout');
  resetGameViewport();
  if (labelRoot) {
    labelRoot.remove();
    labelRoot = null;
  }
  labels.clear();
  stationLabels.forEach((el) => el.remove());
  stationLabels.clear();
  if (joystick) {
    joystick.remove();
    joystick = null;
  }
  if (resizeObs) {
    resizeObs.disconnect();
    resizeObs = null;
  }
  const scenes = app.game?.scene;
  if (scenes?.isActive('Hideout')) {
    scenes.stop('Hideout');
  }
  if (scenes && scenes.isSleeping('Boot')) {
    scenes.wake('Boot');
  }
}

export function onLobbyRender(screen) {
  if (!active) startHideout(screen);
  else stashScreen = screen;
  reattachLabels(screen);
  layoutHideoutViewport();
  requestAnimationFrame(() => {
    layoutHideoutViewport();
  });
  const scene = app.game?.scene?.getScene('Hideout');
  const net = liveNet?.connected ? liveNet : null;
  scene?.syncRoster?.(net?.roster || [{ id: 'local', name: save.data.name, index: 0 }], net?.myId || 'local', net);
}

function resolveDisplaySnapshot() {
  const net = liveNet?.connected ? liveNet : null;
  if (net && !net.isHost && net.hostHideoutSnap) return net.hostHideoutSnap;
  return hideoutPublicSnapshot(save.data);
}

function makeBridge() {
  return {
    onSceneReady: () => {
      layoutHideoutViewport();
      tickHideoutLabels();
    },
    inputBlocked: () => inputBlocked(),
    openStation: (station) => {
      if (!stashScreen || !station) return;
      sfxGuard(() => {
        if (station.tab) {
          stashScreen.tab = station.tab;
          stashScreen.render();
        } else if (station.panel === 'hideout') {
          stashScreen.tab = 'lobby';
          stashScreen.hideoutPanelOpen = true;
          stashScreen.hideoutSubTab = station.sub || 'upgrades';
          stashScreen.render();
        }
      });
    },
    sendLocalPos: (pos) => {
      const net = liveNet?.connected ? liveNet : null;
      if (!net) return;
      net.send({ t: 'hideoutPos', x: pos.x, y: pos.y, moving: !!pos.moving });
    },
    syncPlayerLabel: (id, meta) => updateLabel(id, meta),
    removePlayerLabel: (id) => {
      labels.get(id)?.remove();
      labels.delete(id);
    },
    openPeerMenu: (peer, ptr) => {
      const net = liveNet?.connected ? liveNet : null;
      if (!net?.isHost || !peer?.id || peer.id === net.myId || !stashScreen) return false;
      stashScreen.peerMenu = { id: peer.id, x: ptr.event?.clientX ?? ptr.x, y: ptr.event?.clientY ?? ptr.y };
      stashScreen.render();
      return true;
    },
    onFrame: () => tickHideoutLabels(),
    onWorldTap: (wx, wy) => {
      if (!stashScreen?.decorateMode || !stashScreen.hideoutDecorPick) return false;
      const hdata = getHideout(save.data);
      const slots = hideoutSlotKeys(hdata);
      const slot = nearestDecorSlot(wx, wy, slots);
      if (!slot) return false;
      const pick = stashScreen.hideoutDecorPick;
      const def = HIDEOUT_DECORATIONS.find((d) => d.id === pick);
      const kind = slot.includes('_w') ? 'wall' : 'floor';
      if (def && def.kind !== kind) return true;
      const res = placeDecoration(slot, pick);
      if (res.ok) {
        sfxGuard(() => {
          broadcastHideoutChange();
          stashScreen.render();
        });
      }
      return true;
    },
  };
}

function sfxGuard(fn) {
  import('../../systems/sfx.js').then((m) => { m.sfx.play('ui'); fn(); }).catch(() => fn());
}

function inputBlocked() {
  if (document.activeElement && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return true;
  return false;
}

function ensureLabelLayer() {
  if (labelRoot) return;
  labelRoot = document.createElement('div');
  labelRoot.className = 'hideout-label-layer';
  document.getElementById('ui')?.appendChild(labelRoot);
}

function ensureJoystick() {
  if (joystick || !isTouchDevice()) return;
  joystick = document.createElement('div');
  joystick.className = 'hideout-joystick';
  joystick.innerHTML = '<div class="hideout-joystick-knob"></div>';
  document.getElementById('ui')?.appendChild(joystick);
  setupJoystick(joystick);
}

function isTouchDevice() {
  if (typeof window === 'undefined') return false;
  const touch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  const coarse = window.matchMedia('(hover: none)').matches
    || window.matchMedia('(pointer: coarse)').matches;
  const narrow = window.matchMedia('(max-width: 520px)').matches;
  return touch && (coarse || narrow);
}

function setupJoystick(root) {
  const knob = root.querySelector('.hideout-joystick-knob');
  let activeDrag = false;
  let vec = { x: 0, y: 0 };
  const maxR = 36;
  const onMove = (cx, cy) => {
    const rect = root.getBoundingClientRect();
    const ox = rect.left + rect.width / 2;
    const oy = rect.top + rect.height / 2;
    let dx = cx - ox;
    let dy = cy - oy;
    const d = Math.hypot(dx, dy);
    if (d > maxR) { dx = (dx / d) * maxR; dy = (dy / d) * maxR; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    vec = d < 4 ? { x: 0, y: 0 } : { x: dx / maxR, y: dy / maxR };
    const scene = app.game?.scene?.getScene('Hideout');
    scene?.setJoystickVector?.(vec);
  };
  const end = () => {
    activeDrag = false;
    vec = { x: 0, y: 0 };
    knob.style.transform = '';
    app.game?.scene?.getScene('Hideout')?.setJoystickVector?.({ x: 0, y: 0 });
  };
  root.addEventListener('pointerdown', (e) => { activeDrag = true; onMove(e.clientX, e.clientY); });
  window.addEventListener('pointermove', (e) => { if (activeDrag) onMove(e.clientX, e.clientY); });
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', end);
}

function updateLabel(id, meta) {
  ensureLabelLayer();
  let el = labels.get(id);
  if (!el) {
    el = document.createElement('div');
    el.className = 'hideout-player-label';
    labelRoot.appendChild(el);
    labels.set(id, el);
  }
  const ready = meta?.ready ? ' · Ready' : '';
  const host = meta?.host ? ' ♛' : '';
  const lv = meta?.level != null ? meta.level : 1;
  el.textContent = `${meta?.name || 'Crawler'} · Lv ${lv}${host}${ready}`;
  positionLabel(id);
}

/** World coords → viewport client px (matches raid DOM name tags / letterboxed canvas). */
function hideoutWorldToClient(wx, wy, scene) {
  const canvas = app.game?.canvas;
  if (!canvas || !scene) return null;
  const vp = worldToViewport(scene, wx, wy);
  const cr = canvas.getBoundingClientRect();
  return {
    left: cr.left + vp.x,
    top: cr.top + vp.y,
  };
}

function positionLabel(id) {
  const el = labels.get(id);
  const scene = app.game?.scene?.getScene('Hideout');
  if (!el || !scene) return;
  let wx = 0;
  let wy = 0;
  if (id === (liveNet?.myId || 'local') || id === 'local') {
    const p = scene.getLocalPosition?.();
    if (!p) return;
    wx = p.x; wy = p.y - 18;
  } else {
    const r = scene.remoteAvatars?.get(id);
    if (!r) return;
    wx = r.avatar.body.x;
    wy = r.avatar.body.y - 18;
  }
  const pt = hideoutWorldToClient(wx, wy, scene);
  if (!pt) return;
  el.style.left = `${pt.left}px`;
  el.style.top = `${pt.top}px`;
}

function ensureStationLabels() {
  ensureLabelLayer();
  for (const st of HIDEOUT_STATIONS) {
    if (stationLabels.has(st.id)) continue;
    const el = document.createElement('div');
    el.className = 'hideout-station-label';
    el.textContent = st.label;
    labelRoot.appendChild(el);
    stationLabels.set(st.id, el);
  }
}

const STATION_LABEL_OFFSET = {
  workbench: { x: 26, y: 24 },
  stash: { x: -28, y: 24 },
  upgrade_board: { x: 22, y: 24 },
  trophy_wall: { x: 0, y: 30 },
};

function positionStationLabels() {
  const scene = app.game?.scene?.getScene('Hideout');
  if (!scene) return;
  for (const st of HIDEOUT_STATIONS) {
    const el = stationLabels.get(st.id);
    if (!el) continue;
    const off = STATION_LABEL_OFFSET[st.id] || { x: 0, y: 22 };
    const wx = st.x + off.x;
    const wy = st.y - off.y;
    const pt = hideoutWorldToClient(wx, wy, scene);
    if (!pt) continue;
    el.style.left = `${pt.left}px`;
    el.style.top = `${pt.top}px`;
  }
}

export function tickHideoutLabels() {
  if (!active) return;
  ensureStationLabels();
  for (const id of labels.keys()) positionLabel(id);
  positionStationLabels();
}

function reattachLabels(_screen) {
  updateLabel(liveNet?.myId || 'local', {
    name: save.data.name,
    level: save.data.level,
    host: !!liveNet?.isHost,
    ready: !!liveNet?.me()?.ready,
  });
}

function isPortraitPhone() {
  if (typeof window === 'undefined') return false;
  const w = window.innerWidth;
  const h = window.innerHeight;
  return w <= 520 && h > w;
}

/** Short landscape phone / touch bar (e.g. 844×390) — 3-column hideout HUD. */
function isLandscapePhone() {
  if (typeof window === 'undefined') return false;
  const w = window.innerWidth;
  const h = window.innerHeight;
  return w > h && h <= 520;
}

function syncHideoutLayoutModeClass() {
  const appEl = document.getElementById('app');
  if (!appEl) return;
  appEl.classList.toggle('hub-hideout-landscape-phone', active && isLandscapePhone());
}

function layoutHideoutJoystick() {
  if (!joystick) return;
  const canvas = app.game?.canvas || document.querySelector('#game canvas');
  const bottomBar = document.querySelector('.lobby-bottom');
  if (isLandscapePhone()) {
    const quests = document.querySelector('.lobby-quests');
    const qr = quests?.getBoundingClientRect();
    const joyH = joystick.offsetHeight || 80;
    const joyW = joystick.offsetWidth || 80;
    const pad = 10;
    const bottomEdge = window.innerHeight - pad;
    let top = bottomEdge - joyH;
    if (qr && qr.height > 0) {
      const minTop = Math.ceil(qr.bottom) + 8;
      if (top < minTop) top = minTop;
    }
    if (top + joyH > bottomEdge) top = bottomEdge - joyH;
    joystick.style.setProperty('left', `${pad}px`, 'important');
    joystick.style.setProperty('top', `${Math.round(top)}px`, 'important');
    joystick.style.setProperty('right', 'auto', 'important');
    joystick.style.setProperty('bottom', 'auto', 'important');
    return;
  }
  if (!isPortraitPhone() || !canvas || !bottomBar) {
    joystick.style.left = '';
    joystick.style.top = '';
    joystick.style.right = '';
    joystick.style.bottom = '';
    return;
  }
  const cr = canvas.getBoundingClientRect();
  const br = bottomBar.getBoundingClientRect();
  const joyH = joystick.offsetHeight || 88;
  const gap = 14;
  const minTop = Math.ceil(cr.bottom) + gap;
  let top = minTop;
  const maxTop = br.top - joyH - gap;
  if (maxTop >= minTop && top > maxTop) top = maxTop;
  joystick.style.setProperty('left', `${Math.round(cr.left + 12)}px`, 'important');
  joystick.style.setProperty('top', `${Math.round(top)}px`, 'important');
  joystick.style.setProperty('right', 'auto', 'important');
  joystick.style.setProperty('bottom', 'auto', 'important');
}

function layoutHideoutViewport() {
  const viewport = document.querySelector('.stash-content');
  const gameEl = document.getElementById('game');
  if (!viewport || !gameEl) return;
  syncHideoutLayoutModeClass();
  const portraitPhone = isPortraitPhone();
  const landscapePhone = isLandscapePhone();
  let insetTop = 0;
  let insetBottom = typeof window !== 'undefined' ? window.innerHeight : 720;
  let insetLeft = 0;
  let insetW = typeof window !== 'undefined' ? window.innerWidth : 1280;

  const bottomBar = document.querySelector('.lobby-bottom');
  if (portraitPhone) {
    const slot = document.querySelector('.lobby-hideout-viewport');
    const topStack = document.querySelector('.lobby-top-stack');
    if (slot) {
      const sr = slot.getBoundingClientRect();
      if (sr.height <= 40) {
        requestAnimationFrame(() => layoutHideoutViewport());
        return;
      }
      insetTop = sr.top;
      insetBottom = sr.bottom;
      insetLeft = sr.left;
      insetW = sr.width;
    }
    if (topStack) {
      insetTop = Math.max(insetTop, topStack.getBoundingClientRect().bottom + 6);
    }
    if (bottomBar) {
      const br = bottomBar.getBoundingClientRect();
      const joyBand = (joystick?.offsetHeight || 88) + 22;
      if (br.height > 8 && br.top > insetTop + 32) {
        insetBottom = Math.min(insetBottom, br.top - 10 - joyBand);
      }
    } else {
      insetBottom = Math.min(insetBottom, (typeof window !== 'undefined' ? window.innerHeight : 844) * 0.78);
    }
    if (insetBottom - insetTop < 48 && topStack && bottomBar) {
      insetTop = topStack.getBoundingClientRect().bottom + 6;
      insetBottom = bottomBar.getBoundingClientRect().top - 10;
      insetLeft = viewport.getBoundingClientRect().left;
      insetW = viewport.getBoundingClientRect().width;
    }
  } else if (landscapePhone) {
    const fullW = typeof window !== 'undefined' ? window.innerWidth : 844;
    const topbar = document.querySelector('.topbar');
    insetTop = topbar ? topbar.getBoundingClientRect().bottom + 4 : 44;
    insetBottom = (typeof window !== 'undefined' ? window.innerHeight : 390) - 6;
    const leftCol = 158;
    const rightCol = 186;
    insetLeft = leftCol;
    insetW = Math.max(220, fullW - leftCol - rightCol);
    const slot = document.querySelector('.lobby-hideout-viewport');
    const sr = slot?.getBoundingClientRect();
    if (sr && sr.width > 140 && sr.width < fullW * 0.72) {
      insetLeft = sr.left;
      insetW = sr.width;
      insetTop = Math.max(insetTop, sr.top);
      insetBottom = Math.min(insetBottom, sr.bottom);
    } else {
      requestAnimationFrame(() => layoutHideoutViewport());
    }
  } else {
    const r = viewport.getBoundingClientRect();
    insetTop = r.top;
    insetBottom = r.bottom;
    insetLeft = r.left;
    insetW = r.width;
    const topbar = document.querySelector('.topbar');
    if (topbar) {
      insetTop = Math.max(insetTop, topbar.getBoundingClientRect().bottom + 4);
    }
  }

  const availH = Math.max(72, insetBottom - insetTop);
  const fit = fitCssSize(insetW, availH);
  const left = insetLeft + (insetW - fit.w) / 2;
  let top = insetTop + (availH - fit.h) / 2;
  const maxBottom = insetBottom - 2;
  if (top + fit.h > maxBottom) top = Math.max(insetTop, maxBottom - fit.h);
  gameEl.style.position = 'fixed';
  gameEl.style.left = `${left}px`;
  gameEl.style.top = `${top}px`;
  gameEl.style.width = `${fit.w}px`;
  gameEl.style.height = `${fit.h}px`;
  gameEl.style.right = 'auto';
  gameEl.style.bottom = 'auto';
  if (app.game?.scale) {
    app.game.scale.parent = gameEl;
  }
  layoutHideoutGame(gameEl);
  app.game?.scale?.refresh?.();
  syncHideoutCamera(app.game);
  app.game?.scale?.updateBounds?.();
  tickHideoutLabels();
  layoutHideoutJoystick();
}

function bindResize() {
  if (resizeObs || typeof ResizeObserver === 'undefined') {
    window.addEventListener('resize', layoutHideoutViewport);
    return;
  }
  const viewport = document.querySelector('.stash-content');
  if (!viewport) return;
  resizeObs = new ResizeObserver(() => layoutHideoutViewport());
  resizeObs.observe(viewport);
  const slot = document.querySelector('.lobby-hideout-viewport');
  if (slot) resizeObs.observe(slot);
  const bottomBar = document.querySelector('.lobby-bottom');
  if (bottomBar) resizeObs.observe(bottomBar);
  const quests = document.querySelector('.lobby-quests');
  if (quests) resizeObs.observe(quests);
}

export function relayoutHideoutHub() {
  if (!active) return;
  layoutHideoutViewport();
}

export function syncNetHideout(force = false) {
  const net = liveNet?.connected ? liveNet : null;
  if (!net) return;
  if (net.isHost) {
    const snap = hideoutPublicSnapshot(save.data);
    net.hostHideoutSnap = snap;
    if (force) net.broadcast({ t: 'hideoutSnap', ...snap });
  }
}

export function onHideoutSnap(msg) {
  const net = liveNet?.connected ? liveNet : null;
  if (net && !net.isHost) {
    net.hostHideoutSnap = msg;
    app.game?.scene?.getScene('Hideout')?.applyPublicSnapshot?.(msg);
  }
}

export function onHideoutPos(from, msg) {
  app.game?.scene?.getScene('Hideout')?.setRemotePos?.(from, msg);
}

export function broadcastHideoutChange() {
  const snap = hideoutPublicSnapshot(save.data);
  syncNetHideout(true);
  const net = liveNet?.connected ? liveNet : null;
  if (!net || net.isHost) {
    app.game?.scene?.getScene('Hideout')?.applyPublicSnapshot?.(snap);
  }
}