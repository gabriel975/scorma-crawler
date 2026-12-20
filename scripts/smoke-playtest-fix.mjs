import './stub-location.mjs';
import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

const OUT = '/opt/cursor/artifacts';
fs.mkdirSync(OUT, { recursive: true });
const base = process.env.SCORMA_URL || 'http://127.0.0.1:5173/scorma-crawler/';

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));

await page.goto(base, { waitUntil: 'networkidle' });
await page.evaluate(() => {
  localStorage.setItem('scorma.save.v1', JSON.stringify({
    version: 2,
    name: 'Anthony',
    credits: 5000,
    xp: 50,
    level: 4,
    attrPoints: 2,
    attrNodes: ['core', 'agility_1'],
    stash: [{ uid: 'b1', id: 'c_bandage', qty: 3 }, { uid: 't1', id: 'tool_torch', qty: 1 }],
    loadout: {
      weapon1: { uid: 'w1', id: 'gun_scrap_smg', qty: 1 },
      weapon2: null, weapon3: null,
      kit: { uid: 'k1', id: 'kit_basic', qty: 1 },
      shield: null,
      quick1: { uid: 'q1', id: 'c_bandage', qty: 2 },
      quick2: null, quick3: null, quick4: null, quick5: null, quick6: null, quick7: null,
      safe1: null, safe2: null,
      bag: [{ uid: 'a1', id: 'ammo_light', qty: 40 }],
    },
    freeKit: false,
    lore: [],
    stats: { raids: 0, extractions: 0, deaths: 0, kills: 0, bossKills: 0, creditsEarned: 0 },
    settings: { sound: true, shake: true },
  }));
});
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(400);
await page.getByRole('button', { name: 'Start' }).click();
await page.waitForTimeout(500);

// Skill tree: no canvas text; reset on skill panel; detail panel on select
await page.locator('.top-nav-tab, .side-tab', { hasText: 'Skills' }).click();
await page.waitForTimeout(400);
const treeLabel = await page.evaluate(() => {
  const texts = Array.from(document.querySelectorAll('.tree-svg text')).map((t) => t.textContent.trim()).filter(Boolean);
  const nodes = document.querySelectorAll('.tree-svg .node');
  return {
    canvasTextCount: texts.length,
    nodeCount: nodes.length,
    resetBtn: !!Array.from(document.querySelectorAll('button')).find((b) => /Reset skill tree/i.test(b.textContent || '')),
  };
});
await page.screenshot({ path: path.join(OUT, 'fix_skill_tree_no_labels.png') });
console.log('skill tree', treeLabel);
if (treeLabel.canvasTextCount !== 0) throw new Error(`skill tree canvas still has text: ${treeLabel.canvasTextCount}`);
if (treeLabel.nodeCount < 5) throw new Error('expected skill tree nodes');
if (!treeLabel.resetBtn) throw new Error('missing Reset skill tree button');
// Select a node → detail panel shows name (canvas stays text-free)
await page.evaluate(() => {
  const n = document.querySelector('.tree-svg .node[data-node="agility_1"]');
  if (!n) throw new Error('missing agility_1');
  const svg = document.querySelector('.tree-svg');
  const c = n.querySelector('circle');
  const cx = Number(c.getAttribute('cx'));
  const cy = Number(c.getAttribute('cy'));
  const ctm = c.getScreenCTM();
  if (!ctm) throw new Error('no screen CTM');
  const pt = new DOMPoint(cx, cy).matrixTransform(ctm);
  svg.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: pt.x, clientY: pt.y, button: 0, pointerId: 1 }));
  svg.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: pt.x, clientY: pt.y, button: 0, pointerId: 1 }));
});
await page.waitForTimeout(200);
const detailOk = await page.evaluate(() => {
  const side = document.querySelector('.stash-side');
  const name = side?.querySelector('.detail .name')?.textContent || '';
  const canvasTexts = Array.from(document.querySelectorAll('.tree-svg text')).filter((t) => t.textContent.trim());
  return { name, canvasTexts: canvasTexts.length };
});
if (!detailOk.name) throw new Error('expected detail panel name after select');
if (detailOk.canvasTexts !== 0) throw new Error('canvas gained text after select');

// Trader: no skill reset section
await page.locator('.side-tab', { hasText: 'Trader' }).click();
await page.waitForTimeout(300);
const traderReset = await page.evaluate(() => Array.from(document.querySelectorAll('h3')).some((h) => /Skill reset/i.test(h.textContent || '')));
if (traderReset) throw new Error('Trader still has Skill reset');

// Host room: Esc must not leave; roster includes host
await page.locator('.side-tab', { hasText: 'Deploy' }).click();
await page.waitForTimeout(200);
await page.getByRole('button', { name: 'Multiplayer' }).click();
await page.waitForTimeout(200);
await page.getByRole('button', { name: 'Host room' }).click();
await page.waitForSelector('.party-code-val', { timeout: 30000 });
await page.waitForTimeout(400);

const party = await page.evaluate(() => {
  const peers = Array.from(document.querySelectorAll('.party-peer:not(.empty)')).map((el) => el.textContent.trim());
  const labels = Array.from(document.querySelectorAll('button')).map((b) => (b.textContent || '').trim());
  return {
    peers,
    hasTopClose: labels.some((t) => t === 'Close'),
    hasCloseRoom: labels.some((t) => /Close room/i.test(t)),
    closeInPartyCode: !!document.querySelector('.party-code button.danger, .party-code .btn.danger'),
  };
});
console.log('party', party);
if (!party.peers.some((p) => /Anthony/i.test(p))) throw new Error('host missing from party roster');
if (!party.hasTopClose) throw new Error('missing top-bar Close control');
if (party.hasCloseRoom) throw new Error('duplicate Close room button still present');

await page.keyboard.press('Escape');
await page.waitForTimeout(400);
const stillParty = await page.evaluate(() => !!document.querySelector('.party-code-val'));
if (!stillParty) throw new Error('Esc closed the party room');
const settingsOpen = await page.evaluate(() => Array.from(document.querySelectorAll('h2,h1,.panel')).some((el) => /Settings|Controls/i.test(el.textContent || '')));
console.log('after esc', { stillParty, settingsOpen });

await page.screenshot({ path: path.join(OUT, 'fix_party_topbar_host.png') });
await page.locator('.topbar').screenshot({ path: path.join(OUT, 'fix_party_topbar_bar.png') });

// Close settings if open, then deploy training to check HUD quick bar
if (settingsOpen) {
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
}

await page.locator('.biome', { hasText: 'Training Ground' }).click();
await page.waitForTimeout(200);
await page.getByRole('button', { name: 'Deploy', exact: true }).click();
await page.waitForTimeout(2500);

const hud = await page.evaluate(() => {
  const br = document.querySelector('.hud-br');
  const tools = document.querySelector('.hud-tools');
  const quick = document.querySelector('.hud-quick');
  const box = br?.getBoundingClientRect();
  const qbox = quick?.getBoundingClientRect();
  return {
    hasTools: !!tools,
    hasQuick: !!quick,
    brRight: box ? box.right : null,
    brBottom: box ? box.bottom : null,
    qRight: qbox ? qbox.right : null,
    qWidth: qbox ? qbox.width : null,
    vw: window.innerWidth,
    vh: window.innerHeight,
  };
});
console.log('hud', hud);
await page.screenshot({ path: path.join(OUT, 'fix_hud_quick_use.png') });
if (!hud.hasTools || !hud.hasQuick) throw new Error('HUD quick tools missing');
if (hud.qRight > hud.vw - 4) throw new Error('quick bar past right edge');
if (hud.brBottom > hud.vh - 2) throw new Error('HUD past bottom edge');

if (errors.length) {
  console.error(errors.slice(0, 5));
  process.exit(1);
}
console.log('smoke-playtest-fix ok');
await browser.close();
