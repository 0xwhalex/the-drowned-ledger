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

// The portrait sheet isn't in faction order, so map each faction to
// the captain actually painted for it (Kraken Court gets the man
// with tentacles, not the coral sister).
const FACTION_PORTRAIT = [2, 0, 3, 6, 1, 4, 5, 7];
export function captainArtStyle(factionIdx) {
  const i = FACTION_PORTRAIT[((factionIdx % 8) + 8) % 8];
  return `background-image:url('art/captains.webp');`
    + `background-size:400% 200%;`
    + `background-position:${(i % 4) * 33.333}% ${Math.floor(i / 4) * 100}%`;
}

// Rank decides the crop: a harbourmaster gets the house's whole
// scene, a deckhand a tight detail of it, and the tide-effect shifts
// where the detail is taken from. A crew of one house therefore
// reads as three paintings of one place, never three photocopies.
export function cardPaintingHTML(card, cls) {
  const scale = (1.34 - card.rank * 0.03).toFixed(2);
  const origins = ['50% 38%', '28% 30%', '72% 32%', '50% 62%', '30% 58%', '70% 60%'];
  return `<span class="pc-clip"><span class="${cls}" aria-hidden="true"
    style="${houseArtStyle(card.house)};transform:scale(${scale});transform-origin:${origins[card.effect]}"></span></span>`;
}
