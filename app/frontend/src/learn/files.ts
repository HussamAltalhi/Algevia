import type { FileStamp, IndexDomain } from './types.ts';

/** The published files of a domain with size and digest, as paths below data/learn/. */
export const domainFiles = (d: IndexDomain): [string, FileStamp][] => [
  [`${d.id}/reference.json`, d.reference],
  ...d.subjects.flatMap((s) =>
    s.topics.flatMap((t) => t.lessons.map((l): [string, FileStamp] => [`${d.id}/${l.id}.json`, l])),
  ),
];
