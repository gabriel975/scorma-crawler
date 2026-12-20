# Scorma Crawler — Agent Guide

Google Antigravity loads this file in every conversation. Keep it short; details live under `docs/` and `.agents/`.

## Project Overview

**Scorma Crawler** is a 2D top-down extraction roguelite built with **Phaser 3**, **Vite**, **PeerJS** multiplayer, and **`localStorage`** saves.

| | |
|---|---|
| Repo | https://github.com/gabriel975/scorma-crawler |
| Live (GitHub Pages) | https://gabriel975.github.io/scorma-crawler/ |
| Deploy | Push to `main` → `.github/workflows/deploy.yml` |
| Version | Automatic semantic bump via `scripts/computeVersion.js` |

Players bring a loadout into procedural room-and-hallway dungeons (Mines / Roots / Tombs), loot, force jammed doors, complete biome quests, and extract — or die and keep only Safe Pocket items.

## Commands

```bash
npm run build          # Vite production build → dist/
npm test               # Node unit/integration scripts (package.json "test")
npm run dev            # Local Vite at /scorma-crawler/
npm run preview        # Preview production build
```

**Playwright / runtime E2E** (from `package.json`):

| Script | Purpose |
|---|---|
| `npm run test:blueprints-e2e` | Phase 4 Blueprint crafting E2E |
| `npm run test:skill-tree-e2e` | Skills tree E2E |
| `npm run test:textures-runtime` | Item texture runtime |
| `npm run test:trader-runtime` | Trader buy runtime |
| `npm run test:xp-loot-runtime` | XP / container loot runtime |
| `npm run test:raid-qol-runtime` | Raid QoL runtime |
| `npm run test:inventory-qol-runtime` | Inventory QoL runtime |
| `npm run test:throwable-flight-runtime` | Throwable flight textures |

Always run `npm run build` and `npm test` before claiming done. Run the relevant Playwright/runtime script for any UI or systems you touched.

## Standing Workflow Rules

### Addressing the user

- **Never call the user "Anthony".**

### Big updates

1. **Plan first** — write a clear plan (scope, files, decisions, risks) and **get approval before coding**.
2. **Implement** only the approved plan.
3. **Test thoroughly** every aspect touched: `npm run build`, `npm test`, and the matching Playwright/runtime E2E.
4. **Auto-fix** bugs — especially crashes or blank screens — and keep testing until everything passes cleanly.
5. Never claim done until verification passes.

### Existing repo discovery

- Always **read the existing code first** (README, tree, touched files, conventions).
- Briefly summarize what you found.
- Only ask questions the code cannot answer.

### School laptop constraint

Players play on **locked-down Windows school laptops** via the browser on GitHub Pages. **No native desktop executables** are required or expected. Prefer browser-safe APIs; avoid features that need installs, admin rights, or non-browser runtimes.

## Documentation & Knowledge Map

| Path | What it is |
|---|---|
| [`docs/README.md`](docs/README.md) | Master doc index + architecture overview |
| [`docs/ROADMAP-AND-TODO.md`](docs/ROADMAP-AND-TODO.md) | Full roadmap, phase status, shipped milestones |
| [`docs/archives/ITEMS-AND-WEAPONS.md`](docs/archives/ITEMS-AND-WEAPONS.md) | Items, weapons, materials, economy reference |
| [`docs/archives/SKILLS.md`](docs/archives/SKILLS.md) | Skill tree: 5 branches, 284 nodes, actives, keystones |
| [`docs/plans/PHASE-4-CRAFTING-BLUEPRINTS.md`](docs/plans/PHASE-4-CRAFTING-BLUEPRINTS.md) | Phase 4 Blueprint system — shipped record |
| [`.agents/rules/`](.agents/rules/) | Scoped Antigravity rules (`always_on` / `model_decision`) |
| [`.agents/skills/`](.agents/skills/) | Role skills: plan, build, review, debug, research, balance |

### Conversation roles (skills)

| Skill | Use when |
|---|---|
| `plan-phase` | Major phases & architecture — plan only, no code until approved |
| `build-and-test` | Implementing an approved plan end-to-end |
| `review-pr` | Reviewing PRs/diffs against invariants & tests |
| `debug-and-verify` | Reproducing bugs and verifying fixes |
| `code-research` | Read-only questions about mechanics / file locations |
| `balance-and-design` | Tuning DPS, XP, drops, economy, pacing |
