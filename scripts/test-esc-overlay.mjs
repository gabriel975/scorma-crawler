/**
 * Esc with an open overlay must close only the overlay — not also step back.
 * Models main.js (capture) + stash.onKey: capture closes + stopImmediatePropagation.
 * Also covers focus inside an INPUT (Settings fields / checkboxes).
 */
import assert from 'assert';

const overlayStack = [];
function hasOverlay() { return overlayStack.length > 0; }
function closeTopOverlay() { return !!overlayStack.pop(); }

let wentToTitle = false;
function stashOnKey(e, afterGlobal) {
  if (e.key !== 'Escape' || e.repeat) return;
  if (afterGlobal.stopped) return;
  if (hasOverlay()) return;
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) {
    e.target.blur();
    return;
  }
  wentToTitle = true;
}

function globalCaptureOnKey(e, afterGlobal) {
  if (e.key !== 'Escape' || e.repeat) return;
  if (!hasOverlay()) return;
  closeTopOverlay();
  afterGlobal.stopped = true; // stopImmediatePropagation
}

// Case 1: Settings open, focus on checkbox/input — must close overlay only.
overlayStack.push({ id: 'settings' });
wentToTitle = false;
{
  const flag = { stopped: false };
  const e = { key: 'Escape', repeat: false, target: { tagName: 'INPUT', blur() {} } };
  globalCaptureOnKey(e, flag);
  stashOnKey(e, flag);
  assert.strictEqual(overlayStack.length, 0);
  assert.strictEqual(wentToTitle, false, 'Esc on Settings (input focused) must not go to title');
}

// Case 2: nothing open — steps back.
wentToTitle = false;
{
  const flag = { stopped: false };
  const e = { key: 'Escape', repeat: false, target: { tagName: 'BODY' } };
  globalCaptureOnKey(e, flag);
  stashOnKey(e, flag);
  assert.strictEqual(wentToTitle, true, 'Esc with nothing open still steps back');
}

console.log('test-esc-overlay: ok');
