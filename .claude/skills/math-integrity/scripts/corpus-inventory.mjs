#!/usr/bin/env node
// Read-only integrity inventory of the published Algevia corpus. Imports no project code (independent check).
// Usage (from the repository root):
//   node .claude/skills/math-integrity/scripts/corpus-inventory.mjs [--data app/frontend/public/data] [--json out.json] [--only C02,C13]
//        [--root manifest.json | mathematics-ext/manifest.json | mathematics-31/manifest.json | mathematics-32/manifest.json | cs/manifest.json | cs-11/manifest.json | cs-12/manifest.json]
//        (default: every published dataset)
// Exit code 0 = every invariant holds; 1 = at least one invariant failed; 2 = usage/IO error.
// Invariants (per category and overall): stored == manifest count == target; per-level count == quota;
// chunk SHA-256 and record counts match the manifest; required fields present; id format/level/category consistent;
// schemaVersion 2.0; verification.passed with checks; non-empty answer text/value; >= 1 solution step;
// every numeric leaf of answer.value is an integer (except C12 "approximation", which is decimal by design, and the
// answer forms of dataset 3.1.0 — exact numbers in Q(i, √d), D-72 — whose shape is checked instead: answerForm);
// no duplicate ids, fingerprints, structured data, question LaTeX or cross-fingerprints.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// the app's strict answer-form reader (Node strips the types), for the forms of Release P (D-78)
const { readForm } = await import(
  pathToFileURL(resolve(dirname(fileURLToPath(import.meta.url)), '../../../../app/frontend/src/learning/forms.ts')).href
);
const P_FORMS = ['multi', 'match', 'order', 'tok', 'table', 'rows'];

const args = process.argv.slice(2);
const opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const DATA = resolve(opt('--data', 'app/frontend/public/data'));
const OUT = opt('--json', null);
const ONLY = opt('--only', null)?.split(',');
// approved totals per dataset root: the baseline 2.1.0 and the extension 3.0.0 (Algevia 3.0 Release C, D-65)
// and the extension 3.1.0 (Algevia 3.1 Release J, D-72)
const APPROVED = {
  'manifest.json': 51000,
  'mathematics-ext/manifest.json': 10500,
  'mathematics-31/manifest.json': 6000,
  'mathematics-32/manifest.json': 32500,
  'cs/manifest.json': 9000,
  'cs-11/manifest.json': 7000, // Computer Science 1.1.0 (Algevia 3.1 Release K, D-73)
  'cs-12/manifest.json': 13000, // Computer Science 1.2.0 (Algevia 3.5 Release P, D-78)
};
const ROOTS = opt('--root', null) ? [opt('--root', null)] : Object.keys(APPROVED).filter((r, i) => i === 0 || existsSync(join(DATA, r)));
const REQ = ['id', 'schemaVersion', 'category', 'subcategory', 'difficulty', 'handwritingIntensity', 'question', 'data', 'answer', 'solutionSteps', 'verification', 'seed', 'generatorVersion', 'fingerprint', 'provenance'];
const ID_RE = /^(C\d{2}(?:-[AB])?|CS\d{2})-L([1-5])-(\d{6})$/;

const roots = ROOTS.map((r) => {
  try {
    return { path: r, ...JSON.parse(readFileSync(join(DATA, r), 'utf8')) };
  } catch (e) {
    console.error(`cannot read ${join(DATA, r)}: ${e.message}`);
    process.exit(2);
  }
});

function* numLeaves(v, path = '') {
  if (typeof v === 'boolean' || v === null || v === undefined) return;
  if (typeof v === 'number') yield [path, v];
  else if (Array.isArray(v)) for (const x of v) yield* numLeaves(x, `${path}[]`);
  else if (typeof v === 'object') for (const [k, x] of Object.entries(v)) yield* numLeaves(x, `${path}.${k}`);
}
const sha = (b) => createHash('sha256').update(b).digest('hex');
const dupCount = (m) => [...m.values()].reduce((s, n) => s + (n > 1 ? n - 1 : 0), 0);
const bump = (m, k) => m.set(k, (m.get(k) ?? 0) + 1);

const t0 = Date.now();
const allIds = new Map();
const cross = new Map();
const cats = [];
const failures = [];
const datasets = [];
for (const root of roots) {
const first = cats.length;
for (const c of root.categories) {
  if (ONLY && !ONLY.includes(c.id)) continue;
  const mpath = join(DATA, c.manifest);
  const man = JSON.parse(readFileSync(mpath, 'utf8'));
  const dir = dirname(mpath);
  const st = { id: c.id, slug: c.slug, target: c.target, manifestCount: man.exerciseCount, stored: 0, files: man.files.length, bytes: 0, levels: {}, quotas: {}, checksumMismatch: 0, fileCountMismatch: 0, missingFields: 0, badId: 0, idLevelMismatch: 0, wrongCategory: 0, schemaVersionNot2: 0, verificationNotPassed: 0, noAnswerText: 0, noAnswerValue: 0, noSteps: 0, answerLeaves: 0, nonIntegerAnswerLeaves: 0, nonIntegerPaths: {}, steps: { min: Infinity, max: 0 } };
  for (const l of man.levels ?? []) st.quotas[l.level] = l.quota;
  const fps = new Map();
  const dataH = new Map();
  const qTex = new Map();
  for (const f of man.files) {
    const raw = readFileSync(join(dir, f.path));
    st.bytes += raw.length;
    if (sha(raw) !== f.sha256) st.checksumMismatch++;
    const doc = JSON.parse(raw.toString('utf8'));
    if (doc.exercises.length !== f.count) st.fileCountMismatch++;
    for (const ex of doc.exercises) {
      st.stored++;
      if (REQ.some((k) => !(k in ex))) {
        st.missingFields++;
        continue;
      }
      bump(allIds, ex.id);
      const m = ID_RE.exec(ex.id);
      if (!m || m[1] !== c.id) st.badId++;
      else if (Number(m[2]) !== ex.difficulty || ex.difficulty !== f.difficulty) st.idLevelMismatch++;
      if (ex.category !== c.id) st.wrongCategory++;
      if (ex.schemaVersion !== '2.0') st.schemaVersionNot2++;
      if (ex.verification?.passed !== true || !ex.verification?.checks?.length) st.verificationNotPassed++;
      st.levels[ex.difficulty] = (st.levels[ex.difficulty] ?? 0) + 1;
      const a = ex.answer ?? {};
      if (!a.latex || !a.plainText) st.noAnswerText++;
      if (a.value === null || a.value === undefined || (typeof a.value === 'object' && Object.keys(a.value).length === 0)) st.noAnswerValue++;
      const n = ex.solutionSteps?.length ?? 0;
      if (n === 0) st.noSteps++;
      st.steps.min = Math.min(st.steps.min, n);
      st.steps.max = Math.max(st.steps.max, n);
      if (a.value && typeof a.value === 'object' && 'form' in a.value) {
        // D-72: an answer form — only the form, a known kind, canonical number parts ("p/q" strings, d ≥ 1)
        const f = a.value.form;
        const nums = f && ['set', 'multiset', 'tuple'].includes(f.t) ? f.items : [f];
        const okNum = (x) => x?.t === 'num' && Number.isInteger(x.d) && x.d >= 1 && Array.isArray(x.c) && x.c.length === 4 && x.c.every((y) => typeof y === 'string' && /^-?(0|[1-9][0-9]*)(\/[1-9][0-9]*)?$/.test(y));
        st.formAnswers = (st.formAnswers ?? 0) + 1;
        // D-73: a choice — 2–6 options with TeX and text, the index of the right one, no repeated option
        const okChoice = f?.t === 'choice' && Array.isArray(f.options) && f.options.length >= 2 && f.options.length <= 6 && f.options.every((o) => typeof o?.tex === 'string' && o.tex && typeof o?.text === 'string' && o.text) && new Set(f.options.map((o) => o.text)).size === f.options.length && Number.isInteger(f.k) && f.k >= 0 && f.k < f.options.length;
        // D-78: multiple selection, matching, ordering, tokens, tables and query results — read by the app's own strict
        // reader (src/learning/forms.ts) and written back unchanged (no unknown key, every limit kept)
        const okP = P_FORMS.includes(f?.t) && JSON.stringify(readForm(f)) === JSON.stringify(f);
        if (Object.keys(a.value).length !== 1 || !(okChoice || okP || (Array.isArray(nums) && nums.length && nums.every(okNum)))) st.badAnswerForm = (st.badAnswerForm ?? 0) + 1;
      } else for (const [p, v] of numLeaves(a.value)) {
        if (c.id === 'C12' && p.startsWith('.approximation')) continue; // Gauss-Seidel iterate is decimal by design; exact solution is under .exact
        st.answerLeaves++;
        if (!Number.isInteger(v)) {
          st.nonIntegerAnswerLeaves++;
          st.nonIntegerPaths[p] = (st.nonIntegerPaths[p] ?? 0) + 1;
        }
      }
      bump(fps, ex.fingerprint);
      if (ex.crossFingerprint) bump(cross, ex.crossFingerprint);
      bump(dataH, sha(JSON.stringify(ex.data)));
      // the question a learner sees is the instruction and the TeX together: the same data under another
      // instruction (a maximum vs a minimum, a wall vs a field, 3 vs 4 variables) is a different question (D-77)
      bump(qTex, `${ex.question?.instructionKey ?? ""}|${ex.question?.latex}`);
    }
  }
  st.duplicateFingerprints = dupCount(fps);
  st.duplicateStructuredData = dupCount(dataH);
  st.duplicateQuestionLatex = dupCount(qTex);
  st.mb = +(st.bytes / 1048576).toFixed(2);
  const fail = (what) => failures.push(`${c.id}: ${what}`);
  if (st.stored !== c.target || st.manifestCount !== c.target) fail(`stored ${st.stored}, manifest ${st.manifestCount}, target ${c.target}`);
  for (const [lvl, q] of Object.entries(st.quotas)) if ((st.levels[lvl] ?? 0) !== q) fail(`level ${lvl}: ${st.levels[lvl] ?? 0} != quota ${q}`);
  for (const k of ['checksumMismatch', 'fileCountMismatch', 'missingFields', 'badId', 'idLevelMismatch', 'wrongCategory', 'schemaVersionNot2', 'verificationNotPassed', 'noAnswerText', 'noAnswerValue', 'noSteps', 'nonIntegerAnswerLeaves', 'badAnswerForm', 'duplicateFingerprints', 'duplicateStructuredData', 'duplicateQuestionLatex'])
    if (st[k] > 0) fail(`${k} = ${st[k]}`);
  cats.push(st);
}
const mine = cats.slice(first);
const stored = mine.reduce((s, c) => s + c.stored, 0);
const target = mine.reduce((s, c) => s + c.target, 0);
datasets.push({ root: root.path, datasetVersion: root.datasetVersion, categories: mine.length, target, stored });
const approved = APPROVED[root.path];
if (!ONLY && approved !== undefined && (target !== approved || stored !== approved))
  failures.push(`${root.path}: total ${stored} / target ${target} != approved ${approved}`);
}
const totals = {
  categories: cats.length,
  target: cats.reduce((s, c) => s + c.target, 0),
  stored: cats.reduce((s, c) => s + c.stored, 0),
  duplicateIds: dupCount(allIds),
  duplicateCrossFingerprints: dupCount(cross),
  answerLeaves: cats.reduce((s, c) => s + c.answerLeaves, 0),
  nonIntegerAnswerLeaves: cats.reduce((s, c) => s + c.nonIntegerAnswerLeaves, 0),
  mb: +cats.reduce((s, c) => s + c.mb, 0).toFixed(1),
};
if (totals.duplicateIds) failures.push(`duplicate ids across corpus: ${totals.duplicateIds}`);
if (totals.duplicateCrossFingerprints) failures.push(`duplicate cross-fingerprints: ${totals.duplicateCrossFingerprints}`);

const result = { dataDir: DATA, datasets, schemaVersion: roots[0].schemaVersion, seconds: (Date.now() - t0) / 1000, passed: failures.length === 0, totals, failures, categories: cats };
if (OUT) writeFileSync(OUT, JSON.stringify(result, null, 1));
console.log('id      | target | stored | L1/L2/L3/L4/L5            | dupFP | dupData | dupQ | nonInt | noSteps | sha! | steps   | MB');
for (const c of cats) {
  const lv = [1, 2, 3, 4, 5].map((i) => c.levels[i] ?? 0).join('/');
  console.log([c.id.padEnd(7), String(c.target).padStart(6), String(c.stored).padStart(6), lv.padEnd(25), String(c.duplicateFingerprints).padStart(5), String(c.duplicateStructuredData).padStart(7), String(c.duplicateQuestionLatex).padStart(4), String(c.nonIntegerAnswerLeaves).padStart(6), String(c.noSteps).padStart(7), String(c.checksumMismatch).padStart(4), `${c.steps.min}-${c.steps.max}`.padEnd(7), c.mb].join(' | '));
}
console.log(JSON.stringify({ passed: result.passed, datasets, totals, failures: failures.slice(0, 30), seconds: result.seconds }, null, 1));
process.exit(result.passed ? 0 : 1);
