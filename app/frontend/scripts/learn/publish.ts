// The published form of the educational content (types: src/learn/types.ts, second half).
import type {
  Bi,
  Block,
  Check,
  Checked,
  Content,
  DomainReference,
  Example,
  FileStamp,
  Graph,
  LearnIndex,
  Lesson,
  Name,
  Names,
  PubExample,
  PubLesson,
} from '../../src/learn/types.ts';

import { conceptTests, splitEvidence, type ExerciseTypes } from './exercise-types.ts';

/** For every lesson the lessons that teach what it requires, from the concept graph (positions in curriculum order). */
function lessonNeeds(c: Content, teacher: Map<string, Lesson>): Map<string, number[]> {
  const published = new Set(c.lessons.map((l) => l.id));
  const order = c.domains.flatMap((d) =>
    d.subjects.flatMap((s) =>
      s.topics.flatMap((t) =>
        t.lessons.flatMap((l) => (l.status === 'published' && published.has(l.id) ? [l.id] : [])),
      ),
    ),
  );
  const concepts = new Map(c.concepts.map((x) => [x.id, x]));
  return new Map(
    c.lessons.map((l) => {
      const before = l.teaches
        .flatMap((x) => concepts.get(x)?.requires ?? [])
        .flatMap((x) => teacher.get(x)?.id ?? [])
        .filter((id) => id !== l.id);
      return [l.id, [...new Set(before)].map((id) => order.indexOf(id)).sort((a, b) => a - b)];
    }),
  );
}

const checked = (c: Check): Checked => (c.by === 'review' ? 'review' : 'executed');
const example = (e: Example): PubExample => ({
  id: e.id,
  title: e.title,
  problem: e.problem,
  steps: e.steps,
  result: e.result,
  checked: checked(e.check),
});
const text = (x: unknown) => JSON.stringify(x) + '\n';
/** Program text reaches the page as it was written, without the line end YAML adds. */
const tidy = <T>(x: T): T =>
  JSON.parse(
    JSON.stringify(x, (k, v) =>
      (k === 'src' || k === 'out' || k === 'setup') && typeof v === 'string' ? v.trimEnd() : v,
    ),
  ) as T;

function lessonFile(l: Lesson, c: Content): PubLesson {
  const { examples, checks, references, ...rest } = l;
  return tidy({
    ...rest,
    examples: examples.map(example),
    checks: checks.map((k) => ({
      id: k.id,
      ask: k.ask as Block[],
      ...(k.options ? { options: k.options, correct: k.correct } : { form: k.form }),
      explain: k.explain as Bi,
      checked: checked(k.check),
    })),
    ...(references?.length ? { references: references.map((r) => c.references.find((x) => x.id === r)!) } : {}),
  });
}

/** The identifiers in published files. They are permanent: notes, bookmarks, cards and reading progress name them. */
export const identifiers = (texts: Iterable<string>): Set<string> =>
  new Set([...texts].flatMap((s) => [...s.matchAll(/"id":"([^"]+)"/g)].map((m) => m[1])));

/** Every published file (path → text). `sha256` gives the hexadecimal digest of a text. */
export function publish(c: Content, types: ExerciseTypes, sha256: (s: string) => string): Map<string, string> {
  const files = new Map<string, string>();
  const add = (path: string, value: unknown): FileStamp => {
    const s = text(value);
    files.set(path, s);
    return { h: sha256(s).slice(0, 20), b: Buffer.byteLength(s) };
  };
  const lessons = new Map(c.lessons.map((l) => [l.id, l]));
  const teacher = new Map(c.lessons.flatMap((l) => l.teaches.map((x) => [x, l] as const)));
  // concepts, terms and formulas belong to the domain whose file holds them; the loader keeps that in `home`
  const home = (id: string) => c.home?.[id];
  const needs = lessonNeeds(c, teacher);
  const name = (id: string, b: Bi, abbr?: string): Name => (abbr ? [id, b.en, b.ar, abbr] : [id, b.en, b.ar]);
  const names: Names = Object.fromEntries(
    c.domains.map((d) => [
      d.id,
      {
        concepts: c.concepts.filter((x) => home(x.id) === d.id).map((x) => name(x.id, x.name)),
        terms: c.glossary.filter((x) => home(x.id) === d.id).map((x) => name(x.id, x.term, x.abbr)),
        formulas: c.formulas.filter((x) => home(x.id) === d.id).map((x) => name(x.id, x.name)),
      },
    ]),
  );
  const conceptsOf = new Map(
    c.domains.map((d) => [
      d.id,
      c.concepts
        .filter((x) => home(x.id) === d.id)
        .map((x) => {
          const l = teacher.get(x.id);
          return {
            ...x,
            ...(x.evidence
              ? {
                  evidence: [...new Set(x.evidence.map((e) => splitEvidence(e).category))],
                  tests: conceptTests(x, types),
                }
              : {}),
            ...(l ? { lesson: l.id, recall: l.summary } : {}),
          };
        }),
    ]),
  );
  const graph: Graph = {
    concepts: [...conceptsOf.values()].flat().map((x): Graph['concepts'][number] => ({
      id: x.id,
      requires: x.requires,
      ...(x.lesson ? { lesson: x.lesson } : {}),
      ...(x.tests ? { tests: x.tests } : {}),
      ...(x.assumed ? { assumed: x.assumed } : {}),
    })),
  };
  const uses = (pick: (l: Lesson) => string[] | undefined, id: string) =>
    c.lessons.filter((l) => pick(l)?.includes(id)).map((l) => l.id);
  const index: LearnIndex = {
    format: 'algevia-learn',
    schemaVersion: 1,
    contentVersion: c.meta.contentVersion,
    domains: c.domains.map((d) => {
      const reference: DomainReference = tidy({
        id: d.id,
        concepts: conceptsOf.get(d.id)!,
        terms: c.glossary
          .filter((x) => home(x.id) === d.id)
          .map((x) => ({ ...x, variantOf: undefined, lessons: uses((l) => l.definitions, x.id) })),
        formulas: c.formulas
          .filter((x) => home(x.id) === d.id)
          .map((x) => ({ ...x, example: example(x.example), lessons: uses((l) => l.formulas, x.id) })),
        subjects: d.subjects.map(({ id, objectives, assessment }) => ({ id, objectives, assessment })),
      });
      return {
        id: d.id,
        title: d.title,
        summary: d.summary,
        reference: add(`${d.id}/reference.json`, reference),
        subjects: d.subjects.map((s) => ({
          id: s.id,
          title: s.title,
          topics: s.topics.map((t) => ({
            id: t.id,
            title: t.title,
            ...(t.covers?.length ? { covers: t.covers } : {}),
            lessons: t.lessons.flatMap((x) => {
              const l = x.status === 'published' ? lessons.get(x.id) : undefined;
              if (!l) return [];
              const stamp = add(`${d.id}/${l.id}.json`, lessonFile(l, c));
              const before = needs.get(l.id)!;
              return [
                {
                  id: l.id,
                  title: l.title,
                  level: l.level,
                  minutes: l.minutes,
                  version: l.version,
                  ...stamp,
                  ...(before.length ? { needs: before } : {}),
                },
              ];
            }),
            planned: t.lessons.filter((x) => x.status === 'planned').length,
          })),
        })),
      };
    }),
    paths: c.paths,
    names: add('names.json', names),
    graph: add('graph.json', graph),
  };
  files.set('manifest.json', text(index));
  return files;
}
