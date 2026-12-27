/**
 * Deep-dive solo + co-op carry, cosmetic buy/equip UI.
 * Run after build: npm run build && npx vite preview --port 4173
 */
import '../stub-location.mjs';
import { spawn } from 'child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SAVE_KEY } from '../../src/config.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = Number(process.env.SCORMA_PORT || 4173);
const BASE = `http://127.0.0.1:${PORT}/scorma-crawler/`;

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

function baseSave(extra = {}) {
  return {
    version: 6,
    name: 'DeepTester',
    nameSet: true,
    credits: 200,
    xp: 0,
    level: 8,
    raidTiers: { foundry: 2, conservatory: 2, catacombs: 2, observatory: 2 },
    styleTokens: 80,
    cosmeticOwned: ['outfit_foundry', 'hat_scout'],
    cosmetics: { outfit: 'outfit_foundry', hat: 'hat_none', aura: 'aura_none', weaponSkin: 'weaponSkin_none' },
    stash: [],
    loadout: { bag: [], primary: null, secondary: null, melee: null, helmet: null, vest: null, boots: null },
    settings: { sound: false, shake: false, lowFx: true },
    selectedMap: 'foundry',
    ...extra,
  };
}

async function waitRaidDepth(page, depth, timeout = 50000) {
  await page.waitForFunction((d) => {
    const r = window.__scorma?.game?.scene?.getScene?.('Raid');
    return r?.me && r?.deepDive?.active && r.deepDive.depth === d;
  }, depth, { timeout });
}

async function soloDeepDiveFlow(page) {
  await page.goto(`${BASE}?debug=1`, { waitUntil: 'networkidle', timeout: 120000 });
  await page.evaluate(({ key, save }) => localStorage.setItem(key, JSON.stringify(save)), {
    key: SAVE_KEY, save: baseSave(),
  });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    window.__scorma.app.soloRaid('foundry', { deepDive: true, freeKit: true });
  });
  await waitRaidDepth(page, 1);

  const beforeDescend = await page.evaluate(async () => {
    const raid = window.__scorma.game.scene.getScene('Raid');
    raid.me.credits = 42;
    raid.me.kills = 3;
    return { credits: raid.me.credits, kills: raid.me.kills, depth: raid.deepDive.depth };
  });
  if (beforeDescend.credits !== 42) throw new Error('solo: could not set raid credits');

  await page.evaluate(() => {
    window.__scorma.game.scene.getScene('Raid').beginDeepDescent();
  });
  await waitRaidDepth(page, 2);

  const afterDescend = await page.evaluate(() => {
    const game = window.__scorma.game;
    const raid = game.scene.getScene('Raid');
    return {
      credits: raid.me.credits,
      kills: raid.me.kills,
      depth: raid.deepDive.depth,
      accKills: raid.deepDive.accKills,
      raidActive: game.scene.isActive('Raid'),
      hasHud: !!raid.hud,
      time: raid.time_,
      meHp: raid.me.hp,
    };
  });
  if (afterDescend.depth !== 2 || afterDescend.credits !== 42) {
    throw new Error(`solo descend carry fail: ${JSON.stringify(afterDescend)}`);
  }
  if (!afterDescend.raidActive || !afterDescend.hasHud || afterDescend.meHp <= 0) {
    throw new Error(`solo descend left raid unplayable: ${JSON.stringify(afterDescend)}`);
  }

  await page.waitForTimeout(400);
  await page.evaluate(() => {
    window.__scorma.game.scene.getScene('Raid').beginDeepDescent();
  });
  await waitRaidDepth(page, 3);
  const afterSecond = await page.evaluate(() => {
    const game = window.__scorma.game;
    const raid = game.scene.getScene('Raid');
    return {
      depth: raid.deepDive.depth,
      raidActive: game.scene.isActive('Raid'),
      mutCount: raid.mods?.mutators?.length ?? 0,
    };
  });
  if (afterSecond.depth !== 3 || !afterSecond.raidActive || afterSecond.mutCount < 3) {
    throw new Error(`second descend fail: ${JSON.stringify(afterSecond)}`);
  }

  await page.evaluate(() => {
    const raid = window.__scorma.game.scene.getScene('Raid');
    raid.me.credits = 99;
    raid.me.extracted = true;
    raid.finishRaid('extracted', 'e2e-hatch');
  });
  await page.waitForFunction(() => !window.__scorma?.game?.scene?.isActive?.('Raid'), { timeout: 30000 });
  const extracted = await page.evaluate(() => {
    const d = window.__scorma.save.data;
    return { credits: d.credits, raids: d.stats?.raids };
  });
  if (!extracted.credits || extracted.credits < 200) {
    throw new Error(`solo extract credits fail: ${JSON.stringify(extracted)}`);
  }
  return { beforeDescend, afterDescend, extracted };
}

async function cosmeticBuyEquip(page) {
  await page.goto(`${BASE}?debug=1`, { waitUntil: 'networkidle', timeout: 120000 });
  const save = baseSave({ styleTokens: 60, cosmeticOwned: ['hat_scout'] });
  await page.evaluate(({ key, save }) => localStorage.setItem(key, JSON.stringify(save)), { key: SAVE_KEY, save });
  await page.reload({ waitUntil: 'networkidle' });
  await page.evaluate(() => window.__scorma.app.stash());
  await page.waitForTimeout(400);
  await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => /^lobby$/i.test(b.textContent?.trim() || ''))?.click());
  await page.waitForTimeout(400);
  await page.click('button:has-text("Cosmetics")');
  await page.waitForSelector('.cosmetics-body');
  await page.click('button.cosmetics-tab:has-text("Outfit")');
  await page.click('.cosmetics-cell:has-text("Voidweave")');
  const portraitFoundry = await page.locator('.cosmetics-preview-img').getAttribute('src');
  await page.click('button:has-text("Buy")');
  await page.waitForTimeout(300);
  await page.click('button:has-text("Equip")');
  await page.waitForTimeout(300);
  const equipped = await page.evaluate(() => window.__scorma.save.data.cosmetics.outfit);
  const owned = await page.evaluate(() => window.__scorma.save.data.cosmeticOwned.includes('outfit_void'));
  await page.click('.cosmetics-cell:has-text("Slag-Stained Coat")');
  const portraitVoid = await page.locator('.cosmetics-preview-img').getAttribute('src');
  if (!owned || equipped !== 'outfit_void') {
    throw new Error(`cosmetic buy/equip failed owned=${owned} outfit=${equipped}`);
  }
  if (portraitFoundry === portraitVoid) {
    throw new Error('outfit preview did not change between foundry and void selection');
  }
  return { equipped, owned, portraitChanged: portraitFoundry !== portraitVoid };
}

/** Guest client: deepDescend net message must keep local carry (co-op path). */
async function coopGuestDescendCarry(page) {
  await page.goto(`${BASE}?debug=1`, { waitUntil: 'networkidle', timeout: 120000 });
  await page.evaluate(({ key, save }) => localStorage.setItem(key, JSON.stringify(save)), {
    key: SAVE_KEY, save: baseSave({ name: 'Guest' }),
  });
  await page.reload({ waitUntil: 'networkidle' });
  await page.evaluate(() => window.__scorma.app.soloRaid('foundry', { deepDive: true, freeKit: true }));
  await waitRaidDepth(page, 1);

  await page.evaluate(() => {
    const raid = window.__scorma.game.scene.getScene('Raid');
    raid.solo = false;
    raid.isAuthority = false;
    raid.me.credits = 22;
    raid.me.kills = 1;
    raid.net = { connected: true, myId: raid.myId, isHost: false };
    raid.applyDeepDescendNet({
      seed: 424242,
      hasBoss: false,
      tier: 'nightmare',
      mutators: raid.mods?.mutators || [],
      deepDive: {
        active: true,
        depth: 2,
        chainRewardMul: 1.1,
        baseSeed: raid.deepDive.baseSeed,
        accKills: 2,
        accCredits: 5,
      },
      carry: {
        'other-peer': {
          inv: { bag: [], eq: {}, slots: 10, weight: 12 },
          credits: 11,
          kills: 0,
          xp: 0,
          hp: 100,
        },
      },
    });
  });
  await waitRaidDepth(page, 2, 60000);
  const state = await page.evaluate(() => {
    const r = window.__scorma.game.scene.getScene('Raid');
    return { credits: r.me.credits, kills: r.me.kills, depth: r.deepDive.depth };
  });
  if (state.credits !== 22 || state.depth !== 2) {
    throw new Error(`coop guest carry fail: ${JSON.stringify(state)}`);
  }
  return state;
}

async function coopDeadGuestNotRevived(page) {
  await page.goto(`${BASE}?debug=1`, { waitUntil: 'networkidle', timeout: 120000 });
  await page.evaluate(({ key, save }) => localStorage.setItem(key, JSON.stringify(save)), {
    key: SAVE_KEY, save: baseSave({ name: 'DeadGuest' }),
  });
  await page.reload({ waitUntil: 'networkidle' });
  await page.evaluate(() => window.__scorma.app.soloRaid('foundry', { deepDive: true, freeKit: true }));
  await waitRaidDepth(page, 1);
  const myId = await page.evaluate(() => window.__scorma.game.scene.getScene('Raid').myId);

  await page.evaluate((id) => {
    const raid = window.__scorma.game.scene.getScene('Raid');
    raid.solo = false;
    raid.isAuthority = false;
    raid.me.dead = true;
    raid.me.hp = 0;
    raid.spectating = true;
    raid.me.credits = 0;
    const hostCarry = {};
    hostCarry[id] = {
      inv: { bag: [{ id: 'pistol', uid: 'x1', qty: 1 }], eq: {}, slots: 10, weight: 12 },
      credits: 999,
      kills: 0,
      xp: 0,
      hp: 100,
    };
    raid.applyDeepDescendNet({
      seed: 555555,
      hasBoss: false,
      tier: 'nightmare',
      mutators: raid.mods?.mutators || [],
      deepDive: {
        active: true, depth: 2, chainRewardMul: 1.2,
        baseSeed: raid.deepDive.baseSeed, accKills: 0, accCredits: 0,
      },
      carry: hostCarry,
    });
  }, myId);
  await waitRaidDepth(page, 2, 60000);
  const state = await page.evaluate(() => {
    const r = window.__scorma.game.scene.getScene('Raid');
    return {
      dead: r.me.dead,
      hp: r.me.hp,
      credits: r.me.credits,
      spectating: r.spectating,
      depth: r.deepDive.depth,
      raidActive: window.__scorma.game.scene.isActive('Raid'),
    };
  });
  if (!state.dead || state.hp > 0 || state.credits > 0 || state.depth !== 2) {
    throw new Error(`dead guest revived or wrong state: ${JSON.stringify(state)}`);
  }
  return state;
}

/** Co-op host must descend when remotes have no inventory (only local carry packed). */
async function coopHostDescendWithTeammates(page) {
  await page.goto(`${BASE}?debug=1`, { waitUntil: 'networkidle', timeout: 120000 });
  await page.waitForFunction(() => !!window.__scorma?.worldSnap?.buildWorldSnapshot, { timeout: 15000 });
  await page.evaluate(({ key, save }) => localStorage.setItem(key, JSON.stringify(save)), {
    key: SAVE_KEY, save: baseSave({ name: 'Host' }),
  });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => !!window.__scorma?.worldSnap?.buildWorldSnapshot, { timeout: 15000 });
  await page.evaluate(() => window.__scorma.app.soloRaid('foundry', { deepDive: true, freeKit: true }));
  await waitRaidDepth(page, 1);

  const result = await page.evaluate(() => {
    const raid = window.__scorma.game.scene.getScene('Raid');
    raid.solo = false;
    raid.isAuthority = true;
    raid.remote.set('ally', {
      id: 'ally', name: 'Ally', dead: false, extracted: false, hp: 80, x: 96, y: 96,
    });
    raid.remote.set('fallen', {
      id: 'fallen', name: 'Fallen', dead: true, extracted: false, hp: 0, x: 64, y: 64,
    });
    raid.me.credits = 33;
    raid.beginDeepDescent();
    return { ok: true };
  });
  await waitRaidDepth(page, 2, 60000);
  const state = await page.evaluate(() => {
    const r = window.__scorma.game.scene.getScene('Raid');
    return {
      depth: r.deepDive.depth,
      credits: r.me.credits,
      raidActive: window.__scorma.game.scene.isActive('Raid'),
      carryKeys: Object.keys(r.cfg?.deepDiveCarry || {}),
    };
  });
  if (state.depth !== 2 || state.credits !== 33 || !state.raidActive || state.carryKeys.length !== 1) {
    throw new Error(`coop host descend fail: ${JSON.stringify(state)}`);
  }
  return { ...result, ...state };
}

async function deadSpectatorHudAfterDescend(page) {
  await page.goto(`${BASE}?debug=1`, { waitUntil: 'networkidle', timeout: 120000 });
  await page.evaluate(({ key, save }) => localStorage.setItem(key, JSON.stringify(save)), {
    key: SAVE_KEY, save: baseSave({ name: 'Spec' }),
  });
  await page.reload({ waitUntil: 'networkidle' });
  await page.evaluate(() => window.__scorma.app.soloRaid('foundry', { deepDive: true, freeKit: true }));
  await waitRaidDepth(page, 1);

  await page.evaluate(() => {
    const raid = window.__scorma.game.scene.getScene('Raid');
    raid.solo = false;
    raid.isAuthority = false;
    raid.remote.set('ally', { id: 'ally', name: 'Ally', dead: false, extracted: false, hp: 90, x: 120, y: 120 });
    raid.me.dead = true;
    raid.me.hp = 0;
    raid.spectating = true;
    raid.applyDeepDescendNet({
      seed: 123456,
      hasBoss: false,
      tier: 'nightmare',
      mutators: raid.mods?.mutators || [],
      deepDive: {
        active: true, depth: 2, chainRewardMul: 1.22,
        baseSeed: raid.deepDive.baseSeed, accKills: 0, accCredits: 0,
      },
      carry: {},
    });
  });
  await waitRaidDepth(page, 2, 60000);
  const state = await page.evaluate(() => ({
    spectating: window.__scorma.game.scene.getScene('Raid').spectating,
    hud: !!document.querySelector('.spectate-hud'),
    title: document.querySelector('.spectate-hud .spectate-title')?.textContent || '',
  }));
  if (!state.spectating || !state.hud) {
    throw new Error(`spectator HUD missing after descend: ${JSON.stringify(state)}`);
  }
  const panelCount = await page.evaluate(() => document.querySelectorAll('#ui .spectate-hud').length);
  if (panelCount !== 1) throw new Error(`expected 1 spectate panel, got ${panelCount}`);
  return state;
}

async function deadSpectatorNoDupePanels(page) {
  await page.goto(`${BASE}?debug=1`, { waitUntil: 'networkidle', timeout: 120000 });
  await page.evaluate(({ key, save }) => localStorage.setItem(key, JSON.stringify(save)), {
    key: SAVE_KEY, save: baseSave({ name: 'SpecDupe' }),
  });
  await page.reload({ waitUntil: 'networkidle' });
  await page.evaluate(() => window.__scorma.app.soloRaid('foundry', { deepDive: true, freeKit: true }));
  await waitRaidDepth(page, 1);
  const counts = [];
  for (let d = 2; d <= 5; d++) {
    await page.evaluate((depth) => {
      const raid = window.__scorma.game.scene.getScene('Raid');
      raid.me.dead = true;
      raid.me.hp = 0;
      raid.spectating = true;
      raid.remote.set('ally', { name: 'Ally', dead: false, hp: 40, x: 64, y: 64 });
      raid.applyDeepDescendNet({
        seed: 9000 + depth,
        hasBoss: false,
        tier: 'nightmare',
        mutators: raid.mods?.mutators || [],
        deepDive: {
          active: true, depth, chainRewardMul: 1.2,
          baseSeed: raid.deepDive.baseSeed, accKills: 0, accCredits: 0,
        },
        carry: {},
      });
    }, d);
    await waitRaidDepth(page, d, 60000);
    const n = await page.evaluate(() => document.querySelectorAll('#ui .spectate-hud').length);
    counts.push({ depth: d, panels: n });
  }
  const bad = counts.filter((c) => c.panels !== 1);
  if (bad.length) throw new Error(`spectate panel dupe: ${JSON.stringify(counts)}`);
  return counts;
}

async function coopHostMigrationDeepMods(page) {
  await page.goto(`${BASE}?debug=1`, { waitUntil: 'networkidle', timeout: 120000 });
  await page.waitForFunction(() => !!window.__scorma?.worldSnap?.applyWorldSnapshot, { timeout: 15000 });
  await page.evaluate(({ key, save }) => localStorage.setItem(key, JSON.stringify(save)), {
    key: SAVE_KEY, save: baseSave(),
  });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => !!window.__scorma?.worldSnap?.applyWorldSnapshot, { timeout: 15000 });
  await page.evaluate(() => window.__scorma.app.soloRaid('foundry', { deepDive: true, freeKit: true }));
  await waitRaidDepth(page, 1);

  const state = await page.evaluate(() => {
    const raid = window.__scorma.game.scene.getScene('Raid');
    const four = ['armored', 'blackout', 'swarm', 'hunted'];
    raid.mods.mutators = [...four];
    raid.mods.tier = 'nightmare';
    raid.deepDive = { active: true, depth: 3, chainRewardMul: 1.44, baseSeed: raid.seed, accKills: 0, accCredits: 0 };
    raid.cfg.tier = 'nightmare';
    raid.cfg.mutators = [...four];
    raid.cfg.deepDive = { ...raid.deepDive };
    raid.isAuthority = true;
    const snap = window.__scorma.worldSnap.buildWorldSnapshot(raid);
    raid.mods.mutators = four.slice(0, 2);
    raid.cfg.mutators = four.slice(0, 2);
    window.__scorma.worldSnap.applyWorldSnapshot(raid, snap);
    return {
      mutCount: raid.mods.mutators.length,
      depth: raid.deepDive?.depth,
      cfgMut: raid.cfg.mutators?.length,
    };
  });
  if (state.mutCount !== 4 || state.depth !== 3 || state.cfgMut !== 4) {
    throw new Error(`host migration deep mods fail: ${JSON.stringify(state)}`);
  }
  return state;
}

async function coopPartyExtract(page) {
  await page.goto(`${BASE}?debug=1`, { waitUntil: 'networkidle', timeout: 120000 });
  await page.evaluate(({ key, save }) => localStorage.setItem(key, JSON.stringify(save)), {
    key: SAVE_KEY, save: baseSave(),
  });
  await page.reload({ waitUntil: 'networkidle' });
  await page.evaluate(() => window.__scorma.app.soloRaid('foundry', { deepDive: true, freeKit: true }));
  await waitRaidDepth(page, 1);

  const ok = await page.evaluate(() => {
    const raid = window.__scorma.game.scene.getScene('Raid');
    let guestExtracted = false;
    raid.solo = false;
    raid.isAuthority = false;
    const orig = raid.extractLocal.bind(raid);
    raid.extractLocal = (type) => {
      guestExtracted = true;
      raid.me.extracted = true;
      orig(type);
    };
    raid.extractLocal('deepExtract');
    return guestExtracted;
  });
  if (!ok) throw new Error('guest extractLocal not invoked for deep extract sim');

  const hostOk = await page.evaluate(() => {
    const raid = window.__scorma.game.scene.getScene('Raid');
    raid.isAuthority = true;
    let msg = null;
    raid.net = {
      broadcast: (m) => { msg = m; },
      connected: true,
      myId: raid.myId,
      isHost: true,
    };
    raid.me.dead = false;
    raid.me.extracted = false;
    let hostExtracted = false;
    const orig = raid.extractLocal.bind(raid);
    raid.extractLocal = (type) => { hostExtracted = true; raid.me.extracted = true; };
    raid.partyDeepExtract('extracted');
    if (msg?.t !== 'deepExtract') return { hostExtracted, msg };
    raid.isAuthority = false;
    if (!raid.me.dead && !raid.me.extracted) raid.extractLocal(msg.type);
    return { hostExtracted, msgType: msg?.t };
  });
  if (!hostOk.hostExtracted || hostOk.msgType !== 'deepExtract') {
    throw new Error(`party extract host path fail: ${JSON.stringify(hostOk)}`);
  }
  return { guest: ok, host: hostOk };
}

async function main() {
  const vite = await ensurePreview();
  const { chromium } = await import('playwright');
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const report = {
    solo: null, cosmetics: null, coop: null, deadGuest: null, partyExtract: null,
    hostDescend: null, deadSpectatorHud: null, deadSpectatorDupe: null, hostMigration: null, errors: [],
  };
  try {
    const soloPage = await browser.newPage();
    report.solo = await soloDeepDiveFlow(soloPage);
    await soloPage.close();
    const cosPage = await browser.newPage();
    report.cosmetics = await cosmeticBuyEquip(cosPage);
    await cosPage.close();
    const hostDescPage = await browser.newPage();
    report.hostDescend = await coopHostDescendWithTeammates(hostDescPage);
    await hostDescPage.close();
    const coopPage = await browser.newPage();
    report.coop = await coopGuestDescendCarry(coopPage);
    await coopPage.close();
    const deadPage = await browser.newPage();
    report.deadGuest = await coopDeadGuestNotRevived(deadPage);
    await deadPage.close();
    const extractPage = await browser.newPage();
    report.partyExtract = await coopPartyExtract(extractPage);
    await extractPage.close();
    const specHudPage = await browser.newPage();
    report.deadSpectatorHud = await deadSpectatorHudAfterDescend(specHudPage);
    await specHudPage.close();
    const dupePage = await browser.newPage();
    report.deadSpectatorDupe = await deadSpectatorNoDupePanels(dupePage);
    await dupePage.close();
    const migrPage = await browser.newPage();
    report.hostMigration = await coopHostMigrationDeepMods(migrPage);
    await migrPage.close();
  } catch (e) {
    report.errors.push(String(e?.message || e));
    console.error(e);
    process.exitCode = 1;
  } finally {
    await browser.close();
    if (vite) try { process.kill(-vite.pid, 'SIGTERM'); } catch (_) { /* ignore */ }
  }
  console.log(JSON.stringify(report, null, 2));
  if (report.errors.length) {
    console.error('features-v36-deep-dive-flow: FAIL');
  } else {
    console.log('features-v36-deep-dive-flow: PASS');
  }
}

main().catch((e) => { console.error(e); process.exit(1); });