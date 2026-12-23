// @ts-check
// Lightweight host-side ad-hoc squad coordination (runs at ~4.5 Hz).
// Groups nearby alerted non-boss enemies into squads, assigns frontline / flank / support roles,
// and issues a 1-shot cross-type squad callout to nearby idle enemies.

const SQUAD_TICK_SEC = 0.22; // ~4.5 Hz
const SQUAD_RADIUS = 120;
const SQUAD_RADIUS_SQ = SQUAD_RADIUS * SQUAD_RADIUS;
const CALLOUT_RADIUS = 150;
const CALLOUT_RADIUS_SQ = CALLOUT_RADIUS * CALLOUT_RADIUS;

export class SquadCoordinator {
  constructor() {
    this.accum = 0;
  }

  reset() {
    this.accum = 0;
  }

  update(dt, scene) {
    if (!scene || scene.isAuthority === false) return;
    this.accum += dt;
    if (this.accum < SQUAD_TICK_SEC) return;
    this.accum = 0;

    const raw = scene.enemies;
    if (!raw) return;
    const all = raw instanceof Map ? Array.from(raw.values()) : Array.isArray(raw) ? raw : [];
    if (!all.length) return;

    // 1. 1-shot cross-type squad callout: alerted member calls nearby idle enemies within 150px.
    for (let i = 0; i < all.length; i++) {
      const e = all[i];
      if (e.dead || e.isBoss || e.def?.dummy) continue;
      const isAlerted = (e.state === 'chase' || e.state === 'attack') && e.target && !e.target.dead;
      if (!isAlerted) {
        e.squadRole = null;
        continue;
      }
      if (!e.squadAlerted) {
        e.squadAlerted = true;
        for (let j = 0; j < all.length; j++) {
          if (i === j) continue;
          const o = all[j];
          if (o.dead || o.isBoss || o.def?.dummy || o.target) continue;
          if (o.state !== 'idle' && o.state !== 'investigate') continue;
          const dx = o.x - e.x;
          const dy = o.y - e.y;
          if (dx * dx + dy * dy <= CALLOUT_RADIUS_SQ) {
            o.squadAlerted = true;
            o.alertTo?.(e.target);
          }
        }
      }
    }

    // 2. Collect alive alerted/chasing non-boss, non-turret, non-dummy enemies.
    const active = [];
    for (let i = 0; i < all.length; i++) {
      const e = all[i];
      if (e.dead || e.isBoss || e.def?.dummy || e.def?.atk === 'turret') continue;
      if ((e.state === 'chase' || e.state === 'attack') && e.target && !e.target.dead) {
        active.push(e);
      }
    }
    if (!active.length) return;

    // 3. Group into lightweight ad-hoc squads within 120px via BFS clustering.
    const visited = new Uint8Array(active.length);
    for (let i = 0; i < active.length; i++) {
      if (visited[i]) continue;
      const squad = [];
      const queue = [i];
      visited[i] = 1;
      while (queue.length) {
        const idx = queue.pop();
        const cur = active[idx];
        squad.push(cur);
        for (let j = 0; j < active.length; j++) {
          if (visited[j]) continue;
          const o = active[j];
          const dx = o.x - cur.x;
          const dy = o.y - cur.y;
          if (dx * dx + dy * dy <= SQUAD_RADIUS_SQ) {
            visited[j] = 1;
            queue.push(j);
          }
        }
      }

      // 4. Assign roles within each squad:
      //    - ranged / cover units -> 'support'
      //    - up to 2 closest melee -> 'frontline'
      //    - additional melee -> alternating 'flank_l' / 'flank_r'
      const melee = [];
      for (let k = 0; k < squad.length; k++) {
        const m = squad[k];
        if (m.def?.cover || m.def?.atk === 'ranged') {
          m.squadRole = 'support';
        } else {
          melee.push(m);
        }
      }

      if (melee.length > 1) {
        melee.sort((a, b) => {
          const da = a.target ? (a.x - a.target.x) ** 2 + (a.y - a.target.y) ** 2 : Infinity;
          const db = b.target ? (b.x - b.target.x) ** 2 + (b.y - b.target.y) ** 2 : Infinity;
          return da - db;
        });
      }

      for (let k = 0; k < melee.length; k++) {
        if (k < 2) melee[k].squadRole = 'frontline';
        else melee[k].squadRole = (k % 2 === 0) ? 'flank_l' : 'flank_r';
      }
    }
  }
}

export function updateSquads(dt, scene) {
  if (!scene) return;
  if (!scene._squadCoordinator) scene._squadCoordinator = new SquadCoordinator();
  scene._squadCoordinator.update(dt, scene);
}

export function getSquadRole(enemy) {
  return enemy?.squadRole || null;
}
