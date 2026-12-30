// @ts-check
/**
 * Pure combat pointer gate for in-raid UI overlays.
 * Phaser still sees the global mouse button while the HTML inventory is open;
 * this keeps fire/melee from latching through overlay clicks or on close.
 */
export function resolveCombatPointer({
  uiBlocking = false,
  pointerOverUi = false,
  suppressUseClick = false,
  leftDown = false,
  rightDown = false,
} = {}) {
  let suppress = !!suppressUseClick;
  if (uiBlocking || pointerOverUi) suppress = true;
  if (suppress && !uiBlocking && !pointerOverUi && !leftDown && !rightDown) suppress = false;
  const allow = !uiBlocking && !pointerOverUi && !suppress;
  return {
    suppressUseClick: suppress,
    fire: allow && leftDown,
    meleePointer: allow && rightDown,
    uiBlock: !!(uiBlocking || pointerOverUi),
  };
}

/** Selectors treated as interactive raid overlays (HUD is intentionally excluded). */
export const RAID_UI_OVERLAY_SELECTOR = '.raid-inv, .screen, .pause, .modslots, .modal, .raid-touch-controls, .raid-touch-btn, .raid-touch-joystick';
