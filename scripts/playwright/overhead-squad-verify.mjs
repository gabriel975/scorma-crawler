/**
 * Co-op raid verify: overhead name scale + squad armor condition labels.
 * Screenshots at 1024×600 and 1280×720.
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

const PORT = Number(process.env.SCORMA_PORT || 5217);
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

function nakedSave(name, graphics = 'auto') {
  return {
    version: 6,
    name,
    nameSet: true,
    credits: 5000,
    xp: 2000,
    level: 10,
    attrPoints: 0,
    attrNodes: ['core'],
    abilityLoadout: [null, null, null],
    keystoneToggles: {},
    stash: [],
    stashUpgrades: 1,
    loadoutPresets: [],
    loadout: {
      bag: [],
      primary: makeItem('gun_service_pistol', 1),
      secondary: null,
      melee: makeItem('melee_crowbar', 1),
      helmet: null,
      vest: null,
      boots: null,
    },
    freeKit: false,
    freeLoadout: false,
    lore: [],
    unlockedBlueprints: [],
    stats: { raids: 0, extractions: 0, deaths: 0, kills: 0, bossKills: 0, creditsEarned: 0 },
    settings: { sound: false, shake: true, lowFx: true, graphics },
    cosmetics: { outfit: 'outfit_none', hat: 'hat_none', aura: 'aura_none', weaponSkin: 'weaponSkin_none' },
    selectedMap: 'foundry',
    selectedTier: 'standard',
    selectedMutators: [],
    raidTiers: {},
    bestScores: {},
    questProgress: {},
    questClaimed: [],
  };
}

/** @type {Array<{ id: string, name: string, state: object, squadExpect: RegExp }>} */
const MATES = [
  {
    id: 'mate-no-armor',
    name: 'NoArmor',
    state: { ih: null, iv: null, ib: null, dh: 0, dv: 0, db: 0, def: 0, dr: 0, hp: 100, hm: 100 },
    squadExpect: /no armor/i,
  },
  {
    id: 'mate-partial',
    name: 'Partial',
    state: {
      ih: 'armor_scrap_helmet', iv: null, ib: null, dh: 50, dv: 0, db: 0, def: 12, dr: 0.107, hp: 90, hm: 100,
    },
    squadExpect: /· ok$/,
  },
  {
    id: 'mate-intact',
    name: 'Intact',
    state: {
      ih: 'armor_scrap_helmet', iv: 'armor_scrap_vest', ib: 'armor_scrap_boots',
      dh: 80, dv: 75, db: 70, def: 28, dr: 0.22, hp: 100, hm: 100,
    },
    squadExpect: /· ok$/,
  },
  {
    id: 'mate-damaged',
    name: 'Damaged',
    state: {
      ih: 'armor_scrap_helmet', iv: 'armor_scrap_vest', ib: 'armor_scrap_boots',
      dh: 12, dv: 0, db: 40, def: 8, dr: 0.074, hp: 80, hm: 100,
    },
    squadExpect: /damaged/i,
  },
  {
    id: 'mate-broken',
    name: 'BrokenSet',
    state: {
      ih: 'armor_scrap_helmet', iv: 'armor_scrap_vest', ib: 'armor_scrap_boots',
      dh: 0, dv: 0, db: 0, def: 0, dr: 0, hp: 60, hm: 100,
    },
    squadExpect: /armor broken/i,
  },
  {
    id: 'mate-dead',
    name: 'Fallen',
    state: {
      ih: null, iv: null, ib: null, dh: 0, dv: 0, db: 0, def: 0, dr: 0, hp: 0, hm: 100, dd: 1, dead: true,
    },
    squadExpect: /dead/i,
  },
];

async function injectMates(page) {
  return page.evaluate(async ({ mates }) => {
    const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
    if (!raid?.me) return { ok: false, reason: 'no raid' };
    const { RemotePlayer } = await import('/scorma-crawler/src/entities/RemotePlayer.js');
    const { TEAM_COLORS } = await import('/scorma-crawler/src/ui/lobby.js');
    const baseX = raid.me.x + 28;
    const baseY = raid.me.y;
    let i = 0;
    for (const spec of mates) {
      const x = baseX + (i % 3) * 22;
      const y = baseY + Math.floor(i / 3) * 20;
      let rp = raid.remote.get(spec.id);
      if (!rp) {
        rp = new RemotePlayer(raid, {
          id: spec.id,
          name: spec.name,
          team: raid.me.team,
          x, y,
          color: TEAM_COLORS[0],
          cosmetics: { outfit: 'outfit_none', hat: i === 0 ? 'hat_archon_crown' : 'hat_scout', aura: 'aura_none', weaponSkin: 'weaponSkin_none' },
        });
        raid.remote.set(spec.id, rp);
      }
      rp.tx = x;
      rp.ty = y;
      rp.x = x;
      rp.y = y;
      rp.def = spec.state.def || 0;
      rp.dr = spec.state.dr || 0;
      rp.dh = spec.state.dh ?? 0;
      rp.dv = spec.state.dv ?? 0;
      rp.db = spec.state.db ?? 0;
      rp.ih = spec.state.ih || null;
      rp.iv = spec.state.iv || null;
      rp.ib = spec.state.ib || null;
      rp.hp = spec.state.hp ?? 100;
      rp.hpMax = spec.state.hm ?? 100;
      rp.downed = !!spec.state.dn;
      rp.dead = !!spec.state.dead || !!spec.state.dd;
      rp.extracted = false;
      rp.setVisible(true);
      rp.avatar.applyNetAppearance({
        cos: rp.cosmetics,
        ih: rp.ih, iv: rp.iv, ib: rp.ib,
        dh: rp.dh, dv: rp.dv, db: rp.db,
      });
      rp.avatar._ensureNameOverlay?.();
      rp.avatar.setVisual(x, y, 0, false, null, rp.downed, false);
      i += 1;
    }
    raid.raidNameOverlay?.refreshLayout?.();
    if (raid.hud) {
      raid.hud.lastSlow = -999;
      raid.time_ = (raid.time_ || 0) + 1;
      raid.hud.update(raid.me, raid);
    }
    const squadMates = [...document.querySelectorAll('.squad .mate')].map((el) => ({
      text: el.textContent || '',
      mdef: el.querySelector('.mdef')?.textContent || '',
    }));
    return { ok: true, squadMates, remoteCount: raid.remote.size };
  }, { mates: MATES });
}

async function main() {
  const { chromium } = await import('playwright');
  const vite = await ensureVite();
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const report = { checks: [], errors: [], shots: [] };

  try {
    for (const gfx of ['auto', 'performance']) {
    for (const vp of [{ w: 1024, h: 600 }, { w: 1280, h: 720 }]) {
      const page = await browser.newPage({ viewport: { width: vp.w, height: vp.h } });
      page.on('pageerror', (e) => report.errors.push(e.message));
      await page.goto(PAGE_URL, { waitUntil: 'networkidle', timeout: 90000 });
      await page.evaluate(({ key, save }) => {
        localStorage.setItem(key, JSON.stringify(save));
      }, { key: SAVE_KEY, save: nakedSave('LabelHost', gfx) });
      await page.reload({ waitUntil: 'networkidle', timeout: 90000 });
      await page.waitForTimeout(800);
      await page.evaluate(() => { window.__scorma?.refreshRenderQuality?.(); });
      await page.waitForTimeout(400);
      await page.evaluate(() => { window.__scorma?.app?.soloRaid?.('foundry', { freeKit: false }); });
      await page.waitForTimeout(4000);

      const inject = await injectMates(page);
      if (!inject.ok) throw new Error(inject.reason || 'inject failed');
      report.remoteCount = inject.remoteCount;

      const labelMeta = await page.evaluate(async () => {
        const { RAID_NAME_RENDER_MODE } = await import('/scorma-crawler/src/ui/raidNameLabel.js');
        const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
        const rp = raid?.remote?.get?.('mate-no-armor');
        const tagText = document.querySelector('.raid-name-overlay .raid-name-text');
        const gfx = window.__scorma?.getRenderQuality?.();
        const font = tagText ? getComputedStyle(tagText).fontFamily : '';
        return {
          renderMode: RAID_NAME_RENDER_MODE,
          overlayTags: document.querySelectorAll('.raid-name-tag').length,
          phaserLabel: rp?.avatar?.label ?? null,
          phaserDot: rp?.avatar?.dot ?? null,
          font,
          backingW: raid?.game?.scale?.width ?? null,
          displayH: raid?.game?.scale?.displaySize?.height ?? null,
          graphics: gfx?.mode ?? null,
        };
      });
      report.labelMeta = labelMeta;
      if (gfx === 'auto' && vp.w === 1280 && vp.h === 720) report.renderMode = labelMeta.renderMode;
      if (labelMeta.renderMode !== 'dom-overlay') {
        report.errors.push(`render mode @${gfx} ${vp.w}x${vp.h}: ${labelMeta.renderMode}`);
      }
      if (labelMeta.phaserLabel != null || labelMeta.phaserDot != null) {
        report.errors.push(`expected no Phaser name text @${gfx} ${vp.w}x${vp.h}`);
      }
      if (labelMeta.overlayTags < 1) {
        report.errors.push(`no DOM name tags @${gfx} ${vp.w}x${vp.h}`);
      }
      if (!/system-ui|Segoe UI|Arial/i.test(labelMeta.font || '')) {
        report.errors.push(`font not sans-serif @${gfx} ${vp.w}x${vp.h}: "${labelMeta.font}"`);
      }

      for (let mi = 0; mi < MATES.length; mi += 1) {
        const spec = MATES[mi];
        const row = inject.squadMates[mi] || { text: '', mdef: '' };
        const text = spec.id === 'mate-dead' ? row.text : row.mdef;
        const pass = spec.squadExpect.test(text);
        report.checks.push({ mate: spec.name, text, pass, vp: `${gfx}-${vp.w}x${vp.h}` });
        if (!pass) report.errors.push(`squad ${spec.name}@${gfx}@${vp.w}: expected ${spec.squadExpect}, got "${text}"`);
      }

      const namePos = await page.evaluate(async ({ mates }) => {
        const { worldToViewport, RAID_NAME_OFFSET_BASE } = await import(
          '/scorma-crawler/src/ui/raidNameLabel.js'
        );
        const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
        if (!raid) return { ok: false, reason: 'no raid' };
        raid.cameras?.main?.preRender?.();
        raid.raidNameOverlay?.syncFrame?.();
        const canvas = raid.game?.canvas;
        const canvasRect = canvas?.getBoundingClientRect?.();
        const rows = [];
        for (const spec of mates) {
          if (spec.id === 'mate-dead') continue;
          const rp = raid.remote.get(spec.id);
          if (!rp) {
            rows.push({ name: spec.name, ok: false, reason: 'missing remote' });
            continue;
          }
          const lift = rp.avatar?.overheadLabelLift?.() || 0;
          const anchorY = rp.y - (RAID_NAME_OFFSET_BASE + lift);
          const vp = worldToViewport(raid, rp.x, anchorY);
          const tag = [...document.querySelectorAll('.raid-name-tag')].find((el) => {
            const t = el.querySelector('.raid-name-text')?.textContent || '';
            return t === spec.name;
          });
          const style = tag ? getComputedStyle(tag) : null;
          const rect = tag?.getBoundingClientRect?.();
          const visible = !!(tag
            && tag.style.display !== 'none'
            && style?.visibility !== 'hidden'
            && style?.opacity !== '0'
            && rect && rect.width > 2
            && rect.height > 2);
          const expectX = (canvasRect?.left ?? 0) + vp.x;
          const expectY = (canvasRect?.top ?? 0) + vp.y;
          const dist = visible
            ? Math.hypot((rect.left + rect.right) / 2 - expectX, rect.bottom - expectY)
            : 999;
          rows.push({
            name: spec.name,
            ok: visible && vp.inView && dist < 36,
            visible,
            inView: vp.inView,
            dist: Math.round(dist),
            text: tag?.querySelector('.raid-name-text')?.textContent || '',
          });
        }
        return { ok: rows.every((r) => r.ok), rows };
      }, { mates: MATES });
      for (const row of namePos.rows || []) {
        report.checks.push({
          mate: `overhead:${row.name}`,
          text: `${row.text || row.reason || ''} dist=${row.dist}`,
          pass: !!row.ok,
          vp: `${gfx}-${vp.w}x${vp.h}`,
        });
        if (!row.ok) {
          report.errors.push(
            `overhead ${row.name}@${gfx} ${vp.w}x${vp.h}: visible=${row.visible} inView=${row.inView} dist=${row.dist}`,
          );
        }
      }

      const versionBadge = await page.evaluate(() => document.querySelector('.version-badge')?.textContent?.trim() || '');
      report.versionBadge = report.versionBadge || versionBadge;

      if (gfx === 'auto' && vp.w === 1024 && vp.h === 600) {
        await page.keyboard.down('KeyD');
        let maxMoveDist = 0;
        for (let f = 0; f < 12; f += 1) {
          await page.waitForTimeout(45);
          const dist = await page.evaluate(async () => {
            const { worldToViewport, RAID_NAME_OFFSET_BASE } = await import(
              '/scorma-crawler/src/ui/raidNameLabel.js'
            );
            const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
            const rp = raid?.remote?.get?.('mate-intact');
            const canvas = raid?.game?.canvas;
            if (!rp || !canvas) return 999;
            const lift = rp.avatar?.overheadLabelLift?.() || 0;
            const anchorY = rp.y - (RAID_NAME_OFFSET_BASE + lift);
            const vpj = worldToViewport(raid, rp.x, anchorY);
            const tag = [...document.querySelectorAll('.raid-name-tag')].find((el) => (
              el.querySelector('.raid-name-text')?.textContent === 'Intact'
            ));
            const rect = tag?.getBoundingClientRect?.();
            if (!rect || tag.style.display === 'none' || rect.width < 2) return 999;
            const c = canvas.getBoundingClientRect();
            const expectX = c.left + vpj.x;
            const expectY = c.top + vpj.y;
            return Math.hypot((rect.left + rect.right) / 2 - expectX, rect.bottom - expectY);
          });
          maxMoveDist = Math.max(maxMoveDist, dist);
        }
        await page.keyboard.up('KeyD');
        const moveOk = maxMoveDist < 42;
        report.checks.push({
          mate: 'overhead:move-lag',
          text: `maxDist=${Math.round(maxMoveDist)}`,
          pass: moveOk,
          vp: `${gfx}-${vp.w}x${vp.h}`,
        });
        if (!moveOk) {
          report.errors.push(`name lag while moving: maxDist=${Math.round(maxMoveDist)}`);
        }

        const squadLayer = await page.evaluate(() => {
          const squad = document.querySelector('.squad');
          if (!squad) return { ok: false, reason: 'no squad' };
          const sr = squad.getBoundingClientRect();
          const hit = document.elementFromPoint(sr.left + 48, sr.top + 36);
          const onName = hit?.closest?.('.raid-name-tag');
          return { ok: !onName, hit: hit?.className || hit?.tagName || '' };
        });
        report.checks.push({
          mate: 'layer:squad-panel',
          text: squadLayer.hit || squadLayer.reason || '',
          pass: !!squadLayer.ok,
          vp: `${gfx}-${vp.w}x${vp.h}`,
        });
        if (!squadLayer.ok) report.errors.push(`name above squad panel (hit=${squadLayer.hit})`);

        await page.evaluate(() => {
          const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
          if (raid?.hud?.bigMap) raid.hud.toggleBigMap();
          raid?.hud?.toggleBigMap?.();
        });
        await page.waitForTimeout(350);
        const mapLayer = await page.evaluate(() => {
          const tag = [...document.querySelectorAll('.raid-name-tag')].find(
            (t) => t.style.display !== 'none' && t.querySelector('.raid-name-text'),
          );
          if (!tag) return { ok: true, skip: true };
          const r = tag.getBoundingClientRect();
          const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return {
            ok: !hit?.closest?.('.raid-name-tag'),
            hit: hit?.className || hit?.tagName || '',
          };
        });
        report.checks.push({
          mate: 'layer:big-map',
          text: mapLayer.hit || (mapLayer.skip ? 'skip' : ''),
          pass: !!mapLayer.ok,
          vp: `${gfx}-${vp.w}x${vp.h}`,
        });
        if (!mapLayer.ok) report.errors.push(`name above big map (hit=${mapLayer.hit})`);

        const mapShot = path.join(OPT, `overhead-map-layer-${gfx}-${vp.w}x${vp.h}.png`);
        await page.screenshot({ path: mapShot });
        report.shots.push(mapShot);

        const hudShot = path.join(OPT, `overhead-under-hud-${gfx}-${vp.w}x${vp.h}.png`);
        await page.screenshot({ path: hudShot });
        report.shots.push(hudShot);

        await page.evaluate(() => {
          const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
          if (raid?.hud?.bigMap) raid.hud.toggleBigMap();
        });
      }

      await page.waitForTimeout(300);
      const shotName = `overhead-squad-${gfx}-${vp.w}x${vp.h}.png`;
      const shotPath = path.join(OPT, shotName);
      await page.screenshot({ path: shotPath });
      report.shots.push(shotPath);

      const clip = await page.evaluate(() => {
        const tags = [...document.querySelectorAll('.raid-name-tag')]
          .filter((t) => t.style.display !== 'none');
        const c = document.querySelector('canvas');
        if (!c) return null;
        const r = c.getBoundingClientRect();
        if (!tags.length) {
          return {
            x: r.x + r.width * 0.32,
            y: r.y + r.height * 0.22,
            width: r.width * 0.36,
            height: r.height * 0.38,
          };
        }
        let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
        for (const t of tags) {
          const b = t.getBoundingClientRect();
          minX = Math.min(minX, b.left);
          minY = Math.min(minY, b.top);
          maxX = Math.max(maxX, b.right);
          maxY = Math.max(maxY, b.bottom);
        }
        const pad = 28;
        const x0 = Math.max(r.x, minX - pad);
        const y0 = Math.max(r.y, minY - pad * 2);
        const x1 = Math.min(r.right, maxX + pad);
        const y1 = Math.min(r.bottom, maxY + pad);
        const width = Math.max(80, x1 - x0);
        const height = Math.max(80, y1 - y0);
        return { x: x0, y: y0, width, height };
      });
      if (clip && clip.width > 0 && clip.height > 0) {
        const closeName = `overhead-labels-close-${gfx}-${vp.w}x${vp.h}.png`;
        const closePath = path.join(OPT, closeName);
        await page.screenshot({ path: closePath, clip });
        report.shots.push(closePath);
      }

      await page.close();
    }
    }

    const modeOk = report.renderMode === 'dom-overlay';
    if (!modeOk) report.errors.push(`render mode: ${report.renderMode}`);
    report.ok = report.errors.length === 0 && report.checks.every((c) => c.pass);

    console.log(JSON.stringify(report, null, 2));
    if (!report.ok) process.exit(1);
  } finally {
    await browser.close();
    if (vite) try { process.kill(-vite.pid); } catch (_) { /* ignore */ }
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});