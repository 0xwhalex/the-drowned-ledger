// voyage-chart.js — the painted chart of the drowned coast.
//
// The 48 ports are not a grid of cells: eight coasts run down the
// chart as chains of harbours, each port marked with the hazard
// that bends its duel, and the twelve ports of the current voyage
// are joined by a gold route line in sailing order — legs already
// drowned in teal, the leg under your keel ringed and pulsing, the
// water ahead still dashed. The same route, drawn small, rides on
// the win and loss screens so a victory reads as one leg of a
// longer sail, not a dead end.

import { PORTS, COASTS, HAZARDS } from './data.js';

// One mark per hazard, so a port's rule reads from its shape and
// colour before its name does.
export const HAZARD_MARKS = {
  spring: { icon: '🌊', color: '#2fc4e8' },
  ebb: { icon: '☀', color: '#ffb45e' },
  fog: { icon: '🌫', color: '#a9c3d4' },
  gale: { icon: '💨', color: '#7dffc9' },
  fortress: { icon: '🏰', color: '#ff9d8a' },
  wreckage: { icon: '⚓', color: '#e8c476' },
};

const CHART_W = 1024;
const CHART_H = 404;

// Where a port sits on the chart: its coast is its column, its
// hazard its row, with a fixed wobble so the coastlines meander
// like water instead of ruling straight. Deterministic — the same
// port is always in the same place, voyage after voyage.
export function portChartPosition(port) {
  const coast = Math.floor(port.id / HAZARDS.length);
  const hazard = port.id % HAZARDS.length;
  const wobbleX = ((port.id * 37) % 19) - 9;
  const wobbleY = ((port.id * 53) % 21) - 10;
  return {
    x: 72 + coast * 126 + wobbleX,
    y: 58 + hazard * 62 + wobbleY,
  };
}

function routeLegOf(route, portId) {
  return route.findIndex((stop) => stop.portId === portId);
}

// The full chart for the voyage overlay (key V): every one of the
// 48 ports named, hazard-marked and placed on its coast, with the
// current voyage's route drawn over the top.
export function voyageChartHTML(route, currentLeg) {
  const pos = PORTS.map(portChartPosition);

  // Faint sea-lanes chaining each coast's six harbours together.
  const coastChains = COASTS.map((_, coast) => {
    const points = PORTS
      .filter((port) => Math.floor(port.id / HAZARDS.length) === coast)
      .map((port) => `${pos[port.id].x},${pos[port.id].y}`)
      .join(' ');
    return `<polyline class="chart-chain" points="${points}"/>`;
  }).join('');

  // The voyage itself: sailed legs solid teal, the leg ahead gold
  // and dashed, so progress reads at a glance.
  const sailed = route.slice(0, currentLeg + 1)
    .map((stop) => `${pos[stop.portId].x},${pos[stop.portId].y}`).join(' ');
  const ahead = route.slice(currentLeg)
    .map((stop) => `${pos[stop.portId].x},${pos[stop.portId].y}`).join(' ');

  const coastNames = COASTS.map((coast, i) =>
    `<text class="chart-coast" x="${72 + i * 126}" y="26">${coast.replace('the ', '').toUpperCase()}</text>`,
  ).join('');

  const nodes = PORTS.map((port) => {
    const leg = routeLegOf(route, port.id);
    const mark = HAZARD_MARKS[port.hazard.id];
    const state = leg < 0 ? 'off-route'
      : leg < currentLeg ? 'done'
      : leg === currentLeg ? 'current' : 'ahead';
    const { x, y } = pos[port.id];
    return `<g class="port-node ${state}" data-port="${port.id}">
      <title>${port.name} — ${port.coast} · ${port.hazard.name}: ${port.hazard.text}</title>
      ${state === 'current' ? `<circle class="chart-pulse" cx="${x}" cy="${y}" r="17"/>` : ''}
      <circle class="chart-dot" cx="${x}" cy="${y}" r="${state === 'current' ? 12 : leg >= 0 ? 10 : 7}"
        style="--hazard:${mark.color}"/>
      <text class="chart-icon" x="${x}" y="${y + 1}">${state === 'done' ? '✓' : mark.icon}</text>
      ${leg >= 0 ? `<text class="chart-leg" x="${x}" y="${y - 17}">leg ${leg + 1}</text>` : ''}
      <text class="chart-name" x="${x}" y="${y + 21}">${port.name}</text>
      <text class="chart-hazard" x="${x}" y="${y + 34}">${port.hazard.name}</text>
    </g>`;
  }).join('');

  return `<div class="voyage-chart" role="img"
      aria-label="Chart of the 48 ports: leg ${currentLeg + 1} of 12 is ${PORTS[route[currentLeg].portId].name}">
    <svg viewBox="0 0 ${CHART_W} ${CHART_H}" preserveAspectRatio="xMidYMid meet">
      ${coastNames}${coastChains}
      <polyline class="chart-route-ahead" points="${ahead}"/>
      <polyline class="chart-route-sailed" points="${sailed}"/>
      ${nodes}
    </svg>
  </div>
  <div class="chart-legend">${HAZARDS.map((hazard) =>
    `<span><i style="--hazard:${HAZARD_MARKS[hazard.id].color}">${HAZARD_MARKS[hazard.id].icon}</i>${hazard.name}</span>`).join('')}
    <span class="legend-route">— your 12-port route</span>
  </div>`;
}

// The same twelve legs as a harbour-to-harbour strip for the end
// screens: drowned ports checked in teal, the port just fought
// ringed in gold, the rest of the coast still ahead — with the
// next harbour named after a win, so the sail visibly continues.
export function voyageRouteStripHTML(route, currentLeg, won) {
  const dots = route.map((stop, leg) => {
    const port = PORTS[stop.portId];
    const state = leg < currentLeg ? 'done'
      : leg === currentLeg ? (won ? 'just-won' : 'just-lost') : 'ahead';
    return `<span class="route-stop ${state}" title="Leg ${leg + 1}: ${port.name} — ${port.hazard.name}">
      <i>${leg < currentLeg || (leg === currentLeg && won) ? '✓' : leg === currentLeg ? '✕' : leg + 1}</i>
      <small>${port.name.replace(/^(Port|Harbour|Quay|Roads|Landing|Gate) /, '')}</small>
    </span>`;
  }).join('<span class="route-link"></span>');

  const next = route[currentLeg + 1];
  const caption = won
    ? (next
      ? `Leg ${currentLeg + 1} of 12 drowned · next harbour: <b>${PORTS[next.portId].name}</b> — ${PORTS[next.portId].hazard.name}`
      : 'All 12 legs drowned — the whole coast is entered in the ledger.')
    : `The voyage ends at leg ${currentLeg + 1} of 12 — ${PORTS[route[currentLeg].portId].name} keeps its harbour.`;

  return `<div class="route-strip" aria-label="Voyage route, leg ${currentLeg + 1} of 12">
    <div class="route-stops">${dots}</div>
    <p class="route-caption">${caption}</p>
  </div>`;
}
