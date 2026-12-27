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

    // Cosmetics: both hats in every facing, zoomed so seating is inspectable.
    async function captureHat(hatId, tag) {
      const seat = await page.evaluate((id) => {
        const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
        const me = raid?.me;
        if (!me?.avatar) return { ok: false, reason: 'no avatar' };
        me.avatar.applyCosmetics({
          outfit: 'outfit_foundry',
          hat: id,
          aura: 'aura_none',
          weaponSkin: 'weaponSkin_gold',
        });
        // Keep held weapon visible so grip seating can be inspected with the hat.
        // Force one visual tick so hat offsetY is applied before we measure.
        me.avatar.setVisual(me.x, me.y, Math.PI / 2, false, 'held_pistol', false, false);
        const hat = me.avatar.hat;
        const body = me.avatar.body;
        raid.cameras?.main?.setZoom?.(5.5);
        raid.cameras?.main?.centerOn?.(me.x, me.y);
        return {
          ok: true,
          hatKey: hat?.texture?.key,
          hatOrigin: [hat?.originX, hat?.originY],
          hatScale: hat?.scaleY,
          offsetY: hat?.y - me.y,
          bodyY: body?.y,
          hatY: hat?.y,
          hatVisible: hat?.visible,
          hideHelmet: me.avatar.look?.hideHelmet,
        };
      }, hatId);
      console.log('hat seat', tag, JSON.stringify(seat));
      if (!seat.ok) errors.push(`hat seat failed: ${JSON.stringify(seat)}`);
      // Band overlaps hairline; origin bottom ⇒ crown sits near −3.8…−4.0.
      if (seat.ok && (seat.offsetY < -5.0 || seat.offsetY > -3.2)) {
        errors.push(`hat ${tag} offsetY out of seat range: ${seat.offsetY}`);
      }
      const dirs = [
        { aim: Math.PI / 2, name: 'down' },
        { aim: Math.PI, name: 'side-left' },
        { aim: 0, name: 'side-right' },
        { aim: -Math.PI / 2, name: 'up' },
      ];
      for (const d of dirs) {
        await page.evaluate((a) => {
          const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
          const me = raid?.me;
          if (!me) return;
          me._facingTestAim = a;
          if (!raid._facingTestPatched) {
            const orig = raid.gatherInput.bind(raid);
            raid.gatherInput = () => {
              const input = orig();
              const ang = me._facingTestAim;
              if (Number.isFinite(ang)) {
                input.aimX = me.x + Math.cos(ang) * 120;
                input.aimY = me.y + Math.sin(ang) * 120;
              }
              return input;
            };
            raid._facingTestPatched = true;
          }
          raid.cameras?.main?.centerOn?.(me.x, me.y);
        }, d.aim);
        await page.waitForTimeout(280);
        const name = `raid-hat-${tag}-${d.name}.png`;
        await page.screenshot({ path: path.join(OPT, name) });
        console.log('wrote', path.join(OPT, name));
      }
    }

    await captureHat('hat_archon_crown', 'archon');
    await captureHat('hat_scout', 'scout');

    // Weapon grip seating — armored + armorless, all facings (held visible).
    async function captureWeaponGrip(tag, clearArmor) {
      await page.evaluate((strip) => {
        const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
        const me = raid?.me;
        if (!me?.avatar) return;
        if (strip && me.inv?.eq) {
          me.inv.eq.helmet = null;
          me.inv.eq.vest = null;
          me.inv.eq.boots = null;
        }
        me.cosmetics = {
          outfit: 'outfit_none', hat: 'hat_none', aura: 'aura_none', weaponSkin: 'weaponSkin_none',
        };
        me.avatar.applyCosmetics(me.cosmetics);
        me.avatar.applyEquipment?.(me.inv?.eq, me.cosmetics);
        me.activeSlot = 'weapon1';
        me.selectWeapon?.('weapon1');
        // Lock aim + force held_pistol so mouse / melee swap cannot drift the shot.
        me._lockAim = 0;
        if (!raid._gripLockPatched) {
          const origGather = raid.gatherInput.bind(raid);
          raid.gatherInput = () => {
            const input = origGather();
            const ang = me._lockAim;
            if (Number.isFinite(ang)) {
              input.aimX = me.x + Math.cos(ang) * 160;
              input.aimY = me.y + Math.sin(ang) * 160;
            }
            return input;
          };
          const av = me.avatar;
          const origSV = av.setVisual.bind(av);
          av.setVisual = (x, y, aim, moving, heldTex, downed, sprinting) => {
            const a = Number.isFinite(me._lockAim) ? me._lockAim : aim;
            av._aimSmooth = a;
            return origSV(x, y, a, moving, 'held_pistol', downed, sprinting);
          };
          raid._gripLockPatched = true;
        }
        const cam = raid.cameras?.main;
        if (cam) {
          cam.stopFollow?.();
          cam.setZoom(6);
          cam.centerOn(me.x, me.y);
          // Snap scroll immediately — centerOn alone can lag one frame.
          cam.setScroll(me.x - cam.width / (2 * cam.zoom), me.y - cam.height / (2 * cam.zoom));
        }
      }, clearArmor);
      const dirs = [
        { aim: Math.PI / 2, name: 'down' },
        { aim: Math.PI, name: 'side-left' },
        { aim: 0, name: 'side-right' },
        { aim: -Math.PI / 2, name: 'up' },
      ];
      for (const d of dirs) {
        await page.evaluate((a) => {
          const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
          const me = raid?.me;
          if (!me) return;
          me._lockAim = a;
          me._facingTestAim = a;
          me.aim = a;
          me.avatar._aimSmooth = a;
          raid.cameras?.main?.centerOn?.(me.x, me.y);
        }, d.aim);
        await page.waitForTimeout(350);
        const name = `raid-weapon-grip-${tag}-${d.name}.png`;
        await page.screenshot({ path: path.join(OPT, name) });
        console.log('wrote', path.join(OPT, name));
      }
    }

    await captureWeaponGrip('armored', false);
    await captureWeaponGrip('armorless', true);

    // Version badge proof from live raid HUD (must match latest commit, not 30f960c).
    await page.evaluate(() => {
      const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
      raid?.cameras?.main?.setZoom?.(1);
    });
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(OPT, 'version-badge-raid.png') });
    console.log('wrote', path.join(OPT, 'version-badge-raid.png'));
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
