// render.js — draws the harbour from engine state.
//
// The twist has to be visible acting on the scene, so the water is
// not a badge: a flooded canal rises over the cards standing in it,
// crest and foam crossing their faces, while a drained canal falls
// away to cracked mud and stranded wreckage. Cards keep their
// paintings everywhere — hand, lane, intent — because the houses are
// the world, and the numbers ride on brass over the art.

import { lanePower, laneAccord, accordFor, drainLane } from './engine.js';
import { HOUSES } from './data.js';
import { cardPaintingHTML, captainArtStyle, houseArtStyle } from './art.js';

const $ = (id) => document.getElementById(id);

export function tideArrows(card) {
  const drainSide = card.side < 0 ? '◀' : '▶';
  return {
    flood: `▲${card.flood}`,
    drain: card.drain > 0 ? `${drainSide}−${card.drain}` : '—',
    floodLong: `▲ flood +${card.flood}`,
    drainLong: card.drain > 0 ? `${drainSide} drain −${card.drain}` : 'no drain',
  };
}

// One painted card, at whatever size the table needs. The painting
// fills the frame; cost sits in a blue ink orb, power on a red
// shield, and the name plate carries the tide arrows as chips.
function paintedCard(card, opts = {}) {
  const a = tideArrows(card);
  const crew = opts.crew ? ' in-crew' : '';
  return `
    ${cardPaintingHTML(card, 'pc-art')}
    <span class="pc-vignette"></span>
    <span class="pc-cost" title="Ink cost">${card.cost}</span>
    <span class="pc-suit" title="${HOUSES[card.house].name} house — ${HOUSES[card.house].motto}">${card.suit}</span>
    <span class="pc-power">${card.power}<small>PWR</small></span>
    ${opts.crew ? '<span class="pc-crew" title="House Accord crew">⚓+2</span>' : ''}
    <span class="pc-plate">
      <span class="pc-name">${card.name}</span>
      <span class="pc-chips"><i class="chip-flood">${a.flood} flood</i><i class="chip-drain">${a.drain} drain</i></span>
      ${opts.text ? `<span class="pc-text">${card.text}</span>` : ''}
    </span>${crew ? '' : ''}`;
}

export function handCardHTML(card, index, selected, ink, hinted = false) {
  const classes = ['hand-card'];
  if (selected) classes.push('selected');
  if (hinted) classes.push('hinted');
  if (card.cost > ink) classes.push('unaffordable');
  return `<button class="${classes.join(' ')}" data-hand="${index}" title="${card.name} — ${card.text}" style="--house:${card.color};--i:${index}">
    ${paintedCard(card, { text: true })}
    <span class="hc-key">${index + 1}</span>
    ${hinted ? '<span class="hc-hint">✦ tide-read</span>' : ''}
  </button>`;
}

function laneCardHTML(card, enemy, crewHouses, clashSide = '') {
  return `<div class="lane-card${enemy ? ' enemy-card' : ''}${clashSide}" style="--house:${card.color}" title="${card.name} — ${card.text}">
    ${paintedCard(card, { crew: crewHouses.has(card.house) })}
  </div>`;
}

const WATER_PCT = { '-3': 3, '-2': 7, '-1': 13, 0: 30, 1: 50, 2: 68, 3: 84 };

function waterLabel(water) {
  if (water >= 2) return `🌊 FLOODED +${water}`;
  if (water === 1) return '🌊 rising +1';
  if (water <= -2) return `☀ DRAINED ${water}`;
  if (water === -1) return '☀ ebbing −1';
  return '○ calm';
}

function accordBadge(accord, side) {
  if (!accord.bonus) return '';
  const names = accord.crews.map((c) => `${HOUSES[c.house].name} ×${c.count}`).join(' · ');
  return `<div class="accord accord-${side}" title="House Accord: ${names}, +2 per crew card">⚓ ACCORD +${accord.bonus}<small>${names}</small></div>`;
}

// The centre of a lane: who is winning it, by how much, and what
// that costs a harbour. During the clash replay it becomes the
// splash itself — the damage the engine just dealt, huge.
function laneCentre(i, mine, theirs, clash) {
  if (clash) {
    if (!clash.dealt) {
      return mine > 0 ? `<div class="clash-hold">${mine} — ${theirs}<small>the water holds both</small></div>` : '';
    }
    const ours = clash.winner === 'player';
    return `<div class="clash-burst ${ours ? 'ours' : 'theirs'}">
      <i class="spray"></i><i class="spray s2"></i>
      <b>−${clash.dealt}</b>
      <span class="clash-read">
        <span class="clash-score"><em class="score-mine">${mine}</em> ⚔ <em class="score-theirs">${theirs}</em></span>
        <small>${ours ? 'their harbour' : 'your harbour'}</small>
      </span>
    </div>`;
  }
  if (!mine && !theirs) return '<div class="lane-empty-hint">open water</div>';
  const diff = mine - theirs;
  const verdict = diff > 0 ? `their harbour −${diff}` : diff < 0 ? `your harbour −${-diff}` : 'dead even';
  return `<div class="lane-vs ${diff > 0 ? 'winning' : diff < 0 ? 'losing' : ''}">
    <span class="vs-mine">${mine}</span><i>⚔</i><span class="vs-theirs">${theirs}</span>
    <small>${verdict}</small></div>`;
}

export function renderLanes(state, ui) {
  const clash = ui.clash || null;
  const selected = !clash && state.hand[ui.selectedCard];
  const lanes = state.lanes.map((lane, i) => {
    const rec = clash ? clash[i] : null;
    // In the clash replay the lane shows the cards that actually
    // fought and the water they fought in, straight from the engine.
    const water = rec ? rec.water : lane.water;
    const playerCards = rec ? rec.player : lane.player;
    const enemyCards = rec ? rec.enemy : lane.enemy;
    const mine = rec ? rec.mine : lanePower(state, i, 'player');
    const theirs = rec ? rec.theirs : lanePower(state, i, 'enemy');
    const accP = rec ? rec.accordPlayer : laneAccord(state, i, 'player');
    const accE = rec ? rec.accordEnemy : laneAccord(state, i, 'enemy');
    const crewP = new Set(accP.crews.map((c) => c.house));
    const crewE = new Set(accE.crews.map((c) => c.house));
    const drained = water < 0;

    // Live preview for the picked card on the aimed lane: the flood
    // that would land here, and an arrow to the neighbour it drains.
    let preview = '';
    if (selected && i === ui.selectedLane && selected.cost <= state.ink) {
      const target = selected.drain > 0 ? drainLane(selected, i) : null;
      preview = `<div class="preview">▲ +${selected.flood} here${target !== null
        ? `<span class="preview-drain">${target > i ? '▶' : '◀'} lane ${target + 1} −${selected.drain}</span>` : ''}</div>`;
    }
    const hintHere = !clash && ui.hint && ui.hint.lane === i;

    return `<section class="lane lane-${i}${drained ? ' drained' : ''}${water >= 2 ? ' deep' : ''}${i === ui.selectedLane && !clash ? ' target' : ''}${hintHere ? ' hinted' : ''}${rec && rec.dealt ? ' clashing' : ''}" data-lane="${i}">
      <div class="lane-scene"></div>
      ${drained ? '<div class="mud"></div>' : ''}
      <div class="water" style="height:${WATER_PCT[water]}%"><i class="water-body"></i></div>
      <div class="lane-head"><span class="lane-no">${i + 1}</span><span class="water-badge">${waterLabel(water)}</span></div>
      <div class="row row-enemy cards-${enemyCards.length}">${enemyCards.map((c) => laneCardHTML(c, true, crewE, rec ? ' clash-down' : '')).join('')}${accordBadge(accE, 'enemy')}</div>
      ${laneCentre(i, mine, theirs, rec)}
      <div class="row row-player cards-${playerCards.length}">${accordBadge(accP, 'player')}${playerCards.map((c) => laneCardHTML(c, false, crewP, rec ? ' clash-up' : '')).join('')}</div>
      <div class="crest" style="bottom:calc(${WATER_PCT[water]}% - 14px)"><i></i><i></i></div>
      ${preview}
    </section>`;
  }).join('');

  // Currents in the gaps: water runs from the flooded canal toward
  // the drained one, so the three lanes read as one connected tide.
  const waters = state.lanes.map((l, i) => (clash ? clash[i].water : l.water));
  const currents = [0, 1].map((i) => {
    const diff = waters[i] - waters[i + 1];
    if (!diff) return '';
    return `<div class="current current-${i} ${diff > 0 ? 'east' : 'west'}" title="The tide runs from lane ${diff > 0 ? i + 1 : i + 2} toward lane ${diff > 0 ? i + 2 : i + 1}">
      <span>${diff > 0 ? '➜' : '⬅'}</span><small>${Math.abs(diff)}</small></div>`;
  }).join('');

  $('lanes').innerHTML = lanes + currents;
}

export function renderTable(state, ui) {
  $('enemy-life').textContent = Math.max(0, state.enemyLife);
  $('player-life').textContent = Math.max(0, state.playerLife);
  $('captain-name').textContent = state.captain.name;
  const portrait = $('captain-portrait');
  portrait.setAttribute('style', captainArtStyle(Math.floor((state.captain.id ?? 0) / 12)));
  $('port-line').textContent = `${state.port.name} · ${state.captain.faction}`;
  $('hazard-line').textContent = `${state.port.hazard.name} — ${state.port.hazard.text}`;
  $('ink').innerHTML = Array.from({ length: Math.max(state.maxInk, state.ink) }, (_, i) =>
    `<i class="ink-orb${i < state.ink ? ' full' : ''}"></i>`).join('');
  $('shield').textContent = state.playerShield;
  $('salvage').textContent = state.salvage;
  $('turn').textContent = state.turn;

  // Opponent hand: painted backs fanned along the far quay, the
  // promised card lifted out of the fan and ringed red.
  $('enemy-hand').innerHTML = state.enemyHand.map((card, i) => {
    const isIntent = state.intent && state.intent.handIndex === i && !state.fog;
    return `<div class="card-back${isIntent ? ' intent' : ''}" style="--i:${i};--n:${state.enemyHand.length}" title="${isIntent ? 'The captain will play this card' : 'Captain card'}"><span>${isIntent ? '!' : '⚓'}</span></div>`;
  }).join('') || '<div class="card-back"><span>∅</span></div>';

  // The intent is a real card, shown as one: painting, power, and
  // the lane it is promised to. Fog is the only thing that hides it.
  const box = $('intent-box');
  const intentKey = state.fog ? 'fog'
    : state.intent ? `${state.intent.handIndex}:${state.intent.lane}:${state.enemyHand[state.intent.handIndex]?.id}` : 'none';
  const intentChanged = intentKey !== renderTable.lastIntentKey;
  renderTable.lastIntentKey = intentKey;
  if (state.fog) {
    box.innerHTML = '<div class="intent-fog">🌫<b>intent hidden</b><small>Ledger Fog covers the far quay</small></div>';
  } else if (state.intent && state.enemyHand[state.intent.handIndex]) {
    const card = state.enemyHand[state.intent.handIndex];
    const a = tideArrows(card);
    box.innerHTML = `
      <div class="intent-card${intentChanged ? ' intent-flip' : ''}" style="--house:${card.color}">${paintedCard(card)}</div>
      <div class="intent-text">
        <label>⚔ captain plays next</label>
        <b>${card.power} PWR → LANE ${state.intent.lane + 1}</b>
        <small>${card.name} · ${a.flood}${card.drain ? ` ${a.drain}` : ''}</small>
      </div>`;
  } else {
    box.innerHTML = '<div class="intent-fog">⚓<b>holds their hand</b><small>no card the captain can afford</small></div>';
  }

  renderLanes(state, ui);

  const n = state.hand.length;
  $('hand').style.setProperty('--n', n);
  $('hand').innerHTML = state.hand
    .map((card, i) => handCardHTML(card, i, i === ui.selectedCard && !ui.clash, state.ink,
      !!ui.hint && ui.hint.handIndex === i))
    .join('') || '<p class="hand-empty">Your hand is empty — clash to draw.</p>';

  $('ledger').innerHTML = state.log.slice(-16).map((line) => `<p>${line}</p>`).join('');
  const ledger = $('ledger');
  ledger.scrollTop = ledger.scrollHeight;

  if (ui.status) $('status').textContent = ui.status;
}

// The face of a card in flight from hand to canal, so the play
// itself is seen travelling instead of teleporting.
export function flightCardHTML(card) {
  return `<div class="flight-card" style="--house:${card.color}">${paintedCard(card)}</div>`;
}

// A real pool card as a showpiece for the title and end screens.
export function showCardHTML(card, cls = '') {
  return `<div class="show-card ${cls}" style="--house:${card.color}">${paintedCard(card)}</div>`;
}

export function houseLegendHTML() {
  return HOUSES.map((h) =>
    `<span title="${h.motto}">${h.suit} ${h.name}</span>`).join(' · ');
}

export { drainLane, accordFor, houseArtStyle };
