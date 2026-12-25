import { el, clear, btn, numInput, drawLevel } from '../util.js';
import { GEN_DEFAULTS, deepMerge } from '../../data/genParams.js';
import { setGenPatch, resetGenSection, getGenOverrides, getEditorState, getPresetRoomList } from '../store.js';
import { generateLevel, BIRTH_WALL_MIN, BIRTH_WALL_MAX } from '../../gen/cave.js';
import { BIOMES, BIOME_LIST } from '../../data/biomes.js';

const CAVE_SLIDERS = [
  ['map.borderInit', 1, 10, 1],
  ['map.borderSmooth', 1, 8, 1],
  ['map.ca.iterations', 1, 12, 1],
  ['map.ca.birthWall', BIRTH_WALL_MIN, BIRTH_WALL_MAX, 1],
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

const ROOM_SLIDERS = [
  // Min covers spawn+waypoint+hatch+specials+quest helpers+vaults/breaches+≥6 normals.
  ['roomMode.roomCount', 16, 36, 1],
  ['roomMode.minNormalRooms', 4, 12, 1],
  ['roomMode.padding', 2, 10, 1],
  ['roomMode.fillerWMin', 4, 12, 1],
  ['roomMode.fillerWMax', 5, 18, 1],
  ['roomMode.fillerHMin', 4, 12, 1],
  ['roomMode.fillerHMax', 5, 16, 1],
  ['roomMode.hallwayWidthMin', 1, 4, 1],
  ['roomMode.hallwayWidthMax', 1, 5, 1],
  ['roomMode.wStraight', 0, 1, 0.05],
  ['roomMode.wL', 0, 1, 0.05],
  ['roomMode.wWinding', 0, 1, 0.05],
  ['roomMode.loopChance', 0, 1, 0.05],
  ['roomMode.wobbleAmp', 0, 4, 0.1],
  ['roomMode.wobbleFreq', 0.1, 2, 0.05],
  ['rooms.vault.countMin', 0, 5, 1],
  ['rooms.vault.countMax', 0, 6, 1],
  ['rooms.breach.countMin', 0, 5, 1],
  ['rooms.breach.countMax', 0, 6, 1],
  ['rooms.boss.radius', 4, 20, 1],
  ['containers.ammoPerMap', 0, 12, 1],
  ['containers.mainSmallBase', 0, 30, 1],
  ['containers.mainBigBase', 0, 30, 1],
  ['containers.weaponChance', 0, 1, 0.05],
  ['specialRoomChances.chanceEach', 0, 1, 0.05],
  ['enemies.nestDivisor', 1.5, 8, 0.1],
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
  let biomeId = 'foundry';
  let seed = 12345;
  let hasBoss = false;
  let lastWarning = null;
  const canvas = el('canvas', { class: 'ed-preview' });
  const warnEl = el('div', { class: 'ed-muted', style: { color: '#e03b3b' } });
  const note = el('div', { class: 'ed-muted' },
    'Rooms is the default for all biomes (templates + hallways + quests). Caves remains available as a fallback. Host sends mode/params + preset rooms on multiplayer start.');

  function currentGen() {
    return deepMerge(GEN_DEFAULTS, getEditorState().gen || {});
  }

  function preview() {
    try {
      const level = generateLevel({
        seed, biome: BIOMES[biomeId], hasBoss, players: 1,
        genOverrides: getGenOverrides(),
        presetRooms: getPresetRoomList(),
      });
      drawLevel(canvas, level, Math.max(1, Math.floor(420 / level.w)));
      lastWarning = level.genWarning || null;
      warnEl.textContent = lastWarning || '';
    } catch (e) {
      console.warn(e);
      warnEl.textContent = String(e.message || e);
    }
  }

  const modeRow = el('div', { class: 'ed-row', id: 'ed-gen-mode' });
  const slidersBox = el('div', { id: 'ed-gen-sliders' });

  root.append(
    note,
    el('h3', {}, 'Generation mode'),
    modeRow,
    el('div', { class: 'ed-row' },
      el('select', { onChange: (e) => { biomeId = e.target.value; preview(); } },
        ...BIOME_LIST.map((b) => el('option', { value: b.id }, `${b.name} (fill ${b.fill})`))),
      numInput(seed, (n) => { seed = n | 0; preview(); }),
      btn('Random', () => { seed = (Math.random() * 0xffffffff) >>> 0; preview(); }),
      el('label', {}, el('input', { type: 'checkbox', onChange: (e) => { hasBoss = e.target.checked; preview(); } }), ' boss'),
      btn('Reset gen', () => { resetGenSection(null); rebuildMode(); rebuildSliders(); preview(); }, 'danger'),
    ),
    warnEl,
    canvas,
    el('h3', {}, 'Parameters'),
    slidersBox,
  );

  function rebuildMode() {
    clear(modeRow);
    const mode = currentGen().mode || 'rooms';
    modeRow.append(
      btn('Rooms (default)', () => {
        setGenPatch({ mode: 'rooms' });
        rebuildMode();
        rebuildSliders();
        preview();
      }, mode === 'rooms' ? 'primary' : ''),
      btn('Caves (fallback)', () => {
        setGenPatch({ mode: 'caves' });
        rebuildMode();
        rebuildSliders();
        preview();
      }, mode === 'caves' ? 'primary' : ''),
      el('span', { class: 'ed-muted' }, mode === 'rooms'
        ? `Templates + ${getPresetRoomList().length} editor preset(s); hallways 2–3 wide; spawn on edge`
        : 'Legacy CA cave generator (editor option only)'),
    );
  }

  function rebuildSliders() {
    clear(slidersBox);
    const g = currentGen();
    const mode = g.mode || 'rooms';
    const list = mode === 'rooms' ? ROOM_SLIDERS : CAVE_SLIDERS;
    for (const [path, min, max, step] of list) {
      let val = getPath(g, path);
      if (path === 'map.ca.birthWall') val = Math.max(BIRTH_WALL_MIN, Math.min(BIRTH_WALL_MAX, val ?? BIRTH_WALL_MIN));
      if (path === 'roomMode.padding') val = Math.max(2, val ?? 4);
      const row = el('div', { class: 'ed-row' });
      const lab = el('label', {}, path.replace(/^roomMode\./, '').replace(/^containers\./, 'cont.').replace(/^specialRoomChances\./, 'special.'));
      const range = el('input', {
        type: 'range', min: String(min), max: String(max), step: String(step), value: String(val ?? min),
      });
      const out = el('span', { class: 'ed-muted' }, String(val ?? min));
      range.addEventListener('input', () => {
        let n = step < 1 ? Number(range.value) : (Number.isInteger(step) ? Number(range.value) | 0 : Number(range.value));
        if (path === 'map.ca.birthWall') n = Math.max(BIRTH_WALL_MIN, Math.min(BIRTH_WALL_MAX, n));
        if (path === 'roomMode.padding') n = Math.max(2, n);
        out.textContent = String(n);
        const patch = {};
        setPath(patch, path, n);
        setGenPatch(patch);
        preview();
      });
      row.append(lab, range, out);
      slidersBox.appendChild(row);
    }
  }

  rebuildMode();
  rebuildSliders();
  preview();
}
