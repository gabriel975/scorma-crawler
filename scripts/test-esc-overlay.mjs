/**
 * Esc with an open overlay must close only the overlay — not also step back.
 * Models main.js (capture) + stash.onKey: capture closes + stopImmediatePropagation.
 * Lobby Esc: do nothing. Other tabs Esc → Lobby. Spam Esc stays on Lobby.
 */
import assert from 'assert';

const overlayStack = [];
function hasOverlay() { return overlayStack.length > 0; }
function closeTopOverlay() { return !!overlayStack.pop(); }

let screen = { tab: 'loadout', profileOpen: false, preRaid: false, mapSelectOpen: false, joinOpen: false, peerMenu: null };

function stashOnKey(e, afterGlobal) {
  if (e.key !== 'Escape' || e.repeat) return;
  if (afterGlobal.stopped) return;
  if (hasOverlay()) return;
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) {
    e.target.blur();
    return;
  }
  if (screen.peerMenu) { screen.peerMenu = null; return; }
  if (screen.profileOpen) { screen.profileOpen = false; return; }
  if (screen.mapSelectOpen) { screen.mapSelectOpen = false; screen.tab = 'lobby'; return; }
  if (screen.joinOpen) { screen.joinOpen = false; return; }
  if (screen.preRaid) { screen.preRaid = false; screen.tab = 'lobby'; return; }
  if (screen.tab === 'lobby') return; // Esc does nothing on Lobby
  screen.tab = 'lobby';
}

function globalCaptureOnKey(e, afterGlobal) {
  if (e.key !== 'Escape' || e.repeat) return;
  if (!hasOverlay()) return;
  closeTopOverlay();
  afterGlobal.stopped = true; // stopImmediatePropagation
}

// Case 1: Settings open, focus on checkbox/input — must close overlay only.
overlayStack.push({ id: 'settings' });
screen.tab = 'loadout';
{
  const flag = { stopped: false };
  const e = { key: 'Escape', repeat: false, target: { tagName: 'INPUT', blur() {} } };
  globalCaptureOnKey(e, flag);
  stashOnKey(e, flag);
  assert.strictEqual(overlayStack.length, 0);
  assert.strictEqual(screen.tab, 'loadout', 'Esc on Settings must not navigate away');
}

// Case 2: Stash tab, nothing open — goes to Lobby (not title).
screen.tab = 'loadout';
{
  const flag = { stopped: false };
  const e = { key: 'Escape', repeat: false, target: { tagName: 'BODY' } };
  globalCaptureOnKey(e, flag);
  stashOnKey(e, flag);
  assert.strictEqual(screen.tab, 'lobby', 'Esc from Stash returns to Lobby');
}

// Case 3: Lobby Esc does nothing.
screen.tab = 'lobby';
{
  const flag = { stopped: false };
  const e = { key: 'Escape', repeat: false, target: { tagName: 'BODY' } };
  globalCaptureOnKey(e, flag);
  stashOnKey(e, flag);
  assert.strictEqual(screen.tab, 'lobby', 'Esc on Lobby stays on Lobby');
}

// Case 4: spam Esc from Skill Tree lands on Lobby and stays.
screen.tab = 'attributes';
for (let i = 0; i < 3; i++) {
  const flag = { stopped: false };
  stashOnKey({ key: 'Escape', repeat: false, target: { tagName: 'BODY' } }, flag);
}
assert.strictEqual(screen.tab, 'lobby', 'spam Esc ends on Lobby');

console.log('test-esc-overlay: ok');
