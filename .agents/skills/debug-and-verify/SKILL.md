---
name: debug-and-verify
description: "Reproduce Scorma Crawler bugs, inspect console/network errors, verify fixes end-to-end in headless browser, and confirm zero regressions."
---

# Debug & Verify

## Process

1. **Reproduce** — Exact steps, solo vs multiplayer, biome/map, Training Ground vs raid, save state if relevant.
2. **Inspect** — Browser console errors, network (PeerJS/directory), Phaser scene lifecycle, blank-screen causes (missing scene, UI overlay, navigation).
3. **Locate** — Trace to `src/scenes/`, `src/ui/`, `src/systems/`, `src/net/` with exact paths.
4. **Fix** — Minimal change; preserve saves and invariants.
5. **Verify end-to-end** — Headless/Playwright or runtime scripts; confirm the bug is gone.
6. **Regressions** — `npm run build`, `npm test`, and related E2E until clean. Auto-fix new crashes/blank screens.

## Common hotspots

- Blank screens: lobby ↔ raid transitions, host transfer, Ready Up, stash tabs.
- Textures: `src/gen/textures.js`, item icons, throwable flight.
- XP/loot: `RaidScene.js`, `rules.js`, Training Ground guards.
- Crafting: Blueprint unlock UI, filters, Learn persistence.

## Do not

- Claim fixed without reproduction + verification.
- Change balance or add features while debugging unless required.
