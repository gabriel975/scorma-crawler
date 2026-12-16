# Scorma Crawler

Top-down pixel-art extraction crawler for the browser. Bring a loadout into procedural **room-and-hallway** dungeons, loot, force jammed doors, complete the map quest, and extract — or die and keep only what’s in your Safe Pocket.

**Play:** [https://gabriel975.github.io/scorma-crawler/](https://gabriel975.github.io/scorma-crawler/)

Stack: Phaser 3 + Vite. Multiplayer is peer-to-peer WebRTC via PeerJS (room codes, host-authoritative, up to 4 players). Progress saves in `localStorage`.

## Controls

| Input | Action |
|-------|--------|
| **WASD** / arrows | Move |
| **Mouse** | Aim |
| **Left click** | Fire / cast |
| **Right click** or **F** | Melee |
| **Hold E + melee** | Force a jammed door (loud) |
| **Shift** | Sprint (noisy, drains stamina) |
| **Space** | Dodge |
| **E** | Interact (loot, doors, quest objects, extracts, revive) |
| **Hold Q** | Consumable / trap radial wheel |
| **R** | Reload |
| **1 / 2** | Swap primary / secondary |
| **Tab** | Raid inventory |
| **M** | Full map |
| **Esc** | Pause (solo) / menu (multiplayer) |

## How to play

1. **Title → Stash.** Take the free starter kit once, or build a loadout from stash gear.
2. **Deploy** solo into Collapsing Mines, Overgrown Roots, or Ancient Tombs — or **Host a room** / **Join** with a 5-character code.
3. In the raid: manage noise and light, open containers, force jammed doors, unlock vaults with map-specific keys, progress the biome quest, and extract via **waypoint** (loud countdown) or **escape hatch** (needs a Hatch Key; opens 30s for anyone).
4. **Extract** to keep bag loot (auto-stashed) and equipped gear. **Die** and everything drops except the Safe Pocket.
5. Between raids: Trader, Crafting, Attributes, and Field Journal (codex + lore).

Solo deaths are instant at 0 HP. Squads can revive downed teammates; rivals on other team colors can PvP and loot bodies.

### Quests (every raid)

- **Mines — Restart the Ore Line:** flip 3 power switches (loud). Reward cart appears in the Foreman’s Office.
- **Roots — Feed the Heart:** collect 3 Heart Seeds (nests/pods), plant them at the Heart Tree. Reward pod; rarely (~12%) includes **Heartbloom** (2 HP/s for 60s).
- **Tombs — Light the Seals:** press 3 seal plates in the order shown on a plaque. Wrong press wakes enemies and resets. Correct order unlocks the Reliquary inner vault.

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
