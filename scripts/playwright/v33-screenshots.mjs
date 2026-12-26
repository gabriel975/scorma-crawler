/**
 * v3.3.0 verification screenshots → /opt/cursor/artifacts/
 * Lobby gothic stage, stash icons, raid facing L/R, biome combat, enemy showcase.
 */
import '../stub-location.mjs';
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { SAVE_KEY } from '../../src/config.js';
import { resolveArtifactsDir } from '../artifactsDir.mjs';
import { ITEMS, makeItem } from '../../src/data/items.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = resolveArtifactsDir();
fs.mkdirSync(OUT, { recursive: true });
const OPT = '/opt/cursor/artifacts';
fs.mkdirSync(OPT, { recursive: true });

const PORT = Number(process.env.SCORMA_PORT || 5193);
const BASE = process.env.SCORMA_URL || `http://127.0.0.1:${PORT}/scorma-crawler/`;
const PAGE_URL = `${BASE}${BASE.includes('?') ? '&' : '?'}debug=1`;

const SHOTS = [
  'v33-lobby.png',
  'v33-stash-icons.png',
  'v33-raid-facing.png',
  'v33-biome-combat.png',
  'v33-enemy-showcase.png',
];

function isNoise(msg) {
  const s = String(msg || '');
  return /favicon|DevTools|Download the React|CursorBrowser|vite.*hmr|Failed to load resource.*favicon|\[vite\]|WebGL/i.test(s);
}

async function waitForServer(url, ms = 45000) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    try {
      const res = await fetch(url, { redirect: 'manual' });
      if (res.ok || res.status === 304 || res.status === 404) return;
    } catch (_) { /* retry */ }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`server not reachable: ${url}`);
}

async function ensureVite() {
  try {
    await waitForServer(BASE, 1500);
    return null;
  } catch (_) { /* start */ }
  const child = spawn('npx', ['vite', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env },
    detached: true,
  });
  let log = '';
  child.stdout.on('data', (d) => { log += d; });
  child.stderr.on('data', (d) => { log += d; });
  try {
    await waitForServer(BASE, 45000);
  } catch (e) {
    try { process.kill(-child.pid, 'SIGTERM'); } catch (_) { child.kill('SIGTERM'); }
    throw new Error(`${e.message}\n${log}`);
  }
  return child;
}

function stashItems() {
  const ids = [
    'gun_service_pistol', 'gun_repulsor', 'gun_rusty_carbine', 'melee_crowbar',
    'c_bandage', 'c_medkit', 'ammo_light', 'ammo_rifle', 'ammo_shell',
    'mat_scrap', 'mat_cloth', 'gem_ruby_fine', 'key_supply',
  ];
  const out = [];
  for (const id of ids) {
    if (!ITEMS[id]) continue;
    const qty = ITEMS[id].type === 'ammo' ? 18 : (ITEMS[id].stack > 1 ? 3 : 1);
    const it = makeItem(id, qty);
    if (it) out.push(it);
  }
  if (ITEMS.ammo_light) {
    const a = makeItem('ammo_light', 8);
    const b = makeItem('ammo_light', 7);
    if (a) out.push(a);
    if (b) out.push(b);
  }
  return out;
}

function baseSave(extra = {}) {
  return {
    version: 6,
    name: 'GothicExplorer',
    nameSet: true,
    credits: 99999,
    xp: 5000,
    level: 12,
    attrPoints: 0,
    attrNodes: ['core'],
    abilityLoadout: [null, null, null],
    keystoneToggles: {},
    stash: stashItems(),
    stashUpgrades: 2,
    loadoutPresets: [],
    loadout: { bag: [], primary: null, secondary: null, melee: null, helmet: null, vest: null, boots: null },
    freeKit: false,
    freeLoadout: false,
    lore: [],
    unlockedBlueprints: [],
    stats: { raids: 0, extractions: 0, deaths: 0, kills: 0, bossKills: 0, creditsEarned: 0 },
    settings: { sound: false, shake: true, lowFx: false },
    cosmetics: {
      outfit: 'outfit_foundry',
      hat: 'hat_archon_crown',
      // Ember underfoot glow only — rift halo used to clip into a translucent square plate
      aura: 'aura_ember',
      weaponSkin: 'weaponSkin_gold',
    },
    selectedMap: 'foundry',
    selectedTier: 'standard',
    selectedMutators: [],
    raidTiers: {},
    bestScores: {},
    questProgress: {},
    questClaimed: [],
    ...extra,
  };
}

function saveShot(name, bufOrPath) {
  const destOut = path.join(OUT, name);
  const destOpt = path.join(OPT, name);
  if (Buffer.isBuffer(bufOrPath)) {
    fs.writeFileSync(destOut, bufOrPath);
  } else if (typeof bufOrPath === 'string' && fs.existsSync(bufOrPath)) {
    fs.copyFileSync(bufOrPath, destOut);
  }
  if (fs.existsSync(destOut)) fs.copyFileSync(destOut, destOpt);
}

async function main() {
  const { chromium } = await import('playwright');
  const vite = await ensureVite();
  const errors = [];
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !isNoise(msg.text())) errors.push(`console: ${msg.text()}`);
  });

  await page.goto(PAGE_URL, { waitUntil: 'networkidle', timeout: 60000 });
  const seeded = baseSave();
  await page.evaluate(({ key, save }) => {
    localStorage.setItem(key, JSON.stringify(save));
  }, { key: SAVE_KEY, save: seeded });
  await page.reload({ waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(1000);

  // Enemy / explorer showcase sheet (baked in-browser for real Canvas2D)
  const showcaseB64 = await page.evaluate(async () => {
    const art = await import('/scorma-crawler/src/gen/vectorArt.js');
    const { ART_SCALE } = await import('/scorma-crawler/src/config.js');
    const W = 960;
    const H = 640;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#121018';
    ctx.fillRect(0, 0, W, H);
    const vg = ctx.createRadialGradient(W * 0.5, H * 0.4, 40, W * 0.5, H * 0.5, W * 0.55);
    vg.addColorStop(0, 'rgba(80,40,20,0.25)');
    vg.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#c9a04a';
    ctx.font = 'bold 18px monospace';
    ctx.fillText('v3.3.0 Dark Gothic — explorer, enemies, boss, icons', 24, 28);

    const port = document.createElement('canvas');
    port.width = 160;
    port.height = 160;
    art.drawPlayerPortrait(port.getContext('2d'), 160, {
      outfit: 'outfit_foundry', hat: 'hat_archon_crown', aura: 'aura_ember',
    });
    // Draw portrait on dark stage without any plate behind it (transparency check)
    ctx.drawImage(port, 24, 48);

    const side = 16 * ART_SCALE;
    const leftC = document.createElement('canvas');
    leftC.width = side;
    leftC.height = side;
    art.drawTextureKey(leftC.getContext('2d'), 'player_side', { w: 16, h: 16 });
    ctx.drawImage(leftC, 200, 60, 96, 96);
    ctx.fillStyle = '#e6e0d0';
    ctx.font = '12px monospace';
    ctx.fillText('side LEFT', 210, 170);

    const rightC = document.createElement('canvas');
    rightC.width = side;
    rightC.height = side;
    const rctx = rightC.getContext('2d');
    rctx.translate(side, 0);
    rctx.scale(-1, 1);
    art.drawTextureKey(rctx, 'player_side', { w: 16, h: 16 });
    ctx.drawImage(rightC, 310, 60, 96, 96);
    ctx.fillText('side RIGHT (flipX)', 300, 170);

    const enemies = [
      ['e_zombie', 16], ['e_skeleton_archer', 16], ['e_cult_gunner', 16],
      ['e_hound', 16], ['e_crawler', 14], ['e_wraith', 16],
      ['e_dread_knight', 20], ['e_tomb_lich', 32], ['e_rootmother', 44],
      ['e_drill_colossus', 44], ['e_aethelgard', 44], ['e_foreman_mech', 22],
    ];
    let x = 24;
    let y = 200;
    for (const [key, sz] of enemies) {
      const px = sz * ART_SCALE;
      const ec = document.createElement('canvas');
      ec.width = px;
      ec.height = px;
      art.drawTextureKey(ec.getContext('2d'), key, { w: sz, h: sz });
      const draw = Math.min(88, px);
      if (x + draw > W - 24) { x = 24; y += 110; }
      ctx.drawImage(ec, x, y, draw, draw);
      ctx.fillStyle = '#8a8490';
      ctx.font = '10px monospace';
      ctx.fillText(key.replace(/^e_/, ''), x, y + draw + 12);
      x += draw + 16;
    }

    y += 130;
    x = 24;
    ctx.fillStyle = '#c9a04a';
    ctx.font = '14px monospace';
    ctx.fillText('Icons (sample)', 24, y);
    y += 10;
    for (const key of art.ICON_KEYS.slice(0, 24)) {
      const ic = document.createElement('canvas');
      ic.width = 48;
      ic.height = 48;
      art.drawIconKey(ic.getContext('2d'), key, 0, 0, 48);
      ctx.drawImage(ic, x, y, 40, 40);
      x += 38;
      if (x > W - 48) break;
    }
    return c.toDataURL('image/png');
  });
  saveShot('v33-enemy-showcase.png', Buffer.from(showcaseB64.replace(/^data:image\/png;base64,/, ''), 'base64'));

  // Lobby
  await page.evaluate(() => { window.__scorma?.app?.stash?.(); });
  await page.waitForTimeout(700);
  await page.evaluate(() => {
    const tabs = [...document.querySelectorAll('button, .nav button, .tabs button')];
    tabs.find((b) => /^lobby$/i.test((b.textContent || '').trim()))?.click();
  });
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(OUT, 'v33-lobby.png'), fullPage: true });
  saveShot('v33-lobby.png', path.join(OUT, 'v33-lobby.png'));

  // Stash
  await page.evaluate(() => {
    const tabs = [...document.querySelectorAll('button, .nav button, .tabs button')];
    tabs.find((b) => /^(stash|inventory|loadout)$/i.test((b.textContent || '').trim()))?.click();
  });
  await page.waitForTimeout(700);
  const stashUi = await page.evaluate(() => {
    const text = document.body?.innerText || '';
    return {
      hasMerge: /merge stacks/i.test(text),
      hasRepairAll: /repair all/i.test(text),
      hasClassPresets: /class presets/i.test(text),
      nameVisible: /GothicExplorer/i.test(text),
    };
  });
  if (!stashUi.hasMerge) errors.push('Merge Stacks button missing');
  if (stashUi.hasRepairAll) errors.push('Repair All still present');
  if (stashUi.hasClassPresets) errors.push('Class Presets still present');
  await page.screenshot({ path: path.join(OUT, 'v33-stash-icons.png'), fullPage: true });
  saveShot('v33-stash-icons.png', path.join(OUT, 'v33-stash-icons.png'));

  // Raid — facing proof
  const started = await page.evaluate(() => {
    const app = window.__scorma?.app;
    try {
      app?.soloRaid?.('foundry', { freeKit: true });
      return { ok: true };
    } catch (e) {
      return { ok: false, reason: String(e?.message || e) };
    }
  });
  await page.waitForTimeout(3500);

  if (started.ok) {
    // Aim via mouse so the live raid loop keeps facing (setVisual alone is overwritten each frame).
    await page.evaluate(async () => {
      const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
      const me = raid?.me;
      if (!raid || !me) return;
      me.avatar?.applyCosmetics?.({
        outfit: 'outfit_foundry', hat: 'hat_scout', aura: 'aura_ember', weaponSkin: 'weaponSkin_gold',
      });
      for (const e of raid.enemies?.values?.() || []) {
        e.visible = true;
        e.sprite?.setVisible?.(true);
      }
    });
    // Aim LEFT / RIGHT via mouse; also bake large side sprites so facing is unmistakable.
    await page.mouse.move(80, 360);
    await page.waitForTimeout(400);
    const leftPath = path.join(OUT, '_v33-face-left.png');
    await page.screenshot({ path: leftPath });

    await page.mouse.move(1200, 360);
    await page.waitForTimeout(400);
    const rightPath = path.join(OUT, '_v33-face-right.png');
    await page.screenshot({ path: rightPath });

    const facingBuf = await page.evaluate(async ({ leftB64, rightB64 }) => {
      const art = await import('/scorma-crawler/src/gen/vectorArt.js');
      const { ART_SCALE } = await import('/scorma-crawler/src/config.js');
      function load(src) {
        return new Promise((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = reject;
          img.src = src;
        });
      }
      const left = await load(leftB64);
      const right = await load(rightB64);
      const c = document.createElement('canvas');
      c.width = 1280;
      c.height = 720;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#0a080c';
      ctx.fillRect(0, 0, c.width, c.height);
      // Raid halves
      ctx.drawImage(left, 200, 80, 440, 520, 20, 120, 440, 520);
      ctx.drawImage(right, 640, 80, 440, 520, 660, 120, 440, 520);

      // Large player_side proofs (authored facing LEFT; flipX for right)
      const side = 16 * ART_SCALE;
      const L = document.createElement('canvas');
      L.width = side; L.height = side;
      art.drawTextureKey(L.getContext('2d'), 'player_side', { w: 16, h: 16 });
      const R = document.createElement('canvas');
      R.width = side; R.height = side;
      const rctx = R.getContext('2d');
      rctx.translate(side, 0); rctx.scale(-1, 1);
      art.drawTextureKey(rctx, 'player_side', { w: 16, h: 16 });
      ctx.drawImage(L, 80, 40, 112, 112);
      ctx.drawImage(R, 1080, 40, 112, 112);

      ctx.fillStyle = '#c9a04a';
      ctx.font = 'bold 16px monospace';
      ctx.fillText('AIM LEFT → face LEFT', 24, 28);
      ctx.fillText('AIM RIGHT → face RIGHT (flipX)', 700, 28);
      ctx.fillStyle = '#e6e0d0';
      ctx.font = '12px monospace';
      ctx.fillText('sprite LEFT', 90, 165);
      ctx.fillText('sprite RIGHT', 1085, 165);
      return c.toDataURL('image/png');
    }, {
      leftB64: `data:image/png;base64,${fs.readFileSync(leftPath).toString('base64')}`,
      rightB64: `data:image/png;base64,${fs.readFileSync(rightPath).toString('base64')}`,
    });
    const facingPng = Buffer.from(facingBuf.replace(/^data:image\/png;base64,/, ''), 'base64');
    saveShot('v33-raid-facing.png', facingPng);

    // Biome combat with drops
    await page.evaluate(async () => {
      const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
      const me = raid?.me;
      if (!raid || !me) return;
      const { makeItem } = await import('/scorma-crawler/src/data/items.js');
      const drops = [
        { x: me.x + 28, y: me.y + 4, item: makeItem('ammo_light', 14) },
        { x: me.x - 24, y: me.y + 8, item: makeItem('c_bandage', 1) },
        { x: me.x + 8, y: me.y - 26, credits: 40 },
        { x: me.x - 8, y: me.y + 30, item: makeItem('ammo_shell', 6) },
      ];
      for (const d of drops) raid.spawnPickup?.(d);
      for (const pk of raid.pickups?.values?.() || []) {
        pk.seen = true;
        if (pk.sprite) { pk.sprite.setVisible(true); pk.sprite.setAlpha(1); }
      }
      for (const e of raid.enemies?.values?.() || []) {
        e.visible = true;
        e.sprite?.setVisible?.(true);
      }
    });
    await page.keyboard.down('KeyD');
    await page.waitForTimeout(250);
    await page.keyboard.up('KeyD');
    await page.mouse.click(920, 360);
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(OUT, 'v33-biome-combat.png') });
    saveShot('v33-biome-combat.png', path.join(OUT, 'v33-biome-combat.png'));
  } else {
    errors.push(`raid start failed: ${JSON.stringify(started)}`);
    await page.screenshot({ path: path.join(OUT, 'v33-raid-facing.png') });
    await page.screenshot({ path: path.join(OUT, 'v33-biome-combat.png') });
    saveShot('v33-raid-facing.png', path.join(OUT, 'v33-raid-facing.png'));
    saveShot('v33-biome-combat.png', path.join(OUT, 'v33-biome-combat.png'));
  }

  await browser.close();
  if (vite) {
    try { process.kill(-vite.pid, 'SIGTERM'); } catch (_) { vite.kill('SIGTERM'); }
  }

  for (const name of SHOTS) {
    if (!fs.existsSync(path.join(OPT, name))) errors.push(`missing artifact ${name}`);
  }

  const real = errors.filter((e) => !isNoise(e));
  console.log('stashUi', stashUi);
  console.log('artifacts', OUT, OPT);
  if (real.length) {
    console.error(real.join('\n'));
    process.exit(1);
  }
  console.log('v33-screenshots: PASS');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
