// Turkeysday Runaway: the hand-in program (Node 22, standard library only).
//
// What this entry is: the deliverable is this folder's game/ — plain static ES modules a
// desktop browser loads straight from disk or a tiny server, offline — plus up to four
// screenshots and one dossier.json the judge reads first. The game sources under game/ are
// what the v3 revision changed: the storybook farmer and layered farm/kitchen ground, the
// double jump and dash, the wobbling table, rolling pin, swinging pot and flour fog.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

// The scorer's own caps for an entry: 4 screenshots at 256 KiB each, a small game folder,
// short paths. The staging below simply respects them; nothing here compresses or packs.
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
// The whole game folder goes in as-is: index.html plus its ES modules.
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
// Screenshots (already 1280x720 JPEG under the cap) and the dossier the judge reads first.
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}
writeFileSync(join(out, 'dossier.json'), buildDossier(out, CAPS));
