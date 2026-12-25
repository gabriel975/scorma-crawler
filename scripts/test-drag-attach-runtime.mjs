/**
 * Playwright: drag-to-attach (Stash + Raid), tooltip icons, side-panel details,
 * Ctrl/Cmd multi-select bulk sell. Zero console/page errors.
 * Env: SCORMA_URL (default http://127.0.0.1:4173/scorma-crawler/)
 * Screenshots: /opt/cursor/artifacts/drag-attach-*.png
 */
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { setTimeout as sleep } from 'timers/promises';
import { resolveArtifactsDir } from './artifactsDir.mjs';

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch (_) {
  console.log('test-drag-attach-runtime: skip playwright (not installed)');
  process.exit(0);
}

const OUT = resolveArtifactsDir();
const BASE = process.env.SCORMA_URL || 'http://127.0.0.1:4173/scorma-crawler/?debug=1';
const PREVIEW_PORT = 4173;

function isNoise(msg) {
  const s = String(msg || '');
  return /favicon|DevTools|Download the React|CursorBrowser|vite.*hmr|Failed to load resource.*favicon|AudioContext|WebGL|GL_|swiftshader|GroupMarkerNotSet/i.test(s);
}

async function shot(page, name) {
  const p = path.join(OUT, `drag-attach-${name}.png`);
  await page.screenshot({ path: p, fullPage: false });
  console.log('screenshot', p);
  return p;
}

async function portOpen(port) {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/scorma-crawler/`, { method: 'HEAD' });
    return res.ok || res.status === 200 || res.status === 304;
  } catch {
    return false;
  }
}

async function ensurePreview() {
  if (await portOpen(PREVIEW_PORT)) return null;
  console.log('starting vite preview…');
  const child = spawn('npm', ['run', 'preview', '--', '--host', '127.0.0.1', '--port', String(PREVIEW_PORT)], {
    cwd: process.cwd(),
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: false,
  });
  for (let i = 0; i < 60; i++) {
    await sleep(500);
    if (await portOpen(PREVIEW_PORT)) {
      console.log('preview ready');
      return child;
    }
  }
  child.kill('SIGTERM');
  throw new Error('vite preview failed to start');
}

async function waitRaid(page) {
  for (let i = 0; i < 50; i++) {
    await page.waitForTimeout(400);
    const info = await page.evaluate(() => {
      const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
      const canvases = [...document.querySelectorAll('canvas')];
      const big = canvases.some((c) => (c.offsetWidth || 0) >= 640);
      return { big, hasMe: !!raid?.me };
    });
    if (info.big && info.hasMe) return true;
  }
  return false;
}

/** HTML5 DnD between two slot elements. */
async function dragSlotToSlot(page, fromSel, toSel) {
  await page.evaluate(({ fromSel: fs, toSel: ts }) => {
    const src = document.querySelector(fs);
    const dst = document.querySelector(ts);
    if (!src || !dst) throw new Error(`missing slots ${fs} → ${ts}`);
    const dt = new DataTransfer();
    src.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dt }));
    dst.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
    dst.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    src.dispatchEvent(new DragEvent('dragend', { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, { fromSel, toSel });
}

const SAVE = {
  version: 3,
  name: 'DragAttach',
  credits: 50000,
  xp: 100,
  level: 5,
  attrPoints: 0,
  attrNodes: ['core'],
  stash: [
    { uid: 'sgun', id: 'gun_scrap_smg', qty: 1, mods: [null, null, null, null], mag: 16 },
    { uid: 'sbarrel', id: 'mod_extended_barrel_0', qty: 1 },
    { uid: 'scomp', id: 'mod_compensator_0', qty: 1 },
    { uid: 'sarmor', id: 'armor_ravager_vest', qty: 1, durability: 90, sockets: [null] },
    { uid: 'sgem', id: 'gem_onyx_fine', qty: 1 },
    { uid: 'sscrap', id: 'mat_scrap', qty: 5 },
    { uid: 'sband', id: 'c_bandage', qty: 2 },
    { uid: 'sflare', id: 'c_flare', qty: 1 },
  ],
  loadout: {
    weapon1: { uid: 'w1', id: 'gun_service_pistol', qty: 1, mods: [null, null, null], mag: 12 },
    weapon2: null,
    weapon3: null,
    kit: { uid: 'k1', id: 'kit_basic', qty: 1 },
    shield: null,
    quick1: null,
    quick2: null,
    quick3: null,
    quick4: null,
    quick5: null,
    quick6: null,
    quick7: null,
    quick8: null,
    quick9: null,
    safe1: null,
    safe2: null,
    safe3: null,
    bag: [
      { uid: 'bmod', id: 'mod_suppressor_0', qty: 1 },
    ],
  },
  freeKit: false,
  freeLoadout: false,
  lore: [],
  questProgress: { foundry_1: 5 },
  questClaimed: [],
  dailyDay: -1,
  dailyContracts: [],
  stats: { raids: 0, extractions: 0, deaths: 0, kills: 0, bossKills: 0, creditsEarned: 0 },
  settings: { sound: false, shake: false },
};

async function main() {
  const preview = await ensurePreview();
  const browser = await chromium.launch({ headless: true });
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
  }, SAVE);

  const res = await page.goto(BASE, { waitUntil: 'networkidle', timeout: 90000 });
  console.log('status', res?.status());
  await page.waitForTimeout(800);

  const startBtn = page.getByRole('button', { name: /^Start$/i });
  if (await startBtn.count()) {
    await startBtn.first().click();
    await page.waitForTimeout(600);
  } else {
    await page.evaluate(() => window.__scorma?.app?.lobby?.());
    await page.waitForTimeout(600);
  }

  // --- Quests claim-ready ! badge ---
  const questBadge = await page.evaluate(() => {
    const tab = [...document.querySelectorAll('.top-nav-tab')]
      .find((b) => /Quests/i.test(b.textContent || ''));
    const badge = tab?.querySelector('.nav-claim-badge');
    return { ok: !!badge && badge.textContent.trim() === '!', text: tab?.textContent || '' };
  });
  console.log('questBadge', questBadge);
  if (!questBadge.ok) throw new Error(`quests claim badge missing: ${JSON.stringify(questBadge)}`);

  await page.getByRole('button', { name: /^Stash$/i }).click();
  await page.waitForTimeout(500);
  await page.waitForFunction(() => typeof window.__scorma?.getStashScreen === 'function', null, { timeout: 10000 });

  // No inventory DEF/DR readout
  const noDefDr = await page.evaluate(() => {
    const bars = document.querySelector('.loadout-pane .bars')?.textContent || '';
    const gear = [...document.querySelectorAll('.loadout-pane .small.muted')]
      .map((el) => el.textContent || '').join(' | ');
    return {
      ok: !/DEF\s*\d/i.test(bars) && !/%\s*DR/i.test(bars) && !/DEF\s*\d.*DR/i.test(gear),
      bars, gear,
    };
  });
  console.log('noDefDr', noDefDr);
  if (!noDefDr.ok) throw new Error(`inventory DEF/DR still shown: ${JSON.stringify(noDefDr)}`);

  // Mark stash slots with data-test-uid via evaluate for reliable DnD targets
  await page.evaluate(() => {
    const screen = window.__scorma.getStashScreen();
    screen.stashFilter = 'all';
    screen.render();
    const filtered = screen.sortedStash(screen.stashFilter);
    const slots = [...document.querySelectorAll('.stash-pane .grid .slot:not(.empty)')];
    slots.forEach((el, i) => {
      if (filtered[i]) el.setAttribute('data-test-uid', filtered[i].uid);
    });
  });

  // --- Stash: drag barrel onto gun ---
  const stashAttach = await page.evaluate(() => {
    const screen = window.__scorma.getStashScreen();
    const gun = screen.d.stash.find((i) => i.uid === 'sgun');
    const barrel = screen.d.stash.find((i) => i.uid === 'sbarrel');
    if (!gun || !barrel) return { ok: false, reason: 'missing items' };
    // Call handleDragDrop directly (same path as HTML5 drop)
    screen.handleDragDrop({ uid: barrel.uid, from: 'stash' }, { type: 'stash', ontoUid: gun.uid });
    const live = screen.d.stash.find((i) => i.uid === 'sgun');
    return {
      ok: !!live?.mods?.includes('mod_extended_barrel_0')
        && !screen.d.stash.find((i) => i.uid === 'sbarrel'),
      mods: live?.mods || [],
      barrelGone: !screen.d.stash.find((i) => i.uid === 'sbarrel'),
    };
  });
  console.log('stashAttach', stashAttach);
  if (!stashAttach.ok) throw new Error(`stash gun+mod attach failed: ${JSON.stringify(stashAttach)}`);
  await shot(page, '01-stash-gun-mod');

  // Also exercise real DragEvent path for compensator → gun (swap barrel slot)
  await page.evaluate(() => {
    const screen = window.__scorma.getStashScreen();
    screen.render();
    const filtered = screen.sortedStash(screen.stashFilter);
    [...document.querySelectorAll('.stash-pane .grid .slot:not(.empty)')].forEach((el, i) => {
      if (filtered[i]) el.setAttribute('data-test-uid', filtered[i].uid);
    });
  });
  await dragSlotToSlot(page, '[data-test-uid="scomp"]', '[data-test-uid="sgun"]');
  await page.waitForTimeout(200);
  const swapCheck = await page.evaluate(() => {
    const screen = window.__scorma.getStashScreen();
    const gun = screen.d.stash.find((i) => i.uid === 'sgun');
    return {
      ok: gun?.mods?.includes('mod_compensator_0')
        && screen.d.stash.some((i) => i.id === 'mod_extended_barrel_0'),
      mods: gun?.mods || [],
      hasOld: screen.d.stash.some((i) => i.id === 'mod_extended_barrel_0'),
    };
  });
  console.log('swapCheck', swapCheck);
  if (!swapCheck.ok) throw new Error(`stash mod swap failed: ${JSON.stringify(swapCheck)}`);

  // --- Stash: gem onto armor ---
  const gemAttach = await page.evaluate(() => {
    const screen = window.__scorma.getStashScreen();
    const armor = screen.d.stash.find((i) => i.uid === 'sarmor');
    const gem = screen.d.stash.find((i) => i.uid === 'sgem');
    screen.handleDragDrop({ uid: gem.uid, from: 'stash' }, { type: 'stash', ontoUid: armor.uid });
    const live = screen.d.stash.find((i) => i.uid === 'sarmor');
    return {
      ok: live?.sockets?.includes('gem_onyx_fine') && !screen.d.stash.find((i) => i.uid === 'sgem'),
      sockets: live?.sockets || [],
    };
  });
  console.log('gemAttach', gemAttach);
  if (!gemAttach.ok) throw new Error(`stash armor+gem failed: ${JSON.stringify(gemAttach)}`);
  await shot(page, '02-stash-armor-gem');

  // --- Incompatible fallback: scrap onto gun → reorder, no attach, no loss ---
  const fallback = await page.evaluate(() => {
    const screen = window.__scorma.getStashScreen();
    const beforeScrap = screen.d.stash.filter((i) => i.id === 'mat_scrap').reduce((n, i) => n + (i.qty || 1), 0);
    const beforeMods = [...(screen.d.stash.find((i) => i.uid === 'sgun')?.mods || [])];
    screen.handleDragDrop({ uid: 'sscrap', from: 'stash' }, { type: 'stash', ontoUid: 'sgun' });
    const afterScrap = screen.d.stash.filter((i) => i.id === 'mat_scrap').reduce((n, i) => n + (i.qty || 1), 0);
    const afterMods = [...(screen.d.stash.find((i) => i.uid === 'sgun')?.mods || [])];
    return {
      ok: beforeScrap === afterScrap && JSON.stringify(beforeMods) === JSON.stringify(afterMods),
      beforeScrap, afterScrap, beforeMods, afterMods,
    };
  });
  console.log('fallback', fallback);
  if (!fallback.ok) throw new Error(`incompatible fallback failed: ${JSON.stringify(fallback)}`);

  // --- Tooltip icons + side panel names ---
  const tipAndSide = await page.evaluate(() => {
    const screen = window.__scorma.getStashScreen();
    screen.sellPick = new Set();
    screen.selected = { uid: 'sgun', where: 'stash' };
    screen.render();
    const gunSlot = [...document.querySelectorAll('.stash-pane .grid .slot')].find(
      (s) => s.dataset.itemId === 'gun_scrap_smg' || s.getAttribute('data-test-uid') === 'sgun',
    ) || [...document.querySelectorAll('.stash-pane .grid .slot:not(.empty)')][0];
    // Re-tag
    const filtered = screen.sortedStash(screen.stashFilter);
    [...document.querySelectorAll('.stash-pane .grid .slot:not(.empty)')].forEach((el, i) => {
      if (filtered[i]) el.setAttribute('data-test-uid', filtered[i].uid);
    });
    const slot = document.querySelector('[data-test-uid="sgun"]');
    slot.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true, clientX: 100, clientY: 100 }));
    const tt = document.querySelector('.tt');
    const icons = tt ? [...tt.querySelectorAll('.tt-attach-icons img')].length : 0;
    const ttText = tt?.textContent || '';
    // Compensator name should NOT appear as attachment text in tooltip (icons only)
    const tipHasCompName = /Compensator/i.test(ttText) && !tt.querySelector('.tt-attach-icons');
    const side = document.querySelector('.stash-side .detail, .stash-side');
    const sideText = side?.textContent || '';
    const sideHasName = /Compensator/i.test(sideText);
    const noSocketsBlurb = /has no sockets/i.test(sideText);
    const durFull = /Durability full/i.test(sideText);
    return {
      ok: icons >= 1 && !tipHasCompName && sideHasName && !noSocketsBlurb && !durFull,
      icons, tipHasCompName, sideHasName, ttText: ttText.slice(0, 120), noSocketsBlurb, durFull,
    };
  });
  console.log('tipAndSide', tipAndSide);
  if (!tipAndSide.ok) throw new Error(`tooltip/side panel failed: ${JSON.stringify(tipAndSide)}`);
  await shot(page, '03-tooltip-side');

  // --- Ctrl+Click multi-select sell ---
  const multiSell = await page.evaluate(() => {
    const screen = window.__scorma.getStashScreen();
    screen.sellPick = new Set();
    screen.selected = null;
    screen.render();
    const filtered = screen.sortedStash(screen.stashFilter);
    [...document.querySelectorAll('.stash-pane .grid .slot:not(.empty)')].forEach((el, i) => {
      if (filtered[i]) el.setAttribute('data-test-uid', filtered[i].uid);
    });
    const band = document.querySelector('[data-test-uid="sband"]');
    const flare = document.querySelector('[data-test-uid="sflare"]');
    if (!band || !flare) return { ok: false, reason: 'missing sell targets' };
    // No Sell… toggle button
    const sellToggle = [...document.querySelectorAll('.stash-pane button')]
      .some((b) => /^(Sell…|Done selling)$/i.test((b.textContent || '').trim()));
    band.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true }));
    flare.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true }));
    const picked = screen.sellPick.size;
    const highlighted = document.querySelectorAll('.stash-pane .slot.sell-picked').length;
    const panel = document.querySelector('.multi-select-panel, .stash-side .detail');
    const panelText = panel?.textContent || '';
    const hasSellBtn = [...(panel?.querySelectorAll('button') || [])]
      .some((b) => /Sell Selected/i.test(b.textContent || ''));
    const hasClear = [...(panel?.querySelectorAll('button') || [])]
      .some((b) => /^Clear$/i.test((b.textContent || '').trim()));
    const creditsBefore = screen.d.credits;
    // Confirm sell via API (skip modal confirm by calling sellStacks)
    const uids = [...screen.sellPick];
    screen.sellStacks(uids);
    return {
      ok: !sellToggle && picked >= 2 && highlighted >= 2 && hasSellBtn && hasClear
        && screen.d.credits > creditsBefore
        && !screen.d.stash.find((i) => i.uid === 'sband')
        && !screen.d.stash.find((i) => i.uid === 'sflare'),
      sellToggle, picked, highlighted, hasSellBtn, hasClear,
      creditsBefore, creditsAfter: screen.d.credits, panelText: panelText.slice(0, 160),
    };
  });
  console.log('multiSell', multiSell);
  if (!multiSell.ok) throw new Error(`multi-select sell failed: ${JSON.stringify(multiSell)}`);
  await shot(page, '04-multi-sell');

  // --- Armor Ready warning (broken equipped piece) ---
  const armorWarn = await page.evaluate(() => {
    const screen = window.__scorma.getStashScreen();
    screen.tab = 'lobby';
    screen.preRaid = false;
    // Equip broken helmet into loadout
    const helm = { uid: 'warnhelm', id: 'armor_scrap_helmet', qty: 1, durability: 0 };
    screen.inv.eq.helmet = helm;
    screen.render();
    const warn = document.querySelector('.armor-ready-warn');
    const text = warn?.textContent || '';
    // Clear for clean raid
    screen.inv.eq.helmet = null;
    const full = { uid: 'fullhelm', id: 'armor_scrap_helmet', qty: 1, durability: 40 };
    screen.inv.eq.helmet = full;
    screen.render();
    const warn2 = document.querySelector('.armor-ready-warn');
    screen.inv.eq.helmet = null;
    return {
      ok: !!warn && /Broken/i.test(text) && !warn2,
      text, cleared: !warn2,
    };
  });
  console.log('armorWarn', armorWarn);
  if (!armorWarn.ok) throw new Error(`armor ready warning failed: ${JSON.stringify(armorWarn)}`);
  await shot(page, '05-armor-warn');

  // --- Raid: drag mod onto gun ---
  const started = await page.evaluate(() => {
    const app = window.__scorma?.app;
    if (!app?.soloRaid) return false;
    app.soloRaid('training', { trainingMonsters: false });
    return true;
  });
  if (!started) throw new Error('soloRaid unavailable');
  if (!(await waitRaid(page))) throw new Error('failed to enter training raid');
  await page.waitForTimeout(500);

  const raidAttach = await page.evaluate(() => {
    const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
    const me = raid?.me;
    if (!raid || !me) return { ok: false, reason: 'no raid' };
    me.inv.eq.weapon1 = {
      uid: 'rw1', id: 'gun_scrap_smg', qty: 1, mods: [null, null, null, null], mag: 16,
    };
    me.inv.ensureBagSlots();
    me.inv.bag = me.inv.bag.map(() => null);
    me.inv.bag[0] = { uid: 'rmod', id: 'mod_extended_barrel_0', qty: 1 };
    me.activeSlot = 'weapon1';
    me.onEquipChanged?.();
    if (!raid.raidInv.open) raid.raidInv.show();
    else raid.raidInv.render();
    raid.raidInv.handleDragDrop(
      { uid: 'rmod', from: 'bag', index: 0 },
      { type: 'equip', slot: 'weapon1' },
    );
    const gun = me.inv.eq.weapon1;
    return {
      ok: gun?.mods?.includes('mod_extended_barrel_0') && !me.inv.find('rmod'),
      mods: gun?.mods || [],
    };
  });
  console.log('raidAttach', raidAttach);
  if (!raidAttach.ok) throw new Error(`raid gun+mod attach failed: ${JSON.stringify(raidAttach)}`);
  await shot(page, '05-raid-attach');

  // Gem mid-raid must NOT socket
  const raidGemBlocked = await page.evaluate(() => {
    const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
    const me = raid?.me;
    me.inv.eq.vest = {
      uid: 'rvest', id: 'armor_ravager_vest', qty: 1, durability: 90, sockets: [null],
    };
    me.inv.bag[1] = { uid: 'rgem', id: 'gem_onyx_fine', qty: 1 };
    raid.raidInv.render();
    raid.raidInv.handleDragDrop(
      { uid: 'rgem', from: 'bag', index: 1 },
      { type: 'equip', slot: 'vest' },
    );
    const vest = me.inv.eq.vest;
    // Either fell back to equip-swap (gem in vest slot wrongly would fail slotAccepts)
    // or stayed as armor with empty socket — gem must not be socketed
    const socketed = vest?.id === 'armor_ravager_vest' && vest.sockets?.includes('gem_onyx_fine');
    return { ok: !socketed, sockets: vest?.sockets || null, vestId: vest?.id };
  });
  console.log('raidGemBlocked', raidGemBlocked);
  if (!raidGemBlocked.ok) throw new Error(`raid gem socketed illegally: ${JSON.stringify(raidGemBlocked)}`);

  // Field Craft starts closed; toggle opens left panel
  const craftToggle = await page.evaluate(() => {
    const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
    const inv = raid?.raidInv;
    if (!inv?.open) inv?.show();
    inv.craftOpen = false;
    inv.render();
    const closed = !document.querySelector('.raid-inv .inv-craft')
      && !document.querySelector('.raid-inv')?.classList.contains('craft-open');
    const toggle = [...document.querySelectorAll('.raid-inv-title button')]
      .find((b) => /Field Craft/i.test(b.textContent || ''));
    toggle?.click();
    const craft = document.querySelector('.raid-inv .inv-craft');
    const main = document.querySelector('.raid-inv .inv-main');
    const cr = craft?.getBoundingClientRect();
    const mr = main?.getBoundingClientRect();
    return {
      ok: closed && !!craft && !!cr && !!mr && cr.right <= mr.left + 2,
      closed, hasCraft: !!craft, leftOfInv: !!(cr && mr && cr.right <= mr.left + 2),
    };
  });
  console.log('craftToggle', craftToggle);
  if (!craftToggle.ok) throw new Error(`field craft toggle failed: ${JSON.stringify(craftToggle)}`);

  // Drag outside panel → drop to ground
  const outsideDrop = await page.evaluate(() => {
    const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
    const me = raid?.me;
    const invUi = raid?.raidInv;
    me.inv.ensureBagSlots();
    me.inv.bag[2] = { uid: 'rdrop', id: 'c_flare', qty: 1 };
    let dropped = null;
    const prevDrop = invUi.cb.drop;
    invUi.cb.drop = (item, qty) => { dropped = { id: item?.id, qty }; prevDrop?.(item, qty); };
    invUi.render();
    invUi.handleDragDrop({ uid: 'rdrop', from: 'bag', index: 2 }, { type: 'drop' });
    invUi.cb.drop = prevDrop;
    return {
      ok: dropped?.id === 'c_flare' && !me.inv.find('rdrop'),
      dropped,
    };
  });
  console.log('outsideDrop', outsideDrop);
  if (!outsideDrop.ok) throw new Error(`outside drop failed: ${JSON.stringify(outsideDrop)}`);
  await shot(page, '06-outside-drop');

  if (pageErrors.length) throw new Error(`page errors:\n${pageErrors.join('\n')}`);
  if (consoleErrors.length) throw new Error(`console errors:\n${consoleErrors.join('\n')}`);

  console.log('test-drag-attach-runtime ok');
  await browser.close();
  if (preview) {
    try { preview.kill('SIGTERM'); } catch (_) { /* ignore */ }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
