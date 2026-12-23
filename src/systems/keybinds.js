// @ts-check
const STORAGE_KEY = 'scorma.keybinds';

// Phaser KeyCodes-compatible names (numeric values match Phaser.Input.Keyboard.KeyCodes).
const KEY_CODES = {
  A: 65, B: 66, C: 67, D: 68, E: 69, F: 70, G: 71, H: 72, I: 73, J: 74, K: 75, L: 76, M: 77,
  N: 78, O: 79, P: 80, Q: 81, R: 82, S: 83, T: 84, U: 85, V: 86, W: 87, X: 88, Y: 89, Z: 90,
  ZERO: 48, ONE: 49, TWO: 50, THREE: 51, FOUR: 52, FIVE: 53, SIX: 54, SEVEN: 55, EIGHT: 56, NINE: 57,
  UP: 38, DOWN: 40, LEFT: 37, RIGHT: 39,
  SHIFT: 16, CTRL: 17, ALT: 18, SPACE: 32, TAB: 9, ESC: 27, ENTER: 13, BACKSPACE: 8,
};

export const DEFAULT_BINDS = Object.freeze({
  up: 'W',
  down: 'S',
  left: 'A',
  right: 'D',
  sprint: 'SHIFT',
  dodge: 'SPACE',
  interact: 'E',
  quickUse: 'Q',
  inventory: 'TAB',
  melee: 'F',
  crowbar: 'V',
  reload: 'R',
  map: 'M',
  pause: 'ESC',
  ability1: 'Z',
  ability2: 'X',
  ability3: 'C',
  weapon1: 'ONE',
  weapon2: 'TWO',
  weapon3: 'THREE',
  quick1: 'FOUR',
  quick2: 'FIVE',
  quick3: 'SIX',
  quick4: 'SEVEN',
  quick5: 'EIGHT',
  quick6: 'NINE',
});

export const BIND_ACTIONS = [
  { id: 'up', label: 'Up', group: 'Movement' },
  { id: 'down', label: 'Down', group: 'Movement' },
  { id: 'left', label: 'Left', group: 'Movement' },
  { id: 'right', label: 'Right', group: 'Movement' },
  { id: 'sprint', label: 'Sprint', group: 'Actions' },
  { id: 'dodge', label: 'Dodge', group: 'Actions' },
  { id: 'interact', label: 'Interact', group: 'Actions' },
  { id: 'quickUse', label: 'Quick-use wheel', group: 'Actions' },
  { id: 'inventory', label: 'Inventory', group: 'Actions' },
  { id: 'melee', label: 'Bash (crowbar)', group: 'Actions' },
  { id: 'crowbar', label: 'Crowbar', group: 'Actions' },
  { id: 'reload', label: 'Reload', group: 'Actions' },
  { id: 'map', label: 'Map', group: 'Actions' },
  { id: 'pause', label: 'Pause', group: 'Actions' },
  { id: 'ability1', label: 'Active ability 1', group: 'Actions' },
  { id: 'ability2', label: 'Active ability 2', group: 'Actions' },
  { id: 'ability3', label: 'Active ability 3', group: 'Actions' },
  { id: 'weapon1', label: 'Weapon 1', group: 'Actions' },
  { id: 'weapon2', label: 'Weapon 2', group: 'Actions' },
  { id: 'weapon3', label: 'Weapon 3', group: 'Actions' },
  { id: 'quick1', label: 'Quick-use 1', group: 'Actions' },
  { id: 'quick2', label: 'Quick-use 2', group: 'Actions' },
  { id: 'quick3', label: 'Quick-use 3', group: 'Actions' },
  { id: 'quick4', label: 'Quick-use 4', group: 'Actions' },
  { id: 'quick5', label: 'Quick-use 5', group: 'Actions' },
  { id: 'quick6', label: 'Quick-use 6', group: 'Actions' },
];

const DISPLAY = {
  SHIFT: 'Shift', SPACE: 'Space', TAB: 'Tab', ESC: 'Esc', ENTER: 'Enter', CTRL: 'Ctrl', ALT: 'Alt',
  BACKSPACE: 'Backspace',
  UP: '↑', DOWN: '↓', LEFT: '←', RIGHT: '→',
  ZERO: '0', ONE: '1', TWO: '2', THREE: '3', FOUR: '4', FIVE: '5', SIX: '6', SEVEN: '7', EIGHT: '8', NINE: '9',
};

let cached = null;

export function phaserKeyCode(name) {
  return KEY_CODES[name] ?? null;
}

export function isValidBind(name) {
  return typeof name === 'string' && Object.prototype.hasOwnProperty.call(KEY_CODES, name);
}

export function loadBinds() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {}; } catch (e) { saved = {}; }
  const out = { ...DEFAULT_BINDS };
  for (const id of Object.keys(DEFAULT_BINDS)) {
    if (isValidBind(saved[id])) out[id] = saved[id];
  }
  cached = out;
  return { ...out };
}

export function getBinds() {
  if (!cached) loadBinds();
  return { ...cached };
}

export function reloadBinds() {
  return loadBinds();
}

export function saveBinds(binds) {
  const out = { ...DEFAULT_BINDS };
  for (const id of Object.keys(DEFAULT_BINDS)) {
    if (isValidBind(binds[id])) out[id] = binds[id];
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(out));
  cached = out;
  return { ...out };
}

export function resetBinds() {
  localStorage.removeItem(STORAGE_KEY);
  cached = { ...DEFAULT_BINDS };
  return { ...cached };
}

export function formatBind(code) {
  if (!code) return '?';
  if (DISPLAY[code]) return DISPLAY[code];
  if (code.length === 1) return code.toUpperCase();
  return code;
}

export function bindLabel(action) {
  return formatBind(getBinds()[action]);
}

/** Map a KeyboardEvent to a Phaser-style bind name, or null. */
export function eventToBindName(e) {
  const code = e.code || '';
  if (code.startsWith('Key') && code.length === 4) return code.slice(3);
  if (code.startsWith('Digit') && code.length === 6) {
    const d = code.slice(5);
    return ['ZERO', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE'][+d] || null;
  }
  switch (code) {
    case 'ArrowUp': return 'UP';
    case 'ArrowDown': return 'DOWN';
    case 'ArrowLeft': return 'LEFT';
    case 'ArrowRight': return 'RIGHT';
    case 'ShiftLeft':
    case 'ShiftRight': return 'SHIFT';
    case 'ControlLeft':
    case 'ControlRight': return 'CTRL';
    case 'AltLeft':
    case 'AltRight': return 'ALT';
    case 'Space': return 'SPACE';
    case 'Tab': return 'TAB';
    case 'Escape': return 'ESC';
    case 'Enter': return 'ENTER';
    case 'Backspace': return 'BACKSPACE';
    default: break;
  }
  // Fallback via keyCode / key
  if (e.key === ' ') return 'SPACE';
  if (e.key === 'Escape') return 'ESC';
  if (e.key === 'Tab') return 'TAB';
  if (e.key && e.key.length === 1) {
    const ch = e.key.toUpperCase();
    if (ch >= 'A' && ch <= 'Z') return ch;
    if (ch >= '0' && ch <= '9') return ['ZERO', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE'][+ch];
  }
  return null;
}

export function eventMatchesBind(e, action) {
  const want = getBinds()[action];
  if (!want) return false;
  return eventToBindName(e) === want;
}
