import { el, clear, btn, fieldRow, colorInput, textInput, numInput } from '../util.js';
import {
  setUiCssVar, setUiStyle, getEditorState, saveEditorState, applyUiOverrides,
  stableUiSelector, ensureUiMutationObserver,
} from '../store.js';

const CSS_VARS = ['--bg', '--panel', '--panel2', '--panel3', '--line', '--text', '--muted', '--gold', '--red', '--green', '--blue', '--purple'];

let pickListener = null;
let armDownListener = null;
let dragState = null;
let armDrag = null; // { mode, sel, node } waiting for pointerdown on the element

function endDrag() {
  if (!dragState) return;
  document.removeEventListener('pointermove', dragState.move);
  document.removeEventListener('pointerup', dragState.up);
  document.removeEventListener('pointercancel', dragState.up);
  document.removeEventListener('keydown', dragState.key);
  dragState = null;
}

export function renderUiTab(root) {
  clear(root);
  ensureUiMutationObserver();
  endDrag();
  armDrag = null;
  let pickMode = false;
  let selected = null;
  let selectedSel = null;
  const info = el('div', { class: 'ed-muted' },
    'Edit CSS variables and DOM UI chrome. Drag: click Move/Resize, then pointer-down on the picked element; release or Esc to stop. Size fields use saved values only (not live layout).');

  if (pickListener) {
    document.removeEventListener('click', pickListener, true);
    pickListener = null;
  }
  if (armDownListener) {
    document.removeEventListener('pointerdown', armDownListener, true);
    armDownListener = null;
  }

  const selBox = el('div', { id: 'ed-ui-sel' });
  const pickBtn = btn('Pick #ui element', () => {
    pickMode = !pickMode;
    pickBtn.textContent = pickMode ? 'Picking… click UI' : 'Pick #ui element';
    document.body.style.cursor = pickMode ? 'crosshair' : '';
  }, 'primary');
  const armNote = el('div', { class: 'ed-muted' });

  root.append(
    info,
    el('h3', {}, 'CSS variables'),
    ...CSS_VARS.map((name) => {
      const cur = getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#000000';
      const hex = cur.startsWith('#') ? cur : '#888888';
      return fieldRow(name, colorInput(hex.length === 7 ? hex : '#888888', (c) => setUiCssVar(name, c)));
    }),
    el('h3', {}, 'Element picker'),
    el('div', { class: 'ed-row' },
      pickBtn,
      btn('Clear UI styles', () => {
        const st = getEditorState();
        st.ui.styles = {};
        st.ui.cssVars = {};
        saveEditorState();
        applyUiOverrides();
        document.getElementById('scorma-editor-ui-overrides')?.remove();
        clear(selBox);
        armNote.textContent = '';
        armDrag = null;
        endDrag();
      }, 'danger'),
    ),
    armNote,
    selBox,
  );

  pickListener = (e) => {
    if (!pickMode) return;
    const uiRoot = document.getElementById('ui');
    if (!uiRoot || !uiRoot.contains(e.target) || e.target.closest('#scorma-editor')) return;
    e.preventDefault();
    e.stopPropagation();
    document.querySelectorAll('[data-ed-pick]').forEach((n) => n.removeAttribute('data-ed-pick'));
    selected = e.target;
    selected.setAttribute('data-ed-pick', '1');
    selectedSel = stableUiSelector(selected);
    pickMode = false;
    pickBtn.textContent = 'Pick #ui element';
    document.body.style.cursor = '';
    showSelected();
  };
  document.addEventListener('click', pickListener, true);

  // Arm drag: after Move/Resize, wait for pointerdown on the selected element
  armDownListener = (e) => {
    if (!armDrag) return;
    if (e.target !== armDrag.node && !armDrag.node.contains(e.target)) return;
    e.preventDefault();
    e.stopPropagation();
    const { mode, sel, node } = armDrag;
    armDrag = null;
    armNote.textContent = '';
    beginDrag(node, sel, mode, e);
  };
  document.addEventListener('pointerdown', armDownListener, true);

  function showSelected() {
    clear(selBox);
    if (!selected || !selectedSel) return;
    const sel = selectedSel;
    const st = getEditorState().ui.styles[sel] || {};
    selBox.appendChild(el('div', {}, `Selected: ${sel}`));
    const cs = getComputedStyle(selected);
    selBox.appendChild(fieldRow('color', colorInput(rgbToHex(cs.color), (c) => setUiStyle(sel, { color: c }))));
    selBox.appendChild(fieldRow('background', colorInput(rgbToHex(cs.backgroundColor) || '#16141c', (c) => setUiStyle(sel, { background: c }))));
    selBox.appendChild(fieldRow('font-size', textInput(st['font-size'] || cs.fontSize, (v) => setUiStyle(sel, { 'font-size': v }))));
    selBox.appendChild(fieldRow('padding', textInput(st.padding || cs.padding, (v) => setUiStyle(sel, { padding: v }))));
    selBox.appendChild(fieldRow('text', textInput(selected.childElementCount ? (st.text || '') : (st.text ?? selected.textContent), (v) => setUiStyle(sel, { text: v }))));

    selBox.appendChild(el('h3', {}, 'Position / size'));
    // Prefer saved override values — never seed from offsetWidth/Height (avoids layout overwrite).
    const left = parseFloat(st.left) || 0;
    const top = parseFloat(st.top) || 0;
    const width = st.width != null ? parseFloat(st.width) || 0 : '';
    const height = st.height != null ? parseFloat(st.height) || 0 : '';
    selBox.appendChild(fieldRow('left (px)', numInput(left, (n) => {
      setUiStyle(sel, { position: 'relative', left: `${n}px` });
      selected.style.position = 'relative';
      selected.style.left = `${n}px`;
    })));
    selBox.appendChild(fieldRow('top (px)', numInput(top, (n) => {
      setUiStyle(sel, { position: 'relative', top: `${n}px` });
      selected.style.position = 'relative';
      selected.style.top = `${n}px`;
    })));
    selBox.appendChild(fieldRow('width (px)', numInput(width === '' ? 0 : width, (n) => {
      if (!n) {
        const next = { ...(getEditorState().ui.styles[sel] || {}) };
        delete next.width;
        const stt = getEditorState();
        if (!Object.keys(next).length) delete stt.ui.styles[sel];
        else stt.ui.styles[sel] = next;
        saveEditorState();
        applyUiOverrides();
        selected.style.width = '';
        return;
      }
      setUiStyle(sel, { width: `${n}px` });
      selected.style.width = `${n}px`;
    })));
    selBox.appendChild(fieldRow('height (px)', numInput(height === '' ? 0 : height, (n) => {
      if (!n) {
        const next = { ...(getEditorState().ui.styles[sel] || {}) };
        delete next.height;
        const stt = getEditorState();
        if (!Object.keys(next).length) delete stt.ui.styles[sel];
        else stt.ui.styles[sel] = next;
        saveEditorState();
        applyUiOverrides();
        selected.style.height = '';
        return;
      }
      setUiStyle(sel, { height: `${n}px` });
      selected.style.height = `${n}px`;
    })));

    selBox.appendChild(el('div', { class: 'ed-row' },
      btn('Drag move', () => {
        endDrag();
        armDrag = { mode: 'move', sel, node: selected };
        armNote.textContent = 'Move armed — pointer-down on the picked element, release or Esc to finish.';
      }, 'primary'),
      btn('Drag resize', () => {
        endDrag();
        armDrag = { mode: 'resize', sel, node: selected };
        armNote.textContent = 'Resize armed — pointer-down on the picked element, release or Esc to finish.';
      }),
      btn('Cancel drag', () => {
        endDrag();
        armDrag = null;
        armNote.textContent = '';
      }),
    ));
  }
}

function beginDrag(node, sel, mode, startEv) {
  endDrag();
  const origin = { x: startEv.clientX, y: startEv.clientY };
  const startLeft = parseFloat(node.style.left) || parseFloat(getEditorState().ui.styles[sel]?.left) || 0;
  const startTop = parseFloat(node.style.top) || parseFloat(getEditorState().ui.styles[sel]?.top) || 0;
  const startW = parseFloat(node.style.width) || parseFloat(getEditorState().ui.styles[sel]?.width) || node.offsetWidth;
  const startH = parseFloat(node.style.height) || parseFloat(getEditorState().ui.styles[sel]?.height) || node.offsetHeight;

  const move = (e) => {
    const dx = e.clientX - origin.x;
    const dy = e.clientY - origin.y;
    node.style.position = 'relative';
    if (mode === 'move') {
      const left = Math.round(startLeft + dx);
      const top = Math.round(startTop + dy);
      node.style.left = `${left}px`;
      node.style.top = `${top}px`;
      setUiStyle(sel, { position: 'relative', left: `${left}px`, top: `${top}px` });
    } else {
      const width = Math.max(20, Math.round(startW + dx));
      const height = Math.max(16, Math.round(startH + dy));
      node.style.width = `${width}px`;
      node.style.height = `${height}px`;
      setUiStyle(sel, { width: `${width}px`, height: `${height}px` });
    }
  };
  const up = () => endDrag();
  const key = (e) => { if (e.key === 'Escape') endDrag(); };
  dragState = { move, up, key };
  document.addEventListener('pointermove', move);
  document.addEventListener('pointerup', up);
  document.addEventListener('pointercancel', up);
  document.addEventListener('keydown', key);
}

function rgbToHex(rgb) {
  const m = String(rgb).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (!m) return '#ffffff';
  return '#' + [m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, '0')).join('');
}
