/**
 * Host transfer / claimHost roster remapping — no PeerJS.
 * Ensures the promoted member is not duplicated (old client id + room-code id).
 */
import './stub-location.mjs';
import assert from 'assert';
import {
  remapRosterForHostClaim,
  applyRosterRejoin,
  dedupeRosterByJoinSeq,
} from '../src/net/roster.js';

function member(id, joinSeq, extras = {}) {
  return {
    id, name: extras.name || id, team: 1, index: joinSeq, joinSeq,
    ready: false, host: !!extras.host, level: extras.level || 1,
  };
}

function assertUniqueJoinSeqs(roster, label) {
  const seqs = roster.map((r) => r.joinSeq).filter((s) => s != null);
  assert.strictEqual(new Set(seqs).size, seqs.length, `${label}: duplicate joinSeq`);
  const ids = roster.map((r) => r.id);
  assert.strictEqual(new Set(ids).size, ids.length, `${label}: duplicate peer id`);
}

// --- 3-player deliberate transfer: B claims room code ---
{
  const oldHost = 'peer-A-host';
  const bClient = 'peer-B-client';
  const cClient = 'peer-C-client';
  const roomPeer = 'scorma-crawler-v1-ABC12'; // new host peer id (= room code peer)

  // After transferHost broadcast: B marked host, still on client peer id.
  // beginHostClaimRace clears host flags before claimHost.
  const seed = [
    member(oldHost, 0, { name: 'Alice' }),
    member(bClient, 1, { name: 'Bob' }),
    member(cClient, 2, { name: 'Cara' }),
  ].map((r) => ({ ...r, host: false }));

  const after = remapRosterForHostClaim(seed, {
    newHostId: roomPeer,
    name: 'Bob',
    prevId: bClient,
    joinSeq: 1,
    level: 7,
  });

  assert.strictEqual(after.length, 3, '3-player claim keeps 3 members');
  assertUniqueJoinSeqs(after, '3p claim');
  const bob = after.find((r) => r.joinSeq === 1);
  assert.ok(bob, 'Bob present');
  assert.strictEqual(bob.id, roomPeer, 'Bob remapped to room-code peer');
  assert.strictEqual(bob.host, true);
  assert.strictEqual(bob.level, 7);
  assert.ok(!after.some((r) => r.id === bClient), 'old Bob client id removed');
  assert.strictEqual(after.filter((r) => r.host).length, 1, 'exactly one host');

  // Old host Alice rejoins with a new peer id.
  const aliceRejoin = applyRosterRejoin(after, 'peer-A-rejoin', {
    prevId: oldHost, joinSeq: 0, name: 'Alice', level: 3,
  });
  assert.ok(aliceRejoin.matched);
  assert.strictEqual(aliceRejoin.roster.length, 3, 'Alice rejoin does not grow roster');
  assertUniqueJoinSeqs(aliceRejoin.roster, '3p alice rejoin');
  assert.ok(!aliceRejoin.roster.some((r) => r.id === oldHost));
  assert.ok(aliceRejoin.roster.some((r) => r.id === 'peer-A-rejoin' && r.joinSeq === 0));

  // Cara rejoins
  const caraRejoin = applyRosterRejoin(aliceRejoin.roster, 'peer-C-rejoin', {
    prevId: cClient, joinSeq: 2, name: 'Cara',
  });
  assert.strictEqual(caraRejoin.roster.length, 3);
  assertUniqueJoinSeqs(caraRejoin.roster, '3p full rejoin');
}

// --- 4-player transfer: promote D, ensure no 5th slot / no cap false positive ---
{
  const seed = [
    member('A', 0, { name: 'A' }),
    member('B', 1, { name: 'B' }),
    member('C', 2, { name: 'C' }),
    member('D-client', 3, { name: 'Dana' }),
  ].map((r) => ({ ...r, host: false }));

  const roomPeer = 'scorma-crawler-v1-ROOM4';
  const after = remapRosterForHostClaim(seed, {
    newHostId: roomPeer,
    name: 'Dana',
    prevId: 'D-client',
    joinSeq: 3,
    level: 12,
  });

  assert.strictEqual(after.length, 4, '4-player claim keeps 4 members');
  assertUniqueJoinSeqs(after, '4p claim');
  assert.ok(!after.some((r) => r.id === 'D-client'));
  assert.strictEqual(after.find((r) => r.joinSeq === 3).id, roomPeer);
  assert.ok(after.length < 5, 'never exceeds 4 after claim');

  // Simulate buggy seed that already has both old client + host-flagged room peer
  const dirty = [
    ...seed,
    member(roomPeer, 3, { name: 'Dana', host: true }),
  ];
  const cleaned = remapRosterForHostClaim(dirty, {
    newHostId: roomPeer,
    name: 'Dana',
    prevId: 'D-client',
    joinSeq: 3,
  });
  assert.strictEqual(cleaned.length, 4, 'dirty 4p seed dedupes to 4');
  assertUniqueJoinSeqs(cleaned, '4p dirty');
}

// --- dedupeRosterByJoinSeq prefers preferId ---
{
  const dup = [
    member('old', 1, { name: 'Bob' }),
    member('new', 1, { name: 'Bob', host: true }),
    member('C', 2, { name: 'C' }),
  ];
  const out = dedupeRosterByJoinSeq(dup, 'new');
  assert.strictEqual(out.length, 2);
  assert.strictEqual(out.find((r) => r.joinSeq === 1).id, 'new');
}

// --- old host peer id === room code: claim must park Alice, rejoin by joinSeq ---
{
  const roomPeer = 'scorma-crawler-v1-SAME';
  const seed = [
    member(roomPeer, 0, { name: 'Alice' }), // old host held room-code peer
    member('B-client', 1, { name: 'Bob' }),
  ].map((r) => ({ ...r, host: false }));

  const after = remapRosterForHostClaim(seed, {
    newHostId: roomPeer,
    name: 'Bob',
    prevId: 'B-client',
    joinSeq: 1,
  });
  assert.strictEqual(after.length, 2, 'old host row preserved when ids collide');
  assertUniqueJoinSeqs(after, 'same-id claim');
  assert.strictEqual(after.find((r) => r.joinSeq === 1).id, roomPeer);
  assert.ok(after.find((r) => r.joinSeq === 0).id.startsWith('pending:'));

  const alice = applyRosterRejoin(after, 'A-rejoin', {
    prevId: roomPeer, joinSeq: 0, name: 'Alice',
  });
  assert.ok(alice.matched);
  assert.strictEqual(alice.roster.length, 2);
  assertUniqueJoinSeqs(alice.roster, 'same-id alice rejoin');
  assert.ok(alice.roster.some((r) => r.id === roomPeer && r.host));
  assert.ok(alice.roster.some((r) => r.id === 'A-rejoin' && r.joinSeq === 0 && !r.host));
}

console.log('test-host-transfer-roster: ok');
