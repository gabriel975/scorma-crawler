// @ts-check
import Peer from 'peerjs';
import { PROTOCOL_VERSION, DEFAULT_TURN } from '../config.js';
import { remapRosterForHostClaim, applyRosterRejoin, dedupeRosterByJoinSeq } from './roster.js';
import {
  deliberateTransferRole,
  transferRetryDelays,
  runDeliberateTransferAttempts,
  TRANSFER_HANDOFF_FLUSH_MS,
  TRANSFER_PEER_FREE_MS,
  TRANSFER_RETRY_WINDOW_MS,
  isClaimIdBusyError,
  isJoinRetryableError,
} from './transfer.js';
import {
  appearanceFromSave,
  appearancePayload,
  applyAppearanceToRosterEntry,
} from '../gen/appearance.js';

export { remapRosterForHostClaim, applyRosterRejoin, dedupeRosterByJoinSeq } from './roster.js';
export {
  deliberateTransferRole,
  transferRetryDelays,
  runDeliberateTransferAttempts,
  isClaimIdBusyError,
  isJoinRetryableError,
  TRANSFER_RETRY_WINDOW_MS,
} from './transfer.js';

// Room-code multiplayer over WebRTC with PeerJS. No dedicated game server: the free PeerJS
// broker only introduces peers; afterwards traffic is peer-to-peer. The host is the
// authority for the world (enemies, loot, doors, extraction) and relays player state.

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PREFIX = 'scorma-crawler-v1-';
const CLAIM_BASE_MS = 400;
const CLAIM_STEP_MS = 350;
const CLAIM_TIMEOUT_MS = 8000;
/** WebRTC ICE can stay "open" while the remote tab is dead — fail faster than PeerJS `close`. */
const HOST_LINK_ICE_DISCONNECT_MS = 3500;

function makeCode() {
  let s = '';
  for (let i = 0; i < 5; i++) s += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  return s;
}

/** Shared PeerJS ICE/TURN options (game peer + experimental directory peer). */
export function peerOptions() {
  const q = new URLSearchParams(location.search);
  const opts = { debug: 0 };
  if (q.get('peerhost')) {
    opts.host = q.get('peerhost');
    opts.port = parseInt(q.get('peerport') || '9000', 10);
    opts.path = q.get('peerpath') || '/';
    opts.secure = q.get('peersecure') === '1';
  }
  /** @type {{ urls: string | string[], username?: string, credential?: string }[]} */
  const ice = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }];
  try {
    const turn = JSON.parse(localStorage.getItem('scorma.turn') || 'null');
    if (turn && turn.urls) ice.push({ urls: turn.urls, username: turn.username || undefined, credential: turn.credential || undefined });
  } catch (e) {
    console.warn('[net] failed to parse scorma.turn override:', e?.message || e);
  }
  if (DEFAULT_TURN?.urls?.length) {
    ice.push({
      urls: DEFAULT_TURN.urls,
      username: DEFAULT_TURN.username || undefined,
      credential: DEFAULT_TURN.credential || undefined,
    });
  }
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
    /** Host hideout layout snapshot for guests (no credits/stash). */
    this.hostHideoutSnap = null;
    this.name = 'Crawler';
    this.level = 1;
    this.connected = false;
    this.closed = false;
    this.locked = false;
    this.nextJoinSeq = 1;
    this._claimTimer = null;
    this._migrating = false;
    this._handingOff = false; // deliberate transfer in flight — never re-claim as old host
    this._hostLostEmitted = false;
    this._hostLostDebounce = null;
    this.chatLog = []; // [{ from, name, text, ts }] — survives while party is alive
  }

  _sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  _clearHostLostDebounce() {
    if (this._hostLostDebounce) {
      clearTimeout(this._hostLostDebounce);
      this._hostLostDebounce = null;
    }
  }

  _emitHostLost() {
    if (this.closed || this._migrating || this._handingOff || this._hostLostEmitted) return;
    // Brief grace so deliberate hostHandOff can start migration before lobby treats ICE death as a drop.
    if (this._hostLostDebounce) return;
    this._hostLostDebounce = setTimeout(() => {
      this._hostLostDebounce = null;
      if (this.closed || this._migrating || this._handingOff || this._hostLostEmitted || this.isHost) return;
      this._hostLostEmitted = true;
      this.connected = false;
      this.emit('hostLost', {});
    }, 900);
  }

  /** Detect abrupt peer death when DataConnection.close never fires (common on tab kill). */
  _watchDataConn(conn, { peerId = null } = {}) {
    const pc = conn?.peerConnection;
    if (!pc || conn._scormaIceWatch) return;
    conn._scormaIceWatch = true;
    let discTimer = null;
    const clearDisc = () => {
      if (discTimer) {
        clearTimeout(discTimer);
        discTimer = null;
      }
    };
    const onDead = () => {
      if (this.closed || this._migrating || this._handingOff) return;
      clearDisc();
      if (this.isHost) {
        const id = peerId || conn.peer;
        if (id) this.onPeerLeft(id);
      } else {
        this._emitHostLost();
      }
    };
    const onIce = () => {
      const st = pc.iceConnectionState;
      if (st === 'connected' || st === 'completed') {
        clearDisc();
        return;
      }
      if (st === 'failed' || st === 'closed') {
        onDead();
        return;
      }
      if (st === 'disconnected' && !discTimer) {
        discTimer = setTimeout(() => {
          discTimer = null;
          const cur = pc.iceConnectionState;
          if (cur === 'disconnected' || cur === 'failed' || cur === 'closed') onDead();
        }, HOST_LINK_ICE_DISCONNECT_MS);
      }
    };
    const onConn = () => {
      const st = pc.connectionState;
      if (st === 'failed' || st === 'closed') onDead();
    };
    pc.addEventListener('iceconnectionstatechange', onIce);
    pc.addEventListener('connectionstatechange', onConn);
    onIce();
    onConn();
  }

  /** Tear down PeerJS sockets without marking the party as permanently closed. */
  _destroyPeerSockets() {
    try {
      for (const c of this.conns.values()) c.close();
    } catch (_) { /* ignore */ }
    try { this.hostConn?.close(); } catch (_) { /* ignore */ }
    // Drop the reference BEFORE destroy(): PeerJS emits 'disconnected' from inside
    // destroy() while destroyed is still false, and the reconnect handler below would
    // otherwise re-register the same id (room code stays "held by previous host").
    const peer = this.peer;
    this.peer = null;
    try { peer?.destroy(); } catch (_) { /* ignore */ }
    this.conns.clear();
    this.hostConn = null;
    this.connected = false;
  }

  /** Clear local "in room" state so a failed transfer cannot leave a phantom same-code room. */
  _clearPartyLocalState() {
    this.code = null;
    this.roster = [];
    this.connected = false;
    this.isHost = false;
    this.locked = false;
    this.myId = null;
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
      let settled = false;
      const attempt = (triesLeft) => {
        if (settled) return;
        const code = makeCode();
        const peer = new Peer(PREFIX + code, peerOptions());
        let attemptDone = false;
        const finishAttempt = () => {
          if (attemptDone) return false;
          attemptDone = true;
          clearTimeout(timer);
          return true;
        };
        const timer = setTimeout(() => {
          if (!finishAttempt()) return;
          try { peer.destroy(); } catch (_) { /* ignore */ }
          settled = true;
          this.isHost = false;
          reject(new Error('Connection timed out while creating room. The PeerJS broker may be unreachable.'));
        }, 10000);
        const onErr = (err) => {
          if (!finishAttempt()) return;
          try { peer.destroy(); } catch (_) { /* ignore */ }
          if (err.type === 'unavailable-id' && triesLeft > 0) attempt(triesLeft - 1);
          else {
            settled = true;
            this.isHost = false;
            reject(err);
          }
        };
        peer.once('error', onErr);
        peer.once('open', (id) => {
          if (!finishAttempt()) {
            try { peer.destroy(); } catch (_) { /* ignore */ }
            return;
          }
          settled = true;
          peer.off('error', onErr);
          this.peer = peer;
          this.code = code;
          this.myId = id;
          this.connected = true;
          this.nextJoinSeq = 1;
          this.roster = [applyAppearanceToRosterEntry({
            id, name, team: 1, index: 0, joinSeq: 0, ready: false, host: true, level: this.level,
          }, appearanceFromSave())];
          peer.on('connection', (conn) => this.acceptConnection(conn));
          peer.on('error', (e) => this.emit('error', e));
          peer.on('disconnected', () => {
            // Only auto-reconnect the live peer; a peer already torn down or replaced must release its id.
            if (!this.closed && this.peer === peer) try { peer.reconnect(); } catch (e) { /* ignore */ }
          });
          resolve(code);
        });
      };
      attempt(4);
    });
  }

  /** Re-register the SAME room code as host (used after migration). Only sets isHost on success. */
  claimHost(code, name, rosterSeed = null, opts = {}) {
    this.name = name;
    this.closed = false;
    code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    // Capture identity BEFORE PeerJS assigns the shared room-code id.
    const prevPeerId = opts.prevId != null ? opts.prevId : this.myId;
    const myJoinSeq = opts.joinSeq != null ? opts.joinSeq : (this.me()?.joinSeq ?? null);
    const level = Math.max(1, (opts.level | 0) || this.level || 1);
    return new Promise((resolve, reject) => {
      const peer = new Peer(PREFIX + code, peerOptions());
      let settled = false;
      const fail = (err) => {
        if (settled) return;
        settled = true;
        try { peer.destroy(); } catch (_) { /* ignore */ }
        // Do not leave isHost/code stuck after a failed claim attempt.
        if (!this.connected) this.isHost = false;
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
        this.isHost = true;
        this.connected = true;
        this.conns.clear();
        this.hostConn = null;
        // Remap this member's old client peer → room-code peer; dedupe by joinSeq.
        this.roster = remapRosterForHostClaim(rosterSeed || this.roster, {
          newHostId: id,
          name,
          prevId: prevPeerId,
          joinSeq: myJoinSeq,
          level,
        });
        this.nextJoinSeq = Math.max(1, ...this.roster.map((r) => (r.joinSeq ?? 0) + 1), 1);
        peer.on('connection', (conn) => this.acceptConnection(conn));
        peer.on('error', (e) => this.emit('error', e));
        peer.on('disconnected', () => {
          // Only auto-reconnect the live peer; a peer already torn down or replaced must release its id.
          if (!this.closed && this.peer === peer) try { peer.reconnect(); } catch (e) { /* ignore */ }
        });
        this.broadcastRoster();
        this.emit('roster', this.roster);
        this._hostLostEmitted = false;
        this.emit('becameHost', { code, roster: this.roster });
        resolve(code);
      });
    });
  }

  acceptConnection(conn) {
    conn.on('open', () => {
      this.conns.set(conn.peer, conn);
      this._watchDataConn(conn, { peerId: conn.peer });
      conn.on('data', (msg) => this.onHostReceive(conn.peer, msg));
      conn.on('close', () => this.onPeerLeft(conn.peer));
      conn.on('error', () => this.onPeerLeft(conn.peer));
      // Mid-raid reconnect: if peer was already on roster (id may change on claim — guests reconnect with hello)
    });
    if (conn.open) this._watchDataConn(conn, { peerId: conn.peer });
  }

  onHostReceive(from, msg) {
    if (!msg || typeof msg !== 'object') return;
    switch (msg.t) {
      case 'hello': {
        if (msg.ver !== PROTOCOL_VERSION) {
          this.sendTo(from, { t: 'reject', reason: 'Version mismatch: ask the host to refresh.' });
          return;
        }
        const knownMember = this.roster.some((r) => (
          r.id === from
          || (msg.prevId && r.id === msg.prevId)
          || (msg.joinSeq != null && r.joinSeq === msg.joinSeq)
        ));
        if (this.roster.length >= 4 && !knownMember) {
          this.sendTo(from, { t: 'reject', reason: 'Room is full (4 players).' });
          return;
        }
        if (this.locked && !msg.rejoin) {
          this.sendTo(from, { t: 'reject', reason: 'Raid already in progress.' });
          return;
        }
        // Rejoin after host migration/transfer: match by prevId / joinSeq (stable member id).
        const rejoined = applyRosterRejoin(this.roster, from, msg);
        if (rejoined.matched) {
          this.roster = rejoined.roster;
          const member = this.roster.find((r) => r.id === from);
          if (member) {
            applyAppearanceToRosterEntry(member, {
              cos: msg.cos,
              ih: msg.ih, iv: msg.iv, ib: msg.ib,
              dh: msg.dh, dv: msg.dv, db: msg.db,
            });
          }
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
        this.roster.push(applyAppearanceToRosterEntry({
          id: from,
          name: String(msg.name || 'Crawler').slice(0, 14),
          team: 1,
          index,
          joinSeq,
          ready: false,
          host: false,
          level: Math.max(1, msg.level | 0 || 1),
        }, {
          cos: msg.cos,
          ih: msg.ih, iv: msg.iv, ib: msg.ib,
          dh: msg.dh, dv: msg.dv, db: msg.db,
        }));
        this.sendTo(from, { t: 'welcome', you: from, roster: this.roster, code: this.code, locked: false });
        this.broadcastRoster();
        this.emit('roster', this.roster);
        break;
      }
      case 'appearance': {
        const r = this.roster.find((x) => x.id === from);
        if (r) {
          applyAppearanceToRosterEntry(r, {
            cos: msg.cos,
            ih: msg.ih, iv: msg.iv, ib: msg.ib,
            dh: msg.dh, dv: msg.dv, db: msg.db,
          });
          this.broadcastRoster();
          this.emit('roster', this.roster);
        }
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
      case 'hideoutPos':
        this.broadcast({ ...msg, from }, from);
        break;
      case 'hideoutSnap':
        if (from === this.myId) {
          this.hostHideoutSnap = msg;
          this.broadcast({ t: 'hideoutSnap', revision: msg.revision, upgrades: msg.upgrades, trophies: msg.trophies, decorPlaced: msg.decorPlaced, trophyWallUp: msg.trophyWallUp }, from);
        }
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
    this.roster = dedupeRosterByJoinSeq(this.roster, this.isHost ? this.myId : null);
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
        this._watchDataConn(conn);
        conn.on('open', () => {
          this._watchDataConn(conn);
          conn.send({
            t: 'hello',
            name,
            level: this.level,
            ver: PROTOCOL_VERSION,
            rejoin: !!opts.rejoin,
            prevId: opts.prevId || null,
            joinSeq: opts.joinSeq ?? null,
            ...appearancePayload(appearanceFromSave()),
          });
        });
        conn.on('data', (raw) => {
          /** @type {any} */
          const msg = raw;
          if (!msg || typeof msg !== 'object') return;
          if (msg.t === 'welcome') {
            clearTimeout(timer);
            settled = true;
            this.code = code;
            this.connected = true;
            this._hostLostEmitted = false;
            this.roster = dedupeRosterByJoinSeq(msg.roster || []);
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
            this.roster = dedupeRosterByJoinSeq(msg.roster || []);
            this.emit('roster', this.roster);
            return;
          }
          if (msg.t === 'lobby') {
            this.roster = dedupeRosterByJoinSeq(msg.roster || this.roster || []);
            this.locked = false;
            this.emit('lobby', msg);
            this.emit('roster', this.roster);
            return;
          }
          if (msg.t === 'hostHandOff') {
            this._clearHostLostDebounce();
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
          if (this.closed || this._migrating || this._handingOff) return;
          this._emitHostLost();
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
      const peer = this.peer;
      this.peer = null;
      if (peer) peer.destroy();
    } catch (e) {
      /* ignore */
    }
    this.conns.clear();
    this.connected = false;
    this.peer = null;
    this.isHost = false;
    if (!announce) {
      // Full teardown (e.g. leave party) — drop code so UI cannot show a phantom room.
      this.code = null;
      this.roster = [];
    }
  }

  /**
   * After unexpected hostLost: race to claim the room code by joinSeq rank.
   * Not used for deliberate transfers (those go through followDeliberateHandOff).
   */
  /**
   * @param {{ name?: string, code?: string, roster?: any[], onProgress?: Function }} [opts]
   */
  beginHostClaimRace({ name, code, roster, onProgress } = {}) {
    if (this._migrating || this._handingOff) {
      return Promise.reject(new Error(this._handingOff ? 'Deliberate transfer in progress' : 'Already migrating'));
    }
    this._clearHostLostDebounce();
    this._migrating = true;
    const mySeq = this.me()?.joinSeq ?? 99;
    const remaining = (roster || this.roster || []).map((r) => ({ ...r }));
    const sorted = dedupeRosterByJoinSeq(remaining)
      .sort((a, b) => (a.joinSeq ?? 99) - (b.joinSeq ?? 99));
    const rank = Math.max(0, sorted.findIndex((r) => r.id === this.myId || r.joinSeq === mySeq));
    const delay = CLAIM_BASE_MS + rank * CLAIM_STEP_MS;
    const roomCode = code || this.code;
    const prevId = this.myId;
    const joinSeq = mySeq;
    // Clear host flags; claimHost remaps by prevId/joinSeq (not by host flag alone).
    const rosterSeed = sorted.map((r) => ({ ...r, host: false }));

    return new Promise((resolve, reject) => {
      this._claimTimer = setTimeout(async () => {
        this._claimTimer = null;
        this._destroyPeerSockets();

        try {
          onProgress?.('claiming');
          const claimed = await runDeliberateTransferAttempts({
            role: 'claim',
            delays: transferRetryDelays({ windowMs: TRANSFER_RETRY_WINDOW_MS }),
            sleepFn: (ms) => this._sleep(ms),
            claimFn: async () => {
              await this.claimHost(roomCode, name || this.name, rosterSeed, {
                prevId, joinSeq, level: this.level,
              });
              return roomCode;
            },
            joinFn: async () => { throw new Error('unreachable'); },
          });
          this._migrating = false;
          resolve({ becameHost: true, code: claimed.code || roomCode });
        } catch (err) {
          // Someone else likely claimed — reconnect as client with retries.
          try {
            onProgress?.('rejoining');
            this.isHost = false;
            this.closed = false;
            const rejoined = await runDeliberateTransferAttempts({
              role: 'rejoin',
              delays: transferRetryDelays({ windowMs: TRANSFER_RETRY_WINDOW_MS }),
              sleepFn: (ms) => this._sleep(ms),
              joinFn: async () => this.join(roomCode, name || this.name, {
                rejoin: true, prevId, joinSeq, level: this.level,
              }),
              claimFn: async () => { throw new Error('unreachable'); },
            });
            this._migrating = false;
            resolve({ becameHost: false, code: rejoined.code || roomCode });
          } catch (e2) {
            this._migrating = false;
            this._destroyPeerSockets();
            this._clearPartyLocalState();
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

  /** Broadcast deliberate host handoff (does not destroy the host peer). */
  transferHost(targetId) {
    if (!this.isHost || !targetId || targetId === this.myId) return false;
    const target = this.roster.find((r) => r.id === targetId);
    if (!target) return false;
    this.broadcast({
      t: 'hostHandOff',
      nextId: targetId,
      nextJoinSeq: target.joinSeq ?? null,
      code: this.code,
      roster: this.roster.map((r) => ({ ...r, host: r.id === targetId })),
      deliberate: true,
    });
    return true;
  }

  /**
   * Old host: announce transfer, free the room-code peer, then rejoin as a client.
   * Never claims host during a deliberate transfer. Retries join until the successor
   * registers scorma-crawler-v1-<code> or the retry window expires (then clears local party state).
   */
  /**
   * @param {string} targetId
   * @param {{ name?: string, level?: number }} [opts]
   */
  async transferHostAndBecomeClient(targetId, { name, level } = {}) {
    if (!this.isHost || !targetId || targetId === this.myId) {
      throw new Error('Only the host can transfer leadership.');
    }
    const target = this.roster.find((r) => r.id === targetId);
    if (!target) throw new Error('Transfer target is not in the party.');
    if (this._migrating || this._handingOff) throw new Error('Transfer already in progress.');

    const code = this.code;
    const prevId = this.myId;
    const joinSeq = this.me()?.joinSeq ?? 0;
    const displayName = name || this.name;
    const lv = Math.max(1, (level | 0) || this.level || 1);

    if (!this.transferHost(targetId)) throw new Error('Could not announce host transfer.');

    this._handingOff = true;
    this._migrating = true;
    this.isHost = false;
    this.closed = false;

    // Let hostHandOff flush to clients before freeing the PeerJS id (repeat once for busy brokers).
    await this._sleep(TRANSFER_HANDOFF_FLUSH_MS);
    this.transferHost(targetId);
    await this._sleep(TRANSFER_HANDOFF_FLUSH_MS);
    this._destroyPeerSockets();
    await this._sleep(TRANSFER_PEER_FREE_MS);

    try {
      // Role is forced to rejoin — old host must never claim during deliberate transfer.
      const result = await runDeliberateTransferAttempts({
        role: 'rejoin',
        delays: transferRetryDelays({ windowMs: TRANSFER_RETRY_WINDOW_MS }),
        sleepFn: (ms) => this._sleep(ms),
        joinFn: async () => {
          this.closed = false;
          this.isHost = false;
          return this.join(code, displayName, {
            rejoin: true,
            prevId,
            joinSeq,
            level: lv,
          });
        },
        claimFn: async () => {
          throw new Error('Old host must not claim during deliberate transfer.');
        },
      });
      this._handingOff = false;
      this._migrating = false;
      return { becameHost: false, code: result.code || code };
    } catch (err) {
      this._handingOff = false;
      this._migrating = false;
      this._destroyPeerSockets();
      this._clearPartyLocalState();
      throw err;
    }
  }

  /**
   * Client (or mid-raid peer) following a deliberate hostHandOff.
   * Only nextId / nextJoinSeq claims the room code; everyone else rejoins as client.
   * @param {any} msg
   * @param {{ name?: string, level?: number }} [opts]
   */
  async followDeliberateHandOff(msg, { name, level } = {}) {
    if (!msg?.deliberate && !msg?.nextId) {
      // Unexpected handoff shape — fall back to joinSeq race.
      return this.beginHostClaimRace({
        name: name || this.name,
        code: msg?.code || this.code,
        roster: msg?.roster || this.roster,
      });
    }
    if (this._migrating) throw new Error('Already migrating');

    const code = msg.code || this.code;
    const prevId = this.myId;
    const joinSeq = this.me()?.joinSeq ?? null;
    const displayName = name || this.name;
    const lv = Math.max(1, (level | 0) || this.level || 1);
    const role = deliberateTransferRole({
      myId: this.myId,
      myJoinSeq: joinSeq,
      nextId: msg.nextId,
      nextJoinSeq: msg.nextJoinSeq,
    });

    // Old host should use transferHostAndBecomeClient — never claim here either.
    if (this.isHost || this._handingOff) {
      throw new Error('Host must transfer via transferHostAndBecomeClient.');
    }

    this._clearHostLostDebounce();
    this._migrating = true;
    this.closed = false;
    this.isHost = false;

    // Suppress hostLost while we tear down the old client peer.
    this._destroyPeerSockets();

    const rosterSeed = (msg.roster || this.roster || []).map((r) => ({ ...r, host: false }));

    try {
      const result = await runDeliberateTransferAttempts({
        role,
        delays: transferRetryDelays({ windowMs: TRANSFER_RETRY_WINDOW_MS }),
        sleepFn: (ms) => this._sleep(ms),
        claimFn: async () => this.claimHost(code, displayName, rosterSeed, {
          prevId,
          joinSeq,
          level: lv,
        }),
        joinFn: async () => {
          this.closed = false;
          this.isHost = false;
          return this.join(code, displayName, {
            rejoin: true,
            prevId,
            joinSeq,
            level: lv,
          });
        },
      });
      this._migrating = false;
      return result;
    } catch (err) {
      this._migrating = false;
      this._destroyPeerSockets();
      this._clearPartyLocalState();
      throw err;
    }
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

  /**
   * Push current save cosmetics + armor piece ids to the lobby roster
   * so every figure shows that member's own look.
   */
  syncAppearance(app = appearanceFromSave()) {
    const payload = appearancePayload(app);
    if (!this.connected) return payload;
    if (this.isHost) {
      const me = this.me();
      if (me) applyAppearanceToRosterEntry(me, payload);
      this.broadcastRoster();
      this.emit('roster', this.roster);
    } else {
      this.send({ t: 'appearance', ...payload });
      const me = this.me();
      if (me) applyAppearanceToRosterEntry(me, payload);
      this.emit('roster', this.roster);
    }
    return payload;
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
