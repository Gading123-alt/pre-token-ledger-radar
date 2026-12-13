// Token launch radar entry: snapshot in, board + dashboard + dossier out.
// Deterministic: same snapshot bytes in, same output bytes out, any cwd.
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-board.ts';
import { buildBoard, boardSummary, type Snapshot } from './lib/model.ts';

const repoDir = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const inputCandidates = [
  process.env.MAKEFUN_INPUT_DIR ? join(process.env.MAKEFUN_INPUT_DIR, 'snapshot.json') : '',
  '/input/snapshot.json',
  join(repoDir, 'input', 'snapshot.json'),
].filter(Boolean);
const inputPath = inputCandidates.find((path) => existsSync(path));
if (!inputPath) throw new Error('snapshot.json not found in /input');
const snapshot = JSON.parse(readFileSync(inputPath, 'utf8')) as Snapshot;
const rows = buildBoard(snapshot, 240);
const summary = boardSummary(rows, snapshot);

mkdirSync(outputDir, { recursive: true });
writeFileSync(join(outputDir, 'board.json'),
  JSON.stringify({ summary, rows }, null, 1) + '\n');
cpSync(join(repoDir, 'dashboard'), join(outputDir, 'dashboard'), { recursive: true });
cpSync(join(repoDir, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });
// The dashboard reads its data from data.js beside the page: no network,
// no fetch. It carries the top 90 rows compactly so the dossier's 64 KB
// source text still shows the whole page; board.json carries all 240.
const dashboardRows = rows.slice(0, 40).map((row) => ({
  ...row, farm_steps: row.farm_steps.slice(0, 4),
}));
writeFileSync(join(outputDir, 'dashboard', 'data.js'),
  'window.RADAR = ' + JSON.stringify({ summary, rows: dashboardRows }) + ';\n');
writeFileSync(join(outputDir, 'dossier.json'),
  buildDossier(outputDir, { text_max_bytes: 65536 }));
console.log('radar: ' + rows.length + ' rows, watchlist ' +
  summary.watchlist_covered + '/' + summary.watchlist_size +
  ', top implied $' + summary.top_implied_usd.toLocaleString('en-US'));
