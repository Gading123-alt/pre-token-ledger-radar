// PRE-TOKEN LEDGER entrypoint. Reads the sealed snapshot, scores every protocol
// that records no token, writes board.json + data.js, copies dashboard/ and
// screenshots/, and seals the dossier last. Paths resolve from this file's own
// location (import.meta.url), so the grader may invoke it by absolute path from
// any working directory; MAKEFUN_INPUT_DIR / MAKEFUN_OUTPUT_DIR override mounts.
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const inDir = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const snapFile = existsSync(join(inDir, 'snapshot.json')) ? join(inDir, 'snapshot.json') : inDir;

const snap = parseSnapshot(readFileSync(snapFile, 'utf8'));
const { board, radar } = buildRadar(snap);
const issue = boardIssue(board, snap);
if (issue) { console.error(`pre-token ledger: board refused: ${issue}`); process.exit(1); }

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'board.json'), JSON.stringify({ rows: board }) + '\n');
writeFileSync(join(outDir, 'data.js'), dataScript(radar));
cpSync(join(here, 'dashboard'), join(outDir, 'dashboard'), { recursive: true });
cpSync(join(here, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
writeFileSync(join(outDir, 'dossier.json'),
  buildDossier(outDir, { text_max_bytes: 65536, screenshots: { max: 4, max_bytes: 524288 }, dashboard: { max_files: 400, max_bytes: 4194304 } }));
console.log(`pre-token ledger: ${board.length} rows (${radar.watchlist_size} watchlist + ${radar.early_size} early), ${radar.live_size} live-token protocols set aside, global multiple ${radar.global_multiple}x`);
