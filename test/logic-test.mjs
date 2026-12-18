// logic-test.mjs — proves the counts and the tide rules.
// Run: node test/logic-test.mjs
import assert from 'node:assert';
import {
  HOUSES, RANKS, EFFECTS, CARD_POOL, CAPTAINS, PORTS, FEATS, MODES, COUNTS,
} from '../game/src/data.js';
import {
  newDuel, playCard, endTurn, lanePower, drainLane, draftOffers,
  voyageRoute, refitOffers, evaluateFeats, foldDuelIntoLifetime,
  dailySeed, WATER_MIN, WATER_MAX,
} from '../game/src/engine.js';

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };

// Exact counted depth from the title.
assert.equal(HOUSES.length, 12);
assert.equal(RANKS.length, 12);
assert.equal(EFFECTS.length, 6);
assert.equal(CARD_POOL.length, 864);
assert.equal(CAPTAINS.length, 96);
assert.equal(PORTS.length, 48);
assert.equal(FEATS.length, 36);
assert.equal(MODES.length, 5);
assert.deepEqual(
  [COUNTS.cards, COUNTS.captains, COUNTS.ports, COUNTS.feats],
  [864, 96, 48, 36],
);
checks += 10;

// Every generated card is unique and complete.
ok(new Set(CARD_POOL.map((c) => c.id)).size === 864, 'card ids unique');
ok(new Set(CARD_POOL.map((c) => c.name)).size === 144, '144 named cards x 6 tides');
for (const card of CARD_POOL) {
  ok(card.power >= 1 && card.power <= 8, 'power range');
  ok(card.cost >= 1 && card.cost <= 5, 'cost range');
  ok(card.flood >= 1 && card.drain >= 0, 'tide present');
  ok(card.side === -1 || card.side === 1, 'arrow side');
}
ok(new Set(CAPTAINS.map((c) => c.id)).size === 96, 'captain ids');
ok(new Set(PORTS.map((p) => p.name)).size === 48, 'port names unique');
ok(new Set(FEATS.map((f) => f.id)).size === 36, 'feat ids unique');

// The twist as a rule: playing floods its lane, drains a neighbour.
{
  const s = newDuel({ seed: 42, captainId: 0, portId: 1 }); // Dead Ebb port? hazard by id
  s.lanes.forEach((l) => { l.water = 0; });
  s.ink = 9;
  const idx = s.hand.findIndex((c) => c.drain > 0);
  ok(idx >= 0, 'a draining card in hand');
  const card = s.hand[idx];
  const target = drainLane(card, 1);
  const result = playCard(s, idx, 1);
  ok(result.ok, 'play succeeds');
  ok(s.lanes[1].water === card.flood, `lane flooded +${card.flood}`);
  ok(s.lanes[target].water === -card.drain, `neighbour drained -${card.drain}`);
  ok(s.stats.floods === 1 && s.stats.drains === 1, 'stats counted');
  ok(s.lanes[1].player.includes(card), 'card lies in lane');
}

// Drain at the edges wraps inward, never off the table.
{
  const left = CARD_POOL.find((c) => c.side === -1);
  const right = CARD_POOL.find((c) => c.side === 1);
  ok(drainLane(left, 0) === 1, 'left card at lane 1 drains lane 2');
  ok(drainLane(right, 2) === 1, 'right card at lane 3 drains lane 2');
  ok(drainLane(left, 2) === 1, 'left card at lane 3 drains lane 2');
  ok(drainLane(right, 0) === 1, 'right card at lane 1 drains lane 2');
}

// Water clamps, and flooded/drained power asymmetry holds.
{
  const s = newDuel({ seed: 7, captainId: 3, portId: 0 });
  s.ink = 99;
  for (let i = 0; i < 6 && s.hand.length; i++) playCard(s, 0, 0);
  ok(s.lanes[0].water <= WATER_MAX, 'water clamped high');
  ok(s.lanes.every((l) => l.water >= WATER_MIN), 'water clamped low');

  const t = newDuel({ seed: 8, captainId: 3, portId: 0 });
  const card = CARD_POOL[100];
  t.lanes[0].player.push(card);
  t.lanes[0].enemy.push(card);
  t.lanes[0].water = 2;
  ok(lanePower(t, 0, 'player') === card.power + 2, 'flood arms player');
  ok(lanePower(t, 0, 'enemy') === card.power, 'flood does not arm captain');
  t.lanes[0].water = -2;
  ok(lanePower(t, 0, 'enemy') === card.power + 2, 'drain arms captain');
  ok(lanePower(t, 0, 'player') === card.power, 'drain exposes player');
}

// Unaffordable and illegal plays are refused, state untouched.
{
  const s = newDuel({ seed: 9 });
  s.ink = 0;
  const before = s.hand.length;
  ok(!playCard(s, 0, 0).ok, 'no ink, no play');
  ok(s.hand.length === before, 'hand untouched');
  ok(!playCard(s, 99, 0).ok, 'no such card refused');
  s.ink = 9;
  ok(!playCard(s, 0, 5).ok, 'no such lane refused');
}

// Intent is honest: the telegraphed card is the one played.
{
  const s = newDuel({ seed: 123, captainId: 20, portId: 5 });
  ok(s.intent !== null, 'intent planned');
  const intended = s.enemyHand[s.intent.handIndex];
  const lane = s.intent.lane;
  endTurn(s);
  const playedNames = [
    ...s.enemyDiscard.map((c) => c.name),
    ...s.lanes.flatMap((l) => l.enemy.map((c) => c.name)),
  ];
  ok(playedNames.includes(intended.name), 'intent card really played');
  ok(lane >= 0 && lane <= 2, 'intent lane valid');
}

// Full duels terminate, deterministically, for many seeds/captains.
function autoPlay(seed, captainId, portId) {
  const s = newDuel({ seed, captainId, portId });
  let guard = 0;
  while (s.phase === 'play' && guard++ < 200) {
    // Greedy clerk: play every affordable card into its best lane.
    let played = true;
    while (played && s.phase === 'play') {
      played = false;
      for (let i = 0; i < s.hand.length; i++) {
        if (s.hand[i].cost <= s.ink) {
          playCard(s, i, (s.turn + i) % 3);
          played = true;
          break;
        }
      }
    }
    if (s.phase === 'play') endTurn(s);
  }
  return s;
}
{
  let wins = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const s = autoPlay(seed * 13, seed % 96, seed % 48);
    ok(s.phase === 'won' || s.phase === 'lost', `duel ${seed} terminates`);
    ok(s.turn < 200, 'no infinite duel');
    if (s.phase === 'won') wins++;
  }
  ok(wins > 5 && wins < 60, `greedy clerk wins some, loses some (${wins}/60)`);
  const a = autoPlay(999, 47, 13);
  const b = autoPlay(999, 47, 13);
  ok(a.phase === b.phase && a.playerLife === b.playerLife &&
     a.enemyLife === b.enemyLife && a.turn === b.turn, 'same seed, same duel');
}

// Win and loss screens are reachable states, not decorations.
{
  const s = newDuel({ seed: 5 });
  s.enemyLife = 1;
  s.ink = 9;
  // Kraken/Storm house rule deals 1: find or forge the play.
  const idx = s.hand.findIndex((c) => c.houseRule === 'damage' || c.bonus === 'damage');
  if (idx >= 0) {
    playCard(s, idx, 0);
    ok(s.phase === 'won', 'damage bonus can drown the harbour');
  } else {
    s.lanes[0].player.push(CARD_POOL[500]);
    s.lanes[0].water = 3;
    endTurn(s);
    ok(s.phase === 'won', 'lane clash can drown the harbour');
  }
  const t = newDuel({ seed: 6 });
  t.playerLife = 1;
  t.lanes[0].enemy.push(CARD_POOL[500]);
  t.lanes[0].water = -3;
  t.intent = null;
  endTurn(t);
  ok(t.phase === 'lost', 'drained lane can drown your harbour');
}

// Draft, voyage, refit, daily seed, feats.
{
  for (let round = 0; round < 10; round++) {
    const offers = draftOffers(42, round);
    ok(offers.length === 3 && new Set(offers.map((c) => c.id)).size === 3, 'draft offers');
  }
  const route = voyageRoute(42);
  ok(route.length === 12, 'voyage has 12 legs');
  ok(new Set(route.map((r) => r.portId)).size === 12, 'voyage ports distinct');
  ok(route.every((r) => r.captainId >= 0 && r.captainId < 96), 'voyage captains valid');
  ok(refitOffers(42, 1).length === 3, 'three refits');
  ok(dailySeed(new Date(Date.UTC(2026, 11, 18))) === 20261218, 'daily seed');
  const lifetime = { floods: 100, wins: 12 };
  const fresh = evaluateFeats(lifetime, new Set());
  ok(fresh.includes('drowned-coast') && fresh.includes('voyager'), 'feats evaluate');
  const s = autoPlay(31, 10, 10);
  const folded = foldDuelIntoLifetime({}, s);
  ok(folded.cardsPlayed > 0 && folded.floods > 0, 'lifetime folds duel stats');
}

console.log(`logic-test: ${checks} checks passed — 864 cards, 96 captains, 48 ports, 36 feats, tide rules proven.`);
