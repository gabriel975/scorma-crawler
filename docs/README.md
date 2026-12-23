# Scorma Crawler — Documentation

Master index for humans and Google Antigravity Agent Manager.

| | |
|---|---|
| Repo | https://github.com/gabriel975/scorma-crawler |
| Live | https://gabriel975.github.io/scorma-crawler/ |
| Agent entry | [`AGENTS.md`](../AGENTS.md) (root) |

## Architecture overview

```
src/
  data/          # Items, recipes, skills layout, enemies, biomes, rules, room templates
  scenes/        # Phaser BootScene, RaidScene
  ui/            # Lobby, stash/crafting/trader, HUD, skill tree, wheels, results
  systems/       # Save, loot, stats, inventory, quests, abilities, keystones, net helpers
  entities/      # Player, Enemy, Projectile, Drone, remotes
  gen/           # Dungeon generation (rooms default, caves fallback), textures, training
  net/           # PeerJS net, roster, host transfer, Open Rooms directory
  editor/        # ?editor overlay (data/rules/map/pixel/UI/gen tabs)
scripts/         # computeVersion, Node tests, Playwright E2E
.github/workflows/deploy.yml   # Pages deploy + semver on push to main
```

**Stack:** Phaser 3 + Vite · PeerJS WebRTC multiplayer (≤4) · `localStorage` saves · GitHub Pages (`base` `/scorma-crawler/`).

**Key data files:**

| File | Role |
|---|---|
| `src/data/items.js` | Item catalog; guns/magic/kits/armor/gems/mods/runes/drones/materials/blueprints |
| `src/data/recipes.js` | 297 recipes; Blueprint gating helpers |
| `src/data/attributes.js` + `skillTreeLayout.json` | Skill tree (284 nodes, 10 actives, 15 keystones) |
| `src/data/rules.js` | XP, extract, combat, economy defaults |
| `src/data/enemies.js` | Enemy/boss stats & kill XP |
| `src/systems/loot.js` | Container/boss loot + Blueprint drop chances |
| `src/systems/save.js` | Save v5 + migrations (`unlockedBlueprints`, armor, etc.) |

## Documentation map

| Doc | Purpose |
|---|---|
| [`ROADMAP-AND-TODO.md`](ROADMAP-AND-TODO.md) | Phases 1–7, 3D, Post-3D, Final; status and milestones |
| [`archives/ITEMS-AND-WEAPONS.md`](archives/ITEMS-AND-WEAPONS.md) | Full items/weapons/materials/economy archive |
| [`archives/SKILLS.md`](archives/SKILLS.md) | Full skill-tree archive (284-node table) |
| [`plans/PHASE-4-CRAFTING-BLUEPRINTS.md`](plans/PHASE-4-CRAFTING-BLUEPRINTS.md) | Phase 4 Blueprint system — shipped design record |
| [`playtest/`](playtest/) | Historical playtest screenshots |

## Antigravity roles

Scoped rules: [`.agents/rules/`](../.agents/rules/) · Role skills: [`.agents/skills/`](../.agents/skills/)

| Role skill | When to open that conversation |
|---|---|
| `plan-phase` | Next phase / architecture — plan only until approved |
| `build-and-test` | Implement approved work; build + test + PR |
| `review-pr` | Review a PR against invariants and coverage |
| `debug-and-verify` | Reproduce a bug and prove the fix |
| `code-research` | “Where/what/how much?” read-only answers |
| `balance-and-design` | DPS, XP, drops, economy, pacing audits |

Standing rules (Anthony): plan big updates first; discover existing code before asking; school laptops = browser-only GitHub Pages.

## Develop & verify

```bash
npm install
npm run dev       # http://localhost:5173/scorma-crawler/
npm run build
npm test
```

See root `package.json` for Playwright/runtime scripts (`test:blueprints-e2e`, `test:skill-tree-e2e`, texture/trader/raid/inventory/xp runtimes).
