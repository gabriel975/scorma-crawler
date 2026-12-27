// Override layer: path-based JSON patches against shipped defaults, plus maps/textures/ui.
import { GEN_DEFAULTS, deepMerge } from '../data/genParams.js';
import { RULES_DEFAULTS, applyRulesOverrides, resetRulesLive } from '../data/rules.js';
import { rebuildDerivedItems } from '../data/items.js';
import { ensureGridArray } from './gridCodec.js';

export const EDITOR_SAVE_KEY = 'scorma.editor.v1';
export const EDITOR_VERSION = 1;
// Injected at build time from git / GITHUB_SHA (see vite.config.js).
export const GAME_COMMIT = import.meta.env?.VITE_GAME_COMMIT || 'dev';

const KNOWN_CSS_VARS = ['--bg', '--panel', '--panel2', '--panel3', '--line', '--text', '--muted', '--gold', '--red', '--green', '--blue', '--purple'];

const EMPTY = () => ({
  version: EDITOR_VERSION,
  gameCommit: GAME_COMMIT,
  data: {},
  rules: {},
  gen: {},
  maps: {},
  presetRooms: {},
  textures: {}, // key -> dataUrl string OR { dataUrl, frames: [{name,x,y,w,h}] }
  ui: { cssVars: {}, styles: {} },
});

let state = EMPTY();
const listeners = new Set();
let knownCssVars = new Set(KNOWN_CSS_VARS);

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
  // Prefix reset: exact path and all children
  for (const k of Object.keys(state.data)) {
    if (k === path || k.startsWith(path + '.')) delete state.data[k];
  }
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

export function getPresetRoomList() {
  return Object.values(state.presetRooms || {}).map((p) => {
    const out = structuredClone(p);
    out.grid = ensureGridArray(out.grid, (out.w || 0) * (out.h || 0));
    return out;
  });
}

/** Store texture override; frames optional (spritesheet frame rects). */
export function setTextureOverride(key, dataUrlOrObj, frames = null) {
  if (!dataUrlOrObj) delete state.textures[key];
  else if (typeof dataUrlOrObj === 'object') state.textures[key] = dataUrlOrObj;
  else if (frames && frames.length) state.textures[key] = { dataUrl: dataUrlOrObj, frames };
  else state.textures[key] = dataUrlOrObj;
  saveEditorState();
}

export function setUiCssVar(name, value) {
  const key = name.startsWith('--') ? name : `--${name}`;
  knownCssVars.add(key);
  if (value == null || value === '') delete state.ui.cssVars[key];
  else state.ui.cssVars[key] = value;
  // Also clear bare name if present
  delete state.ui.cssVars[name];
  if (value != null && value !== '') state.ui.cssVars[key] = value;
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
  for (const [k, v] of Object.entries(roots)) {
    if (k.startsWith('__pristine_')) continue;
    if (!roots[`__pristine_${k}`]) roots[`__pristine_${k}`] = structuredClone(v);
  }
  // Re-apply any loaded patches now that roots exist
  applyDataPatches();
}

function setByPath(obj, path, value) {
  if (!path) return;
  const parts = path.split('.');
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const p = parts[i];
    if (cur[p] == null || typeof cur[p] !== 'object') cur[p] = /^\d+$/.test(parts[i + 1]) ? [] : {};
    cur = cur[p];
  }
  cur[parts[parts.length - 1]] = value;
}

/** Restore defaults in place so shared object identity (LORE entries, NODES, …) is preserved. */
function restoreInPlace(target, pristine) {
  if (pristine == null || typeof pristine !== 'object') return;
  if (Array.isArray(target) && Array.isArray(pristine)) {
    const n = Math.min(target.length, pristine.length);
    for (let i = 0; i < n; i++) {
      if (target[i] && typeof target[i] === 'object' && pristine[i] && typeof pristine[i] === 'object') {
        restoreInPlace(target[i], pristine[i]);
      } else target[i] = structuredClone(pristine[i]);
    }
    return;
  }
  if (Array.isArray(target) || Array.isArray(pristine)) return;
  for (const key of Object.keys(target)) {
    if (!(key in pristine)) delete target[key];
  }
  for (const [key, val] of Object.entries(pristine)) {
    if (val && typeof val === 'object') {
      if (target[key] && typeof target[key] === 'object' && Array.isArray(target[key]) === Array.isArray(val)) {
        restoreInPlace(target[key], val);
      } else {
        target[key] = structuredClone(val);
      }
    } else {
      target[key] = val;
    }
  }
}

export function applyDataPatches() {
  if (!dataRoots) return;
  for (const [k, v] of Object.entries(dataRoots)) {
    if (k.startsWith('__pristine_')) continue;
    const pristine = dataRoots[`__pristine_${k}`];
    if (!pristine) continue;
    restoreInPlace(v, structuredClone(pristine));
  }
  // 1) Apply type-table patches first, 2) rebuild derived gun/magic/kit ITEMS,
  // 3) then apply item (and other) patches so per-item edits are not wiped.
  const typeRoots = new Set(['gun_types', 'magic_schools', 'kit_types']);
  const applyRoot = (allow) => {
    for (const [path, value] of Object.entries(state.data)) {
      const rootKey = path.split('.')[0];
      if (!allow(rootKey)) continue;
      const root = dataRoots[rootKey];
      if (!root) continue;
      setByPath(root, path.slice(rootKey.length + 1), structuredClone(value));
    }
  };
  applyRoot((k) => typeRoots.has(k));
  try { rebuildDerivedItems(); } catch (e) { console.warn(e); }
  applyRoot((k) => !typeRoots.has(k));
}

export function applyUiOverrides() {
  const root = document.documentElement;
  // Track every var we've ever set so Reset all can clear them
  for (const k of Object.keys(state.ui.cssVars || {})) {
    knownCssVars.add(k.startsWith('--') ? k : `--${k}`);
  }
  // Clear all known inline CSS vars, then reapply current overrides
  for (const k of knownCssVars) root.style.removeProperty(k);
  for (const [k, v] of Object.entries(state.ui.cssVars || {})) {
    const name = k.startsWith('--') ? k : `--${k}`;
    root.style.setProperty(name, v);
  }
  let styleEl = document.getElementById('scorma-editor-ui-overrides');
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = 'scorma-editor-ui-overrides';
    document.head.appendChild(styleEl);
  }
  const rules = [];
  const textJobs = [];
  for (const [sel, props] of Object.entries(state.ui.styles || {})) {
    const body = Object.entries(props)
      .filter(([p]) => p !== 'text')
      .map(([p, v]) => `${p}: ${v} !important;`)
      .join(' ');
    if (body) rules.push(`${sel} { ${body} }`);
    if (props.text != null) textJobs.push([sel, props.text]);
  }
  styleEl.textContent = rules.join('\n');
  if (textJobs.length) {
    if (uiObserver) uiObserver.disconnect();
    try {
      for (const [sel, text] of textJobs) {
        try { applyTextOverrides(sel, text); } catch (e) { /* invalid selector */ }
      }
    } finally {
      observeUiRoot();
    }
  }
}

function applyTextOverrides(sel, text) {
  document.querySelectorAll(sel).forEach((node) => {
    if (node.childElementCount !== 0) return;
    if (node.textContent === text) return; // avoid MutationObserver self-trigger loops
    node.textContent = text;
  });
}

function texturePayload(entry) {
  if (!entry) return null;
  if (typeof entry === 'string') return { dataUrl: entry, frames: null };
  return { dataUrl: entry.dataUrl, frames: entry.frames || null };
}

/**
 * Update textures in place without textures.remove() (which breaks live GL refs).
 * Preserves / re-adds spritesheet frames when provided or already present.
 */
export function applyTextureOverrides(scene) {
  if (!scene?.textures) return;
  for (const [key, raw] of Object.entries(state.textures || {})) {
    const payload = texturePayload(raw);
    if (!payload?.dataUrl) continue;
    const img = new Image();
    img.onload = () => {
      try {
        // Upscale smaller pixel PNG overrides with nearest-neighbor instead of skipping.
        const existing = scene.textures.exists(key) ? scene.textures.get(key) : null;
        const src = existing?.getSourceImage?.() || existing?.source?.[0]?.image;
        /** @type {HTMLImageElement|HTMLCanvasElement} */
        let applyImg = img;
        if (src && (img.width < src.width || img.height < src.height)) {
          const c = document.createElement('canvas');
          c.width = src.width;
          c.height = src.height;
          const ctx = c.getContext('2d');
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(img, 0, 0, src.width, src.height);
          applyImg = c;
          console.info('[editor] nearest-neighbor upscale override for', key, `${img.width}x${img.height} → ${src.width}x${src.height}`);
        }
        // updateTextureInPlace accepts ImageBitmapSource; canvas is valid at runtime.
        updateTextureInPlace(scene, key, /** @type {any} */ (applyImg), payload.frames);
      } catch (e) {
        console.warn('applyTextureOverrides failed for', key, e);
      }
    };
    img.onerror = () => console.warn('texture load failed', key);
    img.src = payload.dataUrl;
  }
}

function captureFrames(tex) {
  const frames = [];
  if (!tex?.getFrameNames) return frames;
  for (const name of tex.getFrameNames()) {
    if (name === '__BASE' || name === '__MISSING') continue;
    const f = tex.get(name);
    if (!f) continue;
    frames.push({
      name: String(name),
      x: f.cutX ?? f.x ?? 0,
      y: f.cutY ?? f.y ?? 0,
      w: f.cutWidth ?? f.width ?? 0,
      h: f.cutHeight ?? f.height ?? 0,
    });
  }
  return frames;
}

function updateTextureInPlace(scene, key, img, savedFrames) {
  if (!scene.textures.exists(key)) {
    const tex = scene.textures.addImage(key, img);
    if (savedFrames?.length && tex) {
      for (const f of savedFrames) {
        if (!tex.has(f.name)) tex.add(f.name, 0, f.x, f.y, f.w, f.h);
      }
    }
    return;
  }
  const tex = scene.textures.get(key);
  const existingFrames = captureFrames(tex);
  const frames = (savedFrames && savedFrames.length) ? savedFrames : existingFrames;
  const src = tex.getSourceImage?.() || tex.source?.[0]?.image;

  if (src && typeof src.getContext === 'function') {
    // CanvasTexture / canvas-backed: draw into existing canvas, refresh GL
    if (src.width !== img.width || src.height !== img.height) {
      try {
        if (typeof tex.setSize === 'function') tex.setSize(img.width, img.height);
        else { src.width = img.width; src.height = img.height; }
      } catch (e) { /* keep size */ }
    }
    const ctx = src.getContext('2d');
    ctx.clearRect(0, 0, src.width, src.height);
    ctx.drawImage(img, 0, 0);
    if (tex.source?.[0]?.update) tex.source[0].update();
    if (typeof tex.refresh === 'function') tex.refresh();
  } else {
    // Image-backed: swap source image without remove(), then refresh
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    canvas.getContext('2d').drawImage(img, 0, 0);
    const source = tex.source?.[0];
    if (source) {
      source.image = canvas;
      source.width = canvas.width;
      source.height = canvas.height;
      if (source.update) source.update();
    }
    if (typeof tex.setSize === 'function') tex.setSize(canvas.width, canvas.height);
    if (typeof tex.refresh === 'function') tex.refresh();
  }

  // Ensure spritesheet frames still exist (addImage path historically dropped them)
  for (const f of frames) {
    if (!f.w || !f.h) continue;
    if (!tex.has(f.name)) tex.add(f.name, 0, f.x, f.y, f.w, f.h);
    else {
      try {
        const fr = tex.get(f.name);
        if (fr?.setSize) fr.setSize(f.w, f.h, f.x, f.y);
      } catch (e) { /* ignore */ }
    }
  }
}

/** Snapshot current Phaser texture frames for a key (used when saving pixel overrides). */
export function getTextureFrames(scene, key) {
  if (!scene?.textures?.exists(key)) return null;
  const frames = captureFrames(scene.textures.get(key));
  return frames.length ? frames : null;
}

export function applyAllOverrides() {
  applyDataPatches();
  if (state.rules && Object.keys(state.rules).length) applyRulesOverrides(state.rules);
  else resetRulesLive();
  applyUiOverrides();
}

export function exportOverrides() {
  return {
    ...state,
    version: EDITOR_VERSION,
    gameCommit: GAME_COMMIT,
    exportedAt: new Date().toISOString(),
    paths: Object.keys(state.data),
    note: 'Self-describing patches. data paths like enemies.zombie.hp map onto src/data/*.js; rules.* → src/data/rules.js; gen.* → src/data/genParams.js.',
  };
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

/** Build a stable CSS selector for a #ui descendant (nth-of-type path). */
export function stableUiSelector(el) {
  const uiRoot = document.getElementById('ui');
  if (!uiRoot || !el || !uiRoot.contains(el)) return null;
  if (el === uiRoot) return '#ui';
  const parts = [];
  let cur = el;
  while (cur && cur !== uiRoot) {
    const parent = cur.parentElement;
    if (!parent) break;
    const tag = cur.tagName.toLowerCase();
    const siblings = [...parent.children].filter((c) => c.tagName === cur.tagName);
    const idx = siblings.indexOf(cur) + 1;
    parts.unshift(`${tag}:nth-of-type(${idx})`);
    cur = parent;
  }
  return `#ui > ${parts.join(' > ')}`;
}

/** Re-apply text overrides whenever #ui DOM changes (not on our own text writes). */
let uiObserver = null;
let uiObserverRoot = null;
function observeUiRoot() {
  if (!uiObserver || !uiObserverRoot) return;
  uiObserver.observe(uiObserverRoot, { childList: true, subtree: true, characterData: false });
}
export function ensureUiMutationObserver() {
  if (uiObserver) return;
  const uiRoot = document.getElementById('ui');
  if (!uiRoot) return;
  uiObserverRoot = uiRoot;
  uiObserver = new MutationObserver(() => {
    // Disconnect while writing so textContent changes cannot re-enter infinitely.
    uiObserver.disconnect();
    try {
      const styles = state.ui?.styles || {};
      for (const [sel, props] of Object.entries(styles)) {
        if (props.text == null) continue;
        try { applyTextOverrides(sel, props.text); } catch (e) { /* ignore */ }
      }
    } finally {
      observeUiRoot();
    }
  });
  observeUiRoot();
}
