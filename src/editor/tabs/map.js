import { el, clear, btn, fieldRow, textInput, numInput, drawLevel, TILE_COLORS } from '../util.js';
import { generateLevel, T } from '../../gen/cave.js';
import { ROOM_EMPTY } from '../../gen/rooms.js';
import { BIOMES, BIOME_LIST } from '../../data/biomes.js';
import { ENEMIES } from '../../data/enemies.js';
import {
  getEditorState, setHandMap, deleteHandMap, getGenOverrides, getPresetRoomList,
  setPresetRoom, deletePresetRoom,
} from '../store.js';
import { encodeGrid, decodeGrid } from '../gridCodec.js';
import { app } from '../../app.js';
import { save } from '../../systems/save.js';
import {
  eraseMarkerAt, placeMarker, paintBrushAt,
  propKindsForBiome, propGlyph, tileColorsFromPalette, edgeDir,
  clearMarkersAt,
} from '../roomMarkers.js';

const BRUSH = [
  ['floor', T.FLOOR], ['wall', T.WALL], ['water', T.WATER], ['crack', T.CRACK],
  ['vault_door', T.VAULT_DOOR], ['vault_floor', T.VAULT_FLOOR], ['rubble', T.RUBBLE], ['pad', T.PAD],
  ['erase', ROOM_EMPTY],
];

const ENEMY_TYPES = Object.keys(ENEMIES);
const CONTAINER_KINDS = ['ammo', 'main_small', 'main_big', 'weapon'];

export function renderMapTab(root) {
  clear(root);
  let mode = 'level';
  let biomeId = 'foundry';
  let seed = 12345;
  let hasBoss = false;
  let brush = T.FLOOR;
  let level = null;
  let placeMode = null; // null = brush; 'erase_marker' | 'door' | 'spawn' | … = markers
  let enemyType = ENEMY_TYPES[0] || 'zombie';
  let propKind = 'barrel';
  let previewBiomeId = 'foundry';
  let room = blankRoom(12, 10);
  const canvas = el('canvas', { class: 'ed-preview' });
  const nameIn = textInput('custom_map', () => {});
  const roomNameIn = textInput('armory', () => {});
  const body = el('div');
  const noteEl = el('div', { class: 'ed-muted', style: { color: '#ffd35a', minHeight: '16px' } });
  let noteTimer = 0;

  root.append(
    el('div', { class: 'ed-muted' }, 'Level painter OR preset room templates (doorways + biome weights) for Rooms generation mode.'),
    el('div', { class: 'ed-row' },
      btn('Full level', () => { mode = 'level'; redraw(); }, 'primary'),
      btn('Preset room', () => { mode = 'room'; redraw(); }),
    ),
    body,
  );

  function showNote(msg) {
    noteEl.textContent = msg || '';
    clearTimeout(noteTimer);
    if (msg) noteTimer = setTimeout(() => { noteEl.textContent = ''; }, 2200);
  }

  function redraw() {
    clear(body);
    if (mode === 'level') renderLevelUI();
    else renderRoomUI();
  }

  function renderLevelUI() {
    const warnEl = el('div', { class: 'ed-muted', style: { color: '#e03b3b' } });
    function refreshWarn() {
      if (!level) { warnEl.textContent = ''; return; }
      const issues = [];
      if (!(level.spawns || []).length) issues.push('no spawns');
      if (!(level.extracts || []).length) issues.push('no extracts');
      warnEl.textContent = issues.length ? `Missing: ${issues.join(', ')}` : '';
    }
    function regen() {
      level = generateLevel({
        seed, biome: BIOMES[biomeId], hasBoss, players: 1,
        genOverrides: getGenOverrides(),
        presetRooms: getPresetRoomList(),
      });
      drawLevel(canvas, level, 2);
      refreshWarn();
    }
    function paint(ev) {
      if (!level) return;
      const { tx, ty } = canvasTile(canvas, ev, 2);
      if (tx < 0 || ty < 0 || tx >= level.w || ty >= level.h) return;
      if (placeMode === 'spawn') {
        level.spawns.push([tx, ty]);
        level.grid[ty * level.w + tx] = T.PAD;
      } else if (placeMode === 'hatch' || placeMode === 'waypoint') {
        level.extracts.push({ id: placeMode + level.extracts.length, type: placeMode, x: tx, y: ty });
      } else if (['ammo', 'main_small', 'main_big', 'breach', 'vault', 'weapon'].includes(placeMode)) {
        level.containers.push({ id: 'c' + level.containers.length, x: tx, y: ty, kind: placeMode });
      }
      else if (placeMode === 'enemy') level.enemies.push({ id: 'e' + level.enemies.length, type: enemyType, x: tx, y: ty });
      else level.grid[ty * level.w + tx] = brush;
      drawLevel(canvas, level, 2);
      refreshWarn();
    }
    bindPaint(canvas, paint);

    const enemySel = el('select', { onChange: (e) => { enemyType = e.target.value; } },
      ...ENEMY_TYPES.map((k) => el('option', { value: k }, k)));

    body.append(
      el('div', { class: 'ed-row' },
        el('select', { onChange: (e) => { biomeId = e.target.value; regen(); } },
          ...BIOME_LIST.map((b) => el('option', { value: b.id }, b.name))),
        numInput(seed, (n) => { seed = n | 0; regen(); }),
        btn('Random seed', () => { seed = (Math.random() * 0xffffffff) >>> 0; regen(); }),
        el('label', {}, el('input', { type: 'checkbox', onChange: (e) => { hasBoss = e.target.checked; regen(); } }), ' boss'),
        btn('Generate', regen, 'primary'),
        btn('New blank', () => {
          const w = Math.max(16, Number(prompt('Width', '48')) || 48);
          const h = Math.max(16, Number(prompt('Height', String(w)) || w));
          level = blankLevel(w, h, biomeId, seed, hasBoss);
          drawLevel(canvas, level, 2);
          refreshWarn();
        }),
      ),
      el('h3', {}, 'Brush'),
      el('div', { class: 'ed-row' }, ...BRUSH.filter(([n]) => n !== 'erase').map(([name, t]) => btn(name, () => { brush = t; placeMode = null; }))),
      el('h3', {}, 'Place'),
      el('div', { class: 'ed-row' },
        ...['spawn', 'hatch', 'waypoint', 'ammo', 'main_small', 'main_big', 'breach', 'vault', 'weapon', 'enemy'].map((m) => btn(m, () => { placeMode = m; })),
        enemySel,
      ),
      canvas,
      el('h3', {}, 'Save / play level'),
      warnEl,
      el('div', { class: 'ed-row' }, nameIn,
        btn('Save map', () => {
          if (!level) return;
          if (!(level.spawns || []).length && !confirm('Map has no spawns. Save anyway?')) return;
          setHandMap(nameIn.value.trim() || 'map', serialize(level, biomeId, hasBoss, seed));
          listMaps();
        }, 'primary'),
        btn('Play-test', () => {
          if (!level) return;
          const issues = [];
          if (!(level.spawns || []).length) issues.push('spawns');
          if (!(level.extracts || []).length) issues.push('extracts');
          if (issues.length && !confirm(`Map is missing ${issues.join(', ')}. Play anyway?`)) return;
          if (!(level.spawns || []).length) { alert('Need at least one spawn to play.'); return; }
          app.startRaid({
            biome: BIOMES[biomeId], seed, hasBoss, net: null,
            roster: [{ id: 'me', name: save.data.name, team: 1, index: 0 }],
            myId: 'me', handLevel: hydrate(serialize(level, biomeId, hasBoss, seed)),
          });
        }),
      ),
      el('div', { id: 'ed-map-list' }),
    );
    regen();
    listMaps();
  }

  function renderRoomUI() {
    const meta = el('div');
    const brushRow = el('div', { class: 'ed-row', id: 'ed-room-brush' });
    const markerRow = el('div', { class: 'ed-row', id: 'ed-room-markers' });
    const toolButtons = [];

    function paintRoom() {
      const scale = fitRoomScale(room);
      drawRoom(canvas, room, scale, previewBiomeId);
    }

    function setTool(nextPlaceMode, nextBrush = brush) {
      placeMode = nextPlaceMode;
      if (nextPlaceMode == null) brush = nextBrush;
      refreshToolHighlight();
    }

    function refreshToolHighlight() {
      for (const { el: b, isActive } of toolButtons) {
        b.classList.toggle('primary', !!isActive());
      }
    }

    function addToolBtn(label, isActive, onPick, title = '') {
      const b = btn(label, () => { onPick(); refreshToolHighlight(); });
      if (title) b.title = title;
      toolButtons.push({ el: b, isActive });
      return b;
    }

    function onPaint(ev) {
      const { tx, ty } = canvasTile(canvas, ev, room);
      if (tx < 0 || ty < 0 || tx >= room.w || ty >= room.h) return;
      if (placeMode === 'erase_marker') {
        eraseMarkerAt(room, tx, ty);
        paintRoom();
        return;
      }
      if (placeMode) {
        const res = placeMarker(room, tx, ty, placeMode, { enemyType, propKind });
        if (res.note) showNote(res.note);
        paintRoom();
        return;
      }
      // Brush paint overwrites markers on that tile
      paintBrushAt(room, tx, ty, brush);
      paintRoom();
    }
    bindPaint(canvas, onPaint);

    const enemySel = el('select', {
      title: 'Enemy type for the Enemy marker',
      onChange: (e) => { enemyType = e.target.value; setTool('enemy'); },
    }, ...ENEMY_TYPES.map((k) => el('option', { value: k }, k)));

    function rebuildPropSelect() {
      const kinds = propKindsForBiome(previewBiomeId);
      if (!kinds.includes(propKind)) propKind = kinds[0] || 'barrel';
      clear(propSel);
      for (const k of kinds) {
        propSel.appendChild(el('option', {
          value: k,
          ...(propKind === k ? { selected: 'selected' } : {}),
        }, k));
      }
    }
    const propSel = el('select', {
      title: 'Prop kind — decoration / obstacle (from biome propSet)',
      onChange: (e) => { propKind = e.target.value; setTool('prop'); },
    });
    rebuildPropSelect();

    // Brush tools
    for (const [name, t] of BRUSH) {
      brushRow.appendChild(addToolBtn(name, () => placeMode == null && brush === t, () => setTool(null, t)));
    }

    // Marker tools
    markerRow.appendChild(addToolBtn('Erase', () => placeMode === 'erase_marker', () => setTool('erase_marker'),
      'Remove markers on a tile and restore floor (does not erase room tiles)'));
    markerRow.appendChild(addToolBtn('Doorway', () => placeMode === 'door', () => setTool('door'),
      'Doorways go on the room edge only'));
    markerRow.appendChild(addToolBtn('Spawn', () => placeMode === 'spawn', () => setTool('spawn')));
    markerRow.appendChild(addToolBtn('hatch', () => placeMode === 'hatch', () => setTool('hatch'),
      'Preferred hatch extract position (key + 30s open)'));
    markerRow.appendChild(addToolBtn('exit_small', () => placeMode === 'exit_small', () => setTool('exit_small'),
      'Additional extract spot'));
    for (const m of CONTAINER_KINDS) {
      markerRow.appendChild(addToolBtn(m, () => placeMode === m, () => setTool(m)));
    }
    markerRow.appendChild(addToolBtn('Enemy', () => placeMode === 'enemy', () => setTool('enemy')));
    markerRow.appendChild(enemySel);
    markerRow.appendChild(addToolBtn('Prop', () => placeMode === 'prop', () => setTool('prop'),
      'Props are decorations / obstacles'));
    markerRow.appendChild(el('label', { title: 'Props are decorations / obstacles', style: { minWidth: 'auto' } }, 'kind'));
    markerRow.appendChild(propSel);

    // Default: doorway was wrongly always primary — start on floor brush
    placeMode = null;
    brush = T.FLOOR;

    function refreshMeta() {
      clear(meta);
      meta.append(
        fieldRow('countMin', numInput(room.countMin, (n) => { room.countMin = n | 0; })),
        fieldRow('countMax', numInput(room.countMax, (n) => { room.countMax = n | 0; })),
        el('div', { class: 'ed-row' },
          el('label', {}, el('input', {
            type: 'checkbox',
            ...(room.allowRotate !== false ? { checked: 'checked' } : {}),
            onChange: (e) => { room.allowRotate = e.target.checked; },
          }), ' rotate'),
          el('label', {}, el('input', {
            type: 'checkbox',
            ...(room.allowFlip !== false ? { checked: 'checked' } : {}),
            onChange: (e) => { room.allowFlip = e.target.checked; },
          }), ' flip'),
        ),
        el('h3', {}, 'Biome weights'),
        ...BIOME_LIST.map((b) => fieldRow(b.id, numInput(room.biomeWeights?.[b.id] ?? 1, (n) => {
          room.biomeWeights = room.biomeWeights || { foundry: 1, conservatory: 1, catacombs: 1, observatory: 1 };
          room.biomeWeights[b.id] = n;
        }, { min: 0, max: 10, step: 0.1 }))),
      );
    }

    const biomePreviewSel = el('select', {
      title: 'Preview palette',
      onChange: (e) => {
        previewBiomeId = e.target.value;
        rebuildPropSelect();
        paintRoom();
      },
    }, ...BIOME_LIST.map((b) => el('option', {
      value: b.id,
      ...(previewBiomeId === b.id ? { selected: 'selected' } : {}),
    }, b.name)));

    body.append(
      el('div', { class: 'ed-muted' }, 'Paint irregular rooms (Brush Erase = outside). Marker Erase clears markers only. Doorways only on edges. One marker per tile — newest wins.'),
      el('div', { class: 'ed-row' },
        roomNameIn,
        fieldRow('W', numInput(room.w, (n) => { resizeRoom(Math.max(3, n | 0), room.h); paintRoom(); refreshMeta(); })),
        fieldRow('H', numInput(room.h, (n) => { resizeRoom(room.w, Math.max(3, n | 0)); paintRoom(); refreshMeta(); })),
        btn('Clear', () => { room = blankRoom(room.w, room.h); paintRoom(); }),
      ),
      fieldRow('roomType', (() => {
        const types = ['normal', 'spawn', 'waypoint', 'hatch', 'vault', 'breach', 'boss', 'ammo_depot', 'collapsed_shaft', 'foreman_office', 'nest_chamber', 'glowshroom_grotto', 'overgrown_armory', 'heart_tree', 'crypt_candles', 'offering_altar', 'reliquary', 'power_switch', 'seal_plate', 'plaque'];
        const sel = el('select', { onChange: (e) => { room.roomType = e.target.value; } },
          ...types.map((t) => el('option', { value: t, ...(room.roomType === t ? { selected: 'selected' } : {}) }, t)));
        return sel;
      })()),
      el('div', { class: 'ed-row' },
        el('label', { style: { minWidth: 'auto' } }, 'Preview biome'),
        biomePreviewSel,
      ),
      el('h3', {}, 'Brush'),
      brushRow,
      el('h3', {}, 'Markers'),
      markerRow,
      noteEl,
      el('div', {
        class: 'ed-canvas-wrap',
        style: {
          maxHeight: 'min(320px, 42vh)',
          overflow: 'auto',
          border: '1px solid #3a3546',
          background: '#0b0a0e',
        },
      }, canvas),
      meta,
      el('div', { class: 'ed-row' },
        btn('Save preset room', () => {
          const name = roomNameIn.value.trim() || 'room';
          room.name = name;
          setPresetRoom(name, serializeRoom(room));
          listRooms();
        }, 'primary'),
      ),
      el('div', { id: 'ed-room-list' }),
    );
    refreshMeta();
    refreshToolHighlight();
    paintRoom();
    listRooms();
  }

  function resizeRoom(w, h) {
    const next = blankRoom(w, h);
    for (let y = 0; y < Math.min(h, room.h); y++)
      for (let x = 0; x < Math.min(w, room.w); x++) next.grid[y * w + x] = room.grid[y * room.w + x];
    next.doors = (room.doors || []).filter((d) => d.x < w && d.y < h && edgeDir(d.x, d.y, w, h));
    next.containers = (room.containers || []).filter((c) => c.x < w && c.y < h);
    next.props = (room.props || []).filter((p) => p.x < w && p.y < h);
    next.enemies = (room.enemies || []).filter((e) => e.x < w && e.y < h);
    next.spawns = (room.spawns || []).filter((s) => s[0] < w && s[1] < h);
    next.exits = (room.exits || []).filter((e) => e.x < w && e.y < h);
    next.biomeWeights = room.biomeWeights;
    next.roomType = room.roomType || 'normal';
    next.countMin = room.countMin;
    next.countMax = room.countMax;
    next.allowRotate = room.allowRotate;
    next.allowFlip = room.allowFlip;
    next.name = room.name;
    room = next;
  }

  function listMaps() {
    const box = body.querySelector('#ed-map-list');
    if (!box) return;
    clear(box);
    const maps = getEditorState().maps || {};
    for (const name of Object.keys(maps)) {
      box.appendChild(el('div', { class: 'ed-row' },
        el('span', {}, `${name}${maps[name].biomeId ? ` [${maps[name].biomeId}]` : ''}`),
        btn('Load', () => {
          level = hydrate(maps[name]);
          if (maps[name].biomeId) biomeId = maps[name].biomeId;
          if (maps[name].seed != null) seed = maps[name].seed;
          if (maps[name].hasBoss != null) hasBoss = !!maps[name].hasBoss;
          drawLevel(canvas, level, 2);
        }),
        btn('Play', () => {
          const bid = maps[name].biomeId || biomeId;
          app.startRaid({
            biome: BIOMES[bid], seed: maps[name].seed || seed, hasBoss: !!maps[name].hasBoss, net: null,
            roster: [{ id: 'me', name: save.data.name, team: 1, index: 0 }], myId: 'me',
            handLevel: hydrate(maps[name]),
          });
        }),
        btn('Del', () => { deleteHandMap(name); listMaps(); }, 'danger'),
      ));
    }
  }

  function listRooms() {
    const box = body.querySelector('#ed-room-list');
    if (!box) return;
    clear(box);
    const rooms = getEditorState().presetRooms || {};
    for (const name of Object.keys(rooms)) {
      box.appendChild(el('div', { class: 'ed-row' },
        el('span', {}, `${name} (${rooms[name].w}×${rooms[name].h}, doors ${(rooms[name].doors || []).length})`),
        btn('Load', () => { room = hydrateRoom(rooms[name]); roomNameIn.value = name; redraw(); }),
        btn('Del', () => { deletePresetRoom(name); listRooms(); }, 'danger'),
      ));
    }
  }

  redraw();
}

function blankLevel(w, h, biomeId, seed, hasBoss) {
  const grid = new Uint8Array(w * h);
  grid.fill(T.WALL);
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) grid[y * w + x] = T.FLOOR;
  const cx = Math.floor(w / 2);
  const cy = Math.floor(h / 2);
  return {
    w, h, grid,
    spawns: [[cx, cy], [cx + 2, cy], [cx - 2, cy], [cx, cy + 2]],
    rooms: { vaults: [], breach: [], boss: null },
    extracts: [], generator: null, portalSpots: [],
    containers: [], props: [], enemies: [], lore: [],
    miasmaOrigin: { x: 3, y: 3 },
    seed, biomeId, hasBoss: !!hasBoss,
  };
}

function blankRoom(w, h) {
  const grid = new Array(w * h).fill(ROOM_EMPTY);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) grid[y * w + x] = T.FLOOR;
  for (let x = 0; x < w; x++) { grid[x] = T.WALL; grid[(h - 1) * w + x] = T.WALL; }
  for (let y = 0; y < h; y++) { grid[y * w] = T.WALL; grid[y * w + w - 1] = T.WALL; }
  return {
    name: 'room', roomType: 'normal', w, h, grid,
    doors: [], containers: [], props: [], enemies: [], spawns: [], exits: [],
    biomeWeights: { foundry: 1, conservatory: 1, catacombs: 1, observatory: 1 },
    countMin: 0, countMax: 2,
    allowRotate: true, allowFlip: true,
  };
}

function serializeRoom(room) {
  return {
    name: room.name, roomType: room.roomType || 'normal', w: room.w, h: room.h,
    grid: encodeGrid(room.grid),
    doors: room.doors || [],
    containers: room.containers || [],
    props: room.props || [],
    enemies: room.enemies || [],
    spawns: room.spawns || [],
    exits: room.exits || [],
    biomeWeights: room.biomeWeights || { foundry: 1, conservatory: 1, catacombs: 1, observatory: 1 },
    countMin: room.countMin ?? 0,
    countMax: room.countMax ?? 2,
    allowRotate: room.allowRotate !== false,
    allowFlip: room.allowFlip !== false,
  };
}

function hydrateRoom(data) {
  return { ...structuredClone(data), grid: Array.from(decodeGrid(data.grid, data.w * data.h)) };
}

function serialize(level, biomeId, hasBoss, seed) {
  return {
    w: level.w, h: level.h,
    grid: encodeGrid(level.grid),
    spawns: level.spawns, rooms: level.rooms, extracts: level.extracts,
    generator: level.generator, portalSpots: level.portalSpots,
    containers: level.containers, props: level.props, enemies: level.enemies, lore: level.lore,
    miasmaOrigin: level.miasmaOrigin,
    seed: seed ?? level.seed,
    biomeId: biomeId || level.biomeId || 'foundry',
    hasBoss: !!(hasBoss ?? level.hasBoss),
  };
}

function hydrate(data) {
  const grid = decodeGrid(data.grid, data.w * data.h);
  return { ...structuredClone(data), grid: grid instanceof Uint8Array ? grid : Uint8Array.from(grid) };
}

/** Map pointer to tile. Pass room (or {w,h}) so CSS-scaled canvas stays accurate. */
function canvasTile(canvas, ev, roomOrScale) {
  const rect = canvas.getBoundingClientRect();
  if (roomOrScale && typeof roomOrScale === 'object' && roomOrScale.w) {
    const tw = rect.width / roomOrScale.w;
    const th = rect.height / roomOrScale.h;
    return {
      tx: Math.floor((ev.clientX - rect.left) / tw),
      ty: Math.floor((ev.clientY - rect.top) / th),
    };
  }
  const scale = roomOrScale || 2;
  const sx = canvas.width / rect.width;
  const sy = canvas.height / rect.height;
  return {
    tx: Math.floor(((ev.clientX - rect.left) * sx) / scale),
    ty: Math.floor(((ev.clientY - rect.top) * sy) / scale),
  };
}

/** Pick a tile scale so the room preview fits the editor panel. */
function fitRoomScale(room) {
  const body = document.querySelector('#scorma-editor .ed-body');
  const availW = Math.max(120, (body?.clientWidth || 420) - 28);
  const availH = Math.max(100, Math.min(300, Math.floor((body?.clientHeight || 700) * 0.38)));
  const sx = Math.floor(availW / Math.max(1, room.w));
  const sy = Math.floor(availH / Math.max(1, room.h));
  return Math.max(6, Math.min(14, sx, sy));
}

function bindPaint(canvas, fn) {
  canvas.onpointerdown = fn;
  canvas.onpointermove = (e) => { if (e.buttons === 1) fn(e); };
}

function drawRoom(canvas, room, scale, biomeId = 'foundry') {
  canvas.width = room.w * scale;
  canvas.height = room.h * scale;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const colors = tileColorsFromPalette(BIOMES[biomeId]?.palette);
  for (let y = 0; y < room.h; y++)
    for (let x = 0; x < room.w; x++) {
      const t = room.grid[y * room.w + x];
      ctx.fillStyle = t === ROOM_EMPTY ? colors.empty : (colors[t] || TILE_COLORS[t] || '#000');
      ctx.fillRect(x * scale, y * scale, scale, scale);
    }
  for (const d of room.doors || []) {
    ctx.fillStyle = '#4aa3ff';
    ctx.fillRect(d.x * scale, d.y * scale, scale, scale);
  }
  for (const c of room.containers || []) {
    ctx.fillStyle = '#c9a062';
    ctx.fillRect(c.x * scale + 2, c.y * scale + 2, scale - 4, scale - 4);
  }
  for (const p of room.props || []) {
    ctx.fillStyle = '#5ec8b0';
    ctx.fillRect(p.x * scale + 2, p.y * scale + 2, scale - 4, scale - 4);
    ctx.fillStyle = '#0b1f1c';
    ctx.font = `${Math.max(8, scale - 4)}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(propGlyph(p.kind), p.x * scale + scale / 2, p.y * scale + scale / 2 + 0.5);
  }
  for (const e of room.enemies || []) {
    ctx.fillStyle = '#e03b3b';
    ctx.fillRect(e.x * scale + 3, e.y * scale + 3, scale - 6, scale - 6);
  }
  for (const s of room.spawns || []) {
    ctx.fillStyle = '#7cf09a';
    ctx.fillRect(s[0] * scale + 1, s[1] * scale + 1, scale - 2, scale - 2);
  }
  for (const ex of room.exits || []) {
    ctx.fillStyle = ex.type === 'hatch' ? '#7fd0ff' : '#ffd35a';
    ctx.fillRect(ex.x * scale + 2, ex.y * scale + 2, scale - 4, scale - 4);
  }
}

// Re-export helpers for tests / other tabs
export {
  clearMarkersAt, eraseMarkerAt, placeMarker, paintBrushAt,
  edgeDir, propKindsForBiome, propGlyph, tileColorsFromPalette,
};
