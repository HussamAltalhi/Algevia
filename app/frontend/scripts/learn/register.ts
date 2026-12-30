// The curriculum register for readers: docs/CURRICULUM.md, written by build-learn.ts from the same source as the
// published lessons, so that it never falls behind.
import type { Bi, Content } from '../../src/learn/types.ts';

const both = (b: Bi) => `${b.en} · ${b.ar}`.replaceAll('|', '\\|');

/** The register as Markdown: domains with their subjects and lessons, then the learning paths. */
export function curriculumRegister(c: Content): string {
  const lessons = new Map(c.lessons.map((l) => [l.id, l]));
  const inDomain = <T extends { id: string }>(items: T[], domain: string) =>
    items.filter((x) => c.home?.[x.id] === domain).length;
  const placed = c.domains.map((d) => ({
    d,
    subjects: d.subjects.map((s) => ({
      s,
      rows: s.topics.flatMap((t) =>
        t.lessons.flatMap((p) => {
          const l = lessons.get(p.id);
          return l ? [{ ...l, tested: t.covers }] : [];
        }),
      ),
    })),
  }));
  const all = placed.flatMap((x) => x.subjects.flatMap((s) => s.rows));
  const sum = (rows: typeof all, of: (l: (typeof all)[number]) => number) => rows.reduce((n, l) => n + of(l), 0);
  const line = (cells: (string | number)[]) => `| ${cells.join(' | ')} |`;
  const table = (head: string[], rows: (string | number)[][]) => [
    line(head),
    line(head.map(() => '---')),
    ...rows.map(line),
  ];
  const out = [
    '# Curriculum register',
    '',
    '<!-- Written by app/frontend/scripts/build-learn.ts from data/source/learn/. Do not edit: change the source and run it again. -->',
    '',
    `Everything the Learning Center teaches (content ${c.meta.contentVersion}): the domains with their subjects and lessons, then the`,
    'learning paths. Written from the content source by `node scripts/build-learn.ts`; its `--check`, part of every test run, fails when this',
    'file is behind. Rules for the structure: [`EDUCATIONAL_CONTENT_SPEC.md`](EDUCATIONAL_CONTENT_SPEC.md). A lesson opens at `#/learn?l=<id>`,',
    'a path at `#/paths?p=<id>`.',
    '',
    ...table(
      ['Domain', 'Subjects', 'Lessons', 'Worked examples in lessons', 'Questions', 'Concepts', 'Terms', 'Formulas'],
      [
        ...placed.map(({ d, subjects }) => {
          const rows = subjects.flatMap((s) => s.rows);
          return [
            both(d.title),
            d.subjects.length,
            rows.length,
            sum(rows, (l) => l.examples.length),
            sum(rows, (l) => l.checks.length),
            inDomain(c.concepts, d.id),
            inDomain(c.glossary, d.id),
            inDomain(c.formulas, d.id),
          ];
        }),
        [
          '**All**',
          sum(all.slice(0, 1), () => c.domains.reduce((n, d) => n + d.subjects.length, 0)),
          all.length,
          sum(all, (l) => l.examples.length),
          sum(all, (l) => l.checks.length),
          c.concepts.length,
          c.glossary.length,
          c.formulas.length,
        ],
      ],
    ),
    '',
  ];
  for (const { d, subjects } of placed) {
    out.push(`## ${both(d.title)}`, '', d.summary.en, '');
    for (const { s, rows } of subjects)
      out.push(
        `### ${both(s.title)}`,
        '',
        ...table(
          ['Lesson', 'Identifier', 'Level', 'Minutes', 'Exercises or puzzle'],
          rows.map((l) => [both(l.title), `\`${l.id}\``, l.level, l.minutes, l.tested?.join(', ') || '—']),
        ),
        '',
      );
  }
  out.push(
    '## Learning paths',
    '',
    'A path only orders lessons; nothing is locked, and a lesson can belong to several paths. No path lists a lesson before its prerequisite.',
    '',
    ...table(
      ['Path', 'Identifier', 'Level', 'Lessons in order'],
      c.paths.map((p) => [
        both(p.title),
        `\`${p.id}\``,
        p.level,
        p.lessons.map((l) => lessons.get(l)!.title.en.replaceAll('|', '\\|')).join(' → '),
      ]),
    ),
    '',
  );
  return out.join('\n');
}
