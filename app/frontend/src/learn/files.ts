import type { FileStamp, IndexDomain, LearnIndex } from './types.ts';

type Files = [string, FileStamp][];
type Subject = IndexDomain['subjects'][number];
// The published files of a domain with size and digest, as paths below data/learn/.
const referenceFile = (d: IndexDomain): Files => [[`${d.id}/reference.json`, d.reference]];
export const lessonFiles = (d: IndexDomain, s: Subject): Files =>
  s.topics.flatMap((t) => t.lessons.map((l): [string, FileStamp] => [`${d.id}/${l.id}.json`, l]));
export const domainFiles = (d: IndexDomain): Files => [
  ...referenceFile(d),
  ...d.subjects.flatMap((s) => lessonFiles(d, s)),
];
/** What belongs to no single domain: the names for the search and the concept graph (Release Z). */
export const commonFiles = (x: LearnIndex): Files => [
  ['names.json', x.names],
  ['graph.json', x.graph],
];
/** A subject needs the terms, formulas and concepts of its domain as well. */
export const subjectFiles = (d: IndexDomain, s: Subject): Files => [...referenceFile(d), ...lessonFiles(d, s)];
