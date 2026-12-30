#!/usr/bin/env node
// Tests the engineering skills against realistic development scenarios (D-81). Deterministic, changes nothing:
//   1. requests: the description of the responsible skill contains the words that make Claude Code choose it;
//   2. changes: affected-checks.mjs plans the required checks and names the responsible skill for a changed file;
//   3. seeded defects: the skill, facts and matrix checkers must reject a broken copy (a checker that accepts it is no
//      evidence). Copies live in the system's temporary folder and are removed.
// Usage (repository root): node .claude/skills/regression-gate/scripts/test-skills.mjs
import { execFile } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const DIR = '.claude/skills/regression-gate/scripts';
const { prompts, changes } = JSON.parse(readFileSync(join(DIR, 'skill-scenarios.json'), 'utf8'));
const failures = [];
let passed = 0;
const ok = (cond, what) => (cond ? passed++ : failures.push(what));
const node = (script, ...args) =>
  new Promise((done) => execFile(process.execPath, [join(DIR, script), ...args], { maxBuffer: 1 << 26 }, (e, out) => done({ code: e ? (e.code ?? 1) : 0, out: String(out) })));
const flat = (s) => s.replace(/\s+/g, ' ').toLowerCase();
const skill = (name) => readFileSync(`.claude/skills/${name}/SKILL.md`, 'utf8').replace(/\r\n/g, '\n');

for (const p of prompts) {
  const head = skill(p.skill).split('\n---\n')[0];
  for (const t of p.terms) ok(flat(head).includes(flat(t)), `request "${p.ask}": the description of ${p.skill} lacks "${t}"`);
  ok(/disable-model-invocation: true/.test(head) === !!p.ownerOnly, `${p.skill}: owner-only flag is not as expected`);
}

const planTests = changes.map(async (c) => {
  const { code, out } = await node('affected-checks.mjs', '--files', c.files.join(','));
  const planned = new Set([...out.matchAll(/^ {2}\[(\w+)\]/gm)].map((m) => m[1]));
  ok(code === 0, `change of ${c.what}: the plan failed`);
  for (const k of c.checks) ok(planned.has(k), `change of ${c.what}: check ${k} is not planned`);
  for (const k of c.not ?? []) ok(!planned.has(k), `change of ${c.what}: check ${k} is planned without need`);
  for (const s of c.skills) ok(out.includes(s), `change of ${c.what}: the notes do not name ${s}`);
});

const tmp = mkdtempSync(join(tmpdir(), 'algevia-skills-'));
const DEFECTS = [
  ['a missing section', 'algevia-ux', (s) => s.replace('## Failure conditions', '## Notes'), 'section "## Failure conditions" appears 0 times'],
  ['sections in another order', 'algevia-pdf', (s) => s.replace('## Inputs', '## X').replace('## Output', '## Inputs').replace('## X', '## Output'), 'not in the standard order'],
  ['an empty section', 'algevia-curriculum', (s) => s.replace(/## Output\n[\s\S]*?\n## /, '## Output\n\n## '), 'section "## Output" is empty'],
  ['no wrong example', 'algevia-sync', (s) => s.replaceAll('**Wrong:**', 'Also:'), 'needs a **Right** and a **Wrong**'],
  ['a file that does not exist', 'math-integrity', (s) => `${s}\nSee \`docs/NO_SUCH_FILE.md\`.\n`, 'referenced path does not exist: docs/NO_SUCH_FILE.md'],
  ['a command that does not exist', 'algevia-visualization', (s) => `${s}\n\`npx vitest run tests/unit/no-such.test.ts\`\n`, 'tests/unit/no-such.test.ts'],
  ['a skill that does not exist', 'algevia-learning', (s) => `${s}\nUse \`algevia-no-such-skill\`.\n`, 'names a skill that does not exist: algevia-no-such-skill'],
  ['a release Claude could start itself', 'pages-release', (s) => s.replace('disable-model-invocation: true\n', ''), 'must stay owner-only'],
];
const defectTests = DEFECTS.map(async ([what, name, change, expected], i) => {
  const dir = join(tmp, String(i));
  cpSync('.claude/skills', dir, { recursive: true });
  const before = skill(name);
  const broken = change(before);
  ok(broken !== before, `seeded defect "${what}" changed nothing`);
  writeFileSync(join(dir, name, 'SKILL.md'), broken);
  const { code, out } = await node('lint-skills.mjs', '--skills', dir);
  ok(code !== 0 && out.includes(expected), `lint-skills accepts ${what}`);
});

const FACTS = [
  ['an old mathematics total', 'It has 61,500 verified mathematics exercises.'],
  ['an old Computer Science total', 'and 16,000 Computer Science exercises'],
  ['a wrong number of puzzle types', 'all 9 types of puzzles; 9 puzzle types'],
  ['outdated wording', 'the six logic puzzles'],
  ['a test count', 'npx vitest run  # 992 unit/property tests'],
  ['an old number of lessons', 'The Learning Center has 87 bilingual lessons.'],
  ['an old number of lessons in Arabic', 'في مركز التعلم 87 درسًا.'],
  ['an old Arabic total', 'المجموعة المتحقق منها (61,500 تمرين متحقق منه)'],
  ['an old number of worked examples', 'with 1,001 worked examples'],
  ['a wrong number of laboratories', 'and 9 laboratories'],
];
const factTests = FACTS.map(async ([what, text], i) => {
  const f = join(tmp, `facts-${i}.md`);
  writeFileSync(f, text);
  const { code } = await node('project-facts.mjs', '--check', '--files', f);
  ok(code !== 0, `project-facts accepts ${what}`);
});

const matrix = readFileSync('docs/ALGEVIA_4_REQUIREMENTS.md', 'utf8').replace(/\r\n/g, '\n');
const row = /^\| B07 \|.*$/m.exec(matrix)[0];
const cells = row.split('|');
const withCell = (i, v, rest = {}) => matrix.replace(row, cells.map((c, k) => (k === i ? ` ${v} ` : (rest[k] ?? c))).join('|'));
const MATRIX = [
  ['a missing requirement', matrix.replace(`${row}\n`, '')],
  ['a requirement listed twice', matrix.replace(row, `${row}\n${row}`)],
  ['an unknown status', withCell(cells.length - 3, 'Almost done')],
  ['"Fully implemented" without evidence', withCell(cells.length - 3, 'Fully implemented', { [cells.length - 2]: ' ' })],
];
const matrixTests = MATRIX.map(async ([what, text], i) => {
  const f = join(tmp, `matrix-${i}.md`);
  writeFileSync(f, text);
  const { code } = await node('check-requirements.mjs', '--file', f);
  ok(code !== 0 && text !== matrix, `check-requirements accepts ${what}`);
});

try {
  await Promise.all([...planTests, ...defectTests, ...factTests, ...matrixTests]);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
for (const f of failures) console.log(`ERROR ${f}`);
console.log(failures.length ? `FAILED: ${failures.length} of ${passed + failures.length} assertions` : `PASSED: ${passed} assertions (${prompts.length} requests, ${changes.length} changes, ${DEFECTS.length + FACTS.length + MATRIX.length} seeded defects)`);
process.exit(failures.length ? 1 : 0);
