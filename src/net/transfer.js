// @ts-check
/**
 * Pure helpers for deliberate host transfer (no PeerJS).
 * Ensures only the designated successor claims the room-code peer id;
 * everyone else (including the old host) rejoins as a client.
 */

export const TRANSFER_RETRY_WINDOW_MS = 10000;
export const TRANSFER_RETRY_BASE_MS = 350;
export const TRANSFER_RETRY_MAX_MS = 1200;
export const TRANSFER_HANDOFF_FLUSH_MS = 150;
export const TRANSFER_PEER_FREE_MS = 250;

/**
 * Who should claim the shared room peer vs rejoin as client.
 * @param {{ myId?: any, myJoinSeq?: any, nextId?: any, nextJoinSeq?: any }} [opts]
 */
export function deliberateTransferRole({
  myId,
  myJoinSeq = null,
  nextId = null,
  nextJoinSeq = null,
} = {}) {
  if (nextId != null && myId != null && myId === nextId) return 'claim';
  if (nextJoinSeq != null && myJoinSeq != null && myJoinSeq === nextJoinSeq) return 'claim';
  return 'rejoin';
}

/** Backoff delays covering roughly `windowMs` total wait. */
export function transferRetryDelays({
  windowMs = TRANSFER_RETRY_WINDOW_MS,
  baseMs = TRANSFER_RETRY_BASE_MS,
  maxMs = TRANSFER_RETRY_MAX_MS,
} = {}) {
  const delays = [];
  let waited = 0;
  let step = baseMs;
  // First attempt is immediate (delay 0); subsequent waits until window exhausted.
  delays.push(0);
  while (waited + step < windowMs) {
    delays.push(step);
    waited += step;
    step = Math.min(maxMs, Math.round(step * 1.45));
  }
  return delays;
}

export function isClaimIdBusyError(err) {
  const msg = String(err?.message || err || '');
  const type = err?.type || err?.name;
  return type === 'unavailable-id'
    || /still held by previous host/i.test(msg)
    || /unavailable-id/i.test(msg)
    || /could not claim room code/i.test(msg);
}

export function isJoinRetryableError(err) {
  const msg = String(err?.message || err || '');
  const type = err?.type || err?.name;
  return type === 'peer-unavailable'
    || /no room with that code/i.test(msg)
    || /timed out/i.test(msg)
    || /connection timed out/i.test(msg)
    || isClaimIdBusyError(err);
}

/**
 * Simulate the deliberate-transfer state machine without PeerJS.
 * `claimFn` / `joinFn` should throw retryable errors until ready.
 * @param {{
 *   role?: 'claim' | 'rejoin',
 *   claimFn?: (attempt: number) => Promise<any>,
 *   joinFn?: (attempt: number) => Promise<any>,
 *   sleepFn?: (ms: number) => Promise<any>,
 *   delays?: number[],
 * }} [opts]
 */
export async function runDeliberateTransferAttempts({
  role,
  claimFn,
  joinFn,
  sleepFn = (ms) => new Promise((r) => setTimeout(r, ms)),
  delays = transferRetryDelays(),
} = {}) {
  if (role !== 'claim' && role !== 'rejoin') {
    throw new Error(`Invalid transfer role: ${role}`);
  }
  let lastErr = null;
  for (let i = 0; i < delays.length; i++) {
    if (delays[i] > 0) await sleepFn(delays[i]);
    try {
      if (role === 'claim') {
        const code = await claimFn(i);
        return { becameHost: true, code, attempts: i + 1 };
      }
      const code = await joinFn(i);
      return { becameHost: false, code, attempts: i + 1 };
    } catch (err) {
      lastErr = err;
      const retryable = role === 'claim' ? isClaimIdBusyError(err) : isJoinRetryableError(err);
      if (!retryable) throw err;
    }
  }
  throw lastErr || new Error(role === 'claim'
    ? 'Could not claim room code as host.'
    : 'Could not rejoin the party after host transfer.');
}
