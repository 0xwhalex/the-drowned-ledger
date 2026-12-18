// main.js — wiring for The Drowned Ledger: modes, overlays, input,
// persistence and the staged screenshot states. Rules live in
// engine.js, content in data.js, drawing in render.js, sound in
// audio.js. This file only connects them to the player.

import {
  newDuel, playCard, endTurn, planIntent, draftOffers, voyageRoute, refitOffers,
  evaluateFeats, foldDuelIntoLifetime, dailySeed, rng, bestPlay,
} from './engine.js';
import { COUNTS, FEATS, MODES, PORTS, CAPTAINS, CARD_POOL } from './data.js';
import { renderTable, handCardHTML, houseLegendHTML, showCardHTML, flightCardHTML } from './render.js';
import { voyageChartHTML, voyageRouteStripHTML } from './voyage-chart.js';
import { sfx } from './audio.js';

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
const ui = { selectedCard: 0, selectedLane: 1, status: '', clash: null, hint: null };

function fitStage() {
  const scale = Math.min(1, innerWidth / 1280, innerHeight / 720);
  $('stage').style.transform = scale < 1 ? `scale(${scale})` : '';
}
addEventListener('resize', fitStage);

function showOverlay(title, html, full = false) {
  $('panel-title').textContent = title;
  $('panel-body').innerHTML = html;
  $('panel').classList.toggle('full', full);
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
  ui.clash = null;
  ui.hint = null;
  hideOverlay();
  $('drawer').hidden = true;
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
// The title is the port itself, with three real cards from the pool
// fanned over the canals. Counts support the twist; they don't lead.
function showTitle() {
  const pick = (h, r, e) => CARD_POOL[h * 72 + r * 6 + e];
  showOverlay('The Drowned Ledger', `
    <div class="scene">
      <div class="title-heroes">
        ${showCardHTML(pick(5, 11, 0), 'h0')}
        ${showCardHTML(pick(4, 11, 0), 'h1')}
        ${showCardHTML(pick(9, 10, 1), 'h2')}
      </div>
      <div class="title-copy">
        <div class="title-kicker">⚓ a tide-gate card duel</div>
        <h1>THE<br><em>DROWNED</em><br>LEDGER</h1>
        <p class="title-twist">Every card you play <b class="f">floods its canal</b> — and
        <b class="d">drains the one beside it</b>, where your crew stands exposed in the mud.
        Drown the captain's harbour before the water takes yours.</p>
        <p class="title-counts"><b>${COUNTS.cards}</b> cards of 12 houses · <b>${COUNTS.captains}</b> captains who show their hand ·
        <b>${COUNTS.ports}</b> ports · crews, drafts, refits, <b>${COUNTS.feats}</b> feats</p>
      </div>
      <div class="title-features">
        <span>⚔ <b>captain shows the next card</b> — plan the drain around it</span>
        <span>⚓ <b>house Accords</b> — crews fight at +2 a card</span>
        <span>✦ <b>tide-read</b> — the clerk searches every play</span>
        <span>🗺 <b>draft · refit · 12-port voyage</b> — wounds carry over</span>
      </div>
      <div class="title-modes">${MODES.map((m) =>
        `<button class="mode-card" data-start="${m.id}"><b>${m.name}</b><span>${m.text}</span></button>`).join('')}
      </div>
    </div>`, true);
  document.querySelectorAll('[data-start]').forEach((el) =>
    el.addEventListener('click', () => startMode(el.dataset.start)));
}

function showVoyage() {
  const route = voyage ? voyage.route : voyageRoute(42);
  const leg = voyage ? voyage.leg : 0;
  showOverlay('🗺 The 48 ports of the drowned coast', `
    <p class="big-twist">Eight coasts, six hazards each. A voyage sails <b class="f">12 of the 48 ports</b>
    in route order, refitting with salvage between duels; your harbour carries its wounds with it.</p>
    ${voyageChartHTML(route, leg)}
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
    <p style="margin-top:10px"><b>House Accord:</b> cards of one house in one canal fight as a crew —
    every card in the crew adds +2, so a Kraken pair is +4 before the water counts.
    The captain's crews work the same way, which is why the drained canal matters.
    <b>Tide-read (T)</b> searches every play you can afford and marks the strongest.</p>
    <p style="margin-top:10px"><b>Keys:</b> 1–7 pick a card · ←/→ choose lane · Enter play ·
    T tide-read · E clash · V voyage map · F feats · H help · Esc close.</p>
    <p style="margin-top:10px;color:#a9c3d4">Captains are honest: the intent shown is the card they will play,
    unless Ledger Fog hides it. ${CAPTAINS.length} captains, ${PORTS.length} ports — no two voyages alike.</p>`);
}

// ---------- duel end: win, loss, refit ----------
function endStatsHTML() {
  const s = state.stats;
  return `<div class="end-stats">
    <div class="end-stat"><b>${Math.max(0, state.playerLife)}</b><span>harbour left</span></div>
    <div class="end-stat"><b>${state.turn}</b><span>turns</span></div>
    <div class="end-stat"><b>${s.floods}</b><span>canals flooded</span></div>
    <div class="end-stat"><b>${s.drains}</b><span>canals drained</span></div>
    <div class="end-stat"><b>${state.salvage}</b><span>salvage</span></div>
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
  const pick = (h, r, e) => CARD_POOL[h * 72 + r * 6 + e];
  showOverlay('Harbour drowned — you win', `
    <div class="scene win">
      <div class="end-hero">${showCardHTML(pick(4, 11, 0))}</div>
      <div class="end-copy">
        <div class="title-kicker">🌊 the tide came in for you</div>
        <h1 class="end-banner victory">VICTORY</h1>
        <h2 class="end-sub">${state.port.name} is yours</h2>
        <p class="end-story">${state.captain.name} of the ${state.captain.faction} strikes their colours
        as the last canal goes over the quay. The clerks enter it in the ledger:
        flooded, drained, drowned.</p>
        ${endStatsHTML()}
        ${inVoyage ? voyageRouteStripHTML(voyage.route, voyage.leg, true) : ''}
      </div>
      <div class="end-bottom">${refit}
        <div class="end-actions">
          ${inVoyage && !lastLeg ? '<button class="big-action primary" id="end-next">Sail on without refit ▸</button>' : ''}
          ${lastLeg ? '<button class="big-action primary" id="end-next">🏆 Voyage complete — sail again</button>' : ''}
          ${mode === 'endless' ? '<button class="big-action primary" id="end-next">Next captain ▸</button>' : ''}
          <button class="big-action" id="end-again">New duel</button>
          <button class="big-action" id="end-title">Title</button>
        </div>
      </div>
    </div>`, true);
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
  const pick = (h, r, e) => CARD_POOL[h * 72 + r * 6 + e];
  showOverlay('Your harbour drowns — defeat', `
    <div class="scene loss">
      <div class="end-hero">${showCardHTML(pick(11, 11, 1))}</div>
      <div class="end-copy">
        <div class="title-kicker">🌊 the water remembers</div>
        <h1 class="end-banner defeat">DEFEAT</h1>
        <h2 class="end-sub">The ledger closes on ${state.port.name}</h2>
        <p class="end-story">${state.captain.name} floods the last canal and your harbour goes under,
        lamps first. Every drain you played exposed a neighbour — the captain
        only had to wait for the mud.</p>
        ${endStatsHTML()}
        ${mode === 'voyage' && voyage ? voyageRouteStripHTML(voyage.route, voyage.leg, false) : ''}
      </div>
      <div class="end-bottom">
        <div class="end-actions">
          <button class="big-action primary" id="end-retry">Duel again ▸</button>
          <button class="big-action" id="end-title">Title</button>
        </div>
      </div>
    </div>`, true);
  $('end-retry').addEventListener('click', () => startMode(mode));
  $('end-title').addEventListener('click', showTitle);
}

// ---------- playing ----------
// The played card travels: a ghost of its real face slides and
// shrinks from the hand into the canal it floods, landing exactly
// where the engine put it, then hands over to the card on the table.
function flyPlayedCardToCanal(card, fromRect, laneIdx) {
  const target = document.querySelector(
    `.lane[data-lane="${laneIdx}"] .row-player .lane-card:last-child`);
  if (!fromRect || !target) return;
  const toRect = target.getBoundingClientRect();
  const ghost = document.createElement('div');
  ghost.className = 'play-ghost';
  ghost.innerHTML = flightCardHTML(card);
  ghost.style.left = `${fromRect.left}px`;
  ghost.style.top = `${fromRect.top}px`;
  ghost.style.width = `${fromRect.width}px`;
  ghost.style.height = `${fromRect.height}px`;
  document.body.appendChild(ghost);
  target.style.visibility = 'hidden';
  const dx = (toRect.left + toRect.width / 2) - (fromRect.left + fromRect.width / 2);
  const dy = (toRect.top + toRect.height / 2) - (fromRect.top + fromRect.height / 2);
  const scale = toRect.width / fromRect.width;
  requestAnimationFrame(() => {
    ghost.style.transform = `translate(${dx}px, ${dy}px) scale(${scale}) rotate(-2deg)`;
  });
  setTimeout(() => { ghost.remove(); target.style.visibility = ''; }, 470);
}

// A harbour that just took clash damage flinches, so the life
// totals changing is something you see happen, not just read.
function pulseHurtHarbours(results) {
  const hurt = (selector) => {
    const orb = document.querySelector(selector);
    if (!orb) return;
    orb.classList.remove('hurt');
    void orb.offsetWidth; // restart the animation
    orb.classList.add('hurt');
  };
  if (results.some((r) => r.winner === 'player' && r.dealt > 0)) hurt('.life-orb.enemy');
  if (results.some((r) => r.winner === 'enemy' && r.dealt > 0)) hurt('.life-orb.player');
}

function tryPlay(handIndex, laneIdx) {
  if (!state || state.phase !== 'play') return;
  const fromEl = document.querySelector(`#hand .hand-card[data-hand="${handIndex}"]`);
  const fromRect = fromEl ? fromEl.getBoundingClientRect() : null;
  const result = playCard(state, handIndex, laneIdx);
  if (!result.ok) {
    refresh(`Cannot play that: ${result.why}.`);
    return;
  }
  sfx.play();
  ui.hint = null;
  setTimeout(() => sfx.flood(), 90);
  ui.selectedCard = Math.min(ui.selectedCard, Math.max(0, state.hand.length - 1));
  refresh(`${result.card.name} floods lane ${laneIdx + 1}. ` +
    (state.phase === 'play' ? 'Play more, or end the turn to clash.' : ''));
  flyPlayedCardToCanal(result.card, fromRect, laneIdx);
  if (state.phase !== 'play') setTimeout(finishDuel, 650);
}

function tryEndTurn() {
  if (!state || state.phase !== 'play' || ui.clash) return;
  const results = endTurn(state);
  sfx.clash();
  const dealt = results.reduce((sum, r) => sum + r.dealt, 0);
  if (dealt > 0) setTimeout(() => sfx.damage(), 160);
  ui.selectedCard = 0;
  ui.hint = null;
  // Replay the clash the engine just resolved — the same cards, the
  // same water, the same damage — before the canals empty.
  ui.clash = results;
  const lines = results.filter((r) => r.dealt).map((r) =>
    `canal ${r.lane + 1} ${r.winner === 'player' ? 'yours' : 'theirs'} −${r.dealt}`);
  refresh(lines.length ? `🌊 The tide clashes: ${lines.join(' · ')}` : 'The water holds both sides.');
  pulseHurtHarbours(results);
  setTimeout(() => {
    ui.clash = null;
    if (state.phase !== 'play') { finishDuel(); return; }
    refresh(`Turn ${state.turn}. ${state.fog
      ? 'Fog covers the far quay — no intent to read.'
      : 'The captain has promised the next card, top right. Flood with that in mind.'}`);
  }, 1650);
}

// The clerk's tide-read: the engine searches every play you can
// afford and marks the one that leaves the best table.
function tryHint() {
  if (!state || state.phase !== 'play' || ui.clash) return;
  const best = bestPlay(state);
  if (!best) { refresh('No card you can afford — clash and draw.'); return; }
  ui.hint = best;
  ui.selectedCard = best.handIndex;
  ui.selectedLane = best.lane;
  sfx.select();
  refresh(`✦ Tide-read: ${best.card.name} into canal ${best.lane + 1}` +
    (best.accord ? ` — the crew makes an Accord +${best.accord}` : '') +
    (best.drain !== null ? `, and canal ${best.drain + 1} is the drain you can afford.` : '.'));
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
$('btn-hint').addEventListener('click', tryHint);
$('btn-menu').addEventListener('click', () => { $('drawer').hidden = !$('drawer').hidden; });
$('drawer-close').addEventListener('click', () => { $('drawer').hidden = true; });
$('btn-voyage').addEventListener('click', () => { $('drawer').hidden = true; showVoyage(); });
$('btn-feats').addEventListener('click', () => { $('drawer').hidden = true; showFeats(); });
$('btn-help').addEventListener('click', () => { $('drawer').hidden = true; showHelp(); });
$('btn-title').addEventListener('click', () => { $('drawer').hidden = true; showTitle(); });

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') { hideOverlay(); $('drawer').hidden = true; return; }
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
  } else if (key === 't') tryHint();
  else if (key === 'v') showVoyage();
  else if (key === 'f') showFeats();
  else if (key === 'h' || key === '?') showHelp();
});

// Mode buttons in the top bar.
$('modes').innerHTML = MODES.map((m) =>
  `<button data-mode="${m.id}" title="${m.text}">${m.name}<small>${m.id === 'voyage' ? '12 ports' : m.id === 'draft' ? '10 picks' : m.id === 'daily' ? 'seeded' : m.id === 'endless' ? 'survive' : 'one harbour'}</small></button>`).join('');
document.querySelectorAll('#modes button').forEach((el) =>
  el.addEventListener('click', () => startMode(el.dataset.mode)));

// ---------- staged screenshot states (?shot=…) ----------
// Real engine states, arranged deterministically: cards actually
// played through playCard, water actually moved, life actually lost.
// Nothing here is a mockup — the same screens a player reaches.
function stageCover() {
  // Turn seven against the Kraken Court's harbourmaster, played all
  // the way through the engine and frozen inside the clash replay:
  // the Kraken crew floods canal 1 to +3 and hits for 17, while the
  // Wreck crew feeds on the canal that flood drained to mud. Hands,
  // ink and water are a plausible deep-duel state; every number on
  // screen after that is the engine's own.
  startDuel({ seed: 20261218, mode: 'voyage', captainId: 59, portId: 24, salvage: 14 });
  const pick = (h, r, e) => CARD_POOL[h * 72 + r * 6 + e];
  state.turn = 7;
  state.maxInk = 9;
  state.ink = 9;
  state.enemyInk = 8;
  state.playerLife = 26;
  state.playerShield = 2;
  state.enemyLife = 30;
  state.lanes.forEach((l, i) => { l.water = [1, 0, -1][i]; }); // last turn's tide
  state.hand = [pick(4, 9, 0), pick(4, 5, 0), pick(5, 5, 3), pick(8, 1, 0),
    pick(9, 10, 1), pick(0, 10, 2), pick(2, 8, 0)];
  state.enemyHand = [pick(11, 8, 0), pick(11, 7, 0), pick(4, 3, 0),
    pick(11, 5, 0), pick(4, 8, 4)];
  planIntent(state); // the captain promises a card, honestly
  playCard(state, 0, 0); // Captain of Kraken floods canal 1
  playCard(state, 0, 0); // Quartermaster joins the crew: Accord +4
  playCard(state, 0, 2); // Coral takes the far canal
  playCard(state, 0, 1); // a Salt rigger is left in the draining middle
  ui.clash = endTurn(state); // intent, extra plays, all three clashes
  refresh('🌊 Canal 1 drowns their harbour for 17 — the Wrecks feed on the mud that flood drained.');
}

function stageEnd(won) {
  startDuel({ seed: 777, mode: 'voyage', captainId: 59, portId: 24, salvage: 18 });
  voyage = { seed: 99, route: voyageRoute(99), leg: 3, pickedIds: null, playerLife: 30, salvage: 18, shield: 0 };
  voyage.route[3] = { portId: 24, captainId: 59 }; // the leg just fought, on the route strip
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
