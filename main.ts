// The Drowned Ledger — best-card-game-20261218-0000 entry
// (Node 22, standard library only).
//
// Every card you play floods one lane and drains another: a tide-gate
// card duel against 96 captains across 48 ports, with 864 generated
// cards (12 harbour houses x 12 ranks x 6 tide-effects) and 36 feats.
// The game is this directory's game/ folder — plain static files a
// desktop browser loads offline (index.html, style.css, and ES
// modules split by job: data.js counted content, engine.js pure
// seeded rules, render.js the table, voyage-chart.js the painted
// 48-port chart, audio.js synthesized harbour sounds, main.js
// modes/overlays/input). No library, no network.
//
// This program hands the entry in: it copies game/ and screenshots/
// from beside this file to /output and writes /output/dossier.json,
// the summary the judge reads, with the vendored make.fun library.
// The four screenshots show a mid-duel table (both hands, flooded and
// drained lanes, readable card values and costs, harbour life
// totals), the title screen with the counted depth, the VICTORY
// screen with its voyage route strip and refit choices, and the
// DEFEAT screen.
//
// Serve it locally with `node serve.ts`, then open
// http://localhost:8080. Outside the grader's container,
// MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Never remove the output directory itself: on the grader it is a
// mount the harness owns. Create it, then copy the two trees over it.
mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  // Read back byte-exact: a truncated dossier would fail the
  // scorer's equality check silently, so refuse here instead.
  if (!readFileSync(join(out, 'dossier.json')).equals(Buffer.from(dossier))) {
    console.error('main.ts: dossier read-back mismatch');
    process.exit(1);
  }
  const shots = readdirSync(join(out, 'screenshots')).filter((n) => !n.startsWith('.')).sort();
  if (shots.length < 3 || shots.length > 4) {
    console.error(`main.ts: expected 3-4 screenshots, found ${shots.length}`);
    process.exit(1);
  }
  console.log(`The Drowned Ledger dossier written: ${dossier.length} bytes, ${shots.length} screenshots (${shots.join(', ')})`);
  console.log('864 cards, 96 captains, 48 ports, 36 feats — every card floods one lane and drains another.');
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: dossier refused: ${err.message}`);
  process.exitCode = 1;
}
