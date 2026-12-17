import Peer from 'peerjs';
import { PROTOCOL_VERSION, DEFAULT_TURN } from '../config.js';

// Room-code multiplayer over WebRTC with PeerJS. No dedicated game server: the free PeerJS
// broker only introduces peers; afterwards traffic is peer-to-peer. The host is the
// authority for the world (enemies, loot, doors, extraction) and relays player state.

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PREFIX = 'scorma-crawler-v1-';
const CLAIM_BASE_MS = 400;
const CLAIM_STEP_MS = 350;
const CLAIM_TIMEOUT_MS = 8000;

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

export function peerIdForCode(code) {
  return PREFIX + String(code || '').toUpperCase();
}

export class Net {
  constructor() {
    this.peer = null;
    this.isHost = false;
    this.code = null;
    this.myId = null;
    this.conns = new Map(); // peerId -> DataConnection
    this.roster = []; // [{ id, name, team, index, joinSeq, ready, host, level }]
    this.handlers = new Map();
    this.hostConn = null;
    this.name = 'Crawler';
    this.level = 1;
    this.connected = false;
    this.closed = false;
    this.locked = false;
    this.nextJoinSeq = 1;
    this._claimTimer = null;
    this._migrating = false;
    this.chatLog = []; // [{ from, name, text, ts }] — survives while party is alive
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

  /** Rank among remaining members by joinSeq (0 = earliest / preferred successor). */
  joinRank(id = this.myId) {
    const sorted = [...this.roster].sort((a, b) => (a.joinSeq ?? 99) - (b.joinSeq ?? 99));
    return sorted.findIndex((r) => r.id === id);
  }

  successorId(excludeId = null) {
    const sorted = [...this.roster]
      .filter((r) => r.id !== excludeId)
      .sort((a, b) => (a.joinSeq ?? 99) - (b.joinSeq ?? 99));
    return sorted[0]?.id || null;
  }

  resetReadyFlags() {
    for (const r of this.roster) {
      r.ready = !!r.host && this.isHost ? false : false;
      // Everyone including host must ready up again after a raid.
      r.ready = false;
    }
    if (this.isHost) {
      this.broadcastRoster();
      this.emit('roster', this.roster);
    }
  }

  allReady() {
    return this.roster.length > 0 && this.roster.every((r) => !!r.ready);
  }

  unlockLobby() {
    this.locked = false;
    if (this.isHost) {
      this.broadcast({ t: 'lobby', roster: this.roster, code: this.code, locked: false });
      this.emit('lobby', { roster: this.roster, code: this.code });
    }
  }

  // ---------------------------------------------------------------- host
  host(name, level = 1) {
    this.name = name;
    this.level = Math.max(1, level | 0);
    this.isHost = true;
    this.chatLog = [];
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
          this.nextJoinSeq = 1;
          this.roster = [{
            id, name, team: 1, index: 0, joinSeq: 0, ready: false, host: true, level: this.level,
          }];
          peer.on('connection', (conn) => this.acceptConnection(conn));
          peer.on('error', (e) => this.emit('error', e));
          peer.on('disconnected', () => {
            if (!this.closed) try { peer.reconnect(); } catch (e) { /* ignore */ }
          });
          resolve(code);
        });
      };
      attempt(4);
    });
  }

  /** Re-register the SAME room code as host (used after migration). */
  claimHost(code, name, rosterSeed = null) {
    this.name = name;
    this.isHost = true;
    this.closed = false;
    code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    return new Promise((resolve, reject) => {
      const peer = new Peer(PREFIX + code, peerOptions());
      let settled = false;
      const fail = (err) => {
        if (settled) return;
        settled = true;
        try { peer.destroy(); } catch (_) { /* ignore */ }
        reject(err);
      };
      const timer = setTimeout(() => fail(new Error('Could not claim room code as host.')), CLAIM_TIMEOUT_MS);
      peer.once('error', (err) => {
        if (err.type === 'unavailable-id') fail(new Error('Room code still held by previous host.'));
        else fail(err);
      });
      peer.once('open', (id) => {
        clearTimeout(timer);
        settled = true;
        this.peer = peer;
        this.code = code;
        this.myId = id;
        this.connected = true;
        this.conns.clear();
        this.hostConn = null;
        // Remap host roster entry to new peer id; keep joinSeq/index/teams.
        const seed = (rosterSeed || this.roster || []).map((r) => ({ ...r }));
        const oldHost = seed.find((r) => r.host) || seed.find((r) => r.id === this.myId);
        for (const r of seed) {
          if (r.host || (oldHost && r.id === oldHost.id)) {
            r.id = id;
            r.host = true;
            r.name = name;
          } else {
            r.host = false;
          }
        }
        if (!seed.some((r) => r.id === id)) {
          seed.unshift({
            id, name, team: 1, index: 0, joinSeq: 0, ready: false, host: true, level: this.level || 1,
          });
        }
        for (const r of seed) if (r.level == null) r.level = 1;
        this.roster = seed;
        this.nextJoinSeq = Math.max(1, ...this.roster.map((r) => (r.joinSeq ?? 0) + 1));
        peer.on('connection', (conn) => this.acceptConnection(conn));
        peer.on('error', (e) => this.emit('error', e));
        peer.on('disconnected', () => {
          if (!this.closed) try { peer.reconnect(); } catch (e) { /* ignore */ }
        });
        this.broadcastRoster();
        this.emit('roster', this.roster);
        this.emit('becameHost', { code, roster: this.roster });
        resolve(code);
      });
    });
  }

  acceptConnection(conn) {
    conn.on('open', () => {
      this.conns.set(conn.peer, conn);
      conn.on('data', (msg) => this.onHostReceive(conn.peer, msg));
      conn.on('close', () => this.onPeerLeft(conn.peer));
      conn.on('error', () => this.onPeerLeft(conn.peer));
      // Mid-raid reconnect: if peer was already on roster (id may change on claim — guests reconnect with hello)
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
        if (this.roster.length >= 4 && !this.roster.some((r) => r.id === from || (msg.prevId && r.id === msg.prevId))) {
          this.sendTo(from, { t: 'reject', reason: 'Room is full (4 players).' });
          return;
        }
        if (this.locked && !msg.rejoin) {
          this.sendTo(from, { t: 'reject', reason: 'Raid already in progress.' });
          return;
        }
        // Rejoin after host migration: match by prevId / name+joinSeq when provided.
        let existing = this.roster.find((r) => r.id === from)
          || (msg.prevId ? this.roster.find((r) => r.id === msg.prevId) : null)
          || (msg.joinSeq != null ? this.roster.find((r) => r.joinSeq === msg.joinSeq && !r.host) : null);
        if (existing) {
          existing.id = from;
          existing.name = String(msg.name || existing.name || 'Crawler').slice(0, 14);
          existing.level = Math.max(1, (msg.level | 0) || existing.level || 1);
          existing.host = false;
          this.conns.set(from, this.conns.get(from));
          this.sendTo(from, { t: 'welcome', you: from, roster: this.roster, code: this.code, rejoin: !!msg.rejoin, locked: !!this.locked });
          this.broadcastRoster();
          this.emit('roster', this.roster);
          break;
        }
        if (this.locked) {
          this.sendTo(from, { t: 'reject', reason: 'Raid already in progress.' });
          return;
        }
        const used = new Set(this.roster.map((r) => r.index));
        let index = 0;
        while (used.has(index)) index++;
        const joinSeq = this.nextJoinSeq++;
        this.roster.push({
          id: from,
          name: String(msg.name || 'Crawler').slice(0, 14),
          team: 1,
          index,
          joinSeq,
          ready: false,
          host: false,
          level: Math.max(1, msg.level | 0 || 1),
        });
        this.sendTo(from, { t: 'welcome', you: from, roster: this.roster, code: this.code, locked: false });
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
      case 'level': {
        const r = this.roster.find((x) => x.id === from);
        if (r) {
          r.level = Math.max(1, msg.level | 0 || 1);
          this.broadcastRoster();
          this.emit('roster', this.roster);
        }
        break;
      }
      case 'chat': {
        const entry = {
          t: 'chat',
          from,
          name: this.roster.find((x) => x.id === from)?.name || 'Crawler',
          text: String(msg.text || '').trim().slice(0, 120),
          ts: msg.ts || Date.now(),
        };
        if (!entry.text) break;
        this.pushChat(entry);
        this.broadcast(entry, from); // sender already appended locally
        this.emit('chat', entry, from);
        break;
      }
      case 'kick':
        // Guests cannot kick; ignore.
        break;
      default:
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
    this.emit('left', { id, name: r?.name, joinSeq: r?.joinSeq });
    this.broadcast({ t: 'left', id, name: r?.name, joinSeq: r?.joinSeq });
  }

  broadcastRoster() {
    // Ensure host flag is consistent
    for (const r of this.roster) r.host = this.isHost ? r.id === this.myId : !!r.host;
    this.broadcast({ t: 'roster', roster: this.roster });
  }

  // ---------------------------------------------------------------- client
  join(code, name, opts = {}) {
    this.name = name;
    this.level = Math.max(1, (opts.level | 0) || this.level || 1);
    this.isHost = false;
    if (!opts.rejoin) this.chatLog = [];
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
          conn.send({
            t: 'hello',
            name,
            level: this.level,
            ver: PROTOCOL_VERSION,
            rejoin: !!opts.rejoin,
            prevId: opts.prevId || null,
            joinSeq: opts.joinSeq ?? null,
          });
        });
        conn.on('data', (msg) => {
          if (!msg || typeof msg !== 'object') return;
          if (msg.t === 'welcome') {
            clearTimeout(timer);
            settled = true;
            this.code = code;
            this.connected = true;
            this.roster = msg.roster;
            this.locked = !!msg.locked;
            this.emit('roster', this.roster);
            resolve(code);
            return;
          }
          if (msg.t === 'reject' || msg.t === 'kicked') {
            clearTimeout(timer);
            if (!settled) fail(new Error(msg.reason || 'Removed from the party.'));
            else {
              this.emit('kicked', msg);
            }
            return;
          }
          if (msg.t === 'roster') {
            this.roster = msg.roster;
            this.emit('roster', this.roster);
            return;
          }
          if (msg.t === 'lobby') {
            this.roster = msg.roster || this.roster;
            this.locked = false;
            this.emit('lobby', msg);
            this.emit('roster', this.roster);
            return;
          }
          if (msg.t === 'hostHandOff') {
            this.emit('hostHandOff', msg);
            return;
          }
          if (msg.t === 'chat') {
            this.pushChat(msg);
            this.emit('chat', msg, msg.from || 'host');
            return;
          }
          this.emit(msg.t, msg, msg.from || 'host');
        });
        conn.on('close', () => {
          if (this.closed || this._migrating) return;
          this.connected = false;
          this.emit('hostLost', {});
        });
        conn.on('error', (e) => fail(e));
      });
    });
  }

  pushChat(entry) {
    if (!entry?.text) return;
    this.chatLog.push({
      from: entry.from,
      name: entry.name || 'Crawler',
      text: String(entry.text).slice(0, 120),
      ts: entry.ts || Date.now(),
    });
    if (this.chatLog.length > 80) this.chatLog.splice(0, this.chatLog.length - 80);
  }

  sendChat(text) {
    const clean = String(text || '').trim().slice(0, 120);
    if (!clean || !this.connected) return null;
    const entry = {
      t: 'chat',
      from: this.myId,
      name: this.me()?.name || this.name || 'Crawler',
      text: clean,
      ts: Date.now(),
    };
    if (this.isHost) {
      this.pushChat(entry);
      this.broadcast(entry);
      this.emit('chat', entry, this.myId);
    } else {
      this.send({ t: 'chat', text: clean, ts: entry.ts });
      this.pushChat(entry);
      this.emit('chat', entry, this.myId);
    }
    return entry;
  }

  /** Host removes a peer from the party. */
  kick(targetId) {
    if (!this.isHost || !targetId || targetId === this.myId) return false;
    const target = this.roster.find((r) => r.id === targetId);
    if (!target) return false;
    this.sendTo(targetId, { t: 'kicked', reason: 'Removed from the party by the host.' });
    const c = this.conns.get(targetId);
    try { c?.close(); } catch (_) { /* ignore */ }
    this.onPeerLeft(targetId);
    return true;
  }

  /** Deliberate leave: host announces successor first when possible. */
  async leave({ announce = true } = {}) {
    if (this._claimTimer) {
      clearTimeout(this._claimTimer);
      this._claimTimer = null;
    }
    if (announce && this.isHost && this.connected) {
      const succ = this.successorId(this.myId);
      if (succ) {
        try {
          this.broadcast({
            t: 'hostHandOff',
            nextId: succ,
            nextJoinSeq: this.roster.find((r) => r.id === succ)?.joinSeq ?? null,
            code: this.code,
            roster: this.roster.filter((r) => r.id !== this.myId).map((r) => ({
              ...r,
              host: r.id === succ,
            })),
            deliberate: true,
          });
        } catch (_) { /* ignore */ }
        await new Promise((r) => setTimeout(r, 120));
      }
    }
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
    this.isHost = false;
  }

  /**
   * After hostLost: race to claim the room code by joinSeq rank.
   * Resolves with { becameHost: boolean } or rejects if party must dissolve.
   */
  beginHostClaimRace({ name, code, roster, onProgress } = {}) {
    if (this._migrating) return Promise.reject(new Error('Already migrating'));
    this._migrating = true;
    const mySeq = this.me()?.joinSeq ?? 99;
    const remaining = (roster || this.roster || [])
      .filter((r) => r.id !== this.myId || true)
      .slice();
    // Prefer stored roster without old host entries that are gone.
    const sorted = [...remaining].sort((a, b) => (a.joinSeq ?? 99) - (b.joinSeq ?? 99));
    const rank = Math.max(0, sorted.findIndex((r) => r.id === this.myId || r.joinSeq === mySeq));
    const delay = CLAIM_BASE_MS + rank * CLAIM_STEP_MS;
    const roomCode = code || this.code;
    const prevId = this.myId;
    const joinSeq = mySeq;
    const rosterSeed = sorted.map((r) => ({ ...r, host: false }));

    return new Promise((resolve, reject) => {
      this._claimTimer = setTimeout(async () => {
        this._claimTimer = null;
        // Destroy old peer before claiming the shared id.
        try {
          if (this.hostConn) this.hostConn.close();
          if (this.peer) this.peer.destroy();
        } catch (_) { /* ignore */ }
        this.peer = null;
        this.hostConn = null;
        this.conns.clear();

        try {
          onProgress?.('claiming');
          await this.claimHost(roomCode, name || this.name, rosterSeed);
          this._migrating = false;
          resolve({ becameHost: true, code: roomCode });
        } catch (err) {
          // Someone else likely claimed — reconnect as client.
          try {
            onProgress?.('rejoining');
            this.isHost = false;
            this.closed = false;
            await this.join(roomCode, name || this.name, { rejoin: true, prevId, joinSeq });
            this._migrating = false;
            resolve({ becameHost: false, code: roomCode });
          } catch (e2) {
            this._migrating = false;
            reject(e2);
          }
        }
      }, delay);
    });
  }

  // ---------------------------------------------------------------- send
  sendTo(id, msg) {
    const c = this.conns.get(id);
    if (c && c.open) {
      try { c.send(msg); } catch (e) { /* ignore */ }
    }
  }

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
    if (this.isHost) {
      const me = this.me();
      if (me) me.ready = !!ready;
      this.broadcastRoster();
      this.emit('roster', this.roster);
      return;
    }
    this.send({ t: 'ready', ready: !!ready });
    const me = this.me();
    if (me) me.ready = !!ready;
    this.emit('roster', this.roster);
  }

  /** Transfer host to another roster member (lobby or mid-raid). */
  transferHost(targetId) {
    if (!this.isHost || !targetId || targetId === this.myId) return false;
    const target = this.roster.find((r) => r.id === targetId);
    if (!target) return false;
    this.broadcast({
      t: 'hostHandOff',
      nextId: targetId,
      nextJoinSeq: target.joinSeq,
      code: this.code,
      roster: this.roster.map((r) => ({ ...r, host: r.id === targetId })),
      deliberate: true,
    });
    return true;
  }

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
      const me = this.me();
      if (me) me.name = clean;
      this.emit('roster', this.roster);
    }
    return clean;
  }

  setLevel(level) {
    const lv = Math.max(1, level | 0 || 1);
    this.level = lv;
    if (!this.connected) return lv;
    if (this.isHost) {
      const me = this.me();
      if (me) me.level = lv;
      this.broadcastRoster();
      this.emit('roster', this.roster);
    } else {
      this.send({ t: 'level', level: lv });
      const me = this.me();
      if (me) me.level = lv;
      this.emit('roster', this.roster);
    }
    return lv;
  }
}

export let net = null;
export function createNet() {
  if (net) net.leave({ announce: false });
  net = new Net();
  return net;
}
export function clearNet() {
  if (net) {
    try { net.leave({ announce: false }); } catch (_) { /* ignore */ }
  }
  net = null;
}
