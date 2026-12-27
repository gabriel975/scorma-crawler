/**
 * Screenshots: cosmetics screen + deep-dive deploy toggle.
 */
import { chromium } from 'playwright';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(__dirname, '../../screenshots-v36');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:4173/scorma-crawler/';

const SAVE = {
  version: 6,
  name: 'Screenshot',
  nameSet: true,
  raidTiers: { foundry: 2, conservatory: 2, catacombs: 2, observatory: 2 },
  styleTokens: 120,
  cosmeticOwned: ['outfit_foundry', 'hat_scout', 'aura_ember', 'weaponSkin_gold'],
  cosmetics: {
    outfit: 'outfit_foundry',
    hat: 'hat_scout',
    aura: 'aura_ember',
    weaponSkin: 'weaponSkin_none',
  },
  credits: 500,
  xp: 0,
  level: 5,
  stash: [],
  loadout: { bag: [], helmet: null, vest: null, boots: null, weapon1: null, weapon2: null, weapon3: null },
  settings: { sound: false, shake: false, lowFx: true, graphics: 'performance', volumeMaster: 1, volumeSfx: 1, volumeMusic: 1 },
};

async function main() {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.addInitScript((save) => {
    localStorage.setItem('scorma.save.v1', JSON.stringify(save));
  }, SAVE);

  await page.goto(BASE, { waitUntil: 'networkidle', timeout: 120000 });
  await page.click('text=Start');
  await page.waitForTimeout(800);
  await page.click('button:has-text("Cosmetics")');
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(OUT, 'cosmetics-screen.png'), fullPage: true });

  await page.click('button:has-text("Close")');
  await page.waitForTimeout(400);
  await page.click('button:has-text("Ready Up")');
  await page.waitForTimeout(500);
  const dd = page.locator('text=Deep Dive');
  if (await dd.count()) {
    await dd.first().click();
    await page.waitForTimeout(400);
  }
  await page.screenshot({ path: path.join(OUT, 'deep-dive-deploy.png'), fullPage: true });

  await browser.close();
  console.log('Saved screenshots to', OUT);
}

main().catch((e) => { console.error(e); process.exit(1); });