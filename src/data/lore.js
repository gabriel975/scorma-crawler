// @ts-check
// Journal pages found in raids. Knowledge survives death: once read, a page stays in the journal.
// Phase 5 PR4 — 24 new pages (6 per biome). Fresh IDs; legacy l01–l24 are purged on SAVE_VERSION 6.
// Optional `room` biases floor drops toward that special room (or 'turret' / 'boss').
export const LORE = [
  // ---- Foundry (f01–f06) ----
  {
    id: 'f01', title: 'Pour Floor Memo', map: 'foundry', room: 'foreman_office',
    text: 'Keep the pour floor clear of crawlers. If the automata stop answering the whistle, cut power at the switches and let the Furnace Line die.',
  },
  {
    id: 'f02', title: 'Shaft Nine Rope Tag', map: 'foundry', room: 'collapsed_shaft',
    text: 'Do not lower anyone past the broken rail. The Colossus went down here. We heard the drill for six days, then nothing, then digging again.',
  },
  {
    id: 'f03', title: 'Depot Tally', map: 'foundry', room: 'ammo_depot',
    text: 'Crates counted: 41. Crates issued: 3. The rest are stamped for deep works, shaft nine. Nobody on the roster works shaft nine anymore.',
  },
  {
    id: 'f04', title: 'Turret Casing Scratch', map: 'foundry', room: 'turret',
    text: 'Unit 12 still sweeps its cone nightly. It never shoots the machines. Only us.',
  },
  {
    id: 'f05', title: 'Crawler\'s Rulebook', map: 'foundry',
    text: 'Rule one: sprint and they hear you. Rule two: the Waypoint takes forever and everything knows when it starts. Rule three: a Hatch Key is a gift. Use it, then run.',
  },
  {
    id: 'f06', title: 'Colossus Last Sighting', map: 'foundry', room: 'boss',
    text: 'The Colossus went down shaft nine and did not come up. Something down there is paying it better than we did.',
  },

  // ---- Conservatory (c01–c06) ----
  {
    id: 'c01', title: 'Nest Count', map: 'conservatory', room: 'nest_chamber',
    text: 'The hounds den here. The seeds in the heart of the nest are warm, like the glass. Do not plant them anywhere but the Heart Tree.',
  },
  {
    id: 'c02', title: 'Botanist\'s Sketch', map: 'conservatory', room: 'glowshroom_grotto',
    text: 'The glowshrooms grow in rings around the roots. Where they are brightest, the roots are thickest. I think they are feeding on the same thing.',
  },
  {
    id: 'c03', title: 'Armory Inventory', map: 'conservatory', room: 'overgrown_armory',
    text: 'Racks for thirty rifles. Roots through every one. Whoever stored these came ready for a war and left without firing.',
  },
  {
    id: 'c04', title: 'Burned Bark', map: 'conservatory', room: 'heart_tree',
    text: 'Three seeds and it blooms. It also calls her. Bring fire.',
  },
  {
    id: 'c05', title: 'Wall Scrawl', map: 'conservatory',
    text: 'SHE IS AWAKE. BURN THE ROOTS. BURN HER. FIRE IS THE ONLY THING SHE REMEMBERS FEARING.',
  },
  {
    id: 'c06', title: 'Cartographer\'s Note', map: 'conservatory',
    text: 'The roots are not roots. I cut one and it bled something that moved. I have marked the hatch at the north ridge. If I do not return, do not look for me below it.',
  },

  // ---- Catacombs (k01–k06) ----
  {
    id: 'k01', title: 'Candle Keeper\'s List', map: 'catacombs', room: 'crypt_candles',
    text: 'Lit one candle for each of the faithful. We ran out of candles before we ran out of faithful.',
  },
  {
    id: 'k02', title: 'Altar Plaque', map: 'catacombs', room: 'offering_altar',
    text: 'Leave something worth having. Take what you are given. The altar accepts one offering, and it does not bargain.',
  },
  {
    id: 'k03', title: 'Reliquary Seal Note', map: 'catacombs', room: 'reliquary',
    text: 'Three seals, one order. The plaque remembers it. Get it wrong and the dead hear.',
  },
  {
    id: 'k04', title: 'Torn Prayer Card', map: 'catacombs',
    text: 'Scorma, who waits beneath. Scorma, who is the glass and the hunger in the glass. Take our breath and give us the dark that does not end.',
  },
  {
    id: 'k05', title: 'Cultist\'s Letter', map: 'catacombs',
    text: 'Brother, the Lich does not speak to us anymore. It only looks at the glass. I think it has finished with the dead and is waiting for the living to come down on their own.',
  },
  {
    id: 'k06', title: 'Lich\'s Margin Note', map: 'catacombs', room: 'boss',
    text: 'Bullets tire in me. The glass does not. I wait.',
  },

  // ---- Observatory (o01–o06) ----
  {
    id: 'o01', title: 'Arrival Gallery Plate', map: 'observatory', room: 'landmark',
    text: 'Welcome the chosen under brass and starlight. The lens still turns. The Archon still listens.',
  },
  {
    id: 'o02', title: 'Lens Workshop Log', map: 'observatory', room: 'landmark',
    text: 'Ground the third glass until it sang. When it cracked, the crack kept singing. We stopped grinding.',
  },
  {
    id: 'o03', title: 'Orrery Alignment Notes', map: 'observatory', room: 'landmark',
    text: 'Three dials, one sky. Align them to the star chart or the chamber forgets which way is down.',
  },
  {
    id: 'o04', title: 'Star-Map Margin', map: 'observatory', room: 'landmark',
    text: 'The map is wrong on purpose. Follow the wrongness and you reach the sanctum. Follow the truth and you walk into void.',
  },
  {
    id: 'o05', title: 'Fractured Archive Slip', map: 'observatory', room: 'landmark',
    text: 'Catalog entry missing. Subject: Aethelgard. Cross-ref: shattered, archon, rift. Status: still turning.',
  },
  {
    id: 'o06', title: 'Sanctum Warning', map: 'observatory', room: 'boss',
    text: 'When the pylons fall and the floor cracks, stay on the core. The Archon does not chase. It remakes the room until you have nowhere left.',
  },
];
