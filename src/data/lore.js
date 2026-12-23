// @ts-check
// Journal pages found in raids. Knowledge survives death: once read, a page stays in the journal.
// Optional `room` biases floor drops toward that special room (or 'turret' / 'boss').
export const LORE = [
  { id: 'l01', title: 'Foreman\'s Log, Day 1', map: 'mines', text: 'Struck a seam of black glass at the 40 fathom mark. It is warm to the touch and the drills sing against it. The Company says keep digging.' },
  { id: 'l02', title: 'Foreman\'s Log, Day 19', map: 'mines', text: 'The automata have stopped answering the call-back whistle. They dig on their own now, always toward the glass. We have begun locking the lower galleries.' },
  { id: 'l03', title: 'Foreman\'s Log, last entry', map: 'mines', text: 'The Colossus went down shaft nine and did not come up. Something down there is paying it better than we did.' },
  { id: 'l04', title: 'Torn Prayer Card', map: 'tombs', text: 'Scorma, who waits beneath. Scorma, who is the glass and the hunger in the glass. Take our breath and give us the dark that does not end.' },
  { id: 'l05', title: 'Cartographer\'s Note', map: 'roots', text: 'The roots are not roots. I cut one and it bled something that moved. I have marked the hatch at the north ridge. If I do not return, do not look for me below it.' },
  { id: 'l06', title: 'Crawler\'s Rulebook', map: 'mines', text: 'Rule one: sprint and they hear you. Rule two: the Waypoint takes forever and everything knows when it starts. Rule three: a Hatch Key is a gift. Use it, then run.' },
  { id: 'l07', title: 'Vault Ledger', map: 'tombs', text: 'Inventory sealed under the old seal: four reliquaries, one crown (bone), one key (iron, warm). The key opens only what it was cut for. Do not carry it between places.' },
  { id: 'l08', title: 'Scrawl on a Wall', map: 'roots', text: 'SHE IS AWAKE. BURN THE ROOTS. BURN HER. FIRE IS THE ONLY THING SHE REMEMBERS FEARING.' },
  { id: 'l09', title: 'Trader\'s Receipt', map: 'mines', text: 'Received: 1 crate rifle rounds, 2 heavy shield cells, 1 arc lantern. Paid: 640 and a promise. The promise is the part he will collect on.' },
  { id: 'l10', title: 'Cultist\'s Letter', map: 'tombs', text: 'Brother, the Lich does not speak to us anymore. It only looks at the glass. I think it has finished with the dead and is waiting for the living to come down on their own.' },
  { id: 'l11', title: 'Miasma Study', map: 'tombs', text: 'The violet air rises when the glass is disturbed, roughly nine minutes after first footfall. It thickens from the deep end. Antidote buys half a minute. Leaving buys the rest.' },
  { id: 'l12', title: 'Breach Instructions', map: 'mines', text: 'A jammed door yields if you hold your ground and force it with a melee tool. Everything in the gallery will hear it. Decide if the room is worth the company before you start.' },
  { id: 'l13', title: 'Depot Tally Sheet', map: 'mines', room: 'ammo_depot', text: 'Crates counted: 41. Crates issued: 3. The rest are stamped for \'deep works, shaft nine\'. Nobody on the roster works shaft nine anymore.' },
  { id: 'l14', title: 'Rope Tag, Shaft Nine', map: 'mines', room: 'collapsed_shaft', text: 'Do not lower anyone past the broken rail. The Colossus went down here. We heard the drill for six days, then nothing, then digging again.' },
  { id: 'l15', title: 'Foreman\'s Desk Memo', map: 'mines', room: 'foreman_office', text: 'Lock the lower galleries. If the automata stop answering the whistle, do not go down to fix them. Cut power at the switches and let the Ore Line die.' },
  { id: 'l16', title: 'Scratched Turret Casing', map: 'mines', room: 'turret', text: 'Unit 12 still sweeps its cone nightly. It never shoots the machines. Only us.' },
  { id: 'l17', title: 'Nest Count', map: 'roots', room: 'nest_chamber', text: 'The hounds den here. The seeds in the heart of the nest are warm, like the glass. Do not plant them anywhere but the Heart Tree.' },
  { id: 'l18', title: 'Botanist\'s Sketch', map: 'roots', room: 'glowshroom_grotto', text: 'The glowshrooms grow in rings around the roots. Where they are brightest, the roots are thickest. I think they are feeding on the same thing.' },
  { id: 'l19', title: 'Armory Inventory', map: 'roots', room: 'overgrown_armory', text: 'Racks for thirty rifles. Roots through every one. Whoever stored these came ready for a war and left without firing.' },
  { id: 'l20', title: 'Burned Bark', map: 'roots', room: 'heart_tree', text: 'Three seeds and it blooms. It also calls her. Bring fire.' },
  { id: 'l21', title: 'Candle Keeper\'s List', map: 'tombs', room: 'crypt_candles', text: 'Lit one candle for each of the faithful. We ran out of candles before we ran out of faithful.' },
  { id: 'l22', title: 'Altar Plaque', map: 'tombs', room: 'offering_altar', text: 'Leave something worth having. Take what you are given. The altar accepts one offering, and it does not bargain.' },
  { id: 'l23', title: 'Reliquary Seal Note', map: 'tombs', room: 'reliquary', text: 'Three seals, one order. The plaque remembers it. Get it wrong and the dead hear.' },
  { id: 'l24', title: 'Lich\'s Margin Note', map: 'tombs', room: 'boss', text: 'Bullets tire in me. The glass does not. I wait.' },
];
