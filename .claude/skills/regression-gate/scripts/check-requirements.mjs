#!/usr/bin/env node
// Checks docs/ALGEVIA_4_REQUIREMENTS.md, the matrix of the 99 requirements of Algevia 4.0 (D-81). Read-only.
// Usage (repository root): node .claude/skills/regression-gate/scripts/check-requirements.mjs [--file <md>] [--final]
//   every id A01–A12, B01–B15, C01–C18, D01–D10, E01–E12, F01–F10, G01–G10, H01–H12 exactly once and in order; no empty
//   scope, criteria, skill, test or release cell; an allowed status; evidence for every finished row; skills that exist.
//   --final  no interim status may remain (Release AA)
import { existsSync, readFileSync } from 'node:fs';

const args = process.argv.slice(2);
const FILE = args.includes('--file') ? args[args.indexOf('--file') + 1] : 'docs/ALGEVIA_4_REQUIREMENTS.md';
const COUNTS = { A: 12, B: 15, C: 18, D: 10, E: 12, F: 10, G: 10, H: 12 };
const EXPECTED = Object.entries(COUNTS).flatMap(([g, n]) => Array.from({ length: n }, (_, i) => g + String(i + 1).padStart(2, '0')));
const INTERIM = ['Open', 'In progress'];
const FINAL = ['Fully implemented', 'Partially implemented', 'Not implemented', 'Implemented differently', 'Explicitly deferred by owner', 'Not applicable'];
const RELEASES = ['R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z', 'AA'];
const SKILL = { math: 'math-integrity', offline: 'offline-architecture', curriculum: 'algevia-curriculum', lesson: 'algevia-lesson-authoring', verify: 'algevia-content-verification', puzzle: 'algevia-puzzle-integrity', viz: 'algevia-visualization', learning: 'algevia-learning', ux: 'algevia-ux', pdf: 'algevia-pdf', sync: 'algevia-sync', d1: 'algevia-d1', cloud: 'algevia-cloud' };

const errors = [];
const ids = [];
const tally = {};
for (const line of readFileSync(FILE, 'utf8').split(/\r?\n/)) {
  if (!/^\| [A-H]\d\d \|/.test(line)) continue;
  const c = line.split('|').slice(1, -1).map((x) => x.trim());
  const id = c[0];
  ids.push(id);
  if (c.length !== 11) {
    errors.push(`${id}: ${c.length} cells instead of 11 (a "|" inside a cell?)`);
    continue;
  }
  const [, name, existing, scope, depends, criteria, skills, tests, release, status, evidence] = c;
  for (const [k, v] of Object.entries({ name, existing, scope, depends, criteria, skills, tests })) if (!v) errors.push(`${id}: empty cell "${k}"`);
  for (const s of skills.split(',').map((x) => x.trim())) {
    const full = SKILL[s];
    if (!full) errors.push(`${id}: unknown skill "${s}"`);
    else if (!existsSync(`.claude/skills/${full}/SKILL.md`)) errors.push(`${id}: skill ${full} does not exist`);
  }
  if (!RELEASES.includes(release)) errors.push(`${id}: unknown release "${release}"`);
  if (!INTERIM.includes(status) && !FINAL.includes(status)) errors.push(`${id}: status "${status}" is not allowed`);
  if (FINAL.includes(status) && !evidence) errors.push(`${id}: "${status}" without evidence`);
  if (args.includes('--final') && INTERIM.includes(status)) errors.push(`${id}: still "${status}"`);
  tally[status] = (tally[status] ?? 0) + 1;
}
for (const id of EXPECTED) {
  const n = ids.filter((x) => x === id).length;
  if (n !== 1) errors.push(`${id}: ${n} rows instead of 1`);
}
for (const id of ids) if (!EXPECTED.includes(id)) errors.push(`${id}: not one of the ${EXPECTED.length} requirements`);
if (!errors.length && ids.join() !== EXPECTED.join()) errors.push('the rows are not in order');
for (const e of errors) console.log(`ERROR ${e}`);
console.log(`${Object.entries(tally).map(([k, v]) => `${k}: ${v}`).join(' · ')}`);
console.log(errors.length ? `FAILED: ${errors.length} error(s)` : `PASSED: ${ids.length} requirements`);
process.exit(errors.length ? 1 : 0);
