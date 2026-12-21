import { h, btn, clear, overlayRoot, toast } from './dom.js';
import { save } from '../systems/save.js';
import { sfx } from '../systems/sfx.js';
import { app } from '../app.js';
import { createNet, clearNet } from '../net/net.js';
import { BIOME_LIST, BIOMES, resolveDeployMapId } from '../data/biomes.js';
import { randomSeed } from '../systems/rng.js';
import { getGenOverrides, getPresetRoomList } from '../editor/store.js';
import {
  TIERS, MUTATORS, tierById, isTierUnlocked, clampTierForBiome,
  normalizeRaidSetup, resolveRaidMods, baseBossChance, bossChanceWithTier,
  formatRaidModsLabel,
} from '../data/raidModifiers.js';

export const TEAM_COLORS = ['#ffd35a', '#4aa3ff', '#e03b3b', '#58c45e'];

function persistLobbyMap(id) {
  const next = resolveDeployMapId(id);
  if (save.data.selectedMap !== next) {
    save.data.selectedMap = next;
    save.commit();
  }
  return next;
}

export function showLobby(mode, code = '') {
  const root = overlayRoot('scanlines');
  const panel = h('div.panel.lobby');
  root.appendChild(panel);
  const net = createNet();
  let biome = resolveDeployMapId(save.data.selectedMap);
  let raidTier = clampTierForBiome(save.data.raidTiers, biome, 'standard');
  let raidMutators = [];
  let status = mode === 'host' ? 'Creating room...' : `Joining ${code.toUpperCase()}...`;
  let started = false;

  const syncTierForBiome = () => {
    if (biome === 'training') {
      raidTier = 'standard';
      raidMutators = [];
      return;
    }
    raidTier = clampTierForBiome(save.data.raidTiers, biome, raidTier);
    const maxM = tierById(raidTier).mutatorsMax;
    raidMutators = raidMutators.slice(0, maxM);
  };

  const broadcastRaidOpts = () => {
    if (net.isHost) net.broadcast({ t: 'raidOpts', tier: raidTier, mutators: raidMutators });
  };

  const render = () => {
    clear(panel);
    panel.appendChild(h('h2', mode === 'host' ? 'Hosting a raid' : 'Joining a raid'));
    if (!net.connected) {
      panel.appendChild(h('div.muted', status));
      panel.appendChild(h('div.actions', btn('Back', () => leave())));
      return;
    }
    panel.appendChild(h('div.row',
      h('div', h('div.small.muted', 'ROOM CODE'), h('div.code', net.code)),
      h('div.grow.small.muted', { style: { paddingLeft: '14px' } }, 'Share this code. Friends join from the Deploy tab. Everyone brings their own loadout from their own stash.'),
    ));
    const me = net.me();
    const cards = h('div.players');
    for (let i = 0; i < 4; i++) {
      const p = net.roster[i];
      if (!p) { cards.appendChild(h('div.pcard.empty', h('div.pn', 'Open slot'))); continue; }
      const card = h('div.pcard', { style: { borderTop: `3px solid ${TEAM_COLORS[p.team - 1]}` } },
        h('div.pn', p.name, p.host ? h('span.tiny.muted', ' (host)') : ''),
        h('div.tiny', p.host || p.ready ? h('span.green', 'READY') : h('span.muted', 'not ready')));
      cards.appendChild(card);
    }
    panel.appendChild(cards);
    // Team selection removed from raid lobby — teams exist only in Training Ground (Deploy party).

    panel.appendChild(h('h3.mt', 'Biome'));
    const bs = h('div.biomes');
    for (const b of BIOME_LIST) {
      bs.appendChild(h('div.biome', { cls: biome === b.id ? 'active' : '', onClick: () => {
        if (!net.isHost) return;
        biome = persistLobbyMap(b.id);
        syncTierForBiome();
        net.broadcast({ t: 'biome', biome });
        broadcastRaidOpts();
        render();
      } },
        h('div.bn', b.name), h('div.bd', `${b.diffName} · ${b.blurb}`)));
    }
    panel.appendChild(bs);

    if (biome !== 'training') {
      const previewMods = resolveRaidMods({ tier: raidTier, mutators: raidMutators, seed: 1, training: false });
      panel.appendChild(h('h3.mt', 'Difficulty & Modifiers'));
      if (net.isHost) {
        const tg = h('div.tier-grid');
        for (const t of TIERS) {
          const unlocked = isTierUnlocked(save.data.raidTiers, biome, t.id);
          const best = save.data.bestScores?.[`${biome}:${t.id}`];
          tg.appendChild(h('div.tier-card', {
            cls: [raidTier === t.id ? 'active' : '', !unlocked ? 'locked' : ''].filter(Boolean).join(' '),
            onClick: () => {
              if (!unlocked) { toast(`Clear the previous tier on ${BIOMES[biome]?.name || biome} to unlock ${t.name}`); return; }
              raidTier = t.id;
              raidMutators = raidMutators.slice(0, t.mutatorsMax);
              sfx.play('ui');
              broadcastRaidOpts();
              render();
            },
          },
            h('div.tier-name', t.name, h('span.tiny.muted', ` · ${t.reward}×`)),
            h('div.tiny.muted', unlocked ? t.desc : 'Clear previous tier to unlock'),
            best ? h('div.tiny.gold', `Best: ${best.toLocaleString()}`) : null));
        }
        panel.appendChild(tg);
        const curTier = tierById(raidTier);
        if (curTier.mutatorsMax > 0) {
          const mg = h('div.mutator-grid.mt');
          for (const m of MUTATORS) {
            const on = raidMutators.includes(m.id);
            const full = !on && raidMutators.length >= curTier.mutatorsMax;
            mg.appendChild(h('button.mutator-chip', {
              type: 'button',
              cls: [on ? 'active' : '', full ? 'disabled' : ''].filter(Boolean).join(' '),
              title: m.desc,
              onClick: () => {
                if (on) raidMutators = raidMutators.filter((id) => id !== m.id);
                else if (raidMutators.length < curTier.mutatorsMax) raidMutators = [...raidMutators, m.id];
                else { toast(`Max ${curTier.mutatorsMax} mutators`); return; }
                sfx.play('ui');
                broadcastRaidOpts();
                render();
              },
            }, h('span', `${m.name} +${Math.round(m.bonus * 100)}%`)));
          }
          panel.appendChild(mg);
          panel.appendChild(h('div.tiny.muted.mt', `${formatRaidModsLabel(previewMods)} · up to ${curTier.mutatorsMax} mutators${curTier.forcedMutators ? ' (1 random forced if none picked)' : ''}`));
        }
      } else {
        panel.appendChild(h('div.small.muted', `Host selected: ${formatRaidModsLabel(previewMods)}`));
      }
    }

    const actions = h('div.actions.mt');
    actions.appendChild(btn(me?.ready ? 'Not ready' : 'Ready', () => {
      net.setReady(!me?.ready);
      render();
    }, me?.ready ? '' : 'primary'));
    if (net.isHost) {
      actions.appendChild(btn(`Start raid (${net.roster.length} crawler${net.roster.length > 1 ? 's' : ''})`, () => {
        if (!net.allReady?.()) { toast('Everyone must ready up before deploying'); return; }
        startRaid();
      }, 'primary big'));
    }
    actions.appendChild(btn('Leave', () => leave()));
    panel.appendChild(actions);
  };

  const leave = () => {
    clearNet();
    app.stash('lobby');
  };

  const startRaid = () => {
    if (started) return;
    if (!net.allReady?.()) {
      toast('Everyone must ready up before deploying');
      return;
    }
    started = true;
    net.locked = true;
    net.resetReadyFlags?.();
    biome = persistLobbyMap(biome);
    const seed = randomSeed();
    const training = biome === 'training';
    const setup = normalizeRaidSetup({ tier: raidTier, mutators: raidMutators, seed, training });
    const mods = resolveRaidMods(setup);
    const hasBoss = training ? false : Math.random() < bossChanceWithTier(baseBossChance(biome), mods);
    // Raids are co-op only — no team selection in this flow.
    const roster = net.roster.map((r) => ({
      id: r.id, name: r.name, team: 1, index: r.index, joinSeq: r.joinSeq,
    }));
    const genOverrides = getGenOverrides();
    const presetRooms = getPresetRoomList();
    net.broadcast({ t: 'start', seed, biome, hasBoss, tier: setup.tier, mutators: setup.mutators, roster, genOverrides, presetRooms });
    app.startRaid({ biome: BIOMES[biome], seed, hasBoss, tier: setup.tier, mutators: setup.mutators, net, roster, myId: net.myId, genOverrides, presetRooms, training });
  };

  net.on('roster', () => {
    if (net.isHost) broadcastRaidOpts();
    if (!started) render();
  });
  net.on('biome', (m) => {
    biome = resolveDeployMapId(m.biome);
    if (net.isHost) {
      persistLobbyMap(biome);
      syncTierForBiome();
    }
    if (!started) render();
  });
  net.on('raidOpts', (m) => {
    if (net.isHost) return;
    raidTier = tierById(m?.tier).id;
    raidMutators = Array.isArray(m?.mutators) ? [...m.mutators] : [];
    if (!started) render();
  });
  net.on('left', (m) => { toast(`${m.name || 'A crawler'} left`); });
  net.on('start', (m) => {
    if (started || net.isHost) return;
    started = true;
    const biomeId = resolveDeployMapId(m.biome);
    const training = biomeId === 'training';
    app.startRaid({
      biome: BIOMES[biomeId], seed: m.seed, hasBoss: training ? false : m.hasBoss,
      tier: training ? 'standard' : (m.tier || 'standard'),
      mutators: training ? [] : (Array.isArray(m.mutators) ? m.mutators : []),
      net, roster: m.roster, myId: net.myId,
      genOverrides: m.genOverrides || null,
      presetRooms: m.presetRooms || [],
      training,
    });
  });
  net.on('hostLost', () => {
    if (started) return;
    toast('Lost connection to host');
    leave();
  });
  net.on('error', (e) => console.warn('net error', e));

  render();
  const name = save.data.name;
  const p = mode === 'host' ? net.host(name) : net.join(code, name);
  p.then(() => render()).catch((err) => {
    // net.js already includes actionable copy (timeout / unavailable). Don't append the same advice twice.
    const detail = String(err?.message || err || 'unknown error').replace(/[.!?\s]+$/u, '');
    if (/^could not connect/i.test(detail)) status = `${detail}.`;
    else if (/timed out|check the code|no room|version mismatch|room is full|raid already/i.test(detail)) {
      status = `Could not connect: ${detail}.`;
    } else if (mode === 'join') {
      status = `Could not connect: ${detail}. Check the code and that the host is still in the lobby, then try again.`;
    } else {
      status = `Could not connect: ${detail}. The PeerJS broker may be unreachable — try again in a moment.`;
    }
    render();
  });
}
