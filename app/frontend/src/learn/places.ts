// Where each published lesson belongs, read from the index alone (no loading, no React).
import type { IndexDomain, IndexTopic, LearnIndex, LessonEntry, Path } from './types.ts';

export interface Place {
  domain: IndexDomain;
  subject: IndexDomain['subjects'][number];
  topic: IndexTopic;
  entry: LessonEntry;
}
/** Every published lesson with its place, in curriculum order. */
export const allPlaces = (x: LearnIndex): Place[] =>
  x.domains.flatMap((domain) =>
    domain.subjects.flatMap((subject) =>
      subject.topics.flatMap((topic) => topic.lessons.map((entry) => ({ domain, subject, topic, entry }))),
    ),
  );
/** Paths under the domain of their last lesson, the goal; many of them start in another domain. */
export const pathsByDomain = (x: LearnIndex): { d: IndexDomain; paths: Path[] }[] =>
  x.domains
    .map((d) => ({
      d,
      paths: x.paths.filter((p) => findPlace(x, p.lessons[p.lessons.length - 1])?.domain.id === d.id),
    }))
    .filter((g) => g.paths.length);
export const findPlace = (x: LearnIndex, lesson: string) => allPlaces(x).find((p) => p.entry.id === lesson);
