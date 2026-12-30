#!/usr/bin/env node
// Maps changed files to the Algevia checks they require, and optionally runs them.
// Usage (from the repository root):
//   node .claude/skills/regression-gate/scripts/affected-checks.mjs                 # plan for uncommitted changes vs HEAD
//   node .claude/skills/regression-gate/scripts/affected-checks.mjs --base main     # plan for this branch vs main (+ uncommitted)
//   node .claude/skills/regression-gate/scripts/affected-checks.mjs --files a,b     # plan for an explicit file list
//   ... --full                                                                       # every check regardless of changes
//   ... --run                                                                        # execute the planned checks
//   ... --run --jobs 1                                                               # one check at a time (default: in parallel lanes)
// Exit code: 0 = plan printed / all executed checks passed; 1 = at least one executed check failed, or the checks
// changed the working tree (clean-tree, AUD-018).
import { execSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { join, resolve } from 'node:path';

const args = process.argv.slice(2);
const opt = (k) => (args.includes(k) ? args[args.indexOf(k) + 1] : undefined);
const RUN = args.includes('--run');
const FULL = args.includes('--full');
const ROOT = resolve('.');
const FRONT = join(ROOT, 'app/frontend');
const WORKER = join(ROOT, 'cloud/worker');
const PY = existsSync(join(ROOT, 'runtime/python312/python.exe')) ? join(ROOT, 'runtime/python312/python.exe') : process.platform === 'win32' ? 'python' : 'python3';
const DATASETS = ['', 'mathematics-ext', 'mathematics-31', 'mathematics-32', 'cs', 'cs-11', 'cs-12'];
const perDataset = (script) => DATASETS.map((d) => `"${PY}" -I -B scripts/verify/${script}${d ? ` --root ${d}/manifest.json` : ''}`);
const git = (c) => execSync(`git ${c}`, { cwd: ROOT, encoding: 'utf8' }).split('\n').map((s) => s.trim()).filter(Boolean);

// Ordered check catalogue. Checks write their results to reports/local/latest/ (git-ignored); none may change a
// tracked file — the runner verifies that after every run (clean-tree, AUD-018).
const CHECKS = {
  typecheck: { title: 'TypeScript type check', cwd: FRONT, cmd: 'npx tsc --noEmit -p .' },
  lint: { title: 'ESLint (app, tests, scripts, service worker; AUD-017)', cwd: FRONT, cmd: 'npx eslint .' },
  format: { title: 'Prettier format check (AUD-017)', cwd: FRONT, cmd: 'npx prettier --check .' },
  unit: { title: 'Vitest unit/property/integrity (a test that never yields is stopped by the hang guard)', cwd: FRONT, cmd: 'npx vitest run --reporter=default', load: 5 },
  inventory: { title: 'Corpus inventory invariants (counts, quotas, duplicates, integer answers)', cwd: ROOT, cmd: 'node .claude/skills/math-integrity/scripts/corpus-inventory.mjs' },
  schema: { title: 'JSON Schema validation of every published data file (all datasets, manifests, dictionaries; AUD-017)', cwd: FRONT, cmd: 'node scripts/validate-data.ts' },
  sympy: { title: 'Independent verification of every published answer (all seven datasets; SymPy, sqlite3 in memory)', cwd: ROOT, cmd: perDataset('verify_corpus_sympy.py').join(' && '), load: 6 },
  steps: { title: 'Independent verification of every worked-solution step (all seven datasets)', cwd: ROOT, cmd: perDataset('verify_steps.py').join(' && '), load: 6 },
  pytest: { title: 'Python tooling tests', cwd: ROOT, cmd: `"${PY}" -I -B -m pytest -q tests/python -p no:cacheprovider` },
  build: { title: 'Production build (relative base, used by E2E)', cwd: FRONT, cmd: 'npx vite build', env: { ALGEVIA_BASE: './' }, load: 2 },
  audit: { title: 'Public artifact safety audit (dist/)', cwd: FRONT, cmd: 'node scripts/audit-public.ts', after: ['build'] },
  budgets: { title: 'Size budgets of the build: first load, shell precache, largest chunks (D-81)', cwd: FRONT, cmd: 'node scripts/check-budgets.ts', after: ['build'] },
  content: { title: 'Educational content: structure, links, prerequisites, terminology, language parity (D-81); published files belong to the source (D-83)', cwd: FRONT, cmd: 'node scripts/validate-content.ts --coverage && node scripts/build-learn.ts --check' },
  lessons: { title: 'Independent verification of lesson examples, calculations and programs (D-81)', cwd: ROOT, cmd: `"${PY}" -I -B scripts/verify/verify_lessons.py`, load: 3 },
  chess: { title: 'Independent verification of the chess puzzles: own move generator, perft counts, every forced line (D-88)', cwd: ROOT, cmd: `"${PY}" -I -B scripts/verify/chess_puzzles.py`, load: 6 },
  requirements: { title: 'Algevia 4.0 requirements matrix: 99 ids, statuses, evidence, skills', cwd: ROOT, cmd: 'node .claude/skills/regression-gate/scripts/check-requirements.mjs' },
  facts: { title: 'Project facts: numbers and lists stated in CLAUDE.md, README, the guides and the skills equal the source', cwd: ROOT, cmd: 'node .claude/skills/regression-gate/scripts/project-facts.mjs --check' },
  licenses: { title: 'Dependency licence check (fails on a licence outside the allow-list)', cwd: FRONT, cmd: 'node scripts/license-report.mjs' },
  e2e: { title: 'Playwright E2E (RTL, fonts, visibility, routing, PDF, offline, math typography, batch layout, error recovery, import re-verification, mixed difficulty)', cwd: FRONT, cmd: 'npx playwright test app.spec.ts offline.spec.ts math-layout.spec.ts robustness.spec.ts practice-mixed.spec.ts design-system.spec.ts workbook-design.spec.ts learn.spec.ts labs.spec.ts personal.spec.ts puzzles.spec.ts academy.spec.ts --reporter=list --fully-parallel --workers=4', after: ['build'], load: 7 },
  // O-09 / CL-003: a build with ALGEVIA_API_ORIGIN (dist-cloud/, git-ignored) and a strict mock of the Worker inside
  // the browser test; then the public audit of that build (exactly one extra CSP origin, no Worker files)
  ecloud: { title: 'Cloud E2E on a configured build (sign-in with a mock Worker; sync with the real Worker on local D1: migration, two devices, offline, replays, conflicts, quota, RTL) + its artifact audit', cwd: FRONT, cmd: 'npx playwright test --config tests/cloud/cloud.config.ts --reporter=list --fully-parallel --workers=4 && node scripts/audit-public.ts', env: { AUDIT_DIST: 'dist-cloud', ALGEVIA_API_ORIGIN: 'https://api.algevia.test' }, after: ['build'], load: 7 },
  // O-09 / CL-002: the optional private Worker (local workerd + local D1 only; needs `npm ci` in cloud/worker once)
  wtypecheck: { title: 'Worker type check (source; tests and scripts)', cwd: WORKER, cmd: 'npm run typecheck' },
  wformat: { title: 'Worker Prettier format check', cwd: WORKER, cmd: 'npm run format' },
  wtest: { title: 'Worker tests on local D1 (routing, default deny, CORS, validation, constraints, transactions, injection, migrations, design schema)', cwd: WORKER, cmd: 'npm test', load: 6 },
  whygiene: { title: 'Cloud repository hygiene (no secrets, local state or exports tracked; wrangler.jsonc local-only)', cwd: WORKER, cmd: 'npm run hygiene' },
  wlicenses: { title: 'Worker dependency licence check', cwd: WORKER, cmd: 'npm run licenses' },
  skills: { title: 'Skill + workflow lint, skill scenario tests', cwd: ROOT, cmd: 'node .claude/skills/regression-gate/scripts/lint-skills.mjs && node .claude/skills/regression-gate/scripts/test-skills.mjs' },
};

// Every modified, deleted or untracked path with its content hash. Compared before and after the checks, it shows
// any file a check wrote into the repository — including one that was already modified before the run.
function treeState() {
  const big = { cwd: ROOT, maxBuffer: 1 << 28 };
  const entries = execSync('git status --porcelain=v1 -z --untracked-files=all', big).toString().split('\0');
  const paths = [];
  for (let i = 0; i < entries.length; i++) {
    if (!entries[i]) continue;
    paths.push(entries[i].slice(3));
    if (/^[RC]/.test(entries[i])) i++; // a rename or copy is followed by its original path
  }
  const present = paths.filter((p) => existsSync(join(ROOT, p)));
  const hashes = present.length ? execSync('git hash-object --stdin-paths', { ...big, input: present.join('\n') }).toString().trim().split('\n') : [];
  const state = new Map(paths.map((p) => [p, 'deleted']));
  present.forEach((p, i) => state.set(p, hashes[i]));
  return state;
}
const ORDER = Object.keys(CHECKS);

// Path rules → checks. First matching rules all apply (not exclusive).
const RULES = [
  // AUD-017: the app's own code, tests, scripts, configs and schemas are linted and format-checked
  { re: /^app\/frontend\/(src|tests|scripts|schemas)\/|^app\/frontend\/[^/]+\.(ts|js|json|html)$|^app\/frontend\/public\/sw\.js$|^app\/frontend\/\.prettier(rc\.json|ignore)$/, checks: ['lint', 'format'] },
  { re: /^app\/frontend\/(public\/data|schemas)\/|^app\/frontend\/scripts\/validate-data\.ts$/, checks: ['schema', 'unit'], note: 'data or schema changed: a new step kind needs a label in both languages and a place in schemas/exercise.schema.json (AUD-017)' },
  { re: /^app\/frontend\/src\/(engines\/((math|cs)\/|(catalog|load)\.ts$)|core\/)/, checks: ['typecheck', 'unit', 'inventory', 'sympy', 'steps', 'build', 'e2e'], note: 'math or CS engine/core changed: if generator output changes, the corpus must be rebuilt deliberately (bump engine version + DATASET_VERSION, then SymPy --stamp) — see math-integrity skill' },
  { re: /^app\/frontend\/public\/data\/(?!learn\/)/, checks: ['unit', 'inventory', 'sympy', 'steps', 'build', 'audit', 'e2e'], note: 'published dataset changed: published datasets are frozen (ids, fingerprints, chunks byte-identical); new exercises need a new dataset version; checksums must match' },
  { re: /^app\/frontend\/src\/engines\/catalog\.ts$/, checks: ['content'], note: 'catalogue of the categories (math-integrity): ids, targets and published names never change without a decision; a new category needs its lesson and its laboratory or tool' },
  { re: /^app\/frontend\/src\/engines\/((puzzles|logic)\/|custom\.ts$)/, checks: ['typecheck', 'unit', 'build', 'e2e'], note: 'puzzle engine: apply algevia-puzzle-integrity (identity, independent checker, uniqueness, generator version and reproducibility fixture)' },
  { re: /^app\/frontend\/src\/engines\/logic\/chess|^scripts\/verify\/chess_puzzles\.py$/, checks: ['chess', 'lessons'], note: 'chess positions or rules: a published position is never changed or reordered (saved puzzles are found by their place in the bank)' },
  { re: /^app\/frontend\/(src\/engines\/logic\/anagram-words\.ts$|public\/data\/dictionaries\/)/, checks: ['unit', 'lessons'], note: 'word lists: the anagram tutorial is checked against them; after a dictionary change run `node scripts/build-app-dictionaries.ts`' },
  { re: /^app\/frontend\/src\/learning\//, checks: ['typecheck', 'unit', 'build', 'e2e'], note: 'learning logic: apply algevia-learning (evidence rules, denominators, docs/ASSESSMENT.md)' },
  { re: /^app\/frontend\/src\/(viz|sandbox)\/|^app\/frontend\/src\/ui\/viz\//, checks: ['typecheck', 'unit', 'build', 'e2e'], note: 'laboratory or tool: apply algevia-visualization (safe parser, limits, exact or approximate stated)' },
  { re: /^data\/source\/learn\/|^app\/frontend\/(schemas|scripts|tests\/fixtures)\/learn(-trial)?\/|^app\/frontend\/scripts\/(validate-content|build-learn)\.ts$|^app\/frontend\/(public\/data|src)\/learn\//, checks: ['content', 'lessons', 'unit', 'pytest', 'build', 'audit', 'budgets', 'e2e'], note: 'educational content: apply algevia-curriculum (structure), algevia-lesson-authoring (text) and algevia-content-verification (examples)' },
  { re: /^scripts\/verify\/(verify_lessons\.py|learn\/)/, checks: ['lessons', 'pytest'] },
  { re: /^docs\/ALGEVIA_4_REQUIREMENTS\.md$/, checks: ['requirements'] },
  { re: /^(CLAUDE|README)\.md$|^docs\/SKILLS\.md$/, checks: ['facts', 'skills'] },
  { re: /^docs\/(USER_GUIDE|PROJECT_SCOPE|ARCHITECTURE|LABORATORIES|EDUCATIONAL_CONTENT_SPEC|OFFLINE_OPERATION|DESIGN_SYSTEM|PUZZLE_POLICY)\.md$|^app\/frontend\/public\/data\/learn\/|^app\/frontend\/src\/labs\/registry\.ts$/, checks: ['facts'] },
  { re: /^docs\/CURRICULUM\.md$/, checks: ['content'], note: 'written by build-learn.ts from the source: change the source, not this file' },
  { re: /^app\/frontend\/(budgets\.json|scripts\/check-budgets\.ts)$/, checks: ['build', 'budgets'] },
  { re: /^app\/frontend\/src\/pdf\//, checks: ['typecheck', 'unit', 'build', 'e2e'], note: 'PDF is authorised for puzzles only — see algevia-pdf skill' },
  { re: /^app\/frontend\/src\/(ui|i18n|typography|settings)\/|^app\/frontend\/src\/(App|main)\.tsx$|^app\/frontend\/src\/index\.css$|^app\/frontend\/(tailwind|postcss)\.config\.js$/, checks: ['typecheck', 'unit', 'build', 'e2e'], note: 'UI/RTL/typography: also follow the algevia-ux checklist (KaTeX font isolation, RTL, both languages) and compare a before/after run of the visual evidence tool (tests/visual) for CSS or practice-view changes' },
  // O-09: the opt-in cloud module (sign-in, IndexedDB, sync) and the private Worker package (CL-002).
  { re: /^app\/frontend\/src\/cloud\//, checks: ['typecheck', 'unit', 'build', 'audit', 'e2e'], note: 'cloud module (O-09): apply algevia-cloud and algevia-sync; cloud must stay off by default (no IndexedDB, unchanged CSP) and the app must work with the API unreachable' },
  { re: /^cloud\/worker\//, checks: ['wtypecheck', 'wformat', 'wtest', 'whygiene', 'wlicenses'], note: 'Worker (O-09): apply algevia-cloud and algevia-d1; local D1 only, no --remote, no deploy, no secrets; migrations are forward-only; after a lockfile change run `npm ci` in cloud/worker first' },
  // D-89: the app's own tests run several devices against the Worker's code (tests/unit/support/sync-lab.ts) and two browsers against the Worker
  { re: /^cloud\/worker\/(src|migrations)\//, checks: ['unit', 'ecloud'], note: 'Worker rules or tables changed: the device tests of the app (sync-devices.test.ts) and the cloud E2E use them; the app of the last release must still be understood' },
  { re: /^\.gitignore$|^docs\/cloud\/DATABASE_DESIGN\.md$/, checks: ['whygiene', 'wtest'], note: '.gitignore keeps secrets, local Worker state and database exports out of Git; the design schema in docs/cloud/DATABASE_DESIGN.md is applied to local D1 by the Worker tests' },
  { re: /^app\/frontend\/src\/(data|workers)\//, checks: ['typecheck', 'unit', 'build', 'e2e'], note: 'data loading/worker: confirm no server or database dependency (offline-architecture skill)' },
  { re: /^app\/frontend\/(public\/sw\.js|public\/manifest\.webmanifest|index\.html|vite\.config\.ts)$/, checks: ['typecheck', 'build', 'audit', 'e2e'], note: 'shell/offline/base path: also run the sub-path smoke test (pages-release skill, step 3)' },
  { re: /^app\/frontend\/(package\.json|package-lock\.json)$/, checks: ['typecheck', 'lint', 'format', 'unit', 'schema', 'build', 'audit', 'licenses', 'e2e'], note: 'dependencies changed: run `npm ci` first; no database, server or paid-service packages' },
  { re: /^app\/frontend\/(tests|scripts)\/|^app\/frontend\/(vitest|playwright)\.config\.ts$|^app\/frontend\/tsconfig\.json$/, checks: ['typecheck', 'unit', 'build', 'e2e'] },
  // a change to a check's own script must run that check (and the output-folder helper they share)
  { re: /^app\/frontend\/scripts\/(audit-public\.ts|license-report\.mjs|evidence\.ts)$/, checks: ['audit', 'licenses'] },
  { re: /^scripts\/verify\/|^tests\/python\//, checks: ['pytest', 'sympy', 'steps'] },
  { re: /^\.github\/workflows\//, checks: ['skills', 'whygiene'], note: 'workflow changed: verify permissions stay minimal and that deploy still needs the CI gate' },
  { re: /^\.claude\/skills\//, checks: ['skills', 'facts', 'requirements'] },
];

let files;
if (opt('--files')) files = opt('--files').split(',');
else {
  const base = opt('--base');
  files = [...new Set([...(base ? git(`diff --name-only ${base}...HEAD`) : []), ...git('diff --name-only HEAD'), ...git('ls-files --others --exclude-standard')])];
}
files = files.map((f) => f.replace(/\\/g, '/'));

const planned = new Set(FULL ? ORDER : []);
const reasons = {};
const notes = new Set();
const unmatched = [];
for (const f of files) {
  const hits = RULES.filter((r) => r.re.test(f));
  if (!hits.length) unmatched.push(f);
  for (const r of hits) {
    for (const c of r.checks) {
      planned.add(c);
      (reasons[c] ??= new Set()).add(f);
    }
    if (r.note) notes.add(r.note);
  }
}
if (planned.has('e2e')) planned.add('build'); // E2E serves the relative-base build
if (planned.has('e2e')) planned.add('ecloud'); // any UI, string or shell change can affect the optional cloud card
if (planned.has('build')) planned.add('budgets');
const plan = ORDER.filter((c) => planned.has(c));

console.log(`Changed files: ${files.length}${FULL ? ' (--full: all checks)' : ''}`);
for (const f of files) console.log(`  ${f}`);
console.log(`\nRequired checks (${plan.length}):`);
for (const c of plan) console.log(`  [${c}] ${CHECKS[c].title}\n      cd ${CHECKS[c].cwd === ROOT ? '.' : CHECKS[c].cwd.slice(ROOT.length + 1).replace(/\\/g, '/')} && ${CHECKS[c].cmd}${reasons[c] ? `\n      because: ${[...reasons[c]].slice(0, 3).join(', ')}${reasons[c].size > 3 ? ', …' : ''}` : ''}`);
if (notes.size) console.log(`\nNotes:\n${[...notes].map((n) => `  - ${n}`).join('\n')}`);
if (unmatched.length) console.log(`\nNo automated check mapped (review manually): ${unmatched.join(', ')}`);
if (!plan.length) console.log('\nNo checks required for these paths (documentation-only or unmapped).');
if (!RUN) process.exit(0);

console.log('\nRunning…');
// A gate run verifies; it never refreshes tracked evidence (that is a deliberate, separate step).
const env = { ...process.env };
if (env.ALGEVIA_EVIDENCE) console.log('ALGEVIA_EVIDENCE is set in this shell; ignored for the checks (a gate run never refreshes tracked evidence).');
delete env.ALGEVIA_EVIDENCE;
const before = treeState();
const outcome = [];
// Independent checks run at the same time. `load` is the share of the machine a check needs (default 1); the running
// checks never exceed LANES, and a browser run (load 7) shares the machine with at most light checks, so that its
// timing stays reliable. `after` names checks whose result a check reads. Output is kept per check, printed when the
// check ends, and stored in reports/local/latest/gate/ (git-ignored).
const LANES = opt('--jobs') ? Math.max(1, Number(opt('--jobs'))) : Math.max(2, Math.min(8, cpus().length - 3));
const SERIAL = LANES === 1;
const LOGS = join(ROOT, 'reports/local/latest/gate');
mkdirSync(LOGS, { recursive: true });
const loadOf = (c) => (SERIAL ? 1 : Math.min(LANES, CHECKS[c].load ?? 1));
const runOne = (c) =>
  new Promise((done) => {
    const k = CHECKS[c];
    const t0 = Date.now();
    let out = '';
    const p = spawn(k.cmd, { cwd: k.cwd, shell: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...env, ...(k.env ?? {}) } });
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (out += d));
    p.on('error', (e) => (out += String(e)));
    p.on('close', (code) => {
      const seconds = +((Date.now() - t0) / 1000).toFixed(1);
      writeFileSync(join(LOGS, `${c}.log`), out);
      const lines = out.trimEnd().split('\n');
      // a failure shows more; the whole output is in the log file
      console.log(`\n── ${c}: ${code === 0 ? 'PASS' : 'FAIL'} (${seconds}s) ──\n${lines.slice(code === 0 ? -4 : -80).join('\n')}`);
      outcome.push({ check: c, status: code === 0 ? 'PASS' : 'FAIL', exit: code, seconds });
      done(c);
    });
  });
const started = Date.now();
const waiting = [...plan].sort((x, y) => loadOf(y) - loadOf(x) || plan.indexOf(x) - plan.indexOf(y));
const running = new Map();
const finished = new Set();
while (waiting.length || running.size) {
  let used = [...running.keys()].reduce((n, c) => n + loadOf(c), 0);
  for (const c of [...waiting]) {
    const ready = (CHECKS[c].after ?? []).every((d) => !plan.includes(d) || finished.has(d));
    if (!ready || used + loadOf(c) > LANES) continue;
    waiting.splice(waiting.indexOf(c), 1);
    running.set(c, runOne(c));
    used += loadOf(c);
  }
  const c = await Promise.race(running.values());
  running.delete(c);
  finished.add(c);
}
outcome.sort((x, y) => plan.indexOf(x.check) - plan.indexOf(y.check));
const after = treeState();
const written = [...new Set([...before.keys(), ...after.keys()])].filter((p) => before.get(p) !== after.get(p)).sort();
console.log(`\nResult (${Math.round((Date.now() - started) / 1000)}s in total; logs in reports/local/latest/gate/):`);
for (const o of outcome) console.log(`  ${o.status}  ${o.check.padEnd(12)} exit=${o.exit}  ${o.seconds}s`);
if (plan.length) console.log(`  ${written.length ? 'FAIL' : 'PASS'}  clean-tree ${written.length ? `${written.length} path(s) changed by the checks` : 'the checks changed no file in the working tree'}`);
if (written.length) {
  console.log('\nChanged by the checks (AUD-018: results belong in reports/local/latest/, never in tracked files):');
  for (const p of written.slice(0, 40)) console.log(`  ${p}`);
  if (written.length > 40) console.log(`  … and ${written.length - 40} more`);
}
process.exit(outcome.some((o) => o.status === 'FAIL') || written.length ? 1 : 0);
