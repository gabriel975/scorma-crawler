import { h, btn, overlayRoot, itemSlot } from './dom.js';
import { app } from '../app.js';
import { net as liveNet } from '../net/net.js';
import { formatRaidModsLabel, tierById } from '../data/raidModifiers.js';

// result: { outcome: 'extracted' | 'died', biome, kills, credits, xp, levelsGained, keptItems, lostItems, time, loreFound, multiplayer, tier?, mutators?, score?, rank?, rewardMul?, unlockedTierName?, newBestScore? }
export function showResult(r) {
  const root = overlayRoot('scanlines');
  const panel = h('div.panel.result');
  root.appendChild(panel);
  const win = r.outcome === 'extracted';
  const inParty = !!(r.multiplayer && liveNet?.connected);
  panel.appendChild(h('h1.headline', { cls: win ? 'win' : 'lose' }, win ? 'EXTRACTED' : 'LOST IN THE DARK'));
  panel.appendChild(h('div.center.muted.small', `${r.biome.name} · ${formatTime(r.time)}${r.extractType ? ' · via ' + r.extractType : ''}${r.cause ? ' · ' + r.cause : ''}`));
  const hasScore = typeof r.score === 'number';
  const rank = r.rank || 'D';
  const tierId = r.tier || 'standard';
  const muts = Array.isArray(r.mutators) ? r.mutators : [];
  if (hasScore || tierId !== 'standard' || muts.length) {
    const modRow = h('div.result-mods');
    if (hasScore) {
      modRow.appendChild(h(`span.result-rank.rank-${rank.toLowerCase()}`, rank));
      const scoreWrap = h('span.result-score', `Score ${r.score.toLocaleString()}`);
      if (r.newBestScore) scoreWrap.appendChild(h('span.result-best', 'NEW BEST!'));
      modRow.appendChild(scoreWrap);
    }
    if (tierId !== 'standard' || muts.length) {
      const reward = typeof r.rewardMul === 'number' && r.rewardMul > 1 ? r.rewardMul : tierById(tierId).reward;
      modRow.appendChild(h('span.result-mod-label', formatRaidModsLabel({ tier: tierId, mutators: muts, reward })));
    }
    panel.appendChild(modRow);
  }
  panel.appendChild(h('div.stats',
    h('div', h('b', r.kills), h('span', 'kills')),
    h('div', h('b', `${win ? '+' : ''}${r.credits}`), h('span', win ? 'credits kept' : 'credits lost')),
    h('div', h('b', `+${r.xp}`), h('span', 'xp')),
  ));
  if (r.deepDepth) {
    panel.appendChild(h('div.center.gold.small', `Deep Dive depth ${r.deepDepth}${r.deepHaul != null ? ` · Haul ~${r.deepHaul} credits` : ''}`));
  }
  if (r.unlockedTierName) {
    panel.appendChild(h('div.center.gold.result-unlock', `UNLOCKED ${r.unlockedTierName.toUpperCase()} TIER!`));
  }
  if (r.levelsGained > 0) panel.appendChild(h('div.center.gold', `LEVEL UP! +${r.levelsGained} attribute point${r.levelsGained > 1 ? 's' : ''} to spend.`));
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

  const actions = h('div.actions.mt', { style: { justifyContent: 'center', flexWrap: 'wrap', gap: '8px' } });
  if (inParty) {
    const readyBtn = btn('Ready for next raid', () => {
      liveNet.setReady(true);
      readyBtn.textContent = 'Ready ✓';
      readyBtn.disabled = true;
    }, 'primary');
    actions.appendChild(readyBtn);
    actions.appendChild(btn('Back to party', () => {
      app.returnToParty('lobby');
    }, 'big'));
    actions.appendChild(btn('Leave party', () => {
      app.leaveMultiplayer();
      app.stash('lobby');
    }, 'small danger'));
  } else {
    actions.appendChild(btn('Back to lobby', () => {
      app.leaveMultiplayer();
      app.stash('lobby');
    }, 'primary big'));
  }
  panel.appendChild(actions);
}

export function formatTime(s) {
  s = Math.max(0, Math.floor(s));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
