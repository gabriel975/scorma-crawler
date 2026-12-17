import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

const OUT = '/opt/cursor/artifacts';
fs.mkdirSync(OUT, { recursive: true });
const base = process.env.SCORMA_URL || 'http://127.0.0.1:5174/scorma-crawler/';

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });

await page.goto(base, { waitUntil: 'networkidle' });
await page.evaluate(() => {
  const raw = localStorage.getItem('scorma.save.v1');
  const d = raw ? JSON.parse(raw) : {};
  d.name = 'Anthony';
  d.level = 4;
  d.xp = 180;
  d.attrPoints = 3;
  d.stats = Object.assign({ raids: 12, extractions: 7, deaths: 5, kills: 84, bossKills: 2, creditsEarned: 4200 }, d.stats || {});
  d.credits = d.credits ?? 1500;
  d.settings = Object.assign({ sound: true, shake: true }, d.settings || {});
  if (!d.loadout) d.loadout = { primary: null, secondary: null, melee: null, kit: null, shield: null, tool1: null, tool2: null, safe: null, bag: [] };
  if (!d.stash) d.stash = [];
  if (!d.attrNodes) d.attrNodes = ['core'];
  localStorage.setItem('scorma.save.v1', JSON.stringify(d));
});
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(800);

await page.screenshot({ path: path.join(OUT, 'menus_title.png'), fullPage: false });

await page.getByRole('button', { name: 'Start' }).click();
await page.waitForTimeout(600);
await page.screenshot({ path: path.join(OUT, 'menus_lobby_tabs_xp.png'), fullPage: false });

await page.locator('button.profile-name').click();
await page.waitForTimeout(400);
await page.screenshot({ path: path.join(OUT, 'menus_profile_panel.png'), fullPage: false });

await page.keyboard.press('Escape');
await page.waitForTimeout(300);
await page.getByRole('button', { name: 'Settings' }).click();
await page.waitForTimeout(400);
await page.locator('details.advanced').evaluate((el) => { el.open = true; });
await page.waitForTimeout(200);
// Scroll settings panel into view if needed
await page.locator('.panel h2').first().evaluate((el) => el.scrollIntoView({ block: 'start' }));
await page.screenshot({ path: path.join(OUT, 'menus_settings_controls.png'), fullPage: false });

// Also grab a shot scrolled to show more controls + advanced
await page.locator('details.advanced summary').evaluate((el) => el.scrollIntoView({ block: 'center' }));
await page.waitForTimeout(150);
await page.screenshot({ path: path.join(OUT, 'menus_settings_advanced.png'), fullPage: false });

console.log('shots written to', OUT);
await browser.close();
