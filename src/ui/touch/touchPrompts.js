// @ts-check
import { bindLabel } from '../../systems/keybinds.js';
import { isRaidTouchActive } from './raidTouchState.js';

function E() {
  return bindLabel('interact');
}

/** @param {string} rest e.g. "open container" */
export function pressInteract(rest) {
  if (isRaidTouchActive()) return `Tap to ${rest}`;
  return `Press <b>${E()}</b> to ${rest}`;
}

/** @param {string} rest */
export function holdInteract(rest) {
  if (isRaidTouchActive()) return `Hold to ${rest}`;
  return `Hold <b>${E()}</b> to ${rest}`;
}

export function interactKeyLabel() {
  return isRaidTouchActive() ? 'Tap' : E();
}