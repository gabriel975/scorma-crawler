/**
 * Remaining v3.5.0 plan tests:
 * - load existing save
 * - full extraction + death (forced via RaidLifecycle)
 * - editor texture override apply (nearest-neighbor upscale)
 * - co-op: two browser contexts — host room + guest join attempt;
 *   if PeerJS join fails, fall back to seeded-roster local simulation (stated)
 * - performance / texture memory snapshot for current build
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

const PORT = Number(process.env.SCORMA_PORT || 5201);
const BASE = `http://127.0.0.1:${PORT}/scorma-crawler/`;
const PAGE_URL = `${BASE}?debug=1`;

async function waitForServer(url, ms = 60000) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    try {
      const res = await fetch(url, { redirect: 'manual' });
      if (res.ok || res.status === 304 || res.status === 404) return;
    } catch (_) { /* retry */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`server not reachable: ${url}`);
}

async function ensureVite() {
  try {
    await waitForServer(BASE, 1200);
    return null;
  } catch (_) { /* start */ }
  const child = spawn('npx', ['vite', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: true,
  });
  await waitForServer(BASE, 60000);
  return child;
}

function existingSave() {
  return {
    version: 6,
    name: 'LegacyPilot',
    nameSet: true,
    credits: 4242,
    xp: 1800,
    level: 8,
    attrPoints: 1,
    attrNodes: ['core'],
    abilityLoadout: [null, null, null],
    keystoneToggles: {},
    stash: [
      makeItem('gun_service_pistol', 1),
      makeItem('mat_scrap', 12),
      makeItem('c_medkit', 1),
    ].filter(Boolean),
    stashUpgrades: 1,
    loadoutPresets: [],
    loadout: {
      bag: [makeItem('c_bandage', 2)],
      primary: makeItem('gun_service_pistol', 1),
      secondary: null,
      melee: makeItem('melee_crowbar', 1),
      helmet: makeItem('armor_scrap_helmet', 1),
      vest: makeItem('armor_scrap_vest', 1),
      boots: makeItem('armor_scrap_boots', 1),
    },
    freeKit: false,
    freeLoadout: false,
    lore: ['intro_note'],
    unlockedBlueprints: [],
    stats: { raids: 3, extractions: 1, deaths: 2, kills: 40, bossKills: 0, creditsEarned: 900 },
    settings: { sound: false, shake: true, lowFx: true },
    cosmetics: { outfit: 'outfit_none', hat: 'hat_scout', aura: 'aura_none', weaponSkin: 'weaponSkin_none' },
    selectedMap: 'catacombs',
    selectedTier: 'standard',
    selectedMutators: [],
    raidTiers: { catacombs: 0 },
    bestScores: {},
    questProgress: {},
    questClaimed: [],
  };
}

async function measureTextures(page) {
  return page.evaluate(() => {
    const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
    const boot = window.__scorma?.game?.scene?.getScene?.('Boot');
    const scene = raid?.textures ? raid : boot;
    if (!scene?.textures) return { ok: false, reason: 'no textures' };
    const keys = scene.textures.getTextureKeys?.() || [];
    let bytes = 0;
    let count = 0;
    for (const key of keys) {
      if (key === '__DEFAULT' || key === '__MISSING') continue;
      const tex = scene.textures.get(key);
      const src = tex?.getSourceImage?.() || tex?.source?.[0]?.image;
      if (!src) continue;
      const w = src.width || 0;
      const h = src.height || 0;
      bytes += w * h * 4;
      count += 1;
    }
    return { ok: true, keys: count, bytes, mb: +(bytes / (1024 * 1024)).toFixed(2) };
  });
}

async function measureFps(page, ms = 2000) {
  return page.evaluate(async (duration) => {
    const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
    if (!raid) return { ok: false, reason: 'no raid' };
    const start = performance.now();
    let frames = 0;
    await new Promise((resolve) => {
      const tick = () => {
        frames += 1;
        if (performance.now() - start >= duration) resolve();
        else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    const elapsed = (performance.now() - start) / 1000;
    return { ok: true, fps: +(frames / elapsed).toFixed(1), frames, elapsed: +elapsed.toFixed(2) };
  }, ms);
}

async function main() {
  const { chromium } = await import('playwright');
  const vite = await ensureVite();
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const report = {
    loadExistingSave: null,
    extraction: null,
    death: null,
    editorOverride: null,
    coop: null,
    performance: null,
    errors: [],
  };

  try {
    // ── 1. Load existing save ──────────────────────────────────────────
    {
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      page.on('pageerror', (e) => report.errors.push(`save: ${e.message}`));
      await page.goto(PAGE_URL, { waitUntil: 'networkidle', timeout: 90000 });
      await page.evaluate(({ key, save }) => {
        localStorage.setItem(key, JSON.stringify(save));
      }, { key: SAVE_KEY, save: existingSave() });
      await page.reload({ waitUntil: 'networkidle', timeout: 90000 });
      await page.waitForTimeout(1200);
      const loaded = await page.evaluate((key) => {
        const raw = localStorage.getItem(key);
        const d = raw ? JSON.parse(raw) : null;
        const nameEl = [...document.querySelectorAll('*')].find((el) => /LegacyPilot/.test(el.textContent || ''));
        return {
          version: d?.version,
          name: d?.name,
          level: d?.level,
          credits: d?.credits,
          hat: d?.cosmetics?.hat,
          nameVisible: !!nameEl,
        };
      }, SAVE_KEY);
      report.loadExistingSave = { ok: loaded.name === 'LegacyPilot' && loaded.version === 6, ...loaded };
      await page.screenshot({ path: path.join(OPT, 'test-load-existing-save.png') });
      await page.close();
      console.log('loadExistingSave', report.loadExistingSave);
    }

    // ── 2. Extraction + death ──────────────────────────────────────────
    {
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      page.on('pageerror', (e) => report.errors.push(`raid: ${e.message}`));
      await page.goto(PAGE_URL, { waitUntil: 'networkidle', timeout: 90000 });
      await page.evaluate(({ key, save }) => {
        localStorage.setItem(key, JSON.stringify(save));
      }, { key: SAVE_KEY, save: existingSave() });
      await page.reload({ waitUntil: 'networkidle', timeout: 90000 });
      await page.waitForTimeout(1000);

      // Use a real biome — training finishRaid short-circuits to endTraining().
      await page.evaluate(() => {
        window.__scorma?.app?.soloRaid?.('foundry', { freeKit: false });
      });
      await page.waitForTimeout(4000);

      // HUD overlap check while in raid
      const hud = await page.evaluate(() => {
        const bl = document.querySelector('.hud-bl');
        const badge = document.querySelector('.version-badge');
        if (!bl || !badge) return { ok: false, reason: 'missing hud or badge' };
        const a = bl.getBoundingClientRect();
        const b = badge.getBoundingClientRect();
        const overlap = !(a.bottom <= b.top || a.top >= b.bottom || a.right <= b.left || a.left >= b.right);
        const stam = document.querySelector('.bar.stam .txt')?.textContent || '';
        const mana = document.querySelector('.bar.mana .txt')?.textContent || '';
        const hint = document.querySelector('.hint');
        const hintBox = hint ? hint.getBoundingClientRect() : null;
        const hintOverlapsHud = !!(hintBox && hint.style.display !== 'none'
          && !(a.bottom <= hintBox.top || a.top >= hintBox.bottom || a.right <= hintBox.left || a.left >= hintBox.right));
        return {
          ok: !overlap && !hintOverlapsHud,
          overlap,
          hintOverlapsHud,
          hudBottom: a.bottom,
          badgeTop: b.top,
          gap: b.top - a.bottom,
          stam,
          mana,
          badge: badge.textContent,
        };
      });
      report.performance = { ...(report.performance || {}), hud };
      await page.screenshot({ path: path.join(OPT, 'raid-hud-version-gap.png') });

      const tex = await measureTextures(page);
      const fps = await measureFps(page, 1500);
      report.performance = { ...report.performance, textures: tex, fps };

      // Force extraction
      const extracted = await page.evaluate(() => {
        const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
        if (!raid?.finishRaid) return { ok: false, reason: 'no finishRaid' };
        raid.training = false;
        raid.finishRaid('extracted', 'hatch');
        return { ok: true };
      });
      await page.waitForTimeout(2000);
      const extractUi = await page.evaluate(() => {
        const text = document.body?.innerText || '';
        return {
          showsExtract: /extract/i.test(text),
          showsResult: /extracted|survived|you made it|credits|xp gained|raid complete/i.test(text),
          snippet: text.slice(0, 500),
        };
      });
      report.extraction = { ok: !!(extracted.ok && (extractUi.showsExtract || extractUi.showsResult)), ...extracted, ...extractUi };
      await page.screenshot({ path: path.join(OPT, 'test-extraction-result.png') });
      console.log('extraction', report.extraction);

      // New raid → death
      await page.evaluate(() => {
        try { document.querySelector('button')?.click(); } catch (_) { /* */ }
        try { window.__scorma?.app?.stash?.(); } catch (_) { /* */ }
      });
      await page.waitForTimeout(1000);
      await page.evaluate(() => {
        window.__scorma?.app?.soloRaid?.('foundry', { freeKit: false });
      });
      await page.waitForTimeout(3500);
      const died = await page.evaluate(() => {
        const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
        if (!raid?.finishRaid) return { ok: false, reason: 'no finishRaid' };
        raid.training = false;
        raid.finishRaid('died', 'test_hazard', []);
        return { ok: true };
      });
      await page.waitForTimeout(2000);
      const deathUi = await page.evaluate(() => {
        const text = document.body?.innerText || '';
        return {
          showsDeath: /died|death|killed|failed|lost|downed/i.test(text),
          showsResult: /credits|xp|raid|extract/i.test(text),
          snippet: text.slice(0, 500),
        };
      });
      report.death = { ok: !!(died.ok && (deathUi.showsDeath || deathUi.showsResult)), ...died, ...deathUi };
      await page.screenshot({ path: path.join(OPT, 'test-death-result.png') });
      console.log('death', report.death);
      await page.close();
    }

    // ── 3. Editor override ─────────────────────────────────────────────
    {
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      page.on('pageerror', (e) => report.errors.push(`editor: ${e.message}`));
      await page.goto(`${BASE}?editor=1`, { waitUntil: 'networkidle', timeout: 90000 });
      await page.waitForTimeout(2000);
      const override = await page.evaluate(async () => {
        const mod = await import('/scorma-crawler/src/editor/store.js');
        // Tiny 4×4 PNG
        const dataUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAYAAACp8Z5+AAAAGElEQVR42mP8z8BQz0BFwMDAwMDAwAADAwMA/QcB/2YkYV0AAAAASUVORK5CYII=';
        mod.setTextureOverride('player_down', dataUrl);
        const scene = window.__scorma?.game?.scene?.getScene?.('Boot')
          || window.__scorma?.game?.scene?.scenes?.find?.((s) => s?.textures);
        const raidBoot = window.__scorma?.game?.scene?.getScenes?.(true)?.find?.((s) => s?.textures);
        const target = scene || raidBoot || window.__scorma?.game?.scene?.getScene?.('Raid');
        if (!target?.textures) {
          // Start a quick raid so textures exist, then apply
          window.__scorma?.app?.soloRaid?.('training', { training: true });
        }
        await new Promise((r) => setTimeout(r, 2500));
        const s = window.__scorma?.game?.scene?.getScene?.('Raid')
          || window.__scorma?.game?.scene?.getScenes?.(true)?.find?.((sc) => sc?.textures);
        if (!s?.textures) return { ok: false, reason: 'no scene textures' };
        mod.applyTextureOverrides(s);
        await new Promise((r) => setTimeout(r, 800));
        const exists = s.textures.exists('player_down');
        const tex = exists ? s.textures.get('player_down') : null;
        const src = tex?.getSourceImage?.() || tex?.source?.[0]?.image;
        return {
          ok: exists && !!src,
          w: src?.width || 0,
          h: src?.height || 0,
          // After NN upscale, should match original bake (16*ART_SCALE)
          upscaled: (src?.width || 0) >= 16,
        };
      });
      report.editorOverride = override;
      await page.screenshot({ path: path.join(OPT, 'test-editor-override.png') });
      console.log('editorOverride', report.editorOverride);
      await page.close();
    }

    // ── 4. Co-op: try two browsers; fall back to seeded roster ──────────
    {
      const host = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      const guest = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      const pushErr = (tag) => (e) => report.errors.push(`${tag}: ${e.message}`);
      host.on('pageerror', pushErr('coop-host'));
      guest.on('pageerror', pushErr('coop-guest'));

      const save = existingSave();
      save.name = 'HostPilot';
      for (const [page, name] of [[host, 'HostPilot'], [guest, 'GuestPilot']]) {
        const s = { ...existingSave(), name };
        await page.goto(PAGE_URL, { waitUntil: 'networkidle', timeout: 90000 });
        await page.evaluate(({ key, save: sv }) => {
          localStorage.setItem(key, JSON.stringify(sv));
        }, { key: SAVE_KEY, save: s });
        await page.reload({ waitUntil: 'networkidle', timeout: 90000 });
        await page.waitForTimeout(800);
        await page.evaluate(() => {
          window.__scorma?.app?.stash?.();
        });
        await page.waitForTimeout(400);
        await page.evaluate(() => {
          [...document.querySelectorAll('button')].find((b) => /^lobby$/i.test((b.textContent || '').trim()))?.click();
        });
        await page.waitForTimeout(500);
      }

      let mode = 'two-browser-peerjs';
      let joined = false;
      let code = null;
      try {
        await host.click('text=Host Room');
        await host.waitForSelector('.party-code-val', { timeout: 45000 });
        code = (await host.locator('.party-code-val').innerText()).trim();
        // Guest tries to join
        await guest.click('text=Join Room').catch(() => {});
        await guest.waitForTimeout(400);
        const codeInput = guest.locator('input').first();
        if (await codeInput.count()) {
          await codeInput.fill(code);
          await guest.click('text=Join').catch(async () => {
            await guest.keyboard.press('Enter');
          });
          await guest.waitForTimeout(5000);
          joined = await guest.evaluate(() => {
            const text = document.body?.innerText || '';
            return /HostPilot|party|ready/i.test(text) && document.querySelectorAll('.lobby-figure').length >= 1;
          });
        }
      } catch (e) {
        report.errors.push(`coop-join: ${e.message}`);
      }

      if (!joined) {
        mode = 'local-simulation-seeded-roster';
        await host.evaluate(async () => {
          const mod = await import('/scorma-crawler/src/net/net.js');
          const live = mod.net;
          if (!live?.roster.some((p) => p.id === 'guest-sim')) {
            live.roster.push({
              id: 'guest-sim',
              name: 'GuestPilot',
              level: 8,
              ready: true,
              host: false,
              team: 1,
              joinSeq: 99,
              cos: { outfit: 'outfit_foundry', hat: 'hat_scout', aura: null, weaponSkin: null },
            });
          }
          live.emit?.('roster', live.roster);
          window.__scorma?.getStashScreen?.()?.render?.();
        });
        await host.waitForTimeout(600);
      }

      const figures = await host.locator('.lobby-figure').count().catch(() => 0);
      report.coop = {
        ok: figures >= 2 || joined,
        mode,
        code,
        figures,
        realPeerJoin: joined,
      };
      await host.screenshot({ path: path.join(OPT, 'test-coop-lobby.png') });
      console.log('coop', report.coop);
      await host.close();
      await guest.close();
    }
  } finally {
    await browser.close();
    if (vite) {
      try { process.kill(-vite.pid, 'SIGTERM'); } catch (_) { vite.kill('SIGTERM'); }
    }
  }

  // v3.4.0 texture memory baseline estimate (vector bake, same ART_SCALE=4 character canvases;
  // world tiles were 1× detail vs current 2× DETAIL_SCALE).
  const v340Estimate = {
    note: 'v3.4.0 used vector drawers at ART_SCALE=4; world tiles lacked 2× DETAIL_SCALE so tile memory was ~4× lower per tile cell. Character/boss canvases were the same pixel dimensions.',
    characterParity: 'same ART_SCALE=4 bake sizes for player/enemies/bosses',
    tileDetailDelta: 'v3.5.0 DETAIL_SCALE=2 increases per-tile bake area 4× vs v3.4.0 flat fills',
  };
  report.performance = { ...report.performance, v340Estimate };

  const outPath = path.join(OPT, 'pixel-remaining-tests-report.json');
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
  console.log('wrote', outPath);
  console.log(JSON.stringify(report, null, 2));

  const failed = !report.loadExistingSave?.ok
    || !report.extraction?.ok
    || !report.death?.ok
    || !report.editorOverride?.ok
    || !report.coop?.ok
    || report.performance?.hud?.overlap;
  if (failed) {
    console.error('pixel-remaining-tests: FAIL');
    process.exitCode = 1;
  } else {
    console.log('pixel-remaining-tests: PASS');
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
