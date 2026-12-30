/**
 * Merchant UI trade count must refresh after a successful trade (playerUsed before render).
 */
import './stub-location.mjs';
import assert from 'node:assert/strict';
import fs from 'fs';

const raidEventsScene = fs.readFileSync('src/scenes/raid/RaidEvents.js', 'utf8');
const applyStart = raidEventsScene.indexOf('applyRaidEventResult(payload) {');
const applyFn = raidEventsScene.slice(
  applyStart,
  raidEventsScene.indexOf('openLocalRaidMerchant()', applyStart),
);

const merchantRender = applyFn.lastIndexOf('this._raidEventMerchant?.render?.()');
const successAck = applyFn.indexOf("const okAck = { t: 'raidEventAck', txId, ok: true }");
const handleAckAfterOk = applyFn.indexOf('this.handleRaidEventAck?.(okAck, this.myId)');
assert.ok(successAck >= 0 && handleAckAfterOk > successAck && merchantRender > handleAckAfterOk,
  'playerUsed ack runs before merchant re-render');

const optimistic = applyFn.indexOf("pending?.kind === 'merchant'");
assert.ok(optimistic >= 0 && optimistic < merchantRender, 'clients patch playerUsed before merchant re-render');

console.log('test-merchant-trade-refresh: ok');