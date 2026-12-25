import './stub-location.mjs';
import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

const OUT = '/opt/cursor/artifacts';
fs.mkdirSync(OUT, { recursive: true });
const base = process.env.SCORMA_URL || 'http://127.0.0.1:5173/scorma-crawler/';

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await page.goto(base, { waitUntil: 'networkidle' });

await page.evaluate(() => {
  const stash = [
    { id: 'gun_scrap_smg', qty: 1 },
    { id: 'ammo_light', qty: 40 },
    { id: 'melee_crowbar', qty: 1 },
    { id: 'c_bandage', qty: 2 },
    { id: 'c_flare', qty: 1 },
    { id: 'mat_scrap', qty: 5 },
  ].map((x, i) => ({ uid: `s${i}`, ...x }));
  localStorage.setItem('scorma.save.v1', JSON.stringify({
    version: 1, name: 'Anthony', credits: 5000, xp: 40, level: 5,
    attrPoints: 6, attrNodes: ['core'], skillTreeVer: 2, stashOrder: 'auto',
    stash,
    loadout: {
      primary: { uid: 'eq0', id: 'gun_scrap_smg', qty: 1 },
      secondary: null,
      melee: { uid: 'eq1', id: 'melee_crowbar', qty: 1 },
      kit: { uid: 'eq2', id: 'kit_basic', qty: 1 },
      shield: null, tool1: null, tool2: null, safe: null,
      bag: [
        { uid: 'b0', id: 'ammo_light', qty: 20 },
        { uid: 'b1', id: 'c_bandage', qty: 1 },
        null,
        { uid: 'b2', id: 'c_flare', qty: 1 },
      ],
    },
    freeKit: false, lore: ['f01'],
    stats: { raids: 2, extractions: 1, deaths: 1, kills: 10, bossKills: 0, creditsEarned: 500 },
    settings: { sound: false, shake: true }, traderDay: -1, traderStock: null,
  }));
});
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(400);
await page.getByRole('button', { name: 'Start' }).click();
await page.waitForTimeout(500);

// Skill tree default zoom (readable labels)
await page.locator('.top-nav-tab, .side-tab', { hasText: 'Skills' }).click();
await page.waitForTimeout(500);
await page.screenshot({ path: path.join(OUT, 'smoke_skill_tree_default_zoom.png') });

// Stash with Auto/Custom + drag rearrange
await page.locator('.side-tab', { hasText: 'Stash' }).click();
await page.waitForTimeout(400);
await page.screenshot({ path: path.join(OUT, 'smoke_stash_order.png') });

// Deploy into training for HUD hint vs weapons
await page.locator('.side-tab', { hasText: 'Deploy' }).click();
await page.waitForTimeout(300);
await page.getByRole('button', { name: 'Single Player' }).click();
await page.waitForTimeout(300);
await page.locator('.biome', { hasText: 'Training Ground' }).click();
await page.waitForTimeout(150);
await page.getByRole('button', { name: 'Deploy', exact: true }).click();
await page.waitForTimeout(2500);
await page.screenshot({ path: path.join(OUT, 'smoke_hud_hint_weapons.png') });

console.log('smoke-fix shots ok');
await browser.close();
