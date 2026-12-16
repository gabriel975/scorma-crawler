// Override layer: path-based JSON patches against shipped defaults, plus maps/textures/ui.
import { GEN_DEFAULTS, deepMerge } from '../data/genParams.js';
import { RULES_DEFAULTS, applyRulesOverrides, resetRulesLive } from '../data/rules.js';

export const EDITOR_SAVE_KEY = 'scorma.editor.v1';
export const EDITOR_VERSION = 1;
export const GAME_COMMIT = '93b2820+preset-rooms';

const EMPTY = () => ({
  version: EDITOR_VERSION,
  gameCommit: GAME_COMMIT,
  data: {}, // path -> value, e.g. "enemies.zombie.hp": 80
  rules: {}, // deep partial of RULES_DEFAULTS
  gen: {}, // deep partial of GEN_DEFAULTS (includes mode / roomMode)
  maps: {}, // name -> hand-built level payload
  presetRooms: {}, // name -> room template (grid, doors, weights, …)
  textures: {}, // textureKey -> PNG data URL
  ui: { cssVars: {}, styles: {} }, // styles: selector -> { css prop: value, text?: string }
});

let state = EMPTY();
const listeners = new Set();

export function getEditorState() {
  return state;
}

export function subscribeEditor(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emit() {
  for (const fn of [...listeners]) fn(state);
}

export function loadEditorState() {
  try {
    const raw = localStorage.getItem(EDITOR_SAVE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      state = {
        ...EMPTY(),
        ...parsed,
        presetRooms: parsed.presetRooms || {},
        ui: { cssVars: {}, styles: {}, ...(parsed.ui || {}) },
      };
    }
  } catch (e) {
    state = EMPTY();
  }
  applyAllOverrides();
  emit();
  return state;
}

export function saveEditorState() {
  localStorage.setItem(EDITOR_SAVE_KEY, JSON.stringify(state));
  emit();
}

export function setDataPatch(path, value) {
  if (value === undefined) delete state.data[path];
  else state.data[path] = value;
  saveEditorState();
  applyDataPatches();
}

export function resetDataPath(path) {
  delete state.data[path];
  saveEditorState();
  applyDataPatches();
}

export function resetDataSection(prefix) {
  for (const k of Object.keys(state.data)) if (k === prefix || k.startsWith(prefix + '.')) delete state.data[k];
  saveEditorState();
  applyDataPatches();
}

export function setRulesPatch(partial) {
  state.rules = deepMerge(state.rules, partial);
  saveEditorState();
  applyRulesOverrides(state.rules);
}

export function resetRulesSection(section) {
  if (!section) state.rules = {};
  else delete state.rules[section];
  saveEditorState();
  applyRulesOverrides(state.rules);
}

export function setGenPatch(partial) {
  state.gen = deepMerge(state.gen, partial);
  saveEditorState();
}

export function resetGenSection(section) {
  if (!section) state.gen = {};
  else delete state.gen[section];
  saveEditorState();
}

export function resetAllOverrides() {
  state = EMPTY();
  saveEditorState();
  applyAllOverrides();
}

export function setHandMap(name, level) {
  state.maps[name] = level;
  saveEditorState();
}

export function deleteHandMap(name) {
  delete state.maps[name];
  saveEditorState();
}

export function setPresetRoom(name, room) {
  state.presetRooms[name] = room;
  saveEditorState();
}

export function deletePresetRoom(name) {
  delete state.presetRooms[name];
  saveEditorState();
}

export function getPresetRooms() {
  const rooms = state.presetRooms || {};
  return Object.keys(rooms).length ? structuredClone(rooms) : null;
}

/** Array form for the generator. */
export function getPresetRoomList() {
  return Object.values(state.presetRooms || {});
}

export function setTextureOverride(key, dataUrl) {
  if (!dataUrl) delete state.textures[key];
  else state.textures[key] = dataUrl;
  saveEditorState();
}

export function setUiCssVar(name, value) {
  if (value == null || value === '') delete state.ui.cssVars[name];
  else state.ui.cssVars[name] = value;
  saveEditorState();
  applyUiOverrides();
}

export function setUiStyle(selector, props) {
  if (!props || !Object.keys(props).length) delete state.ui.styles[selector];
  else state.ui.styles[selector] = { ...(state.ui.styles[selector] || {}), ...props };
  saveEditorState();
  applyUiOverrides();
}

export function getGenOverrides() {
  return state.gen && Object.keys(state.gen).length ? structuredClone(state.gen) : null;
}

/** Pack sent on multiplayer start so clients regenerate the same rooms-mode map. */
export function getNetGenPayload() {
  return {
    genOverrides: getGenOverrides(),
    presetRooms: getPresetRoomList(),
  };
}

export function getRulesOverrides() {
  return state.rules && Object.keys(state.rules).length ? state.rules : null;
}

// ---- apply ----
let dataRoots = null;

export function registerDataRoots(roots) {
  dataRoots = roots;
  // Keep pristine clones for reset
  for (const [k, v] of Object.entries(roots)) {
    if (!roots[`__pristine_${k}`]) roots[`__pristine_${k}`] = structuredClone(v);
  }
}

function setByPath(obj, path, value) {
  const parts = path.split('.');
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const p = parts[i];
    if (cur[p] == null || typeof cur[p] !== 'object') cur[p] = /^\d+$/.test(parts[i + 1]) ? [] : {};
    cur = cur[p];
  }
  cur[parts[parts.length - 1]] = value;
}

function deepAssign(target, source) {
  if (!source || typeof source !== 'object') return;
  for (const [k, v] of Object.entries(source)) {
    if (v && typeof v === 'object' && !Array.isArray(v) && target[k] && typeof target[k] === 'object' && !Array.isArray(target[k])) {
      deepAssign(target[k], v);
    } else target[k] = structuredClone(v);
  }
}

export function applyDataPatches() {
  if (!dataRoots) return;
  // Restore pristine then re-apply
  for (const [k, v] of Object.entries(dataRoots)) {
    if (k.startsWith('__pristine_')) continue;
    const pristine = dataRoots[`__pristine_${k}`];
    if (!pristine) continue;
    // clear keys
    for (const key of Object.keys(v)) delete v[key];
    deepAssign(v, structuredClone(pristine));
  }
  for (const [path, value] of Object.entries(state.data)) {
    const rootKey = path.split('.')[0];
    const root = dataRoots[rootKey];
    if (!root) continue;
    setByPath(root, path.slice(rootKey.length + 1), structuredClone(value));
  }
}

export function applyUiOverrides() {
  const root = document.documentElement;
  // reset known vars by clearing inline, then reapply
  for (const [k, v] of Object.entries(state.ui.cssVars || {})) {
    root.style.setProperty(k.startsWith('--') ? k : `--${k}`, v);
  }
  let styleEl = document.getElementById('scorma-editor-ui-overrides');
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = 'scorma-editor-ui-overrides';
    document.head.appendChild(styleEl);
  }
  const rules = [];
  for (const [sel, props] of Object.entries(state.ui.styles || {})) {
    const body = Object.entries(props)
      .filter(([p]) => p !== 'text')
      .map(([p, v]) => `${p}: ${v} !important;`)
      .join(' ');
    if (body) rules.push(`${sel} { ${body} }`);
    if (props.text != null) {
      document.querySelectorAll(sel).forEach((el) => {
        if (el.childElementCount === 0) el.textContent = props.text;
      });
    }
  }
  styleEl.textContent = rules.join('\n');
}

export function applyTextureOverrides(scene) {
  if (!scene?.textures) return;
  for (const [key, dataUrl] of Object.entries(state.textures || {})) {
    if (!dataUrl) continue;
    const img = new Image();
    img.onload = () => {
      if (scene.textures.exists(key)) scene.textures.remove(key);
      scene.textures.addImage(key, img);
    };
    img.src = dataUrl;
  }
}

export function applyAllOverrides() {
  applyDataPatches();
  if (state.rules && Object.keys(state.rules).length) applyRulesOverrides(state.rules);
  else resetRulesLive();
  applyUiOverrides();
}

export function exportOverrides() {
  const payload = {
    ...state,
    version: EDITOR_VERSION,
    gameCommit: GAME_COMMIT,
    exportedAt: new Date().toISOString(),
    paths: Object.keys(state.data),
    note: 'Self-describing patches. data paths like enemies.zombie.hp map onto src/data/*.js; rules.* → src/data/rules.js; gen.* → src/data/genParams.js.',
  };
  return payload;
}

export function exportJsonText() {
  return JSON.stringify(exportOverrides(), null, 2);
}

export function exportBase64() {
  return btoa(unescape(encodeURIComponent(exportJsonText())));
}

export function importOverrides(payload) {
  let obj = payload;
  if (typeof payload === 'string') {
    const s = payload.trim();
    try {
      obj = JSON.parse(s);
    } catch (e) {
      obj = JSON.parse(decodeURIComponent(escape(atob(s))));
    }
  }
  state = {
    ...EMPTY(),
    ...obj,
    presetRooms: obj.presetRooms || {},
    ui: { cssVars: {}, styles: {}, ...(obj.ui || {}) },
  };
  saveEditorState();
  applyAllOverrides();
  return state;
}

export function downloadOverrides() {
  const blob = new Blob([exportJsonText()], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `scorma-editor-${Date.now()}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}
