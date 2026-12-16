import { h, btn, clear, overlayRoot, toast } from './dom.js';
import { save } from '../systems/save.js';
import { sfx } from '../systems/sfx.js';
import { app } from '../app.js';
import { createNet, clearNet } from '../net/net.js';
import { BIOME_LIST, BIOMES } from '../data/biomes.js';
import { randomSeed } from '../systems/rng.js';
import { getGenOverrides, getPresetRoomList } from '../editor/store.js';

export const TEAM_COLORS = ['#ffd35a', '#4aa3ff', '#e03b3b', '#58c45e'];

export function showLobby(mode, code = '') {
  const root = overlayRoot('scanlines');
  const panel = h('div.panel.lobby');
  root.appendChild(panel);
  const net = createNet();
  let biome = 'mines';
  let status = mode === 'host' ? 'Creating room...' : `Joining ${code.toUpperCase()}...`;
  let started = false;
  const chatLog = [];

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
        h('div.tiny.muted', `Team ${p.team}${p.id === net.myId ? ' · you' : ''}`),
        h('div.tiny', p.host || p.ready ? h('span.green', 'READY') : h('span.muted', 'not ready')));
      if (p.id === net.myId) {
        const pick = h('div.team-pick');
        for (let t = 1; t <= 4; t++) pick.appendChild(h('div.team-dot', { cls: p.team === t ? 'on' : '', style: { background: TEAM_COLORS[t - 1] }, title: `Team ${t}`, onClick: () => { net.setTeam(t); sfx.play('ui'); } }));
        card.appendChild(pick);
      }
      cards.appendChild(card);
    }
    panel.appendChild(cards);
    const teams = new Set(net.roster.map((r) => r.team));
    panel.appendChild(h('div.small.muted', teams.size > 1 ? 'Multiple teams: rival crawlers can hurt and loot each other. Same-team players share revives.' : 'Everyone on one team: full co-op. Pick different team colors for PvP.'));

    panel.appendChild(h('h3.mt', 'Biome'));
    const bs = h('div.biomes');
    for (const b of BIOME_LIST) {
      bs.appendChild(h('div.biome', { cls: biome === b.id ? 'active' : '', onClick: () => { if (!net.isHost) return; biome = b.id; net.broadcast({ t: 'biome', biome }); render(); } },
        h('div.bn', b.name), h('div.bd', `${b.diffName} · ${b.blurb}`)));
    }
    panel.appendChild(bs);
    if (!net.isHost) panel.appendChild(h('div.tiny.muted', 'The host picks the biome.'));

    const chat = h('div.chat.mt');
    for (const c of chatLog) chat.appendChild(h('div', h('span.gold', c.name + ': '), c.text));
    const input = h('input.field.normal', { placeholder: 'Say something...', maxLength: 120, onKeyDown: (e) => {
      if (e.key === 'Enter' && input.value.trim()) {
        const text = input.value.trim();
        input.value = '';
        if (net.isHost) { chatLog.push({ name: me.name, text }); net.broadcast({ t: 'chat', name: me.name, text }); render(); }
        else net.send({ t: 'chat', text });
      }
      e.stopPropagation();
    } });
    panel.appendChild(chat);
    panel.appendChild(input);
    chat.scrollTop = chat.scrollHeight;

    const actions = h('div.actions.mt');
    if (net.isHost) {
      const allReady = net.roster.every((r) => r.host || r.ready);
      actions.appendChild(btn(`Start raid (${net.roster.length} crawler${net.roster.length > 1 ? 's' : ''})`, () => {
        if (!allReady) { toast('Not everyone is ready'); return; }
        startRaid();
      }, 'primary big'));
    } else {
      actions.appendChild(btn(me?.ready ? 'Not ready' : 'Ready', () => net.setReady(!me.ready), me?.ready ? '' : 'primary big'));
    }
    actions.appendChild(btn('Leave', () => leave()));
    panel.appendChild(actions);
  };

  const leave = () => {
    clearNet();
    app.stash('deploy');
  };

  const startRaid = () => {
    if (started) return;
    started = true;
    net.locked = true;
    const seed = randomSeed();
    const hasBoss = Math.random() < 0.2;
    const roster = net.roster.map((r) => ({ id: r.id, name: r.name, team: r.team, index: r.index }));
    // Host gen + preset rooms travel with start so rooms-mode maps match on every peer.
    const genOverrides = getGenOverrides();
    const presetRooms = getPresetRoomList();
    net.broadcast({ t: 'start', seed, biome, hasBoss, roster, genOverrides, presetRooms });
    app.startRaid({ biome: BIOMES[biome], seed, hasBoss, net, roster, myId: net.myId, genOverrides, presetRooms });
  };

  net.on('roster', () => { if (!started) render(); });
  net.on('biome', (m) => { biome = m.biome; if (!started) render(); });
  net.on('chat', (m) => { chatLog.push({ name: m.name || '?', text: m.text }); if (!started) render(); });
  net.on('left', (m) => { toast(`${m.name || 'A crawler'} left`); });
  net.on('start', (m) => {
    if (started || net.isHost) return;
    started = true;
    app.startRaid({
      biome: BIOMES[m.biome], seed: m.seed, hasBoss: m.hasBoss, net, roster: m.roster, myId: net.myId,
      genOverrides: m.genOverrides || null,
      presetRooms: m.presetRooms || [],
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
