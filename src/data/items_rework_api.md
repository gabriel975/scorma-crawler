# Items rework API expected by systems (worktree)

Systems in this worktree are written against the locked Item & Weapon Rework IDs.
`src/data/items.js` and `src/data/recipes.js` are owned by the items agent.

If those files have not landed yet, systems tolerate missing defs (`ITEMS[id]` guards,
`safeMake` in loot, save remap that keeps an old id until the new def exists).

## Locked IDs

Guns: `gun_scrap_smg`, `gun_rusty_carbine`, `gun_iron_slugger`, `gun_service_pistol`, `gun_repulsor`, `gun_trench_smg`, `gun_twin_fang`, `gun_tri_shot`, `gun_vanguard`, `gun_inferno`, `gun_riot`, `gun_thumper`, `gun_vulcan`, `gun_skewer`, `gun_ricochet`, `gun_harpoon`

Magic: `magic_firebolt`, `magic_gust`, `magic_bog`, `magic_fireball`, `magic_arc_bolt`, `magic_aegis`, `magic_mire`, `magic_jolt`, `magic_shatter`, `magic_siphon`, `magic_seeker`, `magic_nova`, `magic_chain`, `magic_chrono`, `magic_veil`, `magic_quake`, `magic_charm`, `magic_dash`

Loadouts: `kit_basic` (Free Loadout), `kit_{shadow|heavy|arcane|scout|medic|gunner}_{0-4}`, `kit_phantom`, `kit_archmage`

Shields: `shield_core_0..4`, `shield_regen_0/1`, `shield_reactive_0/1`, `shield_aegis_0/1`, `shield_phase`

Ammo: `ammo_light` / `shell` / `rifle` / `heavy` / `fuel` / `grenade`

Keys: `key_supply`, `key_hatch`, `key_armory`, `key_arcane`, `key_boss` (+ `map`), `key_master` (`uses: 3`)

Drones: `drone_epic`, `drone_legendary`; `drone_mod_*`; `drone_att_*`; `drone_matt_*`

## Exports systems read

- `ITEMS`, `makeItem`, `itemDef`, `itemName`, `itemValue`, `gunStats`, `magicStats`, `allItemsOfType`, `CROWBAR_ID`, `NAKED_BAG_SLOTS`
- `traderBuyPrice(def, qty)` — trader buy ~1.5×; systems fall back to `value * 1.5` if missing
- `materialChainCost` — economy tests; not required to boot systems
- `ITEM_ID_ALIASES` — save v3 remap (plus fallbacks such as `key_vault` → `key_boss`)
- `canAttachMod` — wrapped by `src/systems/modUi.js` with ammo / Twin Fang / drone checks

## Fields systems read

- Gun: `gunType` (`smg|carbine|shotgun|pistol|dual_pistol|burst|marksman|flamer|auto_shotgun|launcher|minigun|railgun|ricochet|harpoon`), `slots`, `stats.ammo`
- Twin Fang: independent `mods` / `modsR` arrays
- Magic: `spell` (falls back to legacy `school`), `runeSlots`
- Loadout: `slots`, `weightCap`, `quickUse`, `quickUseBonus`, `safeSlots`, `maxShieldTier`, `bonus` (`ammoWeight`, `healUseSpeed`, `reload`, `spellCd`, …)
- Shield: `capacity`, `shieldTier`, `shieldFamily`
- Key: `map`, `uses`
- Drone: `moduleSlots`, `attachSlots`, instance `hp` / `modules` / `attachments`

Inventory overlays Free Loadout to **6 slots / 12 wt / 3 quick / 0 safe** even if a legacy `kit_basic` still says 8 slots.
`SAFE_SLOTS` includes `safe3`. `SLOT_NAMES.kit` is `'Loadout'`.
