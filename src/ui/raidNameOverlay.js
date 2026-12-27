// @ts-check
/**
 * Screen-resolution DOM overhead names during raids (Auto + Performance).
 * Phaser canvas stays pixel-art; only these tags use antialiased system fonts.
 */
import { h, ui } from './dom.js';
import {
  RAID_NAME_FONT_STACK,
  raidNameFontSizeCss,
  worldToViewport,
} from './raidNameLabel.js';

/** @typedef {{ root: HTMLElement, dot: HTMLElement, text: HTMLElement, color: string }} NameTagEntry */

let _uid = 0;

export class RaidNameOverlay {
  /**
   * @param {import('../scenes/RaidScene.js').default} scene
   */
  constructor(scene) {
    this.scene = scene;
    /** @type {HTMLElement | null} */
    this.root = null;
    /** @type {Map<string, NameTagEntry>} */
    this.entries = new Map();
    /** @type {Map<string, { text?: string, color?: string, worldX: number, worldY: number, visible: boolean }>} */
    this._lastPatch = new Map();
  }

  mount() {
    if (!this.root) {
      this.root = h('div.raid-name-overlay');
    }
    const gameLayer = document.getElementById('game');
    if (gameLayer) {
      gameLayer.appendChild(this.root);
    } else {
      ui()?.appendChild(this.root);
    }
    this.syncCanvasLayout();
  }

  /**
   * @param {{ text: string, color: string }} opts
   * @returns {string}
   */
  register({ text, color }) {
    if (!this.root) this.mount();
    const id = `rn-${++_uid}`;
    const dot = h('span.raid-name-dot', { style: { background: color } });
    const label = h('span.raid-name-text', { style: { color } }, text);
    const tag = h('div.raid-name-tag', { style: { display: 'none' } }, dot, label);
    tag.dataset.overlayId = id;
    this.root.appendChild(tag);
    this.entries.set(id, { root: tag, dot, text: label, color });
    this._applyFontSize();
    return id;
  }

  /**
   * @param {string} id
   * @param {{ text?: string, color?: string, worldX: number, worldY: number, visible: boolean }} patch
   */
  update(id, patch) {
    const e = this.entries.get(id);
    if (!e) return;
    const prev = this._lastPatch.get(id) || {};
    const merged = { ...prev, ...patch };
    this._lastPatch.set(id, merged);
    if (merged.text != null) e.text.textContent = String(merged.text);
    if (merged.color != null && merged.color !== e.color) {
      e.color = merged.color;
      e.dot.style.background = merged.color;
      e.text.style.color = merged.color;
    }
    if (!merged.visible) {
      e.root.style.display = 'none';
      return;
    }
    const vp = worldToViewport(this.scene, merged.worldX, merged.worldY);
    if (!vp.inView) {
      e.root.style.display = 'none';
      return;
    }
    e.root.style.display = '';
    e.root.style.left = `${vp.x}px`;
    e.root.style.top = `${vp.y}px`;
  }

  /** Match overlay box to the letterboxed canvas; re-project tags after camera scroll. */
  syncCanvasLayout() {
    const game = this.scene?.game;
    const canvas = game?.canvas;
    const gameEl = document.getElementById('game');
    if (!this.root || !canvas || !gameEl) return;
    const g = gameEl.getBoundingClientRect();
    const c = canvas.getBoundingClientRect();
    this.root.style.left = `${c.left - g.left}px`;
    this.root.style.top = `${c.top - g.top}px`;
    this.root.style.width = `${c.width}px`;
    this.root.style.height = `${c.height}px`;
  }

  syncFrame() {
    this.syncCanvasLayout();
    this._applyFontSize();
    for (const [id, patch] of this._lastPatch) this.update(id, patch);
  }

  /** @param {string} id */
  unregister(id) {
    const e = this.entries.get(id);
    if (!e) return;
    e.root.remove();
    this.entries.delete(id);
    this._lastPatch.delete(id);
  }

  _applyFontSize() {
    if (!this.root) return;
    const dh = this.scene.game?.scale?.displaySize?.height || 720;
    const px = raidNameFontSizeCss(dh);
    this.root.style.setProperty('--raid-name-size', `${px}px`);
    this.root.style.setProperty('--raid-name-dot', `${Math.max(4, Math.round(px * 0.38))}px`);
  }

  /** Recompute font size when backing/display size changes. */
  refreshLayout() {
    this.syncFrame();
  }

  destroy() {
    for (const id of [...this.entries.keys()]) this.unregister(id);
    this.root?.remove();
    this.root = null;
  }
}