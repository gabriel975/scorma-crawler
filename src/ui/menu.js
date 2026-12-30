import { h, btn, overlayRoot, modal, closeAllUi } from './dom.js';
import { save } from '../systems/save.js';
import { sfx } from '../systems/sfx.js';
import { music } from '../systems/music.js';
import { app } from '../app.js';
import {
  BIND_ACTIONS, getBinds, saveBinds, resetBinds, reloadBinds, formatBind, eventToBindName, bindLabel,
} from '../systems/keybinds.js';
import { refreshRenderQuality } from '../systems/renderQuality.js';

/** One-time "choose your name" screen (also shown once to existing saves, prefilled). */
export function needsNameScreen(d = save.data) {
  if (!d || d.nameSet) return false;
  // Automated browsers (E2E/runtime scripts) skip it unless ?namescreen=1 forces it.
  try {
    if (/[?&]namescreen=1/.test(location.search)) return true;
    if (navigator.webdriver) return false;
  } catch { /* non-browser */ }
  return true;
}

export function showNameScreen(onDone) {
  const root = overlayRoot('scanlines');
  root.appendChild(h('h1.title', 'SCORMA CRAWLER'));
  const panel = h('div.panel.name-screen', { style: { width: '380px' } });
  const input = h('input', {
    type: 'text', maxlength: '14', id: 'name-input', autocomplete: 'off', spellcheck: 'false',
    value: save.data.name && save.data.name !== 'Crawler' ? save.data.name : (save.data.name || ''),
    placeholder: 'Your name',
  });
  const err = h('div.small.muted', '1–14 letters, numbers or spaces. You can change it later from your profile.');
  const submit = () => {
    const clean = String(input.value || '').replace(/\s+/g, ' ').trim();
    if (!clean || clean.length > 14 || !/^[\p{L}\p{N} _-]+$/u.test(clean)) {
      err.textContent = 'Please enter 1–14 letters, numbers or spaces.';
      err.style.color = '#e07070';
      return;
    }
    save.data.name = clean;
    save.data.nameSet = true;
    save.commit();
    onDone();
  };
  input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') submit(); });
  panel.append(h('h2', 'Welcome, Crawler'), h('p', 'What should we call you?'), input, err,
    h('div.actions', btn('Continue', submit, 'primary big')));
  root.appendChild(panel);
  setTimeout(() => input.focus(), 0);
}

export function showMenu() {
  if (needsNameScreen()) { showNameScreen(() => { closeAllUi(); showMenu(); }); return; }
  const root = overlayRoot('scanlines');
  root.appendChild(h('h1.title', 'SCORMA CRAWLER'));
  const menu = h('div.menu');
  menu.appendChild(btn('Start', () => app.stash('lobby'), 'primary big'));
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
    [`Hold ${k('quickUse')}`, 'Quick-use wheel: ready a Quick Use item, then left-click to use it (slots 7+ are wheel-only).'],
    [k('inventory'), 'Inventory and map. Game keeps running (also in solo).'],
    [`${k('weapon1')} / ${k('weapon2')} / ${k('weapon3')} / scroll`, 'Select Weapon 1 / 2 / 3 (gun or magic).'],
    [k('crowbar'), 'Wield your crowbar (always carried).'],
    [k('melee'), 'Bash with the crowbar without switching weapons.'],
    [`${k('quick1')}–${k('quick6')}`, 'Use Quick Use slots 1–6 directly.'],
    [`${k('ability1')} / ${k('ability2')} / ${k('ability3')}`, 'Active ability slots 1–3. Slot 1 starts unlocked; Slots 2 and 3 unlock from the Skills tree.'],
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
    h('h3.mt', 'Armor'),
    h('p.small', 'Wear a Helmet, Vest, and Boots. DEF reduces incoming damage (DR = DEF / (DEF + 100), capped at 65%). Hits wear armor durability; broken pieces give no DEF until you Repair them in the Stash. Matching 3-piece sets grant a bonus.'),
  );
  modal('How to Play', [body], [['Close', onClose]]);
}

function controlsSection(draft) {
  const wrap = h('div.controls-section');
  let listening = null;
  const rows = h('div.col');

  const abilityFallback = [
    { id: 'ability1', label: 'Ability 1', group: 'Abilities', key: 'Z' },
    { id: 'ability2', label: 'Ability 2', group: 'Abilities', key: 'X' },
    { id: 'ability3', label: 'Ability 3', group: 'Abilities', key: 'C' },
  ];
  const listed = BIND_ACTIONS.some((a) => a.id === 'ability1' || /ability/i.test(a.label || ''));
  const actions = listed ? BIND_ACTIONS : BIND_ACTIONS.concat(abilityFallback);

  const renderRows = () => {
    clearChildren(rows);
    let lastGroup = null;
    for (const action of actions) {
      if (action.group !== lastGroup) {
        lastGroup = action.group;
        rows.appendChild(h('h3.mt', action.group));
      }
      const bound = draft[action.id] || action.key;
      const canRebind = Object.prototype.hasOwnProperty.call(draft, action.id) || BIND_ACTIONS.some((a) => a.id === action.id);
      const keyBtn = h('button.btn.small.bind-key', {
        cls: listening === action.id ? 'listening' : '',
        onClick: (e) => {
          e.currentTarget.blur();
          if (!canRebind) return;
          listening = action.id;
          renderRows();
        },
      }, listening === action.id ? '…' : formatBind(bound));
      rows.appendChild(h('div.settings-row', { 'data-bind': action.id }, h('span', action.label), keyBtn));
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
  const volMaster = h('input', { type: 'range', min: '0', max: '100', value: Math.round((d.settings.volumeMaster ?? 1) * 100) });
  const volSfx = h('input', { type: 'range', min: '0', max: '100', value: Math.round((d.settings.volumeSfx ?? 1) * 100) });
  const volMusic = h('input', { type: 'range', min: '0', max: '100', value: Math.round((d.settings.volumeMusic ?? 1) * 100) });
  const shake = h('input', { type: 'checkbox', checked: d.settings.shake });
  const lowFx = h('input', { type: 'checkbox', checked: !!d.settings.lowFx });
  const graphicsMode = (d.settings.graphics === 'performance') ? 'performance' : 'auto';
  const graphics = h('select.field.normal', { style: { minWidth: '180px' } },
    h('option', { value: 'auto' }, 'Auto (sharp)'),
    h('option', { value: 'performance' }, 'Performance'),
  );
  graphics.value = graphicsMode;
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
    h('div.settings-row', h('span', 'Master volume'), volMaster),
    h('div.settings-row', h('span', 'Effects volume'), volSfx),
    h('div.settings-row', h('span', 'Music volume'), volMusic),
    h('div.settings-row', h('span', 'Screen shake'), shake),
    h('div.settings-row', h('span', 'Graphics'), graphics),
    h('div.small.muted', { style: { margin: '0 0 8px' } },
      'Auto renders at your screen resolution (capped ~1080p) and eases down if FPS drops. Performance locks 960×540.'),
    h('div.settings-row', h('span', 'Low FX'), lowFx),
    h('div.small.muted', { style: { margin: '0 0 8px' } }, 'Reduces particles, trails, and camera kick for school laptops.'),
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
    d.settings.volumeMaster = Math.min(1, Math.max(0, Number(volMaster.value) / 100));
    d.settings.volumeSfx = Math.min(1, Math.max(0, Number(volSfx.value) / 100));
    d.settings.volumeMusic = Math.min(1, Math.max(0, Number(volMusic.value) / 100));
    d.settings.shake = shake.checked;
    d.settings.lowFx = lowFx.checked;
    d.settings.graphics = graphics.value === 'performance' ? 'performance' : 'auto';
    sfx.setEnabled(d.settings.sound);
    music.setEnabled(d.settings.sound);
    sfx.applyVolumeSettings();
    music.setVolumes();
    saveBinds(draft);
    reloadBinds();
    if (turnUrl.value.trim()) localStorage.setItem('scorma.turn', JSON.stringify({ urls: turnUrl.value.trim(), username: turnUser.value.trim(), credential: turnPass.value.trim() }));
    else localStorage.removeItem('scorma.turn');
    save.commit();
    refreshRenderQuality({ reason: 'settings' });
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
    panel.classList.add('settings-panel');
    panel.style.maxHeight = '90vh';
    panel.style.overflow = 'auto';
  }
  return root;
}
