// @ts-check
/**
 * Pure roster helpers for host migration / transfer.
 * Deduplicate by stable joinSeq so the new host peer never appears twice
 * (old client id + new room-code peer id).
 */

/** Collapse duplicate joinSeq rows; prefer preferId, then host flag. */
export function dedupeRosterByJoinSeq(roster, preferId = null) {
  const bySeq = new Map();
  const noSeq = [];
  for (const raw of roster || []) {
    const r = { ...raw };
    if (r.joinSeq == null) {
      noSeq.push(r);
      continue;
    }
    const prev = bySeq.get(r.joinSeq);
    if (!prev) {
      bySeq.set(r.joinSeq, r);
      continue;
    }
    let keep = prev;
    if (preferId && r.id === preferId) keep = r;
    else if (preferId && prev.id === preferId) keep = prev;
    else if (r.host && !prev.host) keep = r;
    else if (prev.host && !r.host) keep = prev;
    bySeq.set(r.joinSeq, { ...keep });
  }
  const out = [...bySeq.values(), ...noSeq];
  const seenId = new Set();
  return out.filter((r) => {
    if (seenId.has(r.id)) return false;
    seenId.add(r.id);
    return true;
  });
}

/**
 * Remap roster when a member claims the shared room-code host peer id.
 * Must use prevId/joinSeq from BEFORE myId is overwritten with the new peer id.
 * @param {any[]} rosterSeed
 * @param {{ newHostId?: any, name?: any, prevId?: any, joinSeq?: any, level?: number }} [opts]
 */
export function remapRosterForHostClaim(rosterSeed, {
  newHostId,
  name,
  prevId = null,
  joinSeq = null,
  level = 1,
} = {}) {
  const seed = (rosterSeed || []).map((r) => ({ ...r }));
  let target =
    seed.find((r) => r.host)
    || (prevId != null ? seed.find((r) => r.id === prevId) : null)
    || (joinSeq != null ? seed.find((r) => r.joinSeq === joinSeq) : null);

  const cleanName = String(name || target?.name || 'Crawler').trim().slice(0, 14) || 'Crawler';
  const lv = Math.max(1, level | 0 || target?.level || 1);

  if (target) {
    target.id = newHostId;
    target.host = true;
    target.name = cleanName;
    target.level = lv;
    if (joinSeq != null && target.joinSeq == null) target.joinSeq = joinSeq;
  } else {
    seed.unshift({
      id: newHostId,
      name: cleanName,
      team: 1,
      index: 0,
      joinSeq: joinSeq ?? 0,
      ready: false,
      host: true,
      level: lv,
    });
    target = seed[0];
  }

  for (const r of seed) {
    if (r !== target && r.id === newHostId) {
      // Old host used the shared room-code peer id. Park their row under a
      // temporary id so joinSeq identity survives until they rejoin as a client.
      r.id = `pending:${r.joinSeq ?? 'member'}`;
      r.host = false;
    }
    if (r.id !== newHostId) r.host = false;
    if (r.level == null) r.level = 1;
  }

  // Drop any leftover row that still has the old client peer id for this member.
  const cleaned = seed.filter((r) => !(prevId != null && r.id === prevId && r.id !== newHostId));
  return dedupeRosterByJoinSeq(cleaned, newHostId);
}

/** Apply a guest rejoin hello onto an existing roster slot (by id / prevId / joinSeq). */
export function applyRosterRejoin(roster, fromId, msg = {}) {
  const seed = (roster || []).map((r) => ({ ...r }));
  // Prefer joinSeq over prevId: after a deliberate transfer the new host reuses the
  // room-code peer id, so prevId === old host peer id would otherwise match the host.
  let existing =
    seed.find((r) => r.id === fromId)
    || (msg.joinSeq != null ? seed.find((r) => r.joinSeq === msg.joinSeq) : null)
    || (msg.prevId
      ? seed.find((r) => r.id === msg.prevId && (msg.joinSeq == null || r.joinSeq === msg.joinSeq))
      : null);

  if (!existing) return { roster: seed, matched: false };

  existing.id = fromId;
  existing.name = String(msg.name || existing.name || 'Crawler').trim().slice(0, 14) || 'Crawler';
  existing.level = Math.max(1, (msg.level | 0) || existing.level || 1);
  existing.host = false;
  if (msg.joinSeq != null && existing.joinSeq == null) existing.joinSeq = msg.joinSeq;

  // Remove stale rows for the same joinSeq / prevId under a different peer id.
  // Never drop the current host when they reused the old room-code peer id as prevId.
  const out = seed.filter((r) => {
    if (r === existing) return true;
    if (msg.joinSeq != null && r.joinSeq === msg.joinSeq && r.id !== fromId) return false;
    if (msg.prevId && r.id === msg.prevId) {
      if (msg.joinSeq != null && r.joinSeq !== msg.joinSeq) return true;
      if (r.host) return true;
      return false;
    }
    return true;
  });

  return { roster: dedupeRosterByJoinSeq(out), matched: true };
}
