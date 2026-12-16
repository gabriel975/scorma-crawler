# Scorma Crawler

Top-down pixel-art extraction crawler for the browser. Bring a loadout down into procedural caves, loot, breach, unlock vaults, and extract — or die and keep only what’s in your Safe Pocket.

**Play:** [https://gabriel975.github.io/scorma-crawler/](https://gabriel975.github.io/scorma-crawler/)

Stack: Phaser 3 + Vite. Multiplayer is peer-to-peer WebRTC via PeerJS (room codes, host-authoritative, up to 4 players). Progress saves in `localStorage`.

## Controls

| Input | Action |
|-------|--------|
| **WASD** / arrows | Move |
| **Mouse** | Aim |
| **Left click** | Fire / cast |
| **Right click** or **F** | Melee (hold **F** on cracked walls to breach) |
| **Shift** | Sprint (noisy, drains stamina) |
| **Space** | Dodge |
| **E** | Interact (loot, doors, generator, extracts, revive) |
| **Hold Q** | Consumable / trap radial wheel |
| **R** | Reload |
| **1 / 2** | Swap primary / secondary |
| **Tab** | Raid inventory |
| **M** | Full map |
| **Esc** | Pause (solo) / menu (multiplayer) |

## How to play

1. **Title → Stash.** Take the free starter kit once, or build a loadout from stash gear.
2. **Deploy** solo into Collapsing Mines, Overgrown Roots, or Ancient Tombs — or **Host a room** / **Join** with a 5-character code.
3. In the raid: manage noise and light, open crates/chests, breach cracked rooms, unlock vaults with map-specific keys, power the lift, and extract via hatch / lift / waypoint.
4. **Extract** to keep bag loot (auto-stashed) and equipped gear. **Die** and everything drops except the Safe Pocket.
5. Between raids: Trader, Crafting, Attributes, and Field Journal (codex + lore).

Solo deaths are instant at 0 HP. Squads can revive downed teammates; rivals on other team colors can PvP and loot bodies.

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
- **Preset rooms (Map tab → Preset room):** author named irregular room stamps (paint tiles, place containers/props/enemies/spawns), mark doorway tiles on edges, set per-biome spawn weights, min/max count, and allow rotate/flip. Stored in the override layer and included in export.
- **Gen tab mode:** **Caves (current)** (default — identical to the original CA generator) vs **Rooms** (scatter presets + procedural fillers at non-grid positions with padding, connect doorways with straight/L/winding corridors of variable width, optional loops, guaranteed connectivity; vaults/boss/extracts/spawns still placed). Sliders for room count, filler sizes, corridor style weights, width, loop chance, spacing; preview updates live.
- Generation and rules defaults are unchanged unless you edit them; the same seed still produces the same map with empty overrides (caves mode). Host `genOverrides` **and** `presetRooms` are sent in the multiplayer `start` message so rooms-mode maps match on every peer.
