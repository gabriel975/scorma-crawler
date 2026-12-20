import { h, btn, clear, overlayRoot, toast } from './dom.js';
import { save } from '../systems/save.js';
import { sfx } from '../systems/sfx.js';
import { app } from '../app.js';
import { createNet, clearNet } from '../net/net.js';
import { BIOME_LIST, BIOMES, resolveDeployMapId } from '../data/biomes.js';
import { randomSeed } from '../systems/rng.js';
import { getGenOverrides, getPresetRoomList } from '../editor/store.js';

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
  let status = mode === 'host' ? 'Creating room...' : `Joining ${code.toUpperCase()}...`;
  let started = false;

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
        net.broadcast({ t: 'biome', biome });
        render();
      } },
        h('div.bn', b.name), h('div.bd', `${b.diffName} · ${b.blurb}`)));
    }
    panel.appendChild(bs);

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
    const bossChance = { mines: 0.30, roots: 0.35, tombs: 0.40 }[biome] ?? 0.30;
    const hasBoss = training ? false : Math.random() < bossChance;
    // Raids are co-op only — no team selection in this flow.
    const roster = net.roster.map((r) => ({
      id: r.id, name: r.name, team: 1, index: r.index, joinSeq: r.joinSeq,
    }));
    const genOverrides = getGenOverrides();
    const presetRooms = getPresetRoomList();
    net.broadcast({ t: 'start', seed, biome, hasBoss, roster, genOverrides, presetRooms });
    app.startRaid({ biome: BIOMES[biome], seed, hasBoss, net, roster, myId: net.myId, genOverrides, presetRooms, training });
  };

  net.on('roster', () => { if (!started) render(); });
  net.on('biome', (m) => {
    biome = resolveDeployMapId(m.biome);
    if (net.isHost) persistLobbyMap(biome);
    if (!started) render();
  });
  net.on('left', (m) => { toast(`${m.name || 'A crawler'} left`); });
  net.on('start', (m) => {
    if (started || net.isHost) return;
    started = true;
    const biomeId = resolveDeployMapId(m.biome);
    const training = biomeId === 'training';
    app.startRaid({
      biome: BIOMES[biomeId], seed: m.seed, hasBoss: training ? false : m.hasBoss, net, roster: m.roster, myId: net.myId,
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
