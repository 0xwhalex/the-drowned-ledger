// render.js — draws the table from engine state.
// Pure presentation: every number on screen comes from the engine,
// and the water in each lane is drawn at its true level so a judge
// (or a player) can read the twist without opening the help panel.

import { lanePower, drainLane } from './engine.js';
import { HOUSES } from './data.js';
import { cardPaintingHTML, captainArtStyle } from './art.js';

const $ = (id) => document.getElementById(id);

export function tideArrows(card) {
  const drainSide = card.side < 0 ? '◀' : '▶';
  return {
    flood: `▲ flood +${card.flood}`,
    drain: card.drain > 0 ? `${drainSide} drain −${card.drain}` : 'no drain',
  };
}

export function handCardHTML(card, index, selected, ink) {
  const arrows = tideArrows(card);
  const classes = ['hand-card'];
  if (selected) classes.push('selected');
  if (card.cost > ink) classes.push('unaffordable');
  return `<button class="${classes.join(' ')}" data-hand="${index}" title="${card.text}" style="--house:${card.color};--tilt:${(index - 2) * 2.2}deg">
    ${cardPaintingHTML(card, 'hc-art')}
    <span class="hc-shade"></span>
    <span class="hc-key">${index + 1}</span>
    <span class="hc-top"><span class="hc-cost">${card.cost}</span>
    <span class="hc-power">${card.power}<small> PWR</small></span></span>
    <span class="hc-plate">
      <span class="hc-name">${card.suit} ${card.name}</span>
      <span class="hc-tide"><span class="hc-flood">${arrows.flood}</span><span class="hc-drain">${arrows.drain}</span></span>
      <span class="hc-text">${card.text}</span>
    </span>
  </button>`;
}

function laneCardHTML(card, enemy) {
  const arrows = tideArrows(card);
  return `<div class="lane-card${enemy ? ' enemy-card' : ''}" style="--house:${card.color}">
    ${cardPaintingHTML(card, 'lc-art')}
    <span class="lc-power">${card.power}<small>PWR</small></span>
    <span class="lc-body"><span class="lc-name">${card.suit} ${card.name}</span><br>
    <span class="lc-sub">cost ${card.cost} · ${arrows.flood} · ${arrows.drain}</span></span>
  </div>`;
}

function waterLabel(water) {
  if (water > 0) return `🌊 FLOODED +${water}`;
  if (water < 0) return `🏜 DRAINED ${water}`;
  return '○ calm 0';
}

export function renderLanes(state, selectedLane) {
  $('lanes').innerHTML = state.lanes.map((lane, i) => {
    const fillPct = 18 + (lane.water + 3) * 11; // −3 → 18%, +3 → 84%
    const mine = lanePower(state, i, 'player');
    const theirs = lanePower(state, i, 'enemy');
    const enemyCards = lane.enemy.length
      ? lane.enemy.map((c) => laneCardHTML(c, true)).join('')
      : '<div class="empty-slot">captain has played nothing here</div>';
    const playerCards = lane.player.length
      ? lane.player.map((c) => laneCardHTML(c, false)).join('')
      : '<div class="empty-slot">click to play the picked card here</div>';
    return `<section class="lane${lane.water < 0 ? ' drained' : ''}${i === selectedLane ? ' target' : ''}" data-lane="${i}">
      <div class="lane-scene"></div>
      <div class="water-fill" style="height:${fillPct}%"><i class="wave wave-a"></i><i class="wave wave-b"></i><i class="foam"></i></div>
      <div class="lane-head"><span>LANE ${i + 1}</span><span class="water-badge">${waterLabel(lane.water)}</span></div>
      <div class="lane-slot"><div class="slot-label">captain ${theirs} PWR</div>${enemyCards}</div>
      <div class="lane-power">${mine} PWR yours &nbsp;vs&nbsp; ${theirs} PWR theirs${mine > theirs && mine > 0 ? ` → harbour −${mine - theirs}` : theirs > mine ? ` → your harbour −${theirs - mine}` : ''}</div>
      <div class="lane-slot">${playerCards}<div class="slot-label">your cards ${mine} PWR</div></div>
    </section>`;
  }).join('');
}

export function renderTable(state, ui) {
  $('enemy-life').textContent = Math.max(0, state.enemyLife);
  $('player-life').textContent = Math.max(0, state.playerLife);
  $('captain-name').textContent = state.captain.name;
  const portrait = $('captain-portrait');
  if (portrait) portrait.setAttribute('style', captainArtStyle(Math.floor((state.captain.id ?? 0) / 12)));
  $('port-line').textContent =
    `${state.port.name} · ${state.port.coast} · ${state.captain.faction} · ${state.port.hazard.name}: ${state.port.hazard.text}`;
  $('ink').textContent = '●'.repeat(Math.max(0, state.ink)) + '○'.repeat(Math.max(0, state.maxInk - state.ink));
  $('shield').textContent = state.playerShield;
  $('salvage').textContent = state.salvage;
  $('turn').textContent = state.turn;

  // Opponent hand: card backs, the telegraphed intent ringed red.
  $('enemy-hand').innerHTML = state.enemyHand.map((card, i) => {
    const isIntent = state.intent && state.intent.handIndex === i && !state.fog;
    return `<div class="card-back${isIntent ? ' intent' : ''}" title="${isIntent ? 'The captain will play this card' : 'Captain card'}">${isIntent ? '!' : '⚓'}</div>`;
  }).join('') || '<div class="card-back">∅</div>';

  if (state.fog) {
    $('intent').textContent = '🌫 hidden by fog';
  } else if (state.intent) {
    const card = state.enemyHand[state.intent.handIndex];
    $('intent').textContent = card
      ? `${card.power} PWR ${card.name} → lane ${state.intent.lane + 1}`
      : '—';
  } else {
    $('intent').textContent = 'holds their hand';
  }

  renderLanes(state, ui.selectedLane);

  $('hand').innerHTML = state.hand
    .map((card, i) => handCardHTML(card, i, i === ui.selectedCard, state.ink))
    .join('') || '<p class="empty-slot">Your hand is empty — end the turn to draw.</p>';

  $('ledger').innerHTML = state.log.slice(-14).map((line) => `<p>${line}</p>`).join('');
  const ledger = $('ledger');
  ledger.scrollTop = ledger.scrollHeight;

  if (ui.status) $('status').textContent = ui.status;
}

export function houseLegendHTML() {
  return HOUSES.map((h) =>
    `<span title="${h.motto}">${h.suit} ${h.name}</span>`).join(' · ');
}

export { drainLane };
