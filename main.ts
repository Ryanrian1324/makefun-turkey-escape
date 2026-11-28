// Turkeysday Runaway: the hand-in program (Node 22, standard library only). The deliverable is
// this folder's game/ — plain static ES modules a desktop browser loads offline — plus up to
// four screenshots and one dossier.json the judge reads first. This program stages exactly that
// set into /output with the vendored make.fun library; the game sources under game/ are what
// the v3 revision changed (new obstacles, real oven art, double jump & dash, seamless ground).
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

/** The scorer's own caps: 4 screenshots at 256 KiB each, ~1k game files at 48 MiB, short paths. */
const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}
writeFileSync(join(out, 'dossier.json'), buildDossier(out, CAPS));
