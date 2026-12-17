import { h, btn, overlayRoot, modal, closeAllUi } from './dom.js';
import { save } from '../systems/save.js';
import { sfx } from '../systems/sfx.js';
import { app } from '../app.js';
import {
  BIND_ACTIONS, getBinds, saveBinds, resetBinds, reloadBinds, formatBind, eventToBindName, bindLabel,
} from '../systems/keybinds.js';

export function showMenu() {
  const root = overlayRoot('scanlines');
  root.appendChild(h('h1.title', 'SCORMA CRAWLER'));
  const menu = h('div.menu');
  menu.appendChild(btn('Start', () => app.stash('loadout'), 'primary big'));
  menu.appendChild(btn('How to Play', () => showHelp()));
  menu.appendChild(btn('Settings', () => showSettings()));
  root.appendChild(menu);
  const d = save.data;
  root.appendChild(h('div.muted.small.mt', `${d.name}  ·  Level ${d.level}`));
}

export function showHelp(onClose) {
  const k = (action) => bindLabel(action);
  const rows = [
    [`${k('up')}${k('left')}${k('down')}${k('right')}`, `Move. Hold ${k('sprint')} to sprint (loud, uses stamina).`],
    ['Mouse', 'Aim. Left click to shoot / cast. Right click or ' + k('melee') + ' for crowbar bash.'],
    [k('dodge'), 'Dodge roll toward your movement (brief invulnerability).'],
    [k('interact'), 'Interact: open containers, doors, quest objects, extracts, revive a squadmate.'],
    [`Hold ${k('interact')}`, 'Force jammed doors / cut vines / breach caches with your crowbar. Very loud.'],
    [`Hold ${k('quickUse')}`, 'Quick-use wheel: heals, grenades, tools in your Quick Use slots (includes a 7th slot if you have one).'],
    [k('inventory'), 'Inventory and map. Game keeps running (also in solo).'],
    [`${k('weapon1')} / ${k('weapon2')} / ${k('weapon3')} / scroll`, 'Select Weapon 1 / 2 / 3 (gun or magic).'],
    [k('crowbar'), 'Wield your crowbar (always carried).'],
    [k('melee'), 'Bash with the crowbar without switching weapons.'],
    [`${k('quick1')}–${k('quick6')}`, 'Use Quick Use slots 1–6 directly.'],
    [k('reload'), 'Reload.'],
    [k('map'), 'Toggle large map.'],
    [k('pause'), 'Pause menu (solo) / options.'],
  ];
  const body = h('div.help',
    h('p', 'Gear up in the stash, pick a biome, and drop into a room-and-hallway dungeon. Loot containers, force jammed doors, complete the map quest, then extract via waypoint or hatch before the hazards close in. Extract and you keep everything. Die and you lose everything you carried, except items in your Safe Pocket.'),
    h('table', rows.map(([key, v]) => h('tr', h('td', h('kbd', key)), h('td', v)))),
    h('h3.mt', 'Extraction'),
    h('p.small', 'The waypoint sits in its own room: long loud countdown, hold the zone. The escape hatch needs a Hatch Key — using a key opens it for 30 seconds so anyone (solo or multiplayer) can extract, then it closes until another key is used.'),
    h('h3.mt', 'Quests'),
    h('p.small', 'Every raid has a biome quest (Ore Line / Feed the Heart / Light the Seals). Progress shows in the HUD. Completing it unlocks a reward container or vault.'),
    h('h3.mt', 'Noise, light and sight'),
    h('p.small', 'Fog of war hides unexplored tiles; your light reveals what you can see. Sprinting, shooting, casting and forcing doors make noise rings that draw enemies. Your torch helps you see, but enemies see the glow too.'),
    h('h3.mt', 'Shields'),
    h('p.small', 'Shields absorb damage first and never regenerate: refill them with shield cells from the quick-use wheel. Your kit decides how strong a shield you can wear.'),
  );
  modal('How to Play', [body], [['Close', onClose]]);
}

function controlsSection(draft) {
  const wrap = h('div.controls-section');
  let listening = null;
  const rows = h('div.col');

  const renderRows = () => {
    clearChildren(rows);
    let lastGroup = null;
    for (const action of BIND_ACTIONS) {
      if (action.group !== lastGroup) {
        lastGroup = action.group;
        rows.appendChild(h('h3.mt', action.group));
      }
      const keyBtn = h('button.btn.small.bind-key', {
        cls: listening === action.id ? 'listening' : '',
        onClick: (e) => {
          e.currentTarget.blur();
          listening = action.id;
          renderRows();
        },
      }, listening === action.id ? '…' : formatBind(draft[action.id]));
      rows.appendChild(h('div.settings-row', h('span', action.label), keyBtn));
    }
  };

  const onKey = (e) => {
    if (!listening) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Escape' && listening === 'pause') {
      // Allow rebinding pause to Esc by clicking then pressing Esc.
    }
    const name = eventToBindName(e);
    if (!name) return;
    // Keep actions unique: swap if another action already uses this key.
    for (const id of Object.keys(draft)) {
      if (id !== listening && draft[id] === name) draft[id] = draft[listening];
    }
    draft[listening] = name;
    listening = null;
    renderRows();
  };
  window.addEventListener('keydown', onKey, true);

  renderRows();
  wrap.appendChild(rows);
  wrap.appendChild(h('div.mt', btn('Reset controls to defaults', () => {
    const fresh = resetBinds();
    Object.assign(draft, fresh);
    listening = null;
    renderRows();
  }, 'small ghost')));

  wrap._teardown = () => window.removeEventListener('keydown', onKey, true);
  return wrap;
}

function clearChildren(el) {
  while (el.firstChild) el.removeChild(el.firstChild);
}

export function showSettings(onClose) {
  const d = save.data;
  let turn = {};
  try { turn = JSON.parse(localStorage.getItem('scorma.turn') || '{}') || {}; } catch (e) { turn = {}; }
  const sound = h('input', { type: 'checkbox', checked: d.settings.sound });
  const shake = h('input', { type: 'checkbox', checked: d.settings.shake });
  const turnUrl = h('input.field.normal', { value: turn.urls || '', placeholder: 'turn:relay.example.com:3478' });
  const turnUser = h('input.field.normal', { value: turn.username || '', placeholder: 'username' });
  const turnPass = h('input.field.normal', { value: turn.credential || '', placeholder: 'credential' });
  const draft = getBinds();
  const controls = controlsSection(draft);
  const advanced = h('details.advanced',
    h('summary', 'Advanced'),
    h('div.small.muted', { style: { margin: '8px 0' } }, 'Optional custom TURN relay. A free relay is built in for multiplayer.'),
    h('div.settings-row', h('span', 'TURN URL'), turnUrl),
    turnUser, turnPass,
  );
  const body = h('div.col',
    h('div.settings-row', h('span', 'Sound'), sound),
    h('div.settings-row', h('span', 'Screen shake'), shake),
    h('h3.mt', 'Controls'),
    controls,
    advanced,
    h('div.mt', btn('Reset all progress', () => {
      modal('Reset progress?', [h('p', 'This wipes your stash, credits, levels and journal.')], [['Cancel'], ['Wipe it', () => { save.reset(); closeAllUi(); app.menu(); }, 'danger']]);
    }, 'danger small')),
  );
  const teardown = () => controls._teardown?.();
  const root = modal('Settings', [body], [['Save', () => {
    teardown();
    d.settings.sound = sound.checked;
    d.settings.shake = shake.checked;
    sfx.setEnabled(d.settings.sound);
    saveBinds(draft);
    reloadBinds();
    if (turnUrl.value.trim()) localStorage.setItem('scorma.turn', JSON.stringify({ urls: turnUrl.value.trim(), username: turnUser.value.trim(), credential: turnPass.value.trim() }));
    else localStorage.removeItem('scorma.turn');
    save.commit();
    onClose?.();
  }, 'primary'], ['Cancel', () => { teardown(); onClose?.(); }]]);
  // Esc pop should also detach the rebind listener.
  root.addEventListener('remove', teardown);
  const obs = new MutationObserver(() => {
    if (!root.isConnected) { teardown(); obs.disconnect(); }
  });
  obs.observe(document.body, { childList: true, subtree: true });
  const panel = root.querySelector('.panel');
  if (panel) {
    panel.style.width = '480px';
    panel.style.maxHeight = '90vh';
    panel.style.overflow = 'auto';
  }
  return root;
}
