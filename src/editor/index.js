import './style.css';
import {
  loadEditorState, registerDataRoots, downloadOverrides, exportBase64, exportJsonText,
  importOverrides, resetAllOverrides, applyTextureOverrides, getEditorState,
} from './store.js';
import { el, clear, btn } from './util.js';
import { renderDataTab } from './tabs/data.js';
import { renderRulesTab } from './tabs/rules.js';
import { renderSpawnerTab } from './tabs/spawner.js';
import { renderMapTab } from './tabs/map.js';
import { renderPixelTab } from './tabs/pixel.js';
import { renderUiTab } from './tabs/ui.js';
import { renderGenTab } from './tabs/gen.js';
import { ENEMIES, FAMILIES, BOSSES, BOSS_MINIONS } from '../data/enemies.js';
import { ITEMS, GUN_TYPES, MAGIC_SCHOOLS, KIT_TYPES } from '../data/items.js';
import { BIOMES } from '../data/biomes.js';
import { NODES, STAT_INFO, BRANCHES } from '../data/attributes.js';
import { RECIPES } from '../data/recipes.js';
import { LORE } from '../data/lore.js';
import { ELEMENTS, TIER_COLORS } from '../config.js';

const TABS = [
  ['Data', renderDataTab],
  ['Rules', renderRulesTab],
  ['Spawner', renderSpawnerTab],
  ['Map', renderMapTab],
  ['Pixel', renderPixelTab],
  ['UI', renderUiTab],
  ['Gen', renderGenTab],
];

let panel;
let body;
let open = false;
let active = 0;

export function mountEditor() {
  // Register live data roots FIRST (shared object identity with LORE/RECIPES/NODES),
  // then load + apply patches so reload restores edits into the real exports.
  registerDataRoots({
    enemies: ENEMIES,
    families: FAMILIES,
    bosses: BOSSES,
    boss_minions: BOSS_MINIONS,
    items: ITEMS,
    gun_types: GUN_TYPES,
    magic_schools: MAGIC_SCHOOLS,
    kit_types: KIT_TYPES,
    biomes: BIOMES,
    attributes: { NODES, STAT_INFO, BRANCHES },
    // Map by id but keep the same object references as the exported arrays.
    recipes: Object.fromEntries(RECIPES.map((r) => [r.id, r])),
    lore: Object.fromEntries(LORE.map((l) => [l.id, l])),
    elements: ELEMENTS,
    tierColors: TIER_COLORS,
  });
  loadEditorState();

  const toggle = el('button', { id: 'scorma-editor-toggle', onClick: () => setOpen(!open) }, 'EDITOR');
  document.body.appendChild(toggle);

  panel = el('div', { id: 'scorma-editor' });
  const head = el('div', { class: 'ed-head' },
    el('h1', {}, 'EDITOR MODE'),
    btn('Export JSON', () => downloadOverrides()),
    btn('Copy JSON', async () => { await navigator.clipboard.writeText(exportJsonText()); }),
    btn('Copy base64', async () => { await navigator.clipboard.writeText(exportBase64()); }),
    btn('Import…', () => importDialog()),
    btn('Reset all', () => { if (confirm('Reset all editor overrides?')) { resetAllOverrides(); renderActive(); } }, 'danger'),
    btn('×', () => setOpen(false)),
  );
  const tabs = el('div', { class: 'ed-tabs' },
    ...TABS.map(([name], i) => el('button', {
      class: i === active ? 'on' : '',
      onClick: () => { active = i; [...tabs.children].forEach((b, j) => b.classList.toggle('on', j === i)); renderActive(); },
    }, name)),
  );
  body = el('div', { class: 'ed-body' });
  panel.append(head, tabs, body);
  document.body.appendChild(panel);

  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) return;
    if (e.key === 'F1' || e.key === '`') {
      e.preventDefault();
      setOpen(!open);
    }
  });

  window.__scormaEditor = {
    open: () => setOpen(true),
    close: () => setOpen(false),
    getState: getEditorState,
    applyTextures: () => {
      const scene = window.__scorma?.game?.scene?.scenes?.[0];
      if (scene) applyTextureOverrides(scene);
    },
  };

  // Re-apply texture overrides once Boot has baked textures.
  const tryTex = () => {
    const scenes = window.__scorma?.game?.scene?.scenes || [];
    const withTex = scenes.find((s) => s.textures);
    if (withTex) applyTextureOverrides(withTex);
  };
  setTimeout(tryTex, 800);
  setTimeout(tryTex, 2000);
}

function setOpen(v) {
  open = v;
  panel.classList.toggle('open', open);
  if (open) renderActive();
}

function renderActive() {
  clear(body);
  TABS[active][1](body);
}

function importDialog() {
  const wrap = el('div', { style: { position: 'fixed', inset: '0', background: 'rgba(0,0,0,.7)', zIndex: 10060, display: 'flex', alignItems: 'center', justifyContent: 'center' } });
  const box = el('div', { style: { background: '#16141c', padding: '16px', width: '420px', border: '2px solid #3a3546' } });
  const ta = el('textarea', { rows: '10', style: { width: '100%' }, placeholder: 'Paste JSON or base64…' });
  const file = el('input', { type: 'file', accept: 'application/json,.json' });
  file.addEventListener('change', async () => {
    const f = file.files?.[0];
    if (!f) return;
    ta.value = await f.text();
  });
  box.append(
    el('h3', {}, 'Import overrides'),
    file, ta,
    el('div', { class: 'ed-row', style: { marginTop: '8px' } },
      btn('Apply', () => { try { importOverrides(ta.value); wrap.remove(); renderActive(); } catch (e) { alert('Import failed: ' + e.message); } }, 'primary'),
      btn('Cancel', () => wrap.remove()),
    ),
  );
  wrap.appendChild(box);
  document.body.appendChild(wrap);
}
