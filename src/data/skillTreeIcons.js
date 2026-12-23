// @ts-check
// Compound skill-tree icons: base glyph + modifier badge. Vanilla SVG strings
// (or DOM elements) for the stash skill-tree canvas.

export const ICON_SPEC = {
  // Combat & Gunplay
  'Weapon damage': ['bullet', 'up'],
  'Reload time': ['mag', 'cycle'],
  'Weapon spread': ['bullet', 'spread'],
  'Crit chance': ['crosshair', 'pct'],
  'Crit damage': ['crosshair', 'burst'],
  'Melee (crowbar) damage': ['crowbar', 'up'],
  'Melee swing speed': ['crowbar', 'speed'],
  'Fire rate': ['gun', 'speed'],
  Recoil: ['gun', 'zig'],
  'Magazine size': ['mag', 'plus'],
  'Gunshot noise': ['gun', 'mute'],
  'Armor pierce': ['bullet', 'pierce'],
  'Weapon range': ['gun', 'range'],
  'Projectile speed': ['bullet', 'speed'],
  'Knockback dealt': ['bullet', 'push'],
  'Charge / spin-up time': ['gun', 'clock'],
  'Breaching speed (jammed doors)': ['door', 'speed'],
  'Breaching noise': ['door', 'mute'],
  // Arcane & Magic
  'Max mana': ['drop', 'plus'],
  'Mana regen': ['drop', 'cycle'],
  'Cast time': ['wand', 'clock'],
  'Spell damage': ['spark', 'up'],
  'Spell cooldown': ['spark', 'clock'],
  'Casting noise': ['spark', 'mute'],
  'Spell mana cost': ['drop', 'down'],
  'Spell range': ['spark', 'range'],
  'Spell effect duration': ['spark', 'hourglass'],
  'Spell AoE radius': ['spark', 'ring'],
  'Move speed while casting': ['wand', 'speed'],
  // Survivability & Shields
  'Max health': ['heart', 'plus'],
  'Shield capacity': ['shield', 'plus'],
  'Shield regen rate (Regen family)': ['shield', 'cycle'],
  'Shield regen delay (Regen family)': ['shield', 'clock'],
  'Aegis damage reduction': ['shield', 'down'],
  'Reactive break shockwave': ['shield', 'burst'],
  'Phase break effect': ['shield', 'sparkmod'],
  'Shield Cell refill': ['cell', 'shieldmod'],
  'Healing received': ['heart', 'up'],
  'Consumable / heal use speed': ['flask', 'speed'],
  'Downed bleed-out time': ['heart', 'clock'],
  'Revive speed': ['heart', 'speed'],
  'Revived health': ['heart', 'shieldmod'],
  'Miasma / hazard damage taken': ['hazard', 'shieldmod'],
  // Mobility & Stealth
  'Move speed': ['boot', 'speed'],
  'Max stamina': ['bolt', 'plus'],
  'Stamina regen': ['bolt', 'cycle'],
  'Stamina regen delay': ['bolt', 'clock'],
  'Sprint stamina drain': ['boot', 'boltmod'],
  'Dodge stamina cost': ['dash', 'boltmod'],
  'Dodge distance': ['dash', 'range'],
  'Dodge invulnerability': ['dash', 'shieldmod'],
  'Sprint noise': ['boot', 'mute'],
  'Footstep (walk) noise': ['boot', 'wavemute'],
  'Dodge noise': ['dash', 'mute'],
  'Overweight penalty': ['weight', 'down'],
  // Tech, Drones & Scavenging
  'Carry weight': ['backpack', 'weightmod'],
  'Bag slots': ['backpack', 'plus'],
  'Ammo weight': ['bullet', 'weightmod'],
  'Loot quality (luck)': ['chest', 'starmod'],
  'Credits found': ['coin', 'plus'],
  'Materials found': ['gear', 'plus'],
  'Container open time': ['chest', 'clock'],
  'Vision range': ['eye', 'range'],
  'Light radius': ['sun', 'ring'],
  'XP gain': ['star', 'up'],
  'Waypoint extraction timer': ['flag', 'clock'],
  'Hatch open time': ['hatch', 'clock'],
  'Extraction noise': ['flag', 'mute'],
  'Trader sell price': ['coin', 'up'],
  'Offering Altar reward': ['altar', 'starmod'],
  'Drone max HP': ['drone', 'heartmod'],
  'Drone repair rate': ['drone', 'wrenchmod'],
  'Drone move / follow speed': ['drone', 'speed'],
  'Drone module cooldown': ['drone', 'clock'],
  'Drone module range': ['drone', 'range'],
  'Turret Module damage': ['turret', 'up'],
  'Turret ammo capacity': ['turret', 'magmod'],
  'Medic / Shield Relay efficiency': ['drone', 'plus'],
  'Collector storage': ['drone', 'bagmod'],
  // Active abilities
  combat_active_point_blank_blast: ['gun', 'burst'],
  combat_active_breach_charge: ['door', 'burst'],
  arcane_active_phase_blink: ['spark', 'dashmod'],
  arcane_active_gravity_well: ['drop', 'ring'],
  surv_active_fortify: ['shield', 'lockmod'],
  surv_active_kinetic_pulse: ['shield', 'push'],
  mobility_active_holo_decoy: ['person', 'dashmod'],
  mobility_active_burst_sprint: ['dash', 'speed'],
  tech_active_emp_pulse: ['bolt', 'ring'],
  tech_active_tactical_scan: ['eye', 'ring'],
  // Keystones
  combat_keystone_adrenaline_reload: ['mag', 'heartmod'],
  combat_keystone_executioner: ['skull', 'crosshairmod'],
  combat_keystone_heavy_hitter: ['crowbar', 'push'],
  arcane_keystone_arcane_overflow: ['drop', 'sparkmod'],
  arcane_keystone_mana_shield: ['drop', 'shieldmod'],
  arcane_keystone_siphon_mind: ['spark', 'dropmod'],
  surv_keystone_second_wind: ['heart', 'cycle'],
  surv_keystone_last_stand: ['skull', 'heartmod'],
  surv_keystone_shield_siphon: ['skull', 'shieldmod'],
  mobility_keystone_shadow_step: ['dash', 'wavemute'],
  mobility_keystone_light_pack: ['backpack', 'speed'],
  mobility_keystone_escape_artist: ['flag', 'speed'],
  tech_keystone_careful_hands: ['chest', 'mute'],
  tech_keystone_salvage_protocol: ['drone', 'cycle'],
  tech_keystone_scavenger_s_eye: ['chest', 'eyemod'],
};

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

/**
 * Stroke helpers. Do NOT bake fill into the shared attrs string when a caller also
 * sets fill="…" — duplicate attributes are invalid XML and DOMParser rejects the
 * whole icon (empty/missing glyphs in the live tree).
 */
function strokeAttrs(color, sw = 1.4, fill = 'none') {
  return `stroke="${esc(color)}" stroke-width="${sw}" fill="${esc(fill)}" stroke-linecap="round" stroke-linejoin="round"`;
}

function glyphKind(nodeOrKind) {
  if (nodeOrKind == null) return 'star';
  if (typeof nodeOrKind === 'string') return nodeOrKind;
  const n = nodeOrKind;
  if (n.type === 'Core' || n.id === 'core') return 'core';
  if (n.type === 'Slot') return n.id;
  if (n.type === 'Stat') return n.statName || n.stat || 'star';
  return n.id || 'star';
}

function baseMarkup(base, color) {
  const st = strokeAttrs(color, 1.4);
  const c = esc(color);
  switch (base) {
    case 'bullet':
      return `<path d="M-2,-7 Q0,-9.5 2,-7 V4 H-2 Z M-2,1 H2" ${strokeAttrs(color, 1.4, color)} />`;
    case 'gun':
      return `<path d="M-7,-3.5 H7 V0 H1 L-1,5.5 H-4.5 L-3,0 H-7 Z" fill="${c}" />`;
    case 'mag':
      return `<path d="M-3.5,-7 H3.5 V5 L1.5,7 H-3.5 Z M-3.5,-4 H3.5 M-3.5,-1 H3.5" ${st} />`;
    case 'crosshair':
      return `<g><circle r="5" ${st} /><path d="M0,-8 V-3 M0,3 V8 M-8,0 H-3 M3,0 H8" ${st} /></g>`;
    case 'crowbar':
      return `<path d="M-5.5,6 L3.5,-3.5 Q5.5,-5.5 4,-7.5 M2.5,-6 L5.5,-3 M-6.5,4.5 L-4,7" ${strokeAttrs(color, 1.8)} />`;
    case 'door':
      return `<path d="M-5,-7.5 H5 V7.5 H-5 Z M-1,-5 L1,-1.5 L-1,1.5 L1,5 M2.5,0.5 H3.5" ${st} />`;
    case 'drop':
      return `<path d="M0,-8 C3,-3.5 5.5,-1 5.5,2.5 A5.5,5.5 0 0 1 -5.5,2.5 C-5.5,-1 -3,-3.5 0,-8 Z" ${strokeAttrs(color, 1.4, color)} fill-opacity="0.25" />`;
    case 'wand':
      return `<path d="M-6,7 L3,-2 M4.5,-7 L5.3,-4.8 L7.5,-4 L5.3,-3.2 L4.5,-1 L3.7,-3.2 L1.5,-4 L3.7,-4.8 Z" ${strokeAttrs(color, 1.4, color)} />`;
    case 'spark':
      return `<path d="M0,-8 L2,0 L8,0 L2,0 L0,8 L-2,0 L-8,0 L-2,0 Z M0,-8 L1.6,-1.6 L8,0 L1.6,1.6 L0,8 L-1.6,1.6 L-8,0 L-1.6,-1.6 Z" fill="${c}" />`;
    case 'shield':
      return `<path d="M0,-7.5 L6,-5.5 V0 C6,3.8 3.3,6.3 0,7.5 C-3.3,6.3 -6,3.8 -6,0 V-5.5 Z" ${strokeAttrs(color, 1.6)} />`;
    case 'heart':
      return `<path d="M0,7 C-7,2 -7.5,-3.5 -4,-5.5 C-2,-6.7 0,-5 0,-3.5 C0,-5 2,-6.7 4,-5.5 C7.5,-3.5 7,2 0,7 Z" fill="${c}" />`;
    case 'cell':
      return `<path d="M-3.5,-5.5 H3.5 V7 H-3.5 Z M-1.5,-7.5 H1.5 V-5.5 M-3.5,2 H3.5" ${st} />`;
    case 'flask':
      return `<path d="M-2,-7.5 H2 V-3 L6,5.5 Q6.5,7.5 4.5,7.5 H-4.5 Q-6.5,7.5 -6,5.5 L-2,-3 Z M-4,3 H4" ${st} />`;
    case 'hazard':
      return `<g><circle cx="0" cy="-3.5" r="4" ${st} /><circle cx="-3.8" cy="2.5" r="3.6" ${st} /><circle cx="3.8" cy="2.5" r="3.6" ${st} /><circle r="1.4" fill="${c}" /></g>`;
    case 'boot':
      return `<path d="M-4.5,-7.5 H0.5 V1.5 H4 Q7,1.5 7,4.5 V6.5 H-4.5 Z M-4.5,-3.5 H0.5" ${st} />`;
    case 'bolt':
      return `<path d="M1.5,-8 L-5,1 H-0.5 L-2,8 L5,-1.5 H0.5 Z" fill="${c}" />`;
    case 'dash':
      return `<path d="M-2,-2 L3,0 L-2,2 M-7,-5 L-4,-5 M-8,0 H-5 M-7,5 L-4,5 M1,-6 L6,0 L1,6" ${strokeAttrs(color, 1.6)} />`;
    case 'weight':
      return `<path d="M-6.5,7 L-4.5,-3 H4.5 L6.5,7 Z M-2.5,-3 V-4.5 A2.5,2.5 0 0 1 2.5,-4.5 V-3" ${st} />`;
    case 'backpack':
      return `<path d="M-5.5,-3 Q-5.5,-7.5 0,-7.5 Q5.5,-7.5 5.5,-3 V7.5 H-5.5 Z M-3,1 H3 V5.5 H-3 Z" ${st} />`;
    case 'chest':
      return `<path d="M-7,-2 Q-7,-7 0,-7 Q7,-7 7,-2 V7 H-7 Z M-7,-2 H7 M-1.5,-2 V1.5 H1.5 V-2" ${st} />`;
    case 'coin':
      return `<g><circle r="7" ${st} /><circle r="4.3" ${strokeAttrs(color, 0.9)} /></g>`;
    case 'gear':
      return `<g><circle r="4.8" ${st} /><path d="M0,-8 V-5 M0,5 V8 M-8,0 H-5 M5,0 H8 M-5.5,-5.5 L-3.6,-3.6 M3.6,3.6 L5.5,5.5 M-5.5,5.5 L-3.6,3.6 M3.6,-3.6 L5.5,-5.5" ${strokeAttrs(color, 2)} /><circle r="1.6" ${st} /></g>`;
    case 'eye':
      return `<g><path d="M-8,0 Q0,-6.5 8,0 Q0,6.5 -8,0 Z" ${st} /><circle r="2.3" fill="${c}" /></g>`;
    case 'sun':
      return `<g><circle r="3.6" fill="${c}" /><path d="M0,-8 V-5.8 M0,5.8 V8 M-8,0 H-5.8 M5.8,0 H8 M-5.6,-5.6 L-4.1,-4.1 M4.1,4.1 L5.6,5.6 M-5.6,5.6 L-4.1,4.1 M4.1,-4.1 L5.6,-5.6" ${st} /></g>`;
    case 'star':
      return `<path d="M0,-7.5 L2.2,-2.3 L7.6,-2 L3.4,1.4 L4.8,6.6 L0,3.6 L-4.8,6.6 L-3.4,1.4 L-7.6,-2 L-2.2,-2.3 Z" fill="${c}" />`;
    case 'flag':
      return `<path d="M-4.5,-8 V8 M-4.5,-7.5 H6 L3.5,-4 L6,-0.5 H-4.5" ${st} />`;
    case 'hatch':
      return `<g><circle r="7" ${st} /><path d="M-7,0 H7 M0,-7 V7" ${st} /><circle r="1.5" fill="${c}" /></g>`;
    case 'altar':
      return `<path d="M-7,-5 H7 M-5,-5 V5 M5,-5 V5 M-7.5,5 H7.5 M0,-4 L1.5,-1.5 L0,1 L-1.5,-1.5 Z" ${strokeAttrs(color, 1.4, color)} />`;
    case 'drone':
      return `<g><rect x="-3.2" y="-2.6" width="6.4" height="5.2" rx="1.2" fill="${c}" /><path d="M-3,-2.5 L-6,-5.5 M3,-2.5 L6,-5.5 M-3,2.5 L-6,5.5 M3,2.5 L6,5.5 M-7.5,-5.5 H-4.5 M4.5,-5.5 H7.5 M-7.5,5.5 H-4.5 M4.5,5.5 H7.5" ${st} /></g>`;
    case 'turret':
      return `<path d="M-4.5,-4.5 H3 V1 H-4.5 Z M3,-2.8 H8 M-6,1 H4.5 L6.5,7 H-8 Z" ${st} />`;
    case 'skull':
      return `<g><path d="M-5.5,-1.5 A5.5,5.5 0 0 1 5.5,-1.5 V2 L3,4 V7 H-3 V4 L-5.5,2 Z" ${st} /><circle cx="-2.3" cy="-1" r="1.5" fill="${c}" /><circle cx="2.3" cy="-1" r="1.5" fill="${c}" /></g>`;
    case 'person':
      return `<g><circle cy="-4.5" r="2.6" ${st} /><path d="M-5,7.5 Q-5,0.5 0,0.5 Q5,0.5 5,7.5" ${st} /></g>`;
    default:
      return `<circle r="4" ${st} />`;
  }
}

function modMarkup(mod, color, bg) {
  if (!mod) return '';
  const ms = strokeAttrs(color, 1.3);
  const c = esc(color);
  const b = esc(bg);
  switch (mod) {
    case 'up':
      return `<path d="M0,4 V-3.5 M-2.6,-1 L0,-3.8 L2.6,-1" ${strokeAttrs(color, 1.6)} />`;
    case 'down':
      return `<path d="M0,-4 V3.5 M-2.6,1 L0,3.8 L2.6,1" ${strokeAttrs(color, 1.6)} />`;
    case 'speed':
      return `<path d="M-3.5,-3.5 L0,0 L-3.5,3.5 M0.5,-3.5 L4,0 L0.5,3.5" ${strokeAttrs(color, 1.5)} />`;
    case 'clock':
      return `<g><circle r="3.6" ${ms} /><path d="M0,-2.2 V0 L1.7,1" ${ms} /></g>`;
    case 'cycle':
      return `<g><path d="M3.2,-1.6 A3.6,3.6 0 1 0 3.4,1.8" ${ms} /><path d="M1.2,-3.2 L3.4,-1.6 L4.2,-4" ${ms} /></g>`;
    case 'mute':
      return `<path d="M-4.5,3.8 L3.8,-3.8" ${strokeAttrs(color, 1.8)} />`;
    case 'wavemute':
      return `<g><path d="M-4,-3 Q-1.5,0 -4,3 M-1.5,-4 Q2.5,0 -1.5,4" ${strokeAttrs(color, 1.1)} /><path d="M-4.5,4 L4,-4" ${strokeAttrs(color, 1.6)} /></g>`;
    case 'plus':
      return `<path d="M0,-3.8 V3.8 M-3.8,0 H3.8" ${strokeAttrs(color, 1.8)} />`;
    case 'spread':
      return `<path d="M-3.5,3.8 L0,-3.5 L3.5,3.8 M-1.5,3.8 L0,0.8 L1.5,3.8" ${ms} />`;
    case 'pct':
      return `<g><circle cx="-2.2" cy="-2.2" r="1.2" ${ms} /><circle cx="2.2" cy="2.2" r="1.2" ${ms} /><path d="M3.2,-3.4 L-3.2,3.4" ${ms} /></g>`;
    case 'burst':
      return `<path d="M0,-4.2 L1,-1.3 L4,-2.2 L2,0.4 L4.2,2.6 L1.2,2.2 L0,4.4 L-1.2,2.2 L-4.2,2.6 L-2,0.4 L-4,-2.2 L-1,-1.3 Z" fill="${c}" />`;
    case 'zig':
      return `<path d="M-4,1.5 L-2,-3 L0,1.5 L2,-3 L4,1.5" ${ms} />`;
    case 'pierce':
      return `<g><path d="M-3.8,-3.5 V3.5" ${strokeAttrs(color, 1.8)} /><path d="M-4.5,0 H3 M1,-2.2 L3.4,0 L1,2.2" ${ms} /></g>`;
    case 'range':
      return `<path d="M-4.2,0 H4.2 M-2.2,-2.2 L-4.4,0 L-2.2,2.2 M2.2,-2.2 L4.4,0 L2.2,2.2" ${ms} />`;
    case 'push':
      return `<g><path d="M-4.2,-3.5 V3.5" ${strokeAttrs(color, 1.8)} /><path d="M-2.5,0 H4 M1.8,-2.2 L4.2,0 L1.8,2.2" ${ms} /></g>`;
    case 'hourglass':
      return `<path d="M-3,-4 H3 L-3,4 H3 Z" ${ms} />`;
    case 'ring':
      return `<g><circle r="3.6" ${ms} /><circle r="1.2" fill="${c}" /></g>`;
    case 'shieldmod':
      return `<path d="M0,-4 L3.6,-2.8 V0 C3.6,2.2 2,3.6 0,4.2 C-2,3.6 -3.6,2.2 -3.6,0 V-2.8 Z" ${strokeAttrs(color, 1.3, bg)} />`;
    case 'heartmod':
      return `<path d="M0,3.8 C-4.2,1 -4.4,-2.2 -2.3,-3.3 C-1.1,-3.9 0,-3 0,-2.1 C0,-3 1.1,-3.9 2.3,-3.3 C4.4,-2.2 4.2,1 0,3.8 Z" fill="${c}" />`;
    case 'sparkmod':
      return `<path d="M0,-4.2 L1.1,-1.1 L4.2,0 L1.1,1.1 L0,4.2 L-1.1,1.1 L-4.2,0 L-1.1,-1.1 Z" fill="${c}" />`;
    case 'boltmod':
      return `<path d="M1,-4.2 L-3,0.6 H-0.3 L-1.2,4.2 L3,-0.8 H0.3 Z" fill="${c}" />`;
    case 'weightmod':
      return `<path d="M-3.6,3.8 L-2.6,-1.6 H2.6 L3.6,3.8 Z M-1.4,-1.6 V-2.4 A1.4,1.4 0 0 1 1.4,-2.4 V-1.6" ${ms} />`;
    case 'starmod':
      return `<path d="M0,-4.2 L1.2,-1.3 L4.2,-1.1 L1.9,0.8 L2.7,3.7 L0,2 L-2.7,3.7 L-1.9,0.8 L-4.2,-1.1 L-1.2,-1.3 Z" fill="${c}" />`;
    case 'wrenchmod':
      return `<path d="M-3,3.5 L1.5,-1 M1,-3.8 A2.4,2.4 0 1 0 3.8,-1 L2.6,-1.6 L1.6,-2.6 Z" ${ms} />`;
    case 'magmod':
      return `<path d="M-2.2,-4 H2.2 V3 L1,4 H-2.2 Z M-2.2,-1.5 H2.2" ${ms} />`;
    case 'bagmod':
      return `<path d="M-3.4,-1.5 Q-3.4,-4 0,-4 Q3.4,-4 3.4,-1.5 V4 H-3.4 Z" ${ms} />`;
    case 'lockmod':
      return `<g><rect x="-3.2" y="-0.6" width="6.4" height="4.6" rx="0.8" ${ms} /><path d="M-1.8,-0.6 V-2.2 A1.8,1.8 0 0 1 1.8,-2.2 V-0.6" ${ms} /></g>`;
    case 'dashmod':
      return `<path d="M-4,-2.5 L-1.5,0 L-4,2.5 M-0.5,-2.5 L2,0 L-0.5,2.5 M3,-3.5 V3.5" ${ms} />`;
    case 'crosshairmod':
      return `<g><circle r="2.6" ${ms} /><path d="M0,-4.2 V-2.4 M0,2.4 V4.2 M-4.2,0 H-2.4 M2.4,0 H4.2" ${ms} /></g>`;
    case 'dropmod':
      return `<path d="M0,-4.2 C1.8,-1.8 3.2,-0.4 3.2,1.4 A3.2,3.2 0 0 1 -3.2,1.4 C-3.2,-0.4 -1.8,-1.8 0,-4.2 Z" fill="${c}" />`;
    case 'eyemod':
      return `<g><path d="M-4.2,0 Q0,-3.4 4.2,0 Q0,3.4 -4.2,0 Z" ${ms} /><circle r="1.2" fill="${c}" /></g>`;
    default:
      return '';
  }
}

function glyphInner(kind, color, bg) {
  if (kind === 'core') return `<circle r="4.5" fill="${esc(color)}" />`;
  if (kind === 'slot_2' || kind === 'slot_3') {
    // Clear "2+" / "3+" badge — readable at node size without looking like broken glyphs.
    const st = strokeAttrs(color, 1.55);
    const digit = kind === 'slot_2'
      ? `<path d="M-3.2,-5.2 H1.2 V-2.2 L-3.2,2.8 H2.6" ${st} />`
      : `<path d="M-3,-5.2 H1.4 V-1.2 H-1.2 V-1.2 H1.4 V2.8 H-3" ${st} />`;
    const plus = strokeAttrs(color, 1.7);
    return `<g>${digit}<path d="M4.2,-1.2 V4.2 M1.6,1.5 H6.8" ${plus} /></g>`;
  }
  const spec = ICON_SPEC[kind] || ['star', ''];
  const base = spec[0];
  const mod = spec[1];
  const ox = mod ? -1.8 : 0;
  const oy = mod ? -1.6 : 0;
  const scale = mod ? 0.82 : 1;
  const b = baseMarkup(base, color);
  let m = '';
  if (mod) {
    m = `<g transform="translate(5.6 5.4)"><circle r="5.3" fill="${esc(bg)}" stroke="${esc(color)}" stroke-width="0.9" />${modMarkup(mod, color, bg)}</g>`;
  }
  return `<g><g transform="translate(${ox} ${oy}) scale(${scale})">${b}</g>${m}</g>`;
}

/** Design-space half-extent for glyphs + mod badges (±12 clears all art). */
export const ICON_VIEW = 12;

/**
 * Resolve the ICON_SPEC / special-case key used for a node.
 * Exported so tests can assert every node maps to real icon art.
 */
export function iconKindFor(nodeOrKind) {
  return glyphKind(nodeOrKind);
}

/**
 * Whether a kind has a dedicated glyph (not the silent star fallback).
 * Core / slot ids are drawn specially; all other kinds need ICON_SPEC.
 */
export function hasIconDefinition(nodeOrKind) {
  const kind = glyphKind(nodeOrKind);
  if (kind === 'core' || kind === 'slot_2' || kind === 'slot_3') return true;
  return Array.isArray(ICON_SPEC[kind]) && ICON_SPEC[kind].length >= 1 && !!ICON_SPEC[kind][0];
}

/**
 * Render a compound node icon as an SVG markup string.
 * `nodeOrKind` may be a node object, node id/kind, or ICON_SPEC key.
 *
 * Display `size` only controls width/height. The viewBox is always a fixed
 * 24×24 design canvas so base glyphs (±8) and mod badges (~±11) never clip.
 */
export function renderNodeIconSvg(nodeOrKind, opts = {}) {
  const color = opts.color || '#ffd35a';
  const bg = opts.bg || '#1a1622';
  const size = opts.size || 24;
  const kind = glyphKind(nodeOrKind);
  const inner = glyphInner(kind, color, bg);
  const v = ICON_VIEW;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${-v} ${-v} ${v * 2} ${v * 2}" overflow="visible" aria-hidden="true">${inner}</svg>`;
}

/**
 * Validate icon SVG markup: non-empty, no parser errors, has drawable content.
 * Used by tests and the live tree audit.
 */
export function iconSvgIsValid(markup) {
  if (typeof markup !== 'string' || markup.length < 40) return false;
  if (!markup.includes('<svg')) return false;
  if (/parsererror/i.test(markup)) return false;
  // Must contain at least one real drawing primitive (not an empty svg).
  if (!/<(?:path|circle|rect|g|line|polygon)\b/i.test(markup)) return false;
  // Reject empty path data.
  if (/d=""/.test(markup) || /d=''/.test(markup)) return false;
  return true;
}

/**
 * Detect duplicate XML attributes in a tag (DOMParser rejects these as not well-formed).
 * Used by tests to catch glyph markup regressions before they blank out live icons.
 */
export function svgMarkupHasDuplicateAttrs(markup) {
  const tagRe = /<([a-zA-Z][\w:-]*)\b([^>]*)\/?>/g;
  let m;
  while ((m = tagRe.exec(markup))) {
    const attrs = m[2];
    const names = [];
    const attrRe = /([a-zA-Z_:][\w:.-]*)\s*=\s*("[^"]*"|'[^']*')/g;
    let a;
    while ((a = attrRe.exec(attrs))) names.push(a[1]);
    const seen = new Set();
    for (const name of names) {
      if (seen.has(name)) return true;
      seen.add(name);
    }
  }
  return false;
}

/** DOM helper: parse the SVG markup into an SVGElement (browser only). */
export function createNodeIconElement(nodeOrKind, opts = {}) {
  const markup = renderNodeIconSvg(nodeOrKind, opts);
  if (!iconSvgIsValid(markup) || svgMarkupHasDuplicateAttrs(markup)) return null;
  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(markup, 'image/svg+xml');
    const el = doc.documentElement;
    if (!el || el.querySelector?.('parsererror') || el.nodeName.toLowerCase() === 'parsererror') {
      return null;
    }
    if (el.nodeName.toLowerCase() !== 'svg') return null;
    // Adopt into the live document when available so .style / appendChild are reliable.
    const adopted = (typeof document !== 'undefined' && document.importNode)
      ? document.importNode(el, true)
      : el;
    if (adopted.getAttribute('xmlns') == null) {
      adopted.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    }
    return adopted;
  }
  return markup;
}
