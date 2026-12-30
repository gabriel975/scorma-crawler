import Phaser from 'phaser';
import './ui/style.css';
import './ui/raidTouch.css';
// Register recipes + Blueprint items before BootScene bakes textures / loot rolls.
import './data/recipes.js';
import { GAME_WIDTH, GAME_HEIGHT, RENDER_SCALE, DEBUG, EDITOR } from './config.js';
import BootScene from './scenes/BootScene.js';
import RaidScene from './scenes/RaidScene.js';
import HideoutScene from './scenes/HideoutScene.js';
import { sfx } from './systems/sfx.js';
import { app } from './app.js';
import { relayoutHideoutHub } from './ui/hideout/hideoutBridge.js';
import { save } from './systems/save.js';
import { closeTopOverlay, hasOverlay } from './ui/dom.js';
import { eventMatchesBind } from './systems/keybinds.js';
import { mountVersionBadge } from './ui/versionBadge.js';
import {
  computeBackingSize,
  initRenderQuality,
  normalizeGraphicsMode,
  readDisplayMetrics,
  refreshRenderQuality,
  getRenderQuality,
} from './systems/renderQuality.js';

mountVersionBadge();

const bootMetrics = readDisplayMetrics(
  typeof document !== 'undefined' ? document.getElementById('game') : null,
);
const bootSize = computeBackingSize({
  parentW: bootMetrics.parentW,
  parentH: bootMetrics.parentH,
  dpr: bootMetrics.dpr,
  mode: normalizeGraphicsMode(save.data?.settings?.graphics),
  qualityStep: 0,
});

const config = {
  type: Phaser.AUTO,
  parent: 'game',
  width: bootSize.w || GAME_WIDTH * RENDER_SCALE,
  height: bootSize.h || GAME_HEIGHT * RENDER_SCALE,
  backgroundColor: '#0b0a0e',
  pixelArt: true,
  roundPixels: true,
  antialias: false,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  physics: {
    default: 'arcade',
    arcade: { gravity: { x: 0, y: 0 }, debug: false },
  },
  fps: { target: 60, forceSetTimeOut: false },
  disableContextMenu: true,
  scene: [BootScene, RaidScene, HideoutScene],
  render: {
    preserveDrawingBuffer: DEBUG || EDITOR,
  },
};

const game = new Phaser.Game(config);
app.init(game);
initRenderQuality(game, {
  getMode: () => normalizeGraphicsMode(save.data?.settings?.graphics),
});
if (DEBUG || EDITOR) {
  window.__scorma = {
    game,
    app,
    save,
    refreshRenderQuality,
    getRenderQuality,
    relayoutHideoutHub,
  };
  import('./data/biomes.js').then((m) => { app.__biomes = m.BIOMES; });
  import('./ui/stash.js').then((m) => {
    window.__scorma.getStashScreen = m.getStashScreen;
  });
  import('./net/net.js').then((m) => {
    Object.defineProperty(window.__scorma, 'net', {
      get() { return m.net; },
      enumerable: true,
    });
    window.__scorma.createNet = m.createNet;
    window.__scorma.clearNet = m.clearNet;
  });
  import('./systems/worldSnap.js').then((m) => {
    window.__scorma.worldSnap = m;
  });
  import('./scenes/hideout/hideoutLayout.js').then((m) => {
    window.__scorma.hideoutLayout = m;
  });
}
if (EDITOR) {
  import('./editor/index.js').then((m) => m.mountEditor()).catch((e) => console.error('Editor failed to load', e));
}

// Browsers only allow audio after a user gesture.
const unlock = () => sfx.unlock();
window.addEventListener('keydown', unlock);
window.addEventListener('pointerdown', unlock);

// Stop the page from scrolling / tabbing away while playing.
window.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'Tab'].includes(e.key)) e.preventDefault();
  // Inventory bind (default Tab) must never move focus while a raid is active.
  const raidActive = app.game?.scene?.isActive?.('Raid');
  if (raidActive && eventMatchesBind(e, 'inventory')) e.preventDefault();
});

// Esc closes top overlay on title / non-raid screens (stash has its own handler).
// Capture phase + stopImmediatePropagation so stash/lobby back never also fires.
window.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || e.repeat) return;
  if (app.game?.scene?.isActive?.('Raid')) return;
  if (!hasOverlay()) return;
  // Close overlay even if focus is in an input inside Settings / modals.
  e.preventDefault();
  closeTopOverlay();
  e.stopImmediatePropagation();
}, true);

export default game;
