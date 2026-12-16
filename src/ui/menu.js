import { h, btn, overlayRoot, modal, closeAllUi } from './dom.js';
import { save } from '../systems/save.js';
import { sfx } from '../systems/sfx.js';
import { app } from '../app.js';

export function showMenu() {
  const root = overlayRoot('scanlines');
  root.appendChild(h('h1.title', 'SCORMA CRAWLER'));
  root.appendChild(h('div.subtitle', 'top-down extraction crawler'));
  const menu = h('div.menu');
  menu.appendChild(btn('Enter the Stash', () => app.stash('loadout'), 'primary big'));
  menu.appendChild(btn('Multiplayer', () => app.stash('deploy'), 'big'));
  menu.appendChild(btn('How to Play', () => showHelp()));
  menu.appendChild(btn('Settings', () => showSettings()));
  root.appendChild(menu);
  const d = save.data;
  root.appendChild(h('div.muted.small.mt', `${d.name}  ·  Level ${d.level}  ·  ${d.stats.extractions} extractions / ${d.stats.deaths} deaths`));
  root.appendChild(h('div.footer', 'WASD move · mouse aim · click shoot · shift sprint · space dodge · E interact · hold Q quick-use · tab inventory · F melee'));
}

export function showHelp(onClose) {
  const rows = [
    ['WASD', 'Move. Hold Shift to sprint (loud, uses stamina).'],
    ['Mouse', 'Aim. Left click to shoot / cast. Right click or F for melee.'],
    ['Space', 'Dodge roll toward your movement (brief invulnerability).'],
    ['E', 'Interact: open containers, doors, quest objects, extracts, revive a squadmate.'],
    ['Hold E + melee', 'Force a jammed door open. Very loud.'],
    ['Hold Q', 'Quick-use wheel: heals, shield cells, grenades, flares. The game keeps running.'],
    ['Tab', 'Inventory and map. Game keeps running (also in solo).'],
    ['1 / 2 / scroll', 'Swap between primary and secondary weapon.'],
    ['R', 'Reload.'],
    ['M', 'Toggle large map.'],
    ['Esc', 'Pause menu (solo) / options.'],
  ];
  const body = h('div.help',
    h('p', 'Gear up in the stash, pick a biome, and drop into a room-and-hallway dungeon. Loot containers, force jammed doors, complete the map quest, then extract via waypoint or hatch before the hazards close in. Extract and you keep everything. Die and you lose everything you carried, except your Safe Pocket.'),
    h('table', rows.map(([k, v]) => h('tr', h('td', h('kbd', k)), h('td', v)))),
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

export function showSettings(onClose) {
  const d = save.data;
  let turn = {};
  try { turn = JSON.parse(localStorage.getItem('scorma.turn') || '{}') || {}; } catch (e) { turn = {}; }
  const nameInput = h('input.field.normal', { value: d.name, maxLength: 14 });
  const sound = h('input', { type: 'checkbox', checked: d.settings.sound });
  const shake = h('input', { type: 'checkbox', checked: d.settings.shake });
  const turnUrl = h('input.field.normal', { value: turn.urls || '', placeholder: 'turn:relay.example.com:3478' });
  const turnUser = h('input.field.normal', { value: turn.username || '', placeholder: 'username' });
  const turnPass = h('input.field.normal', { value: turn.credential || '', placeholder: 'credential' });
  const body = h('div.col',
    h('div.settings-row', h('span', 'Crawler name'), nameInput),
    h('div.settings-row', h('span', 'Sound'), sound),
    h('div.settings-row', h('span', 'Screen shake'), shake),
    h('h3.mt', 'Optional custom TURN relay'),
    h('div.small.muted', 'A free relay is built in for multiplayer. These fields are optional if you want to use your own TURN server instead.'),
    turnUrl, turnUser, turnPass,
    h('div.mt', btn('Reset all progress', () => {
      modal('Reset progress?', [h('p', 'This wipes your stash, credits, levels and journal.')], [['Cancel'], ['Wipe it', () => { save.reset(); closeAllUi(); app.menu(); }, 'danger']]);
    }, 'danger small')),
  );
  modal('Settings', [body], [['Save', () => {
    d.name = nameInput.value.trim().slice(0, 14) || 'Crawler';
    d.settings.sound = sound.checked;
    d.settings.shake = shake.checked;
    sfx.setEnabled(d.settings.sound);
    if (turnUrl.value.trim()) localStorage.setItem('scorma.turn', JSON.stringify({ urls: turnUrl.value.trim(), username: turnUser.value.trim(), credential: turnPass.value.trim() }));
    else localStorage.removeItem('scorma.turn');
    save.commit();
    onClose?.();
  }, 'primary'], ['Cancel', onClose]]);
}
