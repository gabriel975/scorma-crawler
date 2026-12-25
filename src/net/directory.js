// @ts-check
/**
 * Experimental PeerJS-only Open Rooms directory.
 *
 * Isolated from room-code multiplayer (`net.js`). Disable via OPEN_ROOMS_ENABLED
 * in config.js — manual Host / Join by Code keeps working either way.
 *
 * Uses a well-known PeerJS id (scorma-crawler-v1-DIR) with self-healing election:
 * whoever successfully claims the id serves an in-memory public room list.
 */
import Peer from 'peerjs';
import { OPEN_ROOMS_ENABLED } from '../config.js';
import { peerOptions } from './net.js';

export const DIR_PEER_ID = 'scorma-crawler-v1-DIR';
export const ROOM_TTL_MS = 25000;
export const HEARTBEAT_MS = 10000;
export const LIST_REFRESH_MS = 9000;
export const MAX_PLAYERS = 4;
export const REELECT_BACKOFF_MIN_MS = 400;
export const REELECT_BACKOFF_MAX_MS = 1400;

/** Normalize / clamp a public room entry. Returns null if code is invalid. */
export function normalizeRoomEntry(partial = {}, now = Date.now(), maxPlayers = MAX_PLAYERS) {
  const code = String(partial.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
  if (code.length < 4) return null;
  const players = Math.max(1, Math.min(maxPlayers, Number(partial.players) || 1));
  return {
    code,
    hostName: String(partial.hostName || 'Crawler').slice(0, 24),
    map: String(partial.map || 'foundry').slice(0, 32),
    players,
    maxPlayers,
    locked: !!partial.locked,
    updatedAt: Number(partial.updatedAt) || now,
  };
}

/** Pure in-memory store used by the elected directory peer (and unit tests). */
export function createRoomStore({ ttlMs = ROOM_TTL_MS, maxPlayers = MAX_PLAYERS } = {}) {
  const rooms = new Map();

  return {
    upsert(partial, now = Date.now()) {
      const entry = normalizeRoomEntry(partial, now, maxPlayers);
      if (!entry) return null;
      rooms.set(entry.code, entry);
      return { ...entry };
    },
    remove(code) {
      const key = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      return rooms.delete(key);
    },
    prune(now = Date.now()) {
      let removed = 0;
      for (const [code, entry] of rooms) {
        if (now - (entry.updatedAt || 0) > ttlMs) {
          rooms.delete(code);
          removed++;
        }
      }
      return removed;
    },
    list(now = Date.now()) {
      this.prune(now);
      return [...rooms.values()]
        .map((r) => ({ ...r }))
        .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    },
    get(code) {
      const key = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      const entry = rooms.get(key);
      return entry ? { ...entry } : null;
    },
    clear() {
      rooms.clear();
    },
    size() {
      return rooms.size;
    },
  };
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function jitterBackoff() {
  return REELECT_BACKOFF_MIN_MS
    + Math.floor(Math.random() * (REELECT_BACKOFF_MAX_MS - REELECT_BACKOFF_MIN_MS + 1));
}

function openPeer(id) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const peer = id === undefined ? new Peer(peerOptions()) : new Peer(id, peerOptions());
    const fail = (err) => {
      if (settled) return;
      settled = true;
      try { peer.destroy(); } catch (_) { /* ignore */ }
      reject(err);
    };
    const timer = setTimeout(() => fail(new Error('Peer open timed out')), 12000);
    peer.once('error', (err) => fail(err));
    peer.once('open', (openId) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ peer, id: openId });
    });
  });
}

function waitConnOpen(conn, timeoutMs = 10000) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const done = (fn, arg) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn(arg);
    };
    const timer = setTimeout(() => done(reject, new Error('Directory connection timed out')), timeoutMs);
    conn.once('open', () => done(resolve, conn));
    conn.once('error', (err) => done(reject, err));
  });
}

/**
 * Directory networking session. Separate Peer instance from the game/party peer.
 * Safe no-op when OPEN_ROOMS_ENABLED is false.
 */
export class OpenRoomsDirectory {
  constructor() {
    this.role = null; // 'client' | 'server' | null
    this.peer = null;
    this.dirConn = null; // client → directory DataConnection
    this.store = createRoomStore();
    this.connOwners = new Map(); // conn.peer → room code (server)
    this._destroyed = false;
    this._connecting = null;
    this._heartbeatTimer = null;
    this._publish = null; // { code, hostName, map, players, locked }
    this._reelectTimer = null;
    this._unloadBound = false;
    this._onBeforeUnload = () => { this.destroy(); };
  }

  enabled() {
    return !!OPEN_ROOMS_ENABLED && !this._destroyed;
  }

  _bindUnload() {
    if (this._unloadBound || typeof window === 'undefined') return;
    this._unloadBound = true;
    window.addEventListener('beforeunload', this._onBeforeUnload);
  }

  _unbindUnload() {
    if (!this._unloadBound || typeof window === 'undefined') return;
    this._unloadBound = false;
    window.removeEventListener('beforeunload', this._onBeforeUnload);
  }

  async ensureConnected() {
    if (!this.enabled()) return false;
    if (this.role === 'server' && this.peer) return true;
    if (this.role === 'client' && this.dirConn?.open) return true;
    if (this._connecting) return this._connecting;
    this._bindUnload();
    this._connecting = this._connectOrElect()
      .then(() => true)
      .catch(() => false)
      .finally(() => { this._connecting = null; });
    return this._connecting;
  }

  async _connectOrElect() {
    // Prefer joining an existing directory peer.
    try {
      await this._becomeClient();
      return;
    } catch (err) {
      const type = err?.type || err?.message || '';
      const unavailable = type === 'peer-unavailable'
        || /peer-unavailable|could not connect|timed out|unavailable/i.test(String(type));
      if (!unavailable && this._destroyed) throw err;
      // Fall through to claim when nobody is serving.
    }
    try {
      await this._becomeServer();
    } catch (err) {
      // Race: someone else claimed — reconnect as client.
      if (err?.type === 'unavailable-id' || /unavailable-id/i.test(String(err?.type || err?.message || ''))) {
        await sleep(jitterBackoff());
        if (this._destroyed) throw err;
        await this._becomeClient();
        return;
      }
      throw err;
    }
  }

  async _becomeClient() {
    this._teardownPeer();
    const { peer } = await openPeer(undefined);
    if (this._destroyed) {
      try { peer.destroy(); } catch (_) { /* ignore */ }
      throw new Error('destroyed');
    }
    this.peer = peer;
    this.role = 'client';
    peer.on('error', (e) => this._onPeerError(e));
    peer.on('disconnected', () => this._scheduleReelect('client-disconnected'));

    const conn = peer.connect(DIR_PEER_ID, { reliable: true });
    try {
      await waitConnOpen(conn);
    } catch (err) {
      try { peer.destroy(); } catch (_) { /* ignore */ }
      this.peer = null;
      this.role = null;
      // Normalize PeerJS "could not connect to peer" into peer-unavailable.
      const wrapped = err?.type ? err : Object.assign(new Error(err?.message || 'peer-unavailable'), {
        type: /unavailable|could not connect|does not exist/i.test(String(err?.message || ''))
          ? 'peer-unavailable'
          : (err?.type || 'peer-unavailable'),
      });
      throw wrapped;
    }
    if (this._destroyed) {
      try { conn.close(); peer.destroy(); } catch (_) { /* ignore */ }
      throw new Error('destroyed');
    }
    this.dirConn = conn;
    conn.on('data', (msg) => this._onClientData(msg));
    conn.on('close', () => this._scheduleReelect('dir-conn-close'));
    conn.on('error', () => this._scheduleReelect('dir-conn-error'));
    // Re-register after (re)connect if we were publishing.
    if (this._publish) this._sendUpsert(this._publish);
  }

  async _becomeServer() {
    this._teardownPeer();
    const { peer } = await openPeer(DIR_PEER_ID);
    if (this._destroyed) {
      try { peer.destroy(); } catch (_) { /* ignore */ }
      throw new Error('destroyed');
    }
    this.peer = peer;
    this.role = 'server';
    this.store = createRoomStore();
    this.connOwners = new Map();
    peer.on('connection', (conn) => this._acceptDirConn(conn));
    peer.on('error', (e) => this._onPeerError(e));
    peer.on('disconnected', () => {
      if (this._destroyed) return;
      try { peer.reconnect(); } catch (_) {
        this._scheduleReelect('server-disconnected');
      }
    });
    // Local host publishes into own store when we are the directory.
    if (this._publish) this.store.upsert(this._publish);
  }

  _acceptDirConn(conn) {
    conn.on('open', () => {
      conn.on('data', (msg) => this._onServerData(conn, msg));
      conn.on('close', () => this._onServerConnGone(conn));
      conn.on('error', () => this._onServerConnGone(conn));
    });
  }

  _onServerConnGone(conn) {
    const code = this.connOwners.get(conn.peer);
    this.connOwners.delete(conn.peer);
    if (code) this.store.remove(code);
  }

  _onServerData(conn, msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.t === 'list') {
      try { conn.send({ t: 'list', rooms: this.store.list() }); } catch (_) { /* ignore */ }
      return;
    }
    if (msg.t === 'upsert' && msg.room) {
      const entry = this.store.upsert(msg.room);
      if (entry) this.connOwners.set(conn.peer, entry.code);
      try { conn.send({ t: 'ok', op: 'upsert', code: entry?.code || null }); } catch (_) { /* ignore */ }
      return;
    }
    if (msg.t === 'remove') {
      const code = String(msg.code || '').toUpperCase();
      this.store.remove(code);
      if (this.connOwners.get(conn.peer) === code) this.connOwners.delete(conn.peer);
      try { conn.send({ t: 'ok', op: 'remove', code }); } catch (_) { /* ignore */ }
    }
  }

  _onClientData(msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.t === 'list' && Array.isArray(msg.rooms)) {
      this._lastList = msg.rooms.map((r) => normalizeRoomEntry(r)).filter(Boolean);
      this._listWaiters?.forEach((w) => w(this._lastList));
      this._listWaiters = [];
    }
  }

  _onPeerError(err) {
    if (this._destroyed) return;
    const type = err?.type || '';
    if (type === 'unavailable-id' || type === 'peer-unavailable' || type === 'network' || type === 'server-error') {
      this._scheduleReelect(`peer-error:${type}`);
    }
  }

  /** @param {string} [_reason] */
  _scheduleReelect(_reason) {
    if (this._destroyed || this._reelectTimer) return;
    const wasPublishing = !!this._publish;
    this._teardownPeer();
    this._reelectTimer = setTimeout(async () => {
      this._reelectTimer = null;
      if (this._destroyed) return;
      try {
        await this.ensureConnected();
        if (wasPublishing && this._publish) {
          this._sendUpsert(this._publish);
          this._armHeartbeat();
        }
      } catch (_) { /* ignore — next heartbeat / refresh will retry */ }
    }, jitterBackoff());
  }

  _teardownPeer() {
    try { this.dirConn?.close(); } catch (_) { /* ignore */ }
    this.dirConn = null;
    try { this.peer?.destroy(); } catch (_) { /* ignore */ }
    this.peer = null;
    this.role = null;
  }

  _sendUpsert(room) {
    const entry = normalizeRoomEntry(room);
    if (!entry) return;
    if (this.role === 'server') {
      this.store.upsert(entry);
      return;
    }
    if (this.role === 'client' && this.dirConn?.open) {
      try { this.dirConn.send({ t: 'upsert', room: entry }); } catch (_) { /* ignore */ }
    }
  }

  _sendRemove(code) {
    const key = String(code || '').toUpperCase();
    if (!key) return;
    if (this.role === 'server') {
      this.store.remove(key);
      return;
    }
    if (this.role === 'client' && this.dirConn?.open) {
      try { this.dirConn.send({ t: 'remove', code: key }); } catch (_) { /* ignore */ }
    }
  }

  _armHeartbeat() {
    this._clearHeartbeat();
    if (!this._publish || !this.enabled()) return;
    this._heartbeatTimer = setInterval(() => {
      if (!this._publish) return;
      this._publish = { ...this._publish, updatedAt: Date.now() };
      this.ensureConnected().then((ok) => {
        if (ok && this._publish) this._sendUpsert(this._publish);
      });
    }, HEARTBEAT_MS);
  }

  _clearHeartbeat() {
    if (this._heartbeatTimer) {
      clearInterval(this._heartbeatTimer);
      this._heartbeatTimer = null;
    }
  }

  /**
   * Start / update public-room heartbeats. No-op when disabled or room is private.
   * Pass `{ public: false }` or call stopPublishing() to remove.
   */
  async publishRoom(info, { isPublic = true } = {}) {
    if (!this.enabled()) return false;
    if (!isPublic) {
      await this.stopPublishing();
      return false;
    }
    const entry = normalizeRoomEntry({
      ...info,
      updatedAt: Date.now(),
    });
    if (!entry) return false;
    this._publish = entry;
    const ok = await this.ensureConnected();
    if (!ok || this._destroyed) return false;
    this._sendUpsert(entry);
    this._armHeartbeat();
    return true;
  }

  async updatePublished(partial = {}) {
    if (!this.enabled() || !this._publish) return false;
    this._publish = normalizeRoomEntry({
      ...this._publish,
      ...partial,
      code: this._publish.code,
      updatedAt: Date.now(),
    });
    if (!this._publish) return false;
    const ok = await this.ensureConnected();
    if (!ok) return false;
    this._sendUpsert(this._publish);
    return true;
  }

  async stopPublishing() {
    const code = this._publish?.code;
    this._publish = null;
    this._clearHeartbeat();
    if (!this.enabled() || !code) return;
    try {
      const ok = await this.ensureConnected();
      if (ok) this._sendRemove(code);
    } catch (_) { /* ignore */ }
  }

  /** Fetch the current public room list. Returns [] when disabled / unreachable. */
  async listRooms() {
    if (!this.enabled()) return [];
    const ok = await this.ensureConnected();
    if (!ok) {
      const err = new Error('Room list unavailable');
      err.code = 'DIR_UNAVAILABLE';
      throw err;
    }
    if (this.role === 'server') return this.store.list();

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this._listWaiters = (this._listWaiters || []).filter((w) => w !== onList);
        reject(Object.assign(new Error('Room list unavailable'), { code: 'DIR_TIMEOUT' }));
      }, 8000);
      const onList = (rooms) => {
        clearTimeout(timer);
        resolve(rooms);
      };
      this._listWaiters = this._listWaiters || [];
      this._listWaiters.push(onList);
      try {
        this.dirConn.send({ t: 'list' });
      } catch (e) {
        clearTimeout(timer);
        this._listWaiters = this._listWaiters.filter((w) => w !== onList);
        reject(Object.assign(new Error('Room list unavailable'), { code: 'DIR_SEND_FAIL' }));
      }
    });
  }

  destroy() {
    if (this._destroyed) return;
    this._destroyed = true;
    this._clearHeartbeat();
    if (this._reelectTimer) {
      clearTimeout(this._reelectTimer);
      this._reelectTimer = null;
    }
    const code = this._publish?.code;
    this._publish = null;
    if (code) {
      try { this._sendRemove(code); } catch (_) { /* ignore */ }
    }
    this._teardownPeer();
    this._unbindUnload();
    this.store.clear();
    this.connOwners.clear();
  }
}

// --- module singleton (UI uses these) ---------------------------------------

let _dir = null;

export function isOpenRoomsEnabled() {
  return !!OPEN_ROOMS_ENABLED;
}

/** Default visibility for newly hosted rooms (Private until host opts into Open Rooms). */
export function defaultRoomPublic() {
  return false;
}

export function getOpenRoomsDirectory() {
  if (!OPEN_ROOMS_ENABLED) return null;
  if (!_dir || _dir._destroyed) _dir = new OpenRoomsDirectory();
  return _dir;
}

/** Tear down directory peer + heartbeats (leave party / unmount / disable). */
export function teardownOpenRoomsDirectory() {
  if (!_dir) return;
  try { _dir.destroy(); } catch (_) { /* ignore */ }
  _dir = null;
}

/**
 * Convenience: publish when enabled + public; otherwise remove.
 * Pass `{ enabled: false }` to force the clean no-op path (tests / kill-switch).
 */
export async function syncPublicRoom(info, { isPublic = true, enabled = OPEN_ROOMS_ENABLED } = {}) {
  if (!enabled) return false;
  const dir = getOpenRoomsDirectory();
  if (!dir) return false;
  if (!isPublic) {
    await dir.stopPublishing();
    return false;
  }
  return dir.publishRoom(info, { isPublic: true });
}
