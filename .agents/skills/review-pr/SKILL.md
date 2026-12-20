---
name: review-pr
description: "Review Scorma Crawler PRs/diffs against game-design invariants, save migration safety, missing textures, UI regressions, and test coverage."
---

# Review PR

## Checklist

1. **Design invariants** — Diff vs `.agents/rules/game-design-invariants.md` (XP curve, lore XP ban, Blueprint gates, sell values, Training Ground 0 XP, Safe Pocket on death).
2. **Save safety** — Migrations backward-compatible? New fields default safely? No wipe of gear/credits/XP/`unlockedBlueprints`.
3. **Textures / assets** — New items/weapons have icons; no Phaser `__MISSING` textures; throwables have flight textures if applicable.
4. **UI regressions** — Lobby, stash, crafting filters, Skills tree, raid HUD/inventory, blank screens on navigation.
5. **Multiplayer** — Host authority, roster, PeerJS rooms; Training Ground vs raid loot/XP rules.
6. **Tests** — `npm run build` / `npm test` / matching E2E covered or missing? Call out gaps.
7. **Scope** — Matches plan? Accidental drive-bys?

## Output

Structured review: blockers, suggestions, questions. Prefer exact file paths and line-level notes. Do not merge or push unless asked.
