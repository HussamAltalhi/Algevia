// Related topics (Algevia 4.0 Release Z, G10). Nothing here is written by hand: what a lesson builds on follows from the
// concepts its concepts require (`needs`, scripts/learn/publish.ts), what it leads to is the same relation read backwards,
// and "see also" is the list the validated lesson names. So every link leads to a published lesson.
import type { LearnIndex } from './types.ts';
import { allPlaces, type Place } from './places.ts';

export interface Related {
  /** lessons that these ones need */
  before: Place[];
  /** lessons that need these ones */
  after: Place[];
  /** other lessons named by them */
  see: Place[];
  /** exercise categories of all those lessons, without the ones of the lessons themselves */
  exercises: string[];
}
const isCategory = (c: string) => /^C(?:S)?\d/.test(c);

/** What is around the given lessons: near ones first (same subject, same domain), then in the order of the curriculum. */
export function relatedTo(x: LearnIndex, lessons: readonly string[], see: readonly string[] = []): Related {
  const all = allPlaces(x);
  const own = new Set(lessons);
  const mine = all.filter((p) => own.has(p.entry.id));
  const far = (p: Place) =>
    mine.some((m) => m.subject === p.subject) ? 0 : mine.some((m) => m.domain === p.domain) ? 1 : 2;
  const order = (list: Place[]) =>
    [...new Set(list)]
      .filter((p) => !own.has(p.entry.id))
      .sort((a, b) => far(a) - far(b) || all.indexOf(a) - all.indexOf(b));
  const before = order(mine.flatMap((p) => (p.entry.needs ?? []).flatMap((i) => all[i] ?? [])));
  const after = order(all.filter((p) => p.entry.needs?.some((i) => own.has(all[i]?.entry.id ?? ''))));
  const other = order(all.filter((p) => see.includes(p.entry.id) && !before.includes(p) && !after.includes(p)));
  const covered = new Set(mine.flatMap((p) => p.topic.covers ?? []));
  return {
    before,
    after,
    see: other,
    exercises: [
      ...new Set([...before, ...after, ...other].flatMap((p) => (p.topic.covers ?? []).filter(isCategory))),
    ].filter((c) => !covered.has(c)),
  };
}
/** The lessons that explain an exercise category or a puzzle type. */
export const lessonsFor = (x: LearnIndex, covers: string): string[] =>
  allPlaces(x)
    .filter((p) => p.topic.covers?.includes(covers))
    .map((p) => p.entry.id);
