import { h, btn, overlayRoot, credits, itemSlot } from './dom.js';
import { app } from '../app.js';
import { CREDIT } from '../config.js';

// result: { outcome: 'extracted' | 'died', biome, kills, credits, xp, levelsGained, keptItems, lostItems, time, loreFound, codexNew, multiplayer }
export function showResult(r) {
  const root = overlayRoot('scanlines');
  const panel = h('div.panel.result');
  root.appendChild(panel);
  const win = r.outcome === 'extracted';
  panel.appendChild(h('h1.headline', { cls: win ? 'win' : 'lose' }, win ? 'EXTRACTED' : 'LOST IN THE DARK'));
  panel.appendChild(h('div.center.muted.small', `${r.biome.name} · ${formatTime(r.time)}${r.extractType ? ' · via ' + r.extractType : ''}${r.cause ? ' · ' + r.cause : ''}`));
  panel.appendChild(h('div.stats',
    h('div', h('b', r.kills), h('span', 'kills')),
    h('div', h('b', `${win ? '+' : ''}${CREDIT}${r.credits}`), h('span', win ? 'credits kept' : 'credits lost')),
    h('div', h('b', `+${r.xp}`), h('span', 'xp')),
  ));
  if (r.levelsGained > 0) panel.appendChild(h('div.center.gold', `LEVEL UP! +${r.levelsGained} attribute point${r.levelsGained > 1 ? 's' : ''} to spend.`));
  if (r.codexNew?.length) panel.appendChild(h('div.center.green.small', `Codex: ${r.codexNew.join(', ')}`));
  if (r.loreFound) panel.appendChild(h('div.center.small', { style: { color: '#c9a26a' } }, `${r.loreFound} journal page${r.loreFound > 1 ? 's' : ''} added to the Field Journal.`));
  if (win) {
    panel.appendChild(h('h3.mt', `Brought home (${r.keptItems.length})`));
    const g = h('div.grid');
    for (const it of r.keptItems) g.appendChild(itemSlot(it));
    if (!r.keptItems.length) g.appendChild(h('div.muted.small', 'Nothing but your life.'));
    panel.appendChild(g);
  } else {
    panel.appendChild(h('h3.mt', `Lost (${r.lostItems.length})`));
    const g = h('div.grid');
    for (const it of r.lostItems.slice(0, 24)) g.appendChild(itemSlot(it));
    if (!r.lostItems.length) g.appendChild(h('div.muted.small', 'Nothing. Travelling light has its upsides.'));
    panel.appendChild(g);
    if (r.keptItems.length) {
      panel.appendChild(h('h3.mt', 'Safe pocket kept'));
      const k = h('div.grid');
      for (const it of r.keptItems) k.appendChild(itemSlot(it));
      panel.appendChild(k);
    }
  }
  panel.appendChild(h('div.actions.mt', { style: { justifyContent: 'center' } },
    btn('Back to the stash', () => { app.leaveMultiplayer(); app.stash(r.levelsGained > 0 ? 'attributes' : 'loadout'); }, 'primary big'),
  ));
}

export function formatTime(s) {
  s = Math.max(0, Math.floor(s));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
