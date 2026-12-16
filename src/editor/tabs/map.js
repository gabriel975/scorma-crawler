import { el, clear, btn, fieldRow, textInput, numInput, drawLevel } from '../util.js';
import { generateLevel, T } from '../../gen/cave.js';
import { BIOMES, BIOME_LIST } from '../../data/biomes.js';
import { getEditorState, setHandMap, deleteHandMap, getGenOverrides } from '../store.js';
import { app } from '../../app.js';
import { save } from '../../systems/save.js';
import { TILE } from '../../config.js';

const BRUSH = [
  ['floor', T.FLOOR], ['wall', T.WALL], ['water', T.WATER], ['crack', T.CRACK],
  ['vault_door', T.VAULT_DOOR], ['vault_floor', T.VAULT_FLOOR], ['rubble', T.RUBBLE], ['pad', T.PAD],
];

export function renderMapTab(root) {
  clear(root);
  let biomeId = 'mines';
  let seed = 12345;
  let hasBoss = false;
  let brush = T.FLOOR;
  let level = null;
  let placeMode = null;
  const canvas = el('canvas', { class: 'ed-preview' });
  const nameIn = textInput('custom_map', () => {});

  function regen() {
    level = generateLevel({ seed, biome: BIOMES[biomeId], hasBoss, players: 1, genOverrides: getGenOverrides() });
    drawLevel(canvas, level, 2);
  }

  function paint(ev) {
    if (!level) return;
    const rect = canvas.getBoundingClientRect();
    const scale = canvas.width / rect.width;
    const tx = Math.floor(((ev.clientX - rect.left) * scale) / 2);
    const ty = Math.floor(((ev.clientY - rect.top) * scale) / 2);
    if (tx < 0 || ty < 0 || tx >= level.w || ty >= level.h) return;
    if (placeMode === 'spawn') {
      level.spawns.push([tx, ty]);
      level.grid[ty * level.w + tx] = T.PAD;
    } else if (placeMode === 'hatch' || placeMode === 'lift' || placeMode === 'waypoint') {
      level.extracts.push({ id: placeMode + level.extracts.length, type: placeMode, x: tx, y: ty });
    } else if (placeMode === 'generator') {
      level.generator = { x: tx, y: ty };
    } else if (placeMode === 'crate' || placeMode === 'chest') {
      level.containers.push({ id: 'c' + level.containers.length, x: tx, y: ty, kind: placeMode });
    } else if (placeMode === 'enemy') {
      level.enemies.push({ id: 'e' + level.enemies.length, type: 'zombie', x: tx, y: ty });
    } else {
      level.grid[ty * level.w + tx] = brush;
    }
    drawLevel(canvas, level, 2);
  }

  canvas.addEventListener('pointerdown', paint);
  canvas.addEventListener('pointermove', (e) => { if (e.buttons === 1) paint(e); });

  root.append(
    el('div', { class: 'ed-muted' }, 'Paint tiles / place markers. Save named maps into the override layer (included in export).'),
    el('div', { class: 'ed-row' },
      el('select', { onChange: (e) => { biomeId = e.target.value; regen(); } },
        ...BIOME_LIST.map((b) => el('option', { value: b.id }, b.name))),
      numInput(seed, (n) => { seed = n | 0; regen(); }),
      btn('Random seed', () => { seed = (Math.random() * 0xffffffff) >>> 0; regen(); }),
      el('label', {}, el('input', { type: 'checkbox', onChange: (e) => { hasBoss = e.target.checked; regen(); } }), ' boss'),
      btn('Generate', regen, 'primary'),
    ),
    el('h3', {}, 'Brush'),
    el('div', { class: 'ed-row' }, ...BRUSH.map(([name, t]) => btn(name, () => { brush = t; placeMode = null; }))),
    el('h3', {}, 'Place'),
    el('div', { class: 'ed-row' },
      ...['spawn', 'hatch', 'lift', 'waypoint', 'generator', 'crate', 'chest', 'enemy'].map((m) => btn(m, () => { placeMode = m; })),
    ),
    canvas,
    el('h3', {}, 'Save / play'),
    el('div', { class: 'ed-row' }, nameIn,
      btn('Save map', () => {
        const name = nameIn.value.trim() || 'map';
        setHandMap(name, serialize(level));
        listMaps();
      }, 'primary'),
      btn('Play-test', () => {
        if (!level) return;
        const hand = hydrate(serialize(level));
        app.startRaid({
          biome: BIOMES[biomeId], seed, hasBoss, net: null,
          roster: [{ id: 'me', name: save.data.name, team: 1, index: 0 }],
          myId: 'me', handLevel: hand,
        });
      }),
    ),
    el('div', { id: 'ed-map-list' }),
  );

  function listMaps() {
    const box = root.querySelector('#ed-map-list');
    clear(box);
    const maps = getEditorState().maps || {};
    for (const name of Object.keys(maps)) {
      box.appendChild(el('div', { class: 'ed-row' },
        el('span', {}, name),
        btn('Load', () => { level = hydrate(maps[name]); drawLevel(canvas, level, 2); }),
        btn('Play', () => {
          app.startRaid({
            biome: BIOMES[maps[name].biomeId || biomeId], seed: maps[name].seed || seed, hasBoss: !!maps[name].hasBoss, net: null,
            roster: [{ id: 'me', name: save.data.name, team: 1, index: 0 }], myId: 'me',
            handLevel: hydrate(maps[name]),
          });
        }),
        btn('Del', () => { deleteHandMap(name); listMaps(); }, 'danger'),
      ));
    }
  }

  regen();
  listMaps();
}

function serialize(level) {
  return {
    w: level.w, h: level.h,
    grid: Array.from(level.grid),
    spawns: level.spawns, rooms: level.rooms, extracts: level.extracts,
    generator: level.generator, portalSpots: level.portalSpots,
    containers: level.containers, props: level.props, enemies: level.enemies, lore: level.lore,
    miasmaOrigin: level.miasmaOrigin, seed: level.seed,
  };
}

function hydrate(data) {
  return { ...structuredClone(data), grid: Uint8Array.from(data.grid) };
}
