import Peer from 'peerjs';
import { PROTOCOL_VERSION, DEFAULT_TURN } from '../config.js';

// Room-code multiplayer over WebRTC with PeerJS. No dedicated game server: the free PeerJS
// broker only introduces peers; afterwards traffic is peer-to-peer. The host is the
// authority for the world (enemies, loot, doors, extraction) and relays player state.

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PREFIX = 'scorma-crawler-v1-';

function makeCode() {
  let s = '';
  for (let i = 0; i < 5; i++) s += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  return s;
}

function peerOptions() {
  const q = new URLSearchParams(location.search);
  const opts = { debug: 0 };
  if (q.get('peerhost')) {
    opts.host = q.get('peerhost');
    opts.port = parseInt(q.get('peerport') || '9000', 10);
    opts.path = q.get('peerpath') || '/';
    opts.secure = q.get('peersecure') === '1';
  }
  const ice = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }];
  // Player-configured TURN from Settings is preferred over the built-in default.
  try {
    const turn = JSON.parse(localStorage.getItem('scorma.turn') || 'null');
    if (turn && turn.urls) ice.push({ urls: turn.urls, username: turn.username || undefined, credential: turn.credential || undefined });
  } catch (e) {
    /* ignore */
  }
  ice.push({ urls: DEFAULT_TURN.urls, username: DEFAULT_TURN.username, credential: DEFAULT_TURN.credential });
  opts.config = { iceServers: ice };
  if (q.get('relay') === 'force') opts.config.iceTransportPolicy = 'relay';
  return opts;
}

export class Net {
  constructor() {
    this.peer = null;
    this.isHost = false;
    this.code = null;
    this.myId = null;
    this.conns = new Map(); // peerId -> DataConnection
    this.roster = []; // [{ id, name, team, index, ready }]
    this.handlers = new Map();
    this.hostConn = null;
    this.name = 'Crawler';
    this.connected = false;
    this.closed = false;
  }

  on(type, fn) {
    if (!this.handlers.has(type)) this.handlers.set(type, new Set());
    this.handlers.get(type).add(fn);
    return () => this.handlers.get(type)?.delete(fn);
  }

  emit(type, data, from) {
    const hs = this.handlers.get(type);
    if (hs) for (const h of [...hs]) h(data, from);
  }

  me() {
    return this.roster.find((r) => r.id === this.myId);
  }

  // ---------------------------------------------------------------- host
  host(name) {
    this.name = name;
    this.isHost = true;
    return new Promise((resolve, reject) => {
      const attempt = (triesLeft) => {
        const code = makeCode();
        const peer = new Peer(PREFIX + code, peerOptions());
        const onErr = (err) => {
          peer.destroy();
          if (err.type === 'unavailable-id' && triesLeft > 0) attempt(triesLeft - 1);
          else reject(err);
        };
        peer.once('error', onErr);
        peer.once('open', (id) => {
          peer.off('error', onErr);
          this.peer = peer;
          this.code = code;
          this.myId = id;
          this.connected = true;
          this.roster = [{ id, name, team: 1, index: 0, ready: true, host: true }];
          peer.on('connection', (conn) => this.acceptConnection(conn));
          peer.on('error', (e) => this.emit('error', e));
          peer.on('disconnected', () => {
            // Broker lost; existing data channels keep working. Try to re-register for new joins.
            if (!this.closed) try { peer.reconnect(); } catch (e) { /* ignore */ }
          });
          resolve(code);
        });
      };
      attempt(4);
    });
  }

  acceptConnection(conn) {
    conn.on('open', () => {
      this.conns.set(conn.peer, conn);
      conn.on('data', (msg) => this.onHostReceive(conn.peer, msg));
      conn.on('close', () => this.onPeerLeft(conn.peer));
      conn.on('error', () => this.onPeerLeft(conn.peer));
    });
  }

  onHostReceive(from, msg) {
    if (!msg || typeof msg !== 'object') return;
    switch (msg.t) {
      case 'hello': {
        if (msg.ver !== PROTOCOL_VERSION) {
          this.sendTo(from, { t: 'reject', reason: 'Version mismatch: ask the host to refresh.' });
          return;
        }
        if (this.roster.length >= 4) {
          this.sendTo(from, { t: 'reject', reason: 'Room is full (4 players).' });
          return;
        }
        if (this.locked) {
          this.sendTo(from, { t: 'reject', reason: 'Raid already in progress.' });
          return;
        }
        const used = new Set(this.roster.map((r) => r.index));
        let index = 0;
        while (used.has(index)) index++;
        // Default everyone to team 1 (co-op raids). Training Ground can reassign teams in Deploy.
        this.roster.push({ id: from, name: String(msg.name || 'Crawler').slice(0, 14), team: 1, index, ready: false });
        this.sendTo(from, { t: 'welcome', you: from, roster: this.roster, code: this.code });
        this.broadcastRoster();
        this.emit('roster', this.roster);
        break;
      }
      case 'team': {
        const r = this.roster.find((x) => x.id === from);
        if (r) r.team = Math.max(1, Math.min(4, msg.team | 0));
        this.broadcastRoster();
        this.emit('roster', this.roster);
        break;
      }
      case 'ready': {
        const r = this.roster.find((x) => x.id === from);
        if (r) r.ready = !!msg.ready;
        this.broadcastRoster();
        this.emit('roster', this.roster);
        break;
      }
      case 'name': {
        const r = this.roster.find((x) => x.id === from);
        if (r) {
          r.name = String(msg.name || 'Crawler').trim().slice(0, 14) || 'Crawler';
          this.broadcastRoster();
          this.emit('roster', this.roster);
          this.emit('name', { id: from, name: r.name }, from);
        }
        break;
      }
      case 'chat':
        this.broadcast({ t: 'chat', from, name: this.roster.find((x) => x.id === from)?.name, text: String(msg.text).slice(0, 120) });
        this.emit('chat', msg, from);
        break;
      default:
        // Game messages: delivered to the host's game, which decides what to relay.
        this.emit(msg.t, msg, from);
        break;
    }
  }

  onPeerLeft(id) {
    if (!this.conns.has(id) && !this.roster.some((r) => r.id === id)) return;
    this.conns.delete(id);
    const r = this.roster.find((x) => x.id === id);
    this.roster = this.roster.filter((x) => x.id !== id);
    this.broadcastRoster();
    this.emit('roster', this.roster);
    this.emit('left', { id, name: r?.name });
    this.broadcast({ t: 'left', id, name: r?.name });
  }

  broadcastRoster() {
    this.broadcast({ t: 'roster', roster: this.roster });
  }

  // ---------------------------------------------------------------- client
  join(code, name) {
    this.name = name;
    this.isHost = false;
    code = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
    return new Promise((resolve, reject) => {
      const peer = new Peer(undefined, peerOptions());
      let settled = false;
      const fail = (err) => {
        if (settled) return;
        settled = true;
        try { peer.destroy(); } catch (e) { /* ignore */ }
        reject(err);
      };
      const timer = setTimeout(() => fail(new Error('Connection timed out. Check the code and that the host is still in the lobby, then try again.')), 15000);
      peer.on('error', (err) => {
        if (err.type === 'peer-unavailable') fail(new Error('No room with that code.'));
        else if (!settled) fail(err);
        else this.emit('error', err);
      });
      peer.once('open', (id) => {
        this.peer = peer;
        this.myId = id;
        const conn = peer.connect(PREFIX + code, { reliable: true });
        this.hostConn = conn;
        conn.on('open', () => {
          conn.send({ t: 'hello', name, ver: PROTOCOL_VERSION });
        });
        conn.on('data', (msg) => {
          if (!msg || typeof msg !== 'object') return;
          if (msg.t === 'welcome') {
            clearTimeout(timer);
            settled = true;
            this.code = code;
            this.connected = true;
            this.roster = msg.roster;
            this.emit('roster', this.roster);
            resolve(code);
            return;
          }
          if (msg.t === 'reject') {
            clearTimeout(timer);
            fail(new Error(msg.reason));
            return;
          }
          if (msg.t === 'roster') {
            this.roster = msg.roster;
            this.emit('roster', this.roster);
            return;
          }
          this.emit(msg.t, msg, msg.from || 'host');
        });
        conn.on('close', () => {
          this.connected = false;
          this.emit('hostLost', {});
        });
        conn.on('error', (e) => fail(e));
      });
    });
  }

  // ---------------------------------------------------------------- send
  sendTo(id, msg) {
    const c = this.conns.get(id);
    if (c && c.open) {
      try { c.send(msg); } catch (e) { /* ignore */ }
    }
  }

  // Host: send to every client (optionally excluding one). Client: send to host.
  broadcast(msg, except = null) {
    if (this.isHost) {
      for (const [id, c] of this.conns) {
        if (id === except) continue;
        if (c.open) {
          try { c.send(msg); } catch (e) { /* ignore */ }
        }
      }
    } else if (this.hostConn && this.hostConn.open) {
      try { this.hostConn.send(msg); } catch (e) { /* ignore */ }
    }
  }

  // Convenience for game code: a client sends to host; a host broadcasts to all.
  send(msg) {
    this.broadcast(msg);
  }

  setTeam(team) {
    if (this.isHost) {
      const me = this.me();
      if (me) me.team = team;
      this.broadcastRoster();
      this.emit('roster', this.roster);
    } else this.send({ t: 'team', team });
  }

  setReady(ready) {
    if (this.isHost) return;
    this.send({ t: 'ready', ready });
  }

  /** Update local display name and sync to the room roster (host or client). */
  setName(name) {
    const clean = String(name || 'Crawler').trim().slice(0, 14) || 'Crawler';
    this.name = clean;
    if (!this.connected) return clean;
    if (this.isHost) {
      const me = this.me();
      if (me) me.name = clean;
      this.broadcastRoster();
      this.emit('roster', this.roster);
      this.emit('name', { id: this.myId, name: clean }, this.myId);
    } else {
      this.send({ t: 'name', name: clean });
      // Optimistic local roster update until host echoes
      const me = this.me();
      if (me) me.name = clean;
      this.emit('roster', this.roster);
    }
    return clean;
  }

  leave() {
    this.closed = true;
    try {
      for (const c of this.conns.values()) c.close();
      if (this.hostConn) this.hostConn.close();
      if (this.peer) this.peer.destroy();
    } catch (e) {
      /* ignore */
    }
    this.conns.clear();
    this.connected = false;
    this.peer = null;
  }
}

export let net = null;
export function createNet() {
  if (net) net.leave();
  net = new Net();
  return net;
}
export function clearNet() {
  if (net) net.leave();
  net = null;
}
