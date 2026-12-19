import './stub-location.mjs';
import { chromium } from 'playwright';

const base = process.env.SCORMA_URL || 'http://127.0.0.1:5173/scorma-crawler/';
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });

await page.goto(base, { waitUntil: 'networkidle' });
await page.evaluate(() => {
  localStorage.setItem('scorma.save.v1', JSON.stringify({
    version: 1,
    name: 'Tester',
    credits: 1000,
    xp: 0,
    level: 1,
    attrPoints: 0,
    attrNodes: ['core'],
    stash: [{ uid: 's1', id: 'melee_crowbar', qty: 1 }, { uid: 's2', id: 'c_bandage', qty: 2 }],
    loadout: {
      primary: { uid: 'p1', id: 'gun_scrap_smg', qty: 1 },
      secondary: null,
      melee: { uid: 'm1', id: 'melee_pickaxe', qty: 1 },
      kit: { uid: 'k1', id: 'kit_basic', qty: 1 },
      shield: null,
      tool1: { uid: 't1', id: 'tool_torch', qty: 1 },
      tool2: null,
      safe: null,
      bag: [{ uid: 'b1', id: 'ammo_light', qty: 20 }],
    },
    freeKit: false,
    lore: [],
    stats: { raids: 0, extractions: 0, deaths: 0, kills: 0, bossKills: 0, creditsEarned: 0 },
    settings: { sound: true, shake: true },
  }));
});
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(500);
await page.getByRole('button', { name: 'Start' }).click();
await page.waitForTimeout(800);

const state = await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem('scorma.save.v1'));
  return {
    version: raw.version,
    weapon1: raw.loadout?.weapon1?.id,
    weapon2: raw.loadout?.weapon2?.id,
    hasPrimary: 'primary' in (raw.loadout || {}),
    quick1: raw.loadout?.quick1?.id,
    kit: raw.loadout?.kit?.id,
    crowbarInStash: (raw.stash || []).some((i) => i.id === 'melee_crowbar'),
    pickaxeInStash: (raw.stash || []).some((i) => i.id === 'melee_pickaxe'),
    hasLoadoutSections: !!document.querySelector('.loadout-sections'),
    hasCrowbarLabel: Array.from(document.querySelectorAll('.slot .label')).some((el) => /Crowbar/i.test(el.textContent || '')),
    hasQuickLabel: Array.from(document.querySelectorAll('.loadout-label')).some((el) => /Quick Use/i.test(el.textContent || '')),
  };
});
console.log(JSON.stringify(state, null, 2));
if (errors.length) {
  console.error('PAGE ERRORS', errors.slice(0, 10));
  process.exit(1);
}
if (state.version !== 2) throw new Error('expected save version 2');
if (state.weapon1 !== 'gun_scrap_smg') throw new Error('weapon1 migrate failed');
if (state.crowbarInStash) throw new Error('crowbar should be stripped from stash');
if (!state.hasLoadoutSections || !state.hasQuickLabel) throw new Error('loadout UI missing');
if (state.hasCrowbarLabel) throw new Error('crowbar must not appear on stash/loadout (HUD only)');
console.log('smoke-loadout ok');
await browser.close();
