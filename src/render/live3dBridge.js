// Live bridge converting RaidScene runtime state into ThreeRaidRenderer snapshots.
// Kept pure & dependency-free so Node tests can verify snapshot conversion without WebGL.

/** Map an equipped weapon definition type to a low-poly 3D viewmodel kind. */
export function weaponViewmodelType(def) {
  if (!def) return 'melee';
  if (def.type === 'gun') return 'gun';
  if (def.type === 'magic') return 'magic';
  return 'melee';
}

/**
 * Convert live RaidScene collections into the snapshot shape consumed by
 * `ThreeRaidRenderer.syncEntities(snapshot, opts)`.
 */
export function buildLive3dSnapshot(scene) {
  if (!scene) {
    return { enemies: [], remotePlayers: [], pickups: [], doors: [], projectiles: [], lights: [], telegraphs: [] };
  }

  const enemies = [];
  for (const e of scene.enemies?.values?.() || []) {
    if (!e || e.dead) continue;
    enemies.push({
      id: e.id,
      type: e.type,
      x: e.x,
      y: e.y,
      isElite: !!e.isElite,
      isBoss: !!e.isBoss,
      coreExposed: !!e.coreExposed,
      hp: e.hp,
      maxHp: e.maxHp,
    });
  }

  const remotePlayers = [];
  for (const rp of scene.remote?.values?.() || []) {
    if (!rp || rp.dead || rp.extracted) continue;
    remotePlayers.push({
      id: rp.id,
      x: rp.x,
      y: rp.y,
      name: rp.name,
    });
  }

  const pickups = [];
  for (const pk of scene.pickups?.values?.() || []) {
    if (!pk || pk.taken) continue;
    pickups.push({
      id: pk.id,
      x: pk.x,
      y: pk.y,
      credits: pk.credits || 0,
      itemId: pk.item?.id || null,
    });
  }

  const doors = [];
  for (const [id, d] of scene.doors?.entries?.() || []) {
    if (!d || d.open) continue;
    doors.push({
      id,
      x: d.wx ?? ((d.tx ?? 0) * 16 + 8),
      y: d.wy ?? ((d.ty ?? 0) * 16 + 8),
      open: !!d.open,
    });
  }

  const projectiles = [];
  let pi = 0;
  for (const p of scene.projectiles || []) {
    if (!p || p.dead) continue;
    projectiles.push({
      id: p.netId ?? `p_${pi++}`,
      x: p.x,
      y: p.y,
      color: p.color,
    });
  }

  const lights = [];
  for (const l of scene.candleLights || []) {
    if (!l || l.dim) continue;
    lights.push({ x: l.x, y: l.y, color: 0xffb85c, intensity: 1.4, distance: 7, flicker: true });
  }
  const now = scene.time_ || 0;
  for (const l of scene.lights || []) {
    if (!l || l.until <= now || !(l.r > 0)) continue;
    lights.push({ x: l.x, y: l.y, color: l.color ?? 0xfff1c4, intensity: 1.6, distance: Math.max(4, l.r / 10) });
  }

  const telegraphs = [];
  if (scene.boss && !scene.boss.dead && Array.isArray(scene.boss.activeTelegraphs)) {
    for (const tg of scene.boss.activeTelegraphs) {
      telegraphs.push(tg);
    }
  }

  return { enemies, remotePlayers, pickups, doors, projectiles, lights, telegraphs };
}
