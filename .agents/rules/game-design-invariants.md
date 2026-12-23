---
trigger: model_decision
description: "Apply when designing, balancing, or editing items, weapons, crafting recipes, blueprints, XP, skills, loot tables, or saves."
---

# Game Design Invariants

Source of truth: `src/data/rules.js`, `src/data/items.js`, `src/data/recipes.js`, `src/data/enemies.js`, `src/systems/loot.js`, `src/systems/save.js`, `src/scenes/RaidScene.js`.

## XP

- Level curve: `need = round(85 * level^1.18)` (`rules.xp.curveBase` / `curveExponent`; `xpForLevel` in `src/data/attributes.js`).
- **One-time container looting XP** (non-training): ammo 4 · small/crate 6 · big/chest/supply 14 · weapon/armory 18 · breach 22 · vault/arcane 35 (`takeContainerLootXp` / `rules.xp.loot*`).
- Boss kill: **600 XP** (all bosses in `src/data/enemies.js`).
- Extract: `raidXp + 75 + round(timeSec × 0.2)` then commit to save.
- Death: `raidXp + 20`.
- **Training Ground:** 0 XP (no kill XP, no container XP, no extract/death XP path).
- **Never add XP for lore.** Quest XP is deferred to **Post-3D — Story & Journal**.

## Crafting & Blueprints

- **297 recipes** total: **182** unlocked by default, **115** Blueprint-gated (Epic/Legendary gear including class armor + 2 Legendary materials `mat_titan` and `mat_relic`).
- Gate rule (`recipeRequiresBlueprint`): Epic/Legendary **gear** outputs gated; Legendary **materials** gated; **keys never gated** (including Hatch Key).
- Common / Uncommon / Rare gear, **all keys**, and Uncommon / Rare / Epic **materials** stay unlocked by default.
- Common materials (6) and Heart Seed (`quest_heart_seed`) have **no crafting recipes**.
- Blueprints are **raid-only** drops (never sold by Trader; **none** in Training Ground).
- Learn manually in Stash → permanent `unlockedBlueprints` (save). Duplicates badge **"Already Learned"** and sell to Trader for **3,000** (Epic) / **7,500** (Legendary) credits at base 50% rate (`value` 6000 / 15000).

## Save safety

- Always preserve **backward compatibility** for existing `localStorage` saves (`SAVE_VERSION`, `migrateSave` in `src/systems/save.js`).
- New fields must migrate safely (e.g. missing `unlockedBlueprints` → `[]`) without wiping gear, credits, or XP.
- **Dying keeps only Safe Pocket items**; extract keeps carried non-loaner gear.
