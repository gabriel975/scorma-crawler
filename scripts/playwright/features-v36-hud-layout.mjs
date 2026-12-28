/**
 * Raid HUD layout — overlap, clipping, log text, squad, overlays.
 * Run: npm run build && node scripts/playwright/features-v36-hud-layout.mjs
 */
import '../stub-location.mjs';
import { spawn } from 'child_process';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SAVE_KEY } from '../../src/config.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = Number(process.env.SCORMA_PORT || 4173);
const BASE = `http://127.0.0.1:${PORT}/scorma-crawler/`;
const ARTIFACTS = process.env.SCORMA_HUD_ARTIFACTS || '/tmp/scorma-hud-artifacts';

const VIEWPORTS = [
  ['360x640', { width: 360, height: 640 }],
  ['390x844', { width: 390, height: 844 }],
  ['844x390', { width: 844, height: 390 }],
  ['1024x600', { width: 1024, height: 600 }],
  ['1280x720', { width: 1280, height: 720 }],
  ['1366x768', { width: 1366, height: 768 }],
  ['1920x1080', { width: 1920, height: 1080 }],
];

const FOUR_MOD_NAMES = ['Hunted', 'Toxic Air', 'Volatile', 'Blackout'];
const NEWEST_LOG_LINE = 'Picked up bandage';

const PHONE = new Set(['360x640', '390x844', '844x390']);
const SAMPLE_MS = [80, 400];
const HUD_FILTER = process.env.SCORMA_HUD_FILTER || '';
const HUD_OUT = process.env.SCORMA_HUD_OUT || '';

function matchesHudFilter({ label, mode, variant, bossOn, coop }) {
  if (!HUD_FILTER) return true;
  const hay = `${label} ${mode} ${variant} boss${bossOn ? 1 : 0} ${coop ? 'coop' : 'solo'}`;
  return HUD_FILTER.split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .every((part) => hay.includes(part));
}

async function waitServer(url, ms = 90000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    try {
      const r = await fetch(url, { redirect: 'manual' });
      if (r.ok || r.status === 304) return;
    } catch (_) { /* retry */ }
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

function overlaps(a, b, pad = 1) {
  if (!a || !b || a.width < 2 || b.width < 2) return false;
  return !(a.right + pad <= b.left || a.left >= b.right + pad || a.bottom + pad <= b.top || a.top >= b.bottom + pad);
}

async function seedRaid(page, { deepDive = true, map = 'foundry' } = {}) {
  await page.goto(`${BASE}?debug=1`, { waitUntil: 'load', timeout: 120000 });
  await page.evaluate(({ key, deepDive, map }) => {
    localStorage.setItem(key, JSON.stringify({
      version: 6,
      name: 'HudLayout',
      nameSet: true,
      credits: 500,
      raidTiers: { foundry: 2, conservatory: 2, catacombs: 2, observatory: 2 },
      styleTokens: 0,
      stash: [],
      loadout: { bag: [], primary: null, secondary: null, melee: null },
      settings: { sound: false, shake: false, lowFx: true },
      selectedMap: map,
    }));
    window.__deepDiveStart = deepDive;
  }, { key: SAVE_KEY, deepDive, map });
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__scorma?.app?.soloRaid, { timeout: 45000 });
  await page.evaluate(({ deepDive, map }) => {
    if (deepDive) window.__scorma.app.soloRaid(map, { deepDive: true, freeKit: true });
    else window.__scorma.app.soloRaid(map, { freeKit: true, tier: 'nightmare', mutators: ['glass', 'blackout', 'hunted', 'famine'] });
  }, { deepDive, map });
  await page.waitForFunction(() => window.__scorma?.game?.scene?.getScene?.('Raid')?.me, { timeout: 45000 });
}

function mate(id, name, hp) {
  return { name, team: 1, dead: false, hp, hpMax: 100, x: 100 + id.length, y: 100, def: 0, armor: [] };
}

async function mountHudState(page, opts) {
  const {
    mode, variant, bossOn, coop, map = 'foundry',
  } = opts;
  const deep = mode === 'deep';
  await seedRaid(page, { deepDive: deep, map });
  await page.evaluate(({ deep, variant, bossOn, coop, map }) => {
    const raid = window.__scorma.game.scene.getScene('Raid');
    if (deep) {
      raid.deepDive = { active: true, depth: 5, chainRewardMul: 1.88, baseSeed: raid.seed, accKills: 0, accCredits: 0 };
      raid.hud.root.classList.add('hud-deep-active');
    } else {
      raid.deepDive = null;
      raid.hud.root.classList.remove('hud-deep-active');
    }
    raid.mods = {
      ...raid.mods,
      tier: 'nightmare',
      mutators: ['hunted', 'toxic_air', 'volatile', 'blackout'],
      reward: 2.06,
      active: true,
    };
    raid.cfg.mutators = [...raid.mods.mutators];
    if (bossOn) {
      raid.boss = {
        type: map === 'conservatory' ? 'rootmother' : 'drill_colossus',
        def: { name: map === 'conservatory' ? 'Rootmother' : 'Drill Colossus', defense: map === 'conservatory' ? 15 : 120, maxHp: 1000 },
        hp: 600,
        maxHp: 1000,
        bossPhase: 1,
        coreExposed: false,
        x: 200,
        y: 200,
      };
      raid.bossVisible = true;
    } else {
      raid.boss = null;
      raid.bossVisible = false;
      raid.hud.root.classList.remove('hud-boss-active');
    }
    raid.objectiveText = 'Furnace Line 0/3 — Restart the Furnace Line';
    raid.wingHudText = 'Furnace Antechamber';
    raid.solo = !coop;
    raid.remote.clear();
    if (coop) {
      raid.remote.set('a1', { name: 'Mate', team: 1, dead: false, hp: 80, hpMax: 100, x: 100, y: 100 });
      raid.remote.set('a2', { name: 'Mate2', team: 1, dead: false, hp: 55, hpMax: 100, x: 120, y: 100 });
      raid.remote.set('a3', { name: 'Mate3', team: 1, dead: false, hp: 40, hpMax: 100, x: 140, y: 100 });
    }
    raid.time_ = 5;
    raid.hud.lastSlow = 0;
    raid.hud.logEl.innerHTML = '';
    raid.hud.log('Something enormous is down here.');
    raid.hud.log(`Deep Dive — Depth ${deep ? 5 : 2}`);
    raid.hud.log('Vaults are sealed. Keys only.');
    raid.hud.log('Modifiers: Nightmare — Hunted, Toxic Air, Volatile, Blackout');
    raid.hud.log('Restart the Furnace Line');
    raid.hud.showBiomeBanner(raid.biome?.name || 'Sunken Foundry');
    if (raid.hud.hintEl) raid.hud.hintEl.style.display = '';
    raid.deathPanel?.remove();
    raid.deathPanel = null;
    raid.spectateHud?.remove();
    raid.spectateHud = null;
    raid.spectating = false;
    document.getElementById('ui')?.classList.remove('raid-spectating');
    raid.me.dead = false;
    raid.me.hp = 90;
    raid.me.extracted = false;

    const panel = { cause: 'Spore trip', xp: 12, lostItems: [{}, {}, {}] };
    if (variant === 'alive') {
      raid.hud.message('Raid live — keep moving');
    } else if (variant === 'dead') {
      raid.me.dead = true;
      raid.me.hp = 0;
      raid.showDeathSummaryPanel(panel);
    } else if (variant === 'dead_spectate') {
      raid.me.dead = true;
      raid.me.hp = 0;
      raid.spectating = true;
      raid.showDeathSummaryPanel(panel);
      raid.refreshSpectateHud();
    } else if (variant === 'spectate_only') {
      raid.me.dead = true;
      raid.me.hp = 0;
      raid.spectating = true;
      raid.showDeathSummaryPanel(panel);
      raid.deathPanel?.remove();
      raid.deathPanel = null;
      raid.refreshSpectateHud();
    }
    raid.hud.update(raid.me, raid);
    raid.hud.scheduleRaidLayout();
  }, { deep, variant, bossOn, coop, map });
  await page.evaluate(() => new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  }));
}

async function auditHud(page, { coop, bossOn, label, mode, variant, newestLogText = '' }) {
  return page.evaluate(({ coop, bossOn, label, mode, variant, modNames, newestLogText }) => {
    const phoneVp = ['360x640', '390x844', '844x390'].includes(label);
    const desktopVp = !phoneVp;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const vis = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.05) return null;
      const b = el.getBoundingClientRect();
      if (b.width < 1 || b.height < 1) return null;
      return { id: sel, el, left: b.left, top: b.top, right: b.right, bottom: b.bottom, width: b.width, height: b.height };
    };

    const ids = [
      '.minimap', '.hud-meta', '.hud-mods', '.hud-wing', '.hud-obj', '.squad',
      '.timer', '.hud-deep-top', '.biome-banner', '.boss-under-timer',
      '.log', '.hint', '.msgs', '.hud-bl', '.hud-br',
      '.death-panel', '.spectate-hud',
    ];
    const boxes = {};
    const elements = [];
    for (const id of ids) {
      const v = vis(id);
      if (v) {
        boxes[id.slice(1)] = v;
        elements.push(v);
      }
    }

    const hits = [];
    const ov = (a, b) => !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);

    const skipOverlap = phoneVp
      ? new Set(['.squad/.hud-bl', '.hud-bl/.squad'])
      : new Set();
    for (let i = 0; i < elements.length; i++) {
      for (let j = i + 1; j < elements.length; j++) {
        const a = elements[i];
        const b = elements[j];
        if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
        const pairKey = `${a.id}/${b.id}`;
        if (skipOverlap.has(pairKey) || skipOverlap.has(`${b.id}/${a.id}`)) continue;
        if (ov(a, b)) hits.push(`overlap:${pairKey}`);
      }
    }

    const logVisible = [...document.querySelectorAll('.log div')].filter((line) => {
      const cs = getComputedStyle(line);
      if (cs.display === 'none' || cs.visibility === 'hidden') return false;
      const t = line.textContent?.trim();
      if (!t) return false;
      const b = line.getBoundingClientRect();
      return b.height > 2 && b.width > 4;
    });
    const logWholeLines = logVisible.filter((line) => {
      const parent = line.parentElement;
      if (!parent) return false;
      const pr = parent.getBoundingClientRect();
      const tr = line.getBoundingClientRect();
      return tr.bottom <= pr.bottom + 1.5 && tr.top >= pr.top - 1.5;
    }).length;

    const crampedLaptop = desktopVp && vh <= 768
      && document.querySelector('.spectate-hud, .death-panel');
    if (!crampedLaptop && logVisible.length < 1) hits.push('log-lines-hidden');
    else if (!crampedLaptop && !logVisible.some((l) => (l.textContent?.trim().length ?? 0) > 6)) {
      hits.push('log-content-missing');
    }
    if (phoneVp && logWholeLines < 1 && ['alive', 'dead', 'dead_spectate'].includes(variant)) {
      hits.push('log-no-whole-line');
    }

    const logClip = [];
    for (const line of logVisible) {
      const text = line.textContent?.trim();
      if (!text) continue;
      const parent = line.parentElement;
      if (!parent) continue;
      const pr = parent.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(line);
      const tr = range.getBoundingClientRect();
      if (tr.width < 1) continue;
      if (tr.left < pr.left - 2) logClip.push(`log-shift:${text.slice(0, 24)}`);
      if (phoneVp && logWholeLines < 1 && (tr.bottom > pr.bottom + 1.5 || tr.top < pr.top - 1.5)) {
        logClip.push(`log-vert-clip:${text.slice(0, 20)}`);
      }
      const first = text[0];
      if (first && tr.left < pr.left - 1) logClip.push(`log-start:${first}`);
    }
    if (logClip.length) hits.push(...logClip);

    if (phoneVp && newestLogText) {
      const last = document.querySelector('.log div:last-child');
      const t = last?.textContent?.trim() || '';
      if (!t.includes(newestLogText)) hits.push('newest-log-missing');
      else if (last) {
        const cs = getComputedStyle(last);
        const lr = last.getBoundingClientRect();
        if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.05) {
          hits.push('newest-log-hidden');
        } else if (lr.height < 2 || lr.width < 4) hits.push('newest-log-hidden');
        else {
          const logRoot = last.parentElement;
          const pr = logRoot?.getBoundingClientRect();
          if (pr && (lr.bottom > pr.bottom + 1.5 || lr.top < pr.top - 1.5)) hits.push('newest-log-clipped');
        }
      }
    }

    const wingEl = document.querySelector('.hud-wing');
    if (wingEl && getComputedStyle(wingEl).display !== 'none') {
      const wt = wingEl.textContent?.trim() || '';
      if (/outer wing/i.test(wt) || /\bwing$/i.test(wt)) hits.push(`wing-stale:${wt}`);
    }

    const mates = [...document.querySelectorAll('.squad .mate')].filter((m) => {
      const b = m.getBoundingClientRect();
      return b.height > 2 && getComputedStyle(m).display !== 'none';
    });
    const expectMates = coop ? 3 : 0;
    if (coop && mates.length < expectMates) hits.push(`mates-visible:${mates.length}/${expectMates}`);
    for (const mate of mates) {
      const mr = mate.getBoundingClientRect();
      const mbar = mate.querySelector('.mbar');
      const mdef = mate.querySelector('.mdef');
      const nameOk = [...mate.childNodes].some((n) => n.nodeType === 3 && String(n.textContent || '').trim().length > 0)
        || mate.querySelector('span')?.textContent?.trim();
      if (!nameOk) hits.push('mate-name-missing');
      if (mbar) {
        const br = mbar.getBoundingClientRect();
        if (br.height < 2 || br.bottom > mr.bottom + 2) hits.push('mate-bar-clipped');
      } else hits.push('mate-bar-missing');
      if (mdef) {
        const dr = mdef.getBoundingClientRect();
        const t = mdef.textContent?.trim() || '';
        if (dr.height < 4 || !t || dr.bottom > mr.bottom + 2) hits.push('mate-def-clipped');
      } else hits.push('mate-def-missing');
    }
    const squadBox = document.querySelector('.squad');
    const squadVis = squadBox?.getBoundingClientRect();
    const squadPad = squadBox ? {
      top: squadVis.top,
      bottom: squadVis.bottom,
      left: squadVis.left,
      right: squadVis.right,
    } : null;
    const hudBl = document.querySelector('.hud-bl');
    const vitalRects = [];
    if (hudBl && getComputedStyle(hudBl).display !== 'none') {
      for (const ch of hudBl.children) {
        const cs = getComputedStyle(ch);
        if (cs.display === 'none' || cs.visibility === 'hidden') continue;
        const b = ch.getBoundingClientRect();
        if (b.width < 2 || b.height < 2) continue;
        vitalRects.push({ tag: ch.className || ch.tagName, box: b });
      }
    }
    const tlRects = [];
    if (desktopVp) {
      for (const sel of ['.minimap', '.hud-mods', '.hud-wing', '.hud-obj', '.hud-meta']) {
        const el = document.querySelector(sel);
        if (!el || getComputedStyle(el).display === 'none') continue;
        const b = el.getBoundingClientRect();
        if (b.width < 2 || b.height < 2) continue;
        tlRects.push({ tag: sel.slice(1), box: b });
      }
    }
    for (const mate of mates) {
      const mr = mate.getBoundingClientRect();
      const mBox = { left: mr.left, top: mr.top, right: mr.right, bottom: mr.bottom };
      for (const { tag, box } of vitalRects) {
        if (ov(mBox, box)) hits.push(`mate-overlaps-vital:${tag.slice(0, 24)}`);
      }
      if (desktopVp) {
        for (const { tag, box } of tlRects) {
          if (ov(mBox, box)) hits.push(`mate-overlaps-tl:${tag}`);
        }
      }
    }
    if (squadVis && squadBox) {
      const squadScroll = squadBox.scrollHeight > squadBox.clientHeight + 2;
      for (const mate of mates) {
        const mr = mate.getBoundingClientRect();
        if (mr.bottom > squadVis.bottom + 2 || mr.top < squadVis.top - 2) {
          if (!squadScroll) hits.push('mate-row-not-in-squad-view');
          break;
        }
        const mdef = mate.querySelector('.mdef');
        const mbar = mate.querySelector('.mbar');
        for (const part of [mdef, mbar]) {
          if (!part) continue;
          const pr = part.getBoundingClientRect();
          if (pr.bottom > squadVis.bottom + 2 || pr.top < squadVis.top - 2) {
            hits.push('mate-row-not-in-squad-view');
            break;
          }
        }
      }
    }

    const death = document.querySelector('.death-panel');
    if (death && getComputedStyle(death).display !== 'none') {
      const dr = death.getBoundingClientRect();
      const h3 = death.querySelector('h3');
      if (h3) {
        const hr = h3.getBoundingClientRect();
        if (hr.top < dr.top - 2 || hr.bottom > dr.bottom + 2) hits.push('death-title-clipped');
      }
      const details = [...death.querySelectorAll('.small')].filter((el) => {
        const cs = getComputedStyle(el);
        return cs.display !== 'none' && cs.visibility !== 'hidden';
      });
      if (details.length < 2) hits.push('death-detail-lines-missing');
      for (const line of details) {
        const lr = line.getBoundingClientRect();
        const t = line.textContent?.trim() || '';
        if (lr.height < 6 || lr.width < 8 || !t) hits.push('death-detail-invisible');
        if (lr.bottom > dr.bottom + 2 || lr.top < dr.top - 2) hits.push('death-detail-clipped');
      }
      const causeLine = details[0];
      if (causeLine && !causeLine.textContent.includes('Spore')) hits.push('death-cause-missing');
      const dismiss = death.querySelector('.btn');
      if (dismiss) {
        const br = dismiss.getBoundingClientRect();
        if (br.bottom > dr.bottom + 2 || br.top < dr.top - 2) hits.push('dismiss-clipped');
        if (br.width < 28 || br.height < 18) hits.push('dismiss-too-small');
        if (!dismiss.textContent?.includes('Dismiss')) hits.push('dismiss-label-missing');
      } else {
        hits.push('dismiss-missing');
      }
    }

    const specPanels = document.querySelectorAll('#ui .spectate-hud');
    if (specPanels.length > 1) hits.push(`spectate-panels=${specPanels.length}`);
    const spec = document.querySelector('.spectate-hud');
    if (spec && getComputedStyle(spec).display !== 'none') {
      const leave = spec.querySelector('.btn');
      if (leave) {
        const sr = spec.getBoundingClientRect();
        const lr = leave.getBoundingClientRect();
        if (lr.bottom > sr.bottom + 2 || lr.top < sr.top - 2) hits.push('leave-clipped');
      }
      const dismiss = document.querySelector('.death-panel .btn');
      if (dismiss) {
        const db = dismiss.getBoundingClientRect();
        const sb = spec.getBoundingClientRect();
        const covered = !(db.right <= sb.left || db.left >= sb.right || db.bottom <= sb.top || db.top >= sb.bottom);
        if (covered) hits.push('spectate-covers-dismiss');
      }
    }

    const clipped = (sel) => {
      const el = document.querySelector(sel);
      if (!el || getComputedStyle(el).display === 'none') return false;
      return el.scrollHeight > el.clientHeight + 2 || el.scrollWidth > el.clientWidth + 2;
    };
    const modsEl = document.querySelector('.hud-mods');
    const modsText = modsEl?.textContent || '';
    const modsTitle = modsEl?.title || '';
    const modsMissing = modNames.filter((n) => !modsText.includes(n) && !modsTitle.includes(n));
    if (modsEl && getComputedStyle(modsEl).display !== 'none' && modsMissing.length) {
      hits.push(clipped('.hud-mods') ? `mods-truncated:${modsMissing.join('+')}` : `mods-missing:${modsMissing.join('+')}`);
    }
    const deepEl = document.querySelector('.hud-deep-top');
    const deepVisible = deepEl && getComputedStyle(deepEl).display !== 'none';
    if (mode === 'deep' && deepVisible) {
      const deepText = deepEl.textContent || '';
      if (deepText.length > 24) hits.push(`deep-banner-long:${deepText.length}`);
      if (deepEl.scrollWidth > deepEl.clientWidth + 2) hits.push('deep-banner-clipped');
    }
    if (clipped('.timer')) hits.push('timer-clipped');
    const hudTopWidth = document.querySelector('.hud-top')?.getBoundingClientRect?.().width ?? 0;
    if (desktopVp && hudTopWidth > 0 && hudTopWidth < 72) hits.push(`hud-top-narrow:${Math.round(hudTopWidth)}`);

    if (bossOn && boxes['boss-under-timer']) {
      const bossHeader = document.querySelector('.boss-header');
      if (bossHeader && vw >= 901) {
        const phase = bossHeader.querySelector('.boss-phase');
        if (phase && phase.getBoundingClientRect().height > 22) hits.push('boss-phase-wrapped');
      }
    }

    if (label === '1280x720' && boxes['biome-banner']) {
      hits.push('biome-banner-on-desktop');
    }

    const hotSlots = [...document.querySelectorAll('.hud-br .weapon-box, .hud-br .quick-slot')].filter((el) => {
      const b = el.getBoundingClientRect();
      return b.width > 2 && b.height > 2 && getComputedStyle(el).display !== 'none';
    }).map((el) => {
      const b = el.getBoundingClientRect();
      return { el, left: b.left, top: b.top, right: b.right, bottom: b.bottom };
    });
    for (let i = 0; i < hotSlots.length; i++) {
      for (let j = i + 1; j < hotSlots.length; j++) {
        const a = hotSlots[i];
        const b = hotSlots[j];
        if (ov(a, b) && Math.min(a.right - b.left, b.right - a.left, a.bottom - b.top, b.bottom - a.top) > 2) {
          hits.push('hotbar-slot-overlap');
          break;
        }
      }
      if (hits.includes('hotbar-slot-overlap')) break;
    }

    if (phoneVp) {
      for (const mate of mates) {
        const mdef = mate.querySelector('.mdef');
        if (!mdef) continue;
        const t = mdef.textContent?.trim() || '';
        if (t.endsWith('…') || t.includes('no…')) hits.push('squad-armor-truncated');
      }
    }

    return { vw, vh, hits, boxes, mateCount: mates.length, expectMates };
  }, { coop, bossOn, label, mode, variant, modNames: FOUR_MOD_NAMES, newestLogText });
}

async function runEarlyBannerLandscapeChecks(browser, errors) {
  if (HUD_FILTER && !HUD_FILTER.includes('early-banner') && !HUD_FILTER.includes('844x390')) return;
  const viewport = { width: 844, height: 390 };
  const cases = [
    ['normal', 'dead_spectate', false, 'foundry'],
    ['deep', 'dead_spectate', true, 'foundry'],
  ];
  for (const [mode, variant, bossOn, map] of cases) {
    const page = await browser.newPage({ viewport, hasTouch: true, isMobile: true });
    await mountHudState(page, {
      mode, variant, bossOn, coop: true, map,
    });
    await page.evaluate(() => {
      const raid = window.__scorma.game.scene.getScene('Raid');
      if (raid.hud._biomeBannerTimer) clearTimeout(raid.hud._biomeBannerTimer);
      raid.hud.showBiomeBanner(raid.biome?.name || 'Sunken Foundry');
      raid.time_ = 599;
      raid.hud.scheduleRaidLayout();
    });
    await page.waitForTimeout(120);
    await page.evaluate((line) => {
      const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
      raid?.hud?.log(line);
      raid?.hud?.scheduleRaidLayout?.();
    }, NEWEST_LOG_LINE);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const bannerUp = await page.evaluate(() => {
      const b = document.querySelector('.biome-banner');
      return !!(b && getComputedStyle(b).display !== 'none' && b.getBoundingClientRect().height > 6);
    });
    if (!bannerUp) errors.push(`early-banner@${mode}@boss${bossOn ? 1 : 0}: banner-not-visible`);
    const { hits } = await auditHud(page, {
      coop: true, bossOn, label: '844x390', mode, variant, newestLogText: NEWEST_LOG_LINE,
    });
    if (hits.length) errors.push(`early-banner@${mode}@boss${bossOn ? 1 : 0}: ${hits.join(', ')}`);
    await page.screenshot({ path: `${ARTIFACTS}/hud-early-banner-${mode}-boss${bossOn ? 1 : 0}-844x390.png` });
    await page.close();
  }
}

async function runNaturalRaidChecks(browser, errors) {
  const runNatural = (label, mode, variant, bossOn, coop) => {
    if (!HUD_FILTER) return true;
    const hay = `${mode} ${label} ${variant} boss${bossOn ? 1 : 0} ${coop ? 'coop' : 'solo'} natural`;
    return HUD_FILTER.split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .every((part) => hay.includes(part));
  };
  const NATURAL = [
    ['390x844', { width: 390, height: 844 }, true],
    ['844x390', { width: 844, height: 390 }, true],
    ['1024x600', { width: 1024, height: 600 }, false],
  ];
  for (const [label, viewport, isPhone] of NATURAL) {
    for (const bannerPhase of ['during', 'after']) {
      if (!runNatural(label, 'normal', 'alive', false, true)) continue;
      const page = await browser.newPage({ viewport, hasTouch: isPhone, isMobile: isPhone });
      await mountHudState(page, {
        mode: 'normal', variant: 'alive', bossOn: false, coop: true, map: 'foundry',
      });
      await page.evaluate(() => {
        const raid = window.__scorma.game.scene.getScene('Raid');
        if (raid.hud._biomeBannerTimer) clearTimeout(raid.hud._biomeBannerTimer);
        raid.hud.showBiomeBanner(raid.biome?.name || 'Sunken Foundry');
        raid.hud.log('Fresh raid log line for natural check');
        raid.hud.scheduleRaidLayout();
      });
      await page.waitForTimeout(bannerPhase === 'during' ? 250 : 3400);
      await page.evaluate(() => {
        window.__scorma?.game?.scene?.getScene?.('Raid')?.hud?.scheduleRaidLayout?.();
      });
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      const { hits } = await auditHud(page, {
        coop: true, bossOn: false, label, mode: 'normal', variant: 'alive',
      });
      if (hits.length) errors.push(`natural@${label}@${bannerPhase}@alive: ${hits.join(', ')}`);
      await page.screenshot({ path: `${ARTIFACTS}/hud-natural-${label}-${bannerPhase}.png` });
      await page.close();
    }
    if (isPhone && runNatural(label, 'normal', 'dead_spectate', false, true)) {
      const page = await browser.newPage({ viewport, hasTouch: true, isMobile: true });
      await mountHudState(page, {
        mode: 'normal', variant: 'dead_spectate', bossOn: false, coop: true, map: 'foundry',
      });
      await page.evaluate(() => {
        const raid = window.__scorma.game.scene.getScene('Raid');
        if (raid.hud._biomeBannerTimer) clearTimeout(raid.hud._biomeBannerTimer);
        raid.hud.showBiomeBanner(raid.biome?.name || 'Sunken Foundry');
        raid.hud.log('Banner spectate log visibility check');
        raid.hud.scheduleRaidLayout();
      });
      await page.waitForTimeout(400);
      await page.evaluate(() => {
        window.__scorma?.game?.scene?.getScene?.('Raid')?.hud?.scheduleRaidLayout?.();
      });
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      const { hits } = await auditHud(page, {
        coop: true, bossOn: false, label, mode: 'normal', variant: 'dead_spectate',
      });
      if (hits.length) errors.push(`natural@${label}@banner@dead_spectate: ${hits.join(', ')}`);
      await page.screenshot({ path: `${ARTIFACTS}/hud-natural-${label}-dead-spectate-banner.png` });
      await page.close();
    }
  }
}

async function clickDismiss(page) {
  const clicked = await page.evaluate(() => {
    const panel = document.querySelector('.death-panel');
    const dismiss = [...panel?.querySelectorAll('.btn') || []]
      .find((b) => /dismiss/i.test(b.textContent || ''));
    if (!panel || !dismiss) return false;
    const pr = panel.getBoundingClientRect();
    const br = dismiss.getBoundingClientRect();
    if (br.width < 20 || br.height < 14) return false;
    if (br.bottom > pr.bottom + 2 || br.top < pr.top - 2) return false;
    dismiss.click();
    return true;
  });
  if (!clicked) return false;
  await page.waitForTimeout(150);
  return page.evaluate(() => !document.querySelector('.death-panel'));
}

async function main() {
  fs.mkdirSync(ARTIFACTS, { recursive: true });
  const vite = await ensurePreview();
  const { chromium } = await import('playwright');
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const errors = [];

  const variantsPhone = ['alive', 'dead', 'dead_spectate', 'spectate_only'];
  const variantsDesk = ['alive', 'dead_spectate', 'spectate_only'];

  try {
    for (const [label, viewport] of VIEWPORTS) {
      const isPhone = PHONE.has(label);
      const modes = isPhone ? ['deep', 'normal'] : ['deep', 'normal'];
      const bosses = isPhone ? [true, false] : [true];
      const coops = [true, false];
      const variants = isPhone ? variantsPhone : variantsDesk;

      for (const mode of modes) {
        for (const bossOn of bosses) {
          for (const coop of coops) {
            if (!isPhone && !coop) continue;
            for (const variant of variants) {
              if (variant === 'dead' && !isPhone) continue;
              if (!matchesHudFilter({ label, mode, variant, bossOn, coop })) continue;
              const page = await browser.newPage({
                viewport,
                hasTouch: isPhone,
                isMobile: isPhone,
              });
              await mountHudState(page, { mode, variant, bossOn, coop, map: bossOn ? 'foundry' : 'conservatory' });
              const waits = isPhone ? [400] : [80, 400];
              for (const w of waits) {
                if (w) await page.waitForTimeout(w);
                if (isPhone) {
                  await page.evaluate((line) => {
                    window.__scorma?.game?.scene?.getScene?.('Raid')?.hud?.log(line);
                  }, NEWEST_LOG_LINE);
                }
                await page.evaluate(() => {
                  window.__scorma?.game?.scene?.getScene?.('Raid')?.hud?.scheduleRaidLayout?.();
                });
                await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
                const { hits } = await auditHud(page, {
                  coop, bossOn, label, mode, variant,
                  newestLogText: isPhone ? NEWEST_LOG_LINE : '',
                });
                const tag = `t${w}`;
                const key = `${mode}@${label}@${variant}@boss${bossOn ? 1 : 0}@${coop ? 'coop' : 'solo'}@${tag}`;
                if (hits.length) errors.push(`${key}: ${hits.join(', ')}`);
                if (w === waits[waits.length - 1]) {
                  await page.screenshot({
                    path: `${ARTIFACTS}/hud-${mode}-${variant}-${label}-boss${bossOn ? 1 : 0}-${coop ? 'coop' : 'solo'}.png`,
                  });
                }
              }
              if ((variant === 'dead' || variant === 'dead_spectate') && isPhone) {
                let ok = false;
                try {
                  ok = await clickDismiss(page);
                } catch (e) {
                  errors.push(`dismiss-fail@${label}@${variant}:${e?.message || e}`);
                }
                if (!ok) errors.push(`dismiss-fail@${label}@${variant}`);
                await page.evaluate(() => {
                  window.__scorma?.game?.scene?.getScene?.('Raid')?.hud?.scheduleRaidLayout?.();
                });
              }
              await page.close();
            }
          }
        }
      }
    }

    await runNaturalRaidChecks(browser, errors);
    await runEarlyBannerLandscapeChecks(browser, errors);
  } catch (e) {
    errors.push(String(e?.message || e));
  } finally {
    await Promise.race([
      browser.close(),
      new Promise((resolve) => { setTimeout(resolve, 15000); }),
    ]);
    if (vite) try { process.kill(-vite.pid, 'SIGTERM'); } catch (_) { /* ignore */ }
  }

  const summary = errors.length
    ? `features-v36-hud-layout: FAIL (${errors.length} cases)\n${JSON.stringify(errors, null, 2)}`
    : 'features-v36-hud-layout: PASS';
  if (HUD_OUT) {
    fs.writeFileSync(HUD_OUT, `${summary}\n`);
  }
  if (errors.length) {
    console.error(summary);
    process.exit(1);
  }
  console.log(summary.split('\n')[0]);
}

main().catch((e) => { console.error(e); process.exit(1); });