import { el, clear, btn, fieldRow, colorInput, textInput } from '../util.js';
import { setUiCssVar, setUiStyle, getEditorState } from '../store.js';

const CSS_VARS = ['--bg', '--panel', '--panel2', '--panel3', '--line', '--text', '--muted', '--gold', '--red', '--green', '--blue', '--purple'];

export function renderUiTab(root) {
  clear(root);
  let pickMode = false;
  let selected = null;
  const info = el('div', { class: 'ed-muted' }, 'Edit CSS variables and DOM UI chrome. Overrides export with the pack.');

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
      btn(pickMode ? 'Picking… click UI' : 'Pick #ui element', () => {
        pickMode = !pickMode;
        document.body.style.cursor = pickMode ? 'crosshair' : '';
      }, 'primary'),
      btn('Clear UI styles', () => {
        const st = getEditorState();
        st.ui.styles = {};
        localStorage.setItem('scorma.editor.v1', JSON.stringify(st));
        document.getElementById('scorma-editor-ui-overrides')?.remove();
      }, 'danger'),
    ),
    el('div', { id: 'ed-ui-sel' }),
  );

  const onClick = (e) => {
    if (!pickMode) return;
    const uiRoot = document.getElementById('ui');
    if (!uiRoot || !uiRoot.contains(e.target) || e.target.closest('#scorma-editor')) return;
    e.preventDefault();
    e.stopPropagation();
    document.querySelectorAll('#scorma-editor-pick').forEach((n) => n.removeAttribute('id'));
    selected = e.target;
    selected.id = selected.id || 'scorma-editor-pick';
    if (selected.id !== 'scorma-editor-pick') selected.setAttribute('data-ed', '1');
    pickMode = false;
    document.body.style.cursor = '';
    showSelected();
  };
  document.addEventListener('click', onClick, true);

  function showSelected() {
    const box = root.querySelector('#ed-ui-sel');
    clear(box);
    if (!selected) return;
    const sel = selected.id ? `#${selected.id}` : selected.tagName.toLowerCase() + (selected.className ? '.' + String(selected.className).trim().split(/\s+/).join('.') : '');
    box.appendChild(el('div', {}, `Selected: ${sel}`));
    const cs = getComputedStyle(selected);
    box.appendChild(fieldRow('color', colorInput(rgbToHex(cs.color), (c) => setUiStyle(sel, { color: c }))));
    box.appendChild(fieldRow('background', colorInput(rgbToHex(cs.backgroundColor) || '#16141c', (c) => setUiStyle(sel, { background: c }))));
    box.appendChild(fieldRow('font-size', textInput(cs.fontSize, (v) => setUiStyle(sel, { 'font-size': v }))));
    box.appendChild(fieldRow('padding', textInput(cs.padding, (v) => setUiStyle(sel, { padding: v }))));
    box.appendChild(fieldRow('text', textInput(selected.childElementCount ? '' : selected.textContent, (v) => setUiStyle(sel, { text: v }))));
  }
}

function rgbToHex(rgb) {
  const m = String(rgb).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (!m) return '#ffffff';
  return '#' + [m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, '0')).join('');
}
