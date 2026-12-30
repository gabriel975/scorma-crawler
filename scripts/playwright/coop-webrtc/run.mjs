/**
 * Real WebRTC co-op scenarios — run one via SCORMA_COOP_SCENARIO=id or all.
 * npm run build && node scripts/playwright/coop-webrtc/run.mjs
 */
import { ensurePreview, CHROME_ARGS, writeReport, gitSha, shortSha } from './lib.mjs';
import * as legacySmoke from './scenarios/legacy-smoke.mjs';
import * as merchantTrades2p from './scenarios/merchant-trades-2p.mjs';
import * as supplyClaims from './scenarios/supply-claims.mjs';
import * as hostLeave from './scenarios/host-leave-handover.mjs';
import * as guestReconnect from './scenarios/guest-reconnect.mjs';
import * as deepDive2p from './scenarios/deep-dive-2p.mjs';
import * as fullRaid4p from './scenarios/full-raid-4p.mjs';
import * as hideoutGuest from './scenarios/hideout-guest.mjs';
import * as bannerLayout from './scenarios/banner-layout.mjs';
import * as relayOnly from './scenarios/relay-only.mjs';

const MODULES = [
  legacySmoke,
  merchantTrades2p,
  hostLeave,
  supplyClaims,
  guestReconnect,
  deepDive2p,
  fullRaid4p,
  hideoutGuest,
  bannerLayout,
  relayOnly,
];

const ALIASES = {
  merchant_trades_2p: merchantTrades2p.id,
  simultaneous_claims_4p: supplyClaims.id,
  host_handoff_mid_event: hostLeave.id,
  inventory_parity_supply_merchant: supplyClaims.id,
  four_player_full_raid: fullRaid4p.id,
  hideout_guest_view: hideoutGuest.id,
  desktop_banner_layout_1024x576: bannerLayout.id,
};

async function main() {
  const filterRaw = process.env.SCORMA_COOP_SCENARIO || process.argv[2] || '';
  const filter = ALIASES[filterRaw] || filterRaw;

  const { chromium } = await import('playwright');
  const preview = await ensurePreview();
  const flatScenarios = {};
  const allErrors = [];

  try {
    const fullSuite = !filter;
    if (fullSuite) process.env.SCORMA_COOP_STRESS_4P = '5';
    for (const mod of MODULES) {
      if (filter && mod.id !== filter) continue;
      console.log('[coop-webrtc]', mod.id);
      const browser = await chromium.launch({ headless: true, args: CHROME_ARGS });
      try {
        const r = await mod.run(browser);
        if (r.scenarios) {
          Object.assign(flatScenarios, r.scenarios);
        } else {
          flatScenarios[r.id] = {
            status: r.status,
            players: r.players,
            webrtc: r.webrtc,
            detail: r.detail || '',
            errors: r.errors || [],
          };
        }
        if (r.errors?.length) allErrors.push(...r.errors.map((e) => `${mod.id}: ${e}`));
      } catch (e) {
        flatScenarios[mod.id] = {
          status: 'fail',
          players: 0,
          webrtc: true,
          detail: String(e?.message || e),
          errors: [String(e)],
        };
        allErrors.push(`${mod.id}: ${e?.message || e}`);
      } finally {
        await browser.close();
      }
    }

    if (filter && !Object.keys(flatScenarios).length) {
      throw new Error(`Unknown SCORMA_COOP_SCENARIO=${filter}`);
    }

    const out = writeReport(flatScenarios, {
      sha: gitSha(),
      shortSha: shortSha(),
      webrtcNote: [
        'Playwright Chromium establishes PeerJS data channels after playwright install chromium.',
        'ICE uses STUN; relay=force without TURN must fail with a visible lobby error.',
        'Cross-NAT production play still needs STUN reachability; TURN only via VITE_TURN_* at build.',
      ].join(' '),
      filter: filter || 'all',
    });
    console.log('wrote', out);
    console.log(JSON.stringify({ shortSha: shortSha(), scenarios: flatScenarios, errors: allErrors }, null, 2));

    const anyFail = Object.values(flatScenarios).some((s) => s.status === 'fail');
    if (anyFail || allErrors.length) {
      console.error('coop-webrtc: FAIL');
      process.exit(1);
    } else {
      console.log('coop-webrtc: PASS');
    }
  } finally {
    if (preview) {
      try { process.kill(-preview.pid, 'SIGTERM'); } catch (_) { preview.kill('SIGTERM'); }
    }
  }
}

export { main };

if (process.argv[1]?.replace(/\\/g, '/').endsWith('coop-webrtc/run.mjs')) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
