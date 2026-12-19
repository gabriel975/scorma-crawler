import './stub-location.mjs';
import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { makeItem } from '../src/data/items.js';

const OUT = '/opt/cursor/artifacts';
fs.mkdirSync(OUT, { recursive: true });
const base = process.env.SCORMA_URL || 'http://127.0.0.1:5174/scorma-crawler/';

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await page.goto(base, { waitUntil: 'networkidle' });

await page.evaluate(() => {
  const stash = [
    { id: 'gun_scrap_smg', qty: 1 },
    { id: 'ammo_light', qty: 40 },
    { id: 'mat_scrap', qty: 8 },
    { id: 'kit_shadow_0', qty: 1 },
    { id: 'c_bandage', qty: 3 },
    { id: 'c_frag', qty: 1 },
    { id: 'tool_lockpick', qty: 1 },
    { id: 'shield_core_0', qty: 1 },
    { id: 'melee_crowbar', qty: 1 },
  ].map((x, i) => ({ uid: `shot${i}`, ...x }));
  const d = {
    version: 1,
    name: 'Anthony',
    credits: 5000,
    xp: 100,
    level: 3,
    attrPoints: 1,
    attrNodes: ['core'],
    stash,
    loadout: { primary: null, secondary: null, melee: null, kit: null, shield: null, tool1: null, tool2: null, safe: null, bag: [] },
    freeKit: false,
    codex: {},
    lore: [],
    stats: { raids: 4, extractions: 2, deaths: 2, kills: 20, bossKills: 0, creditsEarned: 900 },
    settings: { sound: true, shake: true },
    traderDay: -1,
    traderStock: null,
  };
  localStorage.setItem('scorma.save.v1', JSON.stringify(d));
});
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(500);
await page.getByRole('button', { name: 'Start' }).click();
await page.waitForTimeout(600);

await page.screenshot({ path: path.join(OUT, 'round2_stash_filters.png') });

await page.locator('.side-tab', { hasText: 'Trader' }).click();
await page.waitForTimeout(500);
await page.screenshot({ path: path.join(OUT, 'round2_trader.png') });
// scroll trader for throwables/smoke
await page.locator('h3', { hasText: 'Throwables' }).evaluate((el) => el.scrollIntoView({ block: 'start' }));
await page.waitForTimeout(200);
await page.screenshot({ path: path.join(OUT, 'round2_trader_throwables.png') });

await page.locator('.side-tab', { hasText: 'Crafting' }).click();
await page.waitForTimeout(500);
await page.screenshot({ path: path.join(OUT, 'round2_crafting.png') });
await page.locator('h3', { hasText: 'Shields' }).evaluate((el) => el.scrollIntoView({ block: 'start' }));
await page.waitForTimeout(200);
await page.screenshot({ path: path.join(OUT, 'round2_crafting_gear_split.png') });

console.log('shots ok');
await browser.close();
void makeItem;
