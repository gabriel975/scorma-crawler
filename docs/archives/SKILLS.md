# Skill Tree Reference

Archive reference for the Scorma Crawler skill tree. Values sourced from the codebase.

- **Skill tree version:** `SKILL_TREE_VER = 3`
- **Total nodes:** 284 (includes 1 Core)
- **Links (edges):** 379
- **Full-tree point cost** (excluding Core): 312
- **Stat keys:** 79

## Source files

| Role | Path |
|---|---|
| Layout (positions, links, node rows) | `src/data/skillTreeLayout.json` |
| Data layer (branches, stats, actives, keystones, unlock logic) | `src/data/attributes.js` |
| UI unlock / respec / loadout helpers | `src/ui/skillTreeLogic.js` |
| Active ability runtime | `src/systems/abilities.js` |
| Keystone runtime triggers | `src/systems/keystones.js` |
| Stat aggregation into raid numbers | `src/systems/stats.js` |
| Compound icons | `src/data/skillTreeIcons.js` |

### How the pieces fit

1. **`skillTreeLayout.json`** — each node is `[id, name, type, branchName, tier, cost, effect, x, y, statName, rank]`; links are `[a, b]` pairs.
2. **`attributes.js`** — maps layout rows into `NODES` / `EDGES` / `NEIGHBORS`; defines `BRANCHES`, `STAT_INFO` (79 stats), `ACTIVES` (10), `KEYSTONES` (15), `SLOT_NODES`; exports `canUnlock`, `sumStats`, `fullTreeTotals`, etc.
3. **`skillTreeLogic.js`** — stash UI contract: unlock, single-node respec, full reset, ability loadout, keystone toggles, search.
4. **`abilities.js`** — equip/activate actives (slots Z/X/C), cooldowns, scene effects.
5. **`keystones.js`** — passive/toggle triggers (on-kill, damage, dodge, containers, drone salvage).

Unlock rule: a node can be bought when **any connected neighbor** is already active (plus slot spend gates).

Default costs: Core `0`, Stat `1`, Active/Keystone `2`, Slot `3`.

---

## 1. Branches (5 + Core)

| Key | Display name | Color | Angle | Nodes | Stats | Actives | Keystones | Slots/Core |
|---|---|---|---:|---:|---:|---:|---:|---:|
| *(null)* | Core | `#ffd35a` (fallback) | — | **3** | 0 | 0 | 0 | 3 |
| `combat` | Combat & Gunplay | `#ff8b5a` | -90° | **63** | 58 | 2 | 3 | 0 |
| `arcane` | Arcane & Magic | `#b58cff` | -18° | **43** | 38 | 2 | 3 | 0 |
| `surv` | Survivability & Shields | `#6be0a0` | 54° | **49** | 44 | 2 | 3 | 0 |
| `mobility` | Mobility & Stealth | `#6bc5ff` | 126° | **47** | 42 | 2 | 3 | 0 |
| `tech` | Tech, Drones & Scavenging | `#ffd35a` | 198° | **79** | 74 | 2 | 3 | 0 |
| | **Total** | | | **284** | **256** | **10** | **15** | **3** |

Branch node totals: Combat 63 + Arcane 43 + Survivability 49 + Mobility 47 + Tech 79 + Core 3 = **284**.

---

## 2. Active abilities (10)

Catalog: `ACTIVES` in `src/data/attributes.js`. Runtime: `src/systems/abilities.js`. Cost: **2** pts each. Equipped into 1–3 slots (`slot_2` at 25 spent → 2 slots; `slot_3` at 60 spent → 3 slots).

| ID | Name | Branch | CD | Mana | Effect |
|---|---|---|---:|---:|---|
| `combat_active_point_blank_blast` | Point-Blank Blast | Combat & Gunplay | 30s | 0 | Fire a short-range concussive shockwave cone in your aim direction that knocks enemies back, cancels their attack windups, and stuns them for 1.5s. |
| `combat_active_breach_charge` | Breach Charge | Combat & Gunplay | 60s | 0 | Instantly force open the jammed door or sealed cache you are facing. 1.5× breach noise. |
| `arcane_active_phase_blink` | Phase Blink | Arcane & Magic | 25s | 15 | Teleport 120 px in your aim direction, crossing hazards and enemies, and leave an arcane burst that slows enemies where you blinked from. |
| `arcane_active_gravity_well` | Gravity Well | Arcane & Magic | 35s | 20 | Lob a void orb that pulls nearby enemies inward and slows them by 40% for 2.5s, setting up spells or explosives. |
| `surv_active_fortify` | Fortify | Survivability & Shields | 45s | 0 | For 5s, take 45% less damage and gain immunity to knockback, hazards and status effects, while moving 15% slower. |
| `surv_active_kinetic_pulse` | Kinetic Pulse | Survivability & Shields | 40s | 0 | Release a shockwave around yourself that shoves enemies back, wipes incoming enemy projectiles in the blast, and grants 25 temporary overshield for 5s. |
| `mobility_active_holo_decoy` | Holo Decoy | Mobility & Stealth | 35s | 0 | Send a holographic decoy running forward for 5s to pull enemy aggro and gunfire away from you. |
| `mobility_active_burst_sprint` | Burst Sprint | Mobility & Stealth | 30s | 0 | +20% move speed and free sprinting for 4s. |
| `tech_active_emp_pulse` | EMP Pulse | Tech, Drones & Scavenging | 40s | 0 | Release a 160 px electromagnetic blast that stuns machine enemies and turrets for 3s, disables traps, and strips enemy shields. |
| `tech_active_tactical_scan` | Tactical Scan | Tech, Drones & Scavenging | 45s | 0 | Send out a 260 px radar pulse that reveals enemies, traps and containers through walls for 6s. |

---

## 3. Keystones (15)

Catalog: `KEYSTONES` in `src/data/attributes.js`. Runtime: `src/systems/keystones.js`. Cost: **2** pts each. Toggleable via `saveData.keystoneToggles[id]` (default On when unlocked).

| ID | Name | Branch | ICD / notes | Effect |
|---|---|---|---|---|
| `combat_keystone_adrenaline_reload` | Adrenaline Reload | Combat & Gunplay | 12s ICD | Kills refill 15% of your current magazine from reserves. |
| `combat_keystone_executioner` | Executioner | Combat & Gunplay | Passive | +8% weapon and crowbar damage vs enemies below 25% HP. |
| `combat_keystone_heavy_hitter` | Heavy Hitter | Combat & Gunplay | Passive | Crowbar swings give +25% breach progress and +15% knockback. |
| `arcane_keystone_arcane_overflow` | Arcane Overflow | Arcane & Magic | 6s ICD | Spell kills refund 10% of the spell's mana cost and trim 0.5s off the remaining cooldowns of all spells currently on cooldown. |
| `arcane_keystone_mana_shield` | Mana Shield | Arcane & Magic | Passive | Above 40% mana, 8% of post-shield damage is paid from mana instead, at 1.5 mana per 1 damage. |
| `arcane_keystone_siphon_mind` | Siphon Mind | Arcane & Magic | Passive | Spell hits restore 0.5 mana. Max 2.5 mana/s. |
| `surv_keystone_second_wind` | Second Wind | Survivability & Shields | Passive | The first time per raid you drop below 25% HP, heal 10 HP over 4s and gain +8% move speed for 2.5s. |
| `surv_keystone_shield_siphon` | Shield Siphon | Survivability & Shields | 5s ICD | Kills restore 3 shield charge while wearing a shield. |
| `surv_keystone_last_stand` | Last Stand | Survivability & Shields | Passive | The first lethal hit per raid leaves you at 1 HP with 0.75s of brief damage immunity. |
| `mobility_keystone_shadow_step` | Shadow Step | Mobility & Stealth | 14s ICD | Dodging cuts footstep and sprint noise by 60% for 2s. |
| `mobility_keystone_light_pack` | Light Pack | Mobility & Stealth | Passive | Overweight speed and stamina penalties are 15% weaker. |
| `mobility_keystone_escape_artist` | Escape Artist | Mobility & Stealth | Passive | +5% move speed and −10% damage taken near an active extraction Waypoint or hatch. |
| `tech_keystone_careful_hands` | Careful Hands | Tech, Drones & Scavenging | Passive | Opening containers is 50% quieter, and breach / keyed caches have a 5% chance for +1 bonus material. |
| `tech_keystone_salvage_protocol` | Salvage Protocol | Tech, Drones & Scavenging | Passive | Once per raid, if your drone is destroyed, it returns to your bag at 10% HP. |
| `tech_keystone_scavenger_s_eye` | Scavenger's Eye | Tech, Drones & Scavenging | Passive | Unopened containers and ground loot within 90 px show a subtle outline through walls. |

### Core slot nodes

| ID | Name | Cost | Require spent | Effect |
|---|---|---:|---:|---|
| `slot_2` | Active Slot II (+1 Active Ability Slot) | 3 | 25 | Upgrades active ability slots 1 → 2 and unlocks hotkey X. 3 pts. Unlockable once 25 pts are spent anywhere in the tree. |
| `slot_3` | Active Slot III (+1 Active Ability Slot) | 3 | 60 | Upgrades active ability slots 2 → 3 and unlocks hotkey C. 3 pts. Unlockable once 60 pts are spent anywhere in the tree. |

---

## 4. Stat summary (79 stats → 256 Stat nodes)

Per-node values live in `STAT_INFO[key].per`. Full-tree totals from `fullTreeTotals()` / `sumStats(allNodeIds())`.

### Combat & Gunplay

| Key | Name | Short | Nodes | Per node | Full-tree total |
|---|---|---|---:|---|---|
| `dmg` | Weapon damage | Damage | 4 | +2.5% | +10% |
| `reload` | Reload time | Reload | 3 | -4% | -12% |
| `spread` | Weapon spread | Spread | 3 | -4% | -12% |
| `crit` | Crit chance | Crit | 4 | +2.5% | +10% |
| `critDmg` | Crit damage | Crit dmg | 3 | +0.05× | +0.15× |
| `melee` | Melee damage | Melee | 4 | +4% | +16% |
| `meleeSpeed` | Melee swing speed | Melee spd | 3 | -4% | -12% |
| `fireRate` | Fire rate | Fire rate | 3 | +2.5% | +7.5% |
| `recoil` | Recoil | Recoil | 3 | -4% | -12% |
| `magSize` | Magazine size | Mag size | 2 | +1 rds | +2 rds |
| `gunNoise` | Gunshot noise | Gun noise | 4 | -4% | -16% |
| `armorPierce` | Armor pierce | Armor pierce | 3 | +3% | +9% |
| `gunRange` | Weapon range | Range | 3 | +3% | +9% |
| `projSpeed` | Projectile speed | Proj speed | 3 | +4% | +12% |
| `knockback` | Knockback dealt | Knockback | 3 | +5% | +15% |
| `chargeTime` | Charge / spin-up time | Charge | 3 | -5% | -15% |
| `breach` | Breaching speed | Breach | 4 | +6% | +24% |
| `breachNoise` | Breaching noise | Breach noise | 3 | -6% | -18% |

### Arcane & Magic

| Key | Name | Short | Nodes | Per node | Full-tree total |
|---|---|---|---:|---|---|
| `mana` | Max mana | Mana | 5 | +6 | +30 |
| `manaRegen` | Mana regen | Mana regen | 4 | +5% | +20% |
| `cast` | Cast time | Cast time | 3 | -4% | -12% |
| `spell` | Spell damage | Spell dmg | 4 | +2.5% | +10% |
| `cooldown` | Spell cooldown | Cooldown | 3 | -4% | -12% |
| `magicNoise` | Casting noise | Cast noise | 4 | -4% | -16% |
| `spellCost` | Spell mana cost | Spell cost | 3 | -4% | -12% |
| `spellRange` | Spell range | Spell range | 3 | +4% | +12% |
| `spellDuration` | Spell duration | Spell dur | 3 | +4% | +12% |
| `spellAoe` | Spell AoE radius | Spell AoE | 3 | +4% | +12% |
| `castMove` | Move speed while casting | Cast move | 3 | +5 pts | +15 pts |

### Survivability & Shields

| Key | Name | Short | Nodes | Per node | Full-tree total |
|---|---|---|---:|---|---|
| `hp` | Max health | Max HP | 5 | +4 HP | +20 HP |
| `shield` | Shield capacity | Shield | 4 | +3% | +12% |
| `shieldRegen` | Shield regen rate | Shield regen | 3 | +8% | +24% |
| `shieldRegenDelay` | Shield regen delay | Regen delay | 3 | -0.4 s | -1.2 s |
| `aegisDr` | Aegis damage reduction | Aegis DR | 2 | +2% | +4% |
| `reactiveShock` | Reactive break shockwave | Shockwave | 3 | +6% | +18% |
| `phaseBreak` | Phase break effect | Phase break | 2 | +0.1 s | +0.2 s |
| `shieldCell` | Shield Cell refill | Cell refill | 3 | +5% | +15% |
| `healRecv` | Healing received | Heal recv | 4 | +4% | +16% |
| `healUse` | Consumable / heal use speed | Heal use | 3 | -5% | -15% |
| `bleedOut` | Downed bleed-out time | Bleed-out | 3 | +3 s | +9 s |
| `reviveSpeed` | Revive speed | Revive spd | 3 | -6% | -18% |
| `reviveHp` | Revived health | Revive HP | 3 | +5 pts | +15 pts |
| `hazardDmg` | Hazard damage taken | Hazard dmg | 3 | -5% | -15% |

### Mobility & Stealth

| Key | Name | Short | Nodes | Per node | Full-tree total |
|---|---|---|---:|---|---|
| `speed` | Move speed | Move speed | 5 | +1.5% | +7.5% |
| `stamina` | Max stamina | Stamina | 4 | +4 | +16 |
| `staminaRegen` | Stamina regen | Stamina regen | 4 | +5% | +20% |
| `staminaDelay` | Stamina regen delay | Stamina delay | 3 | -0.05 s | -0.15 s |
| `sprintDrain` | Sprint stamina drain | Sprint drain | 3 | -4% | -12% |
| `dodgeCost` | Dodge stamina cost | Dodge cost | 4 | -4% | -16% |
| `dodgeDist` | Dodge distance | Dodge dist | 3 | +3% | +9% |
| `dodgeInvuln` | Dodge invulnerability | Dodge i-frames | 2 | +0.03 s | +0.06 s |
| `sprintNoise` | Sprint noise | Sprint noise | 4 | -6% | -24% |
| `walkNoise` | Footstep noise | Walk noise | 4 | -5% | -20% |
| `dodgeNoise` | Dodge noise | Dodge noise | 3 | -6% | -18% |
| `overweight` | Overweight penalty | Overweight | 3 | -5% | -15% |

### Tech, Drones & Scavenging

| Key | Name | Short | Nodes | Per node | Full-tree total |
|---|---|---|---:|---|---|
| `weight` | Carry weight | Carry weight | 4 | +2 | +8 |
| `slots` | Bag slots | Bag slots | 2 | +1 | +2 |
| `ammoWeight` | Ammo weight | Ammo weight | 3 | -5% | -15% |
| `luck` | Loot quality | Luck | 5 | +3% | +15% |
| `credits` | Credits found | Credits | 4 | +3% | +12% |
| `materials` | Materials found | Materials | 4 | +3% | +12% |
| `containerTime` | Container open time | Loot time | 3 | -6% | -18% |
| `vision` | Vision range | Vision | 3 | +2% | +6% |
| `light` | Light radius | Light | 3 | +4% | +12% |
| `xp` | XP gain | XP | 4 | +5% | +20% |
| `extractTimer` | Waypoint extraction timer | Extract timer | 3 | -3% | -9% |
| `hatchTime` | Hatch open time | Hatch time | 2 | +2 s | +4 s |
| `extractNoise` | Extraction noise | Extract noise | 3 | -6% | -18% |
| `sellPrice` | Trader sell price | Sell price | 3 | +2 pts | +6 pts |
| `offering` | Offering Altar reward | Offering | 3 | +4% | +12% |
| `droneHp` | Drone max HP | Drone HP | 4 | +5% | +20% |
| `droneRepair` | Drone repair rate | Drone repair | 3 | +8% | +24% |
| `droneSpeed` | Drone move speed | Drone speed | 3 | +5% | +15% |
| `droneCd` | Drone module cooldown | Drone CD | 3 | -4% | -12% |
| `droneRange` | Drone module range | Drone range | 3 | +5% | +15% |
| `turretDmg` | Turret Module damage | Turret dmg | 3 | +5% | +15% |
| `turretAmmo` | Turret ammo capacity | Turret ammo | 2 | +10% | +20% |
| `droneEff` | Medic / Shield Relay efficiency | Drone eff | 3 | +5% | +15% |
| `collectorSlots` | Collector storage | Collector | 1 | +1 | +1 |

### Full-tree totals (compact)

```
+10% Weapon damage
-12% Reload time
-12% Weapon spread
+10% Crit chance
+16% Melee damage
+0.15× Crit damage
-12% Melee swing speed
+7.5% Fire rate
-12% Recoil
+2 rds Magazine size
-16% Gunshot noise
+9% Armor pierce
+9% Weapon range
+12% Projectile speed
+15% Knockback dealt
-15% Charge / spin-up time
+24% Breaching speed
-18% Breaching noise
+30 Max mana
+20% Mana regen
+10% Spell damage
-12% Cast time
-12% Spell cooldown
-16% Casting noise
-12% Spell mana cost
+12% Spell range
+12% Spell duration
+12% Spell AoE radius
+15 pts Move speed while casting
+20 HP Max health
+12% Shield capacity
+16% Healing received
+24% Shield regen rate
-1.2 s Shield regen delay
+4% Aegis damage reduction
+15% Shield Cell refill
-15% Consumable / heal use speed
+18% Reactive break shockwave
+0.2 s Phase break effect
+9 s Downed bleed-out time
-18% Revive speed
+15 pts Revived health
-15% Hazard damage taken
+7.5% Move speed
+16 Max stamina
+20% Stamina regen
-0.15 s Stamina regen delay
-12% Sprint stamina drain
-16% Dodge stamina cost
+9% Dodge distance
+0.06 s Dodge invulnerability
-24% Sprint noise
-20% Footstep noise
-18% Dodge noise
-15% Overweight penalty
+8 Carry weight
+2 Bag slots
+15% Loot quality
+12% Credits found
+12% Materials found
+20% XP gain
-15% Ammo weight
-18% Container open time
+6% Vision range
+12% Light radius
-9% Waypoint extraction timer
+4 s Hatch open time
-18% Extraction noise
+6 pts Trader sell price
+12% Offering Altar reward
+20% Drone max HP
+24% Drone repair rate
+15% Drone move speed
-12% Drone module cooldown
+15% Drone module range
+15% Turret Module damage
+20% Turret ammo capacity
+15% Medic / Shield Relay efficiency
+1 Collector storage
```

---

## 5. Full 284-node reference table

Schema per layout row: `id · name · type · branch · tier · cost · effect/stat · rank · (x,y)`.

### Core (3 nodes)

| ID | Name | Type | Tier | Cost | Rank | Stat / effect | x | y |
|---|---|---|---|---:|---|---|---:|---:|
| `core` | Core | Core | Core | 0 |  | Where you start. Free. Every path leads out from here. | 0 | 0 |
| `slot_2` | Active Slot II (+1 Active Ability Slot) | Slot | Core | 3 |  | Upgrades active ability slots 1 → 2 and unlocks hotkey X. 3 pts. Unlockable once 25 pts are spent anywhere in the tree. | 0 | 90 |
| `slot_3` | Active Slot III (+1 Active Ability Slot) | Slot | Core | 3 |  | Upgrades active ability slots 2 → 3 and unlocks hotkey C. 3 pts. Unlockable once 60 pts are spent anywhere in the tree. | -96 | -20 |

### Combat & Gunplay (63 nodes)

| ID | Name | Type | Tier | Cost | Rank | Stat / effect | x | y |
|---|---|---|---|---:|---|---|---:|---:|
| `combat_armor_pierce_1` | Armor pierce 1/3 | Stat | Inner | 1 | 1/3 | `armorPierce` +3% | -44 | -238 |
| `combat_breaching_noise_1` | Breaching noise 1/3 | Stat | Inner | 1 | 1/3 | `breachNoise` -6% | -104 | -268 |
| `combat_breaching_speed_jammed_doors_1` | Breaching speed (jammed doors) 1/4 | Stat | Inner | 1 | 1/4 | `breach` +6% | -117 | -212 |
| `combat_charge_spin_up_time_1` | Charge / spin-up time 1/3 | Stat | Inner | 1 | 1/3 | `chargeTime` -5% | 108 | -217 |
| `combat_crit_chance_1` | Crit chance 1/4 | Stat | Inner | 1 | 1/4 | `crit` +2.5% | 41 | -144 |
| `combat_crit_chance_4` | Crit chance 4/4 | Stat | Inner | 1 | 4/4 | `crit` +2.5% | -67 | -280 |
| `combat_crit_damage_1` | Crit damage 1/3 | Stat | Inner | 1 | 1/3 | `critDmg` +0.05× | -21 | -195 |
| `combat_fire_rate_1` | Fire rate 1/3 | Stat | Inner | 1 | 1/3 | `fireRate` +2.5% | -95 | -171 |
| `combat_gunshot_noise_1` | Gunshot noise 1/4 | Stat | Inner | 1 | 1/4 | `gunNoise` -4% | -82 | -228 |
| `combat_knockback_dealt_1` | Knockback dealt 1/3 | Stat | Inner | 1 | 1/3 | `knockback` +5% | 72 | -231 |
| `combat_magazine_size_1` | Magazine size 1/2 | Stat | Inner | 1 | 1/2 | `magSize` +1 rds | 92 | -173 |
| `combat_melee_crowbar_damage_1` | Melee (crowbar) damage 1/4 | Stat | Inner | 1 | 1/4 | `melee` +4% | -59 | -187 |
| `combat_melee_crowbar_damage_3` | Melee (crowbar) damage 3/4 | Stat | Inner | 1 | 3/4 | `melee` +4% | 123 | -260 |
| `combat_melee_swing_speed_1` | Melee swing speed 1/3 | Stat | Inner | 1 | 1/3 | `meleeSpeed` -4% | 18 | -195 |
| `combat_projectile_speed_1` | Projectile speed 1/3 | Stat | Inner | 1 | 1/3 | `projSpeed` +4% | 34 | -240 |
| `combat_projectile_speed_3` | Projectile speed 3/3 | Stat | Inner | 1 | 3/3 | `projSpeed` +4% | -140 | -252 |
| `combat_recoil_1` | Recoil 1/3 | Stat | Inner | 1 | 1/3 | `recoil` -4% | 56 | -188 |
| `combat_reload_time_1` | Reload time 1/3 | Stat | Inner | 1 | 1/3 | `reload` -4% | -36 | -146 |
| `combat_weapon_damage_1` | Weapon damage 1/4 | Stat | Inner | 1 | 1/4 | `dmg` +2.5% | -73 | -131 |
| `combat_weapon_damage_4` | Weapon damage 4/4 | Stat | Inner | 1 | 4/4 | `dmg` +2.5% | 87 | -275 |
| `combat_weapon_range_1` | Weapon range 1/3 | Stat | Inner | 1 | 1/3 | `gunRange` +3% | -5 | -242 |
| `combat_weapon_spread_1` | Weapon spread 1/3 | Stat | Inner | 1 | 1/3 | `spread` -4% | -4 | -151 |
| `combat_armor_pierce_3` | Armor pierce 3/3 | Stat | Mid | 1 | 3/3 | `armorPierce` +3% | 102 | -318 |
| `combat_breaching_noise_2` | Breaching noise 2/3 | Stat | Mid | 1 | 2/3 | `breachNoise` -6% | 139 | -304 |
| `combat_breaching_noise_3` | Breaching noise 3/3 | Stat | Mid | 1 | 3/3 | `breachNoise` -6% | 3 | -380 |
| `combat_breaching_speed_jammed_doors_2` | Breaching speed (jammed doors) 2/4 | Stat | Mid | 1 | 2/4 | `breach` +6% | 96 | -415 |
| `combat_breaching_speed_jammed_doors_3` | Breaching speed (jammed doors) 3/4 | Stat | Mid | 1 | 3/4 | `breach` +6% | -75 | -373 |
| `combat_breaching_speed_jammed_doors_4` | Breaching speed (jammed doors) 4/4 | Stat | Mid | 1 | 4/4 | `breach` +6% | 26 | -333 |
| `combat_charge_spin_up_time_2` | Charge / spin-up time 2/3 | Stat | Mid | 1 | 2/3 | `chargeTime` -5% | -135 | -404 |
| `combat_charge_spin_up_time_3` | Charge / spin-up time 3/3 | Stat | Mid | 1 | 3/3 | `chargeTime` -5% | 42 | -378 |
| `combat_crit_chance_3` | Crit chance 3/4 | Stat | Mid | 1 | 3/4 | `crit` +2.5% | 118 | -361 |
| `combat_crit_damage_3` | Crit damage 3/3 | Stat | Mid | 1 | 3/3 | `critDmg` +0.05× | -149 | -349 |
| `combat_fire_rate_2` | Fire rate 2/3 | Stat | Mid | 1 | 2/3 | `fireRate` +2.5% | 170 | -391 |
| `combat_gunshot_noise_2` | Gunshot noise 2/4 | Stat | Mid | 1 | 2/4 | `gunNoise` -4% | 154 | -347 |
| `combat_gunshot_noise_3` | Gunshot noise 3/4 | Stat | Mid | 1 | 3/4 | `gunNoise` -4% | -21 | -426 |
| `combat_gunshot_noise_4` | Gunshot noise 4/4 | Stat | Mid | 1 | 4/4 | `gunNoise` -4% | -127 | -309 |
| `combat_knockback_dealt_2` | Knockback dealt 2/3 | Stat | Mid | 1 | 2/3 | `knockback` +5% | -184 | -332 |
| `combat_knockback_dealt_3` | Knockback dealt 3/3 | Stat | Mid | 1 | 3/3 | `knockback` +5% | 18 | -426 |
| `combat_magazine_size_2` | Magazine size 2/2 | Stat | Mid | 1 | 2/2 | `magSize` +1 rds | -172 | -390 |
| `combat_melee_crowbar_damage_4` | Melee (crowbar) damage 4/4 | Stat | Mid | 1 | 4/4 | `melee` +4% | -113 | -363 |
| `combat_melee_swing_speed_3` | Melee swing speed 3/3 | Stat | Mid | 1 | 3/3 | `meleeSpeed` -4% | 80 | -371 |
| `combat_recoil_2` | Recoil 2/3 | Stat | Mid | 1 | 2/3 | `recoil` -4% | -207 | -373 |
| `combat_reload_time_3` | Reload time 3/3 | Stat | Mid | 1 | 3/3 | `reload` -4% | -59 | -422 |
| `combat_weapon_damage_3` | Weapon damage 3/4 | Stat | Mid | 1 | 3/4 | `dmg` +2.5% | -98 | -415 |
| `combat_weapon_range_3` | Weapon range 3/3 | Stat | Mid | 1 | 3/3 | `gunRange` +3% | -162 | -292 |
| `combat_weapon_spread_3` | Weapon spread 3/3 | Stat | Mid | 1 | 3/3 | `spread` -4% | 57 | -422 |
| `combat_armor_pierce_2` | Armor pierce 2/3 | Stat | Outer | 1 | 2/3 | `armorPierce` +3% | 34 | -471 |
| `combat_crit_chance_2` | Crit chance 2/4 | Stat | Outer | 1 | 2/4 | `crit` +2.5% | -194 | -430 |
| `combat_crit_damage_2` | Crit damage 2/3 | Stat | Outer | 1 | 2/3 | `critDmg` +0.05× | 73 | -466 |
| `combat_fire_rate_3` | Fire rate 3/3 | Stat | Outer | 1 | 3/3 | `fireRate` +2.5% | -44 | -470 |
| `combat_melee_crowbar_damage_2` | Melee (crowbar) damage 2/4 | Stat | Outer | 1 | 2/4 | `melee` +4% | 111 | -459 |
| `combat_melee_swing_speed_2` | Melee swing speed 2/3 | Stat | Outer | 1 | 2/3 | `meleeSpeed` -4% | -158 | -445 |
| `combat_projectile_speed_2` | Projectile speed 2/3 | Stat | Outer | 1 | 2/3 | `projSpeed` +4% | -82 | -465 |
| `combat_recoil_3` | Recoil 3/3 | Stat | Outer | 1 | 3/3 | `recoil` -4% | -5 | -472 |
| `combat_reload_time_2` | Reload time 2/3 | Stat | Outer | 1 | 2/3 | `reload` -4% | 185 | -434 |
| `combat_weapon_damage_2` | Weapon damage 2/4 | Stat | Outer | 1 | 2/4 | `dmg` +2.5% | 220 | -417 |
| `combat_weapon_range_2` | Weapon range 2/3 | Stat | Outer | 1 | 2/3 | `gunRange` +3% | -121 | -456 |
| `combat_weapon_spread_2` | Weapon spread 2/3 | Stat | Outer | 1 | 2/3 | `spread` -4% | -229 | -413 |
| `combat_active_point_blank_blast` | Point-Blank Blast | Active | Inner | 2 |  | Fire a short-range concussive shockwave cone in your aim direction that knocks enemies back, cancels their attack win… | 10 | -288 |
| `combat_active_breach_charge` | Breach Charge | Active | Mid | 2 |  | Instantly force open the jammed door or sealed cache you are facing. (Slot hotkey (Z / X / C) · 60s cooldown · 1.5× b… | 133 | -405 |
| `combat_keystone_adrenaline_reload` | Adrenaline Reload | Keystone | Inner | 2 |  | Kills refill 15% of your current magazine from reserves. (12s cooldown) · Toggle On/Off on its node. | 49 | -284 |
| `combat_keystone_executioner` | Executioner | Keystone | Mid | 2 |  | +8% weapon and crowbar damage vs enemies below 25% HP. (Toggle On/Off on its node) · Toggle On/Off on its node. | 205 | -374 |
| `combat_keystone_heavy_hitter` | Heavy Hitter | Keystone | Outer | 2 |  | Crowbar swings give +25% breach progress and +15% knockback. (Outer capstone) · Toggle On/Off on its node. | 149 | -448 |

### Arcane & Magic (43 nodes)

| ID | Name | Type | Tier | Cost | Rank | Stat / effect | x | y |
|---|---|---|---|---:|---|---|---:|---:|
| `arcane_cast_time_1` | Cast time 1/3 | Stat | Inner | 1 | 1/3 | `cast` -4% | 150 | -6 |
| `arcane_casting_noise_1` | Casting noise 1/4 | Stat | Inner | 1 | 1/4 | `magicNoise` -4% | 179 | -80 |
| `arcane_mana_regen_1` | Mana regen 1/4 | Stat | Inner | 1 | 1/4 | `manaRegen` +5% | 132 | -73 |
| `arcane_max_mana_1` | Max mana 1/5 | Stat | Inner | 1 | 1/5 | `mana` +6 | 102 | -110 |
| `arcane_max_mana_5` | Max mana 5/5 | Stat | Inner | 1 | 5/5 | `mana` +6 | 228 | -80 |
| `arcane_move_speed_while_casting_1` | Move speed while casting 1/3 | Stat | Inner | 1 | 1/3 | `castMove` +5 pts | 191 | -148 |
| `arcane_spell_aoe_radius_1` | Spell AoE radius 1/3 | Stat | Inner | 1 | 1/3 | `spellAoe` +4% | 193 | 34 |
| `arcane_spell_aoe_radius_3` | Spell AoE radius 3/3 | Stat | Inner | 1 | 3/3 | `spellAoe` +4% | 213 | -116 |
| `arcane_spell_cooldown_1` | Spell cooldown 1/3 | Stat | Inner | 1 | 1/3 | `cooldown` -4% | 159 | -114 |
| `arcane_spell_cooldown_3` | Spell cooldown 3/3 | Stat | Inner | 1 | 3/3 | `cooldown` -4% | 239 | 36 |
| `arcane_spell_damage_1` | Spell damage 1/4 | Stat | Inner | 1 | 1/4 | `spell` +2.5% | 143 | -44 |
| `arcane_spell_effect_duration_1` | Spell effect duration 1/3 | Stat | Inner | 1 | 1/3 | `spellDuration` +4% | 196 | -5 |
| `arcane_spell_mana_cost_1` | Spell mana cost 1/3 | Stat | Inner | 1 | 1/3 | `spellCost` -4% | 191 | -43 |
| `arcane_spell_range_1` | Spell range 1/3 | Stat | Inner | 1 | 1/3 | `spellRange` +4% | 134 | -143 |
| `arcane_cast_time_3` | Cast time 3/3 | Stat | Mid | 1 | 3/3 | `cast` -4% | 325 | -78 |
| `arcane_casting_noise_3` | Casting noise 3/4 | Stat | Mid | 1 | 3/4 | `magicNoise` -4% | 228 | -244 |
| `arcane_casting_noise_4` | Casting noise 4/4 | Stat | Mid | 1 | 4/4 | `magicNoise` -4% | 286 | 37 |
| `arcane_mana_regen_3` | Mana regen 3/4 | Stat | Mid | 1 | 3/4 | `manaRegen` +5% | 310 | -219 |
| `arcane_mana_regen_4` | Mana regen 4/4 | Stat | Mid | 1 | 4/4 | `manaRegen` +5% | 285 | -41 |
| `arcane_max_mana_3` | Max mana 3/5 | Stat | Mid | 1 | 3/5 | `mana` +6 | 331 | -186 |
| `arcane_max_mana_4` | Max mana 4/5 | Stat | Mid | 1 | 4/5 | `mana` +6 | 288 | -2 |
| `arcane_move_speed_while_casting_2` | Move speed while casting 2/3 | Stat | Mid | 1 | 2/3 | `castMove` +5 pts | 332 | 38 |
| `arcane_spell_aoe_radius_2` | Spell AoE radius 2/3 | Stat | Mid | 1 | 2/3 | `spellAoe` +4% | 286 | -250 |
| `arcane_spell_damage_3` | Spell damage 3/4 | Stat | Mid | 1 | 3/4 | `spell` +2.5% | 372 | -77 |
| `arcane_spell_damage_4` | Spell damage 4/4 | Stat | Mid | 1 | 4/4 | `spell` +2.5% | 223 | -182 |
| `arcane_spell_effect_duration_2` | Spell effect duration 2/3 | Stat | Mid | 1 | 2/3 | `spellDuration` +4% | 259 | -278 |
| `arcane_spell_mana_cost_3` | Spell mana cost 3/3 | Stat | Mid | 1 | 3/3 | `spellCost` -4% | 196 | -211 |
| `arcane_spell_range_2` | Spell range 2/3 | Stat | Mid | 1 | 2/3 | `spellRange` +4% | 378 | 39 |
| `arcane_cast_time_2` | Cast time 2/3 | Stat | Outer | 1 | 2/3 | `cast` -4% | 318 | -284 |
| `arcane_casting_noise_2` | Casting noise 2/4 | Stat | Outer | 1 | 2/4 | `magicNoise` -4% | 424 | -37 |
| `arcane_mana_regen_2` | Mana regen 2/4 | Stat | Outer | 1 | 2/4 | `manaRegen` +5% | 424 | 41 |
| `arcane_max_mana_2` | Max mana 2/5 | Stat | Outer | 1 | 2/5 | `mana` +6 | 419 | 79 |
| `arcane_move_speed_while_casting_3` | Move speed while casting 3/3 | Stat | Outer | 1 | 3/3 | `castMove` +5 pts | 383 | -187 |
| `arcane_spell_cooldown_2` | Spell cooldown 2/3 | Stat | Outer | 1 | 2/3 | `cooldown` -4% | 426 | 2 |
| `arcane_spell_damage_2` | Spell damage 2/4 | Stat | Outer | 1 | 2/4 | `spell` +2.5% | 291 | -312 |
| `arcane_spell_effect_duration_3` | Spell effect duration 3/3 | Stat | Outer | 1 | 3/3 | `spellDuration` +4% | 419 | -76 |
| `arcane_spell_mana_cost_2` | Spell mana cost 2/3 | Stat | Outer | 1 | 2/3 | `spellCost` -4% | 342 | -253 |
| `arcane_spell_range_3` | Spell range 3/3 | Stat | Outer | 1 | 3/3 | `spellRange` +4% | 364 | -221 |
| `arcane_active_phase_blink` | Phase Blink | Active | Inner | 2 |  | Teleport 120 px in your aim direction, crossing hazards and enemies, and leave an arcane burst that slows enemies whe… | 238 | -42 |
| `arcane_active_gravity_well` | Gravity Well | Active | Mid | 2 |  | Lob a void orb that pulls nearby enemies inward and slows them by 40% for 2.5s, setting up spells or explosives. (Slo… | 378 | -39 |
| `arcane_keystone_arcane_overflow` | Arcane Overflow | Keystone | Inner | 2 |  | Spell kills refund 10% of the spell's mana cost and trim 0.5s off the remaining cooldowns of all spells currently on … | 242 | -3 |
| `arcane_keystone_mana_shield` | Mana Shield | Keystone | Mid | 2 |  | Above 40% mana, 8% of post-shield damage (after the shield breaks or on shield-piercing hits) is paid from mana inste… | 380 | 0 |
| `arcane_keystone_siphon_mind` | Siphon Mind | Keystone | Outer | 2 |  | Spell hits restore 0.5 mana. (Max 2.5 mana/s · outer capstone) · Toggle On/Off on its node. | 410 | -114 |

### Survivability & Shields (49 nodes)

| ID | Name | Type | Tier | Cost | Rank | Stat / effect | x | y |
|---|---|---|---|---:|---|---|---:|---:|
| `surv_aegis_damage_reduction_1` | Aegis damage reduction 1/2 | Stat | Inner | 1 | 1/2 | `aegisDr` +2% | 132 | 145 |
| `surv_consumable_heal_use_speed_1` | Consumable / heal use speed 1/3 | Stat | Inner | 1 | 1/3 | `healUse` -5% | 178 | 83 |
| `surv_downed_bleed_out_time_1` | Downed bleed-out time 1/3 | Stat | Inner | 1 | 1/3 | `bleedOut` +3 s | 200 | 136 |
| `surv_healing_received_1` | Healing received 1/4 | Stat | Inner | 1 | 1/4 | `healRecv` +4% | 92 | 119 |
| `surv_max_health_1` | Max health 1/5 | Stat | Inner | 1 | 1/5 | `hp` +4 HP | 136 | 63 |
| `surv_miasma_hazard_damage_taken_1` | Miasma / hazard damage taken 1/3 | Stat | Inner | 1 | 1/3 | `hazardDmg` -5% | 219 | 102 |
| `surv_phase_break_effect_1` | Phase break effect 1/2 | Stat | Inner | 1 | 1/2 | `phaseBreak` +0.1 s | 27 | 194 |
| `surv_reactive_break_shockwave_1` | Reactive break shockwave 1/3 | Stat | Inner | 1 | 1/3 | `reactiveShock` +6% | 65 | 185 |
| `surv_revive_speed_1` | Revive speed 1/3 | Stat | Inner | 1 | 1/3 | `reviveSpeed` -6% | 176 | 167 |
| `surv_revived_health_1` | Revived health 1/3 | Stat | Inner | 1 | 1/3 | `reviveHp` +5 pts | 147 | 193 |
| `surv_shield_capacity_1` | Shield capacity 1/4 | Stat | Inner | 1 | 1/4 | `shield` +3% | 115 | 96 |
| `surv_shield_cell_refill_1` | Shield Cell refill 1/3 | Stat | Inner | 1 | 1/3 | `shieldCell` +5% | 100 | 168 |
| `surv_shield_regen_delay_regen_family_1` | Shield regen delay (Regen family) 1/3 | Stat | Inner | 1 | 1/3 | `shieldRegenDelay` -0.4 s | 158 | 116 |
| `surv_shield_regen_delay_regen_family_3` | Shield regen delay (Regen family) 3/3 | Stat | Inner | 1 | 3/3 | `shieldRegenDelay` -0.4 s | 40 | 239 |
| `surv_shield_regen_rate_regen_family_1` | Shield regen rate (Regen family) 1/3 | Stat | Inner | 1 | 1/3 | `shieldRegen` +8% | 52 | 141 |
| `surv_aegis_damage_reduction_2` | Aegis damage reduction 2/2 | Stat | Mid | 1 | 2/2 | `aegisDr` +2% | 79 | 372 |
| `surv_consumable_heal_use_speed_3` | Consumable / heal use speed 3/3 | Stat | Mid | 1 | 3/3 | `healUse` -5% | 91 | 273 |
| `surv_downed_bleed_out_time_2` | Downed bleed-out time 2/3 | Stat | Mid | 1 | 2/3 | `bleedOut` +3 s | 66 | 327 |
| `surv_healing_received_3` | Healing received 3/4 | Stat | Mid | 1 | 3/4 | `healRecv` +4% | 188 | 330 |
| `surv_healing_received_4` | Healing received 4/4 | Stat | Mid | 1 | 4/4 | `healRecv` +4% | 242 | 156 |
| `surv_max_health_3` | Max health 3/5 | Stat | Mid | 1 | 3/5 | `hp` +4 HP | 279 | 257 |
| `surv_max_health_4` | Max health 4/5 | Stat | Mid | 1 | 4/5 | `hp` +4 HP | 127 | 258 |
| `surv_max_health_5` | Max health 5/5 | Stat | Mid | 1 | 5/5 | `hp` +4 HP | 207 | 262 |
| `surv_miasma_hazard_damage_taken_2` | Miasma / hazard damage taken 2/3 | Stat | Mid | 1 | 2/3 | `hazardDmg` -5% | 53 | 283 |
| `surv_miasma_hazard_damage_taken_3` | Miasma / hazard damage taken 3/3 | Stat | Mid | 1 | 3/3 | `hazardDmg` -5% | 252 | 285 |
| `surv_phase_break_effect_2` | Phase break effect 2/2 | Stat | Mid | 1 | 2/2 | `phaseBreak` +0.1 s | 326 | 195 |
| `surv_reactive_break_shockwave_2` | Reactive break shockwave 2/3 | Stat | Mid | 1 | 2/3 | `reactiveShock` +6% | 344 | 161 |
| `surv_revive_speed_3` | Revive speed 3/3 | Stat | Mid | 1 | 3/3 | `reviveSpeed` -6% | 303 | 141 |
| `surv_revived_health_3` | Revived health 3/3 | Stat | Mid | 1 | 3/3 | `reviveHp` +5 pts | 284 | 175 |
| `surv_shield_capacity_3` | Shield capacity 3/4 | Stat | Mid | 1 | 3/4 | `shield` +3% | 304 | 227 |
| `surv_shield_capacity_4` | Shield capacity 4/4 | Stat | Mid | 1 | 4/4 | `shield` +3% | 161 | 239 |
| `surv_shield_cell_refill_3` | Shield Cell refill 3/3 | Stat | Mid | 1 | 3/3 | `shieldCell` +5% | 261 | 122 |
| `surv_shield_regen_rate_regen_family_3` | Shield regen rate (Regen family) 3/3 | Stat | Mid | 1 | 3/3 | `shieldRegen` +8% | 104 | 317 |
| `surv_consumable_heal_use_speed_2` | Consumable / heal use speed 2/3 | Stat | Outer | 1 | 2/3 | `healUse` -5% | 202 | 375 |
| `surv_downed_bleed_out_time_3` | Downed bleed-out time 3/3 | Stat | Outer | 1 | 3/3 | `bleedOut` +3 s | 296 | 306 |
| `surv_healing_received_2` | Healing received 2/4 | Stat | Outer | 1 | 2/4 | `healRecv` +4% | 386 | 180 |
| `surv_max_health_2` | Max health 2/5 | Stat | Outer | 1 | 2/5 | `hp` +4 HP | 54 | 423 |
| `surv_reactive_break_shockwave_3` | Reactive break shockwave 3/3 | Stat | Outer | 1 | 3/3 | `reactiveShock` +6% | 267 | 332 |
| `surv_revive_speed_2` | Revive speed 2/3 | Stat | Outer | 1 | 2/3 | `reviveSpeed` -6% | 235 | 355 |
| `surv_revived_health_2` | Revived health 2/3 | Stat | Outer | 1 | 2/3 | `reviveHp` +5 pts | 323 | 278 |
| `surv_shield_capacity_2` | Shield capacity 2/4 | Stat | Outer | 1 | 2/4 | `shield` +3% | 92 | 416 |
| `surv_shield_cell_refill_2` | Shield Cell refill 2/3 | Stat | Outer | 1 | 2/3 | `shieldCell` +5% | 347 | 247 |
| `surv_shield_regen_delay_regen_family_2` | Shield regen delay (Regen family) 2/3 | Stat | Outer | 1 | 2/3 | `shieldRegenDelay` -0.4 s | 130 | 406 |
| `surv_shield_regen_rate_regen_family_2` | Shield regen rate (Regen family) 2/3 | Stat | Outer | 1 | 2/3 | `shieldRegen` +8% | 368 | 215 |
| `surv_active_fortify` | Fortify | Active | Inner | 2 |  | For 5s, take 45% less damage and gain immunity to knockback, hazards and status effects, while moving 15% slower. (Sl… | 114 | 214 |
| `surv_active_kinetic_pulse` | Kinetic Pulse | Active | Mid | 2 |  | Release a shockwave around yourself that shoves enemies back, wipes incoming enemy projectiles in the blast, and gran… | 153 | 348 |
| `surv_keystone_second_wind` | Second Wind | Keystone | Inner | 2 |  | The first time per raid you drop below 25% HP, heal 10 HP over 4s and gain +8% move speed for 2.5s. (Once per raid) ·… | 78 | 229 |
| `surv_keystone_shield_siphon` | Shield Siphon | Keystone | Mid | 2 |  | Kills restore 3 shield charge while wearing a shield. (5s cooldown) · Toggle On/Off on its node. | 117 | 362 |
| `surv_keystone_last_stand` | Last Stand | Keystone | Outer | 2 |  | The first lethal hit per raid leaves you at 1 HP with 0.75s of brief damage immunity. (Once per raid · outer capstone… | 167 | 392 |

### Mobility & Stealth (47 nodes)

| ID | Name | Type | Tier | Cost | Rank | Stat / effect | x | y |
|---|---|---|---|---:|---|---|---:|---:|
| `mobility_dodge_distance_1` | Dodge distance 1/3 | Stat | Inner | 1 | 1/3 | `dodgeDist` +3% | -129 | 147 |
| `mobility_dodge_invulnerability_1` | Dodge invulnerability 1/2 | Stat | Inner | 1 | 1/2 | `dodgeInvuln` +0.03 s | -24 | 195 |
| `mobility_dodge_noise_1` | Dodge noise 1/3 | Stat | Inner | 1 | 1/3 | `dodgeNoise` -6% | -68 | 232 |
| `mobility_dodge_stamina_cost_1` | Dodge stamina cost 1/4 | Stat | Inner | 1 | 1/4 | `dodgeCost` -4% | -98 | 170 |
| `mobility_footstep_walk_noise_1` | Footstep (walk) noise 1/4 | Stat | Inner | 1 | 1/4 | `walkNoise` -5% | -176 | 86 |
| `mobility_footstep_walk_noise_4` | Footstep (walk) noise 4/4 | Stat | Inner | 1 | 4/4 | `walkNoise` -5% | -138 | 199 |
| `mobility_max_stamina_1` | Max stamina 1/4 | Stat | Inner | 1 | 1/4 | `stamina` +4 | -56 | 139 |
| `mobility_move_speed_1` | Move speed 1/5 | Stat | Inner | 1 | 1/5 | `speed` +1.5% | -18 | 149 |
| `mobility_overweight_penalty_1` | Overweight penalty 1/3 | Stat | Inner | 1 | 1/3 | `overweight` -5% | -104 | 218 |
| `mobility_sprint_noise_1` | Sprint noise 1/4 | Stat | Inner | 1 | 1/4 | `sprintNoise` -6% | -156 | 119 |
| `mobility_sprint_noise_4` | Sprint noise 4/4 | Stat | Inner | 1 | 4/4 | `sprintNoise` -6% | -29 | 240 |
| `mobility_sprint_stamina_drain_1` | Sprint stamina drain 1/3 | Stat | Inner | 1 | 1/3 | `sprintDrain` -4% | -62 | 186 |
| `mobility_sprint_stamina_drain_3` | Sprint stamina drain 3/3 | Stat | Inner | 1 | 3/3 | `sprintDrain` -4% | -215 | 112 |
| `mobility_stamina_regen_1` | Stamina regen 1/4 | Stat | Inner | 1 | 1/4 | `staminaRegen` +5% | -85 | 124 |
| `mobility_stamina_regen_delay_1` | Stamina regen delay 1/3 | Stat | Inner | 1 | 1/3 | `staminaDelay` -0.05 s | -118 | 93 |
| `mobility_dodge_distance_3` | Dodge distance 3/3 | Stat | Mid | 1 | 3/3 | `dodgeDist` +3% | -35 | 286 |
| `mobility_dodge_invulnerability_2` | Dodge invulnerability 2/2 | Stat | Mid | 1 | 2/2 | `dodgeInvuln` +0.03 s | -329 | 190 |
| `mobility_dodge_noise_2` | Dodge noise 2/3 | Stat | Mid | 1 | 2/3 | `dodgeNoise` -6% | -291 | 164 |
| `mobility_dodge_stamina_cost_3` | Dodge stamina cost 3/4 | Stat | Mid | 1 | 3/4 | `dodgeCost` -4% | -41 | 332 |
| `mobility_dodge_stamina_cost_4` | Dodge stamina cost 4/4 | Stat | Mid | 1 | 4/4 | `dodgeCost` -4% | -193 | 327 |
| `mobility_footstep_walk_noise_2` | Footstep (walk) noise 2/4 | Stat | Mid | 1 | 2/4 | `walkNoise` -5% | -85 | 370 |
| `mobility_footstep_walk_noise_3` | Footstep (walk) noise 3/4 | Stat | Mid | 1 | 3/4 | `walkNoise` -5% | -245 | 227 |
| `mobility_max_stamina_3` | Max stamina 3/4 | Stat | Mid | 1 | 3/4 | `stamina` +4 | -158 | 345 |
| `mobility_max_stamina_4` | Max stamina 4/4 | Stat | Mid | 1 | 4/4 | `stamina` +4 | -232 | 171 |
| `mobility_move_speed_3` | Move speed 3/5 | Stat | Mid | 1 | 3/5 | `speed` +1.5% | -122 | 360 |
| `mobility_move_speed_4` | Move speed 4/5 | Stat | Mid | 1 | 4/5 | `speed` +1.5% | -207 | 201 |
| `mobility_move_speed_5` | Move speed 5/5 | Stat | Mid | 1 | 5/5 | `speed` +1.5% | -186 | 278 |
| `mobility_overweight_penalty_3` | Overweight penalty 3/3 | Stat | Mid | 1 | 3/3 | `overweight` -5% | -253 | 138 |
| `mobility_sprint_noise_2` | Sprint noise 2/4 | Stat | Mid | 1 | 2/4 | `sprintNoise` -6% | -46 | 377 |
| `mobility_stamina_regen_3` | Stamina regen 3/4 | Stat | Mid | 1 | 3/4 | `staminaRegen` +5% | -256 | 281 |
| `mobility_stamina_regen_4` | Stamina regen 4/4 | Stat | Mid | 1 | 4/4 | `staminaRegen` +5% | -110 | 266 |
| `mobility_stamina_regen_delay_3` | Stamina regen delay 3/3 | Stat | Mid | 1 | 3/3 | `staminaDelay` -0.05 s | -217 | 254 |
| `mobility_dodge_distance_2` | Dodge distance 2/3 | Stat | Outer | 1 | 2/3 | `dodgeDist` +3% | -128 | 406 |
| `mobility_dodge_noise_3` | Dodge noise 3/3 | Stat | Outer | 1 | 3/3 | `dodgeNoise` -6% | -200 | 376 |
| `mobility_dodge_stamina_cost_2` | Dodge stamina cost 2/4 | Stat | Outer | 1 | 2/4 | `dodgeCost` -4% | -321 | 280 |
| `mobility_max_stamina_2` | Max stamina 2/4 | Stat | Outer | 1 | 2/4 | `stamina` +4 | -367 | 216 |
| `mobility_move_speed_2` | Move speed 2/5 | Stat | Outer | 1 | 2/5 | `speed` +1.5% | -385 | 182 |
| `mobility_overweight_penalty_2` | Overweight penalty 2/3 | Stat | Outer | 1 | 2/3 | `overweight` -5% | -265 | 333 |
| `mobility_sprint_noise_3` | Sprint noise 3/4 | Stat | Outer | 1 | 3/4 | `sprintNoise` -6% | -233 | 356 |
| `mobility_sprint_stamina_drain_2` | Sprint stamina drain 2/3 | Stat | Outer | 1 | 2/3 | `sprintDrain` -4% | -346 | 249 |
| `mobility_stamina_regen_2` | Stamina regen 2/4 | Stat | Outer | 1 | 2/4 | `staminaRegen` +5% | -52 | 423 |
| `mobility_stamina_regen_delay_2` | Stamina regen delay 2/3 | Stat | Outer | 1 | 2/3 | `staminaDelay` -0.05 s | -90 | 416 |
| `mobility_active_holo_decoy` | Holo Decoy | Active | Inner | 2 |  | Send a holographic decoy running forward for 5s to pull enemy aggro and gunfire away from you. (Slot hotkey (Z / X / … | -168 | 174 |
| `mobility_active_burst_sprint` | Burst Sprint | Active | Mid | 2 |  | +20% move speed and free sprinting for 4s. (Slot hotkey (Z / X / C) · 30s cooldown) | -283 | 253 |
| `mobility_keystone_shadow_step` | Shadow Step | Keystone | Inner | 2 |  | Dodging cuts footstep and sprint noise by 60% for 2s. (14s cooldown) · Toggle On/Off on its node. | -194 | 145 |
| `mobility_keystone_light_pack` | Light Pack | Keystone | Mid | 2 |  | Overweight speed and stamina penalties are 15% weaker. (Toggle On/Off on its node) · Toggle On/Off on its node. | -308 | 223 |
| `mobility_keystone_escape_artist` | Escape Artist | Keystone | Outer | 2 |  | +5% move speed and −10% damage taken near an active extraction Waypoint or hatch. (Outer capstone) · Toggle On/Off on… | -294 | 308 |

### Tech, Drones & Scavenging (79 nodes)

| ID | Name | Type | Tier | Cost | Rank | Stat / effect | x | y |
|---|---|---|---|---:|---|---|---:|---:|
| `tech_ammo_weight_1` | Ammo weight 1/3 | Stat | Inner | 1 | 1/3 | `ammoWeight` -5% | -180 | -77 |
| `tech_bag_slots_1` | Bag slots 1/2 | Stat | Inner | 1 | 1/2 | `slots` +1 | -150 | -10 |
| `tech_carry_weight_1` | Carry weight 1/4 | Stat | Inner | 1 | 1/4 | `weight` +2 | -147 | 29 |
| `tech_container_open_time_1` | Container open time 1/3 | Stat | Inner | 1 | 1/3 | `containerTime` -6% | -192 | 37 |
| `tech_credits_found_1` | Credits found 1/4 | Stat | Inner | 1 | 1/4 | `credits` +3% | -125 | -83 |
| `tech_drone_max_hp_1` | Drone max HP 1/4 | Stat | Inner | 1 | 1/4 | `droneHp` +5% | -173 | -170 |
| `tech_drone_module_cooldown_1` | Drone module cooldown 1/3 | Stat | Inner | 1 | 1/3 | `droneCd` -4% | -287 | -23 |
| `tech_drone_module_range_1` | Drone module range 1/3 | Stat | Inner | 1 | 1/3 | `droneRange` +5% | -281 | -61 |
| `tech_drone_move_follow_speed_1` | Drone move / follow speed 1/3 | Stat | Inner | 1 | 1/3 | `droneSpeed` +5% | -288 | 16 |
| `tech_drone_repair_rate_1` | Drone repair rate 1/3 | Stat | Inner | 1 | 1/3 | `droneRepair` +8% | -238 | 46 |
| `tech_extraction_noise_1` | Extraction noise 1/3 | Stat | Inner | 1 | 1/3 | `extractNoise` -6% | -232 | -70 |
| `tech_hatch_open_time_1` | Hatch open time 1/2 | Stat | Inner | 1 | 1/2 | `hatchTime` +2 s | -240 | -32 |
| `tech_light_radius_1` | Light radius 1/3 | Stat | Inner | 1 | 1/3 | `light` +4% | -136 | -141 |
| `tech_loot_quality_luck_1` | Loot quality (luck) 1/5 | Stat | Inner | 1 | 1/5 | `luck` +3% | -145 | -42 |
| `tech_materials_found_1` | Materials found 1/4 | Stat | Inner | 1 | 1/4 | `materials` +3% | -196 | -1 |
| `tech_medic_shield_relay_efficiency_1` | Medic / Shield Relay efficiency 1/3 | Stat | Inner | 1 | 1/3 | `droneEff` +5% | -283 | 55 |
| `tech_offering_altar_reward_1` | Offering Altar reward 1/3 | Stat | Inner | 1 | 1/3 | `offering` +4% | -198 | -140 |
| `tech_trader_sell_price_1` | Trader sell price 1/3 | Stat | Inner | 1 | 1/3 | `sellPrice` +2 pts | -218 | -106 |
| `tech_turret_ammo_capacity_1` | Turret ammo capacity 1/2 | Stat | Inner | 1 | 1/2 | `turretAmmo` +10% | -255 | -134 |
| `tech_turret_module_damage_1` | Turret Module damage 1/3 | Stat | Inner | 1 | 1/3 | `turretDmg` +5% | -271 | -99 |
| `tech_vision_range_1` | Vision range 1/3 | Stat | Inner | 1 | 1/3 | `vision` +2% | -161 | -112 |
| `tech_waypoint_extraction_timer_1` | Waypoint extraction timer 1/3 | Stat | Inner | 1 | 1/3 | `extractTimer` -3% | -242 | 7 |
| `tech_xp_gain_1` | XP gain 1/4 | Stat | Inner | 1 | 1/4 | `xp` +5% | -192 | -40 |
| `tech_ammo_weight_3` | Ammo weight 3/3 | Stat | Mid | 1 | 3/3 | `ammoWeight` -5% | -384 | -185 |
| `tech_carry_weight_3` | Carry weight 3/4 | Stat | Mid | 1 | 3/4 | `weight` +2 | -426 | 4 |
| `tech_carry_weight_4` | Carry weight 4/4 | Stat | Mid | 1 | 4/4 | `weight` +2 | -309 | -128 |
| `tech_collector_storage_1` | Collector storage 1/1 | Stat | Mid | 1 | 1/1 | `collectorSlots` +1 | -333 | 25 |
| `tech_container_open_time_3` | Container open time 3/3 | Stat | Mid | 1 | 3/3 | `containerTime` -6% | -420 | -74 |
| `tech_credits_found_3` | Credits found 3/4 | Stat | Mid | 1 | 3/4 | `credits` +3% | -365 | -219 |
| `tech_credits_found_4` | Credits found 4/4 | Stat | Mid | 1 | 4/4 | `credits` +3% | -330 | -53 |
| `tech_drone_max_hp_2` | Drone max HP 2/4 | Stat | Mid | 1 | 2/4 | `droneHp` +5% | -418 | 81 |
| `tech_drone_max_hp_4` | Drone max HP 4/4 | Stat | Mid | 1 | 4/4 | `droneHp` +5% | -307 | -224 |
| `tech_drone_module_cooldown_3` | Drone module cooldown 3/3 | Stat | Mid | 1 | 3/3 | `droneCd` -4% | -246 | -226 |
| `tech_drone_module_range_3` | Drone module range 3/3 | Stat | Mid | 1 | 3/3 | `droneRange` +5% | -283 | -254 |
| `tech_drone_move_follow_speed_2` | Drone move / follow speed 2/3 | Stat | Mid | 1 | 2/3 | `droneSpeed` +5% | -319 | -282 |
| `tech_drone_repair_rate_2` | Drone repair rate 2/3 | Stat | Mid | 1 | 2/3 | `droneRepair` +8% | -292 | -310 |
| `tech_extraction_noise_3` | Extraction noise 3/3 | Stat | Mid | 1 | 3/3 | `extractNoise` -6% | -373 | 73 |
| `tech_light_radius_3` | Light radius 3/3 | Stat | Mid | 1 | 3/3 | `light` +4% | -328 | 64 |
| `tech_loot_quality_luck_3` | Loot quality (luck) 3/5 | Stat | Mid | 1 | 3/5 | `luck` +3% | -344 | -252 |
| `tech_loot_quality_luck_4` | Loot quality (luck) 4/5 | Stat | Mid | 1 | 4/5 | `luck` +3% | -334 | -14 |
| `tech_loot_quality_luck_5` | Loot quality (luck) 5/5 | Stat | Mid | 1 | 5/5 | `luck` +3% | -346 | -156 |
| `tech_materials_found_4` | Materials found 4/4 | Stat | Mid | 1 | 4/4 | `materials` +3% | -292 | -163 |
| `tech_medic_shield_relay_efficiency_3` | Medic / Shield Relay efficiency 3/3 | Stat | Mid | 1 | 3/3 | `droneEff` +5% | -371 | -82 |
| `tech_offering_altar_reward_3` | Offering Altar reward 3/3 | Stat | Mid | 1 | 3/3 | `offering` +4% | -361 | -120 |
| `tech_trader_sell_price_3` | Trader sell price 3/3 | Stat | Mid | 1 | 3/3 | `sellPrice` +2 pts | -411 | -112 |
| `tech_turret_ammo_capacity_2` | Turret ammo capacity 2/2 | Stat | Mid | 1 | 2/2 | `turretAmmo` +10% | -424 | 43 |
| `tech_turret_module_damage_3` | Turret Module damage 3/3 | Stat | Mid | 1 | 3/3 | `turretDmg` +5% | -378 | 34 |
| `tech_vision_range_3` | Vision range 3/3 | Stat | Mid | 1 | 3/3 | `vision` +2% | -399 | -149 |
| `tech_xp_gain_3` | XP gain 3/4 | Stat | Mid | 1 | 3/4 | `xp` +5% | -425 | -35 |
| `tech_xp_gain_4` | XP gain 4/4 | Stat | Mid | 1 | 4/4 | `xp` +5% | -271 | -196 |
| `tech_ammo_weight_2` | Ammo weight 2/3 | Stat | Outer | 1 | 2/3 | `ammoWeight` -5% | -518 | 21 |
| `tech_bag_slots_2` | Bag slots 2/2 | Stat | Outer | 1 | 2/2 | `slots` +1 | -417 | -308 |
| `tech_carry_weight_2` | Carry weight 2/4 | Stat | Outer | 1 | 2/4 | `weight` +2 | -329 | -339 |
| `tech_container_open_time_2` | Container open time 2/3 | Stat | Outer | 1 | 2/3 | `containerTime` -6% | -356 | -310 |
| `tech_credits_found_2` | Credits found 2/4 | Stat | Outer | 1 | 2/4 | `credits` +3% | -514 | 60 |
| `tech_drone_max_hp_3` | Drone max HP 3/4 | Stat | Outer | 1 | 3/4 | `droneHp` +5% | -450 | -141 |
| `tech_drone_module_cooldown_2` | Drone module cooldown 2/3 | Stat | Outer | 1 | 2/3 | `droneCd` -4% | -475 | -207 |
| `tech_drone_module_range_2` | Drone module range 2/3 | Stat | Outer | 1 | 2/3 | `droneRange` +5% | -489 | -170 |
| `tech_drone_move_follow_speed_3` | Drone move / follow speed 3/3 | Stat | Outer | 1 | 3/3 | `droneSpeed` +5% | -467 | -65 |
| `tech_drone_repair_rate_3` | Drone repair rate 3/3 | Stat | Outer | 1 | 3/3 | `droneRepair` +8% | -460 | -104 |
| `tech_extraction_noise_2` | Extraction noise 2/3 | Stat | Outer | 1 | 2/3 | `extractNoise` -6% | -515 | -56 |
| `tech_hatch_open_time_2` | Hatch open time 2/2 | Stat | Outer | 1 | 2/2 | `hatchTime` +2 s | -458 | -242 |
| `tech_light_radius_2` | Light radius 2/3 | Stat | Outer | 1 | 2/3 | `light` +4% | -518 | -18 |
| `tech_loot_quality_luck_2` | Loot quality (luck) 2/5 | Stat | Outer | 1 | 2/5 | `luck` +3% | -508 | 99 |
| `tech_materials_found_2` | Materials found 2/4 | Stat | Outer | 1 | 2/4 | `materials` +3% | -392 | -338 |
| `tech_materials_found_3` | Materials found 3/4 | Stat | Outer | 1 | 3/4 | `materials` +3% | -471 | -26 |
| `tech_medic_shield_relay_efficiency_2` | Medic / Shield Relay efficiency 2/3 | Stat | Outer | 1 | 2/3 | `droneEff` +5% | -402 | -247 |
| `tech_offering_altar_reward_2` | Offering Altar reward 2/3 | Stat | Outer | 1 | 2/3 | `offering` +4% | -472 | 13 |
| `tech_trader_sell_price_2` | Trader sell price 2/3 | Stat | Outer | 1 | 2/3 | `sellPrice` +2 pts | -469 | 52 |
| `tech_turret_module_damage_2` | Turret Module damage 2/3 | Stat | Outer | 1 | 2/3 | `turretDmg` +5% | -509 | -95 |
| `tech_vision_range_2` | Vision range 2/3 | Stat | Outer | 1 | 2/3 | `vision` +2% | -463 | 90 |
| `tech_waypoint_extraction_timer_2` | Waypoint extraction timer 2/3 | Stat | Outer | 1 | 2/3 | `extractTimer` -3% | -380 | -280 |
| `tech_waypoint_extraction_timer_3` | Waypoint extraction timer 3/3 | Stat | Outer | 1 | 3/3 | `extractTimer` -3% | -501 | -133 |
| `tech_xp_gain_2` | XP gain 2/4 | Stat | Outer | 1 | 2/4 | `xp` +5% | -439 | -276 |
| `tech_active_emp_pulse` | EMP Pulse | Active | Inner | 2 |  | Release a 160 px electromagnetic blast that stuns machine enemies and turrets for 3s, disables traps, and strips enem… | -234 | -168 |
| `tech_active_tactical_scan` | Tactical Scan | Active | Mid | 2 |  | Send out a 260 px radar pulse that reveals enemies, traps and containers through walls for 6s. (Slot hotkey (Z / X / … | -437 | -178 |
| `tech_keystone_scavenger_s_eye` | Scavenger's Eye | Keystone | Inner | 2 |  | Unopened containers and ground loot within 90 px show a subtle outline through walls. (Toggle On/Off on its node) · T… | -209 | -198 |
| `tech_keystone_careful_hands` | Careful Hands | Keystone | Mid | 2 |  | Opening containers is 50% quieter, and breach / keyed caches have a 5% chance for +1 bonus material. (Toggle On/Off o… | -421 | -213 |
| `tech_keystone_salvage_protocol` | Salvage Protocol | Keystone | Outer | 2 |  | Once per raid, if your drone is destroyed, it returns to your bag at 10% HP (it still drops its carried loot). (Once … | -368 | -371 |

---

## 6. Type / cost cheat sheet

| Type | Count | Default cost | Notes |
|---|---:|---:|---|
| Core | 1 | 0 | Always unlocked (`core`) |
| Stat | 256 | 1 | One `STAT_INFO` key each; stacks additively |
| Active | 10 | 2 | Equip into ability slots |
| Keystone | 15 | 2 | Toggleable passives |
| Slot | 2 | 3 | Gate on points spent (`25` / `60`) |

---

*Generated from live imports of `src/data/attributes.js` + `src/data/skillTreeLayout.json`.*
