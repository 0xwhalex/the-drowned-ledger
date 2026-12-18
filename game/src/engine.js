// engine.js — the pure rules of The Drowned Ledger.
// No DOM, no timers, no Math.random: a seeded RNG drives every deck,
// draft and captain, so any duel replays byte-for-byte from its seed
// and the logic test can prove the rules without a browser.
//
// The twist, as a rule: playing a card FLOODS its lane (your cards
// there fight harder) and DRAINS a neighbouring lane (your cards
// there are exposed, the enemy's feed). Water is clamped to −3…+3.
// At the end of your turn the captain plays the telegraphed intent,
// then all three lanes clash: the stronger side deals the difference
// to the opposing harbour, and every card in the lane is spent.

import { CARD_POOL, CAPTAINS, PORTS, FEATS } from './data.js';

export const WATER_MIN = -3;
export const WATER_MAX = 3;
export const HARBOUR_LIFE = 30;
export const HAND_SIZE = 5;

// Small deterministic RNG (mulberry32). Same seed, same voyage.
export function rng(seed) {
  let a = (seed >>> 0) || 1;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle(list, rand) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// A fair deck: ranks weighted low, every house and effect present.
// Drafted decks pass their picked card ids instead.
export function buildDeck(rand, pickedIds = null) {
  if (pickedIds && pickedIds.length) {
    const cards = pickedIds.map((id) => CARD_POOL[id]);
    while (cards.length < 20) cards.push(CARD_POOL[Math.floor(rand() * CARD_POOL.length)]);
    return shuffle(cards, rand);
  }
  const cards = [];
  for (let i = 0; i < 24; i++) {
    const rankRoll = rand();
    const rank = rankRoll < 0.45 ? Math.floor(rand() * 4)
      : rankRoll < 0.8 ? 4 + Math.floor(rand() * 4)
        : 8 + Math.floor(rand() * 4);
    const house = Math.floor(rand() * 12);
    const effect = Math.floor(rand() * 6);
    cards.push(CARD_POOL[house * 72 + rank * 6 + effect]);
  }
  return shuffle(cards, rand);
}

// The captain's deck leans on their faction's two houses.
export function buildCaptainDeck(captain, rand) {
  const cards = [];
  for (let i = 0; i < 24; i++) {
    const house = captain.houses[Math.floor(rand() * captain.houses.length)];
    const rankRoll = rand();
    const rank = rankRoll < 0.4 ? Math.floor(rand() * 4)
      : rankRoll < 0.78 ? 4 + Math.floor(rand() * 4)
        : 8 + Math.floor(rand() * 4);
    const effect = Math.floor(rand() * 6);
    cards.push(CARD_POOL[house * 72 + rank * 6 + effect]);
  }
  return shuffle(cards, rand);
}

export function dailySeed(date = new Date()) {
  return date.getUTCFullYear() * 10000 + (date.getUTCMonth() + 1) * 100 + date.getUTCDate();
}

// Start a duel. Options: seed, mode, captainId, portId, pickedIds
// (drafted deck), playerLife carry-over for voyage/endless runs.
export function newDuel(opts = {}) {
  const seed = opts.seed ?? 1;
  const rand = rng(seed);
  const captain = CAPTAINS[opts.captainId ?? Math.floor(rand() * CAPTAINS.length)];
  const port = PORTS[opts.portId ?? Math.floor(rand() * PORTS.length)];
  const hazard = port.hazard;
  const state = {
    seed,
    mode: opts.mode || 'duel',
    captain,
    port,
    fog: !!hazard.fog,
    turn: 1,
    phase: 'play', // play | won | lost
    playerLife: (opts.playerLife ?? HARBOUR_LIFE) + (hazard.playerLife || 0),
    enemyLife: HARBOUR_LIFE + captain.lifeBonus + (hazard.enemyLife || 0),
    playerShield: 0,
    enemyShield: 0,
    maxInk: 4 + (hazard.energy || 0),
    ink: 4 + (hazard.energy || 0),
    enemyInk: 4,
    lanes: [0, 1, 2].map(() => ({
      water: hazard.startWater || 0,
      player: [],
      enemy: [],
      weaken: 0, // whirlpool penalty on the enemy side this clash
      playerWeaken: 0, // and the captain's whirlpool penalty on yours
    })),
    deck: buildDeck(rand, opts.pickedIds),
    discard: [],
    hand: [],
    enemyDeck: buildCaptainDeck(captain, rand),
    enemyDiscard: [],
    enemyHand: [],
    intent: null, // { handIndex, lane } — telegraphed, and honest
    log: [],
    salvage: opts.salvage || 0,
    stats: {
      floods: 0, drains: 0, cardsPlayed: 0, shieldGained: 0,
      lifeMended: 0, salvageEarned: 0, bigClashes: 0, hugeClashes: 0,
      tripleFloods: 0, deepWater: 0, boneDry: 0, harbourmasters: 0,
      cheapWins: 0, inkSaved: 0, lowestLife: HARBOUR_LIFE,
    },
    rand,
  };
  drawCards(state, HAND_SIZE);
  drawEnemy(state, HAND_SIZE);
  planIntent(state);
  log(state, `${captain.name} of the ${captain.faction} holds ${port.name}.`);
  log(state, `${port.hazard.name}: ${port.hazard.text}.`);
  return state;
}

export function log(state, line) {
  state.log.push(line);
  if (state.log.length > 40) state.log.shift();
}

export function drawCards(state, n) {
  for (let i = 0; i < n; i++) {
    if (!state.deck.length) {
      if (!state.discard.length) return;
      state.deck = shuffle(state.discard, state.rand);
      state.discard = [];
    }
    if (state.hand.length < 7) state.hand.push(state.deck.pop());
  }
}

export function drawEnemy(state, n) {
  for (let i = 0; i < n; i++) {
    if (!state.enemyDeck.length) {
      if (!state.enemyDiscard.length) return;
      state.enemyDeck = shuffle(state.enemyDiscard, state.rand);
      state.enemyDiscard = [];
    }
    if (state.enemyHand.length < 7) state.enemyHand.push(state.enemyDeck.pop());
  }
}

// House Accord: cards of one harbour house fight as a crew. Every
// card in a same-house group of two or more adds +2, so a Kraken pair
// is worth +4 and a Kraken trio +6 on top of their printed power.
// The accord is why hands are worth reading before you flood: the
// tide decides where you can afford to keep a crew together.
export function accordFor(cards) {
  const byHouse = new Map();
  for (const card of cards) byHouse.set(card.house, (byHouse.get(card.house) || 0) + 1);
  const crews = [...byHouse.entries()]
    .filter(([, n]) => n >= 2)
    .map(([house, count]) => ({ house, count, bonus: count * 2 }));
  return { crews, bonus: crews.reduce((sum, c) => sum + c.bonus, 0) };
}

export function laneAccord(state, laneIdx, side) {
  const lane = state.lanes[laneIdx];
  return accordFor(side === 'player' ? lane.player : lane.enemy);
}

// Effective fighting power of one side of a lane. Flooded water
// (positive) arms the player; drained water (negative) arms the
// captain. That asymmetry is the whole game.
export function lanePower(state, laneIdx, side) {
  const lane = state.lanes[laneIdx];
  const cards = side === 'player' ? lane.player : lane.enemy;
  if (!cards.length) return 0;
  const base = cards.reduce((sum, c) => sum + c.power, 0) + accordFor(cards).bonus;
  if (side === 'player') return Math.max(0, base + Math.max(0, lane.water) - lane.playerWeaken);
  return Math.max(0, base + Math.max(0, -lane.water) - lane.weaken);
}

function clampWater(state, laneIdx) {
  const lane = state.lanes[laneIdx];
  lane.water = Math.max(WATER_MIN, Math.min(WATER_MAX, lane.water));
  if (lane.water >= WATER_MAX) state.stats.deepWater = 1;
  if (lane.water <= WATER_MIN) state.stats.boneDry = 1;
  if (state.lanes.every((l) => l.water > 0)) state.stats.tripleFloods = 1;
}

// The neighbour a card drains: its arrow side, wrapping at the edges
// is forbidden — an edge card drains inward instead, so the drain
// always lands on a real neighbouring lane.
export function drainLane(card, laneIdx) {
  const target = laneIdx + card.side;
  if (target < 0) return laneIdx + 1;
  if (target > 2) return laneIdx - 1;
  return target;
}

// Apply a card's tide + bonuses for one side. The captain's cards
// flood toward themselves: their flood pushes water negative (which
// arms them) and their drain pushes a neighbour positive.
function applyTide(state, card, laneIdx, side) {
  const dir = side === 'player' ? 1 : -1;
  state.lanes[laneIdx].water += dir * card.flood;
  clampWater(state, laneIdx);
  if (card.drain > 0) {
    const target = drainLane(card, laneIdx);
    state.lanes[target].water -= dir * card.drain;
    clampWater(state, target);
    if (side === 'player') state.stats.drains++;
  }
  if (side === 'player') state.stats.floods++;
}

function applyBonus(state, card, laneIdx, side) {
  const bonuses = [card.bonus, card.houseRule].filter(Boolean);
  for (const bonus of bonuses) {
    if (bonus === 'draw' && side === 'player') drawCards(state, 1);
    if (bonus === 'draw' && side === 'enemy') drawEnemy(state, 1);
    if (bonus === 'shield') {
      if (side === 'player') { state.playerShield += 2; state.stats.shieldGained += 2; }
      else state.enemyShield += 2;
    }
    if (bonus === 'heal') {
      if (side === 'player') {
        const healed = Math.min(2, HARBOUR_LIFE - state.playerLife);
        state.playerLife += Math.max(0, healed);
        state.stats.lifeMended += Math.max(0, healed);
      } else state.enemyLife += 2;
    }
    if (bonus === 'damage') {
      if (side === 'player') damageHarbour(state, 'enemy', 1);
      else damageHarbour(state, 'player', 1);
    }
    if (bonus === 'energy' && side === 'player') state.ink += 1;
    if (bonus === 'salvage' && side === 'player') {
      state.salvage += 2; state.stats.salvageEarned += 2;
    }
    if (bonus === 'weaken') {
      if (side === 'player') state.lanes[laneIdx].weaken += 2;
      else state.lanes[laneIdx].playerWeaken += 2;
    }
  }
}

export function damageHarbour(state, side, amount) {
  if (amount <= 0) return 0;
  if (side === 'player') {
    const blocked = Math.min(state.playerShield, amount);
    state.playerShield -= blocked;
    state.playerLife -= amount - blocked;
    state.stats.lowestLife = Math.min(state.stats.lowestLife, state.playerLife);
  } else {
    const blocked = Math.min(state.enemyShield, amount);
    state.enemyShield -= blocked;
    state.enemyLife -= amount - blocked;
  }
  checkEnd(state);
  return amount;
}

export function checkEnd(state) {
  if (state.phase !== 'play') return state.phase;
  if (state.enemyLife <= 0) {
    state.phase = 'won';
    log(state, `${state.port.name} is yours — the enemy harbour drowns.`);
  } else if (state.playerLife <= 0) {
    state.phase = 'lost';
    log(state, 'Your harbour goes under. The ledger closes.');
  }
  return state.phase;
}

// Play hand[handIndex] into a lane. Returns { ok } or { ok:false, why }.
export function playCard(state, handIndex, laneIdx) {
  if (state.phase !== 'play') return { ok: false, why: 'duel over' };
  const card = state.hand[handIndex];
  if (!card) return { ok: false, why: 'no such card' };
  if (laneIdx < 0 || laneIdx > 2) return { ok: false, why: 'no such lane' };
  if (card.cost > state.ink) return { ok: false, why: 'not enough ink' };
  state.ink -= card.cost;
  state.hand.splice(handIndex, 1);
  state.lanes[laneIdx].player.push(card);
  state.stats.cardsPlayed++;
  if (card.rank === 11) state.stats.harbourmasters = 1;
  applyTide(state, card, laneIdx, 'player');
  applyBonus(state, card, laneIdx, 'player');
  const drained = card.drain > 0 ? `, lane ${drainLane(card, laneIdx) + 1} drained` : '';
  log(state, `You play ${card.name} (${card.power} PWR) into lane ${laneIdx + 1}: flooded${drained}.`);
  checkEnd(state);
  return { ok: true, card };
}

function playEnemyCard(state, handIndex, laneIdx) {
  const card = state.enemyHand[handIndex];
  if (!card || card.cost > state.enemyInk) return false;
  state.enemyInk -= card.cost;
  state.enemyHand.splice(handIndex, 1);
  state.lanes[laneIdx].enemy.push(card);
  applyTide(state, card, laneIdx, 'enemy');
  applyBonus(state, card, laneIdx, 'enemy');
  log(state, `${state.captain.name.split(',')[0]} plays ${card.name} (${card.power} PWR) into lane ${laneIdx + 1}.`);
  return true;
}

// Captain AI: score every affordable (card, lane) play by the swing
// it creates — lane power gained, water moved toward the captain,
// damage threatened — weighted by temperament. The best play becomes
// the telegraphed intent, and the captain really plays it: the
// intent is a promise the player can plan around, never a bluff.
export function scoreEnemyPlay(state, card, laneIdx) {
  const cap = state.captain;
  const lane = state.lanes[laneIdx];
  const waterAfter = Math.max(WATER_MIN, lane.water - card.flood);
  const floodGain = Math.max(0, -waterAfter) - Math.max(0, -lane.water);
  const playerThreat = lanePower(state, laneIdx, 'player');
  const enemyNow = lanePower(state, laneIdx, 'enemy');
  let score = card.power * (0.7 + cap.aggression * 0.6);
  score += floodGain * (1 + cap.floodLove * 2);
  if (enemyNow + card.power > playerThreat && playerThreat > 0) score += 3; // contest a lane
  if (playerThreat === 0) score += cap.aggression * 2; // open lane = free damage
  score -= card.cost * 0.4;
  if (card.bonus === 'damage') score += 1.5;
  if (card.bonus === 'heal' && state.enemyLife < 12) score += 2;
  return score;
}

export function planIntent(state) {
  let best = null;
  state.enemyHand.forEach((card, handIndex) => {
    if (card.cost > state.enemyInk) return;
    for (let lane = 0; lane < 3; lane++) {
      const score = scoreEnemyPlay(state, card, lane);
      if (!best || score > best.score) best = { handIndex, lane, score };
    }
  });
  state.intent = best ? { handIndex: best.handIndex, lane: best.lane } : null;
  return state.intent;
}

// Resolve all three lanes. Stronger side deals the difference to the
// opposing harbour; every card that fought is spent to the discard.
export function clashLanes(state) {
  const results = [];
  for (let laneIdx = 0; laneIdx < 3; laneIdx++) {
    const lane = state.lanes[laneIdx];
    const mine = lanePower(state, laneIdx, 'player');
    const theirs = lanePower(state, laneIdx, 'enemy');
    let dealt = 0;
    if (mine > theirs) {
      dealt = mine - theirs;
      damageHarbour(state, 'enemy', dealt);
      if (lane.player.some((c) => c.power === 1) && theirs > 0) state.stats.cheapWins = 1;
      log(state, `Lane ${laneIdx + 1}: your ${mine} beats their ${theirs} — enemy harbour −${dealt}.`);
    } else if (theirs > mine) {
      dealt = theirs - mine;
      damageHarbour(state, 'player', dealt);
      log(state, `Lane ${laneIdx + 1}: their ${theirs} beats your ${mine} — your harbour −${dealt}.`);
    } else if (mine > 0) {
      log(state, `Lane ${laneIdx + 1}: ${mine} against ${theirs} — the water holds both.`);
    }
    if (dealt >= 10) state.stats.bigClashes = 1;
    if (dealt >= 15) state.stats.hugeClashes = 1;
    // Keep the whole moment: who fought, at what water, with which
    // crews. The table replays the clash from this record, so the
    // splash the player sees is the clash the engine resolved.
    results.push({
      lane: laneIdx, mine, theirs, dealt,
      winner: mine > theirs ? 'player' : theirs > mine ? 'enemy' : null,
      water: lane.water,
      player: [...lane.player], enemy: [...lane.enemy],
      accordPlayer: accordFor(lane.player), accordEnemy: accordFor(lane.enemy),
    });
    state.discard.push(...lane.player);
    state.enemyDiscard.push(...lane.enemy);
    lane.player = [];
    lane.enemy = [];
    lane.weaken = 0;
    lane.playerWeaken = 0;
    // Water settles one step toward calm after a clash.
    if (lane.water > 0) lane.water--;
    if (lane.water < 0) lane.water++;
  }
  state.lastClash = results;
  return results;
}

// The clerk's tide-read: try every affordable (card, lane) play on a
// deep copy of the duel and keep the one that leaves the best table —
// harbour damage threatened, lanes won, crews kept together, the
// captain's telegraphed lane answered, and no lane handed over for
// free by the drain. A real search over the real rules, not a tip
// table, so it stays honest when hazards bend the water.
export function bestPlay(state) {
  if (state.phase !== 'play') return null;
  const tableScore = (s) => {
    let score = (s.playerLife - state.playerLife) * 2
      - (s.enemyLife - state.enemyLife) * 3 + s.playerShield;
    for (let i = 0; i < 3; i++) {
      const mine = lanePower(s, i, 'player');
      const theirs = lanePower(s, i, 'enemy');
      if (mine > theirs) score += (mine - theirs) * 3 + 2;
      else if (theirs > mine) score -= (theirs - mine) * 3;
      score += s.lanes[i].water * 0.4;
      // The captain has promised a card here: answering it counts.
      if (state.intent && state.intent.lane === i && mine > 0) score += 2;
    }
    return score;
  };
  let best = null;
  state.hand.forEach((card, handIndex) => {
    if (card.cost > state.ink) return;
    for (let lane = 0; lane < 3; lane++) {
      const copy = JSON.parse(JSON.stringify(state));
      copy.rand = rng(state.seed + state.turn * 131 + lane);
      const played = playCard(copy, handIndex, lane);
      if (!played.ok) continue;
      const score = tableScore(copy) - card.cost * 0.2;
      if (!best || score > best.score) {
        const crew = laneAccord(copy, lane, 'player');
        best = {
          handIndex, lane, score, card,
          drain: card.drain > 0 ? drainLane(card, lane) : null,
          accord: crew.bonus,
          water: copy.lanes[lane].water,
        };
      }
    }
  });
  return best;
}

// End the player's turn: captain plays the intent (and a second card
// when ink allows and temperament is bold), lanes clash, both draw,
// ink refills and grows. Returns the clash results for animation.
export function endTurn(state) {
  if (state.phase !== 'play') return [];
  if (state.ink >= 3) state.stats.inkSaved = 1;
  if (state.intent) {
    const { handIndex, lane } = state.intent;
    playEnemyCard(state, handIndex, lane);
  }
  // Then the captain keeps spending ink on the best remaining plays,
  // bold temperaments first. The intent stays honest — it is always
  // the first card down — but a deep duel fills all three canals.
  const extraPlays = state.captain.aggression >= 0.8 ? 2 : 1;
  for (let n = 0; n < extraPlays; n++) {
    const extra = planIntent(state);
    if (!extra || !playEnemyCard(state, extra.handIndex, extra.lane)) break;
  }
  const results = clashLanes(state);
  checkEnd(state);
  if (state.phase !== 'play') return results;
  state.turn++;
  state.maxInk = Math.min(9, state.maxInk + 1);
  state.ink = state.maxInk;
  state.enemyInk = Math.min(8, 3 + state.turn);
  drawCards(state, HAND_SIZE - state.hand.length + 1);
  drawEnemy(state, HAND_SIZE - state.enemyHand.length + 1);
  planIntent(state);
  return results;
}

// Draft: ten rounds of pick-1-of-3 from the seeded pool. The picked
// ids become the deck (padded to 20 in buildDeck).
export function draftOffers(seed, round) {
  const rand = rng(seed * 31 + round * 101);
  const offers = [];
  while (offers.length < 3) {
    const rank = Math.floor(rand() * 12);
    const house = Math.floor(rand() * 12);
    const effect = Math.floor(rand() * 6);
    const card = CARD_POOL[house * 72 + rank * 6 + effect];
    if (!offers.includes(card)) offers.push(card);
  }
  return offers;
}

// Voyage route: 12 distinct ports in seeded order, captains rising
// in life as the coast darkens.
export function voyageRoute(seed) {
  const rand = rng(seed ^ 0x9e3779b9);
  const ports = shuffle(PORTS.map((p) => p.id), rand).slice(0, 12);
  return ports.map((portId, i) => ({
    portId,
    captainId: Math.floor(rand() * 96),
    leg: i + 1,
  }));
}

// Refit choices between voyage ports, bought with salvage.
export function refitOffers(seed, leg) {
  const rand = rng(seed * 17 + leg * 57);
  const card = CARD_POOL[Math.floor(rand() * CARD_POOL.length)];
  return [
    { id: 'mend', name: 'Mend the harbour', text: '+8 harbour life', cost: 6 },
    { id: 'card', name: `Draft ${card.name}`, text: `${card.power} PWR · cost ${card.cost} · ${card.text}`, cost: 5, cardId: card.id },
    { id: 'shield', name: 'Iron tide gates', text: 'Start the next duel with +6 shield', cost: 4 },
  ];
}

// Feat evaluation against a lifetime stats bag. Returns newly
// unlocked feat ids; the caller persists them.
export function evaluateFeats(lifetime, alreadyUnlocked) {
  const fresh = [];
  for (const feat of FEATS) {
    if (alreadyUnlocked.has(feat.id)) continue;
    if ((lifetime[feat.stat] || 0) >= feat.goal) fresh.push(feat.id);
  }
  return fresh;
}

// Fold a finished duel into lifetime stats for feats.
export function foldDuelIntoLifetime(lifetime, state) {
  const s = state.stats;
  for (const key of ['floods', 'drains', 'cardsPlayed', 'shieldGained',
    'lifeMended', 'salvageEarned']) {
    lifetime[key] = (lifetime[key] || 0) + (s[key] || 0);
  }
  for (const key of ['bigClashes', 'hugeClashes', 'tripleFloods',
    'deepWater', 'boneDry', 'harbourmasters', 'cheapWins', 'inkSaved']) {
    if (s[key]) lifetime[key] = Math.max(lifetime[key] || 0, 1);
  }
  if (state.phase === 'won') {
    lifetime.wins = (lifetime.wins || 0) + 1;
    if (state.playerLife <= 3) lifetime.closeWins = 1;
    if (state.playerLife >= HARBOUR_LIFE) lifetime.flawlessWins = 1;
    if (s.lowestLife <= 5) lifetime.comebacks = 1;
    if (state.turn >= 12) lifetime.longDuels = 1;
    if (state.turn <= 4) lifetime.swiftWins = 1;
    const beaten = new Set(lifetime._captains || []);
    beaten.add(state.captain.id);
    lifetime._captains = [...beaten];
    lifetime.captainsBeaten = beaten.size;
    const factions = new Set(lifetime._factions || []);
    factions.add(state.captain.faction);
    lifetime._factions = [...factions];
    lifetime.factionsBeaten = factions.size;
    const ports = new Set(lifetime._ports || []);
    ports.add(state.port.id);
    lifetime._ports = [...ports];
    lifetime.portsWon = ports.size;
    const coasts = new Set(lifetime._coasts || []);
    coasts.add(state.port.coast);
    lifetime._coasts = [...coasts];
    lifetime.coastsWon = coasts.size;
  }
  return lifetime;
}
