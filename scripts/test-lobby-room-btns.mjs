/**
 * Static: Host Room / Join Room are only shown when not in a multiplayer room.
 */
import './stub-location.mjs';
import assert from 'assert';
import fs from 'fs';
import { readStashSource } from './stash-src.mjs';

const stash = readStashSource();
const lobbyStart = stash.indexOf('  renderLobby(body)');
const lobbyEnd = stash.indexOf('  renderLobbyStage(net)');
assert.ok(lobbyStart >= 0 && lobbyEnd > lobbyStart, 'renderLobby present');
const lobby = stash.slice(lobbyStart, lobbyEnd);

assert.ok(
  /if\s*\(\s*!net\s*\)\s*\{[\s\S]*btn\('Host Room'[\s\S]*btn\('Join Room'/.test(lobby),
  'Host Room and Join Room gated behind !net',
);
assert.ok(
  /if\s*\(\s*!net\s*\)\s*\{[\s\S]*if\s*\(\s*this\.joinOpen\s*\)\s*\{/.test(lobby),
  'Join code / Open Rooms panel nested under !net',
);
assert.ok(
  /if\s*\(\s*net\s*\)\s*topActions\.appendChild\(this\.renderPartyRoomCode\(net\)\)/.test(lobby),
  'room code / Leave / Public-Private stay when in room',
);
// Host/Join must not be appended unconditionally outside the !net gate.
assert.ok(
  !/topActions\.appendChild\(h\('div\.lobby-room-btns'[\s\S]*Host Room[\s\S]*Join Room[\s\S]*\)\);\s*if \(this\.joinOpen && !net\)/.test(lobby),
  'old always-on Host/Join pattern removed',
);
assert.ok(
  /leaveParty\(\)\s*\{[\s\S]*?this\.setJoinOpen\(false\)/.test(stash),
  'leaveParty resets Join UI so Host/Join reappear',
);
assert.ok(
  /confirmLeaveParty\(\)[\s\S]*?this\.leaveParty\(\);\s*this\.goLobby\(\)/.test(stash),
  'leave/close re-renders lobby after leaveParty',
);
assert.ok(
  /net\.on\('kicked'[\s\S]*?this\.leaveParty\(\);\s*this\.goLobby\(\)/.test(stash),
  'kick path restores Host/Join via leaveParty + goLobby',
);
assert.ok(
  /net\.on\('hostLost'[\s\S]*?this\.leaveParty\(\);\s*this\.goLobby\(\)/.test(stash),
  'disconnect path restores Host/Join via leaveParty + goLobby',
);

console.log('test-lobby-room-btns: ok');
