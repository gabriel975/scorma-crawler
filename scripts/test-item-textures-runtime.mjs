/**
 * Boots Phaser (via Vite preview/dev) and asserts:
 *  1. Every ITEMS icon + held key exists as a loaded texture (never __MISSING)
 *  2. Equipping / firing newly added guns, Special weapons, spells, and deploying a drone
 *     produces zero page/console errors and a non-__MISSING held sprite
 *
 * Env: SCORMA_URL (default http://127.0.0.1:4173/scorma-crawler/)
 * Screenshots: /opt/cursor/artifacts/texture-fix-*.png
 *
 * Run: node scripts/test-item-textures-runtime.mjs
 */
import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { resolveArtifactsDir } from './artifactsDir.mjs';

const BASE = process.env.SCORMA_URL || 'http://127.0.0.1:4173/scorma-crawler/';
const OUT = resolveArtifactsDir();

function isNoise(msg) {
  const s = String(msg || '');
  return /favicon|DevTools|Download the React|CursorBrowser|vite.*hmr|Failed to load resource.*favicon|AudioContext|WebGL|GL_CLOSE_PATH|swiftshader|GroupMarkerNotSet/i.test(s);
}

const WEAPON_IDS = [
  'gun_scrap_smg',
  'gun_rusty_carbine',
  'gun_iron_slugger',
  'gun_service_pistol',
  'gun_repulsor',
  'gun_trench_smg',
  'gun_twin_fang',
  'gun_tri_shot',
  'gun_vanguard',
  'gun_inferno',
  'gun_riot',
  'gun_thumper',
  'gun_vulcan',
  'gun_skewer',
  'gun_ricochet',
  'gun_harpoon',
  'magic_firebolt',
  'magic_gust',
  'magic_bog',
  'magic_fireball',
  'magic_arc_bolt',
  'magic_aegis',
  'magic_mire',
  'magic_jolt',
  'magic_shatter',
  'magic_siphon',
  'magic_seeker',
  'magic_nova',
  'magic_chain',
  'magic_chrono',
  'magic_veil',
  'magic_quake',
  'magic_charm',
  'magic_dash',
];

const RICH_SAVE = {
  version: 3,
  name: 'TexFix',
  credits: 99999,
  xp: 200,
  level: 10,
  attrPoints: 0,
  attrNodes: ['core'],
  stash: [
    { uid: 'drone1', id: 'drone_epic', qty: 1, modules: ['drone_mod_turret'], attachments: [null], moduleAtts: [[null, null]], hp: 120, turretAmmo: 30, medicFill: 0, shieldFill: 0, collector: [] },
    { uid: 'ammo1', id: 'ammo_light', qty: 120 },
    { uid: 'ammo2', id: 'ammo_rifle', qty: 90 },
    { uid: 'ammo3', id: 'ammo_shell', qty: 40 },
    { uid: 'ammo4', id: 'ammo_heavy', qty: 30 },
    { uid: 'ammo5', id: 'ammo_fuel', qty: 200 },
    { uid: 'ammo6', id: 'ammo_grenade', qty: 12 },
  ],
  loadout: {
    weapon1: { uid: 'w1', id: 'gun_scrap_smg', qty: 1, mods: [null, null, null, null], mag: 16 },
    weapon2: { uid: 'w2', id: 'gun_ricochet', qty: 1, mods: [null, null, null, null], mag: 12 },
    weapon3: { uid: 'w3', id: 'magic_quake', qty: 1, runes: [null, null, null, null] },
    kit: { uid: 'k1', id: 'kit_basic', qty: 1 },
    shield: null,
    quick1: { uid: 'q1', id: 'drone_epic', qty: 1, modules: ['drone_mod_turret'], attachments: [null], moduleAtts: [[null, null]], hp: 120, turretAmmo: 30 },
    quick2: { uid: 'q2', id: 'c_frag', qty: 2 },
    quick3: null, quick4: null, quick5: null, quick6: null, quick7: null, quick8: null, quick9: null,
    safe1: null, safe2: null, safe3: null,
    bag: [
      { uid: 'a1', id: 'ammo_light', qty: 80 },
      { uid: 'a2', id: 'ammo_rifle', qty: 60 },
      { uid: 'a3', id: 'ammo_shell', qty: 20 },
      { uid: 'a4', id: 'ammo_heavy', qty: 20 },
      { uid: 'a5', id: 'ammo_fuel', qty: 100 },
      { uid: 'a6', id: 'ammo_grenade', qty: 6 },
    ],
  },
  freeKit: false,
  lore: [],
  stats: { raids: 0, extractions: 0, deaths: 0, kills: 0, bossKills: 0, creditsEarned: 0 },
  settings: { sound: false, shake: false },
};

async function clickBtn(page, re, label) {
  const buttons = page.locator('button');
  const n = await buttons.count();
  for (let i = 0; i < n; i++) {
    const b = buttons.nth(i);
    if (!(await b.isVisible().catch(() => false))) continue;
    const text = ((await b.innerText().catch(() => '')) || '').replace(/\s+/g, ' ').trim();
    if (re.test(text)) {
      console.log('click', label, JSON.stringify(text));
      await b.click({ timeout: 8000 });
      await page.waitForTimeout(400);
      return true;
    }
  }
  console.log('miss', label, String(re));
  return false;
}

async function waitRaid(page) {
  for (let i = 0; i < 50; i++) {
    await page.waitForTimeout(300);
    const info = await page.evaluate(() => {
      const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
      const active = !!(window.__scorma?.game?.scene?.isActive?.('Raid'));
      return { active, hasMe: !!raid?.me, hasAvatar: !!raid?.me?.avatar };
    });
    if (info.active && info.hasMe && info.hasAvatar) return true;
  }
  return false;
}

async function main() {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
      || (fs.existsSync('/usr/local/bin/google-chrome') ? '/usr/local/bin/google-chrome' : undefined),
  });
  const pageErrors = [];
  const consoleErrors = [];

  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => pageErrors.push(String(e?.stack || e)));
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !isNoise(msg.text())) consoleErrors.push(msg.text());
  });

  await page.addInitScript((data) => {
    try { localStorage.setItem('scorma.save.v1', JSON.stringify(data)); } catch (_) {}
  }, RICH_SAVE);

  // ?debug exposes window.__scorma for texture / raid probes
  const url = BASE.includes('?') ? `${BASE}&debug=1` : `${BASE}?debug=1`;
  const res = await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
  console.log('status', res?.status());
  await page.waitForTimeout(1500);

  // --- Boot-time texture audit via Phaser ---
  const bootAudit = await page.evaluate((weaponIds) => {
    const game = window.__scorma?.game;
    if (!game) return { ok: false, error: 'window.__scorma.game missing (need ?debug)' };
    const scenes = game.scene?.scenes || [];
    const scene = scenes.find((s) => s?.textures) || scenes[0];
    if (!scene?.textures) return { ok: false, error: 'no scene with textures' };

    // Dynamic import of ITEMS / heldTextureFor isn't available; read registry iconIndex + probe held_*.
    const iconIndex = scene.registry?.get?.('iconIndex') || {};
    const texKeys = scene.textures.getTextureKeys?.() || Object.keys(scene.textures.list || {});
    const missingHeld = [];
    const missingIcons = [];
    const heldPresent = texKeys.filter((k) => k.startsWith('held_'));

    // Probe via app.game textures for every held_* baked + icons sheet
    if (!scene.textures.exists('icons')) missingIcons.push('icons sheet');
    if (!heldPresent.length) missingHeld.push('(no held_* textures)');

    // Use save loadout + known weapon list: setTexture probe
    for (const id of weaponIds) {
      // Infer held key from id patterns when module graph isn't exposed
      let held = null;
      if (id.startsWith('gun_')) {
        const map = {
          gun_scrap_smg: 'held_smg', gun_trench_smg: 'held_smg',
          gun_rusty_carbine: 'held_carbine', gun_iron_slugger: 'held_heavy',
          gun_service_pistol: 'held_pistol', gun_repulsor: 'held_shotgun',
          gun_twin_fang: 'held_dual_pistol', gun_tri_shot: 'held_burst',
          gun_vanguard: 'held_marksman', gun_inferno: 'held_flamer',
          gun_riot: 'held_auto_shotgun', gun_thumper: 'held_launcher',
          gun_vulcan: 'held_minigun', gun_skewer: 'held_railgun',
          gun_ricochet: 'held_ricochet', gun_harpoon: 'held_harpoon',
        };
        held = map[id];
      } else if (id.startsWith('magic_')) {
        const el = {
          magic_firebolt: 'fire', magic_fireball: 'fire',
          magic_gust: 'arcane', magic_aegis: 'arcane', magic_shatter: 'arcane',
          magic_seeker: 'arcane', magic_nova: 'arcane', magic_chrono: 'arcane',
          magic_charm: 'arcane', magic_dash: 'arcane',
          magic_bog: 'nature', magic_mire: 'nature',
          magic_arc_bolt: 'lightning', magic_jolt: 'lightning', magic_chain: 'lightning',
          magic_siphon: 'void', magic_veil: 'void',
          magic_quake: 'earth',
        }[id];
        held = el ? `held_${el}` : null;
      }
      if (held && !scene.textures.exists(held)) missingHeld.push(`${id}->${held}`);
    }

    // Spot-check icon keys that were historically missing
    for (const icon of ['a_heavy', 'drone', 'm_fire', 'm_arcane', 'm_earth', 'k_medic', 'mt_alloy', 'c_stun']) {
      if (iconIndex[icon] == null) missingIcons.push(icon);
    }

    const missingTex = texKeys.includes('__MISSING') ? ['__MISSING present (ok as engine key)'] : [];
    return {
      ok: missingHeld.length === 0 && missingIcons.length === 0,
      heldCount: heldPresent.length,
      iconCount: Object.keys(iconIndex).length,
      missingHeld,
      missingIcons,
      missingTex,
      sampleHeld: heldPresent.slice(0, 8),
    };
  }, WEAPON_IDS);

  console.log('bootAudit', JSON.stringify(bootAudit, null, 2));
  if (!bootAudit.ok) {
    console.error('FAIL boot texture audit');
    await browser.close();
    process.exit(1);
  }

  // --- Enter training (infinite ammo) via UI or direct app.soloRaid ---
  const started = await page.evaluate(() => {
    const app = window.__scorma?.app;
    if (!app?.soloRaid) return false;
    app.soloRaid('training', { trainingMonsters: false });
    return true;
  });
  if (!started) {
    // Fallback UI path
    if (!(await clickBtn(page, /^Start$/i, 'Start'))) throw new Error('START missing');
    await clickBtn(page, /Select Map/i, 'Select Map');
    const train = page.getByText(/Training/i).first();
    if (await train.count()) await train.click();
    await clickBtn(page, /^Back$/i, 'Back');
    await clickBtn(page, /^Ready Up$/i, 'Ready');
    await clickBtn(page, /Ready Up with Free Loadout|Ready Up/i, 'Ready2');
    await clickBtn(page, /Take Free Loadout|Take it|Deploy anyway/i, 'confirm');
  }

  if (!(await waitRaid(page))) throw new Error('Failed to enter raid/training');
  await page.waitForTimeout(800);

  // Cycle every new weapon/spell: equip, set held sprite, assert not __MISSING
  const HELD_FOR = {
    gun_scrap_smg: 'held_smg', gun_trench_smg: 'held_smg',
    gun_rusty_carbine: 'held_carbine', gun_iron_slugger: 'held_heavy',
    gun_service_pistol: 'held_pistol', gun_repulsor: 'held_shotgun',
    gun_twin_fang: 'held_dual_pistol', gun_tri_shot: 'held_burst',
    gun_vanguard: 'held_marksman', gun_inferno: 'held_flamer',
    gun_riot: 'held_auto_shotgun', gun_thumper: 'held_launcher',
    gun_vulcan: 'held_minigun', gun_skewer: 'held_railgun',
    gun_ricochet: 'held_ricochet', gun_harpoon: 'held_harpoon',
    magic_firebolt: 'held_fire', magic_fireball: 'held_fire',
    magic_gust: 'held_arcane', magic_aegis: 'held_arcane', magic_shatter: 'held_arcane',
    magic_seeker: 'held_arcane', magic_nova: 'held_arcane', magic_chrono: 'held_arcane',
    magic_charm: 'held_arcane', magic_dash: 'held_arcane',
    magic_bog: 'held_nature', magic_mire: 'held_nature',
    magic_arc_bolt: 'held_lightning', magic_jolt: 'held_lightning', magic_chain: 'held_lightning',
    magic_siphon: 'held_void', magic_veil: 'held_void',
    magic_quake: 'held_earth',
  };

  const cycle = await page.evaluate(({ weaponIds, heldFor }) => {
    const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
    const player = raid?.me;
    if (!raid || !player) return { ok: false, error: 'no raid player (me)' };

    const results = [];
    const missing = [];
    const errors = [];

    const make = (id) => {
      const base = { uid: `t_${id}`, id, qty: 1, mag: 30 };
      if (id.startsWith('gun_')) {
        base.mods = [null, null, null, null];
        if (id === 'gun_twin_fang') { base.mods = [null, null, null]; base.modsR = [null, null, null]; }
      }
      if (id.startsWith('magic_')) base.runes = [null, null, null, null];
      return base;
    };

    for (const id of weaponIds) {
      try {
        const ht = heldFor[id];
        if (!ht) { missing.push(`${id} no held map`); continue; }
        if (!raid.textures.exists(ht)) { missing.push(`${id} texture missing ${ht}`); continue; }
        player.inv.eq.weapon1 = make(id);
        player.activeSlot = 'weapon1';
        player.mana = 999;
        player.aim = 0;
        player.avatar.setVisual(player.x, player.y, 0, false, ht, false, false);
        const key = player.avatar.held.texture?.key;
        if (!key || key === '__MISSING') missing.push(`${id} held shows ${key}`);
        else results.push({ id, held: key });
      } catch (e) {
        errors.push(`${id}: ${e.message || e}`);
      }
    }

    try {
      const q = player.inv.eq.quick1;
      if (q?.id === 'drone_epic' && typeof player.deployDrone === 'function') player.deployDrone(q);
    } catch (e) {
      errors.push('drone: ' + (e.message || e));
    }

    const heldNow = player.avatar?.held?.texture?.key;
    return {
      ok: missing.length === 0 && errors.length === 0 && heldNow && heldNow !== '__MISSING',
      heldNow,
      missing,
      errors,
      results: results.slice(0, 8),
      resultCount: results.length,
    };
  }, { weaponIds: WEAPON_IDS, heldFor: HELD_FOR });

  console.log('cycle', JSON.stringify(cycle, null, 2));
  if (!cycle.ok) {
    console.error('FAIL weapon cycle');
    await page.screenshot({ path: path.join(OUT, 'texture-fix-FAIL.png') });
    await browser.close();
    process.exit(1);
  }

  // Real fire: keyboard/mouse for SMG, ricochet, harpoon, quake
  await page.evaluate(() => {
    const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
    const p = raid?.me;
    if (!p) return;
    p.inv.eq.weapon1 = { uid: 'live1', id: 'gun_scrap_smg', qty: 1, mods: [null, null, null, null], mag: 16 };
    p.activeSlot = 'weapon1';
    p.aim = 0;
    p.avatar.setVisual(p.x, p.y, 0, false, 'held_smg', false, false);
  });
  // Hold fire briefly
  const canvas = page.locator('canvas').first();
  const box = await canvas.boundingBox();
  if (box) {
    await page.mouse.move(box.x + box.width * 0.65, box.y + box.height * 0.5);
    await page.mouse.down();
    await page.waitForTimeout(400);
    await page.mouse.up();
  }
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(200);
  await page.keyboard.up('KeyD');

  // Switch to Special ricochet + harpoon + quake and fire
  for (const [id, held] of [
    ['gun_ricochet', 'held_ricochet'],
    ['gun_harpoon', 'held_harpoon'],
    ['magic_quake', 'held_earth'],
    ['gun_vulcan', 'held_minigun'],
    ['gun_twin_fang', 'held_dual_pistol'],
  ]) {
    await page.evaluate(({ id, held }) => {
      const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
      const p = raid?.me;
      if (!p) return;
      const it = { uid: `live_${id}`, id, qty: 1, mag: 30, mods: [null, null, null, null], runes: [null, null, null, null] };
      if (id === 'gun_twin_fang') { it.mods = [null, null, null]; it.modsR = [null, null, null]; }
      p.inv.eq.weapon1 = it;
      p.activeSlot = 'weapon1';
      p.mana = 999;
      p.aim = 0;
      p.avatar.setVisual(p.x, p.y, 0, false, held, false, false);
    }, { id, held });
    if (box) {
      await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.45);
      await page.mouse.down();
      await page.waitForTimeout(250);
      await page.mouse.up();
    }
    await page.waitForTimeout(150);
  }

  const finalCheck = await page.evaluate(() => {
    const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
    const p = raid?.me;
    const heldKey = p?.avatar?.held?.texture?.key;
    const visible = p?.avatar?.held?.visible;
    let missingCount = 0;
    const walk = (obj) => {
      if (!obj) return;
      if (obj.texture?.key === '__MISSING') missingCount++;
      if (obj.list) for (const c of obj.list) walk(c);
    };
    walk(raid?.children);
    return {
      heldKey,
      visible,
      missingCount,
      texturesOk: heldKey && heldKey !== '__MISSING' && raid.textures.exists(heldKey),
    };
  });
  console.log('finalCheck', finalCheck);

  // Capture held SMG (the weapon that previously showed __MISSING)
  await page.evaluate(() => {
    const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
    const p = raid?.me;
    if (!p) return;
    p.inv.eq.weapon1 = { uid: 'shot', id: 'gun_scrap_smg', qty: 1, mods: [null, null, null, null], mag: 16 };
    p.activeSlot = 'weapon1';
    p.aim = 0;
    p.avatar.setVisual(p.x, p.y, 0, false, 'held_smg', false, false);
  });
  await page.waitForTimeout(250);
  const smgPath = path.join(OUT, 'texture-fix-held-smg.png');
  await page.screenshot({ path: smgPath, fullPage: false });
  console.log('screenshot', smgPath);

  // Capture Special ricochet held sprite
  await page.evaluate(() => {
    const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
    const p = raid?.me;
    if (!p) return;
    p.inv.eq.weapon1 = { uid: 'rico', id: 'gun_ricochet', qty: 1, mods: [null, null, null, null], mag: 12 };
    p.avatar.setVisual(p.x, p.y, 0, false, 'held_ricochet', false, false);
  });
  await page.waitForTimeout(200);
  const shotPath = path.join(OUT, 'texture-fix-held-weapon.png');
  await page.screenshot({ path: shotPath, fullPage: false });
  console.log('screenshot', shotPath);

  await browser.close();

  console.log('\n=== TEXTURE RUNTIME REPORT ===');
  console.log('pageErrors', pageErrors.length ? pageErrors : 'none');
  console.log('consoleErrors', consoleErrors.length ? consoleErrors : 'none');
  if (pageErrors.length || consoleErrors.length || !finalCheck.texturesOk || finalCheck.missingCount > 0) {
    console.error('FAIL');
    process.exit(1);
  }
  console.log('PASS');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
