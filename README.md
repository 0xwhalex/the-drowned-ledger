[![make.fun](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/0xwhalex/the-drowned-ledger/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/0xwhalex/the-drowned-ledger/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000)

# The Drowned Ledger

**Every card you play floods one lane and drains another — 864 cards, 96 captains, 48 ports, 36 feats.**

The old port sank, but its clerks still duel for the harbours. A tide-gate card duel for [make.fun's best card game bounty](https://make.fun/bounty/best-card-game-20261218-0000): three lanes of water between your harbour and the captain's. Playing a card **floods its lane** — your cards there fight harder — and **drains a neighbouring lane**, where yours are exposed and the captain's feed. Every play moves two lanes, so there is no safe card, only a choice of which lane to sacrifice. Drown the enemy harbour (30 → 0) before yours goes under.

**864 · 96 · 48 · 36.** Every number is counted from the content tables in `game/src/data.js` — 12 harbour houses × 12 ranks × 6 tide-effects, 8 factions × 12 temperaments, 8 coasts × 6 hazards — and asserted exactly in the logic test, so the title cannot drift from the game.

## Play

```sh
node serve.ts
# open http://localhost:8080  (add ?seed=42 for a reproducible duel)
```

- **Pick a card, then a lane** — cost in ink (blue), power marked PWR, suit of its harbour house, tide arrows on its face: ▲ flood +1/+2 here, ◀ ▶ drain −1/−2 next door. Anchor cards drain nothing and shield your harbour.
- **Water is the weapon** — flooded lanes (blue, up to +3) add to your power; drained lanes (cracked mud, down to −3) add to the captain's. The gauge and the power line under each lane show the clash before it happens.
- **Honest intent** — the captain's next card is telegraphed, red-ringed in their hand with its lane named. It is a promise, not a bluff (unless Ledger Fog hides it). Plan your drain around it.
- **End the turn** — the captain plays, all three lanes clash, the stronger side deals the difference to the opposing harbour, fought cards are spent and water settles one step.
- **House rules** — Lantern/Bell draw, Anchor/Rope shield, Kraken/Storm damage, Coral mend, Ledger/Pearl salvage, Gull ink, Salt/Wreck weaken.
- **Modes** — Voyage (12 of the 48 ports, salvage refits between duels, wounds carry over), Duel, Draft (keep 10 of 30), Daily Seed, Endless Tide.
- **Feats** — 36, from First Flood to Ledger Complete, with lifetime progress saved locally.

Keys: 1–7 pick card · ←/→ lane · Enter play · E end turn · V voyage map · F feats · H help · Esc close.

## What's inside

- **864 generated cards**: Deckhand to Harbourmaster across Lantern, Anchor, Gull, Ledger, Kraken, Coral, Bell, Rope, Salt, Storm, Pearl and Wreck, each with one of six tide-effects (Flood, Drain, Surge, Anchor, Whirlpool, Mend)
- **96 captains** with temperament-weighted AI (the Drowner contests lanes, the Warden outlasts, the Accountant counts ink) whose telegraphed intent is the card they really play — asserted in tests
- **48 ports** whose hazards bend the duel before it starts: Spring Tide, Dead Ebb, Ledger Fog, Gale Market, Fortress Harbour, Wreckage
- **Seeded everything**: decks, drafts, voyage routes and captains replay from a seed; the logic test plays 60 full duels to prove termination and balance, and checks determinism byte-for-byte at the state level
- **Original everything**: CSS-drawn table and cards, synthesized WebAudio (water, bells, clash), no libraries, no images, no network requests
- **Source split by job**: `game/src/data.js` counted content, `engine.js` pure rules, `render.js` the table, `audio.js` sound, `main.js` modes/overlays/input

## Layout

- `game/` — the playable game as static files (`index.html`, `style.css`, `src/*.js`)
- `main.ts` — the Node 22 entrypoint: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`
- `vendor/makefun-game.ts` — the kit's library, unchanged
- `screenshots/` — 4 real renders: a mid-duel table (both hands, flooded and drained lanes, readable values/costs, harbour life), the title screen with the counted depth, the win screen with refit choices, the loss screen
- `test/logic-test.mjs` — Node logic test: exact counts (864/96/48/36), flood/drain rules, edge drains, water clamping, power asymmetry, honest intent, 60 auto-played duels, win/loss reachability, draft/voyage/feats
- `shottool/shots.mjs` — screenshot + headless real-input play pass (pick card, play lane, end turn, overlays)

## License

MIT — see [LICENSE](LICENSE).
