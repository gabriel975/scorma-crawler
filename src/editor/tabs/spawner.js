import { el, clear, btn, raidScene, fieldRow } from '../util.js';
import { ENEMIES, BOSSES } from '../../data/enemies.js';
import { ITEMS, makeItem } from '../../data/items.js';
import { TILE } from '../../config.js';

export function renderSpawnerTab(root) {
  clear(root);
  const s = raidScene();
  if (!s || !s.me) {
    root.appendChild(el('div', { class: 'ed-muted' }, 'Enter a solo raid to use the live spawner. Disabled in multiplayer lobbies until a raid runs.'));
    return;
  }
  if (!s.solo) {
    root.appendChild(el('div', { class: 'ed-muted' }, 'Spawner tools are solo-only (host authority / no desync).'));
    return;
  }

  s.editor = s.editor || {};
  const status = el('div', { class: 'ed-muted' }, `Raid @ ${Math.floor(s.me.x / TILE)},${Math.floor(s.me.y / TILE)} · enemies ${s.enemies.size}`);

  const enemySel = el('select', {},
    ...Object.keys(ENEMIES).map((k) => el('option', { value: k }, k)),
    ...Object.keys(BOSSES || {}).filter((k) => !ENEMIES[k]).map((k) => el('option', { value: k }, `boss:${k}`)),
  );
  const allItemIds = Object.keys(ITEMS).sort();
  const itemSel = el('select', {});
  const fillItemOptions = (q = '') => {
    const query = q.trim().toLowerCase();
    const prev = itemSel.value;
    clear(itemSel);
    const list = query
      ? allItemIds.filter((k) => k.toLowerCase().includes(query) || (ITEMS[k]?.name || '').toLowerCase().includes(query))
      : allItemIds;
    for (const k of list) itemSel.appendChild(el('option', { value: k }, `${k} (${ITEMS[k]?.name || k})`));
    if (list.includes(prev)) itemSel.value = prev;
  };
  fillItemOptions('');
  const itemSearch = el('input', {
    type: 'search',
    placeholder: `Search ${allItemIds.length} items…`,
    oninput: (e) => fillItemOptions(e.target.value),
    onkeydown: (e) => e.stopPropagation(),
  });
  const propSel = el('select', {}, ...'barrel,bones,mushroom,glowshroom,pillar,candles,scrap,root,pod,lamp_post,rail'.split(',').map((k) => el('option', { value: k }, k)));

  const cursor = () => {
    const p = s.input.activePointer;
    const w = p.positionToCamera(s.cameras.main);
    return { x: w.x, y: w.y, tx: Math.floor(w.x / TILE), ty: Math.floor(w.y / TILE) };
  };

  root.append(
    status,
    el('h3', {}, 'Cheats'),
    el('div', { class: 'ed-row' },
      btn(s.god ? 'God: ON' : 'God: OFF', (e) => { s.god = !s.god; e.target.textContent = s.god ? 'God: ON' : 'God: OFF'; }, 'primary'),
      btn('Noclip', () => {
        const b = s.me.sprite.body;
        const on = !s.editor.noclip;
        s.editor.noclip = on;
        b.checkCollision.none = on;
      }),
      btn('Reveal map', () => {
        if (s.explored) s.explored.fill(1);
        s.hud?.message?.('Map revealed', 'codex');
      }),
      btn(s.editor.pauseAi ? 'AI: paused' : 'Pause AI', (e) => {
        s.editor.pauseAi = !s.editor.pauseAi;
        if (s.editor.pauseAi) {
          for (const en of s.enemies.values()) en.sprite?.body?.setVelocity?.(0, 0);
        }
        e.target.textContent = s.editor.pauseAi ? 'AI: paused' : 'Pause AI';
      }),
    ),
    fieldRow('Time scale', (() => {
      const i = el('input', { type: 'range', min: '0.1', max: '3', step: '0.1', value: String(s.time.timeScale || 1) });
      i.addEventListener('input', () => { s.time.timeScale = Number(i.value); s.physics.world.timeScale = Number(i.value); });
      return i;
    })()),
    el('h3', {}, 'Spawn at cursor'),
    el('div', { class: 'ed-row' }, enemySel, btn('Spawn enemy', () => {
      const c = cursor();
      const type = enemySel.value;
      if (s.spawnEnemy) s.spawnEnemy(type, c.x, c.y);
      else s.addEnemy?.({ id: 'ed' + Date.now(), type, x: c.x, y: c.y });
    }, 'primary')),
    el('div', { class: 'ed-row' }, itemSearch),
    el('div', { class: 'ed-row' }, itemSel, btn('Drop item', () => {
      if (!itemSel.value) return;
      const item = makeItem(itemSel.value);
      s.spawnPickup?.({ x: s.me.x + (Math.random() - 0.5) * 16, y: s.me.y + (Math.random() - 0.5) * 16, item });
    })),
    el('div', { class: 'ed-row' },
      ...['ammo', 'main_small', 'main_big', 'breach', 'vault', 'weapon'].map((k) => btn(k, () => placeContainer(k))),
    ),
    el('div', { class: 'ed-row' }, propSel, btn('Place prop', () => {
      const c = cursor();
      const kind = propSel.value;
      const sprite = s.propGroup?.create(c.tx * TILE + 8, c.ty * TILE + 8, kind);
      if (sprite) { sprite.setDepth(c.y); sprite.refreshBody?.(); }
    })),
    el('h3', {}, 'Tools'),
    el('div', { class: 'ed-row' },
      btn('Teleport to cursor', () => {
        const c = cursor();
        s.debugWarp?.(c.tx, c.ty) || s.me.sprite.setPosition(c.x, c.y);
      }, 'primary'),
      btn('Delete nearest enemy', () => {
        let best = null;
        for (const e of s.enemies.values()) {
          if (e.dead) continue;
          const d = Math.hypot(e.x - s.me.x, e.y - s.me.y);
          if (!best || d < best.d) best = { e, d };
        }
        if (best) { best.e.hp = 0; best.e.die?.(); best.e.dead = true; best.e.sprite?.destroy?.(); s.enemies.delete(best.e.id); }
      }, 'danger'),
    ),
  );

  function placeContainer(kind) {
    const c = cursor();
    const id = 'edc' + Date.now();
    const wx = c.tx * TILE + 8;
    const wy = c.ty * TILE + 8;
    const tex = ({
      ammo: 'cont_ammo', main_small: 'cont_main_small', main_big: 'cont_main_big',
      breach: 'cont_breach', vault: 'cont_vault', weapon: 'cont_weapon',
    })[kind] || 'cont_main_big';
    const sprite = s.propGroup?.create(wx, wy, tex);
    if (sprite) { sprite.body?.setSize(14, 12)?.setOffset(1, 4); sprite.refreshBody?.(); }
    s.containers.set(id, { id, x: c.tx, y: c.ty, kind, wx, wy, sprite, opened: false });
  }
}
