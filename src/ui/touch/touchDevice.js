// @ts-check
/** Coarse / touch-primary device (not viewport size). */
export function isTouchPrimaryDevice() {
  if (typeof window === 'undefined') return false;
  const touch = 'ontouchstart' in window || (navigator.maxTouchPoints || 0) > 0;
  const coarse = typeof matchMedia !== 'undefined'
    && (matchMedia('(hover: none)').matches || matchMedia('(pointer: coarse)').matches);
  return touch && coarse;
}