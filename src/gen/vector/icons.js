// @ts-check
import {
  ART_SCALE, INK, INK_WIDTH, DETAIL_WIDTH, rgba, prepStroke, softShadow,
  rimHighlight, emissiveCore, fillGrad, fillRound, strokeInk, detailLine,
  poly, ellipseBody,
} from './common.js';
import * as S from '../sprites.js';

export const ICON_KEYS = ["w_pistol","w_shotgun","w_rifle","w_flamer","w_launcher","w_melee","m_storm","m_ember","m_rime","m_void","m_tremor","m_thorn","m_phase","m_fire","m_arcane","m_nature","m_lightning","m_earth","t_lockpick","t_torch","t_rope","t_trap","k_basic","k_shadow","k_heavy","k_arcane","k_scout","k_medic","k_gunner","s_shield","a_helmet","a_vest","a_boots","gem_ruby","gem_sapphire","gem_amethyst","gem_onyx","gem_emerald","gem_topaz","c_bandage","c_medkit","c_cell_s","c_cell_l","c_stim","c_mana","c_mana_g","c_frag","c_flare","c_antidote","c_smoke","c_stun","c_incendiary","c_heartbloom","mt_scrap","mt_cloth","mt_bone","mt_fiber","mt_powder","mt_circuit","mt_crystal","mt_void","mt_heart_seed","mt_scrap_parts","mt_arcane_dust","mt_volatile_oil","mt_med","mt_kevlar","mt_std_parts","mt_rune_stone","mt_alloy","mt_prec_parts","mt_servo","mt_carbon","mt_master_parts","mt_ai","mt_titan","mt_relic","bp","bp_leg","a_light","a_shell","a_rifle","a_heavy","a_fuel","a_grenade","drone","key","key_hatch","mod_barrel","mod_magazine","mod_scope","mod_stock","mod_grip","mod_toolmod","rune","lore","credit"];

const CAT = {
  w_: { bg: '#6a7080', accent: '#ffd35a', shape: 'gun' },
  m_: { bg: '#6a3a8a', accent: '#c98cff', shape: 'orb' },
  t_: { bg: '#5a4a30', accent: '#c9a06a', shape: 'tool' },
  k_: { bg: '#3a4a5a', accent: '#7fe3ff', shape: 'kit' },
  s_: { bg: '#4a5060', accent: '#d8dde8', shape: 'shield' },
  a_helmet: { bg: '#5a5864', accent: '#b0b8c8', shape: 'helm' },
  a_vest: { bg: '#5a5864', accent: '#b0b8c8', shape: 'vest' },
  a_boots: { bg: '#5a5864', accent: '#b0b8c8', shape: 'boots' },
  gem_: { bg: '#2a1a40', accent: '#e8a3ff', shape: 'gem' },
  c_: { bg: '#4a3030', accent: '#ff8b8b', shape: 'consumable' },
  mt_: { bg: '#3a3428', accent: '#c9a06a', shape: 'mat' },
  bp: { bg: '#2a3040', accent: '#7fe3ff', shape: 'bp' },
  a_light: { bg: '#4a4030', accent: '#ffd35a', shape: 'ammo' },
  a_shell: { bg: '#4a3030', accent: '#ff8c5a', shape: 'ammo' },
  a_rifle: { bg: '#304030', accent: '#7dce6b', shape: 'ammo' },
  a_heavy: { bg: '#403028', accent: '#ffb469', shape: 'ammo' },
  a_fuel: { bg: '#403018', accent: '#ff8c5a', shape: 'ammo' },
  a_grenade: { bg: '#304028', accent: '#6a8a4a', shape: 'ammo' },
  drone: { bg: '#4a3050', accent: '#b06bff', shape: 'drone' },
  key: { bg: '#4a3a18', accent: '#d8b25a', shape: 'key' },
  mod_: { bg: '#303840', accent: '#9fa7b3', shape: 'mod' },
  rune: { bg: '#2a1840', accent: '#b06bff', shape: 'rune' },
  lore: { bg: '#3a3428', accent: '#e8e0d0', shape: 'lore' },
  credit: { bg: '#4a3a18', accent: '#d8b25a', shape: 'coin' },
};

function styleFor(key) {
  if (CAT[key]) return CAT[key];
  for (const p of Object.keys(CAT)) if (key.startsWith(p)) return CAT[p];
  return { bg: '#3a3546', accent: '#c9c6d4', shape: 'mat' };
}

const GEM_COLS = {
  gem_ruby: '#ff6b8a', gem_sapphire: '#5a8cff', gem_amethyst: '#b06bff',
  gem_onyx: '#4a4a55', gem_emerald: '#58c45e', gem_topaz: '#ffd35a',
};

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} key
 * @param {number} [ox]
 * @param {number} [oy]
 * @param {number} [size]
 */
export function drawIconKey(ctx, key, ox = 0, oy = 0, size = 12 * ART_SCALE) {
  const st = styleFor(key);
  const cx = ox + size / 2;
  const cy = oy + size / 2;
  const s = size / 12;
  // Transparent background — no bounding-box fill
  softShadow(ctx, ox + size * 0.15, oy + size * 0.7, size * 0.7, size * 0.22);

  if (st.shape === 'gun') {
    fillGrad(ctx, cx - 4 * s, cy - 2 * s, cx + 5 * s, cy + 2 * s, '#d8dde8', st.bg, '#2a2a34');
    fillRound(ctx, cx - 3.5 * s, cy - 1.4 * s, 6 * s, 2.8 * s, 0.6 * s, ctx.fillStyle, INK_WIDTH);
    fillRound(ctx, cx + 2 * s, cy - 0.6 * s, 3.5 * s, 1.2 * s, 0.3 * s, '#b0b8c8', DETAIL_WIDTH);
    fillRound(ctx, cx - 1 * s, cy + 1 * s, 1.6 * s, 2.5 * s, 0.3 * s, st.bg, DETAIL_WIDTH);
    detailLine(ctx, cx - 2 * s, cy, cx + 1 * s, cy, st.accent, DETAIL_WIDTH);
  } else if (st.shape === 'orb') {
    emissiveCore(ctx, cx, cy, 4 * s, st.accent, 0.9);
    const g = ctx.createRadialGradient(cx - s, cy - s, 0, cx, cy, 3.5 * s);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.4, st.accent); g.addColorStop(1, st.bg);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, 3.2 * s, 0, Math.PI * 2); ctx.fill(); strokeInk(ctx, INK_WIDTH);
  } else if (st.shape === 'tool') {
    fillRound(ctx, cx - 0.8 * s, cy - 4 * s, 1.6 * s, 8 * s, 0.4 * s, st.accent, INK_WIDTH);
    fillRound(ctx, cx - 2.5 * s, cy - 4 * s, 5 * s, 2 * s, 0.4 * s, st.bg, INK_WIDTH);
  } else if (st.shape === 'kit') {
    fillRound(ctx, cx - 4 * s, cy - 3.5 * s, 8 * s, 7 * s, s * 0.6, st.bg, INK_WIDTH);
    fillRound(ctx, cx - 2.5 * s, cy - 1.5 * s, 5 * s, 3 * s, 0.4 * s, st.accent, DETAIL_WIDTH);
  } else if (st.shape === 'shield') {
    poly(ctx, [[cx, cy - 4.5 * s], [cx + 4 * s, cy - 2 * s], [cx + 3 * s, cy + 3 * s], [cx, cy + 4.5 * s], [cx - 3 * s, cy + 3 * s], [cx - 4 * s, cy - 2 * s]], st.bg, INK_WIDTH);
    emissiveCore(ctx, cx, cy, 2 * s, st.accent, 0.5);
  } else if (st.shape === 'helm') {
    fillRound(ctx, cx - 4 * s, cy - 3 * s, 8 * s, 6 * s, s, st.bg, INK_WIDTH);
    fillRound(ctx, cx - 3 * s, cy - 0.5 * s, 6 * s, 2 * s, 0.3 * s, rgba('#000', 0.35), 0);
  } else if (st.shape === 'vest') {
    fillRound(ctx, cx - 4 * s, cy - 4 * s, 8 * s, 8 * s, s * 0.7, st.bg, INK_WIDTH);
    detailLine(ctx, cx, cy - 3 * s, cx, cy + 3 * s, st.accent, DETAIL_WIDTH);
  } else if (st.shape === 'boots') {
    fillRound(ctx, cx - 4 * s, cy - 1 * s, 3 * s, 4 * s, 0.5 * s, st.bg, INK_WIDTH);
    fillRound(ctx, cx + 1 * s, cy - 1 * s, 3 * s, 4 * s, 0.5 * s, st.bg, INK_WIDTH);
  } else if (st.shape === 'gem') {
    const col = GEM_COLS[key] || st.accent;
    emissiveCore(ctx, cx, cy, 3.5 * s, col, 0.7);
    poly(ctx, [[cx, cy - 4 * s], [cx + 3.2 * s, cy], [cx, cy + 4 * s], [cx - 3.2 * s, cy]], col, INK_WIDTH);
  } else if (st.shape === 'consumable') {
    if (key.includes('bandage') || key.includes('med')) {
      fillRound(ctx, cx - 3.5 * s, cy - 2 * s, 7 * s, 4 * s, 0.5 * s, '#e8e0d0', INK_WIDTH);
      fillRound(ctx, cx - 1 * s, cy - 3 * s, 2 * s, 6 * s, 0.2 * s, '#8c1f2e', 0);
      fillRound(ctx, cx - 3 * s, cy - 1 * s, 6 * s, 2 * s, 0.2 * s, '#8c1f2e', 0);
    } else if (key.includes('frag') || key.includes('grenade') || key.includes('incendiary') || key.includes('smoke') || key.includes('stun') || key.includes('flare')) {
      ellipseBody(ctx, cx, cy, 3 * s, 3.5 * s, st.bg);
      fillRound(ctx, cx - 1 * s, cy - 4 * s, 2 * s, 2 * s, 0.3 * s, st.accent, DETAIL_WIDTH);
    } else {
      fillRound(ctx, cx - 2.5 * s, cy - 3.5 * s, 5 * s, 7 * s, s * 0.5, st.bg, INK_WIDTH);
      emissiveCore(ctx, cx, cy - s, 1.5 * s, st.accent, 0.7);
    }
  } else if (st.shape === 'mat') {
    fillRound(ctx, cx - 3.5 * s, cy - 3 * s, 7 * s, 6 * s, 0.8 * s, st.bg, INK_WIDTH);
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = rgba(st.accent, 0.7);
      ctx.beginPath(); ctx.arc(cx - 1.5 * s + i * 1.5 * s, cy, 0.8 * s, 0, Math.PI * 2); ctx.fill();
    }
  } else if (st.shape === 'bp') {
    fillRound(ctx, cx - 4 * s, cy - 4.5 * s, 8 * s, 9 * s, 0.5 * s, '#e8e0d0', INK_WIDTH);
    detailLine(ctx, cx - 2.5 * s, cy - 2 * s, cx + 2.5 * s, cy - 2 * s, st.accent, DETAIL_WIDTH);
    detailLine(ctx, cx - 2.5 * s, cy, cx + 1.5 * s, cy, '#8a8090', DETAIL_WIDTH);
    detailLine(ctx, cx - 2.5 * s, cy + 2 * s, cx + 2 * s, cy + 2 * s, '#8a8090', DETAIL_WIDTH);
    if (key.includes('leg')) emissiveCore(ctx, cx + 2.5 * s, cy - 3 * s, 1.5 * s, '#ffd35a', 0.9);
  } else if (st.shape === 'ammo') {
    fillRound(ctx, cx - 2 * s, cy - 4 * s, 4 * s, 8 * s, 0.6 * s, st.accent, INK_WIDTH);
    fillRound(ctx, cx - 1.5 * s, cy - 4.5 * s, 3 * s, 1.5 * s, 0.3 * s, '#d8dde8', DETAIL_WIDTH);
  } else if (st.shape === 'drone') {
    ellipseBody(ctx, cx, cy, 3.5 * s, 2.5 * s, st.bg);
    emissiveCore(ctx, cx, cy, 1.5 * s, st.accent, 1);
  } else if (st.shape === 'key') {
    fillRound(ctx, cx - 0.7 * s, cy - 1 * s, 4 * s, 1.5 * s, 0.4 * s, st.accent, INK_WIDTH);
    ctx.beginPath(); ctx.arc(cx - 1.5 * s, cy, 2 * s, 0, Math.PI * 2);
    ctx.fillStyle = st.accent; ctx.fill(); strokeInk(ctx, INK_WIDTH);
  } else if (st.shape === 'mod') {
    fillRound(ctx, cx - 3.5 * s, cy - 3.5 * s, 7 * s, 7 * s, 0.8 * s, st.bg, INK_WIDTH);
    prepStroke(ctx, DETAIL_WIDTH, st.accent);
    ctx.beginPath(); ctx.arc(cx, cy, 2 * s, 0, Math.PI * 2); ctx.stroke();
  } else if (st.shape === 'rune') {
    emissiveCore(ctx, cx, cy, 4 * s, st.accent, 0.7);
    poly(ctx, [[cx, cy - 3.5 * s], [cx + 3 * s, cy], [cx, cy + 3.5 * s], [cx - 3 * s, cy]], rgba(st.accent, 0.5), INK_WIDTH);
  } else if (st.shape === 'lore') {
    fillRound(ctx, cx - 3.5 * s, cy - 4 * s, 7 * s, 8 * s, 0.4 * s, '#e8e0d0', INK_WIDTH);
    detailLine(ctx, cx - 2 * s, cy - 1.5 * s, cx + 2 * s, cy - 1.5 * s, '#8a8090', 1);
    detailLine(ctx, cx - 2 * s, cy, cx + 1.5 * s, cy, '#8a8090', 1);
  } else if (st.shape === 'coin') {
    ellipseBody(ctx, cx, cy, 4 * s, 4 * s, st.accent);
    prepStroke(ctx, DETAIL_WIDTH, '#8a6020');
    ctx.beginPath(); ctx.arc(cx, cy, 2.2 * s, 0, Math.PI * 2); ctx.stroke();
  } else {
    fillRound(ctx, cx - 3.5 * s, cy - 3.5 * s, 7 * s, 7 * s, s, st.bg, INK_WIDTH);
  }
  rimHighlight(ctx, cx - s, cy - s, 3 * s, 3 * s, 0.22);
}

/** @type {Record<string, Function>} */
export const ICON_DRAWERS = {};
for (const key of ICON_KEYS) {
  ICON_DRAWERS[`icon_${key}`] = (ctx, opts = {}) => {
    const size = (opts.w || 12) * ART_SCALE;
    drawIconKey(ctx, key, opts.ox || 0, opts.oy || 0, size);
  };
}
ICON_DRAWERS.icons = (ctx, opts = {}) => {
  const frame = opts.frame || 0;
  const key = ICON_KEYS[frame] || ICON_KEYS[0];
  const size = 12 * ART_SCALE;
  drawIconKey(ctx, key, opts.ox || 0, opts.oy || 0, size);
};
