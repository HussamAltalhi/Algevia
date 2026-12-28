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
  LearnIndex,
  Lesson,
  PubExample,
  PubLesson,
} from '../../src/learn/types.ts';

import { conceptTests, splitEvidence, type ExerciseTypes } from './exercise-types.ts';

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
  const uses = (pick: (l: Lesson) => string[] | undefined, id: string) =>
    c.lessons.filter((l) => pick(l)?.includes(id)).map((l) => l.id);
  const index: LearnIndex = {
    format: 'algevia-learn',
    schemaVersion: 1,
    contentVersion: c.meta.contentVersion,
    domains: c.domains.map((d) => {
      const reference: DomainReference = tidy({
        id: d.id,
        concepts: c.concepts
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
              return [{ id: l.id, title: l.title, level: l.level, minutes: l.minutes, version: l.version, ...stamp }];
            }),
            planned: t.lessons.filter((x) => x.status === 'planned').length,
          })),
        })),
      };
    }),
    paths: c.paths,
  };
  files.set('manifest.json', text(index));
  return files;
}
