// data.js — the counted content of The Drowned Ledger.
// Every number in the title is counted from these tables:
//   864 cards    = 12 harbour houses x 12 ranks x 6 tide-effects
//   96 captains  = 8 factions x 12 temperaments
//   48 ports     = 8 coasts x 6 hazards
//   36 feats, 5 modes.
// The test suite asserts each count exactly, so the title cannot drift
// away from the game that ships.

// The twelve harbour houses. Each keeps one tide gate of the old port
// and stamps its cards with a suit mark, a colour and a house rule:
// a small bonus that fires when one of its cards is played.
export const HOUSES = [
  { id: 'lantern', name: 'Lantern', suit: '✦', color: '#f2c14e', rule: 'draw', motto: 'We light what the water hides.' },
  { id: 'anchor', name: 'Anchor', suit: '⚓', color: '#7fb2d9', rule: 'shield', motto: 'Hold fast, whatever the tide.' },
  { id: 'gull', name: 'Gull', suit: '🕊', color: '#e8e4d8', rule: 'energy', motto: 'First to every wreck.' },
  { id: 'ledger', name: 'Ledger', suit: '§', color: '#c9a86a', rule: 'salvage', motto: 'Every flood is entered twice.' },
  { id: 'kraken', name: 'Kraken', suit: '🐙', color: '#9b7ed9', rule: 'damage', motto: 'The deep collects its debts.' },
  { id: 'coral', name: 'Coral', suit: '🪸', color: '#f08a7a', rule: 'heal', motto: 'We grow over every ruin.' },
  { id: 'bell', name: 'Bell', suit: '🔔', color: '#e6d28a', rule: 'draw', motto: 'Ring before the wave arrives.' },
  { id: 'rope', name: 'Rope', suit: '🪢', color: '#b08968', rule: 'shield', motto: 'A knot for every current.' },
  { id: 'salt', name: 'Salt', suit: '✧', color: '#a8d8d0', rule: 'weaken', motto: 'We preserve, we sting.' },
  { id: 'storm', name: 'Storm', suit: '⛈', color: '#8fa3c7', rule: 'damage', motto: 'The harbour fears our weather.' },
  { id: 'pearl', name: 'Pearl', suit: '○', color: '#f4ead5', rule: 'salvage', motto: 'Patience, priced by the grain.' },
  { id: 'wreck', name: 'Wreck', suit: '☠', color: '#a3b18a', rule: 'weaken', motto: 'What sank still serves.' },
];

// Twelve ranks, deckhand to harbourmaster. Power and ink cost climb
// together; the top ranks are the ones that drown a harbour outright.
export const RANKS = [
  { name: 'Deckhand', power: 1, cost: 1 },
  { name: 'Rigger', power: 2, cost: 1 },
  { name: 'Lookout', power: 2, cost: 1 },
  { name: 'Bosun', power: 3, cost: 2 },
  { name: 'Pilot', power: 3, cost: 2 },
  { name: 'Quartermaster', power: 4, cost: 2 },
  { name: 'First Mate', power: 4, cost: 3 },
  { name: 'Tide Clerk', power: 5, cost: 3 },
  { name: 'Gate Warden', power: 5, cost: 3 },
  { name: 'Captain', power: 6, cost: 4 },
  { name: 'Admiral', power: 7, cost: 4 },
  { name: 'Harbourmaster', power: 8, cost: 5 },
];

// The six tide-effects — the heart of the game. Playing a card floods
// its own lane by `flood` and drains a neighbouring lane by `drain`
// (the neighbour on the side the arrow points). Flooded lanes fight
// for you; drained lanes expose your cards and feed the enemy's.
export const EFFECTS = [
  { id: 'flood', name: 'Flood', flood: 2, drain: 1, bonus: null, text: 'Flood this lane +2, drain a neighbour −1' },
  { id: 'drain', name: 'Drain', flood: 1, drain: 2, bonus: null, text: 'Flood this lane +1, drain a neighbour −2' },
  { id: 'surge', name: 'Surge', flood: 1, drain: 1, bonus: 'draw', text: 'Flood +1, drain −1, draw a card' },
  { id: 'anchor', name: 'Anchor', flood: 1, drain: 0, bonus: 'shield', text: 'Flood +1, no drain, +2 harbour shield' },
  { id: 'whirl', name: 'Whirlpool', flood: 1, drain: 1, bonus: 'weaken', text: 'Flood +1, drain −1, weaken enemy lane −2' },
  { id: 'mend', name: 'Mend', flood: 1, drain: 1, bonus: 'heal', text: 'Flood +1, drain −1, mend harbour +2' },
];

// One generated card. The arrow side alternates by rank so a hand
// always holds both left-draining and right-draining plays, and the
// house rule rides along as a second, smaller bonus.
export function makeCard(houseIdx, rankIdx, effectIdx) {
  const house = HOUSES[houseIdx];
  const rank = RANKS[rankIdx];
  const effect = EFFECTS[effectIdx];
  return {
    id: houseIdx * 72 + rankIdx * 6 + effectIdx,
    house: houseIdx,
    rank: rankIdx,
    effect: effectIdx,
    name: `${rank.name} of ${house.name}`,
    suit: house.suit,
    color: house.color,
    power: rank.power + (effectIdx === 0 ? 0 : 0),
    cost: rank.cost,
    flood: effect.flood,
    drain: effect.drain,
    side: rankIdx % 2 === 0 ? -1 : 1, // neighbour drained: left / right
    bonus: effect.bonus,
    houseRule: house.rule,
    text: effect.text,
  };
}

// The full 864-card pool, generated once and shared read-only.
export const CARD_POOL = [];
for (let h = 0; h < HOUSES.length; h++) {
  for (let r = 0; r < RANKS.length; r++) {
    for (let e = 0; e < EFFECTS.length; e++) CARD_POOL.push(makeCard(h, r, e));
  }
}

// Eight factions sail the drowned coast; twelve temperaments decide
// how each of their captains actually plays a hand.
export const FACTIONS = [
  { name: 'Lantern Fleet', color: '#f2c14e', houses: [0, 6] },
  { name: 'Anchor Compact', color: '#7fb2d9', houses: [1, 7] },
  { name: 'Gull Parliament', color: '#e8e4d8', houses: [2, 10] },
  { name: 'Ledger Syndicate', color: '#c9a86a', houses: [3, 10] },
  { name: 'Kraken Court', color: '#9b7ed9', houses: [4, 11] },
  { name: 'Coral Sisterhood', color: '#f08a7a', houses: [5, 8] },
  { name: 'Storm Covenant', color: '#8fa3c7', houses: [9, 2] },
  { name: 'Wreck Barons', color: '#a3b18a', houses: [11, 4] },
];

export const TEMPERAMENTS = [
  { name: 'the Patient', aggression: 0.4, floodLove: 0.9, life: 4 },
  { name: 'the Drowner', aggression: 1.0, floodLove: 1.0, life: 0 },
  { name: 'the Accountant', aggression: 0.6, floodLove: 0.5, life: 2 },
  { name: 'the Gambler', aggression: 0.9, floodLove: 0.3, life: 0 },
  { name: 'the Warden', aggression: 0.3, floodLove: 0.7, life: 6 },
  { name: 'the Surgeon', aggression: 0.7, floodLove: 0.6, life: 2 },
  { name: 'the Poet', aggression: 0.5, floodLove: 0.8, life: 2 },
  { name: 'the Butcher', aggression: 1.0, floodLove: 0.2, life: 2 },
  { name: 'the Cartographer', aggression: 0.5, floodLove: 1.0, life: 2 },
  { name: 'the Widow', aggression: 0.8, floodLove: 0.7, life: 4 },
  { name: 'the Child', aggression: 0.9, floodLove: 0.9, life: -2 },
  { name: 'the Harbourmaster', aggression: 0.8, floodLove: 0.8, life: 8 },
];

const CAPTAIN_NAMES = [
  'Mara Vane', 'Tomas Rill', 'Ines Quay', 'Bram Solace', 'Yara Flint',
  'Corin Hale', 'Sable Orr', 'Petra Wynn', 'Dario Menn', 'Lio Castell',
  'Ana Rufo', 'Silas Grey',
];

export const CAPTAINS = [];
for (let f = 0; f < FACTIONS.length; f++) {
  for (let t = 0; t < TEMPERAMENTS.length; t++) {
    CAPTAINS.push({
      id: f * 12 + t,
      name: `${CAPTAIN_NAMES[t]}, ${TEMPERAMENTS[t].name}`,
      faction: FACTIONS[f].name,
      color: FACTIONS[f].color,
      houses: FACTIONS[f].houses,
      aggression: TEMPERAMENTS[t].aggression,
      floodLove: TEMPERAMENTS[t].floodLove,
      lifeBonus: TEMPERAMENTS[t].life,
    });
  }
}

// 48 ports: eight coasts, each with six hazards. A voyage sails
// twelve of them in seeded order; the hazard bends the duel's rules
// before the first card is played, and the port names the captain.
export const COASTS = [
  'the Lantern Coast', 'the Anchor Shoals', 'the Gull Cliffs',
  'the Ledger Reaches', 'the Kraken Deep', 'the Coral Stair',
  'the Storm Verge', 'the Wreck Fields',
];

export const HAZARDS = [
  { id: 'spring', name: 'Spring Tide', text: 'Every lane starts flooded +1', startWater: 1, enemyLife: 0, energy: 0 },
  { id: 'ebb', name: 'Dead Ebb', text: 'Every lane starts drained −1', startWater: -1, enemyLife: 0, energy: 0 },
  { id: 'fog', name: 'Ledger Fog', text: 'The captain shows no intent', startWater: 0, enemyLife: 0, energy: 0, fog: true },
  { id: 'gale', name: 'Gale Market', text: 'You start with +1 ink each turn', startWater: 0, enemyLife: 0, energy: 1 },
  { id: 'fortress', name: 'Fortress Harbour', text: 'Enemy harbour +8 life', startWater: 0, enemyLife: 8, energy: 0 },
  { id: 'wreckage', name: 'Wreckage', text: 'Both harbours start battered −4', startWater: 0, enemyLife: -4, energy: 0, playerLife: -4 },
];

const PORT_STEMS = ['Port', 'Harbour', 'Quay', 'Roads', 'Landing', 'Gate'];
const PORT_NAMES = [
  'Vane', 'Rill', 'Quay', 'Solace', 'Flint', 'Hale',
  'Orr', 'Wynn', 'Menn', 'Castell', 'Rufo', 'Grey',
  'Ansel', 'Brack', 'Cinder', 'Dulse', 'Ember', 'Fathom',
  'Garnet', 'Hollow', 'Ivo', 'Juniper', 'Kelvin', 'Lumen',
  'Marsh', 'Nadir', 'Opal', 'Pell', 'Quill', 'Rook',
  'Silt', 'Tarn', 'Umber', 'Vale', 'Wick', 'Yarn',
  'Zeal', 'Alder', 'Brine', 'Cove', 'Drift', 'Eel',
  'Foam', 'Gale', 'Hull', 'Inlet', 'Jetty', 'Keel',
];

export const PORTS = [];
for (let c = 0; c < COASTS.length; c++) {
  for (let h = 0; h < HAZARDS.length; h++) {
    const i = c * 6 + h;
    PORTS.push({
      id: i,
      name: `${PORT_STEMS[h]} ${PORT_NAMES[i]}`,
      coast: COASTS[c],
      hazard: HAZARDS[h],
    });
  }
}

// 36 feats. Each watches one lifetime statistic; the engine reports
// the statistic, the feat table decides what counts as glory.
export const FEATS = [
  ['first-flood', 'First Flood', 'Flood a lane for the first time', 'floods', 1],
  ['tide-turner', 'Tide Turner', 'Flood 25 lanes in your career', 'floods', 25],
  ['drowned-coast', 'The Drowned Coast', 'Flood 100 lanes in your career', 'floods', 100],
  ['dry-dock', 'Dry Dock', 'Drain 10 neighbouring lanes', 'drains', 10],
  ['ebb-master', 'Ebb Master', 'Drain 50 neighbouring lanes', 'drains', 50],
  ['full-ledger', 'Full Ledger', 'Play 50 cards', 'cardsPlayed', 50],
  ['harbour-clerk', 'Harbour Clerk', 'Play 200 cards', 'cardsPlayed', 200],
  ['first-harbour', 'First Harbour', 'Drown your first enemy harbour', 'wins', 1],
  ['five-ports', 'Five Ports', 'Win 5 duels', 'wins', 5],
  ['voyager', 'Voyager', 'Win 12 duels — a full voyage', 'wins', 12],
  ['grand-voyage', 'Grand Voyage', 'Win 30 duels', 'wins', 30],
  ['close-call', 'Close Call', 'Win with 3 or less harbour life left', 'closeWins', 1],
  ['untouched', 'Untouched', 'Win a duel at full harbour life', 'flawlessWins', 1],
  ['big-clash', 'Big Clash', 'Deal 10 damage in one lane clash', 'bigClashes', 1],
  ['harbour-breaker', 'Harbour Breaker', 'Deal 15 damage in one lane clash', 'hugeClashes', 1],
  ['triple-flood', 'Triple Flood', 'Hold all three lanes flooded at once', 'tripleFloods', 1],
  ['deep-water', 'Deep Water', 'Raise one lane to +3 water', 'deepWater', 1],
  ['bone-dry', 'Bone Dry', 'Drain one lane to −3 water', 'boneDry', 1],
  ['shield-wall', 'Shield Wall', 'Gain 20 harbour shield in total', 'shieldGained', 20],
  ['mender', 'Mender', 'Mend 20 harbour life in total', 'lifeMended', 20],
  ['salvager', 'Salvager', 'Earn 50 salvage', 'salvageEarned', 50],
  ['rich-clerk', 'Rich Clerk', 'Earn 200 salvage', 'salvageEarned', 200],
  ['drafter', 'Drafter', 'Finish a draft deck', 'drafts', 1],
  ['daily-clerk', 'Daily Clerk', 'Play a Daily Seed duel', 'dailies', 1],
  ['endless', 'Endless Tide', 'Survive 3 endless captains in one run', 'endlessBest', 3],
  ['captain-slayer', 'Captain Slayer', 'Beat 10 different captains', 'captainsBeaten', 10],
  ['all-factions', 'All Factions', 'Beat a captain of every faction', 'factionsBeaten', 8],
  ['port-hopper', 'Port Hopper', 'Win at 10 different ports', 'portsWon', 10],
  ['every-coast', 'Every Coast', 'Win on all 8 coasts', 'coastsWon', 8],
  ['harbourmaster-card', 'The Harbourmaster', 'Play a Harbourmaster card', 'harbourmasters', 1],
  ['cheap-trick', 'Cheap Trick', 'Win a lane with a 1-power card', 'cheapWins', 1],
  ['comeback', 'Comeback', 'Win after falling to 5 life or less', 'comebacks', 1],
  ['long-duel', 'Long Duel', 'Win a duel lasting 12 turns', 'longDuels', 1],
  ['swift-drowning', 'Swift Drowning', 'Win a duel in 4 turns or fewer', 'swiftWins', 1],
  ['ink-saver', 'Ink Saver', 'End a turn with 3 ink unspent', 'inkSaved', 1],
  ['ledger-complete', 'Ledger Complete', 'Unlock 20 other feats', 'featsUnlocked', 20],
].map(([id, name, text, stat, goal]) => ({ id, name, text, stat, goal }));

export const MODES = [
  { id: 'voyage', name: 'Voyage', text: 'Sail 12 ports, draft and refit between duels' },
  { id: 'duel', name: 'Duel', text: 'One captain, one harbour, no mercy' },
  { id: 'draft', name: 'Draft', text: 'Pick 10 cards from 30, then duel' },
  { id: 'daily', name: 'Daily Seed', text: 'Today’s seeded captain for everyone' },
  { id: 'endless', name: 'Endless Tide', text: 'Captains keep coming; how long do you float?' },
];

export const COUNTS = {
  cards: CARD_POOL.length,
  captains: CAPTAINS.length,
  ports: PORTS.length,
  feats: FEATS.length,
  houses: HOUSES.length,
  ranks: RANKS.length,
  effects: EFFECTS.length,
  modes: MODES.length,
};
