/**
 * Deliberate host-transfer state machine — no PeerJS.
 * Old host always rejoins as client; only nextId claims; retries until ready;
 * failed transfer clears phantom same-code state.
 */
import './stub-location.mjs';
import assert from 'assert';
import {
  deliberateTransferRole,
  transferRetryDelays,
  runDeliberateTransferAttempts,
  isClaimIdBusyError,
  isJoinRetryableError,
  remapRosterForHostClaim,
  applyRosterRejoin,
  dedupeRosterByJoinSeq,
} from '../src/net/net.js';

function member(id, joinSeq, extras = {}) {
  return {
    id,
    name: extras.name || id,
    team: 1,
    index: joinSeq,
    joinSeq,
    ready: false,
    host: !!extras.host,
    level: extras.level || 1,
  };
}

function assertUnique(roster, label) {
  const seqs = roster.map((r) => r.joinSeq).filter((s) => s != null);
  assert.strictEqual(new Set(seqs).size, seqs.length, `${label}: dup joinSeq`);
  const ids = roster.map((r) => r.id);
  assert.strictEqual(new Set(ids).size, ids.length, `${label}: dup id`);
}

// --- role: only designated successor claims ---
{
  assert.strictEqual(
    deliberateTransferRole({ myId: 'B', myJoinSeq: 1, nextId: 'B', nextJoinSeq: 1 }),
    'claim',
  );
  assert.strictEqual(
    deliberateTransferRole({ myId: 'C', myJoinSeq: 2, nextId: 'B', nextJoinSeq: 1 }),
    'rejoin',
  );
  // Old host (was room-code peer) must rejoin — never claim during deliberate transfer.
  assert.strictEqual(
    deliberateTransferRole({
      myId: 'scorma-crawler-v1-ABC12',
      myJoinSeq: 0,
      nextId: 'B',
      nextJoinSeq: 1,
    }),
    'rejoin',
  );
  // Match by joinSeq if peer id already changed mid-flight.
  assert.strictEqual(
    deliberateTransferRole({ myId: 'new-B', myJoinSeq: 1, nextId: 'old-B', nextJoinSeq: 1 }),
    'claim',
  );
}

// --- retry delays cover a multi-second window ---
{
  const delays = transferRetryDelays({ windowMs: 10000, baseMs: 350, maxMs: 1200 });
  assert.ok(delays[0] === 0, 'first attempt immediate');
  assert.ok(delays.length >= 5, 'several retries');
  const totalWait = delays.reduce((a, b) => a + b, 0);
  assert.ok(totalWait >= 3000, 'backoff spans multiple seconds');
}

// Clean end-to-end: successor claims, old host + guest rejoin, no duplicates (3p)
{
  const roomId = 'scorma-crawler-v1-XYZ99';
  const oldHostId = roomId; // host peer id == room code peer
  let hostRoster = null;
  let ready = false;

  const claim = await runDeliberateTransferAttempts({
    role: deliberateTransferRole({
      myId: 'peer-B', myJoinSeq: 1, nextId: 'peer-B', nextJoinSeq: 1,
    }),
    sleepFn: async () => {},
    delays: [0, 5, 5],
    claimFn: async (attempt) => {
      if (attempt < 1) {
        const err = new Error('Room code still held by previous host.');
        assert.ok(isClaimIdBusyError(err));
        throw err;
      }
      hostRoster = remapRosterForHostClaim([
        member(oldHostId, 0, { name: 'Alice' }),
        member('peer-B', 1, { name: 'Bob' }),
        member('peer-C', 2, { name: 'Cara' }),
      ].map((r) => ({ ...r, host: false })), {
        newHostId: roomId,
        name: 'Bob',
        prevId: 'peer-B',
        joinSeq: 1,
        level: 4,
      });
      ready = true;
      return roomId;
    },
    joinFn: async () => { throw new Error('no'); },
  });
  assert.strictEqual(claim.becameHost, true);
  assert.strictEqual(hostRoster.length, 3);
  assertUnique(hostRoster, 'after claim');
  assert.strictEqual(hostRoster.filter((r) => r.host).length, 1);
  assert.strictEqual(hostRoster.find((r) => r.host).joinSeq, 1);

  // Old host rejoins — never claims.
  assert.strictEqual(
    deliberateTransferRole({
      myId: oldHostId, myJoinSeq: 0, nextId: 'peer-B', nextJoinSeq: 1,
    }),
    'rejoin',
  );
  const alice = await runDeliberateTransferAttempts({
    role: 'rejoin',
    sleepFn: async () => {},
    delays: [0, 5, 5, 5],
    claimFn: async () => { throw new Error('old host claimed — BUG'); },
    joinFn: async () => {
      if (!ready) {
        const err = new Error('No room with that code.');
        assert.ok(isJoinRetryableError(err));
        throw err;
      }
      const r = applyRosterRejoin(hostRoster, 'peer-A2', {
        prevId: oldHostId, joinSeq: 0, name: 'Alice', level: 2,
      });
      assert.ok(r.matched);
      hostRoster = r.roster;
      return roomId;
    },
  });
  assert.strictEqual(alice.becameHost, false);
  assert.strictEqual(hostRoster.length, 3);
  assertUnique(hostRoster, 'alice rejoin');
  assert.ok(hostRoster.some((r) => r.id === 'peer-A2' && r.joinSeq === 0 && !r.host));
  assert.ok(!hostRoster.some((r) => r.id === oldHostId && r.joinSeq === 0));

  // Guest Cara rejoins
  const cara = await runDeliberateTransferAttempts({
    role: 'rejoin',
    sleepFn: async () => {},
    delays: [0],
    claimFn: async () => { throw new Error('guest claimed — BUG'); },
    joinFn: async () => {
      const r = applyRosterRejoin(hostRoster, 'peer-C2', {
        prevId: 'peer-C', joinSeq: 2, name: 'Cara',
      });
      hostRoster = r.roster;
      return roomId;
    },
  });
  assert.strictEqual(cara.becameHost, false);
  assert.strictEqual(hostRoster.length, 3);
  assertUnique(hostRoster, 'full 3p');
  assert.strictEqual(hostRoster.filter((r) => r.host).length, 1);
}

// --- 4-player: promote D, A/B/C rejoin, no 5th / no dups ---
{
  const roomId = 'scorma-crawler-v1-FOUR';
  let hostRoster = remapRosterForHostClaim([
    member('A', 0), member('B', 1), member('C', 2), member('D-client', 3, { name: 'Dana' }),
  ].map((r) => ({ ...r, host: false })), {
    newHostId: roomId, name: 'Dana', prevId: 'D-client', joinSeq: 3,
  });
  assert.strictEqual(hostRoster.length, 4);

  for (const [prev, seq, next] of [['A', 0, 'A2'], ['B', 1, 'B2'], ['C', 2, 'C2']]) {
    assert.strictEqual(
      deliberateTransferRole({ myId: prev, myJoinSeq: seq, nextId: 'D-client', nextJoinSeq: 3 }),
      'rejoin',
    );
    const r = applyRosterRejoin(hostRoster, next, { prevId: prev, joinSeq: seq, name: prev });
    hostRoster = r.roster;
  }
  assert.strictEqual(hostRoster.length, 4);
  assertUnique(hostRoster, '4p');
  assert.ok(hostRoster.every((r) => r.joinSeq !== 3 || r.id === roomId));
  assert.strictEqual(dedupeRosterByJoinSeq(hostRoster, roomId).length, 4);
}

// --- exhausted retries reject (caller must leaveMultiplayer / clear phantom state) ---
{
  let attempts = 0;
  await assert.rejects(async () => {
    await runDeliberateTransferAttempts({
      role: 'rejoin',
      sleepFn: async () => {},
      delays: [0, 1, 1],
      claimFn: async () => { throw new Error('no'); },
      joinFn: async () => {
        attempts++;
        const err = new Error('No room with that code.');
        err.type = 'peer-unavailable';
        throw err;
      },
    });
  }, /No room/);
  assert.strictEqual(attempts, 3);
}

// --- non-retryable errors abort immediately ---
{
  let attempts = 0;
  await assert.rejects(async () => {
    await runDeliberateTransferAttempts({
      role: 'rejoin',
      sleepFn: async () => {},
      delays: [0, 1, 1],
      claimFn: async () => { throw new Error('no'); },
      joinFn: async () => {
        attempts++;
        throw new Error('Version mismatch: ask the host to refresh.');
      },
    });
  }, /Version mismatch/);
  assert.strictEqual(attempts, 1);
}

console.log('test-host-transfer-flow: ok');
