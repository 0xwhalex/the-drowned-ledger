// art.js — the painted face of The Drowned Ledger.
// One hand-painted scene per harbour house, one portrait per captain
// faction and one drowned-harbour backdrop, all shipped inside game/
// so the table reads as a place, not a spreadsheet. Cards keep their
// numbers large over the painting: art for mood, brass for truth.

export function houseArtStyle(houseIdx) {
  const col = houseIdx % 4;
  const row = Math.floor(houseIdx / 4);
  return `background-image:url('art/houses.webp');`
    + `background-size:400% 300%;`
    + `background-position:${col * 33.333}% ${row * 50}%`;
}

export function captainArtStyle(factionIdx) {
  const i = ((factionIdx % 8) + 8) % 8;
  return `background-image:url('art/captains.webp');`
    + `background-size:400% 200%;`
    + `background-position:${(i % 4) * 33.333}% ${Math.floor(i / 4) * 100}%`;
}

export function cardPaintingHTML(card, cls) {
  return `<span class="${cls}" style="${houseArtStyle(card.house)}" aria-hidden="true"></span>`;
}

// A fan of three painted cards for the title and end screens, using
// real houses from the pool rather than decorative stock.
export function heroCardsHTML(houses) {
  return `<div class="hero-cards">${houses.map((h, i) =>
    `<div class="hero-card hero-${i}" style="${houseArtStyle(h)}"></div>`).join('')}</div>`;
}

export function splashHTML(kind) {
  const houses = kind === 'win' ? [0, 5, 9] : kind === 'loss' ? [11, 4, 3] : [4, 0, 9];
  return `<div class="splash splash-${kind}">${heroCardsHTML(houses)}</div>`;
}
