# Scorma Crawler — Roadmap & TODO

Living roadmap for product phases. Status reflects `main` after **PR #71** (Phase 4 Blueprints).

## Phase status

| Phase | Status | Notes |
|---|---|---|
| **1 — Lobby & HUD UI Overhaul** | **Done** | Top nav, party stage, Ready Up, quests panel, lobby polish (PRs ~#35–#43 and follow-ups) |
| **2 — Items & Weapons Rework** | **Done** | PR **#54** — full roster, Free Loadout, economy audit; texture fixes #55 |
| **3 — Skill Tree / Skills Rework** | **Done** | PR **#60** + **#63** — 5 branches, **284** nodes, **10** actives, **15** keystones |
| **4 — Crafting Blueprint System & Material Recipes** | **Done** | PR **#71** — 244 recipes (153 unlocked, 91 Blueprint-gated) + 17 Material recipes |
| **5 — Map Rework** | **Up next** | Stronger visual style so rooms/maps read apart; parked **room-based map overhaul** waiting on hand-drawn room templates |
| **6 — Enemies, Bosses & AI Rework** | Planned | Biome elites, smarter squad/flanking AI, telegraphed boss phases |
| **7 — Endgame & Raid Modifiers** | Planned | High-risk/reward raid tiers, mutators, deep-dive runs |
| **3D Phase** | Planned (unnumbered) | Unnumbered so new 2D phases can slot in before it |
| **Post-3D — Story & Journal** | After 3D | Quests, **quest XP**, and lore systems; **never XP for lore** |
| **Final Phase — Audio, VFX & Combat Juice** | After 3D | Soundscapes, directional audio, punchy VFX, extraction tension |

## Phase details

### Phase 1 — Lobby & HUD UI Overhaul (Done)

Lobby top navigation, party stage, chat (MP), Ready Up + Free Kit flow, compact Quests panel, map selection persistence, host/guest UX, raid HUD foundations.

### Phase 2 — Items & Weapons Rework (Done — PR #54)

Full gun/magic/attachment/rune/kit/armor/drone roster, Free Loadout, material-chain economy, Trader audit. Follow-up: missing texture fixes (#55), Free Kit Scrap armor at load-in (#58).

### Phase 3 — Skill Tree / Skills Rework (Done — PR #60 + #63)

Five radial branches (Combat, Arcane, Survivability, Mobility, Tech) + Core; 284 nodes; 10 actives; 15 keystones; Skills tab; icon/edge/unlock polish in #63. Archive: [`archives/SKILLS.md`](archives/SKILLS.md).

### Phase 4 — Crafting Blueprint System & Material Recipes (Done — PR #71)

244 recipes; Blueprint gates for Epic/Legendary gear + Legendary mats; 17 material recipes; Stash Learn → `unlockedBlueprints`; raid-only BP drops. Full record: [`plans/PHASE-4-CRAFTING-BLUEPRINTS.md`](plans/PHASE-4-CRAFTING-BLUEPRINTS.md).

### Phase 5 — Map Rework (Up next)

- Differentiate biomes/rooms with a clearer visual language (palette, props, lighting, readable landmarks).
- **Parked:** larger room-based map overhaul that depends on **hand-drawn room templates** (editor preset rooms pipeline already exists; art templates are the blocker).

### Phase 6 — Enemies, Bosses & AI Rework (Planned)

Biome elites, squad/flanking behaviors, telegraphed boss phases, clearer threat reads without breaking school-laptop performance.

### Phase 7 — Endgame & Raid Modifiers (Planned)

Higher-risk raid tiers, mutators, deep-dive scoring/rewards — after maps and AI can support the pressure.

### 3D Phase (Unnumbered)

Left unnumbered so additional 2D phases can insert before a 3D move. Scope TBD after Phases 5–7 land.

### Post-3D — Story & Journal (After 3D)

Field Journal expansion, quest lines, **quest XP**, lore presentation. Invariant: **never grant XP for reading lore**; quest XP ships here, not earlier.

### Final Phase — Audio, VFX & Combat Juice (After 3D)

Soundscapes, directional audio, impactful combat VFX, extraction tension — polish pass after content systems stabilize.

## Recent shipped milestones (PRs #54–#71)

| PR | Milestone |
|---|---|
| #54 | Items & weapons rework (full roster, Free Loadout, economy) |
| #55 | Fix missing Phaser textures for rework items |
| #56 | Q-wheel hover/hit-test alignment |
| #57 | Preserve lobby map selection after raid return |
| #58 | Free Kit at raid load-in + Scrap armor |
| #59 | PeerJS **Open Rooms** directory (experimental) |
| #60 | Skills tree rework (5 branches / 284 / 10 / 15) |
| #61 | Version watermark on every screen |
| #62 | Hide Host/Join while already in a room |
| #63 | Skills tree icons, edges, unlock coloring |
| #64 | Auto-bump version badge from git (`computeVersion.js`) |
| #65 | Tactical custom crosshair in raid |
| #66 | Mid-raid attachments, slot pickups, UI fire block |
| #67 | Trader select-to-buy, credit icons, multi-buy |
| #68 | Inventory QoL: Skills legend, stash value, **Shift-click** transfer, header |
| #69 | Throwable flight textures |
| #70 | XP rebalance (`85 * level^1.18`) + container loot XP |
| #71 | Crafting Blueprints & Material recipes |

## Parked follow-ups

- **Cosmetics selection screen** — UI to browse/equip outfits, hats, auras, and weapon skins (data + overlays already exist; layered armor hides the helmet while a hat is equipped). Do not build until scheduled; not part of v3.4.0.

## Next recommended focus

**Phase 5 — Map Rework:** visual differentiation of rooms/maps on current generators; keep the hand-drawn template overhaul parked until art is ready. Use `plan-phase` skill for the design plan before coding.
