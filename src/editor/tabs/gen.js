import { el, clear, btn, fieldRow, numInput, drawLevel } from '../util.js';
import { GEN_DEFAULTS } from '../../data/genParams.js';
import { setGenPatch, resetGenSection, getGenOverrides, getEditorState } from '../store.js';
import { generateLevel } from '../../gen/cave.js';
import { BIOMES, BIOME_LIST } from '../../data/biomes.js';
import { deepMerge } from '../../data/genParams.js';

// Sliders that allow much tighter caves than the shipped defaults.
const SLIDERS = [
  ['map.borderInit', 1, 10, 1],
  ['map.borderSmooth', 1, 8, 1],
  ['map.ca.iterations', 1, 12, 1],
  ['map.ca.birthWall', 3, 8, 1],
  ['map.ca.fillTinyMax', 0, 4, 1],
  ['map.ca.fillTinyIters', 0, 8, 1],
  ['regions.tinyFill', 10, 200, 1],
  ['regions.connectSamples', 10, 120, 1],
  ['corridor.radius', 0, 3, 1],
  ['corridor.wobbleAmp', 0, 4, 0.1],
  ['corridor.wobbleFreq', 0.1, 2, 0.05],
  ['rooms.vault.countMin', 0, 5, 1],
  ['rooms.vault.countMax', 0, 6, 1],
  ['rooms.breach.countMin', 0, 5, 1],
  ['rooms.breach.countMax', 0, 6, 1],
  ['rooms.boss.radius', 4, 20, 1],
  ['patches.count', 0, 24, 1],
  ['patches.density', 0.1, 1, 0.05],
  ['containers.base', 0, 60, 1],
  ['containers.perSize', 2, 20, 1],
  ['props.density', 0, 2, 0.05],
  ['enemies.nestDivisor', 1.5, 8, 0.1],
  ['enemies.perExtraPlayer', 0, 20, 1],
  ['spawns.edgeBand', 4, 30, 1],
  ['spawns.minDist', 8, 60, 1],
];

function getPath(obj, path) {
  return path.split('.').reduce((o, k) => o?.[k], obj);
}

function setPath(obj, path, value) {
  const parts = path.split('.');
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    cur[parts[i]] = cur[parts[i]] || {};
    cur = cur[parts[i]];
  }
  cur[parts[parts.length - 1]] = value;
}

export function renderGenTab(root) {
  clear(root);
  let biomeId = 'mines';
  let seed = 12345;
  let hasBoss = false;
  const canvas = el('canvas', { class: 'ed-preview' });
  const note = el('div', { class: 'ed-muted' },
    'Generation params (defaults reproduce original maps for the same seed). Biome fill/size/enemyCount are under Data → biomes. Drag sliders toward higher birthWall / tinyFill / border for tighter caves.');

  function currentGen() {
    return deepMerge(GEN_DEFAULTS, getEditorState().gen || {});
  }

  function preview() {
    try {
      const level = generateLevel({
        seed, biome: BIOMES[biomeId], hasBoss, players: 1,
        genOverrides: getGenOverrides(),
      });
      drawLevel(canvas, level, Math.max(1, Math.floor(420 / level.w)));
    } catch (e) {
      console.warn(e);
    }
  }

  root.append(
    note,
    el('div', { class: 'ed-row' },
      el('select', { onChange: (e) => { biomeId = e.target.value; preview(); } },
        ...BIOME_LIST.map((b) => el('option', { value: b.id }, `${b.name} (fill ${b.fill})`))),
      numInput(seed, (n) => { seed = n | 0; preview(); }),
      btn('Random', () => { seed = (Math.random() * 0xffffffff) >>> 0; preview(); }),
      el('label', {}, el('input', { type: 'checkbox', onChange: (e) => { hasBoss = e.target.checked; preview(); } }), ' boss'),
      btn('Reset gen', () => { resetGenSection(null); rebuildSliders(); preview(); }, 'danger'),
    ),
    canvas,
    el('h3', {}, 'Parameters'),
    el('div', { id: 'ed-gen-sliders' }),
  );

  function rebuildSliders() {
    const box = root.querySelector('#ed-gen-sliders');
    clear(box);
    const g = currentGen();
    for (const [path, min, max, step] of SLIDERS) {
      const val = getPath(g, path);
      const row = el('div', { class: 'ed-row' });
      const lab = el('label', {}, path);
      const range = el('input', { type: 'range', min: String(min), max: String(max), step: String(step), value: String(val) });
      const out = el('span', { class: 'ed-muted' }, String(val));
      range.addEventListener('input', () => {
        const n = step < 1 ? Number(range.value) : (Number.isInteger(step) ? Number(range.value) | 0 : Number(range.value));
        out.textContent = String(n);
        const patch = {};
        setPath(patch, path, n);
        setGenPatch(patch);
        preview();
      });
      row.append(lab, range, out);
      box.appendChild(row);
    }
  }

  rebuildSliders();
  preview();
}
