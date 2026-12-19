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
    { id: 'ammo_light', qty: 80 },
    { id: 'melee_crowbar', qty: 1 },
    { id: 'kit_basic', qty: 1 },
    { id: 'c_bandage', qty: 3 },
  ].map((x, i) => ({ uid: `shot${i}`, ...x }));
  const d = {
    version: 1,
    name: 'Anthony',
    credits: 5000,
    xp: 100,
    level: 3,
    attrPoints: 0,
    attrNodes: ['core'],
    stash,
    loadout: {
      primary: { uid: 'eq0', id: 'gun_scrap_smg', qty: 1 },
      secondary: null,
      melee: { uid: 'eq1', id: 'melee_crowbar', qty: 1 },
      kit: { uid: 'eq2', id: 'kit_basic', qty: 1 },
      shield: null, tool1: null, tool2: null, safe: null,
      bag: [{ uid: 'eq3', id: 'ammo_light', qty: 40 }, { uid: 'eq4', id: 'c_bandage', qty: 2 }],
    },
    freeKit: false,
    codex: {},
    lore: [],
    stats: { raids: 1, extractions: 0, deaths: 0, kills: 0, bossKills: 0, creditsEarned: 0 },
    settings: { sound: true, shake: true },
    traderDay: -1,
    traderStock: null,
  };
  localStorage.setItem('scorma.save.v1', JSON.stringify(d));
});
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(400);
await page.getByRole('button', { name: 'Start' }).click();
await page.waitForTimeout(500);

// Esc overlay fix: open Settings, Esc once, should stay in stash
await page.getByRole('button', { name: 'Settings' }).click();
await page.waitForTimeout(300);
await page.screenshot({ path: path.join(OUT, 'round3_settings_open.png') });
await page.keyboard.press('Escape');
await page.waitForTimeout(300);
const stillInStash = await page.locator('.stash').count();
const onTitle = await page.locator('.menu').count();
if (!stillInStash || onTitle) throw new Error(`Esc closed Settings AND left stash (stash=${stillInStash} menu=${onTitle})`);
await page.screenshot({ path: path.join(OUT, 'round3_esc_settings_closed.png') });

await page.locator('.side-tab', { hasText: 'Deploy' }).click();
await page.waitForTimeout(400);
await page.screenshot({ path: path.join(OUT, 'round3_deploy_hub.png') });

await page.getByRole('button', { name: 'Single Player' }).click();
await page.waitForTimeout(400);
await page.screenshot({ path: path.join(OUT, 'round3_deploy_solo.png') });

await page.keyboard.press('Escape');
await page.waitForTimeout(300);
await page.getByRole('button', { name: 'Multiplayer' }).click();
await page.waitForTimeout(400);
await page.screenshot({ path: path.join(OUT, 'round3_deploy_multi.png') });

await page.keyboard.press('Escape');
await page.waitForTimeout(200);
await page.getByRole('button', { name: 'Single Player' }).click();
await page.waitForTimeout(300);
await page.locator('.biome', { hasText: 'Training Ground' }).click();
await page.waitForTimeout(200);
await page.screenshot({ path: path.join(OUT, 'round3_deploy_training_selected.png') });

await page.getByRole('button', { name: 'Deploy', exact: true }).click();
await page.waitForTimeout(2500);
await page.screenshot({ path: path.join(OUT, 'round3_training_solo.png') });

// Pause / End training visible
await page.keyboard.press('Escape');
await page.waitForTimeout(400);
await page.screenshot({ path: path.join(OUT, 'round3_training_pause.png') });

console.log('round3 shots ok');
await browser.close();
