// Algevia 4.0 Release Z (G04): what is begun and not finished, from the lesson records alone. Reading is progress, never
// evidence of mastery (docs/ASSESSMENT.md §23).
import { allPlaces, findPlace, type Place } from './places.ts';
import type { LessonRecords } from './records.ts';
import type { LearnIndex, Path } from './types.ts';

/** Lessons opened and not marked as finished, the latest first. */
export const openLessons = (x: LearnIndex, r: LessonRecords): Place[] =>
  allPlaces(x)
    .filter((p) => r.has(p.entry.id) && !r.get(p.entry.id)!.finishedAt)
    .sort((a, b) => r.get(b.entry.id)!.lastAt - r.get(a.entry.id)!.lastAt);

/** The path a lesson was last read in, as long as the lesson still belongs to it. */
export const pathRead = (x: LearnIndex, r: LessonRecords, lesson: string): string | undefined => {
  const id = r.get(lesson)?.path?.id;
  return x.paths.some((p) => p.id === id && p.lessons.includes(lesson)) ? id : undefined;
};

export interface OpenPath {
  path: Path;
  /** lessons of it that are finished */
  done: number;
  /** the first one that is not */
  next: Place;
}
/** Learning paths a lesson was read in, with lessons left to read, the latest first. */
export function openPaths(x: LearnIndex, r: LessonRecords): OpenPath[] {
  const last = (p: Path) =>
    Math.max(0, ...p.lessons.flatMap((l) => (r.get(l)?.path?.id === p.id ? [r.get(l)!.path!.at] : [])));
  return x.paths
    .map((path) => ({ path, at: last(path), left: path.lessons.filter((l) => !r.get(l)?.finishedAt) }))
    .filter((p) => p.at > 0)
    .sort((a, b) => b.at - a.at)
    .flatMap(({ path, left }) => {
      const next = left.length ? findPlace(x, left[0]!) : undefined;
      return next ? [{ path, done: path.lessons.length - left.length, next }] : [];
    });
}
