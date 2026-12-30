// @ts-check
import { tryActivate } from '../../systems/abilities.js';

/**
 * @param {import('../../scenes/RaidScene.js').default} scene
 * @param {PointerEvent} e
 * @param {Element | null} [hit]
 */
function hudTap(scene, e, hit) {
  e.preventDefault();
  e.stopPropagation();
  const me = scene?.me;
  if (!me || me.dead || me.extracted || scene.finished || scene.spectating) return;

  const t = /** @type {HTMLElement} */ (
    hit || document.elementFromPoint(e.clientX, e.clientY) || e.target
  );
  const weaponBox = t.closest?.('.weapon-box');
  if (weaponBox) {
    const slot = weaponBox.getAttribute('data-touch-select');
    if (slot) me.selectWeapon(slot);
    scene.blockCombatInput?.();
    return;
  }
  if (t.closest?.('.melee-icon')) {
    if (me.activeSlot === 'crowbar') me.meleeSwing();
    else me.selectWeapon('crowbar');
    scene.blockCombatInput?.();
    return;
  }
  const quick = t.closest?.('.quick-slot');
  if (quick) {
    const idx = parseInt(quick.getAttribute('data-touch-quick') || '', 10);
    if (!Number.isNaN(idx)) me.useQuickSlot(idx);
    scene.blockCombatInput?.();
    return;
  }
  const ab = t.closest?.('.ability-slot');
  if (ab && !ab.classList.contains('empty')) {
    const idx = parseInt(ab.getAttribute('data-touch-ability') || '', 10);
    if (!Number.isNaN(idx)) tryActivate(me, idx);
    scene.blockCombatInput?.();
  }
}

/** @param {import('../../scenes/RaidScene.js').default} scene */
export function mountRaidTouchHud(scene) {
  if (typeof document === 'undefined') return () => {};
  document.body.classList.add('raid-touch-hud-tap');
  const br = document.querySelector('.hud .hud-br');
  if (!br) return () => {};
  const onDown = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const hit = document.elementFromPoint(e.clientX, e.clientY);
    if (!hit || !br.contains(hit)) return;
    hudTap(scene, e, hit);
  };
  br.addEventListener('pointerdown', onDown);
  return () => {
    br.removeEventListener('pointerdown', onDown);
    document.body.classList.remove('raid-touch-hud-tap');
  };
}