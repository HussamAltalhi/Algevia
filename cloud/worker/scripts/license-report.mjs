#!/usr/bin/env node
// Licence check of every installed package of the Worker package (all are development tools: the deployed Worker
// bundles only src/ and has no runtime dependency). Exit 1 on a licence outside the allow-list that has no reviewed
// exception below. Report: reports/local/latest/data/worker-licenses.json (git-ignored, AUD-018).
import { execSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const WORKER = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ROOT = resolve(WORKER, '..', '..');
// String form: works with npm.cmd on Windows without handing an argument array to a shell.
const raw = execSync('npm query "*" --json', { cwd: WORKER, encoding: 'utf8', maxBuffer: 1 << 28 });
const packages = JSON.parse(raw)
  .filter((p) => p.location && p.location.startsWith('node_modules/'))
  .map((p) => ({
    name: p.name,
    version: p.version,
    license: typeof p.license === 'string' ? p.license : (p.license?.type ?? 'UNKNOWN'),
  }));

const PERMISSIVE =
  /^\(?(MIT|ISC|Apache-2\.0|BSD-2-Clause|BSD-3-Clause|0BSD|CC0-1\.0|BlueOak-1\.0\.0|Unlicense|Python-2\.0|CC-BY-4\.0|MPL-2\.0)( (OR|AND) (MIT|ISC|Apache-2\.0|BSD-2-Clause|BSD-3-Clause|0BSD|CC0-1\.0|Zlib|Unlicense))*\)?$/;
// Reviewed exceptions: development tools that are never bundled into the Worker or the Pages site.
const REVIEWED = [
  {
    re: /^@img\/sharp-(libvips-)?[a-z0-9-]+$/,
    license: /LGPL-3\.0/,
    why: 'prebuilt libvips (LGPL-3.0-or-later, dynamically linked) pulled in by Miniflare/Wrangler for local image bindings; never bundled, deployed or redistributed by this project',
  },
];

const flagged = [];
const excepted = [];
for (const p of packages) {
  if (PERMISSIVE.test(p.license)) continue;
  const r = REVIEWED.find((x) => x.re.test(p.name) && x.license.test(p.license));
  if (r) excepted.push({ ...p, why: r.why });
  else flagged.push(p);
}
const byLicense = Object.entries(packages.reduce((m, p) => ((m[p.license] = (m[p.license] ?? 0) + 1), m), {})).sort(
  (a, b) => b[1] - a[1],
);
const direct = Object.keys(JSON.parse(readFileSync(join(WORKER, 'package.json'), 'utf8')).devDependencies ?? {});
const out = join(ROOT, 'reports', 'local', 'latest', 'data', 'worker-licenses.json');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(
  out,
  JSON.stringify(
    { generated: new Date().toISOString(), total: packages.length, direct, byLicense, excepted, flagged, packages },
    null,
    2,
  ) + '\n',
);
console.log(
  `${packages.length} installed packages (all development-only); licences: ${byLicense.map(([l, n]) => `${l} ${n}`).join(', ')}`,
);
for (const e of excepted) console.log(`  reviewed exception: ${e.name}@${e.version} (${e.license}) — ${e.why}`);
if (flagged.length) {
  console.error(
    `FAILED: ${flagged.length} package(s) need licence review:\n${flagged.map((p) => `  - ${p.name}@${p.version}: ${p.license}`).join('\n')}`,
  );
  process.exit(1);
}
console.log('PASSED: every licence is on the allow-list or a reviewed exception');
