// Algevia 4.0 Release R (D-81): the educational content validator. A small valid course (tests/fixtures/learn) passes;
// each mutation breaks exactly one rule and must be reported, so no rule can pass vacuously.
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  biProblems,
  findCycle,
  lessonPrerequisites,
  loadContent,
  validateContent,
  type Content,
} from '../../scripts/learn/model.ts';
import { REPO_ROOT } from '../../scripts/evidence.ts';

const FIXTURE = fileURLToPath(new URL('../fixtures/learn', import.meta.url));
const base = loadContent(FIXTURE);
const broken = (change: (c: Content) => void): string[] => {
  const c = structuredClone(base.content);
  change(c);
  return validateContent(c).errors;
};
const det = (c: Content) => c.lessons.find((l) => l.id === 'les-det-2x2')!;
const notation = (c: Content) => c.lessons.find((l) => l.id === 'les-matrix-notation')!;

describe('educational content validator', () => {
  it('accepts the fixture course and counts it', () => {
    expect(base.errors).toEqual([]);
    const r = validateContent(base.content);
    expect(r.errors).toEqual([]);
    expect(r.counts).toMatchObject({ lessons: 2, plannedLessons: 1, examples: 4, knowledgeChecks: 2, reviewOnly: 0 });
    expect(r.uncovered).not.toContain('C01-A');
    expect(r.uncovered).toContain('sudoku');
  });

  it('the published source, when there is one, is valid', () => {
    const { content, errors } = loadContent(join(REPO_ROOT, 'data/source/learn'));
    expect([...errors, ...validateContent(content).errors]).toEqual([]);
  });

  it.each<[string, (c: Content) => void, RegExp]>([
    [
      'duplicate identifier',
      (c) => (det(c).examples[1].id = 'ex-matrix-entry'),
      /duplicate identifier ex-matrix-entry/,
    ],
    ['unknown related lesson', (c) => (det(c).related = ['les-nowhere']), /related lesson les-nowhere does not exist/],
    ['unknown concept', (c) => det(c).teaches.push('con-nowhere'), /concept con-nowhere does not exist/],
    ['unknown term', (c) => (det(c).definitions = ['trm-nowhere']), /term trm-nowhere does not exist/],
    ['unknown category', (c) => (det(c).practice = { categories: ['C99'] }), /C99 is not an exercise category/],
    ['unplaced lesson', (c) => c.domains[0].subjects[0].topics[0].lessons.pop(), /is not placed in any curriculum/],
    [
      'a board that cannot be read',
      (c) => det(c).examples[0].problem.push({ board: { rows: ['12', '1'] } }),
      /a board is not valid/,
    ],
    [
      'published lesson without a file',
      (c) => (c.domains[0].subjects[0].topics[1].lessons[1].status = 'published'),
      /published lesson les-det-3x3 has no file/,
    ],
    [
      'concept cycle',
      (c) => c.concepts.find((x) => x.id === 'con-matrix-entry')!.requires.push('con-det-2x2'),
      /prerequisite cycle con-matrix-entry → con-det-2x2 → con-matrix-entry/,
    ],
    [
      'lesson cycle without a concept cycle',
      (c) => {
        c.concepts.push({ id: 'con-late', name: { en: 'late', ar: 'لاحق' }, requires: ['con-det-2x2'] });
        notation(c).teaches.push('con-late');
      },
      /lessons: prerequisite cycle/,
    ],
    ['concept taught twice', (c) => det(c).teaches.push('con-matrix-entry'), /already taught by/],
    ['path before its prerequisite', (c) => c.paths[0].lessons.reverse(), /comes before its prerequisite/],
    [
      'two Arabic equivalents of one term',
      (c) => c.glossary.push({ ...c.glossary[0], id: 'trm-matrix-2', term: { en: 'Matrix', ar: 'مصفوف' } }),
      /explain it with variantOf/,
    ],
    ['invalid TeX', (c) => (det(c).theory[0].body[0].math = '\\frac{1}{'), /TeX/],
    [
      'invalid answer form',
      (c) => (notation(c).checks[0].form = { t: 'num', d: 4, c: ['1'] }),
      /answer form is not valid/,
    ],
    ['correct option out of range', (c) => (det(c).checks[0].correct = [5]), /correct option 5 does not exist/],
    [
      'claims tied to nothing',
      (c) => {
        delete det(c).examples[0].given;
        delete det(c).examples[0].answer;
      },
      /nothing ties them to the shown problem/,
    ],
    [
      'referenced data without a reference',
      (c) => (det(c).provenance = { text: 'original', data: 'referenced' }),
      /without a reference/,
    ],
    [
      'repeated sentence',
      (c) => {
        const p = { en: 'This sentence is long enough to be recognised as filler text.', ar: 'جملة طويلة مكررة.' };
        det(c).intro.push({ p });
        notation(c).intro.push({ p });
      },
      /repeats a sentence of/,
    ],
    ['invalid diagram', (c) => det(c).intro.push({ diagram: { kind: 'graph' }, alt: { en: 'g', ar: 'ر' } }), /diagram/],
  ])('reports: %s', (_, change, message) => {
    const errors = broken(change);
    expect(errors.join('\n')).toMatch(message);
  });

  it('checks both languages of every text', () => {
    expect(biProblems({ en: 'Take $x^2$ and 3 rows.', ar: 'خذ $x^2$ و3 صفوف.' })).toEqual([]);
    expect(biProblems({ en: '$\\text{if } x>0$', ar: '$\\text{إذا } x>0$' })).toEqual([]);
    expect(biProblems({ en: 'Take $x^2$.', ar: 'خذ $x^3$.' }).join()).toMatch(/different formulas/);
    expect(biProblems({ en: 'Use `SELECT`.', ar: 'استخدم الأمر.' }).join()).toMatch(/different code/);
    expect(biProblems({ en: 'It has 3 rows.', ar: 'لها 4 صفوف.' }).join()).toMatch(/different numbers/);
    expect(biProblems({ en: 'A square matrix here.', ar: 'A square matrix here.' }).join()).toMatch(/not Arabic/);
    expect(biProblems({ en: 'Bold <b>x</b>', ar: 'غامق <b>x</b>' }).join()).toMatch(/HTML/);
    expect(biProblems({ en: 'Cost $5', ar: 'التكلفة $5' }).join()).toMatch(/unbalanced/);
    expect(biProblems({ en: 'It has 3 rows.', ar: 'لها ٣ صفوف.' }).join()).toMatch(/Eastern Arabic digits/);
  });

  it('refuses numbers and signs that an Arabic line would draw from the right', () => {
    const problems = (ar: string) => biProblems({ en: ar.replace(/[\u0600-\u06FF]+/g, 'word'), ar }).join();
    for (const [ar, part] of [
      ['مصفوفة 2×3 هنا.', '2×3'],
      ['مصفوفة 2 × 3', '2 × 3'],
      ['بلغ 3 / 10 من الهدف', '3 / 10'],
      ['الصفان (1, 10) و(2, 5).', '(1, 10)'],
      ['الفترة [0, 5]', '[0, 5]'],
      ['من 1 إلى -7 فقط', '-7'],
      ['اكتب -> بين الرمزين', '->'],
      ['المشتقة f′ هي الميل', 'f′'],
      ['ويُكتب n! هنا', 'n!'],
      ['واصطلاحًا 0! = 1.', '0!'],
    ])
      expect(problems(ar), ar).toContain(`"${part}" is drawn the other way round`);
    for (const ar of [
      'مصفوفة $2 \\times 3$ من $-7$ إلى `-1`', // a formula and code run from the left by themselves
      'شبكة 9×9', // reads the same from both sides
      'السعر 3.5 و1,000 و3/4', // one number for the browser
      'في 2026-12-30', // isolated by the page (words, learn/names.tsx)
      'أهلًا بك في Algevia!',
      'النقطة A (4, 2, 5) وقيمة x = -3', // after a Latin word
      'المشتقة f′(x) والقائمة 5، 3، 1',
    ])
      expect(problems(ar), ar).toBe('');
  });

  it('derives lesson prerequisites from concepts', () => {
    expect(lessonPrerequisites(base.content).get('les-det-2x2')).toEqual(['les-matrix-notation']);
    expect(lessonPrerequisites(base.content).get('les-matrix-notation')).toEqual([]);
    expect(
      findCycle(
        new Map([
          ['a', ['b']],
          ['b', ['c']],
          ['c', []],
        ]),
      ),
    ).toBeNull();
    expect(
      findCycle(
        new Map([
          ['a', ['b']],
          ['b', ['c']],
          ['c', ['b']],
        ]),
      ),
    ).toEqual(['b', 'c', 'b']);
  });

  it('names every structural mistake of a lesson at once, without follow-up errors', () => {
    const dir = mkdtempSync(join(tmpdir(), 'algevia-learn-'));
    try {
      cpSync(FIXTURE, dir, { recursive: true });
      const file = join(dir, 'lessons/dom-math/les-det-2x2.yaml');
      const text = readFileSync(file, 'utf8');
      const swap = (s: string, a: string, b: string) => {
        expect(s).toContain(a);
        return s.replace(a, () => b);
      };
      let bad = swap(text, 'level: beginner', 'level: easy');
      bad = swap(bad, 'en: Compute the determinant from the four entries.', 'en: Compute rows, columns');
      bad = swap(bad, 'check: { by: claims, claims:', 'check: { by: claims, note: 1, claims:');
      bad = swap(bad, '      - math: \\det A = ad - bc\n', '      - math: \\det A = ad - bc\n        colour: red\n');
      writeFileSync(file, bad);
      const loaded = loadContent(dir);
      const errors = [...loaded.errors, ...validateContent(loaded.content).errors];
      const own = errors.filter((e) => e.startsWith('lessons/dom-math/les-det-2x2.yaml'));
      expect(own).toHaveLength(4);
      expect(own.join('\n')).toMatch(/\/level must be one of beginner, intermediate, advanced/);
      expect(own.join('\n')).toMatch(/\/objectives\/0 has the unknown key "columns" \(a text with a comma/);
      expect(own.join('\n')).toMatch(/\/examples\/0\/check has the unknown key "note"/);
      expect(own.join('\n')).toMatch(/\/theory\/0\/body\/0 has the unknown key "colour"/);
      expect(errors.join('\n')).not.toMatch(/les-det-2x2 has no file/);

      writeFileSync(
        file,
        swap(text, 'en: Compute the determinant from the four entries.', 'en: Compute: the determinant'),
      );
      const yaml = loadContent(dir);
      expect(yaml.errors.join('\n')).toMatch(/les-det-2x2\.yaml: YAML .*quote a text/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('files are named after a domain', () => {
    const dir = mkdtempSync(join(tmpdir(), 'algevia-learn-'));
    try {
      cpSync(FIXTURE, dir, { recursive: true });
      renameSync(join(dir, 'glossary/dom-math.yaml'), join(dir, 'glossary/math.yaml'));
      expect(loadContent(dir).errors).toEqual([expect.stringMatching(/glossary\/math\.yaml: math is not a domain id/)]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('one kind of a domain may be split into part files, and an identifier stays unique across them', () => {
    const dir = mkdtempSync(join(tmpdir(), 'algevia-learn-'));
    try {
      cpSync(FIXTURE, dir, { recursive: true });
      const whole = readFileSync(join(dir, 'glossary/dom-math.yaml'), 'utf8');
      const cut = whole.lastIndexOf('\n- id: ') + 1;
      expect(cut).toBeGreaterThan(0);
      writeFileSync(join(dir, 'glossary/dom-math.yaml'), whole.slice(0, cut));
      writeFileSync(join(dir, 'glossary/dom-math.extra.yaml'), whole.slice(cut));
      const split = loadContent(dir);
      expect(split.errors).toEqual([]);
      const { errors, counts } = validateContent(split.content);
      expect(errors).toEqual([]);
      expect(counts).toEqual(validateContent(base.content).counts);
      writeFileSync(join(dir, 'glossary/dom-math.extra.yaml'), whole);
      expect(validateContent(loadContent(dir).content).errors.join('\n')).toMatch(/duplicate identifier trm-/);
      renameSync(join(dir, 'glossary/dom-math.extra.yaml'), join(dir, 'glossary/dom-none.extra.yaml'));
      expect(loadContent(dir).errors).toEqual([expect.stringMatching(/dom-none is not a domain id/)]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('reports files that break the schema, are misnamed or unexpected', () => {
    const dir = mkdtempSync(join(tmpdir(), 'algevia-learn-'));
    try {
      cpSync(FIXTURE, dir, { recursive: true });
      writeFileSync(join(dir, 'notes.txt'), 'x');
      writeFileSync(join(dir, 'paths.yaml'), '- id: pth-x\n  extra: 1\n');
      cpSync(join(dir, 'lessons/dom-math/les-det-2x2.yaml'), join(dir, 'lessons/dom-math/les-other.yaml'));
      const errors = loadContent(dir).errors.join('\n');
      expect(errors).toMatch(/notes\.txt: unexpected file/);
      expect(errors).toMatch(/paths\.yaml: .*\[schema\]/);
      expect(errors).toMatch(/les-other\.yaml: the file must be named after its id les-det-2x2/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

// Brief §10 (content migration): notes, bookmarks, cards and reading progress name a term, a lesson or a concept by its
// identifier, so an identifier that was published once stays, and personal records never need a migration (D-90)
describe('publishing', () => {
  it('refuses to drop an identifier that was published before, and then writes nothing', () => {
    const dir = mkdtempSync(join(tmpdir(), 'algevia-publish-'));
    const [source, out] = [join(dir, 'source'), join(dir, 'out')];
    const build = (...more: string[]) =>
      spawnSync(process.execPath, ['scripts/build-learn.ts', '--source', source, '--out', out, ...more], {
        cwd: join(REPO_ROOT, 'app/frontend'),
        encoding: 'utf8',
      });
    const files = () =>
      readdirSync(out, { recursive: true, withFileTypes: true })
        .filter((e) => e.isFile())
        .map((e) => readFileSync(join(e.parentPath, e.name), 'utf8'))
        .join('\n');
    try {
      cpSync(FIXTURE, source, { recursive: true });
      const first = build();
      expect(first.stderr + first.stdout).toContain('Published');
      expect(first.status).toBe(0);
      const before = files();
      const glossary = join(source, 'glossary', readdirSync(join(source, 'glossary'))[0]!);
      writeFileSync(glossary, readFileSync(glossary, 'utf8') + EXTRA_TERM);
      expect(build().status).toBe(0);
      expect(files()).not.toBe(before);
      writeFileSync(glossary, readFileSync(glossary, 'utf8').replace(EXTRA_TERM, ''));
      const now = files();
      const refused = build();
      expect(refused.status).toBe(1);
      expect(refused.stderr).toContain('published before and missing now, so nothing was written: trm-extra');
      expect(files()).toBe(now);
      expect(build('--drop', 'trm-extra').status).toBe(0); // for one that never left this computer
      expect(files()).toBe(before);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
const EXTRA_TERM = `- id: trm-extra
  term: { en: row vector, ar: متجه صف }
  definition:
    en: A matrix with a single row.
    ar: مصفوفة لها صف واحد.
  domains: [dom-math]
`;
