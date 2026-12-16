import { el, clear, fieldRow, numInput, textInput, colorInput, btn } from '../util.js';
import { setDataPatch, resetDataPath, resetDataSection, getEditorState } from '../store.js';
import { ENEMIES, FAMILIES, BOSSES, BOSS_MINIONS } from '../../data/enemies.js';
import { ITEMS, GUN_TYPES, MAGIC_SCHOOLS, KIT_TYPES } from '../../data/items.js';
import { BIOMES } from '../../data/biomes.js';
import { NODES, STAT_INFO, BRANCHES } from '../../data/attributes.js';
import { RECIPES } from '../../data/recipes.js';
import { LORE } from '../../data/lore.js';
import { ELEMENTS, TIER_COLORS } from '../../config.js';

const CATS = {
  enemies: () => ENEMIES,
  families: () => FAMILIES,
  bosses: () => BOSSES,
  boss_minions: () => BOSS_MINIONS,
  items: () => ITEMS,
  gun_types: () => GUN_TYPES,
  magic_schools: () => MAGIC_SCHOOLS,
  kit_types: () => KIT_TYPES,
  biomes: () => BIOMES,
  attributes_nodes: () => NODES,
  attributes_stats: () => STAT_INFO,
  attributes_branches: () => BRANCHES,
  recipes: () => Object.fromEntries((RECIPES || []).map((r, i) => [r.id || `recipe_${i}`, r])),
  lore: () => Object.fromEntries((LORE || []).map((l) => [l.id, l])),
  elements: () => ELEMENTS,
  tierColors: () => TIER_COLORS,
};

function isColor(v) {
  return typeof v === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(v);
}

function flatten(obj, prefix = '', out = []) {
  if (obj == null || typeof obj !== 'object') {
    out.push([prefix, obj]);
    return out;
  }
  if (Array.isArray(obj)) {
    out.push([prefix, obj]);
    return out;
  }
  for (const [k, v] of Object.entries(obj)) flatten(v, prefix ? `${prefix}.${k}` : k, out);
  return out;
}

export function renderDataTab(root) {
  clear(root);
  let cat = 'enemies';
  let filter = '';
  let selected = null;
  const body = el('div');
  root.append(
    el('div', { class: 'ed-muted' }, 'Schema-driven patches on live data. Paths like enemies.zombie.hp are exported.'),
    el('div', { class: 'ed-row' },
      el('select', { onChange: (e) => { cat = e.target.value; selected = null; redraw(); } },
        ...Object.keys(CATS).map((k) => el('option', { value: k, selected: k === cat ? 'selected' : null }, k))),
      textInput('', (v) => { filter = v.toLowerCase(); redraw(); }),
      btn('Reset category', () => { resetDataSection(cat === 'attributes_nodes' ? 'attributes' : cat.split('_')[0] === 'tierColors' ? 'tierColors' : cat); redraw(); }, 'danger'),
    ),
    body,
  );

  function redraw() {
    clear(body);
    const rootObj = CATS[cat]();
    const keys = Object.keys(rootObj || {}).filter((k) => !filter || k.toLowerCase().includes(filter));
    const list = el('div', { class: 'ed-list' });
    for (const k of keys) {
      list.appendChild(el('div', {
        class: selected === k ? 'on' : '',
        onClick: () => { selected = k; redraw(); },
      }, k));
    }
    body.appendChild(list);
    if (!selected || !rootObj[selected]) return;
    const pathRoot = cat.startsWith('attributes_') ? (cat === 'attributes_nodes' ? 'attributes.NODES' : cat === 'attributes_stats' ? 'attributes.STAT_INFO' : 'attributes.BRANCHES')
      : cat === 'tierColors' ? 'tierColors' : cat === 'elements' ? 'elements' : cat === 'recipes' ? 'recipes' : cat === 'lore' ? 'lore' : cat;
    // For recipes/lore registered differently — use path as cat.id
    const basePath = ['recipes', 'lore'].includes(cat) ? `${cat}.${selected}` : `${cat === 'attributes_nodes' ? 'attributes' : cat === 'attributes_stats' ? 'attributes' : cat === 'attributes_branches' ? 'attributes' : cat}.${selected}`;
    // Simpler: patch against registered roots using cat key
    const regKey = cat === 'attributes_nodes' ? 'attributes' : cat === 'attributes_stats' ? 'attributes' : cat === 'attributes_branches' ? 'attributes' : cat;
    const subPath = cat === 'attributes_nodes' ? `NODES.${selected}` : cat === 'attributes_stats' ? `STAT_INFO.${selected}` : cat === 'attributes_branches' ? `BRANCHES.${selected}` : selected;

    const fields = el('div');
    const entry = rootObj[selected];
    fields.appendChild(el('h3', {}, selected));
    fields.appendChild(el('div', { class: 'ed-row' },
      btn('Duplicate', () => {
        const nid = `${selected}_copy`;
        rootObj[nid] = structuredClone(entry);
        setDataPatch(`${regKey}.${cat.startsWith('attributes_') ? subPath.replace(selected, nid) : nid}`, structuredClone(entry));
        selected = nid;
        redraw();
      }),
      btn('Delete', () => {
        delete rootObj[selected];
        setDataPatch(`${regKey}.${subPath}`, undefined);
        // store delete: set null sentinel
        const st = getEditorState();
        delete st.data[`${regKey}.${subPath}`];
        selected = null;
        redraw();
      }, 'danger'),
      btn('Reset entry', () => { resetDataPath(`${regKey}.${subPath}`); redraw(); }),
    ));

    for (const [path, val] of flatten(entry)) {
      const full = `${regKey}.${subPath}${path ? '.' + path : ''}`;
      let input;
      if (typeof val === 'number') input = numInput(val, (n) => setDataPatch(full, n));
      else if (typeof val === 'boolean') {
        input = el('input', { type: 'checkbox' });
        input.checked = val;
        input.addEventListener('change', () => setDataPatch(full, input.checked));
      } else if (isColor(val)) input = colorInput(val, (c) => setDataPatch(full, c));
      else if (typeof val === 'object') {
        input = el('textarea', { rows: '3' }, JSON.stringify(val));
        input.addEventListener('change', () => {
          try { setDataPatch(full, JSON.parse(input.value)); } catch (e) { /* ignore */ }
        });
      } else input = textInput(String(val ?? ''), (s) => {
        const n = Number(s);
        setDataPatch(full, s === '' || Number.isNaN(n) || String(n) !== s ? s : n);
      });
      fields.appendChild(fieldRow(path || '(value)', input));
    }
    // biome palette colors
    if (cat === 'biomes' && entry.palette) {
      fields.appendChild(el('h3', {}, 'Palette quick colors'));
      for (const [pk, pv] of Object.entries(entry.palette)) {
        if (typeof pv === 'string' && isColor(pv)) {
          fields.appendChild(fieldRow(pk, colorInput(pv, (c) => setDataPatch(`${regKey}.${selected}.palette.${pk}`, c))));
        }
      }
    }
    body.appendChild(fields);
  }
  redraw();
}
