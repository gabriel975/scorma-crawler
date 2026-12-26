// @ts-check
/**
 * Dark-gothic stash / inventory icons — distinct silhouettes + painted material texture.
 * Weathered blued steel, dark wood stocks, faceted gems, crimson glass flasks, brass clips.
 */
import {
  ART_SCALE, INK, INK_WIDTH, DETAIL_WIDTH, GOTHIC, rgba, prepStroke, softShadow,
  rimHighlight, emissiveCore, fillGrad, fillRound, strokeInk, detailLine,
  poly, ellipseBody, hatchGrain,
} from './common.js';

export const ICON_KEYS = ["w_pistol","w_shotgun","w_rifle","w_flamer","w_launcher","w_melee","m_storm","m_ember","m_rime","m_void","m_tremor","m_thorn","m_phase","m_fire","m_arcane","m_nature","m_lightning","m_earth","t_lockpick","t_torch","t_rope","t_trap","k_basic","k_shadow","k_heavy","k_arcane","k_scout","k_medic","k_gunner","s_shield","a_helmet","a_vest","a_boots","gem_ruby","gem_sapphire","gem_amethyst","gem_onyx","gem_emerald","gem_topaz","c_bandage","c_medkit","c_cell_s","c_cell_l","c_stim","c_mana","c_mana_g","c_frag","c_flare","c_antidote","c_smoke","c_stun","c_incendiary","c_heartbloom","mt_scrap","mt_cloth","mt_bone","mt_fiber","mt_powder","mt_circuit","mt_crystal","mt_void","mt_heart_seed","mt_scrap_parts","mt_arcane_dust","mt_volatile_oil","mt_med","mt_kevlar","mt_std_parts","mt_rune_stone","mt_alloy","mt_prec_parts","mt_servo","mt_carbon","mt_master_parts","mt_ai","mt_titan","mt_relic","bp","bp_leg","a_light","a_shell","a_rifle","a_heavy","a_fuel","a_grenade","drone","key","key_hatch","mod_barrel","mod_magazine","mod_scope","mod_stock","mod_grip","mod_toolmod","rune","lore","credit"];

const GEM_COLS = {
  gem_ruby: '#8c2840', gem_sapphire: '#3a5a9a', gem_amethyst: '#6a3a8a',
  gem_onyx: '#2a2a32', gem_emerald: '#2a6a38', gem_topaz: GOTHIC.brassHi,
};

const MAGIC_COLS = {
  m_storm: '#4a7088', m_ember: '#8a4030', m_rime: '#6a90b0', m_void: '#3a2048',
  m_tremor: '#6a5a30', m_thorn: '#3a5a30', m_phase: '#5a3a7a', m_fire: '#a84828',
  m_arcane: '#6a4a90', m_nature: '#4a7a38', m_lightning: '#c9a04a', m_earth: '#5a4830',
};

/** Stable hash for slight per-key variation when using shared drawers. */
function keyHash(key) {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function bluedSteel(ctx, x0, y0, x1, y1) {
  fillGrad(ctx, x0, y0, x1, y1, GOTHIC.ironHi, '#3a4858', GOTHIC.obsidian);
}

function darkWood(ctx, x0, y0, x1, y1) {
  fillGrad(ctx, x0, y0, x1, y1, '#6a4830', '#3a2818', '#1a1008');
}

/** Distinct weapon silhouettes */
function drawWeapon(ctx, key, cx, cy, s) {
  softShadow(ctx, cx - 4 * s, cy + 2 * s, 8 * s, 2.5 * s);
  if (key === 'w_pistol') {
    bluedSteel(ctx, cx - 3 * s, cy - 2 * s, cx + 4 * s, cy + 2 * s);
    poly(ctx, [
      [cx - 2.5 * s, cy - 1.0 * s],
      [cx + 2.8 * s, cy - 1.2 * s],
      [cx + 3.5 * s, cy - 0.3 * s],
      [cx + 2.5 * s, cy + 0.5 * s],
      [cx - 0.5 * s, cy + 0.6 * s],
      [cx - 1.5 * s, cy + 2.8 * s],
      [cx - 2.8 * s, cy + 2.6 * s],
      [cx - 2.0 * s, cy + 0.5 * s],
    ], ctx.fillStyle, INK_WIDTH);
    darkWood(ctx, cx - 2.5 * s, cy + 0.3 * s, cx - 0.5 * s, cy + 3 * s);
    fillRound(ctx, cx - 2.2 * s, cy + 0.5 * s, 1.4 * s, 2.4 * s, 0.25 * s, ctx.fillStyle, DETAIL_WIDTH);
    detailLine(ctx, cx - 1.5 * s, cy - 0.4 * s, cx + 2.2 * s, cy - 0.5 * s, GOTHIC.brass, DETAIL_WIDTH * 0.7);
  } else if (key === 'w_shotgun') {
    bluedSteel(ctx, cx - 5 * s, cy - 2 * s, cx + 5 * s, cy + 2 * s);
    // Double barrel
    fillRound(ctx, cx - 1.5 * s, cy - 1.5 * s, 5.5 * s, 1.0 * s, 0.25 * s, ctx.fillStyle, INK_WIDTH);
    fillRound(ctx, cx - 1.5 * s, cy - 0.3 * s, 5.5 * s, 1.0 * s, 0.25 * s, GOTHIC.iron, INK_WIDTH);
    darkWood(ctx, cx - 4 * s, cy - 1 * s, cx, cy + 3 * s);
    poly(ctx, [
      [cx - 3.8 * s, cy - 0.8 * s],
      [cx - 1.2 * s, cy - 1.0 * s],
      [cx - 1.0 * s, cy + 0.8 * s],
      [cx - 2.5 * s, cy + 2.8 * s],
      [cx - 3.8 * s, cy + 2.5 * s],
    ], ctx.fillStyle, INK_WIDTH);
    fillRound(ctx, cx + 3.5 * s, cy - 1.3 * s, 1.2 * s, 2.2 * s, 0.2 * s, GOTHIC.brassDark, DETAIL_WIDTH);
  } else if (key === 'w_rifle') {
    bluedSteel(ctx, cx - 5 * s, cy - 2 * s, cx + 5 * s, cy + 2 * s);
    fillRound(ctx, cx - 2 * s, cy - 0.7 * s, 6.5 * s, 1.15 * s, 0.25 * s, ctx.fillStyle, INK_WIDTH);
    darkWood(ctx, cx - 4.5 * s, cy - 1 * s, cx + 1 * s, cy + 2 * s);
    fillRound(ctx, cx - 4.2 * s, cy - 0.3 * s, 3.5 * s, 1.6 * s, 0.3 * s, ctx.fillStyle, DETAIL_WIDTH);
    // Scope
    fillRound(ctx, cx + 0.5 * s, cy - 1.8 * s, 2.2 * s, 0.9 * s, 0.2 * s, GOTHIC.ironDark, DETAIL_WIDTH);
    fillRound(ctx, cx - 1.5 * s, cy + 0.8 * s, 1.2 * s, 2.0 * s, 0.2 * s, GOTHIC.leatherDark, DETAIL_WIDTH);
    detailLine(ctx, cx - 1 * s, cy - 0.2 * s, cx + 4 * s, cy - 0.2 * s, rgba(GOTHIC.brassHi, 0.45), DETAIL_WIDTH * 0.6);
  } else if (key === 'w_flamer') {
    fillGrad(ctx, cx - 4 * s, cy - 3 * s, cx + 4 * s, cy + 3 * s, '#8a4830', '#4a2818', '#1a1008');
    // Tank + nozzle
    ellipseBody(ctx, cx - 1.2 * s, cy + 0.3 * s, 2.4 * s, 3.0 * s, ctx.fillStyle);
    fillRound(ctx, cx + 0.8 * s, cy - 0.6 * s, 3.5 * s, 1.4 * s, 0.3 * s, GOTHIC.iron, INK_WIDTH);
    fillRound(ctx, cx + 3.8 * s, cy - 1.0 * s, 1.4 * s, 2.2 * s, 0.25 * s, GOTHIC.brass, DETAIL_WIDTH);
    emissiveCore(ctx, cx + 4.5 * s, cy, 1.3 * s, '#c45a2e', 0.7);
    for (const dy of [-1.2, 0, 1.2]) {
      detailLine(ctx, cx - 2.5 * s, cy + dy * s, cx + 0.2 * s, cy + dy * s, rgba('#000', 0.35), DETAIL_WIDTH);
    }
  } else if (key === 'w_launcher') {
    bluedSteel(ctx, cx - 4 * s, cy - 3 * s, cx + 4 * s, cy + 3 * s);
    // Tube launcher
    fillRound(ctx, cx - 3.5 * s, cy - 1.4 * s, 7.0 * s, 2.8 * s, 0.9 * s, ctx.fillStyle, INK_WIDTH);
    fillRound(ctx, cx - 4.0 * s, cy - 1.7 * s, 1.2 * s, 3.4 * s, 0.3 * s, GOTHIC.ironDark, DETAIL_WIDTH);
    fillRound(ctx, cx + 2.8 * s, cy - 1.7 * s, 1.2 * s, 3.4 * s, 0.3 * s, GOTHIC.ironDark, DETAIL_WIDTH);
    darkWood(ctx, cx - 1 * s, cy + 1 * s, cx + 1.5 * s, cy + 3.5 * s);
    fillRound(ctx, cx - 0.6 * s, cy + 1.2 * s, 1.4 * s, 2.2 * s, 0.25 * s, ctx.fillStyle, DETAIL_WIDTH);
    detailLine(ctx, cx - 2 * s, cy, cx + 2 * s, cy, GOTHIC.brass, DETAIL_WIDTH);
  } else {
    // Melee — gothic cleaver / axe
    bluedSteel(ctx, cx - 3 * s, cy - 4 * s, cx + 4 * s, cy + 3 * s);
    poly(ctx, [
      [cx - 0.5 * s, cy - 3.5 * s],
      [cx + 3.5 * s, cy - 2.5 * s],
      [cx + 3.8 * s, cy + 0.5 * s],
      [cx + 1.5 * s, cy + 1.2 * s],
      [cx - 0.3 * s, cy - 0.5 * s],
    ], ctx.fillStyle, INK_WIDTH);
    darkWood(ctx, cx - 1 * s, cy - 1 * s, cx + 1 * s, cy + 4 * s);
    fillRound(ctx, cx - 0.55 * s, cy - 0.8 * s, 1.1 * s, 5.0 * s, 0.3 * s, ctx.fillStyle, INK_WIDTH);
    detailLine(ctx, cx + 0.5 * s, cy - 2.5 * s, cx + 3.0 * s, cy - 1.5 * s, rgba(GOTHIC.ironHi, 0.5), DETAIL_WIDTH);
  }
  hatchGrain(ctx, cx - 4 * s, cy - 3 * s, 8 * s, 7 * s, 0.08, 2.5);
  rimHighlight(ctx, cx - s, cy - s, 2.5 * s, 2.5 * s, 0.18);
}

/** Distinct magic orbs — unique rune cut per school */
function drawMagic(ctx, key, cx, cy, s) {
  const col = MAGIC_COLS[key] || '#6a4a90';
  softShadow(ctx, cx - 3 * s, cy + 2 * s, 6 * s, 2 * s);
  emissiveCore(ctx, cx, cy, 4 * s, col, 0.55);
  const h = keyHash(key);
  const cut = h % 5;
  if (cut === 0) {
    // Hex crystal
    poly(ctx, [
      [cx, cy - 3.8 * s], [cx + 2.8 * s, cy - 1.5 * s], [cx + 2.2 * s, cy + 2.5 * s],
      [cx, cy + 3.6 * s], [cx - 2.2 * s, cy + 2.5 * s], [cx - 2.8 * s, cy - 1.5 * s],
    ], col, INK_WIDTH);
  } else if (cut === 1) {
    // Diamond
    poly(ctx, [[cx, cy - 3.8 * s], [cx + 3.2 * s, cy], [cx, cy + 3.8 * s], [cx - 3.2 * s, cy]], col, INK_WIDTH);
  } else if (cut === 2) {
    // Crescent (two arcs, no composite — works on Node stub)
    ctx.beginPath();
    ctx.arc(cx, cy, 3.2 * s, -0.6, Math.PI + 0.6);
    ctx.arc(cx + 1.1 * s, cy, 2.2 * s, Math.PI + 0.4, -0.4, true);
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.fill();
    strokeInk(ctx, INK_WIDTH);
  } else if (cut === 3) {
    // Spiked star
    const pts = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
      const r = i % 2 ? 2.0 * s : 3.6 * s;
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    poly(ctx, pts, col, INK_WIDTH);
  } else {
    // Triangle tablet
    poly(ctx, [
      [cx, cy - 3.6 * s], [cx + 3.2 * s, cy + 2.8 * s], [cx - 3.2 * s, cy + 2.8 * s],
    ], col, INK_WIDTH);
  }
  // Inner rune mark unique-ish
  prepStroke(ctx, DETAIL_WIDTH, rgba('#ffffff', 0.55));
  ctx.beginPath();
  if (h % 3 === 0) {
    ctx.moveTo(cx - 1.2 * s, cy); ctx.lineTo(cx + 1.2 * s, cy);
    ctx.moveTo(cx, cy - 1.2 * s); ctx.lineTo(cx, cy + 1.2 * s);
  } else if (h % 3 === 1) {
    ctx.arc(cx, cy, 1.3 * s, 0.2, Math.PI * 1.6);
  } else {
    ctx.moveTo(cx - 1 * s, cy + 0.8 * s);
    ctx.lineTo(cx, cy - 1.2 * s);
    ctx.lineTo(cx + 1 * s, cy + 0.8 * s);
  }
  ctx.stroke();
  hatchGrain(ctx, cx - 3.5 * s, cy - 3.5 * s, 7 * s, 7 * s, 0.07, 2.5);
}

function drawGem(ctx, key, cx, cy, s) {
  const col = GEM_COLS[key] || '#6a3a8a';
  softShadow(ctx, cx - 3 * s, cy + 2 * s, 6 * s, 2 * s);
  emissiveCore(ctx, cx, cy, 3.2 * s, col, 0.5);
  // Distinct gem cuts
  if (key === 'gem_ruby') {
    // Brilliant round
    poly(ctx, [
      [cx, cy - 3.6 * s], [cx + 1.8 * s, cy - 1.8 * s], [cx + 3.0 * s, cy],
      [cx + 1.8 * s, cy + 1.8 * s], [cx, cy + 3.6 * s], [cx - 1.8 * s, cy + 1.8 * s],
      [cx - 3.0 * s, cy], [cx - 1.8 * s, cy - 1.8 * s],
    ], col, INK_WIDTH);
  } else if (key === 'gem_sapphire') {
    // Emerald cut (rect)
    poly(ctx, [
      [cx - 2.8 * s, cy - 2.0 * s], [cx + 2.8 * s, cy - 2.0 * s],
      [cx + 3.2 * s, cy], [cx + 2.8 * s, cy + 2.0 * s],
      [cx - 2.8 * s, cy + 2.0 * s], [cx - 3.2 * s, cy],
    ], col, INK_WIDTH);
  } else if (key === 'gem_amethyst') {
    // Marquise
    poly(ctx, [
      [cx, cy - 4.0 * s], [cx + 2.2 * s, cy - 0.5 * s], [cx + 2.2 * s, cy + 0.5 * s],
      [cx, cy + 4.0 * s], [cx - 2.2 * s, cy + 0.5 * s], [cx - 2.2 * s, cy - 0.5 * s],
    ], col, INK_WIDTH);
  } else if (key === 'gem_onyx') {
    // Cabochon oval
    ellipseBody(ctx, cx, cy, 2.8 * s, 3.4 * s, col);
  } else if (key === 'gem_emerald') {
    // Hexagon
    const pts = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
      pts.push([cx + Math.cos(a) * 3.2 * s, cy + Math.sin(a) * 3.2 * s]);
    }
    poly(ctx, pts, col, INK_WIDTH);
  } else {
    // Topaz — kite
    poly(ctx, [
      [cx, cy - 3.8 * s], [cx + 2.6 * s, cy - 0.5 * s], [cx, cy + 3.5 * s], [cx - 2.6 * s, cy - 0.5 * s],
    ], col, INK_WIDTH);
  }
  // Facet highlight
  prepStroke(ctx, DETAIL_WIDTH, rgba('#ffffff', 0.45));
  ctx.beginPath();
  ctx.moveTo(cx - 1.2 * s, cy - 0.5 * s);
  ctx.lineTo(cx, cy - 2.2 * s);
  ctx.lineTo(cx + 0.8 * s, cy - 0.3 * s);
  ctx.stroke();
  hatchGrain(ctx, cx - 3 * s, cy - 3 * s, 6 * s, 6 * s, 0.06, 2.5);
}

function drawConsumable(ctx, key, cx, cy, s) {
  softShadow(ctx, cx - 3 * s, cy + 2.5 * s, 6 * s, 2 * s);
  if (key === 'c_bandage') {
    fillRound(ctx, cx - 3.5 * s, cy - 2 * s, 7 * s, 4 * s, 0.5 * s, '#e8e0d0', INK_WIDTH);
    fillRound(ctx, cx - 1 * s, cy - 3 * s, 2 * s, 6 * s, 0.2 * s, '#8c1f2e', 0);
    fillRound(ctx, cx - 3 * s, cy - 1 * s, 6 * s, 2 * s, 0.2 * s, '#8c1f2e', 0);
  } else if (key === 'c_medkit') {
    fillRound(ctx, cx - 3.8 * s, cy - 3.2 * s, 7.6 * s, 6.4 * s, 0.5 * s, '#e8e0d0', INK_WIDTH);
    fillRound(ctx, cx - 3.5 * s, cy - 2.9 * s, 7 * s, 5.8 * s, 0.4 * s, '#c8b8a0', DETAIL_WIDTH);
    fillRound(ctx, cx - 0.7 * s, cy - 2.5 * s, 1.4 * s, 5 * s, 0.15 * s, '#8c1f2e', 0);
    fillRound(ctx, cx - 2.5 * s, cy - 0.7 * s, 5 * s, 1.4 * s, 0.15 * s, '#8c1f2e', 0);
  } else if (key.includes('mana') || key === 'c_stim' || key === 'c_antidote' || key === 'c_heartbloom') {
    // Crimson / colored glass healing flask — distinct bottle shapes
    const glass = key.includes('mana') ? '#3a5a9a' : key === 'c_stim' ? '#8a4030'
      : key === 'c_antidote' ? '#3a6a40' : '#6a2848';
    fillGrad(ctx, cx - 2.5 * s, cy - 4 * s, cx + 2.5 * s, cy + 4 * s, rgba('#ffffff', 0.35), glass, '#1a1020');
    if (key === 'c_mana_g') {
      // Tall decanter
      poly(ctx, [
        [cx - 1.2 * s, cy - 3.5 * s], [cx + 1.2 * s, cy - 3.5 * s],
        [cx + 2.4 * s, cy + 0.5 * s], [cx + 1.8 * s, cy + 3.5 * s],
        [cx - 1.8 * s, cy + 3.5 * s], [cx - 2.4 * s, cy + 0.5 * s],
      ], ctx.fillStyle, INK_WIDTH);
    } else if (key === 'c_stim') {
      // Syringe-like vial
      fillRound(ctx, cx - 1.2 * s, cy - 3.5 * s, 2.4 * s, 6.5 * s, 0.4 * s, ctx.fillStyle, INK_WIDTH);
      fillRound(ctx, cx - 1.8 * s, cy - 4.0 * s, 3.6 * s, 1.0 * s, 0.25 * s, GOTHIC.iron, DETAIL_WIDTH);
    } else {
      // Round-bottom flask
      fillRound(ctx, cx - 1.5 * s, cy - 3.8 * s, 3.0 * s, 2.5 * s, 0.4 * s, ctx.fillStyle, INK_WIDTH);
      ctx.beginPath();
      ctx.ellipse(cx, cy + 1.2 * s, 2.6 * s, 2.8 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      strokeInk(ctx, INK_WIDTH);
    }
    fillRound(ctx, cx - 1.0 * s, cy - 4.2 * s, 2.0 * s, 0.9 * s, 0.2 * s, GOTHIC.cork || '#6a4830', DETAIL_WIDTH);
    prepStroke(ctx, DETAIL_WIDTH, rgba('#ffffff', 0.4));
    ctx.beginPath();
    ctx.moveTo(cx - 1.2 * s, cy - 1 * s);
    ctx.quadraticCurveTo(cx - 1.5 * s, cy + 1 * s, cx - 0.5 * s, cy + 2.5 * s);
    ctx.stroke();
  } else if (key === 'c_cell_s' || key === 'c_cell_l') {
    const tall = key === 'c_cell_l';
    fillGrad(ctx, cx - 2 * s, cy - 4 * s, cx + 2 * s, cy + 4 * s, '#6a90b0', '#2a4050', '#0a1818');
    fillRound(ctx, cx - (tall ? 1.6 : 2.0) * s, cy - (tall ? 4 : 3) * s, (tall ? 3.2 : 4) * s, (tall ? 8 : 6) * s, 0.5 * s, ctx.fillStyle, INK_WIDTH);
    emissiveCore(ctx, cx, cy, 1.5 * s, '#7fe3ff', 0.6);
  } else if (key === 'c_frag' || key === 'c_incendiary' || key === 'c_smoke' || key === 'c_stun' || key === 'c_flare') {
    const body = key === 'c_frag' ? '#3a4030' : key === 'c_incendiary' ? '#6a3020'
      : key === 'c_smoke' ? '#4a4850' : key === 'c_stun' ? '#3a5060' : '#8a6030';
    if (key === 'c_frag') {
      // Pineapple grenade
      ellipseBody(ctx, cx, cy + 0.3 * s, 2.6 * s, 3.2 * s, body);
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
          detailLine(ctx, cx - 1.8 * s + c * 1.2 * s, cy - 1.5 * s + r * 1.5 * s,
            cx - 1.8 * s + c * 1.2 * s + 0.8 * s, cy - 1.5 * s + r * 1.5 * s + 0.8 * s, rgba('#000', 0.35), DETAIL_WIDTH * 0.6);
        }
      }
      fillRound(ctx, cx - 0.7 * s, cy - 3.5 * s, 1.4 * s, 1.5 * s, 0.25 * s, GOTHIC.iron, DETAIL_WIDTH);
    } else if (key === 'c_flare') {
      fillRound(ctx, cx - 0.9 * s, cy - 3.5 * s, 1.8 * s, 7 * s, 0.4 * s, body, INK_WIDTH);
      emissiveCore(ctx, cx, cy - 3.8 * s, 1.5 * s, '#c9a04a', 0.8);
    } else {
      ellipseBody(ctx, cx, cy, 2.8 * s, 3.4 * s, body);
      fillRound(ctx, cx - 0.8 * s, cy - 4 * s, 1.6 * s, 1.8 * s, 0.3 * s, GOTHIC.brass, DETAIL_WIDTH);
    }
  } else {
    fillRound(ctx, cx - 2.5 * s, cy - 3.5 * s, 5 * s, 7 * s, s * 0.5, GOTHIC.crimson, INK_WIDTH);
    emissiveCore(ctx, cx, cy - s, 1.5 * s, GOTHIC.crimsonHi, 0.7);
  }
  hatchGrain(ctx, cx - 3.5 * s, cy - 3.5 * s, 7 * s, 7 * s, 0.07, 2.5);
}

function drawAmmo(ctx, key, cx, cy, s) {
  softShadow(ctx, cx - 3 * s, cy + 2.5 * s, 6 * s, 2 * s);
  if (key === 'a_light') {
    // Brass pistol clip
    fillGrad(ctx, cx - 2 * s, cy - 4 * s, cx + 2 * s, cy + 4 * s, GOTHIC.brassHi, GOTHIC.brass, GOTHIC.brassDark);
    fillRound(ctx, cx - 1.6 * s, cy - 3.8 * s, 3.2 * s, 7.5 * s, 0.4 * s, ctx.fillStyle, INK_WIDTH);
    for (let i = 0; i < 4; i++) {
      detailLine(ctx, cx - 1.2 * s, cy - 2.5 * s + i * 1.5 * s, cx + 1.2 * s, cy - 2.5 * s + i * 1.5 * s, rgba('#000', 0.3), DETAIL_WIDTH);
    }
  } else if (key === 'a_shell') {
    // Shotgun shell
    fillGrad(ctx, cx - 2 * s, cy - 4 * s, cx + 2 * s, cy + 4 * s, '#c84830', '#6a2018', '#2a1008');
    fillRound(ctx, cx - 1.5 * s, cy - 2.5 * s, 3.0 * s, 5.5 * s, 0.5 * s, ctx.fillStyle, INK_WIDTH);
    fillRound(ctx, cx - 1.5 * s, cy - 3.8 * s, 3.0 * s, 1.5 * s, 0.3 * s, GOTHIC.brass, DETAIL_WIDTH);
  } else if (key === 'a_rifle') {
    // Rifle stripper clip
    fillGrad(ctx, cx - 2 * s, cy - 4 * s, cx + 2 * s, cy + 4 * s, GOTHIC.ironHi, '#3a5038', GOTHIC.obsidian);
    fillRound(ctx, cx - 1.3 * s, cy - 4 * s, 2.6 * s, 8 * s, 0.35 * s, ctx.fillStyle, INK_WIDTH);
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = GOTHIC.brass;
      ctx.beginPath();
      ctx.ellipse(cx, cy - 3 * s + i * 1.4 * s, 0.7 * s, 0.4 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (key === 'a_heavy') {
    // Heavy belt links
    for (let i = 0; i < 3; i++) {
      fillRound(ctx, cx - 2.5 * s + i * 0.3 * s, cy - 3.5 * s + i * 2.2 * s, 4.5 * s, 1.8 * s, 0.4 * s, GOTHIC.brassDark, INK_WIDTH);
      ctx.fillStyle = GOTHIC.brass;
      ctx.beginPath();
      ctx.arc(cx + 1.5 * s, cy - 2.6 * s + i * 2.2 * s, 0.55 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (key === 'a_fuel') {
    // Fuel canister
    fillGrad(ctx, cx - 3 * s, cy - 4 * s, cx + 3 * s, cy + 4 * s, '#8a4830', '#4a2810', '#1a1008');
    fillRound(ctx, cx - 2.5 * s, cy - 3 * s, 5 * s, 6.5 * s, 0.6 * s, ctx.fillStyle, INK_WIDTH);
    fillRound(ctx, cx - 1 * s, cy - 4.2 * s, 2 * s, 1.5 * s, 0.3 * s, GOTHIC.iron, DETAIL_WIDTH);
    detailLine(ctx, cx - 1.5 * s, cy - 1 * s, cx + 1.5 * s, cy - 1 * s, '#c45a2e', DETAIL_WIDTH);
  } else {
    // Grenade ammo pouch
    fillRound(ctx, cx - 3 * s, cy - 2.5 * s, 6 * s, 5 * s, 0.7 * s, '#2a3820', INK_WIDTH);
    ellipseBody(ctx, cx, cy, 1.8 * s, 2.0 * s, '#3a5030');
  }
  hatchGrain(ctx, cx - 3 * s, cy - 4 * s, 6 * s, 8 * s, 0.07, 2.5);
}

function drawArmor(ctx, key, cx, cy, s) {
  softShadow(ctx, cx - 3.5 * s, cy + 2.5 * s, 7 * s, 2 * s);
  if (key === 'a_helmet') {
    fillGrad(ctx, cx - 4 * s, cy - 3 * s, cx + 4 * s, cy + 3 * s, GOTHIC.ironHi, GOTHIC.iron, GOTHIC.obsidian);
    poly(ctx, [
      [cx - 3.5 * s, cy + 1.5 * s],
      [cx - 3.8 * s, cy - 1.0 * s],
      [cx - 1.5 * s, cy - 3.2 * s],
      [cx + 1.5 * s, cy - 3.2 * s],
      [cx + 3.8 * s, cy - 1.0 * s],
      [cx + 3.5 * s, cy + 1.5 * s],
      [cx, cy + 2.2 * s],
    ], ctx.fillStyle, INK_WIDTH);
    fillRound(ctx, cx - 2.5 * s, cy - 0.3 * s, 5 * s, 1.2 * s, 0.25 * s, rgba('#000', 0.55), 0);
    hatchGrain(ctx, cx - 3.5 * s, cy - 3 * s, 7 * s, 5 * s, 0.1, 2.8);
  } else if (key === 'a_vest') {
    fillGrad(ctx, cx - 4 * s, cy - 4 * s, cx + 4 * s, cy + 4 * s, GOTHIC.ironHi, GOTHIC.leather, GOTHIC.obsidian);
    poly(ctx, [
      [cx - 3.5 * s, cy - 3.5 * s],
      [cx - 2.0 * s, cy - 4.0 * s],
      [cx + 2.0 * s, cy - 4.0 * s],
      [cx + 3.5 * s, cy - 3.5 * s],
      [cx + 3.2 * s, cy + 3.5 * s],
      [cx + 1.0 * s, cy + 4.0 * s],
      [cx - 1.0 * s, cy + 4.0 * s],
      [cx - 3.2 * s, cy + 3.5 * s],
    ], ctx.fillStyle, INK_WIDTH);
    detailLine(ctx, cx, cy - 3 * s, cx, cy + 3 * s, GOTHIC.brass, DETAIL_WIDTH);
    for (const dy of [-1.5, 0.5, 2.5]) {
      detailLine(ctx, cx - 2.5 * s, cy + dy * s, cx + 2.5 * s, cy + dy * s, rgba('#000', 0.3), DETAIL_WIDTH);
    }
  } else if (key === 'a_boots') {
    darkWood(ctx, cx - 4 * s, cy - 2 * s, cx + 4 * s, cy + 4 * s);
    for (const dx of [-2.5, 1.0]) {
      poly(ctx, [
        [cx + dx * s, cy - 2.0 * s],
        [cx + dx * s + 2.2 * s, cy - 2.0 * s],
        [cx + dx * s + 2.5 * s, cy + 3.5 * s],
        [cx + dx * s - 0.3 * s, cy + 3.5 * s],
      ], GOTHIC.leatherDark, INK_WIDTH);
      fillRound(ctx, cx + dx * s - 0.3 * s, cy + 2.5 * s, 2.8 * s, 1.2 * s, 0.3 * s, GOTHIC.obsidian, DETAIL_WIDTH);
    }
  } else {
    // s_shield
    fillGrad(ctx, cx - 4 * s, cy - 4 * s, cx + 4 * s, cy + 4 * s, GOTHIC.ironHi, GOTHIC.iron, GOTHIC.obsidian);
    poly(ctx, [
      [cx, cy - 4.2 * s], [cx + 3.8 * s, cy - 2.0 * s], [cx + 3.2 * s, cy + 2.5 * s],
      [cx, cy + 4.2 * s], [cx - 3.2 * s, cy + 2.5 * s], [cx - 3.8 * s, cy - 2.0 * s],
    ], ctx.fillStyle, INK_WIDTH);
    detailLine(ctx, cx, cy - 3 * s, cx, cy + 3 * s, GOTHIC.crimson, DETAIL_WIDTH);
    hatchGrain(ctx, cx - 3.5 * s, cy - 3.5 * s, 7 * s, 7 * s, 0.1, 2.8);
  }
}

function drawTool(ctx, key, cx, cy, s) {
  softShadow(ctx, cx - 3 * s, cy + 2.5 * s, 6 * s, 2 * s);
  if (key === 't_lockpick') {
    fillGrad(ctx, cx - 1 * s, cy - 4 * s, cx + 1 * s, cy + 4 * s, GOTHIC.ironHi, GOTHIC.iron, GOTHIC.obsidian);
    fillRound(ctx, cx - 0.5 * s, cy - 3.5 * s, 1.0 * s, 6.5 * s, 0.3 * s, ctx.fillStyle, INK_WIDTH);
    poly(ctx, [
      [cx - 0.5 * s, cy + 2.8 * s],
      [cx + 2.0 * s, cy + 3.5 * s],
      [cx + 1.5 * s, cy + 4.0 * s],
      [cx - 0.5 * s, cy + 3.5 * s],
    ], GOTHIC.ironHi, DETAIL_WIDTH);
  } else if (key === 't_torch') {
    darkWood(ctx, cx - 1 * s, cy - 1 * s, cx + 1 * s, cy + 4 * s);
    fillRound(ctx, cx - 0.7 * s, cy - 0.5 * s, 1.4 * s, 5 * s, 0.35 * s, ctx.fillStyle, INK_WIDTH);
    emissiveCore(ctx, cx, cy - 3 * s, 2.5 * s, '#c45a2e', 0.75);
    poly(ctx, [
      [cx - 1.8 * s, cy - 2.0 * s],
      [cx, cy - 4.5 * s],
      [cx + 1.8 * s, cy - 2.0 * s],
      [cx + 0.8 * s, cy - 1.2 * s],
      [cx - 0.8 * s, cy - 1.2 * s],
    ], '#8a4030', INK_WIDTH);
  } else if (key === 't_rope') {
    fillGrad(ctx, cx - 3 * s, cy - 3 * s, cx + 3 * s, cy + 3 * s, '#8a6a40', '#5a4020', '#2a1810');
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, 3.0 * s - i * 0.15 * s, 2.5 * s - i * 0.1 * s, 0, 0, Math.PI * 2);
      ctx.strokeStyle = i % 2 ? '#6a4830' : '#3a2818';
      ctx.lineWidth = DETAIL_WIDTH * 1.2;
      ctx.stroke();
    }
  } else {
    // Trap — jawed
    fillGrad(ctx, cx - 4 * s, cy - 2 * s, cx + 4 * s, cy + 3 * s, GOTHIC.ironHi, GOTHIC.iron, GOTHIC.obsidian);
    poly(ctx, [
      [cx - 3.5 * s, cy + 1.5 * s], [cx - 3.0 * s, cy - 1.5 * s], [cx - 1.0 * s, cy - 0.5 * s],
      [cx, cy - 2.5 * s], [cx + 1.0 * s, cy - 0.5 * s], [cx + 3.0 * s, cy - 1.5 * s],
      [cx + 3.5 * s, cy + 1.5 * s],
    ], ctx.fillStyle, INK_WIDTH);
    for (const dx of [-2.5, -1.2, 0, 1.2, 2.5]) {
      poly(ctx, [
        [cx + dx * s - 0.3 * s, cy - 0.8 * s],
        [cx + dx * s, cy - 2.2 * s],
        [cx + dx * s + 0.3 * s, cy - 0.8 * s],
      ], GOTHIC.ironHi, DETAIL_WIDTH);
    }
  }
}

function drawKey(ctx, key, cx, cy, s) {
  softShadow(ctx, cx - 3 * s, cy + 2 * s, 6 * s, 2 * s);
  const col = key === 'key_hatch' ? GOTHIC.ironHi : GOTHIC.brassHi;
  fillGrad(ctx, cx - 4 * s, cy - 3 * s, cx + 4 * s, cy + 3 * s, col, key === 'key_hatch' ? GOTHIC.iron : GOTHIC.brass, GOTHIC.brassDark);
  // Engraved iron/brass key
  ctx.beginPath();
  ctx.arc(cx - 2.2 * s, cy - 0.5 * s, 2.0 * s, 0, Math.PI * 2);
  ctx.fillStyle = ctx.fillStyle;
  ctx.fill();
  strokeInk(ctx, INK_WIDTH);
  ctx.beginPath();
  ctx.arc(cx - 2.2 * s, cy - 0.5 * s, 1.0 * s, 0, Math.PI * 2);
  ctx.fillStyle = rgba('#0a080c', 0.5);
  ctx.fill();
  fillRound(ctx, cx - 0.5 * s, cy - 1.0 * s, 4.5 * s, 1.2 * s, 0.3 * s, col, INK_WIDTH);
  // Bit teeth — distinct for hatch vs basic
  const teeth = key === 'key_hatch' ? [0.8, 1.6, 1.2] : [1.4, 0.9];
  for (let i = 0; i < teeth.length; i++) {
    fillRound(ctx, cx + 2.5 * s + i * 0.7 * s, cy + 0.1 * s, 0.55 * s, teeth[i] * s, 0.1 * s, col, DETAIL_WIDTH);
  }
  hatchGrain(ctx, cx - 4 * s, cy - 3 * s, 8 * s, 5 * s, 0.08, 2.5);
}

function drawMaterial(ctx, key, cx, cy, s) {
  softShadow(ctx, cx - 3 * s, cy + 2 * s, 6 * s, 2 * s);
  const h = keyHash(key);
  if (key.includes('cloth') || key.includes('fiber') || key.includes('kevlar')) {
    fillGrad(ctx, cx - 3.5 * s, cy - 3 * s, cx + 3.5 * s, cy + 3 * s, '#8a7a60', '#5a4a38', '#2a2018');
    poly(ctx, [
      [cx - 3.2 * s, cy - 1.5 * s], [cx - 1.5 * s, cy - 3.2 * s], [cx + 2.5 * s, cy - 2.5 * s],
      [cx + 3.2 * s, cy + 1.0 * s], [cx + 1.0 * s, cy + 3.2 * s], [cx - 2.8 * s, cy + 2.0 * s],
    ], ctx.fillStyle, INK_WIDTH);
    for (let i = 0; i < 3; i++) {
      detailLine(ctx, cx - 2.5 * s, cy - 1.5 * s + i * 1.5 * s, cx + 2.5 * s, cy - 0.5 * s + i * 1.5 * s, rgba('#000', 0.25), DETAIL_WIDTH);
    }
  } else if (key.includes('bone')) {
    fillGrad(ctx, cx - 3 * s, cy - 3 * s, cx + 3 * s, cy + 3 * s, GOTHIC.bone, GOTHIC.boneDark, '#3a3428');
    poly(ctx, [
      [cx - 3.0 * s, cy], [cx - 1.5 * s, cy - 2.5 * s], [cx + 1.5 * s, cy - 2.0 * s],
      [cx + 3.0 * s, cy + 0.5 * s], [cx + 1.0 * s, cy + 2.8 * s], [cx - 2.0 * s, cy + 2.0 * s],
    ], ctx.fillStyle, INK_WIDTH);
  } else if (key.includes('crystal') || key.includes('rune') || key.includes('arcane') || key.includes('void') || key.includes('relic')) {
    const col = key.includes('void') ? '#3a2048' : key.includes('relic') ? GOTHIC.brassHi : '#5a7a9a';
    emissiveCore(ctx, cx, cy, 3 * s, col, 0.5);
    poly(ctx, [
      [cx, cy - 3.5 * s], [cx + 2.5 * s, cy - 0.5 * s], [cx + 1.5 * s, cy + 3.0 * s],
      [cx - 1.5 * s, cy + 3.0 * s], [cx - 2.5 * s, cy - 0.5 * s],
    ], col, INK_WIDTH);
  } else if (key.includes('oil') || key.includes('powder') || key.includes('dust') || key.includes('med')) {
    const col = key.includes('oil') ? '#6a4030' : key.includes('med') ? '#8a3040' : '#7a6a50';
    fillRound(ctx, cx - 2.2 * s, cy - 3.5 * s, 4.4 * s, 7 * s, 0.6 * s, col, INK_WIDTH);
    fillRound(ctx, cx - 1.5 * s, cy - 4.0 * s, 3.0 * s, 1.0 * s, 0.25 * s, GOTHIC.cork || '#5a4030', DETAIL_WIDTH);
  } else if (key.includes('circuit') || key.includes('servo') || key.includes('ai') || key.includes('parts')) {
    fillGrad(ctx, cx - 3.5 * s, cy - 3.5 * s, cx + 3.5 * s, cy + 3.5 * s, GOTHIC.ironHi, GOTHIC.iron, GOTHIC.obsidian);
    fillRound(ctx, cx - 3.2 * s, cy - 3.2 * s, 6.4 * s, 6.4 * s, 0.5 * s, ctx.fillStyle, INK_WIDTH);
    for (let i = 0; i < 3; i++) {
      detailLine(ctx, cx - 2.5 * s, cy - 1.5 * s + i * 1.5 * s, cx + 2.5 * s, cy - 1.5 * s + i * 1.5 * s, '#3a6a40', DETAIL_WIDTH);
    }
    ctx.fillStyle = GOTHIC.brass;
    ctx.beginPath();
    ctx.arc(cx + (h % 3 - 1) * 1.2 * s, cy, 0.5 * s, 0, Math.PI * 2);
    ctx.fill();
  } else if (key.includes('alloy') || key.includes('titan') || key.includes('carbon') || key.includes('scrap')) {
    fillGrad(ctx, cx - 3.5 * s, cy - 3 * s, cx + 3.5 * s, cy + 3 * s, GOTHIC.ironHi, '#5a4830', GOTHIC.obsidian);
    for (let i = 0; i < 3; i++) {
      const ox = (i - 1) * 1.8 * s + (h % 5) * 0.1 * s;
      poly(ctx, [
        [cx + ox - 1.5 * s, cy - 1.5 * s + i * 0.3 * s],
        [cx + ox + 1.5 * s, cy - 2.0 * s + i * 0.3 * s],
        [cx + ox + 1.2 * s, cy + 1.5 * s + i * 0.3 * s],
        [cx + ox - 1.2 * s, cy + 2.0 * s + i * 0.3 * s],
      ], i % 2 ? GOTHIC.iron : GOTHIC.brassDark, DETAIL_WIDTH);
    }
  } else if (key.includes('heart') || key.includes('seed')) {
    fillGrad(ctx, cx - 3 * s, cy - 3 * s, cx + 3 * s, cy + 3 * s, '#8a3040', '#4a1820', '#1a080c');
    poly(ctx, [
      [cx, cy + 3.2 * s],
      [cx + 3.0 * s, cy - 0.5 * s],
      [cx + 1.5 * s, cy - 2.8 * s],
      [cx, cy - 1.5 * s],
      [cx - 1.5 * s, cy - 2.8 * s],
      [cx - 3.0 * s, cy - 0.5 * s],
    ], ctx.fillStyle, INK_WIDTH);
  } else {
    fillRound(ctx, cx - 3.2 * s, cy - 2.8 * s, 6.4 * s, 5.6 * s, 0.7 * s, '#2a2418', INK_WIDTH);
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = rgba(GOTHIC.brass, 0.7);
      ctx.beginPath();
      ctx.arc(cx - 1.5 * s + i * 1.5 * s, cy, 0.7 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  hatchGrain(ctx, cx - 3.5 * s, cy - 3.5 * s, 7 * s, 7 * s, 0.07, 2.5);
}

function drawKit(ctx, key, cx, cy, s) {
  softShadow(ctx, cx - 3.5 * s, cy + 2.5 * s, 7 * s, 2 * s);
  const accents = {
    k_basic: GOTHIC.brass, k_shadow: '#3a4860', k_heavy: GOTHIC.ironHi,
    k_arcane: '#6a3a8a', k_scout: '#3a6a48', k_medic: '#8c1f2e', k_gunner: '#6a4830',
  };
  const acc = accents[key] || GOTHIC.brass;
  fillGrad(ctx, cx - 4 * s, cy - 3.5 * s, cx + 4 * s, cy + 3.5 * s, GOTHIC.ash, '#2a2830', GOTHIC.obsidian);
  // Satchel with unique clasp mark
  poly(ctx, [
    [cx - 3.8 * s, cy - 2.5 * s], [cx + 3.8 * s, cy - 2.5 * s],
    [cx + 3.5 * s, cy + 3.2 * s], [cx - 3.5 * s, cy + 3.2 * s],
  ], ctx.fillStyle, INK_WIDTH);
  fillRound(ctx, cx - 3.5 * s, cy - 3.5 * s, 7 * s, 1.5 * s, 0.35 * s, acc, INK_WIDTH);
  ctx.fillStyle = acc;
  ctx.beginPath();
  ctx.arc(cx, cy + 0.3 * s, 0.9 * s, 0, Math.PI * 2);
  ctx.fill();
  strokeInk(ctx, DETAIL_WIDTH);
  hatchGrain(ctx, cx - 3.5 * s, cy - 3 * s, 7 * s, 6 * s, 0.08, 2.5);
}

function drawMod(ctx, key, cx, cy, s) {
  softShadow(ctx, cx - 3 * s, cy + 2 * s, 6 * s, 2 * s);
  bluedSteel(ctx, cx - 3.5 * s, cy - 3.5 * s, cx + 3.5 * s, cy + 3.5 * s);
  if (key === 'mod_barrel') {
    fillRound(ctx, cx - 4 * s, cy - 0.7 * s, 8 * s, 1.4 * s, 0.35 * s, ctx.fillStyle, INK_WIDTH);
    fillRound(ctx, cx + 2.5 * s, cy - 1.1 * s, 1.5 * s, 2.2 * s, 0.25 * s, GOTHIC.brass, DETAIL_WIDTH);
  } else if (key === 'mod_magazine') {
    fillRound(ctx, cx - 1.8 * s, cy - 3.5 * s, 3.6 * s, 7 * s, 0.4 * s, ctx.fillStyle, INK_WIDTH);
    for (let i = 0; i < 4; i++) detailLine(ctx, cx - 1.3 * s, cy - 2.5 * s + i * 1.4 * s, cx + 1.3 * s, cy - 2.5 * s + i * 1.4 * s, rgba('#000', 0.3), DETAIL_WIDTH);
  } else if (key === 'mod_scope') {
    fillRound(ctx, cx - 3.5 * s, cy - 1.0 * s, 7 * s, 2.0 * s, 0.6 * s, ctx.fillStyle, INK_WIDTH);
    ctx.beginPath();
    ctx.arc(cx - 2.0 * s, cy, 1.5 * s, 0, Math.PI * 2);
    ctx.fillStyle = rgba('#1a2838', 0.7);
    ctx.fill();
    strokeInk(ctx, DETAIL_WIDTH);
    ctx.beginPath();
    ctx.arc(cx + 2.0 * s, cy, 1.5 * s, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, DETAIL_WIDTH);
  } else if (key === 'mod_stock') {
    darkWood(ctx, cx - 3 * s, cy - 3 * s, cx + 3 * s, cy + 3 * s);
    poly(ctx, [
      [cx - 3.5 * s, cy - 1.5 * s], [cx + 1.5 * s, cy - 2.0 * s], [cx + 3.0 * s, cy + 0.5 * s],
      [cx + 1.0 * s, cy + 2.5 * s], [cx - 2.5 * s, cy + 2.0 * s],
    ], ctx.fillStyle, INK_WIDTH);
  } else if (key === 'mod_grip') {
    darkWood(ctx, cx - 2 * s, cy - 3 * s, cx + 2 * s, cy + 3 * s);
    fillRound(ctx, cx - 1.5 * s, cy - 3.2 * s, 3.0 * s, 6.4 * s, 0.7 * s, ctx.fillStyle, INK_WIDTH);
    for (let i = 0; i < 4; i++) detailLine(ctx, cx - 1.1 * s, cy - 2 * s + i * 1.3 * s, cx + 1.1 * s, cy - 2 * s + i * 1.3 * s, rgba('#000', 0.3), DETAIL_WIDTH);
  } else {
    fillRound(ctx, cx - 3 * s, cy - 3 * s, 6 * s, 6 * s, 0.7 * s, ctx.fillStyle, INK_WIDTH);
    prepStroke(ctx, DETAIL_WIDTH, GOTHIC.brass);
    ctx.beginPath();
    ctx.arc(cx, cy, 1.8 * s, 0, Math.PI * 2);
    ctx.stroke();
  }
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} key
 * @param {number} [ox]
 * @param {number} [oy]
 * @param {number} [size]
 */
export function drawIconKey(ctx, key, ox = 0, oy = 0, size = 12 * ART_SCALE) {
  const cx = ox + size / 2;
  const cy = oy + size / 2;
  const s = size / 12;
  // Transparent background — no bounding-box fill

  if (key.startsWith('w_')) drawWeapon(ctx, key, cx, cy, s);
  else if (key.startsWith('m_')) drawMagic(ctx, key, cx, cy, s);
  else if (key.startsWith('gem_')) drawGem(ctx, key, cx, cy, s);
  else if (key.startsWith('c_')) drawConsumable(ctx, key, cx, cy, s);
  else if (key.startsWith('a_') && ['a_light', 'a_shell', 'a_rifle', 'a_heavy', 'a_fuel', 'a_grenade'].includes(key)) drawAmmo(ctx, key, cx, cy, s);
  else if (key === 'a_helmet' || key === 'a_vest' || key === 'a_boots' || key === 's_shield') drawArmor(ctx, key === 's_shield' ? 's_shield' : key, cx, cy, s);
  else if (key.startsWith('t_')) drawTool(ctx, key, cx, cy, s);
  else if (key.startsWith('k_')) drawKit(ctx, key, cx, cy, s);
  else if (key === 'key' || key === 'key_hatch') drawKey(ctx, key, cx, cy, s);
  else if (key.startsWith('mt_')) drawMaterial(ctx, key, cx, cy, s);
  else if (key.startsWith('mod_')) drawMod(ctx, key, cx, cy, s);
  else if (key === 'bp' || key === 'bp_leg') {
    softShadow(ctx, cx - 3 * s, cy + 2.5 * s, 6 * s, 2 * s);
    fillRound(ctx, cx - 3.5 * s, cy - 4.2 * s, 7 * s, 8.4 * s, 0.4 * s, '#e8e0d0', INK_WIDTH);
    detailLine(ctx, cx - 2.3 * s, cy - 2 * s, cx + 2.3 * s, cy - 2 * s, '#4a7088', DETAIL_WIDTH);
    detailLine(ctx, cx - 2.3 * s, cy, cx + 1.3 * s, cy, '#8a8090', DETAIL_WIDTH);
    detailLine(ctx, cx - 2.3 * s, cy + 2 * s, cx + 1.8 * s, cy + 2 * s, '#8a8090', DETAIL_WIDTH);
    if (key.includes('leg')) emissiveCore(ctx, cx + 2.3 * s, cy - 2.8 * s, 1.3 * s, '#ffd35a', 0.85);
  } else if (key === 'drone') {
    softShadow(ctx, cx - 3 * s, cy + 2 * s, 6 * s, 2 * s);
    fillGrad(ctx, cx - 3.5 * s, cy - 2.5 * s, cx + 3.5 * s, cy + 2.5 * s, GOTHIC.ironHi, '#3a2840', GOTHIC.obsidian);
    poly(ctx, [
      [cx - 3.2 * s, cy], [cx - 1.5 * s, cy - 2.0 * s], [cx + 1.5 * s, cy - 2.0 * s],
      [cx + 3.2 * s, cy], [cx + 2.5 * s, cy + 1.8 * s], [cx - 2.5 * s, cy + 1.8 * s],
    ], ctx.fillStyle, INK_WIDTH);
    emissiveCore(ctx, cx, cy, 1.3 * s, '#5a3a7a', 0.8);
  } else if (key === 'rune') {
    softShadow(ctx, cx - 3 * s, cy + 2 * s, 6 * s, 2 * s);
    emissiveCore(ctx, cx, cy, 3.5 * s, '#5a3a7a', 0.65);
    poly(ctx, [[cx, cy - 3.4 * s], [cx + 2.8 * s, cy], [cx, cy + 3.4 * s], [cx - 2.8 * s, cy]], rgba('#5a3a7a', 0.7), INK_WIDTH);
  } else if (key === 'lore') {
    softShadow(ctx, cx - 3 * s, cy + 2.5 * s, 6 * s, 2 * s);
    fillRound(ctx, cx - 3.2 * s, cy - 3.8 * s, 6.4 * s, 7.6 * s, 0.35 * s, '#e8e0d0', INK_WIDTH);
    detailLine(ctx, cx - 2 * s, cy - 1.5 * s, cx + 2 * s, cy - 1.5 * s, '#8a8090', 1);
    detailLine(ctx, cx - 2 * s, cy, cx + 1.5 * s, cy, '#8a8090', 1);
    detailLine(ctx, cx - 2 * s, cy + 1.5 * s, cx + 1.8 * s, cy + 1.5 * s, '#8a8090', 1);
  } else if (key === 'credit') {
    softShadow(ctx, cx - 3 * s, cy + 2 * s, 6 * s, 2 * s);
    ellipseBody(ctx, cx, cy, 3.6 * s, 3.6 * s, GOTHIC.brassHi);
    prepStroke(ctx, DETAIL_WIDTH, '#8a6020');
    ctx.beginPath();
    ctx.arc(cx, cy, 2.0 * s, 0, Math.PI * 2);
    ctx.stroke();
    detailLine(ctx, cx - 1 * s, cy, cx + 1 * s, cy, '#8a6020', DETAIL_WIDTH);
  } else {
    fillRound(ctx, cx - 3.2 * s, cy - 3.2 * s, 6.4 * s, 6.4 * s, s, '#3a3546', INK_WIDTH);
  }
  rimHighlight(ctx, cx - s, cy - s, 2.5 * s, 2.5 * s, 0.16);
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
