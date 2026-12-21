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
    return { enemies: [], remotePlayers: [], pickups: [], doors: [], props: [], projectiles: [], lights: [], telegraphs: [] };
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
      aim: rp.aim ?? 0,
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

  // Loot containers rendered as 3D chests (opened lids stay tilted open in 3D).
  const props = [];
  for (const c of scene.containers?.values?.() || []) {
    if (!c) continue;
    const cx = c.wx ?? ((c.x ?? 0) * 16 + 8);
    const cy = c.wy ?? ((c.y ?? 0) * 16 + 8);
    props.push({
      id: `cont_${c.id}`,
      x: cx,
      y: cy,
      kind: c.kind || 'container',
      opened: !!c.opened,
      color: c.kind === 'vault' || c.kind === 'armory' || c.kind === 'arcane' ? 0xc9a227 : 0x9e9e9e,
      scale: c.kind === 'vault' ? 1.15 : 1,
    });
  }
  for (const e of scene.extractPoints || []) {
    if (!e || e.used) continue;
    props.push({
      id: `extract_${e.id}`,
      x: e.x,
      y: e.y,
      kind: 'extract',
      color: e.active ? 0x58c45e : 0x4aa3ff,
      scale: 1.4,
      elevation: 0.2,
    });
  }

  const doors = [];
  const lvl = scene.level;
  const solidAt = (tx, ty) => {
    if (!lvl?.grid || tx < 0 || ty < 0 || tx >= lvl.w || ty >= lvl.h) return false;
    return lvl.grid[ty * lvl.w + tx] === 1;
  };
  for (const [id, d] of scene.doors?.entries?.() || []) {
    if (!d) continue;
    const dx = d.wx ?? ((d.tx ?? 0) * 16 + 8);
    const dy = d.wy ?? ((d.ty ?? 0) * 16 + 8);
    const tx = d.tx ?? Math.floor(dx / 16);
    const ty = d.ty ?? Math.floor(dy / 16);
    // Rotate 90deg when walls are to the north/south (corridor runs east/west).
    const rotated = (solidAt(tx, ty - 1) || solidAt(tx, ty + 1)) && !(solidAt(tx - 1, ty) || solidAt(tx + 1, ty));
    doors.push({
      id,
      x: dx,
      y: dy,
      open: !!d.open,
      rotated,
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
      color: p.color ?? p.tint ?? 0xffe066,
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
  if (Array.isArray(scene._activeTelegraphs)) {
    for (const tg of scene._activeTelegraphs) {
      if (tg && (tg.until == null || tg.until > now)) {
        telegraphs.push(tg);
      }
    }
  }

  const obstacles = [];
  if (Array.isArray(scene.level?.props)) {
    let oi = 0;
    for (const p of scene.level.props) {
      if (!p || (p.kind !== 'barrel' && p.kind !== 'pillar' && p.kind !== 'lamp_post')) continue;
      obstacles.push({
        id: `obs_${p.kind}_${oi++}`,
        kind: p.kind,
        x: p.wx ?? ((p.x ?? 0) * 16 + 8),
        y: p.wy ?? ((p.y ?? 0) * 16 + 8),
      });
    }
  }

  return { enemies, remotePlayers, pickups, doors, props, obstacles, projectiles, lights, telegraphs };
}
