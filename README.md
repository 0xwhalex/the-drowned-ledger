[![make.fun](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/0xwhalex/the-drowned-ledger/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/0xwhalex/the-drowned-ledger/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000)

# The Drowned Ledger

**Every card floods one canal and drains another. Drown 96 captains who show you their next card, keep your house crews together for Accords, and sail 48 ports with 864 painted cards.**

The old port sank, but its clerks still duel for the harbours. A tide-gate card duel for [make.fun's best card game bounty](https://make.fun/bounty/best-card-game-20261218-0000): three lanes of water between your harbour and the captain's. Playing a card — it slides from your hand into the canal — **floods its lane** — your cards there fight harder — and **drains a neighbouring lane**, where yours are exposed and the captain's feed. Every play moves two lanes, so there is no safe card, only a choice of which lane to sacrifice. Drown the enemy harbour (30 → 0) before yours goes under.

**864 · 96 · 48 · 36.** Every number is counted from the content tables in `game/src/data.js` — 12 harbour houses × 12 ranks × 6 tide-effects, 8 factions × 12 temperaments, 8 coasts × 6 hazards — and asserted exactly in the logic test, so the title cannot drift from the game.

## Play

```sh
node serve.ts
# open http://localhost:8080  (add ?seed=42 for a reproducible duel)
```

- **Pick a card, then a lane** — cost in ink (blue), power marked PWR, suit of its harbour house, tide arrows on its face: ▲ flood +1/+2 here, ◀ ▶ drain −1/−2 next door. Anchor cards drain nothing and shield your harbour.
- **Water is the weapon** — a flooded canal (up to +3) rises over the cards standing in it, crest and foam crossing their faces, and adds to your power; a drained canal (down to −3) falls away to cracked, sunlit mud and adds to the captain's. Currents run between the canals, and the picked card previews exactly where its flood and drain would land.
- **House Accords** — cards of one house in one canal fight as a crew, +2 per card in the crew. The captain's crews work the same way, which is why the canal you drain matters as much as the one you flood.
- **Tide-read** — press T and the clerk searches every play you can afford on a copy of the real duel, then marks the one that leaves the best table.
- **Honest intent** — the captain's next card is telegraphed, red-ringed in their hand with its lane named. It is a promise, not a bluff (unless Ledger Fog hides it). Plan your drain around it.
- **Clash** — the captain plays the promised card first, then keeps spending ink; all three canals clash in a replay of the engine's own record (same cards, same water, same damage), fought cards are spent and water settles one step. Ink grows every turn, so a deep duel fills all three canals.
- **House rules** — Lantern/Bell draw, Anchor/Rope shield, Kraken/Storm damage, Coral mend, Ledger/Pearl salvage, Gull ink, Salt/Wreck weaken.
- **Modes** — Voyage (12 of the 48 ports, salvage refits between duels, wounds carry over), Duel, Draft (keep 10 of 30), Daily Seed, Endless Tide. The voyage map (V) is a painted chart of the whole coast — eight coasts, every port named and hazard-marked, your 12-leg route drawn over it in sailing order — and the VICTORY / DEFEAT screens carry the same route as a strip, next harbour named after a win.
- **Feats** — 36, from First Flood to Ledger Complete, with lifetime progress saved locally.

Keys: 1–7 pick card · ←/→ lane · Enter play · T tide-read · E clash · V voyage map · F feats · H help · Esc close.

## What's inside

- **864 generated cards**: Deckhand to Harbourmaster across Lantern, Anchor, Gull, Ledger, Kraken, Coral, Bell, Rope, Salt, Storm, Pearl and Wreck, each with one of six tide-effects (Flood, Drain, Surge, Anchor, Whirlpool, Mend)
- **96 captains** with temperament-weighted AI (the Drowner contests lanes, the Warden outlasts, the Accountant counts ink) whose telegraphed intent is the card they really play — asserted in tests
- **48 ports** whose hazards bend the duel before it starts: Spring Tide, Dead Ebb, Ledger Fog, Gale Market, Fortress Harbour, Wreckage
- **Seeded everything**: decks, drafts, voyage routes and captains replay from a seed; the logic test plays 60 full duels to prove termination and balance, and checks determinism byte-for-byte at the state level
- **Original everything**: a painted drowned port that fills the screen — one scene per house (cropped by rank, so a crew reads as three paintings of one place), one portrait per faction, synthesized WebAudio (water, bells, clash), no libraries, no network requests
- **Source split by job**: `game/src/data.js` counted content, `engine.js` pure rules, `render.js` the table, `voyage-chart.js` the painted 48-port chart and end-screen route strip, `audio.js` sound, `main.js` modes/overlays/input

## Layout

- `game/` — the playable game as static files (`index.html`, `style.css`, `src/*.js`)
- `main.ts` — the Node 22 entrypoint: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`
- `vendor/makefun-game.ts` — the kit's library, unchanged
- `screenshots/` — 4 real renders: a real clash frozen mid-replay (both hands, a Kraken crew flooding one canal to +3 while the Wreck crew feeds on the mud that flood drained, damage and both canal totals on a plaque in the channel between the crews, readable values/costs/suits, harbour life), the full-frame title with its depth strip, the VICTORY screen with route strip and refit choices, the DEFEAT screen
- `test/logic-test.mjs` — Node logic test: exact counts (864/96/48/36), flood/drain rules, edge drains, water clamping, power asymmetry, honest intent, 60 auto-played duels, win/loss reachability, draft/voyage/feats
- `shottool/shots.mjs` — screenshot + headless real-input play pass (pick card, play lane, end turn, overlays)

## License

MIT — see [LICENSE](LICENSE).
