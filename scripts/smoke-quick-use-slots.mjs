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
      kit: { uid: 'k1', id: 'kit_scout_0', qty: 1 },
      shield: null,
      // Only bandage in quick1; frag + antidote only in bag/safe — must NOT appear on wheel/HUD keys
      quick1: { uid: 'q1', id: 'c_bandage', qty: 2 },
      quick2: null, quick3: null, quick4: null, quick5: null, quick6: null, quick7: null,
      safe1: { uid: 'sf1', id: 'c_frag', qty: 1 },
      safe2: null,
      bag: [
        { uid: 'b1', id: 'c_antidote', qty: 2 },
        { uid: 'b2', id: 'c_frag', qty: 2 },
        { uid: 'a1', id: 'ammo_light', qty: 40 },
      ],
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
await page.waitForTimeout(200);
await page.getByRole('button', { name: 'Single Player' }).click();
await page.waitForTimeout(300);
await page.locator('.biome', { hasText: 'Training Ground' }).click();
await page.waitForTimeout(200);
await page.getByRole('button', { name: 'Deploy', exact: true }).click();
await page.waitForTimeout(2500);

const state = await page.evaluate(() => {
  const raid = window.__scorma?.game?.scene?.getScene?.('Raid');
  const hudSlots = Array.from(document.querySelectorAll('.quick-slot')).map((el) => ({
    hasImg: !!el.querySelector('img'),
    text: el.textContent.trim(),
  }));
  let wheelItems = null;
  let wheelEmptyDots = 0;
  let wheelImgs = 0;
  if (raid?.wheel && raid?.me?.inv) {
    const items = raid.me.inv.consumables();
    wheelItems = items.map((it) => (it ? it.id : null));
    raid.wheel.show(items);
    wheelEmptyDots = document.querySelectorAll('.wheel .wi.empty').length;
    wheelImgs = document.querySelectorAll('.wheel .wi img').length;
    raid.wheel.hide();
  }
  return {
    hudSlots,
    wheelItems,
    wheelEmptyDots,
    wheelImgs,
    hasRaid: !!raid?.me,
  };
});
console.log(JSON.stringify(state, null, 2));
await page.screenshot({ path: path.join(OUT, 'quick_use_hud_slots_only.png') });

if (!state.hasRaid) throw new Error('raid scene not found');
if (!state.wheelItems) throw new Error('no wheel items');
if (!state.wheelItems.includes('c_bandage')) throw new Error('equipped bandage missing from wheel');
if (state.wheelItems.includes('c_frag')) throw new Error('safe/bag frag appeared on wheel');
if (state.wheelItems.includes('c_antidote')) throw new Error('bag antidote appeared on wheel');
if (!state.wheelItems.includes(null)) throw new Error('expected empty quick slots on wheel');
if (state.wheelImgs !== 1) throw new Error(`expected 1 wheel icon, got ${state.wheelImgs}`);
if (state.wheelEmptyDots < 1) throw new Error('expected empty markers on wheel');
const filledHud = state.hudSlots.filter((s) => s.hasImg);
if (filledHud.length !== 1) throw new Error(`expected 1 filled HUD quick slot, got ${filledHud.length}`);
if (state.hudSlots.length < 2) throw new Error('expected empty HUD quick slots visible');

if (errors.length) {
  console.error(errors.slice(0, 5));
  throw new Error('page errors');
}
console.log('smoke-quick-use-slots ok');
await browser.close();
