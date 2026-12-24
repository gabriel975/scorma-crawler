# Items & Weapons Reference

Archive generated from live data in `src/data/items.js`, `src/data/armor.js`, and `src/data/recipes.js` (Armor System Rework).

- **Total items:** 443
- **Total recipes:** 297 (182 unlocked by default, **115** Blueprint-gated)

## Counts by type

| Type | Count |
|---|---:|
| `ammo` | 6 |
| `armor` | 51 |
| `blueprint` | 115 |
| `consumable` | 12 |
| `drone` | 2 |
| `drone_attach` | 13 |
| `drone_mod_attach` | 16 |
| `drone_module` | 6 |
| `gem` | 18 |
| `gun` | 16 |
| `key` | 6 |
| `kit` | 33 |
| `lore` | 1 |
| `magic` | 18 |
| `material` | 24 |
| `melee` | 1 |
| `mod` | 66 |
| `rune` | 38 |
| `tool` | 1 |

## Counts by tier

| Tier | Count |
|---|---:|
| Common | 42 |
| Uncommon | 71 |
| Rare | 78 |
| Epic | 165 |
| Legendary | 71 |
| Special | 16 |

## Weapons — Guns (16)

| ID | Name | Tier | Role | Type | Ammo | DMG | RoF | Mag | Reload | Spread | Range | AP | Knock | Mechanics | Slots | Value |
|---|---|---|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---|---|---:|
| `gun_scrap_smg` | Scrap SMG | Common | Close-range spray | smg | light | 6 | 9 | 16 | 1.5 | 16 | 150 | 0 | 40 | — | barrel, magazine, stock, grip | 468 |
| `gun_rusty_carbine` | Rusty Carbine | Common | Mid-range workhorse | carbine | rifle | 13 | 4.5 | 20 | 1.8 | 5 | 240 | 0 | 50 | — | barrel, magazine, stock, grip | 468 |
| `gun_iron_slugger` | Iron Slugger | Common | Slow, hard-hitting | heavy | heavy | 34 | 0.9 | 4 | 3.2 | 4 | 210 | 0.25 | 140 | — | barrel, stock | 630 |
| `gun_service_pistol` | Service Pistol | Uncommon | Sidearm | pistol | light | 16 | 4.5 | 12 | 1.1 | 3.5 | 200 | 0 | 55 | — | barrel, magazine, grip | 1071 |
| `gun_repulsor` | Repulsor Shotgun | Uncommon | Control / knockback | shotgun | shell | 5×3 | 0.6 | 4 | 2 | 22 | 110 | 0 | 280 | — | barrel, magazine, stock, grip | 1395 |
| `gun_trench_smg` | Trench SMG | Uncommon | Controlled automatic | smg | light | 9 | 6.5 | 24 | 1.5 | 7 | 185 | 0 | 45 | — | barrel, magazine, stock, grip | 1071 |
| `gun_twin_fang` | Twin Fang Pistols | Rare | Consistent pressure | dual_pistol | light | 13 | 7 | 18 | 1.9 | 5 | 195 | 0 | 50 | — | barrel_l, magazine_l, grip_l, barrel_r, magazine_r, grip_r | 3780 |
| `gun_tri_shot` | Tri-Shot Rifle | Rare | Burst fire | burst | rifle | 14 | 1.8 | 24 | 1.8 | 3 | 255 | 0.15 | 55 | burst 3 | barrel, magazine, stock, grip | 3285 |
| `gun_vanguard` | Vanguard Rifle | Rare | Precision | marksman | rifle | 24 | 3.2 | 12 | 1.7 | 0.5 | 300 | 0.25 | 60 | — | barrel, magazine, stock, grip | 3285 |
| `gun_inferno` | Inferno Torch | Epic | Sustained pressure | flamer | fuel | 5 | 12 | 45 | 2.5 | 12 | 95 | 0 | 10 | burn | magazine | 5616 |
| `gun_riot` | Riot Sweeper | Epic | Close-range clear | auto_shotgun | shell | 4×5 | 3.2 | 10 | 2.2 | 18 | 115 | 0 | 120 | — | barrel, magazine, stock, grip | 7020 |
| `gun_thumper` | Thumper Launcher | Epic | Group clear / area denial | launcher | grenade | 58 | 0.8 | 3 | 2.7 | 3 | 220 | 0.25 | 220 | explosive r48 | magazine, stock | 5688 |
| `gun_vulcan` | Vulcan Minigun | Legendary | Sustained fire | minigun | rifle | 10 | 14 | 60 | 3.5 | 9 | 230 | 0.15 | 40 | spinUp 1.2s | barrel, magazine, grip | 12708 |
| `gun_skewer` | Skewer Railgun | Legendary | Line piercing | railgun | heavy | 78 | 0.35 | 3 | 3 | 0 | 360 | 0.6 | 100 | charge 1.1s, pierce | barrel, stock, grip | 14310 |
| `gun_ricochet` | Ricochet Rifle | Special | Ricochet | ricochet | rifle | 32 | 3.5 | 12 | 1.9 | 1 | 320 | 0.2 | 55 | bounces 3, **dropOnly** | barrel, magazine, stock, grip | 21465 |
| `gun_harpoon` | Harpoon Grapple | Special | Pull / displacement | harpoon | heavy | 36 | 0.8 | 4 | 2.2 | 1 | 230 | 0.15 | 40 | pull, **dropOnly** | barrel, stock, grip | 21465 |

## Weapons — Magic (18)

Rune slots by tier: Common 1 · Uncommon/Rare 2 · Epic/Legendary 3 · Special 4.

| ID | Name | Tier | Element | DMG | Mana | Cast | CD | Range | Mechanics | Value |
|---|---|---|---|---:|---:|---:|---:|---:|---|---:|
| `magic_firebolt` | Firebolt | Common | fire | 16 | 8 | 0.2 | 0.55 | 200 | Basic firebolt. The only damage spell in Common magic. | 450 |
| `magic_gust` | Gust Wand | Common | arcane | 0 | 10 | 0.15 | 1.6 | 120 | knock 280; slow 0.35/3s; Pushes enemies back. No damage; slows after. | 450 |
| `magic_bog` | Bog Hex | Common | nature | 0 | 14 | 0.25 | 3.5 | 160 | slow 0.4/4s; r50; Slows enemies in an area. | 612 |
| `magic_fireball` | Fireball | Uncommon | fire | 22 | 14 | 0.3 | 1.2 | 200 | r36; Bursts into a small explosion on impact. | 1206 |
| `magic_arc_bolt` | Arc Bolt | Uncommon | lightning | 28 | 14 | 0.15 | 1.1 | 220 | instant; Instant single-target lightning. Does not chain. | 1332 |
| `magic_aegis` | Aegis Wall | Uncommon | arcane | 0 | 16 | 0.15 | 5.5 | 90 | wall 1s; Blocks projectiles for 1s. | 2097 |
| `magic_mire` | Mire Cloud | Rare | nature | 6 | 18 | 0.25 | 3.5 | 170 | r45; DoT; dur 3s; Lingers and ticks poison damage. | 2052 |
| `magic_jolt` | Jolt Spark | Rare | lightning | 12 | 16 | 0.15 | 2.8 | 185 | stun 0.8s; Briefly stuns one enemy. | 2259 |
| `magic_shatter` | Shatter Ward | Rare | arcane | 0 | 20 | 0.15 | 7 | 0 | absorb 1 hit/4s; Absorbs the next attack, then breaks. | 2709 |
| `magic_siphon` | Siphon Tome | Epic | void | 28 | 24 | 2 | 5.5 | 140 | channel; heal 18; Channel life from one enemy into you. | 6840 |
| `magic_seeker` | Seeker Staff | Epic | arcane | 36 | 20 | 0.3 | 1.5 | 220 | homing 1.2; Slow homing orb. | 6795 |
| `magic_nova` | Nova Pulse | Epic | arcane | 32 | 22 | 0.2 | 4.5 | 0 | knock 200; r75; Ring burst from your feet. | 6930 |
| `magic_chain` | Chain Lightning | Legendary | lightning | 42 | 28 | 0.25 | 2.4 | 210 | chain 4; Jumps across 4 enemies; -20% damage per jump. | 18828 |
| `magic_chrono` | Chrono Field | Legendary | arcane | 0 | 30 | 0.2 | 10 | 0 | slow 0.5; r85; dur 3.5s; Halves enemy speed, attack rate, and projectiles in area. | 19953 |
| `magic_veil` | Veil of Shadows | Legendary | void | 0 | 26 | 0.15 | 12 | 0 | dur 5s; invis trues; Invisible for 5s; cannot attack while active. | 22878 |
| `magic_quake` | Quake | Special | earth | 48 | 34 | 0.35 | 8 | 0 | slow 0.35/4s; r90; **dropOnly**; Cracks the floor; leaves rough terrain. | 34317 |
| `magic_charm` | Charm | Special | arcane | 0 | 32 | 0.25 | 11 | 200 | dur 5s; **dropOnly**; Forces one enemy to attack allies for 5s. | 34317 |
| `magic_dash` | Dash Trail | Special | arcane | 0 | 24 | 0.05 | 6.5 | 120 | slow 0.45/3.5s; dash; **dropOnly**; Dash that leaves a slowing trail. | 34317 |

## Melee

| ID | Name | DMG | Swing | Reach | Breach | Knock | Notes |
|---|---|---:|---:|---:|---:|---:|---|
| `melee_crowbar` | Rusty Crowbar | 14 | 0.45 | 22 | 1 | 120 | Fixed / always carried; unsellable; value 0 |

## Attachments (mods)

Total: **66**. Slots via `modType`: barrel / magazine / stock / grip. Magazines gated by ammo types.

| ID | Name | Tier | Slot | Effects | Desc | Value |
|---|---|---|---|---|---|---:|
| `mod_suppressor_0` | Suppressor | Common | barrel | noise=-0.2, range=-0.05 | 20% noise · 5% range | 270 |
| `mod_suppressor_1` | Improved Suppressor | Uncommon | barrel | noise=-0.4, range=-0.1 | 40% noise · 10% range | 882 |
| `mod_suppressor_2` | Advanced Suppressor | Rare | barrel | noise=-0.6, range=-0.15 | 60% noise · 15% range | 2772 |
| `mod_suppressor_3` | Elite Suppressor | Epic | barrel | noise=-0.8, range=-0.2 | 80% noise · 20% range | 6822 |
| `mod_compensator_0` | Compensator | Common | barrel | spread=-0.2 | 20% spread | 270 |
| `mod_compensator_1` | Improved Compensator | Uncommon | barrel | spread=-0.35 | 35% spread | 792 |
| `mod_compensator_2` | Advanced Compensator | Rare | barrel | spread=-0.55 | 55% spread | 2682 |
| `mod_compensator_3` | Elite Compensator | Epic | barrel | spread=-0.75 | 75% spread | 6732 |
| `mod_extended_barrel_0` | Extended Barrel | Common | barrel | range=0.1, speed=0.05 | +10% range · +5% projectile speed | 270 |
| `mod_extended_barrel_1` | Improved Extended Barrel | Uncommon | barrel | range=0.15, speed=0.05 | +15% range · +5% projectile speed | 792 |
| `mod_extended_barrel_2` | Advanced Extended Barrel | Rare | barrel | range=0.2, speed=0.05 | +20% range · +5% projectile speed | 2682 |
| `mod_extended_barrel_3` | Elite Extended Barrel | Epic | barrel | range=0.25, speed=0.05 | +25% range · +5% projectile speed | 6732 |
| `mod_rifled_bore` | Rifled Bore | Epic | barrel | dmg=0.15, ap=0.15 | +15% damage · +15% armor pierce | 4050 |
| `mod_ext_light_0` | Extended Light Mag | Uncommon | magazine | magFlat=8; ammo light | +8 ammo capacity | 666 |
| `mod_ext_light_1` | Improved Extended Light Mag | Rare | magazine | magFlat=12; ammo light | +12 ammo capacity | 2556 |
| `mod_ext_light_2` | Advanced Extended Light Mag | Epic | magazine | magFlat=16; ammo light | +16 ammo capacity | 6606 |
| `mod_ext_medium_0` | Extended Medium Mag | Uncommon | magazine | magFlat=4; ammo rifle | +4 ammo capacity | 666 |
| `mod_ext_medium_1` | Improved Extended Medium Mag | Rare | magazine | magFlat=8; ammo rifle | +8 ammo capacity | 2556 |
| `mod_ext_medium_2` | Advanced Extended Medium Mag | Epic | magazine | magFlat=12; ammo rifle | +12 ammo capacity | 6606 |
| `mod_speed_light_0` | Speed Light Mag | Uncommon | magazine | reload=-0.1; ammo light | +10% reload speed | 666 |
| `mod_speed_light_1` | Improved Speed Light Mag | Rare | magazine | reload=-0.25; ammo light | +25% reload speed | 2556 |
| `mod_speed_light_2` | Advanced Speed Light Mag | Epic | magazine | reload=-0.4; ammo light | +40% reload speed | 6606 |
| `mod_speed_medium_0` | Speed Medium Mag | Uncommon | magazine | reload=-0.1; ammo rifle | +10% reload speed | 666 |
| `mod_speed_medium_1` | Improved Speed Medium Mag | Rare | magazine | reload=-0.18; ammo rifle | +18% reload speed | 2556 |
| `mod_speed_medium_2` | Advanced Speed Medium Mag | Epic | magazine | reload=-0.25; ammo rifle | +25% reload speed | 6606 |
| `mod_ext_shell_0` | Extended Shell Tube | Uncommon | magazine | magFlat=2; ammo shell | +2 shell capacity | 666 |
| `mod_ext_shell_1` | Improved Extended Shell Tube | Rare | magazine | magFlat=4; ammo shell | +4 shell capacity | 2556 |
| `mod_ext_shell_2` | Advanced Extended Shell Tube | Epic | magazine | magFlat=6; ammo shell | +6 shell capacity | 6606 |
| `mod_speed_shell_0` | Speed Shell Loader | Uncommon | magazine | reload=-0.12; ammo shell | +12% reload speed | 666 |
| `mod_speed_shell_1` | Improved Speed Shell Loader | Rare | magazine | reload=-0.22; ammo shell | +22% reload speed | 2556 |
| `mod_speed_shell_2` | Advanced Speed Shell Loader | Epic | magazine | reload=-0.35; ammo shell | +35% reload speed | 6606 |
| `mod_ext_fuel_0` | Extended Fuel Tank | Uncommon | magazine | magFlat=15; ammo fuel | +15 fuel capacity | 954 |
| `mod_ext_fuel_1` | Improved Extended Fuel Tank | Rare | magazine | magFlat=30; ammo fuel | +30 fuel capacity | 2844 |
| `mod_ext_fuel_2` | Advanced Extended Fuel Tank | Epic | magazine | magFlat=45; ammo fuel | +45 fuel capacity | 6894 |
| `mod_press_fuel_0` | Pressurized Fuel Tank | Uncommon | magazine | reload=-0.15, range=0.1; ammo fuel | +15% reload · +10% flame range | 954 |
| `mod_press_fuel_1` | Improved Pressurized Fuel Tank | Rare | magazine | reload=-0.25, range=0.18; ammo fuel | +25% reload · +18% flame range | 2844 |
| `mod_press_fuel_2` | Advanced Pressurized Fuel Tank | Epic | magazine | reload=-0.35, range=0.25; ammo fuel | +35% reload · +25% flame range | 6894 |
| `mod_ext_grenade_0` | Extended Grenade Drum | Uncommon | magazine | magFlat=1; ammo grenade | +1 grenade capacity | 666 |
| `mod_ext_grenade_1` | Improved Extended Grenade Drum | Rare | magazine | magFlat=2; ammo grenade | +2 grenade capacity | 2556 |
| `mod_ext_grenade_2` | Advanced Extended Grenade Drum | Epic | magazine | magFlat=3; ammo grenade | +3 grenade capacity | 6606 |
| `mod_speed_grenade_0` | Speed Grenade Loader | Uncommon | magazine | reload=-0.1; ammo grenade | +10% reload speed | 666 |
| `mod_speed_grenade_1` | Improved Speed Grenade Loader | Rare | magazine | reload=-0.2; ammo grenade | +20% reload speed | 2556 |
| `mod_speed_grenade_2` | Advanced Speed Grenade Loader | Epic | magazine | reload=-0.3; ammo grenade | +30% reload speed | 6606 |
| `mod_stabilizer_0` | Stabilizer Stock | Common | stock | recoil=-0.15 | 15% recoil | 270 |
| `mod_stabilizer_1` | Improved Stabilizer Stock | Uncommon | stock | recoil=-0.25 | 25% recoil | 792 |
| `mod_stabilizer_2` | Advanced Stabilizer Stock | Rare | stock | recoil=-0.35 | 35% recoil | 2682 |
| `mod_stabilizer_3` | Elite Stabilizer Stock | Epic | stock | recoil=-0.5 | 50% recoil | 6732 |
| `mod_heavy_stock_0` | Heavy Stock | Uncommon | stock | moveSpread=-0.2, moveSpeed=-0.05 | 20% spread while moving · -5% move speed | 666 |
| `mod_heavy_stock_1` | Improved Heavy Stock | Rare | stock | moveSpread=-0.3, moveSpeed=-0.05 | 30% spread while moving · -5% move speed | 2556 |
| `mod_heavy_stock_2` | Advanced Heavy Stock | Epic | stock | moveSpread=-0.4, moveSpeed=-0.05 | 40% spread while moving · -5% move speed | 6606 |
| `mod_bump_stock` | Bump Stock | Legendary | stock | rof=0.25, recoil=0.2 | +25% fire rate · +20% recoil | 10440 |
| `mod_vertical_0` | Vertical Foregrip | Common | grip | spread=-0.15, recoil=-0.15 | 15% spread & recoil | 270 |
| `mod_vertical_1` | Improved Vertical Foregrip | Uncommon | grip | spread=-0.25, recoil=-0.25 | 25% spread & recoil | 792 |
| `mod_vertical_2` | Advanced Vertical Foregrip | Rare | grip | spread=-0.35, recoil=-0.35 | 35% spread & recoil | 2682 |
| `mod_vertical_3` | Elite Vertical Foregrip | Epic | grip | spread=-0.45, recoil=-0.45 | 45% spread & recoil | 6732 |
| `mod_tactical_0` | Tactical Grip | Uncommon | grip | reload=-0.08, recoil=-0.1 | +8% reload · -10% recoil | 666 |
| `mod_tactical_1` | Improved Tactical Grip | Rare | grip | reload=-0.14, recoil=-0.1 | +14% reload · -10% recoil | 2556 |
| `mod_tactical_2` | Advanced Tactical Grip | Epic | grip | reload=-0.2, recoil=-0.1 | +20% reload · -10% recoil | 6606 |
| `mod_angled_0` | Angled Grip | Common | grip | recoilRecovery=-0.15, charge=-0.15 | 15% recoil recovery & charge/spin-up | 270 |
| `mod_angled_1` | Improved Angled Grip | Uncommon | grip | recoilRecovery=-0.25, charge=-0.25 | 25% recoil recovery & charge/spin-up | 792 |
| `mod_angled_2` | Advanced Angled Grip | Rare | grip | recoilRecovery=-0.35, charge=-0.35 | 35% recoil recovery & charge/spin-up | 2682 |
| `mod_angled_3` | Elite Angled Grip | Epic | grip | recoilRecovery=-0.45, charge=-0.45 | 45% recoil recovery & charge/spin-up | 6732 |
| `mod_arcane_barrel` | Arcane Barrel | Special | barrel | arcaneBurn=8, speed=0.15, bounceBonus=1; **dropOnly** | Hits apply arcane burn (+8 over 2s) · +15% projectile speed · +1 bounce on ricochet | 15660 |
| `mod_mana_siphon` | Mana-Siphon Mag | Special | magazine | manaOnHit=3, manaReloadBoost=0.4, manaReloadCost=10; ammo rifle; **dropOnly** | Each hit restores 3 mana · reload spends 10 mana for +40% reload | 15660 |
| `mod_phase_stock` | Phase Stock | Special | stock | fireMoveSpeed=0.15, recoil=-0.25; **dropOnly** | +15% move speed while firing · -25% recoil | 15660 |
| `mod_runic_grip` | Runic Grip | Special | grip | everyNth=3, empowerDmg=0.35, empowerSlow=0.2; **dropOnly** | Every 3rd shot empowered (+35% dmg & brief slow) | 15660 |

## Runes

Total: **38** (core / tradeoff / chase).

| ID | Name | Tier | Kind | Effects | Desc | Value |
|---|---|---|---|---|---|---:|
| `rune_power_0` | Rune of Power | Common | core | dmg=0.05 | +5% spell damage | 342 |
| `rune_power_1` | Greater Rune of Power | Uncommon | core | dmg=0.1 | +10% spell damage | 882 |
| `rune_power_2` | Major Rune of Power | Rare | core | dmg=0.15 | +15% spell damage | 2088 |
| `rune_power_3` | Prime Rune of Power | Epic | core | dmg=0.2 | +20% spell damage | 5499 |
| `rune_efficiency_0` | Rune of Efficiency | Common | core | mana=-0.05 | 5% mana cost | 342 |
| `rune_efficiency_1` | Greater Rune of Efficiency | Uncommon | core | mana=-0.1 | 10% mana cost | 882 |
| `rune_efficiency_2` | Major Rune of Efficiency | Rare | core | mana=-0.15 | 15% mana cost | 2088 |
| `rune_efficiency_3` | Prime Rune of Efficiency | Epic | core | mana=-0.2 | 20% mana cost | 5499 |
| `rune_haste_0` | Rune of Haste | Common | core | cast=-0.05, cooldown=-0.05 | 5% cooldown & cast | 342 |
| `rune_haste_1` | Greater Rune of Haste | Uncommon | core | cast=-0.09, cooldown=-0.09 | 9% cooldown & cast | 882 |
| `rune_haste_2` | Major Rune of Haste | Rare | core | cast=-0.13, cooldown=-0.13 | 13% cooldown & cast | 2088 |
| `rune_haste_3` | Prime Rune of Haste | Epic | core | cast=-0.18, cooldown=-0.18 | 18% cooldown & cast | 5499 |
| `rune_reach_0` | Rune of Reach | Common | core | range=0.08 | +8% spell range | 342 |
| `rune_reach_1` | Greater Rune of Reach | Uncommon | core | range=0.14 | +14% spell range | 882 |
| `rune_reach_2` | Major Rune of Reach | Rare | core | range=0.2 | +20% spell range | 2088 |
| `rune_reach_3` | Prime Rune of Reach | Epic | core | range=0.28 | +28% spell range | 5499 |
| `rune_duration_0` | Rune of Duration | Common | core | duration=0.1 | +10% effect duration | 342 |
| `rune_duration_1` | Greater Rune of Duration | Uncommon | core | duration=0.18 | +18% effect duration | 882 |
| `rune_duration_2` | Major Rune of Duration | Rare | core | duration=0.26 | +26% effect duration | 2088 |
| `rune_duration_3` | Prime Rune of Duration | Epic | core | duration=0.35 | +35% effect duration | 5499 |
| `rune_expansion_0` | Rune of Expansion | Common | core | radius=0.08 | +8% AoE radius | 342 |
| `rune_expansion_1` | Greater Rune of Expansion | Uncommon | core | radius=0.14 | +14% AoE radius | 882 |
| `rune_expansion_2` | Major Rune of Expansion | Rare | core | radius=0.2 | +20% AoE radius | 2088 |
| `rune_expansion_3` | Prime Rune of Expansion | Epic | core | radius=0.28 | +28% AoE radius | 5499 |
| `rune_echo` | Rune of Echo | Legendary | chase | echo=0.12 | 12% chance to double-cast for free | 9612 |
| `rune_overcharge` | Rune of Overcharge | Legendary | chase | dmg=0.25, mana=0.2 | +25% spell damage · +20% mana cost | 9612 |
| `rune_siphoning` | Rune of Siphoning | Special | chase; **dropOnly** | manaRefund=0.12 | Spell hits refund 12% of mana cost | 14418 |
| `rune_splitting` | Rune of Splitting | Special | chase; **dropOnly** | split=1, splitDmg=-0.1 | Projectile spells fire +1 extra projectile (-10% dmg each) | 14418 |
| `rune_drift` | Drift Rune | Uncommon | tradeoff | range=0.25, speed=-0.2 | +25% range · -20% projectile speed | 891 |
| `rune_blitz` | Blitz Rune | Uncommon | tradeoff | speed=0.3, range=-0.15 | +30% projectile speed · -15% range | 891 |
| `rune_nova` | Nova Rune | Rare | tradeoff | radius=0.25, dmg=-0.15 | +25% AoE radius · -15% spell damage | 2709 |
| `rune_focus` | Focus Rune | Rare | tradeoff | dmg=0.22, radius=-0.2 | +22% spell damage · -20% AoE radius | 2709 |
| `rune_barrage` | Barrage Rune | Rare | tradeoff | cooldown=-0.2, mana=0.2 | -20% cooldown · +20% mana cost | 2709 |
| `rune_patience` | Patience Rune | Uncommon | tradeoff | mana=-0.22, cooldown=0.2 | -22% mana cost · +20% cooldown | 891 |
| `rune_linger` | Linger Rune | Rare | tradeoff | duration=0.35, cooldown=0.2 | +35% effect duration · +20% cooldown | 2709 |
| `rune_snap` | Snap Rune | Uncommon | tradeoff | cast=-0.25, range=-0.12 | -25% cast time · -12% range | 891 |
| `rune_heavy_spell` | Heavy Spell Rune | Legendary | tradeoff | dmg=0.25, knock=0.25, cast=0.25 | +25% damage & knockback · +25% cast time | 9612 |
| `rune_glass` | Glass Conduit Rune | Legendary | tradeoff | dmg=0.28, mana=-0.12, frailty=0.15, frailtyDur=1.5 | +28% dmg & -12% mana · take +15% dmg for 1.5s after cast | 9612 |

## Loadouts (kits)

Total: **33**.

Shield-tier gating removed — any Loadout can equip any armor class. Legacy “Max shield” column below is unused.

| ID | Name | Tier | Type | Slots | Weight cap | Quick-use | Safe | (legacy) | Bonus | Value |
|---|---|---|---|---:|---:|---:|---:|---:|---|---:|
| `kit_basic` | Free Loadout | Common | basic | 6 | 12 | 3 | 0 | — | — | 0 |
| `kit_shadow_0` | Common Shadow Loadout | Common | shadow | 8 | 16 | 4 | 1 | 1 | {"noise":-0.1} | 468 |
| `kit_shadow_1` | Uncommon Shadow Loadout | Uncommon | shadow | 10 | 21 | 4 | 1 | 2 | {"noise":-0.16} | 1332 |
| `kit_shadow_2` | Rare Shadow Loadout | Rare | shadow | 12 | 26 | 5 | 1 | 3 | {"noise":-0.22} | 3492 |
| `kit_shadow_3` | Epic Shadow Loadout | Epic | shadow | 14 | 31 | 5 | 2 | 4 | {"noise":-0.28} | 9342 |
| `kit_shadow_4` | Legendary Shadow Loadout | Legendary | shadow | 16 | 36 | 6 | 2 | 5 | {"noise":-0.35} | 16812 |
| `kit_heavy_0` | Common Heavy Loadout | Common | heavy | 10 | 20 | 4 | 1 | 1 | {"speed":-0.1,"noise":0.2} | 513 |
| `kit_heavy_1` | Uncommon Heavy Loadout | Uncommon | heavy | 13 | 26 | 4 | 1 | 2 | {"speed":-0.1,"noise":0.2} | 1368 |
| `kit_heavy_2` | Rare Heavy Loadout | Rare | heavy | 16 | 32 | 5 | 1 | 3 | {"speed":-0.1,"noise":0.2} | 3978 |
| `kit_heavy_3` | Epic Heavy Loadout | Epic | heavy | 19 | 38 | 5 | 2 | 4 | {"speed":-0.1,"noise":0.2} | 9198 |
| `kit_heavy_4` | Legendary Heavy Loadout | Legendary | heavy | 22 | 44 | 6 | 2 | 5 | {"speed":-0.1,"noise":0.2} | 16668 |
| `kit_arcane_0` | Common Arcane Loadout | Common | arcane | 8 | 16 | 4 | 1 | 1 | {"mana":10,"manaRegen":0.1} | 468 |
| `kit_arcane_1` | Uncommon Arcane Loadout | Uncommon | arcane | 10 | 21 | 4 | 1 | 2 | {"mana":18,"manaRegen":0.16} | 1404 |
| `kit_arcane_2` | Rare Arcane Loadout | Rare | arcane | 12 | 26 | 5 | 1 | 3 | {"mana":26,"manaRegen":0.24} | 3924 |
| `kit_arcane_3` | Epic Arcane Loadout | Epic | arcane | 14 | 31 | 5 | 2 | 4 | {"mana":34,"manaRegen":0.32} | 9009 |
| `kit_arcane_4` | Legendary Arcane Loadout | Legendary | arcane | 16 | 36 | 6 | 2 | 5 | {"mana":45,"manaRegen":0.4} | 16479 |
| `kit_scout_0` | Common Scout Loadout | Common | scout | 8 | 16 | 4 | 1 | 1 | {"speed":0.03,"stamina":0.1} | 648 |
| `kit_scout_1` | Uncommon Scout Loadout | Uncommon | scout | 10 | 21 | 4 | 1 | 2 | {"speed":0.05,"stamina":0.16} | 1512 |
| `kit_scout_2` | Rare Scout Loadout | Rare | scout | 12 | 26 | 5 | 1 | 3 | {"speed":0.07,"stamina":0.22} | 3672 |
| `kit_scout_3` | Epic Scout Loadout | Epic | scout | 14 | 31 | 5 | 2 | 4 | {"speed":0.09,"stamina":0.28} | 9522 |
| `kit_scout_4` | Legendary Scout Loadout | Legendary | scout | 16 | 36 | 6 | 2 | 5 | {"speed":0.11,"stamina":0.35} | 16992 |
| `kit_medic_0` | Common Medic Loadout | Common | medic | 8 | 16 | 4 | 1 | 1 | {"healUse":0.08} | 504 |
| `kit_medic_1` | Uncommon Medic Loadout | Uncommon | medic | 10 | 21 | 4 | 1 | 2 | {"healUse":0.12} | 1530 |
| `kit_medic_2` | Rare Medic Loadout | Rare | medic | 12 | 26 | 5 | 1 | 3 | {"healUse":0.16} | 3888 |
| `kit_medic_3` | Epic Medic Loadout | Epic | medic | 14 | 31 | 5 | 2 | 4 | {"healUse":0.2} | 8118 |
| `kit_medic_4` | Legendary Medic Loadout | Legendary | medic | 16 | 36 | 6 | 2 | 5 | {"healUse":0.25} | 15588 |
| `kit_gunner_0` | Common Gunner Loadout | Common | gunner | 8 | 16 | 4 | 1 | 1 | {"reload":0.04,"ammoWeight":-0.15} | 396 |
| `kit_gunner_1` | Uncommon Gunner Loadout | Uncommon | gunner | 10 | 21 | 4 | 1 | 2 | {"reload":0.06,"ammoWeight":-0.22} | 1332 |
| `kit_gunner_2` | Rare Gunner Loadout | Rare | gunner | 12 | 26 | 5 | 1 | 3 | {"reload":0.08,"ammoWeight":-0.3} | 4032 |
| `kit_gunner_3` | Epic Gunner Loadout | Epic | gunner | 14 | 31 | 5 | 2 | 4 | {"reload":0.1,"ammoWeight":-0.38} | 10062 |
| `kit_gunner_4` | Legendary Gunner Loadout | Legendary | gunner | 16 | 36 | 6 | 2 | 5 | {"reload":0.13,"ammoWeight":-0.45} | 17532 |
| `kit_phantom` | Phantom Loadout | Special | phantom; **dropOnly** | 18 | 40 | 7 | 3 | 6 | {"noise":-0.5,"speed":0.12} | 26298 |
| `kit_archmage` | Archmage Loadout | Special | archmage; **dropOnly** | 18 | 40 | 7 | 3 | 6 | {"mana":60,"manaRegen":0.5,"spellCd":-0.08} | 26298 |

## Armor (51 pieces / 17 sets)

Helmet + Vest + Boots. Damage reduction `DR = min(65%, DEF / (DEF + 100))`. Durability wears in raids (0 = no DEF/stats/gems; Stash repair only; wear blends post-DR taken so tanks pay less on mitigated hits). Sockets by rarity: Common/Uncommon 0, Rare 1, Epic/Legendary/Special 2. Free Loadout equips the Scrap 3-piece set. Source: `src/data/armor.js` / `src/systems/defense.js`.

### Sets & 3-piece bonuses

| Set | Class | Rarity | 3-piece bonus |
|---|---|---|---|
| Scrap | Starter | Common | +4 DEF |
| Ironclad | Tank | Uncommon | +6 DEF, +5 max HP, +10% knockback resistance |
| Pathfinder | Ranger | Uncommon | +5% weapon damage, +3% crit chance |
| Scavenger | Engineer | Uncommon | Drone +10% damage, −10% container open time |
| Ravager | Berserker | Rare | +8% weapon damage, +3% lifesteal |
| Arcanist | Mage | Rare | +12% spell damage, +15 max mana, +4% CDR |
| Field Medic | Healer | Rare | +10% Healing Power, +10% revive speed |
| Shadowstep | Assassin | Rare | +10% crit damage, +4% move speed |
| Juggernaut | Tank | Epic | +10 DEF, +10 max HP, +25% knockback resistance |
| Bloodforged | Berserker | Epic | Bloodrage (+1% weapon dmg / 4% missing HP, max +20%) +5% lifesteal |
| Nightblade | Assassin | Epic | Shadow Strike (post-dodge guaranteed crit) +6% move |
| Lifebinder | Healer | Epic | Mending Pulse (heal/revive AoE 15% max HP / 4s, 7s ICD, non-stacking) |
| Deadeye | Ranger | Epic | Marksman's Range (+15% weapon dmg vs >220px) |
| Artificer | Engineer | Epic | Drone Overclock (+20% dmg/HP, −15% module CD, −15% open time) |
| Titan | Tank | Legendary | +15% armor DEF, +15 max HP, knockback/stagger immune |
| Archmage | Mage | Legendary | Arcane Echo (every 4th spell echoed 50%, 25% mana refund) |
| Phase-Weave | Assassin | Special | Phase Step (0.6s invuln +20% move on break/<30% HP, 45s CD) |

### Gemstones (18)

6 types × 3 tiers (Flawed Uncommon / Fine Rare / Perfect Epic): Ruby, Sapphire, Amethyst, Onyx, Emerald, Topaz. Socketable in Stash only; craftable/upgradeable at Workbench from Rune Stone + materials.

## Consumables & throwables

Total: **12** (Shield Cells removed).

| ID | Name | Tier | Desc | Value |
|---|---|---|---|---:|
| `c_bandage` | Bandage | Common | Heals 30 HP over 4s. | 45 |
| `c_medkit` | Medkit | Uncommon | Heals 100 HP (1.5s use). | 459 |
| `c_heartbloom` | Heartbloom | Legendary | Heals 4 HP/s for 60s (240 HP total). | 5868 |
| `c_mana` | Mana Vial | Uncommon | Restores 50 mana. | 149 |
| `c_mana_g` | Greater Mana Flask | Epic | Restores 110 mana · +30% mana regen for 10s. | 1854 |
| `c_stim` | Stim Shot | Uncommon | Full stamina · +20% move speed for 5s. | 243 |
| `c_antidote` | Antidote | Uncommon | Poison / miasma immunity for 30s. | 284 |
| `c_flare` | Flare | Common | Throwable · lights area for 20s; enemies investigate. | 96 |
| `c_frag` | Frag Grenade | Uncommon | Throwable · 55 explosive dmg in 55px radius, loud. | 450 |
| `c_smoke` | Smoke Bomb | Rare | Throwable · blocks sight for 10s. | 414 |
| `c_stun` | Stun Charge | Rare | Throwable · 1.5s stun in 65px radius. | 774 |
| `c_incendiary` | Incendiary Flask | Epic | Throwable · burning floor (10 fire dmg/s for 5s, 55px). | 401 |

## Drones & modules

### `drone` (2)

| ID | Name | Tier | Desc | Value |
|---|---|---|---|---:|
| `drone_epic` | Epic Drone | Epic | Modular drone. 1 module slot · 1 drone attachment slot. Quick-use deploy; dies permanently on destruction. | 9540 |
| `drone_legendary` | Legendary Drone | Legendary | Modular drone. 2 module slots · 2 drone attachment slots. | 28800 |

### `drone_module` (6)

| ID | Name | Tier | Desc | Value |
|---|---|---|---|---:|
| `drone_mod_turret` | Turret Module | Rare | Auto-fires using Rifle Rounds in its ammo slot. | 5760 |
| `drone_mod_medic` | Medic Module | Epic | Heal pulses from loaded healing items; fill bar caps at 150 HP. | 5328 |
| `drone_mod_shield` | Drone Bulwark Module | Epic | While the drone is active, owner gains +20 DEF. | 5940 |
| `drone_mod_scout` | Scout Module | Legendary | Removes fog of war; highlights nearby enemies and loot. | 11565 |
| `drone_mod_collector` | Collector Module | Rare | Auto-picks ground loot into 4 Drone storage slots. | 4185 |
| `drone_mod_zapper` | Arc Zapper Module | Legendary | Zaps nearest enemy for 45 dmg + brief slow/mini-stun; costs 20 player mana. | 18090 |

### `drone_attach` (13)

| ID | Name | Tier | Desc | Value |
|---|---|---|---|---:|
| `drone_att_hull_0` | Reinforced Hull | Rare | +30% Drone max HP | 2475 |
| `drone_att_hull_1` | Reinforced Hull II | Epic | +60% Drone max HP | 8325 |
| `drone_att_thruster_0` | Thruster Pack | Rare | +25% move / tighter follow | 1863 |
| `drone_att_thruster_1` | Thruster Pack II | Epic | +50% move / tighter follow | 6165 |
| `drone_att_stealth_0` | Stealth Rotors | Rare | -40% enemy aggro on Drone | 1935 |
| `drone_att_stealth_1` | Stealth Rotors II | Epic | -75% enemy aggro on Drone | 7785 |
| `drone_att_nano_0` | Nano-Repair Frame | Epic | Regen 2 HP/s after 8s OOC | 4356 |
| `drone_att_nano_1` | Nano-Repair Frame II | Legendary | Regen 4 HP/s after 8s OOC | 12186 |
| `drone_att_shield_0` | Drone Armor Plating | Epic | Drone gains 40 DEF (28.6% DR) | 5085 |
| `drone_att_shield_1` | Drone Armor Plating II | Legendary | Drone gains 80 DEF (44.4% DR) | 15570 |
| `drone_att_decoy` | Decoy Beacon | Epic | Draws nearby enemy aggro onto the Drone | 4644 |
| `drone_att_recall` | Emergency Recall | Epic | Auto-despawns at 1 HP once per raid | 6480 |
| `drone_att_sd` | Self-Destruct Core | Legendary | On death: 80 dmg + stun in 70px | 8118 |

### `drone_mod_attach` (16)

| ID | Name | Tier | Desc | Value |
|---|---|---|---|---:|
| `drone_matt_overclock_0` | Overclock Chip | Rare | -15% module cooldown | 1575 |
| `drone_matt_overclock_1` | Overclock Chip II | Epic | -30% module cooldown | 6345 |
| `drone_matt_sensor_0` | Extended Sensor | Rare | +20% range | 1935 |
| `drone_matt_sensor_1` | Extended Sensor II | Epic | +40% range | 6705 |
| `drone_matt_hv_0` | High-Velocity Barrel | Rare | +15% shot damage | 2115 |
| `drone_matt_hv_1` | High-Velocity Barrel II | Epic | +30% shot damage | 7245 |
| `drone_matt_hopper_0` | Ammo Hopper | Rare | +50% Turret ammo capacity | 1314 |
| `drone_matt_hopper_1` | Ammo Hopper II | Epic | +100% Turret ammo capacity | 5184 |
| `drone_matt_bio_0` | Bio-Efficiency Core | Epic | +20% heal value | 3906 |
| `drone_matt_bio_1` | Bio-Efficiency Core II | Legendary | +40% heal value | 12492 |
| `drone_matt_cap_0` | Reinforced Chassis | Epic | +25% drone DEF, +10% drone max HP | 4635 |
| `drone_matt_cap_1` | Servo Matrix | Legendary | +50% drone DEF, +20% drone max HP | 15390 |
| `drone_matt_tracker` | Threat Tracker | Legendary | Highlights enemies/loot through walls at wider range | 12240 |
| `drone_matt_chain` | Arc Chain Coil | Legendary | Zap chains +1 · -20% mana cost | 13455 |
| `drone_matt_cargo_0` | Expanded Cargo Bay | Rare | +2 Drone storage slots | 1485 |
| `drone_matt_cargo_1` | Expanded Cargo Bay II | Epic | +4 Drone storage slots | 6435 |

## Ammo

| ID | Name | Tier | Value (per unit) |
|---|---|---|---:|
| `ammo_light` | Light Rounds | Common | 7 |
| `ammo_shell` | Shells | Common | 28 |
| `ammo_rifle` | Rifle Rounds | Common | 17 |
| `ammo_heavy` | Heavy Ammo | Uncommon | 113 |
| `ammo_fuel` | Fuel Canister | Common | 4 |
| `ammo_grenade` | Launcher Shells | Common | 205 |

## Keys

| ID | Name | Tier | Notes | Value |
|---|---|---|---|---:|
| `key_supply` | Supply Locker Key | Uncommon | **dropOnly**; Opens locked supply locker rooms (consumables, ammo, materials). | 600 |
| `key_hatch` | Hatch Key | Rare | Opens an escape hatch for 30 seconds; anyone can extract while open. Consumed on use. | 2650 |
| `key_armory` | Armory Key | Rare | **dropOnly**; Opens unique Armory rooms (guns, attachments, armor, loadouts). | 3500 |
| `key_arcane` | Arcane Seal Key | Rare | **dropOnly**; Opens unique Arcane Shrine rooms (spells, runes, mana flasks). | 3500 |
| `key_boss` | Boss Key | Epic | **dropOnly**; Opens that map's main Vault room. Map-specific (Drill Colossus / Rootmother / Tomb Lich). | 6500 |
| `key_master` | Master Skeleton Key | Legendary | **dropOnly**; uses 3; Opens any locked door, cache, or hatch. 3 uses. | 14000 |

All keys (including Hatch Key) stay unlocked for crafting when craftable — never Blueprint-gated.

## Materials (24)

| ID | Name | Tier | Craftable | Blueprint-gated | Value |
|---|---|---|---|---|---:|
| `mat_scrap` | Scrap Metal | Common | no (loot/quest only) | no | 70 |
| `mat_cloth` | Tattered Cloth | Common | no (loot/quest only) | no | 50 |
| `mat_bone` | Bone Shard | Common | no (loot/quest only) | no | 90 |
| `mat_fiber` | Root Fiber | Common | no (loot/quest only) | no | 90 |
| `mat_scrap_parts` | Scrap Weapon Parts | Common | no (loot/quest only) | no | 80 |
| `mat_arcane_dust` | Arcane Dust | Common | no (loot/quest only) | no | 80 |
| `mat_powder` | Blast Powder | Uncommon | yes | no | 180 |
| `mat_volatile_oil` | Volatile Oil | Uncommon | yes | no | 160 |
| `mat_med` | Med-Compound | Uncommon | yes | no | 180 |
| `mat_kevlar` | Kevlar Weave | Uncommon | yes | no | 200 |
| `mat_std_parts` | Standard Weapon Parts | Uncommon | yes | no | 220 |
| `mat_rune_stone` | Rune Stone | Uncommon | yes | no | 220 |
| `mat_circuit` | Circuit Core | Uncommon | yes | no | 250 |
| `quest_heart_seed` | Heart Seed | Rare | no (loot/quest only) | no | 400 |
| `mat_crystal` | Mana Crystal | Rare | yes | no | 450 |
| `mat_alloy` | Reinforced Alloy | Rare | yes | no | 500 |
| `mat_prec_parts` | Precision Weapon Parts | Rare | yes | no | 550 |
| `mat_servo` | Micro-Servo | Rare | yes | no | 750 |
| `mat_void` | Void Essence | Epic | yes | no | 1000 |
| `mat_carbon` | Carbon Mesh | Epic | yes | no | 1100 |
| `mat_master_parts` | Masterwork Weapon Parts | Epic | yes | no | 1200 |
| `mat_ai` | AI Processor | Epic | yes | no | 1800 |
| `mat_titan` | Titan Core | Legendary | yes | yes | 5000 |
| `mat_relic` | Arcane Relic | Legendary | yes | yes | 5000 |

Common materials (6) and Heart Seed (`quest_heart_seed`) have no crafting recipes. Uncommon / Rare / Epic material recipes unlock by default. Only Legendary materials `mat_titan` and `mat_relic` are Blueprint-gated.

## Tools, lore, blueprints

- Tools: 1
- Lore items: 1
- Blueprint items: 91 (`bp_<recipeId>`; Epic `value: 6000` → sell **3,000**; Legendary `value: 15000` → sell **7,500** at base 50% rate)

## Economy & loot notes

- Craft sell base: material-chain × `CRAFT_MULT` (0.9) in `src/data/items.js`.
- Trader buy: value × `TRADER_MULT` (1.5). Sell ≈ 50% of value (+ skill `sellPrice`).
- Starting credits: 300 (`src/data/rules.js` `economy.startingCredits`).
- Blueprints: raid-only drops; never sold by Trader; none in Training Ground; Learn manually in Stash → `unlockedBlueprints`; duplicates badged "Already Learned".
- Specials: often `dropOnly`; Special economy uses `SPECIAL_MULT` 1.5× Legendary peer.
- Trader stock: Common + Uncommon materials, basic consumables/ammo, gear up to Epic; never keys, drones, blueprints, Legendary/Special.
- Death keeps only Safe Pocket items; extract keeps carried non-loaner gear.

## Recipe category counts

| Category | Count |
|---|---:|
| Ammo | 6 |
| Armor | 66 |
| Attachments | 62 |
| Drones | 37 |
| Keys | 1 |
| Loadouts | 30 |
| Materials | 17 |
| Runes | 36 |
| Supplies | 7 |
| Throwables | 5 |
| Tools | 1 |
| Weapons | 29 |

**Blueprint-gated:** 115 (Epic/Legendary gear including class armor + 2 Legendary materials `mat_titan` / `mat_relic`).
