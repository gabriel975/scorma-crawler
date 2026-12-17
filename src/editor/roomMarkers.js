/**
 * Pure helpers for the preset-room marker editor (Map tab).
 * One marker per tile: placing or painting clears every other marker type first.
 */
import { T } from '../gen/cave.js';
import { BIOMES, BIOME_LIST } from '../data/biomes.js';
import { ROOM_EMPTY } from '../gen/rooms.js';

/** All known prop kinds across biomes (fallback when no biome selected). */
export function allPropKinds() {
  const set = new Set();
  for (const b of BIOME_LIST) for (const k of b.propSet || []) set.add(k);
  return [...set];
}

/** Prop kinds for a biome id, or every kind if biome is missing/empty. */
export function propKindsForBiome(biomeId) {
  const b = biomeId && BIOMES[biomeId];
  if (b?.propSet?.length) return b.propSet.slice();
  return allPropKinds();
}

export function edgeDir(x, y, w, h) {
  if (y === 0) return 'n';
  if (y === h - 1) return 's';
  if (x === 0) return 'w';
  if (x === w - 1) return 'e';
  return null;
}

/** Remove every marker type at (x,y). Does not change the tile. */
export function clearMarkersAt(room, x, y) {
  if (!room) return;
  room.doors = (room.doors || []).filter((d) => !(d.x === x && d.y === y));
  room.containers = (room.containers || []).filter((c) => !(c.x === x && c.y === y));
  room.enemies = (room.enemies || []).filter((e) => !(e.x === x && e.y === y));
  room.props = (room.props || []).filter((p) => !(p.x === x && p.y === y));
  room.spawns = (room.spawns || []).filter((s) => {
    const sx = Array.isArray(s) ? s[0] : s.x;
    const sy = Array.isArray(s) ? s[1] : s.y;
    return !(sx === x && sy === y);
  });
  // Optional / future marker lists
  room.exits = (room.exits || []).filter((e) => !(e.x === x && e.y === y));
  room.quest = (room.quest || []).filter((q) => !(q.x === x && q.y === y));
  if (room.spots) {
    for (const key of ['containers', 'quest', 'props', 'spawns', 'enemies', 'exits']) {
      if (!Array.isArray(room.spots[key])) continue;
      room.spots[key] = room.spots[key].filter((m) => {
        const mx = m.x ?? m[0];
        const my = m.y ?? m[1];
        return !(mx === x && my === y);
      });
    }
  }
}

/**
 * Marker erase: clear markers at tile and set tile to floor.
 * Does not turn tiles into ROOM_EMPTY (brush erase handles that).
 */
export function eraseMarkerAt(room, x, y) {
  if (!room || x < 0 || y < 0 || x >= room.w || y >= room.h) return false;
  clearMarkersAt(room, x, y);
  room.grid[y * room.w + x] = T.FLOOR;
  return true;
}

/**
 * Place a marker after clearing others on the tile.
 * kind: 'door'|'spawn'|'prop'|'enemy'|container kinds|'hatch'|'exit_small'|…
 * Returns { ok, note? }.
 */
export function placeMarker(room, x, y, kind, opts = {}) {
  if (!room || x < 0 || y < 0 || x >= room.w || y >= room.h) {
    return { ok: false };
  }
  if (kind === 'door' || kind === 'doorway') {
    const dir = edgeDir(x, y, room.w, room.h);
    if (!dir) {
      return { ok: false, note: "Doorways go on the room's edge" };
    }
    clearMarkersAt(room, x, y);
    room.doors = room.doors || [];
    room.doors.push({ x, y, dir });
    room.grid[y * room.w + x] = T.FLOOR;
    return { ok: true };
  }

  clearMarkersAt(room, x, y);

  if (kind === 'spawn') {
    room.spawns = room.spawns || [];
    room.spawns.push([x, y]);
    room.grid[y * room.w + x] = T.PAD;
    return { ok: true };
  }
  if (kind === 'enemy') {
    room.enemies = room.enemies || [];
    room.enemies.push({ x, y, type: opts.enemyType || 'zombie' });
    room.grid[y * room.w + x] = T.FLOOR;
    return { ok: true };
  }
  if (kind === 'prop') {
    room.props = room.props || [];
    room.props.push({ x, y, kind: opts.propKind || 'barrel' });
    room.grid[y * room.w + x] = T.FLOOR;
    return { ok: true };
  }
  if (['ammo', 'main_small', 'main_big', 'breach', 'vault', 'weapon'].includes(kind)) {
    room.containers = room.containers || [];
    room.containers.push({ x, y, kind });
    room.grid[y * room.w + x] = T.FLOOR;
    return { ok: true };
  }
  if (kind === 'hatch' || kind === 'exit_small' || kind === 'waypoint') {
    room.exits = room.exits || [];
    room.exits.push({ x, y, type: kind });
    room.grid[y * room.w + x] = T.FLOOR;
    return { ok: true };
  }
  return { ok: false };
}

/**
 * Paint a brush tile: clears markers on that cell first (overwrite rule).
 * brushErase (ROOM_EMPTY) leaves the tile empty; other brushes replace the tile kind.
 */
export function paintBrushAt(room, x, y, brush) {
  if (!room || x < 0 || y < 0 || x >= room.w || y >= room.h) return false;
  clearMarkersAt(room, x, y);
  room.grid[y * room.w + x] = brush;
  return true;
}

/** Short glyph for prop preview (first letter, special-cased a few). */
export function propGlyph(kind) {
  if (!kind) return '?';
  const map = {
    barrel: 'B', bones: 'K', mushroom: 'M', glowshroom: 'G',
    pillar: 'P', candles: 'C', scrap: 'S', root: 'R',
    lamp_post: 'L', rail: '=', pod: 'o',
  };
  return map[kind] || kind[0].toUpperCase();
}

/** Editor tile colors derived from a biome palette (readable defaults if missing). */
export function tileColorsFromPalette(palette) {
  const p = palette || {};
  const floor = p.floor?.[0] || '#4a4c50';
  return {
    [T.FLOOR]: floor,
    [T.WALL]: p.wallTop || '#2a2a2e',
    [T.WATER]: p.water || '#1c2a33',
    [T.CRACK]: p.accent || '#c08a3a',
    [T.VAULT_DOOR]: '#ffd35a',
    [T.VAULT_FLOOR]: p.floor?.[2] || floor,
    [T.RUBBLE]: p.floor?.[3] || floor,
    [T.PAD]: p.accent || '#7a6450',
    empty: p.bg || '#111018',
  };
}

export { ROOM_EMPTY, T };
