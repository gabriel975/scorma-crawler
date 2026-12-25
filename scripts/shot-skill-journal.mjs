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
    { id: 'kit_basic', qty: 1 },
  ].map((x, i) => ({ uid: `s${i}`, ...x }));
  const d = {
    version: 1,
    name: 'Anthony',
    credits: 8000,
    xp: 40,
    level: 8,
    attrPoints: 12,
    attrNodes: ['core'],
    skillTreeVer: 1, // force migration refund path once
    stash,
    loadout: {
      primary: null, secondary: null, melee: null, kit: null,
      shield: null, tool1: null, tool2: null, safe: null, bag: [],
    },
    freeKit: false,
    lore: ['f01', 'k01', 'c01'],
    stats: { raids: 5, extractions: 2, deaths: 3, kills: 40, bossKills: 1, creditsEarned: 2000 },
    settings: { sound: false, shake: true },
    traderDay: -1,
    traderStock: null,
  };
  localStorage.setItem('scorma.save.v1', JSON.stringify(d));
});
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(400);

await page.getByRole('button', { name: 'Start' }).click();
await page.waitForTimeout(500);

// --- Deploy warning: empty loadout on Mines must show modal ---
await page.locator('.side-tab', { hasText: 'Deploy' }).click();
await page.waitForTimeout(300);
await page.getByRole('button', { name: 'Single Player' }).click();
await page.waitForTimeout(300);
await page.locator('.biome', { hasText: 'Collapsing Mines' }).click();
await page.waitForTimeout(150);
await page.getByRole('button', { name: 'Deploy', exact: true }).click();
await page.waitForTimeout(300);
const minesModal = await page.locator('.panel', { hasText: 'No weapons equipped' }).count();
if (!minesModal) throw new Error('Mines deploy skipped No weapons equipped warning');
await page.screenshot({ path: path.join(OUT, 'round5_deploy_warn_mines.png') });
await page.getByRole('button', { name: 'Go back' }).click();
await page.waitForTimeout(200);

await page.locator('.biome', { hasText: 'Training Ground' }).click();
await page.waitForTimeout(150);
await page.getByRole('button', { name: 'Deploy', exact: true }).click();
await page.waitForTimeout(300);
const trainModal = await page.locator('.panel', { hasText: 'No weapons equipped' }).count();
if (!trainModal) throw new Error('Training Ground deploy skipped No weapons equipped warning');
await page.getByRole('button', { name: 'Go back' }).click();
await page.waitForTimeout(200);

// Roots + Tombs too
for (const name of ['Overgrown Roots', 'Ancient Tombs']) {
  await page.locator('.biome', { hasText: name }).click();
  await page.waitForTimeout(100);
  await page.getByRole('button', { name: 'Deploy', exact: true }).click();
  await page.waitForTimeout(250);
  const n = await page.locator('.panel', { hasText: 'No weapons equipped' }).count();
  if (!n) throw new Error(`${name} deploy skipped No weapons equipped warning`);
  await page.getByRole('button', { name: 'Go back' }).click();
  await page.waitForTimeout(150);
}

// --- Skill Tree ---
await page.locator('.top-nav-tab, .side-tab', { hasText: 'Skills' }).click();
await page.waitForTimeout(500);
// Migration should have refunded — points available
const pts = await page.locator('.stash-side .gold').first().textContent();
if (!/pt/.test(pts || '')) throw new Error('expected points display in skill tree panel');
await page.screenshot({ path: path.join(OUT, 'round5_skill_tree_zoomed_out.png') });

// Zoom in with wheel over the tree, click a node
const tree = page.locator('.tree-svg');
const box = await tree.boundingBox();
await page.mouse.move(box.x + box.width * 0.55, box.y + box.height * 0.5);
await page.mouse.wheel(0, -900);
await page.waitForTimeout(200);
await page.mouse.wheel(0, -900);
await page.waitForTimeout(200);
// Click near center-right for a tactics node
await page.mouse.click(box.x + box.width * 0.62, box.y + box.height * 0.5);
await page.waitForTimeout(300);
await page.screenshot({ path: path.join(OUT, 'round5_skill_tree_zoomed_in.png') });

// Ensure no instruction copy on skill tree
const bodyText = await page.locator('.stash-body').innerText();
if (/Click a node|One point each|Attribute Tree/i.test(bodyText)) {
  throw new Error('Skills still shows instruction text');
}

// --- Field Journal (no Codex) ---
await page.locator('.side-tab', { hasText: 'Field Journal' }).click();
await page.waitForTimeout(400);
const journalText = await page.locator('.stash-body').innerText();
if (/Codex/i.test(journalText)) throw new Error('Codex section still present in Field Journal');
await page.locator('.list-item', { hasText: "Foreman's Log" }).first().click();
await page.waitForTimeout(200);
await page.screenshot({ path: path.join(OUT, 'round5_journal.png') });

console.log('round5 shots ok');
await browser.close();
