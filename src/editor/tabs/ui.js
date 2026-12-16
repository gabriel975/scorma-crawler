import { el, clear, btn, fieldRow, colorInput, textInput, numInput } from '../util.js';
import {
  setUiCssVar, setUiStyle, getEditorState, saveEditorState, applyUiOverrides,
  stableUiSelector, ensureUiMutationObserver,
} from '../store.js';

const CSS_VARS = ['--bg', '--panel', '--panel2', '--panel3', '--line', '--text', '--muted', '--gold', '--red', '--green', '--blue', '--purple'];

let pickListener = null;
let dragState = null;

export function renderUiTab(root) {
  clear(root);
  ensureUiMutationObserver();
  let pickMode = false;
  let selected = null;
  let selectedSel = null;
  const info = el('div', { class: 'ed-muted' }, 'Edit CSS variables and DOM UI chrome. Overrides export with the pack. Pick uses a stable #ui nth-of-type path.');

  // Single document click listener for this tab session (remove previous)
  if (pickListener) {
    document.removeEventListener('click', pickListener, true);
    pickListener = null;
  }

  const selBox = el('div', { id: 'ed-ui-sel' });
  const pickBtn = btn('Pick #ui element', () => {
    pickMode = !pickMode;
    pickBtn.textContent = pickMode ? 'Picking… click UI' : 'Pick #ui element';
    document.body.style.cursor = pickMode ? 'crosshair' : '';
  }, 'primary');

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
      }, 'danger'),
    ),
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
    selBox.appendChild(fieldRow('text', textInput(selected.childElementCount ? '' : selected.textContent, (v) => setUiStyle(sel, { text: v }))));

    selBox.appendChild(el('h3', {}, 'Position / size'));
    const left = parseFloat(st.left || selected.style.left) || 0;
    const top = parseFloat(st.top || selected.style.top) || 0;
    const width = parseFloat(st.width || selected.style.width) || selected.offsetWidth;
    const height = parseFloat(st.height || selected.style.height) || selected.offsetHeight;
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
    selBox.appendChild(fieldRow('width (px)', numInput(width, (n) => {
      setUiStyle(sel, { width: `${n}px` });
      selected.style.width = `${n}px`;
    })));
    selBox.appendChild(fieldRow('height (px)', numInput(height, (n) => {
      setUiStyle(sel, { height: `${n}px` });
      selected.style.height = `${n}px`;
    })));

    selBox.appendChild(el('div', { class: 'ed-row' },
      btn('Drag move', () => startDrag(selected, sel, 'move'), 'primary'),
      btn('Drag resize', () => startDrag(selected, sel, 'resize')),
    ));
  }
}

function startDrag(node, sel, mode) {
  if (dragState) {
    document.removeEventListener('pointermove', dragState.move);
    document.removeEventListener('pointerup', dragState.up);
  }
  const startX = mode === 'move' ? (parseFloat(node.style.left) || 0) : (parseFloat(node.style.width) || node.offsetWidth);
  const startY = mode === 'move' ? (parseFloat(node.style.top) || 0) : (parseFloat(node.style.height) || node.offsetHeight);
  let origin = null;
  const move = (e) => {
    if (!origin) { origin = { x: e.clientX, y: e.clientY }; return; }
    const dx = e.clientX - origin.x;
    const dy = e.clientY - origin.y;
    node.style.position = 'relative';
    if (mode === 'move') {
      const left = Math.round(startX + dx);
      const top = Math.round(startY + dy);
      node.style.left = `${left}px`;
      node.style.top = `${top}px`;
      setUiStyle(sel, { position: 'relative', left: `${left}px`, top: `${top}px` });
    } else {
      const width = Math.max(20, Math.round(startX + dx));
      const height = Math.max(16, Math.round(startY + dy));
      node.style.width = `${width}px`;
      node.style.height = `${height}px`;
      setUiStyle(sel, { width: `${width}px`, height: `${height}px` });
    }
  };
  const up = () => {
    document.removeEventListener('pointermove', move);
    document.removeEventListener('pointerup', up);
    dragState = null;
  };
  dragState = { move, up };
  document.addEventListener('pointermove', move);
  document.addEventListener('pointerup', up);
}

function rgbToHex(rgb) {
  const m = String(rgb).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (!m) return '#ffffff';
  return '#' + [m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, '0')).join('');
}
