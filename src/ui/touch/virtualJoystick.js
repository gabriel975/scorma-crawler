// @ts-check
/**
 * Single-thumb virtual joystick (hideout / raid shared behaviour).
 * @param {HTMLElement} root
 * @param {(vec: { x: number, y: number }) => void} onVector
 * @param {{ maxR?: number, dead?: number }} [opts]
 */
export function bindVirtualJoystick(root, onVector, opts = {}) {
  const knob = root.querySelector('.touch-joystick-knob, .hideout-joystick-knob');
  const maxR = opts.maxR ?? 36;
  const dead = opts.dead ?? 4;
  let activeId = null;
  let vec = { x: 0, y: 0 };

  const onMove = (cx, cy) => {
    const rect = root.getBoundingClientRect();
    const ox = rect.left + rect.width / 2;
    const oy = rect.top + rect.height / 2;
    let dx = cx - ox;
    let dy = cy - oy;
    const d = Math.hypot(dx, dy);
    if (d > maxR) {
      dx = (dx / d) * maxR;
      dy = (dy / d) * maxR;
    }
    if (knob) knob.style.transform = `translate(${dx}px, ${dy}px)`;
    vec = d < dead ? { x: 0, y: 0 } : { x: dx / maxR, y: dy / maxR };
    onVector(vec);
  };

  const end = (e) => {
    if (activeId != null && e.pointerId !== activeId) return;
    activeId = null;
    vec = { x: 0, y: 0 };
    if (knob) knob.style.transform = '';
    onVector({ x: 0, y: 0 });
  };

  root.addEventListener('pointerdown', (e) => {
    if (activeId != null) return;
    activeId = e.pointerId;
    root.setPointerCapture?.(e.pointerId);
    e.preventDefault();
    e.stopPropagation();
    onMove(e.clientX, e.clientY);
  });
  root.addEventListener('pointermove', (e) => {
    if (e.pointerId !== activeId) return;
    e.preventDefault();
    onMove(e.clientX, e.clientY);
  });
  root.addEventListener('pointerup', end);
  root.addEventListener('pointercancel', end);
  root.addEventListener('pointerleave', (e) => {
    if (e.pointerId === activeId && e.buttons === 0) end(e);
  });

  return {
    getVector: () => vec,
    destroy() {
      activeId = null;
      if (knob) knob.style.transform = '';
    },
  };
}