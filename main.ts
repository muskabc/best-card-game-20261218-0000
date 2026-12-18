// Seasonfall Court — make.fun hand-in program (Node 22, standard library only).
//
// The game itself is the static site under game/ (open game/index.html in a desktop
// browser; it plays offline with no network requests). This program copies game/ and
// screenshots/ beside it into /output — or MAKEFUN_OUTPUT_DIR outside the grader —
// and writes /output/dossier.json with the vendored make.fun library, which is the
// summary the judge reads.
//
//   node serve.ts                                  # play locally on :8080
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The caps the scorer enforces: at most 4 screenshots of 256 KiB each, a game tree
// of at most 993 entries / 48 MiB, and dossier text trimmed to 160 KiB. Passing them
// here makes a local run refuse exactly what the grader would refuse.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyIntoOutput(name: string): void {
  const source = join(repoRoot, name);
  if (!existsSync(source)) {
    console.error(`main.ts: ${name}/ is missing beside main.ts`);
    process.exitCode = 1;
    return;
  }
  cpSync(source, join(outputDir, name), { recursive: true });
}

mkdirSync(outputDir, { recursive: true });
copyIntoOutput('game');
copyIntoOutput('screenshots');

if (process.exitCode !== 1) {
  try {
    const dossier = buildDossier(outputDir, caps);
    writeFileSync(join(outputDir, 'dossier.json'), dossier);
    console.log(`Seasonfall Court handed in: game/, screenshots/ and dossier.json (${dossier.length} bytes) in ${outputDir}`);
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    // The grader keeps a run's output from the entrant, so this local message is
    // where a refusal (an oversized screenshot, a missing index.html, ...) is read.
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    process.exitCode = 1;
  }
}
