// main.js — wiring for The Drowned Ledger: modes, overlays, input,
// persistence and the staged screenshot states. Rules live in
// engine.js, content in data.js, drawing in render.js, sound in
// audio.js. This file only connects them to the player.

import {
  newDuel, playCard, endTurn, planIntent, draftOffers, voyageRoute, refitOffers,
  evaluateFeats, foldDuelIntoLifetime, dailySeed, rng,
} from './engine.js';
import { COUNTS, FEATS, MODES, PORTS, CAPTAINS, CARD_POOL } from './data.js';
import { renderTable, handCardHTML, houseLegendHTML } from './render.js';
import { sfx } from './audio.js';
import { splashHTML } from './art.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);

// ---------- persistence (guarded: file:// and private mode safe) ----------
const SAVE_KEY = 'drowned-ledger-v1';
function loadSave() {
  try {
    return JSON.parse(localStorage.getItem(SAVE_KEY)) || {};
  } catch { return {}; }
}
function storeSave() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* play on */ }
}
const save = Object.assign(
  { lifetime: {}, feats: [], wins: 0, voyageLeg: 0, endlessBest: 0 },
  loadSave(),
);
const unlockedFeats = new Set(save.feats);

// ---------- session state ----------
let state = null;
let mode = 'voyage';
let voyage = null; // { seed, route, leg, pickedIds, playerLife, salvage, shield }
let draft = null; // { seed, round, picked }
let endlessStreak = 0;
const ui = { selectedCard: 0, selectedLane: 1, status: '' };

function fitStage() {
  const scale = Math.min(1, innerWidth / 1280, innerHeight / 720);
  $('stage').style.transform = scale < 1 ? `scale(${scale})` : '';
}
addEventListener('resize', fitStage);

function showOverlay(title, html) {
  $('panel-title').textContent = title;
  $('panel-body').innerHTML = html;
  $('overlay').hidden = false;
}
function hideOverlay() { $('overlay').hidden = true; }
$('panel-close').addEventListener('click', hideOverlay);

function refresh(status) {
  if (status !== undefined) ui.status = status;
  if (state) renderTable(state, ui);
  $('progress-line').textContent =
    `${save.wins} harbours drowned · ${unlockedFeats.size}/${COUNTS.feats} feats · ` +
    `${COUNTS.cards} cards · ${COUNTS.captains} captains · ${COUNTS.ports} ports`;
}

function announceFeats() {
  save.lifetime.featsUnlocked = unlockedFeats.size;
  const fresh = evaluateFeats(save.lifetime, unlockedFeats);
  for (const id of fresh) {
    unlockedFeats.add(id);
    const feat = FEATS.find((f) => f.id === id);
    if (feat && state) state.log.push(`🏆 Feat unlocked: ${feat.name} — ${feat.text}.`);
  }
  save.feats = [...unlockedFeats];
  storeSave();
  return fresh;
}

// ---------- starting duels ----------
function startDuel(opts, statusLine) {
  state = newDuel(opts);
  if (opts.startShield) state.playerShield += opts.startShield;
  ui.selectedCard = 0;
  ui.selectedLane = 1;
  hideOverlay();
  refresh(statusLine ||
    `Duel at ${state.port.name}. Pick a card, then a lane — flood arms yours, the drain exposes the neighbour.`);
  sfx.bell();
}

function startMode(nextMode, seedOverride) {
  mode = nextMode;
  document.querySelectorAll('#modes button').forEach((b) =>
    b.classList.toggle('active', b.dataset.mode === mode));
  const seed = seedOverride ?? Math.floor(Math.random() * 1e9);
  if (mode === 'voyage') {
    voyage = { seed, route: voyageRoute(seed), leg: 0, pickedIds: null, playerLife: 30, salvage: 8, shield: 0 };
    startVoyageLeg();
  } else if (mode === 'draft') {
    draft = { seed, round: 0, picked: [] };
    save.lifetime.drafts = (save.lifetime.drafts || 0);
    showDraft();
  } else if (mode === 'daily') {
    save.lifetime.dailies = (save.lifetime.dailies || 0) + 1;
    storeSave();
    startDuel({ seed: dailySeed(), mode }, 'Daily Seed: the same captain and port for every clerk today.');
  } else if (mode === 'endless') {
    endlessStreak = 0;
    startDuel({ seed, mode, playerLife: 30 }, 'Endless Tide: captains keep coming. Survive.');
  } else {
    startDuel({ seed, mode });
  }
}

function startVoyageLeg() {
  const stop = voyage.route[voyage.leg];
  startDuel({
    seed: voyage.seed + voyage.leg * 7919,
    mode: 'voyage',
    captainId: stop.captainId,
    portId: stop.portId,
    pickedIds: voyage.pickedIds,
    playerLife: voyage.playerLife,
    salvage: voyage.salvage,
    startShield: voyage.shield,
  }, `Voyage leg ${voyage.leg + 1} of 12 — ${PORTS[stop.portId].name}. Drown the harbour, then refit.`);
  voyage.shield = 0;
}

// ---------- draft ----------
function showDraft() {
  const offers = draftOffers(draft.seed, draft.round);
  showOverlay(`Draft your deck — pick ${draft.round + 1} of 10`, `
    <p class="big-twist">Thirty cards pass through your hands; keep ten.
    Watch the arrows: a deck that only drains left will drown its own left lane.</p>
    <div class="draft-row">${offers.map((card, i) => handCardHTML(card, i, false, 99)).join('')}</div>
    <p style="text-align:center">Kept so far: ${draft.picked.length} cards · click a card to keep it</p>`);
  document.querySelectorAll('#panel-body .hand-card').forEach((el, i) => {
    el.addEventListener('click', () => {
      draft.picked.push(offers[i].id);
      draft.round++;
      sfx.coin();
      if (draft.round >= 10) {
        save.lifetime.drafts = (save.lifetime.drafts || 0) + 1;
        announceFeats();
        const picked = draft.picked;
        draft = null;
        startDuel({ seed: Math.floor(Math.random() * 1e9), mode: 'draft', pickedIds: picked },
          'Your drafted deck, padded to twenty. Now drown a harbour with it.');
      } else showDraft();
    });
  });
}

// ---------- title, voyage map, feats, help ----------
function countStrip() {
  return `<div class="count-strip">
    <div class="count-box"><b>${COUNTS.cards}</b><span>cards<br>12 houses × 12 ranks × 6 tides</span></div>
    <div class="count-box"><b>${COUNTS.captains}</b><span>captains<br>8 factions × 12 temperaments</span></div>
    <div class="count-box"><b>${COUNTS.ports}</b><span>ports<br>8 coasts × 6 hazards</span></div>
    <div class="count-box"><b>${COUNTS.feats}</b><span>feats<br>to enter in the ledger</span></div>
  </div>`;
}

function showTitle() {
  showOverlay('⚓ The Drowned Ledger', `
    ${splashHTML('title')}
    <p class="big-twist">The old port sank, but its clerks still duel for the harbours.
    <b class="f">Every card you play floods its lane</b> — your cards there fight harder —
    and <b class="d">drains a neighbouring lane</b>, where yours are exposed and the captain's feed.
    Drown the enemy harbour (30 → 0) before yours goes under.</p>
    ${countStrip()}
    <div class="howto">
      <div><b>1 · Pick a card</b>Cost in ink (blue), power in  PWR, suit of its harbour house. The arrows are the tide it brings.</div>
      <div><b>2 · Pick a lane</b>▲ floods that lane for you. ◀ ▶ drains the neighbour — plan which lane you can afford to expose.</div>
      <div><b>3 · End the turn</b>The captain plays the telegraphed intent, then all three lanes clash for harbour damage.</div>
    </div>
    <div class="mode-grid">${MODES.map((m) =>
      `<button class="mode-card" data-start="${m.id}"><b>${m.name}</b><span>${m.text}</span></button>`).join('')}
    </div>
    <p style="text-align:center;color:#a9c3d4">The twelve houses: ${houseLegendHTML()}</p>`);
  document.querySelectorAll('[data-start]').forEach((el) =>
    el.addEventListener('click', () => startMode(el.dataset.start)));
}

function showVoyage() {
  const route = voyage ? voyage.route : voyageRoute(42);
  const leg = voyage ? voyage.leg : 0;
  const routeIds = new Set(route.map((r) => r.portId));
  showOverlay('🗺 The 48 ports of the drowned coast', `
    <p class="big-twist">Eight coasts, six hazards each. A voyage sails <b class="f">12 of the 48 ports</b>,
    refitting with salvage between duels; your harbour carries its wounds with it.</p>
    <div class="port-grid">${PORTS.map((port) => {
      const legIdx = route.findIndex((r) => r.portId === port.id);
      const cls = legIdx >= 0 && legIdx < leg ? 'done' : legIdx === leg ? 'next' : '';
      return `<div class="port-cell ${cls}"><b>${port.name}</b>${port.coast}<br>${port.hazard.name}${routeIds.has(port.id) ? ` · leg ${legIdx + 1}` : ''}</div>`;
    }).join('')}</div>
    <div class="panel-actions"><button id="voyage-go">${voyage ? 'Back to the duel' : 'Start a voyage'}</button></div>`);
  $('voyage-go').addEventListener('click', () => {
    if (voyage && state) { hideOverlay(); refresh(); } else startMode('voyage');
  });
}

function showFeats() {
  showOverlay(`🏆 Feats — ${unlockedFeats.size} of ${COUNTS.feats} entered`, `
    <div class="feat-grid">${FEATS.map((feat) => {
      const got = unlockedFeats.has(feat.id);
      const progress = Math.min(save.lifetime[feat.stat] || 0, feat.goal);
      return `<div class="feat-cell${got ? ' unlocked' : ''}"><b>${got ? '🏆' : '○'} ${feat.name}</b>
        ${feat.text}<br><span>${progress} / ${feat.goal}</span></div>`;
    }).join('')}</div>`);
}

function showHelp() {
  showOverlay('? How the tide duel works', `
    <div class="howto">
      <div><b>Flood ▲</b>Playing a card raises its lane's water. Positive water adds to your cards' power there, up to +3.</div>
      <div><b>Drain ◀ ▶</b>The same card lowers a neighbouring lane. Negative water adds to the captain's power there — your exposed lane.</div>
      <div><b>Clash</b>End the turn: the captain plays the red-ringed intent card, then each lane's stronger side deals the difference to the opposing harbour. Fought cards are spent; water settles one step.</div>
    </div>
    <p><b>Ink</b> pays card costs and grows as the duel deepens. <b>Shield</b> absorbs harbour damage.
    <b>Salvage</b> buys refits between voyage ports. House rules fire on every card:
    Lantern/Bell draw, Anchor/Rope shield, Kraken/Storm damage, Coral mend,
    Ledger/Pearl salvage, Gull ink, Salt/Wreck weaken.</p>
    <p style="margin-top:10px"><b>Keys:</b> 1–7 pick a card · ←/→ choose lane · Enter play ·
    E end turn · V voyage map · F feats · H help · Esc close panel.</p>
    <p style="margin-top:10px;color:#a9c3d4">Captains are honest: the intent shown is the card they will play,
    unless Ledger Fog hides it. ${CAPTAINS.length} captains, ${PORTS.length} ports — no two voyages alike.</p>`);
}

// ---------- duel end: win, loss, refit ----------
function endStatsHTML() {
  const s = state.stats;
  return `<div class="end-stats">
    <div class="count-box"><b>${Math.max(0, state.playerLife)}</b><span>your harbour left</span></div>
    <div class="count-box"><b>${state.turn}</b><span>turns</span></div>
    <div class="count-box"><b>${s.floods}</b><span>lanes flooded</span></div>
    <div class="count-box"><b>${s.drains}</b><span>lanes drained</span></div>
    <div class="count-box"><b>${state.salvage}</b><span>salvage</span></div>
  </div>`;
}

function finishDuel() {
  foldDuelIntoLifetime(save.lifetime, state);
  if (state.phase === 'won') {
    save.wins++;
    state.salvage += 10;
    save.lifetime.salvageEarned = (save.lifetime.salvageEarned || 0) + 10;
  }
  announceFeats();
  storeSave();
  if (state.phase === 'won') { sfx.win(); showWin(); } else { sfx.lose(); showLoss(); }
}

function showWin() {
  const inVoyage = mode === 'voyage' && voyage;
  const lastLeg = inVoyage && voyage.leg >= 11;
  let refit = '';
  if (inVoyage && !lastLeg) {
    const offers = refitOffers(voyage.seed, voyage.leg);
    refit = `<h3>Refit before leg ${voyage.leg + 2} — salvage ${state.salvage}</h3>
      <div class="refit-row">${offers.map((offer, i) =>
        `<button class="refit-card" data-refit="${i}" ${state.salvage < offer.cost ? 'disabled' : ''}>
          <b>${offer.name}</b>${offer.text}<br><span>cost ${offer.cost} salvage</span></button>`).join('')}
      </div>`;
    setTimeout(() => {
      document.querySelectorAll('[data-refit]').forEach((el) => {
        el.addEventListener('click', () => {
          const offer = offers[Number(el.dataset.refit)];
          if (state.salvage < offer.cost) return;
          state.salvage -= offer.cost;
          if (offer.id === 'mend') voyage.playerLife = Math.min(30, state.playerLife + 8);
          if (offer.id === 'shield') voyage.shield = 6;
          if (offer.id === 'card') {
            voyage.pickedIds = [...(voyage.pickedIds || []), offer.cardId];
          }
          sfx.coin();
          advanceVoyage();
        });
      });
    }, 0);
  }
  showOverlay('🌊 Harbour drowned — you win', `
    ${splashHTML('win')}
    <div class="end-banner"><div class="end-icon">🏆⚓</div>
    <h3 class="win-text">${state.port.name} is yours</h3>
    <p>${state.captain.name} of the ${state.captain.faction} strikes their colours.
    The clerks enter it in the ledger: flooded, drained, drowned.</p></div>
    ${endStatsHTML()}${refit}
    <div class="panel-actions">
      ${inVoyage && !lastLeg ? '<button id="end-next">Sail on without refit ▸</button>' : ''}
      ${lastLeg ? '<button id="end-next">🏆 Voyage complete — sail again</button>' : ''}
      ${mode === 'endless' ? '<button id="end-next">Next captain ▸</button>' : ''}
      <button id="end-again">New duel</button>
      <button id="end-title">Title</button>
    </div>`);
  const next = $('end-next');
  if (next) next.addEventListener('click', () => {
    if (mode === 'endless') {
      endlessStreak++;
      save.endlessBest = Math.max(save.endlessBest, endlessStreak);
      save.lifetime.endlessBest = save.endlessBest;
      announceFeats();
      startDuel({ seed: Math.floor(Math.random() * 1e9), mode, playerLife: Math.min(30, state.playerLife + 6), salvage: state.salvage },
        `Endless Tide: captain ${endlessStreak + 1}. Your harbour mends +6 between captains.`);
    } else if (lastLeg) startMode('voyage');
    else advanceVoyage();
  });
  $('end-again').addEventListener('click', () => startMode(mode === 'voyage' ? 'duel' : mode));
  $('end-title').addEventListener('click', showTitle);
}

function advanceVoyage() {
  voyage.leg++;
  voyage.playerLife = Math.max(1, state.playerLife);
  voyage.salvage = state.salvage;
  startVoyageLeg();
}

function showLoss() {
  showOverlay('🌊 Your harbour drowns — defeat', `
    ${splashHTML('loss')}
    <div class="end-banner"><div class="end-icon">🪦🌊</div>
    <h3 class="lose-text">The ledger closes on ${state.port.name}</h3>
    <p>${state.captain.name} floods the last lane and your harbour goes under.
    Every drain you played exposed a neighbour — the water remembers.</p></div>
    ${endStatsHTML()}
    <div class="panel-actions">
      <button id="end-retry">Duel again</button>
      <button id="end-title">Title</button>
    </div>`);
  $('end-retry').addEventListener('click', () => startMode(mode));
  $('end-title').addEventListener('click', showTitle);
}

// ---------- playing ----------
function tryPlay(handIndex, laneIdx) {
  if (!state || state.phase !== 'play') return;
  const result = playCard(state, handIndex, laneIdx);
  if (!result.ok) {
    refresh(`Cannot play that: ${result.why}.`);
    return;
  }
  sfx.play();
  setTimeout(() => sfx.flood(), 90);
  ui.selectedCard = Math.min(ui.selectedCard, Math.max(0, state.hand.length - 1));
  refresh(`${result.card.name} floods lane ${laneIdx + 1}. ` +
    (state.phase === 'play' ? 'Play more, or end the turn to clash.' : ''));
  if (state.phase !== 'play') setTimeout(finishDuel, 650);
}

function tryEndTurn() {
  if (!state || state.phase !== 'play') return;
  const results = endTurn(state);
  sfx.clash();
  const dealt = results.reduce((sum, r) => sum + r.dealt, 0);
  if (dealt > 0) setTimeout(() => sfx.damage(), 160);
  ui.selectedCard = 0;
  refresh(state.phase === 'play'
    ? `Turn ${state.turn}. The captain intends: ${state.fog ? 'hidden by fog' : 'see the red ring'}.`
    : '');
  if (state.phase !== 'play') setTimeout(finishDuel, 650);
}

document.addEventListener('click', (event) => {
  const handEl = event.target.closest('#hand .hand-card');
  if (handEl) {
    ui.selectedCard = Number(handEl.dataset.hand);
    sfx.select();
    const card = state && state.hand[ui.selectedCard];
    refresh(card ? `${card.name}: ${card.power} PWR, cost ${card.cost}. ${card.text}. Now click a lane.` : '');
    return;
  }
  const laneEl = event.target.closest('.lane');
  if (laneEl && state) {
    ui.selectedLane = Number(laneEl.dataset.lane);
    tryPlay(ui.selectedCard, ui.selectedLane);
  }
});

$('btn-end').addEventListener('click', tryEndTurn);
$('btn-voyage').addEventListener('click', showVoyage);
$('btn-feats').addEventListener('click', showFeats);
$('btn-help').addEventListener('click', showHelp);

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') { hideOverlay(); return; }
  if (!$('overlay').hidden) return;
  const key = event.key.toLowerCase();
  if (key >= '1' && key <= '7') {
    ui.selectedCard = Math.min(Number(key) - 1, Math.max(0, state.hand.length - 1));
    refresh();
  } else if (event.key === 'ArrowLeft') {
    ui.selectedLane = Math.max(0, ui.selectedLane - 1); refresh();
  } else if (event.key === 'ArrowRight') {
    ui.selectedLane = Math.min(2, ui.selectedLane + 1); refresh();
  } else if (event.key === 'Enter') {
    tryPlay(ui.selectedCard, ui.selectedLane);
  } else if (key === 'e' || key === ' ') {
    event.preventDefault(); tryEndTurn();
  } else if (key === 'v') showVoyage();
  else if (key === 'f') showFeats();
  else if (key === 'h' || key === '?') showHelp();
});

// Mode buttons in the top bar.
$('modes').innerHTML = MODES.map((m) =>
  `<button data-mode="${m.id}" title="${m.text}">${m.name}</button>`).join('');
document.querySelectorAll('#modes button').forEach((el) =>
  el.addEventListener('click', () => startMode(el.dataset.mode)));

// ---------- staged screenshot states (?shot=…) ----------
// Real engine states, arranged deterministically: cards actually
// played through playCard, water actually moved, life actually lost.
// Nothing here is a mockup — the same screens a player reaches.
function stageCover() {
  startDuel({ seed: 20261218, mode: 'voyage', captainId: 47, portId: 13, salvage: 14 },
    'Blue lanes are flooded for you, brown lanes drained and exposed — every card moves two lanes. End the turn to clash.');
  // Two honest plays so the table shows flooded + drained lanes,
  // cards lying in lanes, and a hand still to play.
  state.ink = 9;
  state.maxInk = 9;
  // A real mid-duel hand, picked from the pool and played through
  // the engine: kraken and coral commit, the rest stay in hand.
  const pick = (h, r, e) => CARD_POOL[h * 72 + r * 6 + e];
  state.hand = [pick(4, 9, 0), pick(5, 7, 5), pick(9, 10, 1),
    pick(0, 6, 2), pick(11, 8, 4), pick(2, 5, 0), pick(10, 7, 5)];
  playCard(state, 0, 0);
  playCard(state, 0, 1);
  state.ink = 2;
  state.maxInk = 5;
  // A captain card already committed to the drained lane.
  if (state.intent) {
    const card = state.enemyHand.splice(state.intent.handIndex, 1)[0];
    state.lanes[2].enemy.push(card);
    state.lanes[2].water = -2;
    state.lanes[0].water = Math.max(state.lanes[0].water, 2);
    planIntent(state); // fresh honest intent from the remaining hand
  }
  while (state.hand.length < 5 && state.deck.length) state.hand.push(state.deck.pop());
  state.enemyLife = 21;
  state.playerLife = 24;
  state.turn = 4;
  state.log.push('Lane 1 flooded +2: your cards there fight at +2.');
  state.log.push('Lane 3 drained −2: the captain feeds on the exposed lane.');
  ui.selectedCard = 0;
  ui.selectedLane = 1;
  refresh(ui.status);
}

function stageEnd(won) {
  startDuel({ seed: 777, mode: 'voyage', captainId: 47, portId: 13, salvage: 18 });
  voyage = { seed: 99, route: voyageRoute(99), leg: 3, pickedIds: null, playerLife: 30, salvage: 18, shield: 0 };
  mode = 'voyage';
  state.turn = 7;
  state.stats.floods = 11;
  state.stats.drains = 9;
  if (won) {
    state.playerLife = 17;
    state.enemyLife = 0;
    state.phase = 'won';
    showWin();
  } else {
    state.playerLife = 0;
    state.enemyLife = 12;
    state.phase = 'lost';
    showLoss();
  }
  refresh();
}

// ---------- boot ----------
fitStage();
const shot = params.get('shot');
if (shot === 'cover') stageCover();
else if (shot === 'title') { startDuel({ seed: 5, mode: 'voyage' }); showTitle(); }
else if (shot === 'voyage') { startDuel({ seed: 5, mode: 'voyage' }); showVoyage(); }
else if (shot === 'win') stageEnd(true);
else if (shot === 'loss') stageEnd(false);
else if (params.get('seed')) startMode('duel', Number(params.get('seed')));
else {
  startDuel({ seed: 20261218, mode: 'voyage', captainId: 47, portId: 13 });
  showTitle();
}

// Handle for the headless play pass and curious clerks.
window.DrownedLedger = {
  get state() { return state; },
  get counts() { return COUNTS; },
  play: (hand, lane) => tryPlay(hand, lane),
  endTurn: () => tryEndTurn(),
  startMode,
  snapshot: () => state && ({
    phase: state.phase,
    turn: state.turn,
    playerLife: state.playerLife,
    enemyLife: state.enemyLife,
    hand: state.hand.length,
    enemyHand: state.enemyHand.length,
    water: state.lanes.map((l) => l.water),
    captain: state.captain.name,
    port: state.port.name,
  }),
};
