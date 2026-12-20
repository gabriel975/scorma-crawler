/**
 * Open Rooms directory: pure store + visibility defaults + feature-flag no-op.
 * No PeerJS network required.
 */
import './stub-location.mjs';
import assert from 'assert';
import fs from 'fs';
import {
  createRoomStore,
  normalizeRoomEntry,
  defaultRoomPublic,
  isOpenRoomsEnabled,
  syncPublicRoom,
  teardownOpenRoomsDirectory,
  ROOM_TTL_MS,
  MAX_PLAYERS,
  DIR_PEER_ID,
} from '../src/net/directory.js';
import { OPEN_ROOMS_ENABLED } from '../src/config.js';

// --- source / rollback markers ---
{
  const cfg = fs.readFileSync('src/config.js', 'utf8');
  const dir = fs.readFileSync('src/net/directory.js', 'utf8');
  const stash = fs.readFileSync('src/ui/stash.js', 'utf8');
  const net = fs.readFileSync('src/net/net.js', 'utf8');
  assert.ok(/export const OPEN_ROOMS_ENABLED\s*=\s*true/.test(cfg), 'OPEN_ROOMS_ENABLED flag');
  assert.ok(dir.includes('scorma-crawler-v1-DIR'), 'well-known directory peer id');
  assert.strictEqual(DIR_PEER_ID, 'scorma-crawler-v1-DIR');
  assert.ok(dir.includes('createRoomStore'), 'isolated room store');
  assert.ok(stash.includes('Open Rooms'), 'Open Rooms UI');
  assert.ok(stash.includes('roomPublic'), 'Public/Private toggle state');
  assert.ok(stash.includes('renderOpenRoomsPanel'), 'open rooms panel renderer');
  assert.ok(stash.includes('setJoinOpen'), 'Join Room open/close helper');
  assert.ok(net.includes('export function peerOptions'), 'shared peerOptions export');
  // Manual room-code path must remain intact.
  assert.ok(net.includes('host(name, level'), 'manual host intact');
  assert.ok(net.includes('join(code, name'), 'manual join intact');
}

// --- Private by default ---
{
  assert.strictEqual(defaultRoomPublic(), false, 'rooms private by default');
  assert.strictEqual(OPEN_ROOMS_ENABLED, true);
  assert.strictEqual(isOpenRoomsEnabled(), true);
}

// --- normalize ---
{
  const r = normalizeRoomEntry({
    code: 'ab12c',
    hostName: 'Ada',
    map: 'roots',
    players: 2,
    locked: false,
  }, 1000);
  assert.deepStrictEqual(r, {
    code: 'AB12C',
    hostName: 'Ada',
    map: 'roots',
    players: 2,
    maxPlayers: MAX_PLAYERS,
    locked: false,
    updatedAt: 1000,
  });
  assert.strictEqual(normalizeRoomEntry({ code: 'NO' }), null, 'reject short codes');
  assert.strictEqual(normalizeRoomEntry({ code: 'TOOLONGCODE' }).code.length, 5);
  assert.strictEqual(normalizeRoomEntry({ code: 'ABCD', players: 99 }).players, MAX_PLAYERS);
}

// --- upsert / list / remove ---
{
  const store = createRoomStore({ ttlMs: ROOM_TTL_MS });
  const a = store.upsert({
    code: 'AAAAA', hostName: 'HostA', map: 'mines', players: 1, locked: false,
  }, 1000);
  assert.ok(a);
  assert.strictEqual(store.size(), 1);

  store.upsert({
    code: 'BBBBB', hostName: 'HostB', map: 'tombs', players: 3, locked: false,
  }, 2000);
  const listed = store.list(2000);
  assert.strictEqual(listed.length, 2);
  assert.strictEqual(listed[0].code, 'BBBBB', 'newest first');

  store.upsert({
    code: 'AAAAA', hostName: 'HostA2', map: 'roots', players: 2, locked: false,
  }, 3000);
  assert.strictEqual(store.get('AAAAA').hostName, 'HostA2');
  assert.strictEqual(store.get('AAAAA').map, 'roots');
  assert.strictEqual(store.get('AAAAA').players, 2);

  assert.strictEqual(store.remove('BBBBB'), true);
  assert.strictEqual(store.list(3000).length, 1);
  assert.strictEqual(store.remove('NOPE'), false);
}

// --- prune stale (~25s) ---
{
  const store = createRoomStore({ ttlMs: 25000 });
  store.upsert({ code: 'OLD01', hostName: 'Old', map: 'mines', players: 1 }, 0);
  store.upsert({ code: 'NEW01', hostName: 'New', map: 'mines', players: 1 }, 20000);
  assert.strictEqual(store.prune(24999), 0, 'within ttl');
  assert.strictEqual(store.size(), 2);
  assert.strictEqual(store.prune(25001), 1, 'old pruned');
  assert.strictEqual(store.list(25001).map((r) => r.code).join(','), 'NEW01');
}

// --- Private by default; Public opt-in registers; Private removes ---
{
  // Fresh host starts Private → not listed until toggled Public.
  assert.strictEqual(defaultRoomPublic(), false);
  const store = createRoomStore();
  assert.strictEqual(store.list(1).length, 0, 'private-by-default: nothing listed');
  // Host toggles Private → Public → upsert
  store.upsert({ code: 'PUB01', hostName: 'P', map: 'mines', players: 1, locked: false }, 1);
  assert.strictEqual(store.list(1).length, 1, 'public opt-in registers');
  // Host toggles Public → Private → remove
  store.remove('PUB01');
  assert.strictEqual(store.list(2).length, 0, 'private removes listing');
  // Toggle back to Public → re-register
  store.upsert({ code: 'PUB01', hostName: 'P', map: 'mines', players: 1, locked: false }, 3);
  assert.strictEqual(store.list(3).length, 1, 'public re-registers');
}

// --- locked / in-raid updates ---
{
  const store = createRoomStore();
  store.upsert({ code: 'RAID1', hostName: 'R', map: 'mines', players: 2, locked: false }, 10);
  store.upsert({ code: 'RAID1', hostName: 'R', map: 'mines', players: 2, locked: true }, 11);
  const locked = store.get('RAID1');
  assert.strictEqual(locked.locked, true, 'raid sets locked');
  store.upsert({ code: 'RAID1', hostName: 'R', map: 'mines', players: 2, locked: false }, 12);
  assert.strictEqual(store.get('RAID1').locked, false, 'return to lobby clears locked');
}

// --- player count / map updates on roster changes ---
{
  const store = createRoomStore();
  store.upsert({ code: 'TEAM1', hostName: 'T', map: 'mines', players: 1 }, 1);
  store.upsert({ code: 'TEAM1', hostName: 'T', map: 'roots', players: 4 }, 2);
  const e = store.get('TEAM1');
  assert.strictEqual(e.players, 4);
  assert.strictEqual(e.map, 'roots');
}

// --- OPEN_ROOMS_ENABLED = false clean no-op ---
{
  teardownOpenRoomsDirectory();
  const result = await syncPublicRoom(
    { code: 'ZZZZZ', hostName: 'X', map: 'mines', players: 1 },
    { enabled: false },
  );
  assert.strictEqual(result, false, 'enabled:false is a clean no-op');
  assert.strictEqual(
    await syncPublicRoom({ code: 'ZZZZZ', hostName: 'X', map: 'mines', players: 1 }, { enabled: false, isPublic: true }),
    false,
  );

  // Source-level: stash / directory must gate on OPEN_ROOMS_ENABLED.
  const stash = fs.readFileSync('src/ui/stash.js', 'utf8');
  const dirSrc = fs.readFileSync('src/net/directory.js', 'utf8');
  // Open Rooms panel is NOT on the default lobby — only while Join Room UI is open,
  // and Host/Join entry UI itself is omitted while already in a room (`if (!net)`).
  assert.ok(
    /if\s*\(\s*!net\s*\)\s*\{[\s\S]*?if\s*\(\s*this\.joinOpen\s*\)\s*\{[\s\S]*?if\s*\(\s*OPEN_ROOMS_ENABLED\s*\)\s*topActions\.appendChild\(this\.renderOpenRoomsPanel\(\)\)/.test(stash),
    'Open Rooms panel only inside Join Room UI when not in a room',
  );
  assert.ok(!/if \(OPEN_ROOMS_ENABLED && !net\) topActions\.appendChild\(this\.renderOpenRoomsPanel\(\)\)/.test(stash),
    'Open Rooms not shown on default lobby');
  assert.ok(stash.includes('OPEN_ROOMS_ENABLED && net.isHost'), 'visibility toggle gated');
  assert.ok(/setJoinOpen\(false\)/.test(stash), 'Cancel/close stops Join + Open Rooms');
  assert.ok(/if \(!this\.joinOpen \|\| liveNet\?\.connected\) return;/.test(stash), 'refresh gated on joinOpen');
  assert.ok(dirSrc.includes('if (!OPEN_ROOMS_ENABLED) return null'), 'getDirectory no-op when disabled');
  assert.ok(dirSrc.includes('enabled = OPEN_ROOMS_ENABLED'), 'syncPublicRoom respects enabled gate');
}

// --- Host/Join hidden while in a multiplayer room ---
{
  const stash = fs.readFileSync('src/ui/stash.js', 'utf8');
  const lobby = stash.slice(stash.indexOf('  renderLobby(body)'), stash.indexOf('  renderLobbyStage(net)'));
  assert.ok(/if\s*\(\s*!net\s*\)\s*\{[\s\S]*Host Room[\s\S]*Join Room/.test(lobby),
    'Host Room / Join Room only rendered when not in a room');
  assert.ok(/if\s*\(\s*net\s*\)\s*topActions\.appendChild\(this\.renderPartyRoomCode\(net\)\)/.test(lobby),
    'active room controls stay visible while in a room');
  assert.ok(/leaveParty\(\)\s*\{[\s\S]*setJoinOpen\(false\)/.test(stash),
    'leaveParty closes Join/Open Rooms so Host/Join return cleanly');
}

console.log('test-open-rooms: ok');
