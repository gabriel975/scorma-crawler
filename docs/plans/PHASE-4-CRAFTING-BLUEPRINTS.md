# Phase 4 — Crafting Blueprint System & Material Recipes

**Status:** Shipped in [PR #71](https://github.com/gabriel975/scorma-crawler/pull/71) (merged to `main`).

## Goal

Gate high-tier crafting behind extractable Blueprints, add a full material crafting chain, and keep Common→Rare progression (plus keys and non-Legendary mats) freely craftable.

## Locked-in decisions (6)

1. **Recipe totals:** **244** recipes = prior craft set + **17 Material** recipes. **153** unlocked by default; **91** Blueprint-gated.
2. **What is gated:** Epic + Legendary **gear** outputs, plus Legendary materials only (`mat_titan`, `mat_relic`). Breakdown: **60 Epic gear + 29 Legendary gear + 2 Legendary mats**.
3. **What stays unlocked:** Common / Uncommon / Rare gear; **all keys** (including Hatch Key); Uncommon / Rare / Epic **material** recipes. Common materials (6) and Heart Seed (`quest_heart_seed`) have **no** recipes.
4. **Blueprint acquisition:** Raid-only container/boss drops. **Trader never sells** Blueprints. **Training Ground** never drops them.
5. **Learn & duplicates:** Learn only in Stash → consume 1 BP → append recipe id to `unlockedBlueprints`. Duplicates show **"Already Learned"** / Known and sell for **3,000** (Epic) / **7,500** (Legendary) at base 50% trader rate (`value` 6000 / 15000).
6. **Save safety:** Save **v4** migration: missing `unlockedBlueprints` → `[]`; dedupe on migrate. No wipe of gear, credits, or XP.

## Recipe breakdown

| Category | Count (from `src/data/recipes.js`) |
|---|---:|
| Ammo | 6 |
| Supplies | 9 |
| Throwables | 5 |
| Tools | 1 |
| Loadouts | 30 |
| Shields | 11 |
| Drones | 37 |
| Weapons | 29 |
| Attachments | 62 |
| Runes | 36 |
| Keys | 1 (Hatch) |
| **Materials** | **17** |
| **Total** | **244** |

Gate helper: `recipeRequiresBlueprint` in `src/data/items.js` — keys exempt; materials gated only if `tier === 'legendary'`; other outputs gated if epic/legendary.

### 17 Material recipes

| Output | Inputs (summary) | Default unlock |
|---|---|---|
| Blast Powder | fiber, bone, arcane_dust | yes |
| Volatile Oil | scrap, cloth, fiber | yes |
| Med-Compound | cloth, fiber, bone | yes |
| Kevlar Weave | cloth, fiber | yes |
| Standard Weapon Parts | scrap_parts, scrap | yes |
| Rune Stone | arcane_dust, bone | yes |
| Circuit Core | scrap, scrap_parts | yes |
| Mana Crystal | rune_stone, arcane_dust | yes |
| Reinforced Alloy | scrap, circuit | yes |
| Precision Weapon Parts | std_parts, circuit, scrap | yes |
| Micro-Servo | circuit, alloy | yes |
| Void Essence | crystal, rune_stone, arcane_dust | yes |
| Carbon Mesh | kevlar, alloy, fiber | yes |
| Masterwork Weapon Parts | prec_parts, alloy, volatile_oil | yes |
| AI Processor | servo, circuit, crystal | yes |
| **Titan Core** | ai, carbon, alloy, master_parts | **Blueprint** |
| **Arcane Relic** | void, crystal, rune_stone | **Blueprint** |

## Blueprint drop table

From `src/systems/loot.js` (`maybeBlueprint`):

| Source | Epic chance | Legendary chance |
|---|---:|---:|
| main_small | 1% | — |
| main_big | 5% | — |
| breach | 6% | 1.2% |
| vault | 14% | 8% |
| weapon | 7% | — |
| armory / arcane | 8% | 2% |
| supply | 4% | — |
| **boss** | **35%** | **22%** |

Items: `bp_<recipeId>`, type `blueprint`, `dropOnly: true`, stack 10. Icons `bp` / `bp_leg`.

## Sell values

| Tier | Item `value` | Base sell (50%) |
|---|---:|---:|
| Epic Blueprint | 6,000 | **3,000** |
| Legendary Blueprint | 15,000 | **7,500** |

## Save persistence

- Field: `save.data.unlockedBlueprints: string[]` (recipe ids).
- `migrateSave` ensures array + dedupe (`src/systems/save.js`, `SAVE_VERSION = 4`).
- Craft checks: `recipeIsUnlocked(recipe, unlockedBlueprints)`.

## UI changes (Stash Crafting)

- **Materials** recipe category.
- Filters: **All / Unlocked / Locked**.
- Progress: `Blueprints: X / 91`.
- Locked cards: drop hints (`blueprintDropHint`), Craft disabled (UI + handler).
- Inventory: Learn on BP; Already Learned badge for duplicates.

## Verification results (PR #71)

| Check | Result |
|---|---|
| `npm run build` | Clean |
| `npm test` (incl. `test-blueprints.mjs`) | Pass |
| `npm run test:blueprints-e2e` | **38/38** Playwright checks (counts, filters, craft, Learn + persist, Already Learned, trader sell 3k/7.5k, loot rolls, icons, legacy save, zero console errors) |

## Primary files

- `src/data/items.js` — gate helpers, `registerBlueprints`
- `src/data/recipes.js` — 244 recipes, `BLUEPRINT_TOTAL`
- `src/systems/loot.js` — drop chances
- `src/systems/save.js` — `unlockedBlueprints` migration
- `src/ui/stash.js` — Learn, filters, craft gating
- `scripts/test-blueprints.mjs`, `scripts/playwright/phase4-blueprints-e2e.mjs`
