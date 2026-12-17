import './stub-location.mjs';
import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

const OUT = '/opt/cursor/artifacts';
fs.mkdirSync(OUT, { recursive: true });
const base = process.env.SCORMA_URL || 'http://127.0.0.1:5173/scorma-crawler/';

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });

async function seedAndStart() {
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.evaluate(() => {
    const stash = [
      { id: 'gun_pistol_0', qty: 1 },
      { id: 'gun_shotgun_0', qty: 1 },
      { id: 'melee_crowbar', qty: 1 },
      { id: 'kit_basic', qty: 1 },
      { id: 'ammo_light', qty: 80 },
      { id: 'c_bandage', qty: 3 },
      { id: 'mat_scrap', qty: 12 },
      { id: 'mat_powder', qty: 8 },
      { id: 'mat_cloth', qty: 8 },
      { id: 'mat_bone', qty: 6 },
    ].map((x, i) => ({ uid: `shot${i}`, ...x }));
    localStorage.setItem('scorma.save.v1', JSON.stringify({
      version: 1, name: 'Anthony', credits: 5000, xp: 100, level: 3, attrPoints: 0,
      attrNodes: ['core'], stash,
      loadout: {
        primary: { uid: 'eq0', id: 'gun_pistol_0', qty: 1 },
        secondary: { uid: 'eq1', id: 'gun_shotgun_0', qty: 1 },
        melee: { uid: 'eq2', id: 'melee_crowbar', qty: 1 },
        kit: { uid: 'eq3', id: 'kit_basic', qty: 1 },
        shield: null, tool1: null, tool2: null, safe: null,
        bag: [{ uid: 'eq4', id: 'ammo_light', qty: 40 }, { uid: 'eq5', id: 'c_bandage', qty: 2 }],
      },
      freeKit: false, codex: {}, lore: [],
      stats: { raids: 1, extractions: 0, deaths: 0, kills: 0, bossKills: 0, creditsEarned: 0 },
      settings: { sound: true, shake: true }, traderDay: -1, traderStock: null,
    }));
  });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: 'Start' }).click();
  await page.waitForTimeout(500);
}

await seedAndStart();

// Crafting
await page.locator('.side-tab', { hasText: 'Crafting' }).click();
await page.waitForTimeout(400);
await page.screenshot({ path: path.join(OUT, 'round4_crafting.png') });
await page.locator('h3', { hasText: 'Throwables' }).evaluate((el) => el.scrollIntoView({ block: 'start' }));
await page.waitForTimeout(200);
await page.screenshot({ path: path.join(OUT, 'round4_crafting_throwables.png') });
await page.locator('h3', { hasText: 'Other' }).evaluate((el) => el.scrollIntoView({ block: 'start' }));
await page.waitForTimeout(200);
await page.screenshot({ path: path.join(OUT, 'round4_crafting_other.png') });

async function shootMap(biomeName, shot, hud = false) {
  await seedAndStart();
  await page.locator('.side-tab', { hasText: 'Deploy' }).click();
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: 'Single Player' }).click();
  await page.waitForTimeout(300);
  await page.locator('.biome', { hasText: biomeName }).click();
  await page.waitForTimeout(150);
  await page.getByRole('button', { name: 'Deploy', exact: true }).click();
  await page.waitForTimeout(2500);
  await page.keyboard.press('M');
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT, shot) });
  await page.keyboard.press('M');
  await page.waitForTimeout(200);
  if (hud) await page.screenshot({ path: path.join(OUT, 'round4_hud_timer_weapons.png') });
}

await shootMap('Collapsing Mines', 'round4_map_mines.png', true);
await shootMap('Overgrown Roots', 'round4_map_roots.png');
await shootMap('Ancient Tombs', 'round4_map_tombs.png');

console.log('round4 shots ok');
await browser.close();
