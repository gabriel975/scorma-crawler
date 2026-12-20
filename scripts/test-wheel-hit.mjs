/**
 * Pure unit tests for Q-wheel hit-test math (SVG/viewBox space).
 * Ensures slot selection matches the annular wedge geometry for every slot count.
 */
import './stub-location.mjs';
import assert from 'assert';
import {
  hitTestWheel,
  WHEEL_SLOTS,
  WHEEL_INNER,
  WHEEL_OUTER,
  WHEEL_ICON_R,
} from '../src/ui/wheel.js';

function items(n, fill = true) {
  return Array.from({ length: n }, (_, i) => (fill || i % 2 === 0 ? { id: `x${i}`, uid: `u${i}` } : null));
}

function polar(slot, r, slots = WHEEL_SLOTS, da = 0) {
  const a = (slot / slots) * Math.PI * 2 - Math.PI / 2 + da;
  return { x: Math.cos(a) * r, y: Math.sin(a) * r };
}

// Mid-icon of every filled slot → that slot
for (const n of [1, 2, 3, 4, 5, 6, 7, 8]) {
  const list = items(n, true);
  for (let i = 0; i < n; i++) {
    const { x, y } = polar(i, WHEEL_ICON_R);
    assert.strictEqual(hitTestWheel(x, y, list), i, `n=${n} mid slot ${i}`);
  }
}

// Inner / outer ring edges of each wedge stay on the same slot
for (const n of [3, 5, 8]) {
  const list = items(n, true);
  for (let i = 0; i < n; i++) {
    for (const r of [WHEEL_INNER + 2, (WHEEL_INNER + WHEEL_OUTER) / 2, WHEEL_OUTER - 2]) {
      const { x, y } = polar(i, r);
      assert.strictEqual(hitTestWheel(x, y, list), i, `n=${n} slot ${i} r=${r}`);
    }
  }
}

// Just inside angular boundaries (±22.5° for 8 slots) still selects the wedge
{
  const list = items(8, true);
  const half = (Math.PI * 2) / WHEEL_SLOTS / 2;
  for (let i = 0; i < 8; i++) {
    const { x: xl, y: yl } = polar(i, WHEEL_ICON_R, 8, -half + 0.01);
    const { x: xr, y: yr } = polar(i, WHEEL_ICON_R, 8, half - 0.01);
    assert.strictEqual(hitTestWheel(xl, yl, list), i, `slot ${i} near CCW edge`);
    assert.strictEqual(hitTestWheel(xr, yr, list), i, `slot ${i} near CW edge`);
  }
}

// Dead zone: hole and beyond outer ring
{
  const list = items(4, true);
  assert.strictEqual(hitTestWheel(0, 0, list), -1, 'center hole');
  assert.strictEqual(hitTestWheel(0, -(WHEEL_INNER - 1), list), -1, 'inside inner radius');
  assert.strictEqual(hitTestWheel(0, -(WHEEL_OUTER + 1), list), -1, 'outside outer radius');
}

// Empty / dead wedges → no selection
{
  const list = [null, { id: 'a', uid: '1' }, null];
  const { x, y } = polar(0, WHEEL_ICON_R);
  assert.strictEqual(hitTestWheel(x, y, list), -1, 'empty slot 0');
  const p1 = polar(1, WHEEL_ICON_R);
  assert.strictEqual(hitTestWheel(p1.x, p1.y, list), 1, 'filled slot 1');
  const p2 = polar(2, WHEEL_ICON_R);
  assert.strictEqual(hitTestWheel(p2.x, p2.y, list), -1, 'empty slot 2');
  const p5 = polar(5, WHEEL_ICON_R);
  assert.strictEqual(hitTestWheel(p5.x, p5.y, list), -1, 'past item count');
}

// No items
assert.strictEqual(hitTestWheel(0, -96, []), -1);

console.log('test-wheel-hit ok');
