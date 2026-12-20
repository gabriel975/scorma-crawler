/**
 * Verify the fixed version watermark on lobby + in-raid.
 * Requires a running preview/dev server (SCORMA_URL) and Playwright Chromium.
 */
import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { resolveArtifactsDir } from './artifactsDir.mjs';

const BASE = process.env.SCORMA_URL || 'http://127.0.0.1:4173/scorma-crawler/';
const PAGE_URL = `${BASE}${BASE.includes('?') ? '&' : '?'}debug=1`;
const OUT = resolveArtifactsDir();

function isNoise(msg) {
  const s = String(msg || '');
  return /favicon|DevTools|Download the React|CursorBrowser|vite.*hmr|Failed to load resource.*favicon/i.test(s);
}

async function waitReachable(url, attempts = 30) {
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(1500) });
      if (res.ok) return true;
    } catch (_) { /* retry */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
assert.ok(pkg.version, 'package.json must have a version');

const viteSrc = fs.readFileSync('vite.config.js', 'utf8');
assert.ok(viteSrc.includes('VITE_GAME_VERSION'), 'vite define must inject VITE_GAME_VERSION');
assert.ok(viteSrc.includes('VITE_GAME_COMMIT'), 'vite define must inject VITE_GAME_COMMIT');
assert.ok(viteSrc.includes("git rev-parse --short HEAD"), 'vite must resolve short git commit');
assert.ok(viteSrc.includes("'dev'"), 'vite commit fallback must be dev');
assert.ok(viteSrc.includes('resolveLiveGameVersion'), 'vite must use computeVersion helper');
assert.ok(viteSrc.includes('./scripts/computeVersion.js'), 'vite must import computeVersion.js');

const computeSrc = fs.readFileSync('scripts/computeVersion.js', 'utf8');
assert.ok(computeSrc.includes('findVersionAnchorCommit'), 'computeVersion finds version anchor');
assert.ok(computeSrc.includes('rev-list'), 'computeVersion counts commits since anchor');

const deploySrc = fs.readFileSync('.github/workflows/deploy.yml', 'utf8');
assert.ok(/fetch-depth:\s*0/.test(deploySrc), 'CI must fetch full history for semver');

const badgeSrc = fs.readFileSync('src/ui/versionBadge.js', 'utf8');
assert.ok(badgeSrc.includes('mountVersionBadge'), 'versionBadge exports mount');
assert.ok(badgeSrc.includes('version-badge'), 'versionBadge uses version-badge id/class');

const mainSrc = fs.readFileSync('src/main.js', 'utf8');
assert.ok(mainSrc.includes('mountVersionBadge'), 'main.js mounts version badge');

const css = fs.readFileSync('src/ui/style.css', 'utf8');
assert.ok(/\.version-badge\s*\{[\s\S]*pointer-events:\s*none/.test(css), 'css pointer-events none');
assert.ok(/left:\s*8px/.test(css) && /bottom:\s*6px/.test(css), 'css bottom-left placement');
assert.ok(/rgba\(205,\s*212,\s*222,\s*0\.42\)/.test(css), 'css semi-transparent light gray');

console.log('test-version-badge: static ok');

if (!(await waitReachable(BASE))) {
  console.log('test-version-badge: skip playwright (server not reachable at', BASE + ')');
  process.exit(0);
}

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch (_) {
  console.log('test-version-badge: skip playwright (not installed)');
  process.exit(0);
}

const SAVE = {
  version: 2,
  name: 'Badge',
  credits: 5000,
  xp: 50,
  level: 4,
  attrPoints: 0,
  attrNodes: ['core'],
  stash: [],
  loadout: {
    weapon1: { uid: 'w1', id: 'gun_scrap_smg', qty: 1 },
    weapon2: null, weapon3: null,
    kit: { uid: 'k1', id: 'kit_basic', qty: 1 },
    shield: null,
    quick1: null, quick2: null, quick3: null, quick4: null, quick5: null, quick6: null, quick7: null,
    safe1: null, safe2: null,
    bag: [{ uid: 'a1', id: 'ammo_light', qty: 40 }],
  },
  freeKit: false,
  lore: [],
  stats: { raids: 0, extractions: 0, deaths: 0, kills: 0, bossKills: 0, creditsEarned: 0 },
  settings: { sound: false, shake: false },
};

async function assertBadge(page, label) {
  const info = await page.evaluate(() => {
    const el = document.getElementById('version-badge');
    if (!el) return { missing: true };
    const cs = getComputedStyle(el);
    const color = cs.color;
    const m = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
    return {
      text: (el.textContent || '').trim(),
      pointerEvents: cs.pointerEvents,
      userSelect: cs.userSelect,
      position: cs.position,
      left: cs.left,
      bottom: cs.bottom,
      fontSize: cs.fontSize,
      color,
      alpha: m ? Number(m[4] ?? 1) : null,
      r: m ? Number(m[1]) : null,
      g: m ? Number(m[2]) : null,
      b: m ? Number(m[3]) : null,
      inUi: !!el.closest('#ui'),
      visible: el.offsetParent !== null || cs.display !== 'none',
    };
  });
  assert.ok(!info.missing, `${label}: #version-badge missing`);
  assert.ok(info.text.length > 0, `${label}: version text empty`);
  assert.ok(/^v\d+\.\d+\.\d+\s+\(([0-9a-f]+|dev)\)$/i.test(info.text), `${label}: bad version format ${JSON.stringify(info.text)}`);
  assert.equal(info.pointerEvents, 'none', `${label}: pointer-events`);
  assert.equal(info.userSelect, 'none', `${label}: user-select`);
  assert.equal(info.position, 'fixed', `${label}: position fixed`);
  assert.equal(info.left, '8px', `${label}: left 8px`);
  assert.equal(info.bottom, '6px', `${label}: bottom 6px`);
  assert.equal(info.fontSize, '11px', `${label}: font-size 11px`);
  assert.ok(!info.inUi, `${label}: badge must live outside #ui`);
  assert.ok(info.alpha !== null && info.alpha > 0 && info.alpha < 1, `${label}: semi-transparent color, got ${info.color}`);
  assert.ok(info.r >= 180 && info.g >= 180 && info.b >= 180, `${label}: light-gray color, got ${info.color}`);
  console.log('badge ok', label, info.text);
  return info;
}

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const pageErrors = [];
const consoleErrors = [];
page.on('pageerror', (e) => pageErrors.push(String(e?.stack || e)));
page.on('console', (msg) => {
  if (msg.type() === 'error' && !isNoise(msg.text())) consoleErrors.push(msg.text());
});

await page.goto(PAGE_URL, { waitUntil: 'networkidle' });
await page.evaluate((save) => {
  localStorage.setItem('scorma.save.v1', JSON.stringify(save));
}, SAVE);
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(600);

await page.waitForSelector('#version-badge', { timeout: 15000 });
await assertBadge(page, 'title');
await page.screenshot({ path: path.join(OUT, 'version-badge-title.png'), fullPage: false });

await page.getByRole('button', { name: 'Start' }).click();
await page.waitForSelector('.stash', { timeout: 15000 });
await page.waitForTimeout(400);
await assertBadge(page, 'lobby');
await page.screenshot({ path: path.join(OUT, 'version-badge-lobby.png'), fullPage: false });

// Prefer debug hook for a deterministic training raid; fall back to Ready Up UI.
let enteredRaid = false;
const started = await page.evaluate(() => {
  const a = window.__scorma?.app;
  if (!a?.soloRaid) return false;
  a.soloRaid('training', { training: true });
  return true;
});
if (!started) {
  const ready = page.getByRole('button', { name: /^Ready Up$/i });
  if (await ready.count()) {
    await ready.first().click();
    await page.waitForTimeout(400);
    const free = page.getByRole('button', { name: /^Free Loadout$/i });
    if (await free.count()) {
      await free.first().click();
      await page.waitForTimeout(300);
      const confirm = page.getByRole('button', { name: /Take Free Loadout|Take it|Deploy anyway/i });
      if (await confirm.count()) await confirm.first().click();
    }
    const ready2 = page.getByRole('button', { name: /^Ready Up$/i });
    if (await ready2.count()) await ready2.first().click();
  }
}

for (let i = 0; i < 50; i++) {
  await page.waitForTimeout(250);
  const inRaid = await page.evaluate(() => !!document.querySelector('.hud'));
  if (inRaid) {
    enteredRaid = true;
    break;
  }
}

assert.ok(enteredRaid, 'failed to enter raid for badge check');
await assertBadge(page, 'raid');
await page.screenshot({ path: path.join(OUT, 'version-badge-raid.png'), fullPage: false });

assert.deepEqual(pageErrors, [], `pageerrors: ${pageErrors.join('\n')}`);
assert.deepEqual(consoleErrors, [], `console errors: ${consoleErrors.join('\n')}`);

console.log('test-version-badge: playwright ok');
await browser.close();
