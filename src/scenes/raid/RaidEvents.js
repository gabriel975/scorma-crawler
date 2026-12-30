// @ts-check
import { TILE } from '../../config.js';
import { T } from '../../gen/cave.js';
import { RULES } from '../../data/rules.js';
import { sfx } from '../../systems/sfx.js';
import { makeItem, ITEMS, itemDef, itemValue, gunStats } from '../../data/items.js';
import { toast } from '../../ui/dom.js';
import { WEAPON_SLOTS } from '../../systems/inventory.js';
import { ENEMIES } from '../../data/enemies.js';
import { FAMILY_TYPES } from './constants.js';
import {
  SUPPLY_HOLD_SEC, SUPPLY_NOISE_RADIUS_PX, SUPPLY_NOISE_MIN_MOBILE, SUPPLY_NOISE_SPAWN_MAX,
  SUPPLY_FIRST_OPEN_XP, MERCHANT_MAX_TRADES_PER_PLAYER, MERCHANT_TRADE_RANGE_TILES,
  RAID_EVENT_LEDGER_MERGE_TIMEOUT_SEC,
} from '../../data/raidEvents.js';
import {
  raidEventSeedLabel, createRaidEventRng, rollRaidEventPlan,
  findEventPlacement, floodReachable, formatEventAnnouncement, formatEventHudShort,
  miasmaLevelAtTime, tileUnsafeFromMiasma, pickMerchantOffers, buildSupplyBundle,
  playerJoinKey,   validateMerchantTrade, validateHostPaymentRows,
} from '../../systems/raidEvents.js';
import { openRaidEventMerchant } from '../../ui/raidEventMerchant.js';
import { applyRaidEventTx } from '../../systems/raidEventInventory.js';
import { isPhoneHudViewport } from '../../ui/raidHudLayout.js';

export const RaidEvents = {
  initRaidEvents() {
    this.raidEvent = null;
    this.raidEventGfx = null;
    this.raidEventSprite = null;
    this.raidEventRing = null;
    this._raidEventSeenAnnouncementIds = this._raidEventSeenAnnouncementIds || new Set();
    this._raidEventSeenWarningIds = this._raidEventSeenWarningIds || new Set();
    this._raidEventPendingTx = new Map();
    this._raidEventAppliedTx = new Set();
    this._raidEventLedgerGate = null;
    if (this.training) return;
    if (!this.isAuthority) return;

    const floorSeed = this.seed;
    const label = raidEventSeedLabel({
      seed: this.seed,
      training: this.training,
      deepBaseSeed: this.deepDive?.baseSeed,
      deepDepth: this.deepDive?.depth,
      floorSeed,
    });
    this._raidEventRngLabel = label;
    const rng = createRaidEventRng(label);
    const plan = rollRaidEventPlan({ rng });
    if (!plan.hasEvent) return;

    const placement = this.buildRaidEventPlacementContext(plan.timing.endSec);
    const spot = findEventPlacement(placement, rng.fork());
    if (!spot) return;

    const eventId = `ev_${(this.seed >>> 0).toString(36)}_${Math.floor(plan.timing.startSec)}`;
    const offers = plan.type === 'traveling_merchant' ? pickMerchantOffers(rng.fork(), makeItem) : null;
    const state = {
      id: eventId,
      type: plan.type,
      tx: spot.x,
      ty: spot.y,
      wx: spot.x * TILE + 8,
      wy: spot.y * TILE + 8,
      roomName: spot.roomName || null,
      startSec: plan.timing.startSec,
      endSec: plan.timing.endSec,
      warnSec: plan.timing.warnSec,
      phase: 'scheduled',
      opened: false,
      offers: offers || [],
      bundles: {},
      trades: {},
      playerUsed: {},
      noiseDone: false,
      spawnedNoise: 0,
      announced: false,
    };
    this.raidEventPlan = { plan, rngSeed: label };
    if (this.isAuthority) {
      this.raidEvent = state;
      this.broadcastRaidEvent();
    } else {
      this.raidEvent = state;
    }
  },

  buildDoorTilesForPlacement() {
    const tiles = new Set();
    for (const d of this.doors?.values?.() || []) {
      const list = d.tiles?.length ? d.tiles : [[d.tx, d.ty]];
      for (const [tx, ty] of list) tiles.add(`${tx},${ty}`);
    }
    for (const b of this.breaches?.values?.() || []) {
      for (const [tx, ty] of b.room?.cracks || []) tiles.add(`${tx},${ty}`);
    }
    return tiles;
  },

  buildRaidEventPlacementContext(eventEndSec) {
    const lvl = this.level;
    const w = lvl.w;
    const h = lvl.h;
    const grid = lvl.grid;
    const placedRooms = lvl.placedRooms || [];
    let roomMask = lvl.roomMask || null;
    if (!roomMask && placedRooms.length) {
      roomMask = new Uint8Array(w * h);
      for (const room of placedRooms) {
        for (let y = room.y; y < room.y + room.h; y++) {
          for (let x = room.x; x < room.x + room.w; x++) {
            if (x >= 0 && y >= 0 && x < w && y < h) roomMask[y * w + x] = 1;
          }
        }
      }
    }
    const doorTiles = lvl.doorTiles || this.buildDoorTilesForPlacement?.() || new Set();
    const hallwayMask = lvl.hallwayMask || null;

    const occupied = new Set();
    for (const c of this.containers?.values?.() || []) occupied.add(`${Math.floor(c.wx / TILE)},${Math.floor(c.wy / TILE)}`);
    for (const p of lvl.props || []) occupied.add(`${p.x},${p.y}`);
    for (const p of this.pickups?.values?.() || []) occupied.add(`${Math.floor(p.x / TILE)},${Math.floor(p.y / TILE)}`);
    for (const t of this.biomeTraps || []) if (t?.tx != null) occupied.add(`${t.tx},${t.ty}`);
    for (const e of this.explosives || []) if (e?.tx != null) occupied.add(`${e.tx},${e.ty}`);
    for (const c of this.cover || []) if (c?.tx != null) occupied.add(`${c.tx},${c.ty}`);

    const extracts = (this.extractPoints || []).map((e) => [e.tx, e.ty]);
    const traps = new Set();
    for (const t of this.biomeTraps || []) {
      if (t?.tx != null) traps.add(`${t.tx},${t.ty}`);
    }

    const hazardWater = new Set();
    for (let i = 0; i < grid.length; i++) if (grid[i] === T.WATER) hazardWater.add(`${i % w},${Math.floor(i / w)}`);

    const curLevel = miasmaLevelAtTime(this.time_ || 0, this.hazardStart || 99999);
    const endLevel = miasmaLevelAtTime(eventEndSec, this.hazardStart || 99999);
    const miasmaUnsafe = new Set([
      ...tileUnsafeFromMiasma(this.miasmaDist, w, curLevel),
      ...tileUnsafeFromMiasma(this.miasmaDist, w, endLevel),
    ]);

    const playerTiles = [];
    for (const p of this.allPlayers()) {
      if (p.dead || p.extracted) continue;
      playerTiles.push([Math.floor(p.x / TILE), Math.floor(p.y / TILE)]);
    }
    const starts = [...playerTiles];
    const reachable = floodReachable({
      grid, w, h, starts, blockCells: null,
    });

    return {
      grid, w, h, placedRooms, roomMask, doorTiles, occupied, traps, extracts,
      miasmaUnsafe, reachable, playerTiles, hallwayMask, hazardWater,
    };
  },

  syncRaidEventHud() {
    const ev = this.raidEvent;
    if (!ev || ev.phase === 'ended' || ev.phase === 'scheduled') {
      if (this.hud?.eventEl) this.hud.eventEl.style.display = 'none';
      return;
    }
    const left = ev.endSec - this.time_;
    if (this.hud?.eventEl) {
      this.hud.eventEl.style.display = '';
      this.hud.eventEl.textContent = formatEventHudShort(ev.type, left);
    }
  },

  updateRaidEvents(dt) {
    const ev = this.raidEvent;
    if (!ev || this.training || this.ended) return;

    if (ev.phase === 'scheduled' && this.time_ >= ev.startSec) {
      if (this.isAuthority) {
        ev.phase = 'active';
        this.spawnRaidEventVisuals();
        this.broadcastRaidEvent();
      }
    }

    if (ev.phase === 'active') {
      this.tryShowRaidEventAnnouncement();
      this.tryShowRaidEventWarning();
      if (this.isAuthority && this.time_ >= ev.endSec) {
        this.endRaidEvent();
      }
    }
    this.syncRaidEventHud();
    this.updateRaidEventRing();
    if (this._raidEventMerchant?.tick) this._raidEventMerchant.tick(this);
  },

  spawnRaidEventVisuals() {
    const ev = this.raidEvent;
    if (!ev || this.raidEventSprite) return;
    const key = ev.type === 'supply_drop' ? 'raid_supply_crate' : 'raid_merchant';
    this.raidEventSprite = this.add.image(ev.wx, ev.wy, key).setDepth(3).setOrigin(0.5, 0.65);
    this.fx?.particles?.(ev.wx, ev.wy, { count: 14, color: ev.type === 'supply_drop' ? 0xffd35a : 0x7fd0ff, speed: 50, life: 500 });
    this.raidEventRing = this.add.graphics().setDepth(2);
    this.updateRaidEventRing();
  },

  updateRaidEventRing() {
    const ev = this.raidEvent;
    const g = this.raidEventRing;
    if (!ev || !g || ev.phase !== 'active') {
      g?.clear?.();
      return;
    }
    const joinKey = playerJoinKey(this.roster, this.myId, this.solo);
    const dim = this.isRaidEventDimmedForLocal(joinKey);
    g.clear();
    if (dim) return;
    const lowFx = this.mods?.lowFx || saveGraphicsLow(this);
    const alpha = lowFx ? 0.15 : 0.28;
    g.lineStyle(2, ev.type === 'supply_drop' ? 0xffd35a : 0x7fd0ff, alpha);
    g.strokeCircle(ev.wx, ev.wy, 22);
  },

  isRaidEventDimmedForLocal(joinKey) {
    const ev = this.raidEvent;
    if (!ev || ev.phase !== 'active') return true;
    if (ev.type === 'supply_drop') {
      return !!ev.playerUsed?.[joinKey]?.supplyClaimed;
    }
    const used = ev.playerUsed?.[joinKey]?.trades || 0;
    return used >= MERCHANT_MAX_TRADES_PER_PLAYER;
  },

  endRaidEvent() {
    const ev = this.raidEvent;
    if (!ev) return;
    ev.phase = 'ended';
    this.closeRaidEventMerchant?.();
    this.raidEventSprite?.destroy?.();
    this.raidEventSprite = null;
    this.raidEventRing?.destroy?.();
    this.raidEventRing = null;
    if (this.isAuthority) this.broadcastRaidEvent();
  },

  cleanupRaidEvents() {
    this.endRaidEvent();
    this.raidEvent = null;
    this._raidEventPendingTx.clear();
    this._raidEventAppliedTx.clear();
    this._raidEventSeenAnnouncementIds?.clear();
    this._raidEventSeenWarningIds?.clear();
    this._raidEventLedgerGate = null;
    this.closeRaidEventMerchant?.();
  },

  hasShownRaidEventAnnouncement(eventId) {
    if (!this._raidEventSeenAnnouncementIds) this._raidEventSeenAnnouncementIds = new Set();
    return this._raidEventSeenAnnouncementIds.has(eventId);
  },

  tryShowRaidEventAnnouncement() {
    const ev = this.raidEvent;
    if (!ev || ev.phase !== 'active' || this.training || this.ended) return;
    if (this.time_ < ev.startSec) return;
    if (this.hasShownRaidEventAnnouncement(ev.id)) return;
    if (!this._raidEventSeenAnnouncementIds) this._raidEventSeenAnnouncementIds = new Set();
    this._raidEventSeenAnnouncementIds.add(ev.id);
    if (this.isAuthority && !ev.announced) {
      ev.announced = true;
      this.broadcastRaidEvent();
    }
    this.hud?.showRaidEventAnnouncement?.(formatEventAnnouncement(ev.type, ev.roomName));
  },

  tryShowRaidEventWarning() {
    const ev = this.raidEvent;
    if (!ev || ev.phase !== 'active' || this.training || this.ended) return;
    if (this.time_ < ev.warnSec) return;
    if (!this._raidEventSeenWarningIds) this._raidEventSeenWarningIds = new Set();
    if (this._raidEventSeenWarningIds.has(ev.id)) return;
    this._raidEventSeenWarningIds.add(ev.id);
    const name = ev.type === 'supply_drop' ? 'Supply drop' : 'Traveling merchant';
    this.hud?.message(`${name} leaving in 30 seconds`, 'red');
  },

  raidEventPeerIds() {
    if (this.solo) return [this.myId];
    const ids = new Set([this.myId]);
    for (const r of this.roster || []) {
      if (r?.id) ids.add(r.id);
    }
    return [...ids];
  },

  beginRaidEventLedgerMerge() {
    if (!this.isAuthority || this.solo || !this.raidEvent) return;
    const awaiting = new Set(this.raidEventPeerIds().filter((id) => id !== this.myId));
    this._raidEventLedgerGate = {
      awaiting,
      startedAt: this.time_,
      ready: awaiting.size === 0,
    };
  },

  noteRaidEventLedgerReceived(playerId) {
    const gate = this._raidEventLedgerGate;
    if (!gate || gate.ready) return;
    gate.awaiting.delete(playerId);
    if (gate.awaiting.size === 0) gate.ready = true;
  },

  isRaidEventLedgerMergeBlocking() {
    if (!this.isAuthority || this.solo || !this.raidEvent) return false;
    const gate = this._raidEventLedgerGate;
    if (!gate || gate.ready) return false;
    if (this.time_ - gate.startedAt >= RAID_EVENT_LEDGER_MERGE_TIMEOUT_SEC) {
      gate.ready = true;
      return false;
    }
    return true;
  },

  rejectRaidEventLedgerBlocked(from, txId) {
    if (from === this.myId) {
      this.me?.inv?.unlockRaidEventTx?.();
      this._raidEventPendingTx.delete(txId);
    }
    this.sendRaidEventResult(from, { txId, ok: false, reason: 'Event syncing — try again' });
  },

  serializeRaidEvent() {
    const ev = this.raidEvent;
    if (!ev) return null;
    return {
      ...ev,
      offers: (ev.offers || []).map((o) => ({
        offerId: o.offerId, group: o.group, itemId: o.itemId, qty: o.qty,
      })),
      bundles: ev.bundles || {},
      trades: ev.trades || {},
      playerUsed: ev.playerUsed || {},
    };
  },

  applyRaidEventSnap(snap) {
    if (!snap) {
      this.cleanupRaidEvents();
      return;
    }
    const prevId = this.raidEvent?.id;
    const holdProgress = this.interactHold || 0;
    const keepHold = prevId === snap.id && holdProgress > 0;
    const savedHold = keepHold ? holdProgress : 0;
    const savedTarget = keepHold ? this.interactTarget : null;
    this.raidEvent = {
      ...snap,
      offers: (snap.offers || []).map((o) => ({ ...o, reward: makeItem(o.itemId, o.qty) })),
    };
    if (this.raidEvent.phase === 'active' && !this.raidEventSprite) this.spawnRaidEventVisuals();
    this.syncRaidEventHud();
    this.tryShowRaidEventAnnouncement();
    this.tryShowRaidEventWarning();
    if (keepHold) {
      this.interactHold = savedHold;
      this.interactTarget = savedTarget;
    }
  },

  broadcastRaidEvent() {
    const payload = { t: 'raidEvent', state: this.serializeRaidEvent() };
    if (this.net) {
      if (this.isAuthority) this.net.broadcast(payload);
    }
  },

  raidEventActiveForInteract() {
    const ev = this.raidEvent;
    return ev && ev.phase === 'active' && this.time_ < ev.endSec;
  },

  raidEventPrompt(nearFn) {
    const ev = this.raidEvent;
    if (!this.raidEventActiveForInteract()) return null;
    const me = this.me;
    if (me.dead || me.downed || me.extracted) return null;
    if (!nearFn(ev.wx, ev.wy, 30)) return null;
    if (!this.los(me.x, me.y, ev.wx, ev.wy)) return null;
    const phone = typeof window !== 'undefined' && isPhoneHudViewport();
    const E = this.interactKey();
    if (ev.type === 'traveling_merchant') {
      return {
        prompt: phone
          ? 'Trade with the traveling merchant'
          : `Press <b>${E}</b> to trade with the merchant`,
        action: () => this.openLocalRaidMerchant(),
        holdTime: 0,
        eventTouch: { mode: 'tap', label: 'Trade' },
      };
    }
    const joinKey = playerJoinKey(this.roster, this.myId, this.solo);
    if (ev.playerUsed?.[joinKey]?.supplyClaimed) {
      return { prompt: '<b>Supply drop</b> · already claimed', action: null, holdTime: 0 };
    }
    return {
      prompt: phone
        ? 'Hold to claim your supply bundle'
        : `Hold <b>${E}</b> to claim your supply bundle`,
      action: () => this.requestSupplyClaim(),
      holdTime: SUPPLY_HOLD_SEC,
      eventTouch: { mode: 'hold', label: 'Claim' },
    };
  },

  firstEquippedGunAmmoType(inv) {
    for (const s of WEAPON_SLOTS) {
      const it = inv.eq[s];
      if (!it) continue;
      const st = gunStats(it);
      if (st?.ammo) return st.ammo;
    }
    return null;
  },

  requestSupplyClaim() {
    const ev = this.raidEvent;
    if (!ev || ev.type !== 'supply_drop') return;
    const txId = `sc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    const joinKey = playerJoinKey(this.roster, this.myId, this.solo);
    const ammoType = this.firstEquippedGunAmmoType(this.me.inv);
    this.trySupplyClaimLocal({ eventId: ev.id, txId, joinKey, ammoType });
  },

  trySupplyClaimLocal({ eventId, txId, joinKey, ammoType }) {
    if (this._raidEventAppliedTx.has(txId)) return;
    if (this._raidEventPendingTx.has(txId)) return;
    const ev = this.raidEvent;
    if (!ev || ev.id !== eventId || !this.raidEventActiveForInteract()) return;
    if (this.isAuthority && this.isRaidEventLedgerMergeBlocking()) {
      toast('Event syncing — try again');
      return;
    }
    const me = this.me;
    if (me.dead || me.downed || me.extracted) return;
    if (Math.hypot(me.x - ev.wx, me.y - ev.wy) > TILE * (MERCHANT_TRADE_RANGE_TILES + 1)) return;

    const hostBundle = ev.bundles?.[joinKey];
    const rng = createRaidEventRng(`${this._raidEventRngLabel}|bundle|${joinKey}`);
    const bundle = hostBundle || buildSupplyBundle({
      rng,
      famine: !!this.mods?.famine,
      firstGunAmmoType: ammoType,
      makeItem,
    });

    const inv = this.me.inv;
    const rewards = bundle.map((i) => ({ id: i.id, qty: i.qty }));
    const prefit = applyRaidEventTx(inv, { rewards });
    if (!prefit.ok) {
      toast('Bag full · make room');
      return;
    }
    inv.lockRaidEventTx?.();
    this._raidEventPendingTx.set(txId, { kind: 'supply', bundle: bundle.map((i) => ({ ...i })) });

    if (this.isAuthority) {
      this.hostApproveSupplyClaim({ from: this.myId, joinKey, txId, eventId, ammoType });
    } else {
      this.net.send({
        t: 'raidEventClaim',
        eventId,
        txId,
        ammoType,
        joinKey,
      });
      this._supplyClaimTimer = setTimeout(() => this.queryRaidEventTx(txId), 3000);
    }
  },

  storedRaidEventResult(txId) {
    const rec = this.raidEvent?.trades?.[txId];
    return rec?.result || null;
  },

  resendStoredRaidEventResult(from, txId) {
    const result = this.storedRaidEventResult(txId);
    if (result) this.sendRaidEventResult(from, result);
    return !!result;
  },

  hostApproveSupplyClaim({ from, joinKey, txId, eventId, ammoType }) {
    const ev = this.raidEvent;
    if (!ev || ev.id !== eventId || !this.raidEventActiveForInteract()) {
      this.sendRaidEventResult(from, { txId, ok: false, reason: 'Event ended' });
      return;
    }
    if (this.resendStoredRaidEventResult(from, txId)) return;
    if (this.isRaidEventLedgerMergeBlocking()) {
      this.rejectRaidEventLedgerBlocked(from, txId);
      return;
    }
    const player = from === this.myId ? this.me : this.remote.get(from);
    if (!player || player.dead || player.extracted) {
      this.sendRaidEventResult(from, { txId, ok: false, reason: 'Cannot claim now' });
      return;
    }
    const usedRow = ev.playerUsed?.[joinKey] || {};
    if (usedRow.supplyPending) {
      const pendingRec = ev.trades?.[usedRow.supplyPending];
      if (pendingRec?.result && !pendingRec.applied) {
        if (usedRow.supplyPending === txId) {
          this.sendRaidEventResult(from, pendingRec.result);
          return;
        }
        this.sendRaidEventResult(from, pendingRec.result);
        return;
      }
    }
    if (usedRow.supplyClaimed) {
      const prior = Object.values(ev.trades || {}).find(
        (t) => t.kind === 'supply' && t.joinKey === joinKey && t.result?.ok,
      );
      if (prior?.result) {
        this.sendRaidEventResult(from, prior.result);
        return;
      }
      this.sendRaidEventResult(from, { txId, ok: false, reason: 'Already claimed' });
      return;
    }
    const dist = Math.hypot(player.x - ev.wx, player.y - ev.wy);
    // Guests range-check before sending raidEventClaim; host copies of x/y can lag a tick.
    if (from === this.myId && dist > TILE * (MERCHANT_TRADE_RANGE_TILES + 1)) {
      this.sendRaidEventResult(from, { txId, ok: false, reason: 'Too far away' });
      return;
    }

    if (!ev.bundles[joinKey]) {
      const rng = createRaidEventRng(`${this._raidEventRngLabel}|bundle|${joinKey}`);
      ev.bundles[joinKey] = buildSupplyBundle({
        rng,
        famine: !!this.mods?.famine,
        firstGunAmmoType: ammoType,
        makeItem,
      });
    }
    const bundle = ev.bundles[joinKey].map((i) => ({ ...i }));
    if (from === this.myId) {
      const rewards = bundle.map((i) => ({ id: i.id, qty: i.qty }));
      const sim = applyRaidEventTx(player.inv, { rewards });
      if (!sim.ok) {
        this.sendRaidEventResult(from, { txId, ok: false, reason: 'Bag full · make room' });
        return;
      }
    }

    if (!ev.opened) {
      ev.opened = true;
      this.onSupplyDropFirstOpen(ev);
    }

    const firstOpen = !ev.noiseDone;
    if (firstOpen) ev.noiseDone = true;

    const result = {
      txId, ok: true, bundle, firstOpenXp: firstOpen ? SUPPLY_FIRST_OPEN_XP : 0,
    };
    ev.trades = ev.trades || {};
    ev.trades[txId] = {
      kind: 'supply', joinKey, from, bundle, result, applied: false,
    };
    ev.playerUsed = ev.playerUsed || {};
    ev.playerUsed[joinKey] = { ...ev.playerUsed[joinKey], supplyPending: txId };

    this.broadcastRaidEvent();
    this.sendRaidEventResult(from, result);
  },

  onSupplyDropFirstOpen(ev) {
    sfx.play('chest');
    this.noise(ev.wx, ev.wy, SUPPLY_NOISE_RADIUS_PX, true, true);
    let heard = 0;
    for (const e of this.enemies.values()) {
      if (e.dead || e.def?.boss || e.type === 'turret') continue;
      if (e.state === 'chase' && e.target) continue;
      const d = Math.hypot(e.x - ev.wx, e.y - ev.wy);
      if (d <= SUPPLY_NOISE_RADIUS_PX) {
        e.hear(ev.wx, ev.wy, SUPPLY_NOISE_RADIUS_PX, { x: ev.wx, y: ev.wy });
        heard++;
      }
    }
    let need = Math.max(0, SUPPLY_NOISE_MIN_MOBILE - heard);
    let spawned = 0;
    const cap = RULES.scaling?.spawnEnemyCap ?? RULES.raid?.spawnEnemyCap ?? 55;
    while (need > 0 && spawned < SUPPLY_NOISE_SPAWN_MAX && this.enemies.size < cap) {
      const spot = this.randomSpawnNearEvent(ev, 6, 10);
      if (!spot) break;
      const fam = this.hostRng.weighted(this.biome.families);
      const type = this.hostRng.pick(FAMILY_TYPES[fam]);
      const def = ENEMIES[type];
      if (def?.boss || type === 'turret') continue;
      this.spawnEnemy(type, spot[0] * TILE + 8, spot[1] * TILE + 8);
      const ne = [...this.enemies.values()].pop();
      if (ne) {
        ne.hear(ev.wx, ev.wy, SUPPLY_NOISE_RADIUS_PX, { x: ev.wx, y: ev.wy });
        ne.alertTo?.({ x: ev.wx, y: ev.wy });
      }
      need--;
      spawned++;
    }
    ev.spawnedNoise = spawned;
  },

  randomSpawnNearEvent(ev, minT, maxT) {
    for (let i = 0; i < 40; i++) {
      const ang = this.hostRng.float(0, Math.PI * 2);
      const dist = this.hostRng.float(minT, maxT);
      const tx = Math.round(ev.tx + Math.cos(ang) * dist);
      const ty = Math.round(ev.ty + Math.sin(ang) * dist);
      if (!this.passable(tx, ty)) continue;
      let ok = true;
      for (const p of this.allPlayers()) {
        if (p.dead) continue;
        if (chebTile(p, tx, ty) < 4) { ok = false; break; }
      }
      if (ok) return [tx, ty];
    }
    return null;
  },

  sendRaidEventResult(to, payload) {
    if (this.solo || to === this.myId) {
      this.applyRaidEventResult(payload);
      return;
    }
    this.net?.sendTo?.(to, { t: 'raidEventResult', ...payload });
  },

  applyRaidEventResult(payload) {
    const { txId, ok, reason, bundle, firstOpenXp, reward, payment } = payload;
    if (this._raidEventAppliedTx.has(txId)) return;
    const inv = this.me?.inv;
    const unlock = () => {
      inv?.unlockRaidEventTx?.();
      this._raidEventPendingTx.delete(txId);
    };
    if (!ok) {
      unlock();
      if (reason) toast(reason);
      const failAck = { t: 'raidEventAck', txId, ok: false, reason: reason || 'failed' };
      this.net?.send?.(failAck);
      if (this.isAuthority) this.handleRaidEventAck?.(failAck, this.myId);
      return;
    }
    const rewards = (bundle || (reward ? [reward] : [])).map((it) => ({ id: it.id, qty: it.qty }));
    const atomic = applyRaidEventTx(inv, { payment: payment || [], rewards });
    if (!atomic.ok) {
      unlock();
      const msg = atomic.reason === 'bag_full' ? 'Bag full · make room' : 'Cannot complete trade';
      toast(msg);
      const bagAck = { t: 'raidEventAck', txId, ok: false, reason: atomic.reason || 'bag_full' };
      this.net?.send?.(bagAck);
      if (this.isAuthority) this.handleRaidEventAck?.(bagAck, this.myId);
      return;
    }
    inv.replaceState(atomic.data);
    if (firstOpenXp) this.me.xp = (this.me.xp || 0) + firstOpenXp;
    if (bundle) sfx.play('chest');
    if (reward) sfx.play('coin');
    this._raidEventAppliedTx.add(txId);
    const okAck = { t: 'raidEventAck', txId, ok: true };
    if (this.isAuthority) {
      this.handleRaidEventAck?.(okAck, this.myId);
    } else {
      const pending = this._raidEventPendingTx.get(txId);
      const ev = this.raidEvent;
      if (pending?.kind === 'merchant' && ev) {
        const joinKey = playerJoinKey(this.roster, this.myId, this.solo);
        const used = ev.playerUsed?.[joinKey] || {};
        ev.playerUsed = ev.playerUsed || {};
        ev.playerUsed[joinKey] = {
          ...used,
          trades: (used.trades || 0) + 1,
          [`offer:${pending.offerId}`]: true,
        };
      }
    }
    this._raidEventMerchant?.render?.();
    unlock();
    this.net?.send?.(okAck);
    this.raidInv?.render?.();
  },

  openLocalRaidMerchant() {
    const ev = this.raidEvent;
    if (!ev || ev.type !== 'traveling_merchant') return;
    openRaidEventMerchant(this, ev);
  },

  closeRaidEventMerchant() {
    this._raidEventMerchant?.close?.();
    this._raidEventMerchant = null;
  },

  requestMerchantTrade(offerId, payRows) {
    const ev = this.raidEvent;
    if (!ev || ev.type !== 'traveling_merchant') return;
    if (this.isAuthority && this.isRaidEventLedgerMergeBlocking()) {
      toast('Event syncing — try again');
      return;
    }
    const txId = `mt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    const joinKey = playerJoinKey(this.roster, this.myId, this.solo);
    const paymentRows = payRows.map((r) => ({ uid: r.uid, id: r.id, qty: r.qty }));
    const offer = ev.offers.find((o) => o.offerId === offerId);
    const selected = payRows.map((r) => ({ item: r.item, qty: r.qty }));
    const v = validateMerchantTrade({
      offer, selected, inv: this.me.inv, itemValue, itemDef, makeItem,
    });
    if (!v.ok) {
      toast(v.reason || 'Cannot trade');
      return;
    }
    this.me.inv.lockRaidEventTx();
    this._raidEventPendingTx.set(txId, { kind: 'merchant', offerId });
    if (this.isAuthority) {
      this.hostApproveMerchantTrade({
        from: this.myId, joinKey, txId, eventId: ev.id, offerId, paymentRows,
      });
    } else {
      this.net.send({
        t: 'raidEventTrade',
        eventId: ev.id,
        txId,
        offerId,
        joinKey,
        payment: paymentRows,
      });
      setTimeout(() => this.queryRaidEventTx(txId), 3000);
    }
  },

  hostApproveMerchantTrade({ from, joinKey, txId, eventId, offerId, paymentRows }) {
    const ev = this.raidEvent;
    if (!ev || ev.id !== eventId || !this.raidEventActiveForInteract()) {
      this.sendRaidEventResult(from, { txId, ok: false, reason: 'Event ended' });
      return;
    }
    if (this.resendStoredRaidEventResult(from, txId)) return;
    if (this.isRaidEventLedgerMergeBlocking()) {
      this.rejectRaidEventLedgerBlocked(from, txId);
      return;
    }
    const offer = ev.offers.find((o) => o.offerId === offerId);
    const used = ev.playerUsed?.[joinKey] || {};
    const tradeCount = used.trades || 0;
    if (tradeCount >= MERCHANT_MAX_TRADES_PER_PLAYER || used[`offer:${offerId}`]) {
      this.sendRaidEventResult(from, { txId, ok: false, reason: 'No trades left' });
      return;
    }
    const player = from === this.myId ? this.me : this.remote.get(from);
    if (!player || player.dead || player.extracted) {
      this.sendRaidEventResult(from, { txId, ok: false, reason: 'Cannot trade now' });
      return;
    }
    const dist = Math.hypot(player.x - ev.wx, player.y - ev.wy);
    if (dist > TILE * (MERCHANT_TRADE_RANGE_TILES + 1)) {
      this.sendRaidEventResult(from, { txId, ok: false, reason: 'Too far away' });
      return;
    }
    let v;
    if (from === this.myId) {
      const selected = [];
      for (const row of paymentRows || []) {
        const f = this.me.inv.find(row.uid);
        if (!f?.item) continue;
        selected.push({ item: f.item, qty: row.qty });
      }
      v = validateMerchantTrade({
        offer, selected, inv: this.me.inv, itemValue, itemDef, makeItem,
      });
    } else {
      v = validateHostPaymentRows(paymentRows, offer, itemValue, itemDef);
    }
    if (!v.ok) {
      this.sendRaidEventResult(from, { txId, ok: false, reason: v.reason });
      return;
    }
    const reward = makeItem(offer.itemId, offer.qty);
    const result = {
      txId,
      ok: true,
      reward,
      payment: paymentRows,
    };
    ev.trades = ev.trades || {};
    ev.trades[txId] = {
      kind: 'merchant',
      offerId,
      joinKey,
      from,
      payment: paymentRows,
      result,
      applied: false,
      pendingUse: {
        ...used,
        trades: tradeCount + 1,
        [`offer:${offerId}`]: true,
      },
    };
    this.broadcastRaidEvent();
    this.sendRaidEventResult(from, result);
  },

  queryRaidEventTx(txId) {
    if (this._raidEventAppliedTx.has(txId)) return;
    this.net?.send?.({ t: 'raidEventTxStatus', txId });
  },

  handleRaidEventAck(m, from) {
    if (!this.isAuthority) return;
    const ev = this.raidEvent;
    const rec = ev?.trades?.[m.txId];
    if (!rec) return;
    if (m.ok) {
      rec.applied = true;
      ev.playerUsed = ev.playerUsed || {};
      if (rec.kind === 'supply') {
        ev.playerUsed[rec.joinKey] = {
          ...(ev.playerUsed[rec.joinKey] || {}),
          supplyClaimed: true,
          supplyPending: undefined,
        };
      } else if (rec.kind === 'merchant' && rec.pendingUse) {
        ev.playerUsed[rec.joinKey] = { ...rec.pendingUse };
      }
      this.broadcastRaidEvent();
      return;
    }
    if (rec.kind === 'supply') {
      const row = ev.playerUsed?.[rec.joinKey];
      if (row?.supplyPending === m.txId) {
        ev.playerUsed[rec.joinKey] = { ...row, supplyPending: undefined };
      }
    }
    delete ev.trades[m.txId];
    this.broadcastRaidEvent();
  },

  mergeRaidEventLedgerFromMigration(reports) {
    const ev = this.raidEvent;
    if (!ev || !this.isAuthority) return;
    for (const rep of reports || []) {
      if (rep.playerId) this.noteRaidEventLedgerReceived(rep.playerId);
      for (const txId of rep.applied || []) {
        if (ev.trades?.[txId]) ev.trades[txId].applied = true;
        this._raidEventAppliedTx.add(txId);
      }
    }
    this.rebuildRaidEventPlayerUsedFromTrades();
  },

  rebuildRaidEventPlayerUsedFromTrades() {
    const ev = this.raidEvent;
    if (!ev?.trades) return;
    const used = { ...(ev.playerUsed || {}) };
    for (const rec of Object.values(ev.trades)) {
      if (!rec.applied || !rec.result?.ok) continue;
      if (rec.kind === 'supply') {
        used[rec.joinKey] = { ...(used[rec.joinKey] || {}), supplyClaimed: true };
      } else if (rec.kind === 'merchant' && rec.pendingUse) {
        used[rec.joinKey] = { ...rec.pendingUse };
      }
    }
    ev.playerUsed = used;
  },

  resendUnappliedRaidEventResults() {
    const ev = this.raidEvent;
    if (!ev?.trades || !this.isAuthority) return;
    for (const rec of Object.values(ev.trades)) {
      if (rec.applied || !rec.result?.ok || !rec.from) continue;
      this.sendRaidEventResult(rec.from, rec.result);
    }
  },

  submitRaidEventLedgerReport() {
    if (this.isAuthority || !this.net) return;
    this.net.send({
      t: 'raidEventLedger',
      applied: [...this._raidEventAppliedTx],
    });
  },
};

function chebTile(p, tx, ty) {
  const px = Math.floor(p.x / TILE);
  const py = Math.floor(p.y / TILE);
  return Math.max(Math.abs(px - tx), Math.abs(py - ty));
}

function saveGraphicsLow(scene) {
  try {
    return !!scene.game?.registry?.get?.('lowFx');
  } catch (_) {
    return false;
  }
}