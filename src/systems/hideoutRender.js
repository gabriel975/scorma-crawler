// @ts-check
import { GAME_WIDTH, GAME_HEIGHT } from '../config.js';
import {
  computeBackingSize,
  applyBackingSize,
  readDisplayMetrics,
  normalizeGraphicsMode,
  PERF_RENDER_SCALE,
} from './renderQuality.js';
import { save } from './save.js';
import { app } from '../app.js';

/** Full-world hideout camera zoom (no pan). */
export function syncHideoutCamera(game) {
  const scene = game?.scene?.getScene?.('Hideout');
  if (!scene?.cameras?.main) return;
  const cam = scene.cameras.main;
  const rs = game.scale?.width ? game.scale.width / GAME_WIDTH : PERF_RENDER_SCALE;
  cam.setZoom(rs);
  const z = cam.zoom || rs;
  if (z > 0 && cam.width > 0 && cam.height > 0) {
    // Letterboxed zoom: world (0,0) sits at the view inset, same as Phaser after full resize.
    cam.setScroll(
      (cam.width - cam.width / z) * -0.5,
      (cam.height - cam.height / z) * -0.5,
    );
  } else {
    cam.setScroll(0, 0);
  }
  cam.setRoundPixels(true);
}

/**
 * Resize Phaser backing to fit a CSS viewport rect (letterbox parent fills dark via CSS).
 * @param {HTMLElement | null} viewport
 */
export function layoutHideoutGame(viewport) {
  const game = app.game
    || (typeof window !== 'undefined' ? /** @type {any} */ (window).__scorma?.game : null);
  if (!game || !viewport) return;
  const metrics = readDisplayMetrics(viewport);
  const mode = normalizeGraphicsMode(save.data?.settings?.graphics);
  const size = computeBackingSize({
    parentW: metrics.parentW,
    parentH: metrics.parentH,
    dpr: metrics.dpr,
    mode,
    qualityStep: 0,
  });
  applyBackingSize(game, size, { force: true });
  syncHideoutCamera(game);
}