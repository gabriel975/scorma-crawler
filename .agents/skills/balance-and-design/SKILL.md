---
name: balance-and-design
description: "Audit and tune Scorma Crawler weapon DPS, XP progression, drop rates, economy/Trader prices, crafting costs, and enemy/boss pacing using docs/archives/ and src/data/."
---

# Balance & Design

## Process

1. Read `.agents/rules/game-design-invariants.md` — do not break XP, Blueprint, or lore-XP rules without an explicit approved exception.
2. Use archives as the working reference:
   - `docs/archives/ITEMS-AND-WEAPONS.md`
   - `docs/archives/SKILLS.md`
   - `docs/plans/PHASE-4-CRAFTING-BLUEPRINTS.md`
3. Verify proposed numbers against `src/data/items.js`, `recipes.js`, `enemies.js`, `rules.js`, `loot.js`, `attributes.js`.
4. Present audits as tables: current → proposed → rationale → risk.
5. For material changes, **plan first and get approval** before editing data.
6. After approved edits: rebuild archives if counts/stats change; run `npm run build`, `npm test`, and relevant E2E.

## Tuning surfaces

| Area | Primary sources |
|---|---|
| Weapon / spell DPS | `items.js` gun/magic `stats` |
| XP curve & loot XP | `rules.js`, `RaidScene.js`, `enemies.js` |
| Drop rates / Blueprints | `loot.js` |
| Economy / Trader | `items.js` CRAFT/TRADER mults, `stash.js`, recipe chains |
| Crafting costs | `recipes.js` |
| Enemy / boss pacing | `enemies.js`, `rules.js` hazard/raid timers |
| Skills impact | `attributes.js`, `stats.js`, archives/SKILLS.md |

## Do not

- Add XP for lore or ship Quest XP before Post-3D Story & Journal.
- Gate keys or Common/Uncommon/Rare (and non-Legendary) materials behind Blueprints.
- Break save compatibility when changing item IDs or recipe IDs.
