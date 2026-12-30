# Scorma Crawler

Top-down pixel-art extraction crawler for the browser. Bring a loadout into procedural **room-and-hallway** dungeons, loot, force jammed doors, complete the map quest, and extract — or die and keep only what’s in your Safe Pocket.

**Play:** [https://gabriel975.github.io/scorma-crawler/](https://gabriel975.github.io/scorma-crawler/)  
**Version:** `3.9.0`

Stack: Phaser 3 + Vite. Multiplayer is peer-to-peer WebRTC via PeerJS (room codes, host-authoritative, up to 4 players). Progress saves in `localStorage`.

### v3.7.0

**Upgradeable hideout:** walkable lobby hideout with crafting, stash, upgrade board, trophy wall, unlockable side wings, decorations, and phone layouts for portrait and landscape.

### Random raid events (in development on `cursor/random-raid-events-9dfb`)

**Supply drops & traveling merchants:** ~50% of raids (never Training Ground) spawn one timed event — a noisy supply crate (per-player loot, first open alerts enemies) or a silent wandering merchant (loot-for-Rare trades). Marked on the minimap/full map; co-op uses host-authoritative per-player rewards.

### v3.6.0

**Cosmetics, deep dives & combat juice:** lobby **Cosmetics** screen with Style Tokens from quest claims; **Deep Dive** nightmare chains (extract or descend at exits, scaling haul multipliers); procedural biome music, directional SFX, per-bus volume sliders; hit sparks, crit/armor/kill feedback, and capped hit-stop.

### v3.5.4

**DEF label crash fix & gentler screen shake:** remove enemy/drone overhead `DEF …` Phaser Texts (the pool that crashed on the next raid via `setText` → `drawImage` on a destroyed canvas); ambient atmosphere particles skip destroyed pool Images between raids. Zoom-normalized camera shake so Auto and Performance feel the same at every resolution, at half the on-screen strength of v3.5.0; explosion kick scroll nudge halved. Defense mechanics, HP bars, shake triggers/durations, shake on/off, Low FX, reduced-motion, pixel art, and hitboxes unchanged.

### v3.5.3

**Softer environmental glows:** candle / glowshroom / lamp additive glow intensity lowered so clustered lights stay subtle instead of washing out to green-yellow. Glow size, light radii, hitboxes, and Auto/Performance graphics modes unchanged.

### v3.5.2

**Stash context menu & Free Kit fix:** right-click (or long-press on phones) any item in Stash, Bag, or equipment for applicable actions — sell (including sell-one from a stack), move, equip/unequip, repair, manage upgrades, learn blueprints. Ready Up no longer auto-selects Free Kit; Free Kit is manual only and never locks or overlays the hub inventory. Existing saves clear Free Kit flags once without losing items or currency.

### v3.5.1

**Sharp raids on pixel art:** DPR-aware backing (capped ~1920×1080) with Auto/Performance graphics, FPS quality steps, fixed 960×540 darkness mask scaled under camera zoom, minimap wall-clock paint, and Performance→Auto restore to sharp — on top of the restored nearest-neighbor pixel art.

### v3.5.0

**Original pixel art restored:** v3.0.0 sprites for items, weapons, characters, enemies, and bosses; layered armor redrawn in the same palette; world tiles/props/lighting kept pixel-art with extra detail; nearest-neighbor rendering; distinct Aethelgard boss art. Gameplay, saves, hitboxes, and co-op sync unchanged. Includes v3.4.1–v3.4.3 (frameless lobby, freeze fix, specific death causes).

### v3.4.4

**Sharp raids + lighting:** DPR-aware backing (capped ~1920×1080) with Auto/Performance graphics, FPS quality steps, fixed 960×540 darkness mask scaled under camera zoom (aligned at every resolution, constant fog fill-rate), minimap wall-clock paint, and Performance→Auto restore to sharp.

### v3.4.3

**Death causes:** solo and co-op death screens show the specific enemy, boss, rival player, trap, hazard, explosion, or status that killed you — including who downed you before a bleed-out (e.g. `Bled out (Dread Knight)`). Display names, not internal ids.

### v3.4.2

**Hard-freeze fix:** clear and recreate projectile trail / afterimage pools on raid teardown so Scrap SMG (and other) trails never call Phaser `setTexture` on Images destroyed by the previous raid (`reading 'sys'`).

### v3.4.1

**Lobby:** player figures sit directly on the lobby background with no frame, panel, light bar, or pedestal.

### v3.4.0

**Layered armor:** armorless player base in simple clothes; each of the 17 sets draws as separate helmet / vest / boots overlays (damaged art at 0 durability); cosmetic hats replace helmets; outfits tint clothes only; armored enemies (Dread Knight, Bone Archer, Cultists, Tomb Lich) split into base + fixed armor layers; lobby and co-op sync each member’s own look. Hitboxes and stats unchanged.

### Phase 5 / v3.2.0

**100% stylized vector art** (no pixel-grid fallback), lobby/stash UI polish (Merge Stacks, crisp portraits), art-scale sprite fixes, buffed ammo/heal drops, and overweight dodge penalty. Builds on the v3.1.0 arcane-industrial world reset: four biomes (**Sunken Foundry**, **Overgrown Conservatory**, **Obsidian Catacombs**, **Shattered Observatory**) with winged mapgen, landmarks, traps/cover/hazards, and **Aethelgard, the Shattered Archon**.

## Controls

| Input | Action |
|-------|--------|
| **WASD** / arrows | Move |
| **Mouse** | Aim |
| **Mouse wheel** | Cycle weapon 1–3 → quick-use slots → crowbar (reversible) |
| **Left click** | Fire / cast / use held quick-use item |
| **Right click** or **F** | Melee (crowbar) |
| **Hold E + melee** | Force a jammed door (loud) |
| **Shift** | Sprint (noisy, drains stamina) |
| **Space** | Dodge |
| **E** | Interact (loot, doors, quest objects, extracts, revive) |
| **Hold Q** | Consumable / trap radial wheel |
| **4–9** | Select quick-use slot |
| **R** | Reload |
| **1 / 2 / 3** | Select weapon slots |
| **Tab** | Raid inventory + always-open **Field Craft** panel |
| **M** | Full map |
| **Esc** | Pause (solo) / menu (multiplayer) |

## How to play

1. **Title → Stash.** Take the Free Kit (10 bag slots, kept on extract, or trade it in at the Trader for any Common loadout), or build a loadout from your stash.
2. **Select Map → Difficulty & Modifiers.** Choose Sunken Foundry, Overgrown Conservatory, Obsidian Catacombs, Shattered Observatory, or Training Ground. Standard, Hardened, and Nightmare tiers unlock per map by clearing the previous tier; up to 2 optional **mutators** unlock per map+difficulty once you clear that tier on that map. Your map, difficulty, and mutators persist between raids.
3. **Multiplayer.** Host a room or join with a 5-character code. Everyone sees the selected map, difficulty, and mutators in the lobby (only the host can change them). When leaving as host, you can either **Close room** or **Transfer & Leave** to hand host to another player.
4. **In the raid:** manage noise and light, open containers, force jammed doors, unlock vaults with map-specific keys, complete the biome quest, use **Field Craft** (always open beside your inventory; higher cost / lower yield than stash crafting), and extract via **waypoint** or **escape hatch** (needs a Hatch Key). Equipped armor starts at full durability, flares reveal enemies in their radius, and pure-heal items (bandages, medkits) cannot be used at full health.
5. **Extract** to keep bag loot (auto-stashed) and equipped gear. **Die** and everything drops except the Safe Pocket.
6. **Between raids:** **Trader** (items sell for 100% of their listed value), **Crafting** (dedicated **Drones** category, plus **Craft →** buttons on craftable ingredients), **Stash** (drag-to-stack, auto-merge, and **Type / Rarity / Value / Name / Custom** sorting), **Quests**, **Attributes**, and **Field Journal**.

Solo deaths are instant at 0 HP. Squads can revive downed teammates; rivals on other team colors can PvP and loot bodies.

### Quests

- **Daily Contracts:** 3 rotating contracts per day (shown in the top-left of the lobby and in the **Quests** tab). Clicking a lobby contract jumps straight to it in the Quests tab.
- **Story Quests:** 20 multi-raid quests across 4 biome tracks (Foundry / Conservatory / Catacombs / Observatory, 5 quests each). Observatory finale: defeat Aethelgard.
- **In-Raid Biome Quests:**
  - **Foundry — Restart the Furnace Line:** flip 3 power switches (loud). Reward cart appears in the Foreman’s Office.
  - **Conservatory — Feed the Heart:** collect 3 Heart Seeds (nests/pods), plant them at the Heart Tree. Reward pod; rarely (~12%) includes **Heartbloom** (2 HP/s for 60s).
  - **Catacombs — Light the Seals:** press 3 seal plates in the order shown on a plaque. Wrong press wakes enemies and resets. Correct order unlocks the Reliquary inner vault.
  - **Observatory — Align the Orrery:** align 3 orrery dials in the star-chart order. Wrong dial wakes the rift; correct order opens the Archive vault.

### Containers

Ammo · Main (small in hallways, big in rooms) · Breach · Vault · Weapon (eligible rooms only). Each has its own sprite and a subtle glint. Decorative fake crates/chests/urns/sarcophagi were removed from prop sets.

## Develop

```bash
npm install
npm run dev      # http://localhost:5173/scorma-crawler/
npm run build    # output in dist/
npm run preview
```

Vite `base` is `/scorma-crawler/` so GitHub Pages serves the game at `/scorma-crawler/`. Merging to `main` runs `.github/workflows/deploy.yml` (build + Pages deploy).

Optional debug query: `?debug` enables autopilot helpers used by playtests (`debugGoto` / `debugWarp`).

## Editor mode (desktop)

Open with `?editor` on the URL (e.g. `/scorma-crawler/?editor`). Players without that query never see the editor.

- Toggle the panel with **F1** or **`` ` ``**, or the floating **EDITOR** button.
- Edits are a JSON **override layer** (path patches) in `localStorage`, not a full data copy. Export downloads JSON / copies base64; import from file or paste. Exports include `version` + `gameCommit` and self-describing paths like `enemies.zombie.hp`.
- **Tabs:** Data (schema editor for `src/data`), Rules (gameplay constants), Spawner (solo raid cheats/spawn), Map (paint + hand-built maps **or preset room templates**), Pixel (texture overrides), UI (CSS vars / DOM), Gen (dungeon params + live preview).

### Preset rooms → room types

Drawn rooms in **Map → Preset room** feed the same stamp pipeline as `src/data/roomTemplates.js`:

1. Set **`roomType`** on the preset (spawn, waypoint, hatch, vault, breach, boss, biome specials, quest helpers, or `normal`).
2. If `roomType` is omitted, the generator **infers** it from the preset name (e.g. `armory` → `overgrown_armory`, `spawn` → `spawn`).
3. Mark **doorway** tiles on edges, optional container/prop/enemy/spawn markers, per-biome weights, min/max count, rotate/flip.
4. Export/import of the override layer carries `presetRooms` so multiplayer hosts share them via the `start` message (`genOverrides` + `presetRooms`).

### Gen tab

- **Rooms (default)** for all biomes: templates + editor presets, edge spawn room (1–2 doors), 2–3-wide hallways that never carve room walls except doorways, special rooms, waypoint/hatch rooms, reachability checks.
- **Caves (fallback)** remains available as an editor option (legacy CA generator).
- Sliders: room count, size ranges, hallway width, loop chance, special/weapon container chances, vault/breach counts, etc.

Generation defaults **do** change gameplay (rooms-default, new extracts/containers/quests). Host `genOverrides` **and** `presetRooms` are sent in the multiplayer `start` message so maps match on every peer.
