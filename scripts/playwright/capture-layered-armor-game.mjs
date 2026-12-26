/**
 * Lobby + raid screenshots for layered armor (v3.4.0).
 * Writes to /opt/cursor/artifacts/.
 */
import '../stub-location.mjs';
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { SAVE_KEY } from '../../src/config.js';
import { makeItem } from '../../src/data/items.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OPT = '/opt/cursor/artifacts';
fs.mkdirSync(OPT, { recursive: true });

const PORT = Number(process.env.SCORMA_PORT || 5195);
const BASE = process.env.SCORMA_URL || `http://127.0.0.1:${PORT}/scorma-crawler/`;
const PAGE_URL = `${BASE}${BASE.includes('?') ? '&' : '?'}debug=1`;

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

function armorPiece(id, durability) {
  const it = makeItem(id, 1);
  if (!it) return null;
  if (durability != null) it.durability = durability;
  return it;
}

function baseSave() {
  return {
    version: 6,
    name: 'ArmorTester',
    nameSet: true,
    credits: 99999,
    xp: 5000,
    level: 12,
    attrPoints: 0,
    attrNodes: ['core'],
    abilityLoadout: [null, null, null],
    keystoneToggles: {},
    stash: [
      armorPiece('armor_titan_helmet'),
      armorPiece('armor_shadowstep_vest'),
      armorPiece('armor_scrap_boots'),
    ].filter(Boolean),
    stashUpgrades: 2,
    loadoutPresets: [],
    loadout: {
      bag: [],
      primary: makeItem('gun_service_pistol', 1),
      secondary: null,
      melee: makeItem('melee_crowbar', 1),
      helmet: armorPiece('armor_ironclad_helmet', 70),
      vest: armorPiece('armor_ironclad_vest', 100),
      boots: armorPiece('armor_ironclad_boots', 70),
    },
    freeKit: false,
    freeLoadout: false,
    lore: [],
    unlockedBlueprints: [],
    stats: { raids: 0, extractions: 0, deaths: 0, kills: 0, bossKills: 0, creditsEarned: 0 },
    settings: { sound: false, shake: true, lowFx: false },
    cosmetics: {
      outfit: 'outfit_foundry',
      hat: 'hat_none',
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
  };
}

async function main() {
  const { chromium } = await import('playwright');
  const vite = await ensureVite();
  const errors = [];
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !isNoise(msg.text())) errors.push(`console: ${msg.text()}`);
  });

  await page.goto(PAGE_URL, { waitUntil: 'networkidle', timeout: 90000 });
  await page.evaluate(({ key, save }) => {
    localStorage.setItem(key, JSON.stringify(save));
  }, { key: SAVE_KEY, save: baseSave() });
  await page.reload({ waitUntil: 'networkidle', timeout: 90000 });
  await page.waitForTimeout(1200);

  // Lobby with Ironclad loadout
  await page.evaluate(() => { window.__scorma?.app?.stash?.(); });
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    const tabs = [...document.querySelectorAll('button, .nav button, .tabs button')];
    tabs.find((b) => /^lobby$/i.test((b.textContent || '').trim()))?.click();
  });
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(OPT, 'lobby-layered-armor.png'), fullPage: true });
  console.log('wrote', path.join(OPT, 'lobby-layered-armor.png'));

  // Stash / loadout check — Merge Stacks present, no Class Presets / Repair All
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
    };
  });
  if (!stashUi.hasMerge) errors.push('Merge Stacks button missing');
  if (stashUi.hasRepairAll) errors.push('Repair All still present');
  if (stashUi.hasClassPresets) errors.push('Class Presets still present');
  await page.screenshot({ path: path.join(OPT, 'stash-layered-armor.png'), fullPage: true });
  console.log('wrote', path.join(OPT, 'stash-layered-armor.png'), stashUi);

  // Actual raid with equipped Ironclad
  const started = await page.evaluate(() => {
    const app = window.__scorma?.app;
    try {
      app?.soloRaid?.('foundry', { freeKit: false });
      return { ok: true };
    } catch (e) {
      return { ok: false, reason: String(e?.message || e) };
    }
  });
  await page.waitForTimeout(4000);

  if (!started.ok) {
    errors.push(`raid start failed: ${JSON.stringify(started)}`);
  } else {
    await page.evaluate(() => {
      const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
      for (const e of raid?.enemies?.values?.() || []) {
        e.visible = true;
        e.sprite?.setVisible?.(true);
      }
    });
    await page.mouse.move(1000, 360);
    await page.waitForTimeout(400);
    await page.keyboard.down('KeyD');
    await page.waitForTimeout(300);
    await page.keyboard.up('KeyD');
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(OPT, 'raid-layered-armor.png') });
    console.log('wrote', path.join(OPT, 'raid-layered-armor.png'));

    // Cosmetics override in raid (hat hides helmet)
    await page.evaluate(() => {
      const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
      const me = raid?.me;
      me?.avatar?.applyCosmetics?.({
        outfit: 'outfit_foundry',
        hat: 'hat_archon_crown',
        aura: 'aura_ember',
        weaponSkin: 'weaponSkin_gold',
      });
    });
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(OPT, 'raid-cosmetics-hat-priority.png') });
    console.log('wrote', path.join(OPT, 'raid-cosmetics-hat-priority.png'));
  }

  await browser.close();
  if (vite) {
    try { process.kill(-vite.pid, 'SIGTERM'); } catch (_) { vite.kill('SIGTERM'); }
  }

  const real = errors.filter((e) => !isNoise(e));
  if (real.length) {
    console.error(real.join('\n'));
    process.exit(1);
  }
  console.log('capture-layered-armor-game: PASS');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
