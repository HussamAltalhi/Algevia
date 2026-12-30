// Algevia 4.0 (D-81): size budgets of the production build (budgets.json). A budget is a decision, not a measurement:
// raise one only on purpose, with the reason in docs/DECISION_LOG.md, after looking for content to load on demand.
// Usage: node scripts/check-budgets.ts   (after `npx vite build`; AUDIT_DIST selects another build folder)
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { outputPath, shown } from './evidence.ts';

const DIST = process.env.AUDIT_DIST ?? 'dist';
const budgets = JSON.parse(readFileSync(new URL('../budgets.json', import.meta.url), 'utf8')) as {
  limitsKB: Record<string, number>;
};
const gz = (f: string) => gzipSync(readFileSync(join(DIST, f))).length;
const html = readFileSync(join(DIST, 'index.html'), 'utf8');
// what the browser must download before the first page: index.html and the scripts and styles it names
const first = [...html.matchAll(/(?:src|href)="\.?\/?([^":]+\.(?:js|css))"/g)].map((m) =>
  m[1].replace(/^Algevia\//, ''),
);
const shell = (
  JSON.parse(readFileSync(join(DIST, 'precache-manifest.json'), 'utf8')) as { files: string[] }
).files.filter((f) => f !== './');
const assets = readdirSync(join(DIST, 'assets'));
const size = (f: string) => statSync(join(DIST, f)).size;
const js = assets.filter((f) => f.endsWith('.js')).map((f) => ({ f, b: size(`assets/${f}`) }));
const largest = js.reduce((a, b) => (b.b > a.b ? b : a));
// what Home needs beyond that is one file (divide() in vite.config.ts, D-90)
const home = assets.filter((f) => /^home-[\w-]+\.js$/.test(f));
if (home.length !== 1)
  throw new Error(`Home should be one script beyond the main one, not ${home.length} (vite.config.ts)`);
const firstLoad = gz('index.html') + first.reduce((n, f) => n + gz(f), 0);
const measured: Record<string, number> = {
  firstLoadGzip: firstLoad,
  startPageGzip: firstLoad + gz(`assets/${home[0]}`),
  largestScript: largest.b,
  shellPrecache: shell.reduce((n, f) => n + size(f), 0),
  learnPrecache: shell.filter((f) => f.startsWith('data/learn/')).reduce((n, f) => n + size(f), 0),
};
let failed = false;
const rows = Object.entries(budgets.limitsKB).map(([name, limit]) => {
  if (!(name in measured)) throw new Error(`budgets.json: unknown budget ${name}`);
  const kb = +(measured[name] / 1024).toFixed(1);
  const ok = kb <= limit;
  failed ||= !ok;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(16)} ${kb} KB of ${limit} KB`);
  return { name, kb, limit, ok };
});
for (const name of Object.keys(measured))
  if (!(name in budgets.limitsKB)) throw new Error(`budgets.json: no limit for ${name}`);
console.log(`first load: ${first.map((f) => basename(f)).join(', ')}; largest script: ${largest.f}`);
const file = outputPath('data/budgets.json');
writeFileSync(file, JSON.stringify(rows, null, 1));
console.log(`report written to ${shown(file)}`);
process.exit(failed ? 1 : 0);
