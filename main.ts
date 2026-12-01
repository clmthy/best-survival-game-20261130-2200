// EMBERWILD hand-in: copies game/ and screenshots/ beside this file into
// the output directory and writes dossier.json with the kit's vendored
// buildDossier. Node 22, standard library only.
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Outside the grader MAKEFUN_OUTPUT_DIR stands in for /output.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { lstatSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps for this competition: the text cap shapes the dossier's
// bytes; the rest refuse an entry the scorer would refuse.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(outDir, { recursive: true });
cpSync(join(here, 'game'), join(outDir, 'game'), { recursive: true });
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
}

try {
  const dossier = buildDossier(outDir, caps);
  writeFileSync(join(outDir, 'dossier.json'), dossier);
  console.log(`main.ts: wrote ${outDir}/dossier.json (${dossier.length.toLocaleString('en-US')} bytes)`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error('main.ts: no dossier.json written — buildDossier refused this entry:');
  for (const line of scanProblems(outDir)) console.error(`  ${line}`);
  console.error(`(buildDossier stopped at the first it met: ${err.message})`);
  process.exitCode = 1;
}

// My own walk of the output tree, listing every cap the entry breaks, so a
// local run names all of them at once instead of one at a time.
function scanProblems(dir: string): string[] {
  const found: string[] = [];
  const fmt = (v: number) => v.toLocaleString('en-US');
  const gameDir = join(dir, 'game');
  let entries = 0;
  let bytes = 0;
  let indexBytes = -1;
  const walk = (path: string, rel: string) => {
    for (const e of readdirSync(path, { withFileTypes: true })) {
      const childRel = rel ? `${rel}/${e.name}` : e.name;
      entries += 1;
      if (Buffer.byteLength(childRel) > caps.game_path_max_bytes) {
        found.push(`dossier cap: game/${childRel} is a path of ${fmt(Buffer.byteLength(childRel))} bytes (max ${fmt(caps.game_path_max_bytes)})`);
      }
      const st = lstatSync(join(path, e.name));
      if (e.isDirectory()) walk(join(path, e.name), childRel);
      else if (e.isFile()) {
        bytes += st.size;
        if (childRel === 'index.html') indexBytes = st.size;
      } else {
        found.push(`dossier: game/${childRel} is not a plain file`);
      }
    }
  };
  try {
    walk(gameDir, '');
  } catch {
    found.push('dossier: game/ is missing or not a directory');
  }
  if (entries > caps.game_max_files) found.push(`dossier cap: game/ has ${fmt(entries)} files and directories (max ${fmt(caps.game_max_files)})`);
  if (bytes > caps.game_max_bytes) found.push(`dossier cap: game/ files come to ${fmt(bytes)} bytes (max ${fmt(caps.game_max_bytes)})`);
  if (indexBytes === -1) found.push('dossier: game/index.html is missing');
  else if (indexBytes > 1048576) found.push(`dossier cap: game/index.html is ${fmt(indexBytes)} bytes (max 1,048,576)`);

  const shotsDir = join(dir, 'screenshots');
  let shots: string[] = [];
  try {
    shots = readdirSync(shotsDir).filter((n) => !n.startsWith('.')).sort();
  } catch {
    found.push('dossier: screenshots/ is missing or not a directory');
  }
  if (shots.length === 0) found.push('dossier: screenshots/ holds no image');
  if (shots.length > 4) found.push(`dossier cap: screenshots/ has ${shots.length} files (max 4)`);
  for (const name of shots) {
    const size = lstatSync(join(shotsDir, name)).size;
    if (size > 262144) found.push(`dossier cap: screenshots/${name} is ${fmt(size)} bytes (max 262,144)`);
  }
  if (found.length === 0) found.push('dossier: buildDossier refused, but this scan found nothing over a cap');
  return found;
}
