/**
 * In-memory co-op simulation for raid-event host/guest flows (mirrors RaidNetSync handlers).
 */
import './stub-location.mjs';
import assert from 'node:assert/strict';

if (typeof globalThis.Node === 'undefined') globalThis.Node = class Node {};
if (typeof globalThis.HTMLElement === 'undefined') globalThis.HTMLElement = class HTMLElement extends globalThis.Node {};
if (!globalThis.document?.createElement) {
  const stubEl = () => ({
    style: {},
    classList: { add() {}, remove() {}, toggle() {} },
    appendChild() {},
    remove() {},
    setAttribute() {},
    addEventListener() {},
    removeEventListener() {},
    getBoundingClientRect: () => ({ top: 0, left: 0, bottom: 0, right: 0, width: 0, height: 0 }),
  });
  const uiRoot = stubEl();
  uiRoot.id = 'ui';
  globalThis.document = {
    body: stubEl(),
    documentElement: stubEl(),
    createElement: () => stubEl(),
    createTextNode: (t) => ({ textContent: t }),
    querySelector: () => null,
    querySelectorAll: () => [],
    getElementById: (id) => (id === 'ui' ? uiRoot : null),
  };
}
import { RaidEvents } from '../src/scenes/raid/RaidEvents.js';
import { handleRaidEventNetMessage } from '../src/scenes/raid/raidEventNetHandlers.js';
import { TILE } from '../src/config.js';
import { Inventory } from '../src/systems/inventory.js';
import { makeItem } from '../src/data/items.js';
import {
  MERCHANT_MAX_TRADES_PER_PLAYER, RAID_EVENT_LEDGER_MERGE_TIMEOUT_SEC,
} from '../src/data/raidEvents.js';

let passed = 0;
function ok(cond, msg) {
  assert.ok(cond, msg);
  passed += 1;
  console.log('  ✓', msg);
}

/** In-memory transport; message handling uses raidEventNetHandlers (same as RaidNetSync). */
function createRaidEventBus(scenes, hostId) {
  const byId = new Map(scenes.map((s) => [s.myId, s]));
  let authorityId = hostId;

  const authority = () => byId.get(authorityId);

  function broadcast(fromId, m) {
    for (const [id, s] of byId) {
      if (id === fromId) continue;
      handleRaidEventNetMessage(s, m, fromId);
    }
  }

  function send(fromId, m) {
    const host = authority();
    if (!host) return;
    const toHost = [
      'raidEventClaim', 'raidEventTrade', 'raidEventAck', 'raidEventTxStatus', 'raidEventLedger',
    ];
    if (toHost.includes(m.t)) {
      handleRaidEventNetMessage(host, m, fromId);
      return;
    }
    if (m.t === 'raidEventLedgerReq') {
      for (const [id, s] of byId) {
        if (id === authorityId) continue;
        handleRaidEventNetMessage(s, m, authorityId);
      }
    }
  }

  function sendTo(_from, toId, m) {
    const target = byId.get(toId);
    if (!target) return;
    handleRaidEventNetMessage(target, m, _from);
  }

  function wireScene(s) {
    s.isAuthority = s.myId === authorityId;
    s.net = {
      send: (m) => send(s.myId, m),
      sendTo: (to, m) => sendTo(s.myId, to, m),
    };
    s.broadcastRaidEvent = function raidEventBroadcast() {
      const payload = { t: 'raidEvent', state: this.serializeRaidEvent() };
      broadcast(this.myId, payload);
    };
  }

  function setHost(newHostId) {
    authorityId = newHostId;
    for (const s of byId.values()) {
      s.isAuthority = s.myId === authorityId;
      if (s.isAuthority) {
        if (s.lastWorldSnap) { /* no-op in unit bus */ }
        s.rebuildRaidEventPlayerUsedFromTrades?.();
        s.resendUnappliedRaidEventResults?.();
        s.beginRaidEventLedgerMerge?.();
        for (const [id, peer] of byId) {
          if (id !== s.myId) peer.net?.send?.({ t: 'raidEventLedgerReq' });
        }
      }
    }
  }

  for (const s of byId.values()) wireScene(s);
  return { setHost, authority, broadcast, send, byId, rewire: () => { for (const s of byId.values()) wireScene(s); } };
}

function mockScene(id, { invBag = [], host = false, x = 80, y = 80, joinSeq = 0 } = {}) {
  const remote = new Map();
  const scene = {
    id,
    myId: id,
    isAuthority: host,
    solo: false,
    roster: [{ id, joinSeq, host }],
    me: {
      id,
      x, y,
      dead: false,
      downed: false,
      extracted: false,
      inv: new Inventory({
        bag: invBag,
        kit: { uid: `${id}_kit`, id: 'kit_basic', qty: 1 },
      }),
      xp: 0,
    },
    remote,
    raidEvent: null,
    time_: 100,
    mods: {},
    _raidEventPendingTx: new Map(),
    _raidEventAppliedTx: new Set(),
    net: null,
    training: false,
    broadcastRaidEvent() {},
    los: () => true,
    noise() {},
    enemies: new Map(),
    hostRng: { weighted: () => 'grunt', pick: (x) => x[0], float: () => 1 },
    biome: { families: ['grunt'] },
    passable: () => true,
    allPlayers() { return [this.me, ...[...this.remote.values()]]; },
    spawnEnemy() {
      this.enemies.set(`e${this.enemies.size}`, { x: this.me.x, y: this.me.y });
    },
    _raidEventRngLabel: 'test',
    add: {
      image: () => ({ destroy() {}, setDepth() { return this; }, setOrigin() { return this; } }),
      graphics: () => ({
        destroy() {},
        setDepth() { return this; },
        clear() {},
        lineStyle() {},
        strokeCircle() {},
      }),
    },
    textures: { exists: () => true },
    fx: { particles: () => {} },
    hud: {
      eventEl: { style: {}, textContent: '' },
      announcements: [],
      warnings: [],
      showRaidEventAnnouncement(t) { this.announcements.push(t); },
      message(t, cls) { if (cls === 'red') this.warnings.push(t); },
      scheduleRaidLayout() {},
    },
    findRemote(id, joinSeq = null) {
      if (id != null && this.remote.has(id)) return this.remote.get(id);
      if (joinSeq != null) {
        for (const rp of this.remote.values()) {
          if (rp.joinSeq === joinSeq) return rp;
        }
      }
      return null;
    },
  };
  return Object.assign(scene, RaidEvents);
}

function activeSupplyEvent(scene, overrides = {}) {
  scene.raidEvent = {
    id: 'ev1',
    type: 'supply_drop',
    phase: 'active',
    tx: 5, ty: 5,
    wx: 5 * TILE + 8,
    wy: 5 * TILE + 8,
    startSec: 50,
    endSec: 200,
    warnSec: 170,
    announced: true,
    bundles: {},
    trades: {},
    playerUsed: {},
    opened: false,
    noiseDone: false,
    ...overrides,
  };
  scene.time_ = scene.raidEvent.startSec + 5;
}

function activeMerchantEvent(scene) {
  activeSupplyEvent(scene, { type: 'traveling_merchant' });
  scene.raidEvent.offers = [
    { offerId: 'o0', group: 'weapon', itemId: 'c_bandage', qty: 1, reward: makeItem('c_bandage', 1) },
    { offerId: 'o1', group: 'armor', itemId: 'c_bandage', qty: 1, reward: makeItem('c_bandage', 1) },
    { offerId: 'o2', group: 'material', itemId: 'mat_scrap', qty: 3, reward: makeItem('mat_scrap', 3) },
  ];
}

function invSummary(inv) {
  const parts = [];
  for (const it of inv.bag) {
    if (it) parts.push(`${it.id}:${it.qty}`);
  }
  return parts.sort().join(',');
}

function rosterFor(ids, hostId) {
  return ids.map((id, i) => ({ id, joinSeq: i, host: id === hostId }));
}

function linkRoster(scenes, hostId) {
  const roster = rosterFor(scenes.map((s) => s.myId), hostId);
  for (const s of scenes) {
    s.roster = roster;
    for (const o of scenes) {
      if (o.myId === s.myId) continue;
      s.remote.set(o.myId, o.me);
    }
  }
}

console.log('Duplicate supply claim returns stored bundle');
{
  const host = mockScene('host', { host: true });
  const guest = mockScene('guest');
  host.remote.set('guest', guest.me);
  guest.remote.set('host', host.me);
  guest.me.x = host.me.x + 20;
  guest.me.y = host.me.y;
  activeSupplyEvent(host);
  activeSupplyEvent(guest);
  const txId = 'tx_dup';
  host.hostApproveSupplyClaim({
    from: 'guest', joinKey: 0, txId, eventId: 'ev1', ammoType: 'light',
  });
  host.hostApproveSupplyClaim({
    from: 'guest', joinKey: 0, txId: 'tx_dup_2', eventId: 'ev1', ammoType: 'light',
  });
  const rec = host.raidEvent.trades.tx_dup;
  ok(rec?.result?.ok, 'first claim stored');
  ok(!host.raidEvent.trades.tx_dup_2, 'second tx resends pending rather than new record');
}

console.log('Host migration merges ledgers and keeps event');
{
  const host = mockScene('host', { host: true });
  activeSupplyEvent(host);
  host.raidEvent.trades.tx1 = {
    kind: 'supply', joinKey: 0, from: 'guest', applied: false,
    result: { txId: 'tx1', ok: true, bundle: [{ id: 'c_bandage', qty: 1 }] },
  };
  host.mergeRaidEventLedgerFromMigration([{ applied: ['tx1'] }]);
  ok(host.raidEvent.trades.tx1.applied, 'ledger marks applied');
  host.rebuildRaidEventPlayerUsedFromTrades();
  ok(host.raidEvent.playerUsed[0]?.supplyClaimed, 'playerUsed rebuilt');
}

console.log('Ack failure releases merchant reservation');
{
  const host = mockScene('host', { host: true });
  activeMerchantEvent(host);
  host.raidEvent.trades.bad = {
    kind: 'merchant',
    joinKey: 0,
    from: 'guest',
    applied: false,
    pendingUse: { trades: 1, 'offer:o0': true },
    result: { txId: 'bad', ok: true, reward: makeItem('c_bandage', 1), payment: [] },
  };
  host.handleRaidEventAck({ txId: 'bad', ok: false }, 'guest');
  ok(!host.raidEvent.trades.bad, 'trade record removed on failed ack');
}

console.log('Simultaneous claims get distinct bundles');
{
  const host = mockScene('host', { host: true });
  const g1 = mockScene('g1');
  const g2 = mockScene('g2');
  host.remote.set('g1', g1.me);
  host.remote.set('g2', g2.me);
  g1.me.x = g2.me.x = host.me.x + 16;
  activeSupplyEvent(host);
  host.hostApproveSupplyClaim({ from: 'g1', joinKey: 0, txId: 'a', eventId: 'ev1', ammoType: 'light' });
  host.hostApproveSupplyClaim({ from: 'g2', joinKey: 1, txId: 'b', eventId: 'ev1', ammoType: 'light' });
  ok(host.raidEvent.bundles[0] && host.raidEvent.bundles[1], 'per-player bundles');
}

console.log('Bus: 2-player claim + ack through net handlers');
{
  const host = mockScene('host', { host: true });
  const guest = mockScene('guest');
  linkRoster([host, guest], 'host');
  activeSupplyEvent(host);
  activeSupplyEvent(guest);
  guest.me.x = host.me.x + 12;
  const bus = createRaidEventBus([host, guest], 'host');
  bus.authority().broadcastRaidEvent();
  guest.applyRaidEventSnap(host.serializeRaidEvent());
  const before = invSummary(guest.me.inv);
  guest.net.send({
    t: 'raidEventClaim', eventId: 'ev1', txId: 'net1', joinKey: 0, ammoType: 'light',
  });
  const rec = host.raidEvent.trades.net1;
  ok(rec?.result?.ok, 'host stored claim');
  guest.applyRaidEventResult(rec.result);
  guest.net.send({ t: 'raidEventAck', txId: 'net1', ok: true });
  bus.authority().broadcastRaidEvent();
  guest.applyRaidEventSnap(host.serializeRaidEvent());
  const after = invSummary(guest.me.inv);
  ok(before !== after, 'guest inventory gained loot');
  ok(guest.raidEvent.playerUsed[0]?.supplyClaimed, 'guest sees claimed flag');
}

console.log('Bus: delayed tx status resend after 3s path');
{
  const host = mockScene('host', { host: true });
  const guest = mockScene('guest');
  linkRoster([host, guest], 'host');
  activeSupplyEvent(host);
  activeSupplyEvent(guest);
  createRaidEventBus([host, guest], 'host');
  host.hostApproveSupplyClaim({ from: 'guest', joinKey: 0, txId: 'late', eventId: 'ev1', ammoType: 'light' });
  const res = host.raidEvent.trades.late.result;
  guest.net.send({ t: 'raidEventTxStatus', txId: 'late' });
  ok(guest._raidEventAppliedTx.has('late'), 'guest applied after status resend');
}

console.log('Bus: 3-player simultaneous claims');
{
  const host = mockScene('host', { host: true });
  const g1 = mockScene('g1');
  const g2 = mockScene('g2');
  linkRoster([host, g1, g2], 'host');
  activeSupplyEvent(host);
  for (const s of [g1, g2]) activeSupplyEvent(s);
  createRaidEventBus([host, g1, g2], 'host');
  g1.net.send({ t: 'raidEventClaim', eventId: 'ev1', txId: 's1', joinKey: 1, ammoType: 'light' });
  g2.net.send({ t: 'raidEventClaim', eventId: 'ev1', txId: 's2', joinKey: 2, ammoType: 'light' });
  ok(host.raidEvent.trades.s1 && host.raidEvent.trades.s2, 'both claims stored');
  const b0 = JSON.stringify(host.raidEvent.bundles[1]);
  const b1 = JSON.stringify(host.raidEvent.bundles[2]);
  ok(b0 && b1 && b0 !== b1, 'distinct bundles for join keys 1 and 2');
}

console.log('Bus: host migration mid-event preserves event and ledgers');
{
  const host = mockScene('host', { host: true });
  const guest = mockScene('guest');
  linkRoster([host, guest], 'host');
  activeSupplyEvent(host);
  activeSupplyEvent(guest);
  const bus = createRaidEventBus([host, guest], 'host');
  const evId = host.raidEvent.id;
  const enemyBefore = host.enemies.size;
  guest.net.send({ t: 'raidEventClaim', eventId: 'ev1', txId: 'm1', joinKey: 0, ammoType: 'light' });
  bus.setHost('guest');
  bus.rewire();
  ok(guest.isAuthority, 'guest is authority');
  ok(guest.raidEvent?.id === evId, 'event id unchanged after migration');
  ok(host.enemies.size === enemyBefore, 'no extra enemy spawn on migration');
  guest.net.send({ t: 'raidEventLedgerReq' });
  host.net.send({ t: 'raidEventLedger', applied: [...host._raidEventAppliedTx] });
  ok(guest.raidEvent?.trades?.m1, 'pending trade visible to new host');
}

console.log('Bus: merchant trade while pending + migration');
{
  const host = mockScene('host', { host: true, invBag: [{ uid: 's', id: 'mat_scrap', qty: 99 }] });
  const guest = mockScene('guest', { invBag: [{ uid: 'g', id: 'mat_scrap', qty: 99 }] });
  linkRoster([host, guest], 'host');
  activeMerchantEvent(host);
  activeMerchantEvent(guest);
  const bus = createRaidEventBus([host, guest], 'host');
  guest.me.inv.bag[0] = { uid: 'g', id: 'mat_scrap', qty: 99 };
  guest.net.send({
    t: 'raidEventTrade',
    eventId: 'ev1',
    txId: 'trade1',
    joinKey: 0,
    offerId: 'o0',
    payment: [{ uid: 'g', id: 'mat_scrap', qty: 20 }],
  });
  ok(host.raidEvent.trades.trade1, 'trade pending on host');
  bus.setHost('guest');
  bus.rewire();
  guest.resendUnappliedRaidEventResults?.();
  guest.applyRaidEventResult(host.raidEvent.trades.trade1.result);
  guest.net.send({ t: 'raidEventAck', txId: 'trade1', ok: true });
  ok(guest.raidEvent.playerUsed[0]?.trades === 1, 'trade applied after migration');
}

console.log('Bus: 4-player no reroll on snap');
{
  const ids = ['h', 'p1', 'p2', 'p3'];
  const scenes = ids.map((id, i) => mockScene(id, { host: i === 0, joinSeq: i }));
  linkRoster(scenes, 'h');
  activeSupplyEvent(scenes[0]);
  const snap = JSON.stringify(scenes[0].serializeRaidEvent());
  const bus = createRaidEventBus(scenes, 'h');
  scenes[0].broadcastRaidEvent();
  for (let i = 1; i < 4; i++) {
    scenes[i].applyRaidEventSnap(scenes[0].serializeRaidEvent());
    ok(JSON.stringify(scenes[i].serializeRaidEvent()) === snap, `player ${i} snap matches host`);
  }
  const offersBefore = scenes[0].raidEvent.offers?.length ?? 0;
  scenes[0].updateRaidEvents(0);
  ok((scenes[0].raidEvent.offers?.length ?? offersBefore) === offersBefore, 'no offer reroll on update');
  ok(scenes[0].enemies.size === 0, 'no enemy spawn without open');
}

console.log('Merchant: each offer once + 2-trade cap');
{
  const host = mockScene('host', { host: true, invBag: [{ uid: 's', id: 'mat_scrap', qty: 200 }] });
  activeMerchantEvent(host);
  const pay = [{ uid: 's', id: 'mat_scrap', qty: 30 }];
  host.hostApproveMerchantTrade({
    from: 'host', joinKey: 0, txId: 't0', eventId: 'ev1', offerId: 'o0', paymentRows: pay,
  });
  host.handleRaidEventAck({ txId: 't0', ok: true }, 'host');
  host.hostApproveMerchantTrade({
    from: 'host', joinKey: 0, txId: 't1', eventId: 'ev1', offerId: 'o1', paymentRows: pay,
  });
  host.handleRaidEventAck({ txId: 't1', ok: true }, 'host');
  ok(host.raidEvent.playerUsed[0].trades === MERCHANT_MAX_TRADES_PER_PLAYER, 'two trades used');
  host.hostApproveMerchantTrade({
    from: 'host', joinKey: 0, txId: 't2', eventId: 'ev1', offerId: 'o2', paymentRows: pay,
  });
  ok(!host.raidEvent.trades?.t2, 'third trade rejected');
  host.hostApproveMerchantTrade({
    from: 'host', joinKey: 0, txId: 't_dup', eventId: 'ev1', offerId: 'o0', paymentRows: pay,
  });
  ok(!host.raidEvent.trades?.t_dup, 'duplicate offer rejected');
}

function serializedSnap(scene, { announced = false } = {}) {
  const s = scene.serializeRaidEvent();
  return { ...s, announced, phase: 'active' };
}

console.log('Guest announcement: dual snap before update still shows banner once');
{
  const guest = mockScene('guest');
  guest.hud.announcements = [];
  activeSupplyEvent(guest, { announced: false });
  const snap0 = serializedSnap(guest, { announced: false });
  const snap1 = serializedSnap(guest, { announced: true });
  guest.applyRaidEventSnap(snap0);
  guest.applyRaidEventSnap(snap1);
  guest.updateRaidEvents(0);
  ok(guest.hud.announcements.length === 1, 'banner shown once after dual snap');
}

console.log('Guest announcement: first snap already announced');
{
  const guest = mockScene('guest');
  guest.hud.announcements = [];
  activeSupplyEvent(guest, { announced: true });
  guest.applyRaidEventSnap(serializedSnap(guest, { announced: true }));
  guest.updateRaidEvents(0);
  ok(guest.hud.announcements.length === 1, 'banner shown when first snap is announced');
}

console.log('Guest announcement: reconnect mid-event without prior local show');
{
  const guest = mockScene('guest');
  guest.hud.announcements = [];
  activeSupplyEvent(guest, { announced: true });
  guest._raidEventSeenAnnouncementIds = undefined;
  guest.applyRaidEventSnap(serializedSnap(guest, { announced: true }));
  guest.updateRaidEvents(0);
  ok(guest.hud.announcements.length === 1, 'reconnect sees announcement once');
}

console.log('Guest announcement: repeated snapshots do not repeat');
{
  const guest = mockScene('guest');
  guest.hud.announcements = [];
  activeSupplyEvent(guest, { announced: true });
  const snap = serializedSnap(guest, { announced: true });
  for (let i = 0; i < 5; i++) guest.applyRaidEventSnap(snap);
  guest.updateRaidEvents(0);
  ok(guest.hud.announcements.length === 1, 'banner not duplicated on snap replay');
}

console.log('Guest announcement: host migration after show does not replay');
{
  const host = mockScene('host', { host: true });
  const guest = mockScene('guest');
  linkRoster([host, guest], 'host');
  activeSupplyEvent(host);
  activeSupplyEvent(guest);
  guest.hud.announcements = [];
  guest.applyRaidEventSnap(serializedSnap(host, { announced: true }));
  guest.updateRaidEvents(0);
  ok(guest.hud.announcements.length === 1, 'initial banner');
  const bus = createRaidEventBus([host, guest], 'host');
  bus.setHost('guest');
  guest.applyRaidEventSnap(serializedSnap(guest, { announced: true }));
  guest.updateRaidEvents(0);
  ok(guest.hud.announcements.length === 1, 'no second banner after host change');
}

console.log('Guest warning: dual snap before update warns once');
{
  const guest = mockScene('guest');
  guest.hud.warnings = [];
  activeSupplyEvent(guest, { announced: true });
  guest.time_ = guest.raidEvent.warnSec + 1;
  const snap = serializedSnap(guest, { announced: true });
  guest.applyRaidEventSnap(snap);
  guest.applyRaidEventSnap(snap);
  guest.updateRaidEvents(0);
  ok(guest.hud.warnings.length === 1, '30s warning once after dual snap');
}

console.log('Ledger gate: claim rejected until peer ledger');
{
  const host = mockScene('host', { host: true });
  const guest = mockScene('guest');
  linkRoster([host, guest], 'host');
  activeSupplyEvent(host);
  activeSupplyEvent(guest);
  host.submitRaidEventLedgerReport = () => {};
  const bus = createRaidEventBus([host, guest], 'host');
  bus.setHost('guest');
  ok(guest.isRaidEventLedgerMergeBlocking(), 'merge gate active');
  const claimResults = [];
  const origClaimRes = host.applyRaidEventResult.bind(host);
  host.applyRaidEventResult = (p) => { claimResults.push(p); return origClaimRes(p); };
  handleRaidEventNetMessage(guest, {
    t: 'raidEventClaim', txId: 'blocked', eventId: 'ev1', joinKey: 0, ammoType: 'light',
  }, 'host');
  ok(!guest.raidEvent.trades?.blocked, 'no pending trade record during merge hold');
  ok(claimResults.length === 1 && !claimResults[0].ok && String(claimResults[0].reason).includes('syncing'), 'claim held during merge');
}

console.log('Ledger gate: trade rejected until peer ledger');
{
  const host = mockScene('host', { host: true, invBag: [{ uid: 's', id: 'mat_scrap', qty: 50 }] });
  const guest = mockScene('guest');
  linkRoster([host, guest], 'host');
  activeMerchantEvent(host);
  activeMerchantEvent(guest);
  host.submitRaidEventLedgerReport = () => {};
  const bus = createRaidEventBus([host, guest], 'host');
  bus.setHost('guest');
  guest.me.inv.bag[0] = { uid: 'g', id: 'mat_scrap', qty: 50 };
  ok(guest.isRaidEventLedgerMergeBlocking(), 'merge gate active (trade)');
  const tradeResults = [];
  const origTradeRes = guest.applyRaidEventResult.bind(guest);
  guest.applyRaidEventResult = (p) => { tradeResults.push(p); return origTradeRes(p); };
  handleRaidEventNetMessage(guest, {
    t: 'raidEventTrade', txId: 'tblock', eventId: 'ev1', joinKey: 0, offerId: 'o0',
    payment: [{ uid: 'g', id: 'mat_scrap', qty: 20 }],
  }, 'guest');
  ok(!guest.raidEvent.trades?.tblock, 'no trade record during merge hold');
  ok(tradeResults.length === 1 && !tradeResults[0].ok && String(tradeResults[0].reason).includes('syncing'), 'trade blocked during merge');
}

console.log('Ledger gate: opens after timeout so claim can retry');
{
  const host = mockScene('host', { host: true });
  const guest = mockScene('guest');
  linkRoster([host, guest], 'host');
  activeSupplyEvent(host);
  activeSupplyEvent(guest);
  host.submitRaidEventLedgerReport = () => {};
  const bus = createRaidEventBus([host, guest], 'host');
  bus.setHost('guest');
  const t0 = guest.time_;
  const retryResults = [];
  const origRetryRes = host.applyRaidEventResult.bind(host);
  host.applyRaidEventResult = (p) => { retryResults.push(p); return origRetryRes(p); };
  handleRaidEventNetMessage(guest, {
    t: 'raidEventClaim', txId: 'retry', eventId: 'ev1', joinKey: 0, ammoType: 'light',
  }, 'host');
  ok(retryResults.length === 1 && !retryResults[0].ok, 'still blocked before timeout');
  guest.time_ = t0 + RAID_EVENT_LEDGER_MERGE_TIMEOUT_SEC + 0.5;
  ok(!guest.isRaidEventLedgerMergeBlocking(), 'gate opens after timeout');
  handleRaidEventNetMessage(guest, {
    t: 'raidEventClaim', txId: 'retry2', eventId: 'ev1', joinKey: 0, ammoType: 'light',
  }, 'host');
  ok(!!guest.raidEvent.trades?.retry2?.result?.ok, 'claim ok after ledger timeout');
}

console.log('Ledger gate: merged ledger then claim; duplicate claim under new host');
{
  const host = mockScene('host', { host: true });
  const guest = mockScene('guest');
  linkRoster([host, guest], 'host');
  activeSupplyEvent(host);
  activeSupplyEvent(guest);
  host.hostApproveSupplyClaim({
    from: 'guest', joinKey: 0, txId: 'done', eventId: 'ev1', ammoType: 'light',
  });
  host.handleRaidEventAck({ txId: 'done', ok: true }, 'guest');
  guest.applyRaidEventSnap(host.serializeRaidEvent());
  const bus = createRaidEventBus([host, guest], 'host');
  bus.setHost('guest');
  handleRaidEventNetMessage(guest, { t: 'raidEventLedger', applied: ['done'] }, 'host');
  ok(!guest.isRaidEventLedgerMergeBlocking(), 'gate open after ledger');
  guest.hostApproveSupplyClaim({
    from: 'guest', joinKey: 0, txId: 'again', eventId: 'ev1', ammoType: 'light',
  });
  ok(!guest.raidEvent.trades?.again, 'already-claimed player not stored again');
}

console.log(`\ntest-raid-event-coop: ${passed} checks passed (in-memory bus)`);