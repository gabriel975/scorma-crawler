import './stub-location.mjs';
import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

const OUT = '/opt/cursor/artifacts';
fs.mkdirSync(OUT, { recursive: true });
const base = process.env.SCORMA_URL || 'http://127.0.0.1:5173/scorma-crawler/?debug=1';

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text());
});

await page.goto(base, { waitUntil: 'networkidle' });
await page.evaluate(() => {
  localStorage.setItem('scorma.save.v1', JSON.stringify({
    version: 2,
    name: 'Tester',
    credits: 5000,
    xp: 0,
    level: 1,
    attrPoints: 0,
    attrNodes: ['core'],
    stash: [],
    loadout: {
      weapon1: { uid: 'w1', id: 'gun_scrap_smg', qty: 1 },
      weapon2: null, weapon3: null,
      kit: { uid: 'k1', id: 'kit_basic', qty: 1 },
      shield: null,
      quick1: null, quick2: null, quick3: null, quick4: null, quick5: null, quick6: null, quick7: null,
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
await page.waitForTimeout(300);
await page.getByRole('button', { name: 'Start' }).click();
await page.waitForTimeout(400);
await page.locator('.side-tab', { hasText: 'Deploy' }).click();
await page.getByRole('button', { name: 'Single Player' }).click();
await page.waitForTimeout(300);
await page.locator('.biome', { hasText: 'Collapsing Mines' }).click();
await page.waitForTimeout(200);
await page.getByRole('button', { name: 'Deploy', exact: true }).click();
await page.waitForTimeout(4000);

const result = await page.evaluate(() => {
  const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
  if (!raid?.me || !raid.quest) return { ok: false, reason: 'no raid/quest' };
  const q = raid.quest;
  const sw = (q.switches || []).find((s) => !s.on);
  if (!sw) return { ok: false, reason: 'no off switch', questId: q.id };
  const TILE = 16;
  const wx = sw.x * TILE + 8;
  const wy = sw.y * TILE + 8;
  // Teleport onto the switch — previously threw ReferenceError: E is not defined every frame.
  raid.me.x = wx;
  raid.me.y = wy;
  if (raid.me.sprite?.body) {
    raid.me.sprite.body.reset(wx, wy);
  }
  const near = (x, y, r) => Math.hypot(x - raid.me.x, y - raid.me.y) < r;
  let prompt = null;
  let threw = null;
  try {
    prompt = raid.questPrompt(near);
  } catch (e) {
    threw = String(e);
  }
  // Drive one interaction tick
  try {
    raid.handleInteraction(0.016, {
      interact: false,
      interactJust: false,
    });
  } catch (e) {
    threw = threw || String(e);
  }
  const hudPrompt = document.querySelector('.prompt, .hud-prompt, #prompt')?.textContent
    || Array.from(document.querySelectorAll('.hud *')).map((el) => el.textContent).find((t) => /power switch|engage/i.test(t || ''))
    || null;
  return {
    ok: !threw,
    threw,
    questId: q.id,
    switch: { x: sw.x, y: sw.y },
    prompt: prompt?.prompt || null,
    hasAction: typeof prompt?.action === 'function',
    hudPrompt,
  };
});

console.log(JSON.stringify(result, null, 2));
await page.screenshot({ path: path.join(OUT, 'power_switch_near.png') });

if (!result.ok) throw new Error(result.threw || result.reason || 'questPrompt failed');
if (result.questId !== 'mines_ore') throw new Error(`expected mines_ore quest, got ${result.questId}`);
if (!/power switch/i.test(result.prompt || '')) throw new Error(`bad prompt: ${result.prompt}`);
if (!result.hasAction) throw new Error('missing switch action');

const refErrors = errors.filter((e) => /E is not defined|ReferenceError/i.test(e));
if (refErrors.length) {
  console.error(refErrors.slice(0, 5));
  throw new Error('ReferenceError still firing near power switch');
}

console.log('smoke-power-switch ok');
await browser.close();
