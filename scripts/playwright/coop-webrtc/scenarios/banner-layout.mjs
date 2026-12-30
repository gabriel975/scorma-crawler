import path from 'node:path';
import { ART, pageUrl, assertBannerTexts, assertVersionBadge, gitSha, deployFoundryParty, mountCoopEventOnHost } from '../lib.mjs';
import { SAVE_KEY } from '../../../../src/config.js';

export const id = 'desktop_banner_layout_all_viewports';

const VIEWPORTS = [
  { w: 1024, h: 576, label: '1024x576' },
  { w: 1024, h: 600, label: '1024x600' },
  { w: 1280, h: 720, label: '1280x720' },
  { w: 1366, h: 768, label: '1366x768' },
  { w: 1920, h: 1080, label: '1920x1080' },
];

export async function run(browser) {
  const errors = [];
  const sha = gitSha();
  for (const vp of VIEWPORTS) {
    const page = await browser.newPage({ viewport: { width: vp.w, height: vp.h } });
    try {
      await page.goto(pageUrl(), { waitUntil: 'networkidle', timeout: 120000 });
      await assertVersionBadge(page, sha);
      await page.evaluate(({ key }) => {
        localStorage.setItem(key, JSON.stringify({
          version: 6,
          name: 'Banner',
          nameSet: true,
          selectedMap: 'foundry',
          loadout: {
            bag: [],
            weapon1: { uid: 'w', id: 'gun_service_pistol', qty: 1 },
            melee: { uid: 'm', id: 'melee_crowbar', qty: 1 },
            kit: { uid: 'k', id: 'kit_basic', qty: 1 },
          },
          settings: { sound: false },
        }));
      }, { key: SAVE_KEY });
      await page.reload({ waitUntil: 'networkidle' });
      if (!(await page.locator('.stash').count())) await page.getByRole('button', { name: 'Start' }).click({ timeout: 15000 });
      await page.waitForFunction(() => !!window.__scorma?.app?.soloRaid, { timeout: 45000 });
      await page.evaluate(() => window.__scorma.app.soloRaid('foundry', { freeKit: true }));
      await page.waitForFunction(() => !!window.__scorma?.game?.scene?.getScene?.('Raid')?.hud, { timeout: 45000 });
      await assertBannerTexts(page, vp.label);
      if (vp.label === '1024x576' || vp.label === '1920x1080') {
        await page.screenshot({ path: path.join(ART, `coop-banner-${vp.label}.png`) });
      }
      if (vp.label === '1024x576') {
        await page.screenshot({ path: path.join(ART, 'coop-desktop-raid-event-announcement.png') });
      }
    } catch (e) {
      errors.push(`${vp.label}: ${e?.message || e}`);
    } finally {
      await page.close();
    }
  }

  // Live coop announcement on guest
  {
    const { pages, host, guests } = await deployFoundryParty(browser, ['BanH', 'BanG']);
    try {
      await mountCoopEventOnHost(host, { type: 'supply_drop', eventId: 'banner_coop' });
      await guests[0].waitForFunction(() => {
        const el = document.querySelector('.raid-event-banner');
        const t = (el?.textContent || '').trim();
        return t.length >= 6 && parseFloat(getComputedStyle(el).opacity) > 0.45;
      }, { timeout: 12000 });
    } finally {
      for (const p of pages) await p.close();
    }
  }

  return { id, status: errors.length ? 'fail' : 'pass', players: 1, webrtc: false, errors, detail: VIEWPORTS.map((v) => v.label).join(', ') };
}