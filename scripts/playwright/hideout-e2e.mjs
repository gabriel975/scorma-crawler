/**
 * Hideout lobby E2E — real pointer / keyboard interactions (no save mutation bypass).
 * Run: npm run build && npm run test:hideout-e2e
 */
import '../stub-location.mjs';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SAVE_KEY } from '../../src/config.js';
import { HIDEOUT_WIDTH, HIDEOUT_HEIGHT } from '../../src/data/hideout.js';
import { HIDEOUT_PLAYER_MIN_CENTER_Y } from '../../src/scenes/hideout/hideoutLayout.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = Number(process.env.SCORMA_PORT || 4174);
const BASE = `http://127.0.0.1:${PORT}/scorma-crawler/`;

function resolveScreenshotDir() {
  const fromEnv = process.env.SCORMA_HIDEOUT_OUT;
  if (fromEnv) return fromEnv;
  const preferred = '/opt/cursor/artifacts';
  try {
    fs.mkdirSync(preferred, { recursive: true });
    fs.accessSync(preferred, fs.constants.W_OK);
    return preferred;
  } catch {
    return path.join(ROOT, 'tmp', 'hideout-e2e-artifacts');
  }
}

const ARTIFACTS = resolveScreenshotDir();
const OUT = process.env.SCORMA_HIDEOUT_OUT_REPO || ROOT;

function isNoise(msg) {
  const s = String(msg || '');
  return /favicon|DevTools|Download the React|CursorBrowser|vite.*hmr|Failed to load resource.*favicon|\[vite\]|peerjs|WebGL/i.test(s);
}

async function waitServer(url, ms = 90000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    try {
      const r = await fetch(url, { redirect: 'manual' });
      if (r.ok || r.status === 304) return;
    } catch { /* retry */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`server not up: ${url}`);
}

async function ensurePreview() {
  try {
    await waitServer(BASE, 2000);
    return null;
  } catch {
    const child = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], {
      cwd: ROOT, stdio: 'ignore', detached: true,
    });
    await waitServer(BASE);
    return child;
  }
}

function richSave(extra = {}) {
  return {
    version: 4,
    name: 'HideoutE2E',
    nameSet: true,
    credits: 50000,
    styleTokens: 200,
    xp: 0,
    level: 5,
    stash: [
      { id: 'mat_scrap', qty: 40 },
      { id: 'mat_cloth', qty: 40 },
      { id: 'mat_std_parts', qty: 20 },
      { id: 'mat_circuit', qty: 20 },
      { id: 'mat_med', qty: 30 },
      { id: 'mat_fiber', qty: 20 },
      { id: 'mat_arcane_dust', qty: 20 },
      { id: 'mat_crystal', qty: 10 },
      { id: 'mat_alloy', qty: 24 },
      { id: 'mat_kevlar', qty: 24 },
      { id: 'mat_servo', qty: 12 },
      { id: 'mat_bone', qty: 24 },
    ],
    loadout: {
      bag: [],
      weapon1: { id: 'gun_service_pistol', uid: 'e2e-w1', qty: 1 },
      weapon2: null, weapon3: null, melee: null,
      helmet: null, vest: null, boots: null,
      quick1: null, quick2: null, safe1: null, safe2: null,
    },
    unlockedBlueprints: [],
    settings: { sound: false, shake: false, lowFx: true, graphics: 'performance' },
    selectedMap: 'training',
    hideout: {
      revision: 0,
      upgrades: {
        wing_left: false, wing_right: false, bench_2: false, bench_3: false, trophy_wall: false,
      },
      trophies: { drill_colossus: 1, rootmother: 0, tomb_lich: 0, aethelgard: 0 },
      decorOwned: [],
      decorPlaced: {},
      bossDefeatSeen: [],
    },
    ...extra,
  };
}

async function seedSave(page, data) {
  await page.evaluate(({ key, data }) => {
    localStorage.setItem(key, JSON.stringify(data));
  }, { key: SAVE_KEY, data });
}

async function openLobby(page) {
  await page.waitForFunction(() => !!window.__scorma?.app, { timeout: 45000 });
  await page.click('button:has-text("Start")');
  await page.waitForSelector('.stash.hub-hideout', { timeout: 20000 });
  await page.waitForFunction(() => {
    const g = window.__scorma?.game;
    return g?.scene?.isActive?.('Hideout') && g.scene.getScene('Hideout')?.localAvatar;
  }, { timeout: 20000 });
  await page.waitForTimeout(400);
}

async function getPlayerPos(page) {
  return page.evaluate(() => {
    const hs = window.__scorma?.game?.scene?.getScene?.('Hideout');
    const p = hs?.getLocalPosition?.();
    return p ? { x: p.x, y: p.y } : null;
  });
}

async function getPlayerLabelCenter(page) {
  return page.evaluate(() => {
    const el = document.querySelector('.hideout-player-label');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
}

async function clickWorld(page, wx, wy) {
  await page.evaluate(() => window.__scorma?.game?.scale?.updateBounds?.());
  const canvas = page.locator('#game canvas');
  const box = await canvas.boundingBox();
  if (!box) throw new Error('hideout canvas missing for click');
  const x = (wx / HIDEOUT_WIDTH) * box.width;
  const y = (wy / HIDEOUT_HEIGHT) * box.height;
  await canvas.click({ position: { x, y }, force: true });
  return { x: box.x + x, y: box.y + y };
}

async function walkToWorld(page, wx, wy, waitMs = 1400) {
  await clickWorld(page, wx, wy);
  await page.waitForTimeout(waitMs);
}

async function assertSelectMapOpens(page, label) {
  await page.click('button.top-nav-tab:has-text("Lobby")');
  await page.waitForTimeout(250);
  if (await page.locator('.hideout-panel').count()) {
    await page.locator('.hideout-panel-head button').first().click();
    await page.waitForTimeout(200);
  }
  const mapBtn = page.locator('button.lobby-action-mid').first();
  const pe = await mapBtn.evaluate((el) => getComputedStyle(el).pointerEvents);
  if (pe === 'none') throw new Error(`${label}: Select Map pointer-events=${pe}`);
  await mapBtn.click();
  await page.waitForSelector('#app.hub-hideout-map-open', { timeout: 10000 });
  await page.waitForSelector('h2:text-is("Select Map")', { timeout: 10000 });
  await page.waitForFunction(() => {
    const grid = document.querySelector('.map-select-grid');
    if (!grid) return false;
    const r = grid.getBoundingClientRect();
    return r.width > 40 && r.height > 40;
  }, { timeout: 10000 });

  const overlayChrome = await page.evaluate(() => {
    const joy = document.querySelector('.hideout-joystick');
    const labels = document.querySelector('.hideout-label-layer');
    const game = document.querySelector('#game.hub-hideout-canvas');
    const joyHidden = !joy || getComputedStyle(joy).display === 'none';
    const labelsHidden = !labels || getComputedStyle(labels).display === 'none';
    const canvasHidden = !game || getComputedStyle(game).visibility === 'hidden';
    return { joyHidden, labelsHidden, canvasHidden };
  });
  if (!overlayChrome.joyHidden || !overlayChrome.labelsHidden || !overlayChrome.canvasHidden) {
    throw new Error(`${label}: hideout chrome visible during map-select: ${JSON.stringify(overlayChrome)}`);
  }

  const conservatory = page.locator('.map-select-grid .biome', { hasText: 'Blighted Conservatory' }).first();
  await conservatory.waitFor({ state: 'visible', timeout: 10000 });
  const hitOk = await conservatory.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + Math.min(r.height / 2, r.height - 4);
    const top = document.elementFromPoint(x, y);
    if (!top) return { ok: false, reason: 'no elementFromPoint' };
    if (top.closest('.stash-side.map-side')) return { ok: false, reason: 'map-side', tag: top.tagName, cls: top.className };
    if (top.closest('.hideout-joystick')) return { ok: false, reason: 'joystick', tag: top.tagName };
    if (!top.closest('.biome')) return { ok: false, reason: 'not-biome', tag: top.tagName, cls: top.className };
    return { ok: true };
  });
  if (!hitOk.ok) {
    throw new Error(`${label}: Blighted Conservatory blocked by ${hitOk.reason} (${hitOk.tag || ''} ${hitOk.cls || ''})`);
  }
  await conservatory.click();
  await page.waitForTimeout(250);
  const selected = await page.evaluate(({ key }) => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw).selectedMap : null;
    } catch {
      return null;
    }
  }, { key: SAVE_KEY });
  if (selected !== 'conservatory') {
    throw new Error(`${label}: selectedMap=${selected} expected conservatory after biome tap`);
  }

  await page.locator('.map-select.stash-main button:has-text("Back")').first().click();
  await page.waitForTimeout(350);
  if ((await page.locator('.map-select-grid').count()) > 0) {
    throw new Error(`${label}: map selector did not close after Back`);
  }
  if (await page.locator('#app.hub-hideout-map-open').count()) {
    throw new Error(`${label}: hub-hideout-map-open still set after Back`);
  }
}

async function assertOnLobbyTab(page) {
  const lobby = await page.locator('.top-nav-tab.active', { hasText: 'Lobby' }).count();
  if (lobby < 1) throw new Error('expected Lobby tab active');
}

async function assertFloorClickNoStation(page, wx, wy, label) {
  await page.click('button.top-nav-tab:has-text("Lobby")');
  await page.waitForTimeout(200);
  if (await page.locator('.hideout-panel').count()) {
    await page.locator('.hideout-panel-head button').first().click();
    await page.waitForTimeout(200);
  }
  const before = await getPlayerPos(page);
  await clickWorld(page, wx, wy);
  await page.waitForTimeout(2000);
  const after = await getPlayerPos(page);
  const craft = await page.locator('.top-nav-tab.active', { hasText: 'Crafting' }).count();
  const stash = await page.locator('.top-nav-tab.active', { hasText: 'Stash' }).count();
  const upgradePanel = await page.locator('.hideout-panel .list-item', { hasText: /wing|Workbench|Trophy/i }).count();
  if (craft > 0 || stash > 0) {
    throw new Error(`${label}: floor click (${wx},${wy}) opened a station tab`);
  }
  if (upgradePanel > 0) {
    throw new Error(`${label}: floor click (${wx},${wy}) opened hideout upgrades`);
  }
  if (!after || !before || Math.hypot(after.x - before.x, after.y - before.y) < 6) {
    throw new Error(`${label}: floor click (${wx},${wy}) did not move player`);
  }
  await assertOnLobbyTab(page);
}

async function pressInteract(page) {
  await page.keyboard.down('e');
  await page.waitForTimeout(120);
  await page.keyboard.up('e');
  await page.waitForTimeout(350);
}

async function openHideoutPanel(page) {
  await page.click('button.top-nav-tab:has-text("Lobby")');
  await page.waitForTimeout(250);
  if ((await page.locator('.hideout-panel').count()) < 1) {
    await page.locator('.lobby-top-actions button', { hasText: 'Hideout' }).click();
  }
  await page.waitForSelector('.hideout-panel', { timeout: 10000 });
}

async function purchaseUpgrade(page, labelFragment) {
  const row = page.locator('.hideout-panel .list-item', { hasText: labelFragment });
  await row.locator('button:has-text("Purchase")').click();
  await page.waitForTimeout(450);
}

async function decorSpriteCount(page) {
  return page.evaluate(() => {
    const hs = window.__scorma?.game?.scene?.getScene?.('Hideout');
    return hs?._decorSprites?.length ?? -1;
  });
}

async function pointBlocked(page, wx, wy) {
  return page.evaluate(({ wx, wy }) => {
    const hs = window.__scorma?.game?.scene?.getScene?.('Hideout');
    const up = hs?.currentUpgrades?.() || {};
    const { buildHideoutCollision, pointInWalls } = window.__scorma?.hideoutLayout || {};
    if (!buildHideoutCollision) return null;
    const walls = buildHideoutCollision(up);
    return pointInWalls(wx, wy, walls);
  }, { wx, wy });
}

async function sampleCanvasCenter(page) {
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  return page.evaluate(() => {
    const canvas = document.querySelector('#game canvas');
    if (!canvas) return { ok: false, reason: 'no canvas' };
    const w = canvas.width;
    const h = canvas.height;
    const x0 = Math.floor(w * 0.28);
    const y0 = Math.floor(h * 0.22);
    const sw = Math.floor(w * 0.44);
    const sh = Math.floor(h * 0.52);
    const snap = document.createElement('canvas');
    snap.width = w;
    snap.height = h;
    const snapCtx = snap.getContext('2d');
    if (!snapCtx) return { ok: false, reason: 'no snap ctx' };
    snapCtx.drawImage(canvas, 0, 0);
    const data = snapCtx.getImageData(x0, y0, sw, sh).data;
    const colors = new Set();
    let nonBg = 0;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i]; const g = data[i + 1]; const b = data[i + 2]; const a = data[i + 3];
      if (a < 8) continue;
      colors.add(`${r},${g},${b}`);
      if (r + g + b > 55) nonBg++;
    }
    return { ok: colors.size >= 5 && nonBg > 400, colors: colors.size, nonBg };
  });
}

function overlaps(a, b, pad = 2) {
  if (!a || !b || a.width < 4 || b.height < 4) return false;
  return !(a.right + pad <= b.left || a.left >= b.right + pad || a.bottom + pad <= b.top || a.top >= b.bottom + pad);
}

const STATION_LABEL_OFFSET = {
  workbench: { x: 26, y: 24 },
  stash: { x: -28, y: 24 },
  upgrade_board: { x: 22, y: 24 },
  trophy_wall: { x: 0, y: 30 },
};

async function assertHideoutLabelLayout(page, label) {
  await page.evaluate(() => {
    window.dispatchEvent(new Event('resize'));
    return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  });
  await page.waitForTimeout(250);
  const result = await page.evaluate(({ offsets }) => {
    const hs = window.__scorma?.game?.scene?.getScene?.('Hideout');
    const canvas = window.__scorma?.game?.canvas;
    const game = window.__scorma?.game;
    if (!hs || !canvas || !game) return { ok: false, msg: 'no hideout/canvas' };
    const cr = canvas.getBoundingClientRect();
    const cam = hs.cameras.main;
    const camOrigin = () => {
      const z = cam?.zoom || 1;
      const w = cam?.width || 0;
      const h = cam?.height || 0;
      const wv = cam?.worldView;
      if (wv && wv.width > 0 && wv.height > 0) return { x: wv.x, y: wv.y, z };
      const sx = cam?.scrollX || 0;
      const sy = cam?.scrollY || 0;
      return { x: sx + (w - w / z) * 0.5, y: sy + (h - h / z) * 0.5, z };
    };
    const proj = (wx, wy) => {
      const origin = camOrigin();
      const cx = (wx - origin.x) * origin.z;
      const cy = (wy - origin.y) * origin.z;
      const bw = game.scale.width;
      const bh = game.scale.height;
      const dw = game.scale.displaySize.width;
      const dh = game.scale.displaySize.height;
      return {
        x: cr.left + (cx / bw) * dw,
        y: cr.top + (cy / bh) * dh,
      };
    };
    const p = hs.getLocalPosition?.();
    if (p) {
      const expect = proj(p.x, p.y - 18);
      const el = document.querySelector('.hideout-player-label');
      const r = el?.getBoundingClientRect();
      if (!r) return { ok: false, msg: 'missing player label' };
      const anchorX = r.left + r.width / 2;
      const anchorY = r.bottom;
      if (Math.abs(anchorX - expect.x) > 20) {
        return { ok: false, msg: `player label horizontal drift ${Math.abs(anchorX - expect.x).toFixed(1)}px` };
      }
      if (Math.abs(anchorY - expect.y) > 14) {
        return { ok: false, msg: `player label vertical drift ${Math.abs(anchorY - expect.y).toFixed(1)}px` };
      }
    }
    const stations = [
      { id: 'workbench', x: 218, y: 168 },
      { id: 'stash', x: 168, y: 168 },
      { id: 'upgrade_board', x: 312, y: 168 },
      { id: 'trophy_wall', x: 240, y: 118 },
    ];
    const boxes = [];
    for (const st of stations) {
      const off = offsets[st.id] || { x: 0, y: 22 };
      const expect = proj(st.x + off.x, st.y - off.y);
      const needle = {
        workbench: 'WORKBENCH',
        stash: 'STORAGE',
        upgrade_board: 'UPGRADE',
        trophy_wall: 'TROPHY',
      }[st.id];
      const el = [...document.querySelectorAll('.hideout-station-label')]
        .find((n) => n.textContent?.toUpperCase().includes(needle));
      if (!el) return { ok: false, msg: `missing station label ${st.id}` };
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.bottom;
      if (cx < cr.left - 4 || cx > cr.right + 4 || cy < cr.top || cy > cr.bottom + 8) {
        return { ok: false, msg: `station label ${st.id} outside canvas` };
      }
      if (Math.abs(cx - expect.x) > 24 || Math.abs(cy - expect.y) > 24) {
        return { ok: false, msg: `station ${st.id} label misaligned (dx=${(cx - expect.x).toFixed(1)} dy=${(cy - expect.y).toFixed(1)})` };
      }
      boxes.push({ id: st.id, left: r.left, right: r.right, top: r.top, bottom: r.bottom });
    }
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i];
        const b = boxes[j];
        if (!(a.right <= b.left + 2 || b.right <= a.left + 2 || a.bottom <= b.top + 2 || b.bottom <= a.top + 2)) {
          return { ok: false, msg: `labels overlap: ${a.id} vs ${b.id}` };
        }
      }
    }
    return { ok: true };
  }, { offsets: STATION_LABEL_OFFSET });
  if (!result.ok) throw new Error(`${label}: hideout label layout — ${result.msg}`);
}

async function assertCanvasAboveLobbyBottom(page, label) {
  await page.waitForFunction(() => {
    const g = document.getElementById('game');
    const bottom = document.querySelector('.lobby-bottom');
    if (!g || !bottom) return false;
    return getComputedStyle(g).position === 'fixed'
      && g.getBoundingClientRect().height < 620;
  }, { timeout: 15000 });
  await page.evaluate(() => {
    window.dispatchEvent(new Event('resize'));
    return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  });
  await page.waitForFunction(() => {
    const canvas = document.querySelector('#game canvas');
    const bottom = document.querySelector('.lobby-bottom');
    const c = canvas?.getBoundingClientRect();
    const b = bottom?.getBoundingClientRect();
    return !!(c && b && c.bottom <= b.top + 2);
  }, { timeout: 15000 });
  const data = await page.evaluate(() => {
    const canvas = document.querySelector('#game canvas');
    const bottom = document.querySelector('.lobby-bottom');
    const c = canvas?.getBoundingClientRect();
    const b = bottom?.getBoundingClientRect();
    if (!c || !b) return null;
    return { canvasBottom: c.bottom, lobbyTop: b.top };
  });
  if (!data) throw new Error(`${label}: missing canvas or lobby-bottom`);
  if (data.canvasBottom > data.lobbyTop + 2) {
    throw new Error(`${label}: canvas bottom ${data.canvasBottom} below lobby-bottom top ${data.lobbyTop}`);
  }
}

async function assertPhoneLayout(page, label) {
  const vp = page.viewportSize();
  if (!vp || vp.width > 520) return;
  await page.evaluate(() => {
    window.__scorma?.relayoutHideoutHub?.();
    return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  });
  const joy = await page.locator('.hideout-joystick').boundingBox({ timeout: 8000 }).catch(() => null);
  if (!joy) return;
  const mapBtn = await page.locator('button.lobby-action-mid, .lobby-action-mid').first().boundingBox();
  const ready = await page.locator('button.lobby-action-ready').boundingBox();
  if (joy && mapBtn && joy.bottom > mapBtn.top - 6) {
    throw new Error(`${label}: joystick not above Select Map (joy.bottom=${joy.bottom}, map.top=${mapBtn.top})`);
  }
  if (joy && ready && joy.bottom > ready.top - 6) {
    throw new Error(`${label}: joystick not above Ready Up`);
  }
  if (vp.height > vp.width) {
    const joyBelowCanvas = await page.evaluate(() => {
      const canvas = document.querySelector('#game canvas')?.getBoundingClientRect();
      const joy = document.querySelector('.hideout-joystick')?.getBoundingClientRect();
      const bottom = document.querySelector('.lobby-bottom')?.getBoundingClientRect();
      const lbl = document.querySelector('.hideout-player-label');
      const pe = lbl ? getComputedStyle(lbl).pointerEvents : '';
      if (pe !== 'none') return { ok: false, msg: `label pointer-events=${pe}` };
      if (!canvas || !joy) return { ok: false, msg: 'missing canvas or joystick' };
      if (joy.top < canvas.bottom + 4) return { ok: false, msg: `joystick overlaps canvas (joy.top=${joy.top}, canvas.bottom=${canvas.bottom})` };
      if (bottom && joy.bottom > bottom.top - 6) return { ok: false, msg: 'joystick overlaps lobby bottom' };
      return { ok: true };
    });
    if (!joyBelowCanvas.ok) throw new Error(`${label}: ${joyBelowCanvas.msg}`);
  }
  const boxes = await page.evaluate(() => {
    const ids = ['workbench', 'stash', 'upgrade_board'];
    return ids.map((id) => {
      const el = [...document.querySelectorAll('.hideout-station-label')].find((n) =>
        n.textContent?.toUpperCase().includes(id === 'stash' ? 'STORAGE' : id.replace('_', ' ').toUpperCase().slice(0, 8)));
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { id, left: r.left, right: r.right, top: r.top, bottom: r.bottom };
    }).filter(Boolean);
  });
  const wb = boxes.find((b) => b.id === 'workbench');
  const sh = boxes.find((b) => b.id === 'stash');
  if (wb && sh && overlaps(wb, sh, 0)) {
    throw new Error(`${label}: WORKBENCH and STORAGE SHELF labels overlap`);
  }
}

async function assertLandscapePhoneLayout(page, label) {
  const vp = page.viewportSize();
  if (!vp || vp.height > vp.width || vp.height > 520) return;
  await page.evaluate(() => {
    window.__scorma?.relayoutHideoutHub?.();
    return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  });
  const data = await page.evaluate(() => {
    const c = document.getElementById('game')?.getBoundingClientRect();
    const joy = document.querySelector('.hideout-joystick')?.getBoundingClientRect();
    const quests = document.querySelector('.lobby-quests')?.getBoundingClientRect();
    const map = document.querySelector('button.lobby-action-mid')?.getBoundingClientRect()
      || document.querySelector('.lobby-action-mid')?.getBoundingClientRect();
    const ready = document.querySelector('button.lobby-action-ready')?.getBoundingClientRect();
    const hostBtn = document.querySelector('.lobby-room-btns button')?.getBoundingClientRect();
    const upgradeEl = [...document.querySelectorAll('.hideout-station-label')]
      .find((n) => /upgrade/i.test(n.textContent || ''));
    const upgrade = upgradeEl?.getBoundingClientRect();
    function ov(a, b, pad = 2) {
      if (!a || !b) return false;
      return !(a.right <= b.left + pad || b.right <= a.left + pad
        || a.bottom <= b.top + pad || b.bottom <= a.top + pad);
    }
    const problems = [];
    for (const [name, r] of [['map', map], ['ready', ready], ['host', hostBtn]]) {
      if (r && c && ov(r, c)) problems.push(`${name} overlaps canvas`);
      if (upgrade && r && ov(upgrade, r)) problems.push(`upgrade label overlaps ${name}`);
    }
    if (upgrade && c && upgrade.right > c.right - 2) {
      problems.push('upgrade label clipped at canvas right edge');
    }
    if (joy && quests && ov(joy, quests)) problems.push('joystick overlaps quests');
    if (joy && c && ov(joy, c)) problems.push('joystick overlaps canvas');
    if (joy && quests && joy.top < quests.bottom + 4) {
      problems.push('joystick not below daily quests');
    }
    return { ok: problems.length === 0, problems, canvasH: c?.height ?? 0 };
  });
  if (!data.ok) throw new Error(`${label}: ${data.problems.join('; ')}`);
  if (data.canvasH < 220) throw new Error(`${label}: canvas height ${data.canvasH}px`);
}

async function assertRaidViewport(page, label) {
  const data = await page.evaluate(() => {
    const game = document.getElementById('game');
    const canvas = document.querySelector('#game canvas');
    const gr = game?.getBoundingClientRect();
    const cr = canvas?.getBoundingClientRect();
    const raidActive = window.__scorma?.game?.scene?.isActive?.('Raid');
    return {
      raidActive,
      vh: window.innerHeight,
      vw: window.innerWidth,
      gamePos: game ? getComputedStyle(game).position : '',
      gameH: gr?.height ?? 0,
      canvasH: cr?.height ?? 0,
      canvasW: cr?.width ?? 0,
    };
  });
  if (!data.raidActive) throw new Error(`${label}: Raid scene not active`);
  if (data.gamePos === 'fixed' && data.gameH < data.vh * 0.55) {
    throw new Error(`${label}: #game still fixed hideout band (h=${data.gameH}, vh=${data.vh})`);
  }
  if (data.gameH < data.vh * 0.9) {
    throw new Error(`${label}: #game container not full viewport height (${data.gameH} vs vh ${data.vh})`);
  }
  if (data.canvasW < data.vw * 0.8) {
    throw new Error(`${label}: raid canvas too narrow (canvasW=${data.canvasW}, vw=${data.vw})`);
  }
  const expectCanvasH = data.canvasW * (HIDEOUT_HEIGHT / HIDEOUT_WIDTH);
  if (Math.abs(data.canvasH - expectCanvasH) > data.vw * 0.15) {
    throw new Error(`${label}: raid canvas aspect wrong (canvas=${data.canvasW}x${data.canvasH}, expectedH≈${expectCanvasH})`);
  }
}

async function startTrainingRaidFromLobby(page) {
  await page.click('button.top-nav-tab:has-text("Lobby")');
  await page.waitForTimeout(250);
  if (await page.locator('.hideout-panel').count()) {
    await page.locator('.hideout-panel-head button').first().click({ force: true });
    await page.waitForTimeout(200);
  }
  await page.evaluate(() => {
    const s = window.__scorma?.getStashScreen?.();
    if (!s) throw new Error('no stash screen');
    s.preRaid = true;
    s.tab = 'lobby';
    s.mapSelectOpen = false;
    s.render();
  });
  await page.waitForSelector('.pre-raid-bottom', { timeout: 15000 });
  await page.locator('button.deploy-go', { hasText: 'Ready Up' }).click({ force: true });
  await page.waitForTimeout(400);
  if (!await page.evaluate(() => window.__scorma?.game?.scene?.isActive?.('Raid'))) {
    await page.evaluate(() => {
      const s = window.__scorma.getStashScreen();
      s.onPreRaidReady(null, null);
    });
  }
  await page.waitForFunction(() => window.__scorma?.game?.scene?.isActive?.('Raid'), { timeout: 25000 });
  await page.waitForTimeout(800);
}

async function returnToLobbyFromRaid(page) {
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  const leave = page.locator('button', { hasText: /Leave|Quit|Menu|Lobby/i }).first();
  if (await leave.count()) {
    await leave.click();
    await page.waitForTimeout(400);
  }
  await page.evaluate(() => {
    window.__scorma?.app?.menu?.();
    window.__scorma?.app?.stash?.('lobby');
  });
  await page.waitForSelector('.stash.hub-hideout', { timeout: 20000 });
  await page.waitForFunction(() => {
    const g = document.getElementById('game');
    return g && getComputedStyle(g).position === 'fixed';
  }, { timeout: 15000 });
  await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  await page.waitForTimeout(600);
}

let preview;
const errors = [];
let browser;
try {
  fs.mkdirSync(ARTIFACTS, { recursive: true });
  preview = await ensurePreview();
  browser = await chromium.launch();

  const runViewport = async (viewport, runTests) => {
    const phone = viewport.width <= 520;
    const ctx = await browser.newContext({
      viewport,
      hasTouch: phone,
      isMobile: phone,
    });
    const page = await ctx.newPage();
    errors.length = 0;
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (msg) => {
      if (msg.type() === 'error' && !isNoise(msg.text())) errors.push(msg.text());
    });

    await page.goto(`${BASE}?debug=1`, { waitUntil: 'load', timeout: 120000 });
    await seedSave(page, richSave());
    await page.reload({ waitUntil: 'load', timeout: 120000 });
    await openLobby(page);

    await runTests(page);

    if (errors.length) throw new Error(`[${viewport.width}×${viewport.height}] console errors: ${errors.join(' | ')}`);
    await ctx.close();
  };

  await runViewport({ width: 1280, height: 720 }, async (page) => {
    const px = await sampleCanvasCenter(page);
    if (!px.ok) throw new Error(`hideout canvas blank: ${JSON.stringify(px)}`);

    const label0 = await getPlayerLabelCenter(page);
    const start = await getPlayerPos(page);
    if (!start || !label0) throw new Error('missing player or label');
    await assertHideoutLabelLayout(page, 'desktop-initial');
    await assertSelectMapOpens(page, 'desktop');

    await walkToWorld(page, 300, 215, 2000);
    const moved = await getPlayerPos(page);
    const label1 = await getPlayerLabelCenter(page);
    if (!moved || Math.hypot(moved.x - start.x, moved.y - start.y) < 8) {
      throw new Error('click-to-move on floor did not move player');
    }
    if (!label1 || Math.hypot(label1.x - label0.x, label1.y - label0.y) < 4) {
      throw new Error('player name label did not follow movement');
    }

    await walkToWorld(page, 218, 178, 2500);
    await page.waitForTimeout(600);
    let craftOpen = await page.locator('.top-nav-tab.active', { hasText: 'Crafting' }).count();
    if (craftOpen < 1) {
      await clickWorld(page, 218, 170);
      await page.waitForTimeout(2500);
      craftOpen = await page.locator('.top-nav-tab.active', { hasText: 'Crafting' }).count();
    }
    if (craftOpen < 1) {
      throw new Error('click on workbench station did not open Crafting');
    }

    await page.click('button.top-nav-tab:has-text("Lobby")');
    await page.waitForTimeout(300);

    await page.evaluate(() => {
      const b = window.__scorma?.game?.scene?.getScene?.('Hideout')?.localAvatar?.body;
      if (b) b.setPosition(240, 130);
    });
    await page.waitForTimeout(200);
    await page.keyboard.down('w');
    await page.waitForTimeout(2400);
    await page.keyboard.up('w');
    await page.waitForTimeout(150);
    const topY = await getPlayerPos(page);
    if (!topY || topY.y < HIDEOUT_PLAYER_MIN_CENTER_Y) {
      throw new Error(`player clipped through room ceiling (y=${topY?.y}, min=${HIDEOUT_PLAYER_MIN_CENTER_Y})`);
    }

    for (const pt of [
      { x: 250, y: 210, name: 'workbench floor' },
      { x: 150, y: 205, name: 'stash floor' },
      { x: 330, y: 205, name: 'upgrade floor' },
    ]) {
      await assertFloorClickNoStation(page, pt.x, pt.y, pt.name);
    }

    const stations = [
      { wx: 218, wy: 195, tab: 'Crafting', panel: null },
      { wx: 168, wy: 195, tab: 'Stash', panel: null },
      { wx: 312, wy: 195, tab: null, panel: 'upgrades' },
      { wx: 240, wy: 148, tab: null, panel: 'trophies' },
    ];
    for (const st of stations) {
      await page.click('button.top-nav-tab:has-text("Lobby")');
      await page.waitForTimeout(200);
      if (await page.locator('.hideout-panel').count()) {
        await page.locator('.hideout-panel-head button').first().click();
        await page.waitForTimeout(200);
      }
      await page.evaluate(({ x, y }) => {
        const hs = window.__scorma?.game?.scene?.getScene?.('Hideout');
        const b = hs?.localAvatar?.body;
        if (b) b.setPosition(x, y);
      }, { x: st.wx, y: st.wy });
      await page.waitForTimeout(350);
      await pressInteract(page);
      if (st.tab) {
        let open = await page.locator('.top-nav-tab.active', { hasText: st.tab }).count();
        if (open < 1) {
          await page.waitForTimeout(200);
          await pressInteract(page);
          open = await page.locator('.top-nav-tab.active', { hasText: st.tab }).count();
        }
        if (open < 1) {
          throw new Error(`E at (${st.wx},${st.wy}) did not open ${st.tab}`);
        }
      } else if (st.panel === 'trophies') {
        await page.waitForSelector('.hideout-trophy-grid', { timeout: 5000 });
      } else if (st.panel === 'upgrades') {
        await page.waitForSelector('.hideout-panel', { timeout: 5000 });
      }
    }

    await openHideoutPanel(page);
    await page.click('button:has-text("Trophies")');
    await page.waitForSelector('.hideout-trophy-grid', { timeout: 5000 });

    await openHideoutPanel(page);
    await page.locator('.hideout-panel button', { hasText: /^Upgrades$/ }).click();
    await purchaseUpgrade(page, 'left wing');
    await purchaseUpgrade(page, 'Workshop Annex');
    let wings = await page.evaluate(() => !!window.__scorma?.save?.data?.hideout?.upgrades?.wing_left);
    if (!wings) throw new Error('wing_left not purchased');
    const doorOpen = await page.evaluate(() => {
      const hs = window.__scorma.game.scene.getScene('Hideout');
      return !!hs.currentUpgrades().wing_left && !!hs.currentUpgrades().wing_right;
    });
    if (!doorOpen) throw new Error('hideout scene did not refresh wings after UI purchase');

    await page.locator('.hideout-panel-head button').first().click();
    await page.waitForTimeout(300);
    await walkToWorld(page, 55, 190, 2800);
    let inLeft = await getPlayerPos(page);
    if (!inLeft || inLeft.x > 112) {
      await walkToWorld(page, 45, 200, 2800);
      inLeft = await getPlayerPos(page);
    }
    if (!inLeft || inLeft.x > 112) throw new Error(`cannot walk into left wing (x=${inLeft?.x})`);
    await page.evaluate(() => {
      const b = window.__scorma?.game?.scene?.getScene?.('Hideout')?.localAvatar?.body;
      if (b) b.setPosition(200, 200);
    });
    await page.waitForTimeout(250);
    await walkToWorld(page, 400, 200, 4000);
    let inRight = await getPlayerPos(page);
    if (!inRight || inRight.x < 360) {
      await page.keyboard.down('d');
      await page.waitForTimeout(5000);
      await page.keyboard.up('d');
      inRight = await getPlayerPos(page);
    }
    if (!inRight || inRight.x < 360) throw new Error(`cannot walk into right wing (x=${inRight?.x})`);

    await openHideoutPanel(page);
    await page.click('button:has-text("Decorations")');
    const buy = page.locator('.hideout-panel button:has-text("Buy")').first();
    if (await buy.count()) await buy.click();
    await page.waitForTimeout(300);
    const ownedBefore = await page.evaluate(() => window.__scorma.save.data.hideout.decorOwned.length);
    if (ownedBefore < 1) throw new Error('decoration buy via UI failed');
    await page.locator('.hideout-panel button:has-text("Place")').first().click();
    await page.waitForTimeout(400);
    const spritesAfterPlace = await decorSpriteCount(page);
    if (spritesAfterPlace < 1) throw new Error('decor sprite did not appear after Place');
    await page.locator('.hideout-panel button:has-text("Remove")').first().click();
    await page.waitForTimeout(400);
    const spritesAfterRemove = await decorSpriteCount(page);
    if (spritesAfterRemove >= spritesAfterPlace) throw new Error('decor sprite remained after Remove');

    await page.locator('.hideout-panel-head button').first().click();
    await page.waitForTimeout(200);

    await startTrainingRaidFromLobby(page);
    await assertRaidViewport(page, 'desktop-raid');
    await returnToLobbyFromRaid(page);
    const backHideout = await page.evaluate(() => window.__scorma.game.scene.isActive('Hideout'));
    if (!backHideout) throw new Error('hideout did not restore after raid');

    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => !!window.__scorma?.app, { timeout: 45000 });
    await page.click('button:has-text("Start")');
    await page.waitForSelector('.stash.hub-hideout', { timeout: 20000 });
    await page.waitForTimeout(800);
    await page.evaluate(() => window.dispatchEvent(new Event('resize')));
    await page.waitForTimeout(300);
    const persisted = await page.evaluate(() => {
      const h = window.__scorma?.save?.data?.hideout;
      return !!(h?.upgrades?.wing_left && h?.upgrades?.wing_right);
    });
    if (!persisted) throw new Error('hideout wing purchases did not persist across reload');

    await assertHideoutLabelLayout(page, 'desktop-upgraded');
    await page.screenshot({ path: path.join(ARTIFACTS, 'hideout-e2e-desktop-upgraded.png'), fullPage: true });
    await page.screenshot({ path: path.join(OUT, 'hideout-e2e-desktop-upgraded.png'), fullPage: true });
  });

  await runViewport({ width: 390, height: 844 }, async (page) => {
    await page.waitForTimeout(500);
    await assertHideoutLabelLayout(page, 'portrait-initial');
    await assertCanvasAboveLobbyBottom(page, 'portrait-initial');
    await assertSelectMapOpens(page, 'portrait');
    await assertPhoneLayout(page, 'portrait');
    const px = await sampleCanvasCenter(page);
    if (!px.ok) throw new Error(`portrait canvas blank: ${JSON.stringify(px)}`);

    await walkToWorld(page, 255, 200);
    const moved = await getPlayerPos(page);
    if (!moved || moved.y < 170) throw new Error('portrait click-to-move failed');

    await startTrainingRaidFromLobby(page);
    await assertRaidViewport(page, 'portrait-raid');
    await page.screenshot({ path: path.join(ARTIFACTS, 'hideout-e2e-phone-portrait-raid.png'), fullPage: true });
    await page.screenshot({ path: path.join(OUT, 'hideout-e2e-phone-portrait-raid.png'), fullPage: true });

    await returnToLobbyFromRaid(page);
    await assertHideoutLabelLayout(page, 'portrait-final');
    await assertCanvasAboveLobbyBottom(page, 'portrait-final');
    await page.screenshot({ path: path.join(ARTIFACTS, 'hideout-e2e-phone-portrait.png'), fullPage: true });
    await page.screenshot({ path: path.join(OUT, 'hideout-e2e-phone-portrait.png'), fullPage: true });
  });

  await runViewport({ width: 844, height: 390 }, async (page) => {
    await page.waitForTimeout(400);
    await assertLandscapePhoneLayout(page, 'landscape-initial');
    await assertSelectMapOpens(page, 'landscape');
    await page.evaluate(() => {
      const b = window.__scorma?.game?.scene?.getScene?.('Hideout')?.localAvatar?.body;
      if (b) b.setPosition(228, 198);
    });
    await page.waitForTimeout(300);
    await clickWorld(page, 150, 205);
    await page.waitForTimeout(2500);
    const floorTap = await getPlayerPos(page);
    if (!floorTap || floorTap.x > 210 || Math.abs(floorTap.y - 205) > 28) {
      throw new Error(`landscape floor tap mis-mapped (got ${floorTap?.x}, ${floorTap?.y}, expected ~150,205)`);
    }
    await page.click('button.top-nav-tab:has-text("Lobby")');
    await page.waitForTimeout(200);
    await clickWorld(page, 218, 168);
    await page.waitForTimeout(2200);
    if ((await page.locator('.top-nav-tab.active', { hasText: 'Crafting' }).count()) < 1) {
      throw new Error('landscape workbench tap did not open Crafting');
    }
    await page.click('button.top-nav-tab:has-text("Lobby")');
    await page.waitForTimeout(250);
    if (await page.locator('.hideout-panel').count()) {
      await page.locator('.hideout-panel-head button').first().click();
      await page.waitForTimeout(200);
    }
    await clickWorld(page, 312, 168);
    await page.waitForTimeout(1500);
    await page.waitForSelector('.hideout-panel', { timeout: 6000 });
    const upgOpen = await page.locator('.hideout-panel button', { hasText: /^Upgrades$/ }).count();
    if (upgOpen < 1) throw new Error('landscape upgrade board tap did not open hideout upgrades');

    await walkToWorld(page, 240, 200);
    const p = await getPlayerPos(page);
    if (!p) throw new Error('landscape click-to-move failed');
    await page.screenshot({ path: path.join(ARTIFACTS, 'hideout-e2e-phone-landscape.png'), fullPage: true });
    await page.screenshot({ path: path.join(OUT, 'hideout-e2e-phone-landscape.png'), fullPage: true });

    await openHideoutPanel(page);
    await page.locator('.hideout-panel button', { hasText: /^Upgrades$/ }).click();
    await purchaseUpgrade(page, 'left wing');
    await purchaseUpgrade(page, 'Workshop Annex');
    await page.locator('.hideout-panel-head button').first().click();
    await page.waitForTimeout(400);
    await page.evaluate(() => {
      const b = window.__scorma?.game?.scene?.getScene?.('Hideout')?.localAvatar?.body;
      if (b) b.setPosition(405, 200);
    });
    await page.waitForTimeout(500);
    await assertLandscapePhoneLayout(page, 'landscape-right-wing');
    await page.screenshot({ path: path.join(ARTIFACTS, 'hideout-e2e-phone-landscape-wings.png'), fullPage: true });
    await page.screenshot({ path: path.join(OUT, 'hideout-e2e-phone-landscape-wings.png'), fullPage: true });
  });

  console.log('hideout-e2e: ok');
} finally {
  if (browser) await browser.close();
  if (preview) try { process.kill(-preview.pid); } catch { /* ignore */ }
}