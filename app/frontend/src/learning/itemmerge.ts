// Algevia 4.0 Release Z (D-89): a record of learning progress that two devices changed without knowing of each other. Lessons
// can be read, questions answered and cards reviewed offline on both, so neither record replaces the other: the two are
// joined (docs/cloud/OFFLINE_SYNC.md §19). Joining is commutative and idempotent, so every device ends with the same
// record whatever arrives first. Used by the cloud layer only.
import { canonical } from '../cloud/protocol.ts';
import {
  CARD_KIND,
  LESSON_KIND,
  MAX_AGAIN,
  readCardReviews,
  readLessonRecord,
  type CheckRecord,
  type LessonRecord,
} from '../learn/records.ts';
import { DIAGNOSTIC_KIND, readRun, type DiagnosticRun } from './placement.ts';
import { readRevision, REVISION_KIND, type RevisionPart, type RevisionRun } from './revision.ts';
import type { PersonalItem } from './store.ts';

/** One entry per name, the first in the given order. */
const distinct = <T>(list: readonly T[], name: (x: T) => string): T[] => [
  ...new Map([...list].reverse().map((x) => [name(x), x])).values(),
];
const later = <T extends { at: number }>(a: T | undefined, b: T | undefined): T | undefined =>
  !a || !b ? (a ?? b) : a.at !== b.at ? (a.at > b.at ? a : b) : canonical(a) > canonical(b) ? a : b;
const keysOf = (...o: object[]) => [...new Set(o.flatMap(Object.keys))].sort();
const first = (...x: (number | undefined)[]) => {
  const known = x.filter((v) => v !== undefined);
  return known.length ? Math.min(...known) : undefined;
};

/** All answers of both, oldest first: the first one stays the first. Which later ones count is decided when they are read. */
function joinCheck(a: CheckRecord | undefined, b: CheckRecord | undefined): CheckRecord {
  const all = distinct(
    [a, b].flatMap((c) => (c ? [{ ok: c.ok, at: c.at }, ...(c.again ?? [])] : [])),
    (x) => `${x.at}|${x.ok}`,
  ).sort((x, y) => x.at - y.at || Number(x.ok) - Number(y.ok));
  const again = all.slice(1).slice(-MAX_AGAIN);
  return {
    ...all[0]!,
    // tries of two devices cannot be told apart, so this is the number that is certain
    tries: Math.max(a?.tries ?? 0, b?.tries ?? 0, all.length),
    ...(again.length ? { again } : {}),
  };
}

export function joinLesson(a: LessonRecord, b: LessonRecord): LessonRecord {
  // "finished" can be set and taken back: the later change decides
  const mark = later(
    ...([a, b].map((r) => ({
      at: r.markedAt ?? r.finishedAt ?? 0,
      done: r.finishedAt ?? 0,
      version: r.version ?? 0,
    })) as [{ at: number; done: number; version: number }, { at: number; done: number; version: number }]),
  )!;
  const place = later(a.place, b.place);
  const path = later(a.path, b.path);
  return {
    openedAt: Math.min(a.openedAt, b.openedAt),
    lastAt: Math.max(a.lastAt, b.lastAt),
    ...(mark.done ? { finishedAt: mark.done, version: mark.version } : {}),
    ...(a.markedAt !== undefined || b.markedAt !== undefined ? { markedAt: mark.at } : {}),
    ...(place ? { place } : {}),
    ...(path ? { path } : {}),
    checks: Object.fromEntries(keysOf(a.checks, b.checks).map((k) => [k, joinCheck(a.checks[k], b.checks[k])])),
  };
}

const joinDiagnostic = (a: DiagnosticRun, b: DiagnosticRun): DiagnosticRun => ({
  path: a.path > b.path ? a.path : b.path,
  at: Math.min(a.at, b.at),
  // the first answer to a question stands
  answers: distinct(
    [...a.answers, ...b.answers].sort(
      (x, y) => (x.at ?? 0) - (y.at ?? 0) || (canonical(x) < canonical(y) ? -1 : canonical(x) > canonical(y) ? 1 : 0),
    ),
    (x) => `${x.lesson}|${x.check}`,
  ).sort((x, y) => (`${x.lesson}|${x.check}` < `${y.lesson}|${y.check}` ? -1 : 1)),
});

function joinRevision(a: RevisionRun, b: RevisionRun): RevisionRun {
  const [x, y] = canonical([a.at, a.minutes, a.plan]) >= canonical([b.at, b.minutes, b.plan]) ? [a, b] : [b, a];
  const text = (p: string | undefined, q: string | undefined) => (!p || !q ? (p ?? q) : p > q ? p : q);
  const mistakes = text(a.sessions.mistakes, b.sessions.mistakes);
  const practice = text(a.sessions.practice, b.sessions.practice);
  const endedAt = first(a.endedAt, b.endedAt);
  return {
    at: x.at,
    minutes: x.minutes,
    plan: x.plan,
    done: Object.fromEntries(
      keysOf(a.done, b.done).map((k) => [k, first(a.done[k as RevisionPart], b.done[k as RevisionPart])]),
    ),
    sessions: { ...(mistakes ? { mistakes } : {}), ...(practice ? { practice } : {}) },
    answers: distinct([...x.answers, ...y.answers], (q) => `${q.at}|${q.lesson}|${q.check}|${q.ok}`).sort(
      (p, q) => p.at - q.at || (canonical(p) < canonical(q) ? -1 : 1),
    ),
    cards: {
      again: Math.max(a.cards.again, b.cards.again),
      hard: Math.max(a.cards.hard, b.cards.hard),
      good: Math.max(a.cards.good, b.cards.good),
    },
    ...(endedAt === undefined ? {} : { endedAt }),
  };
}

/** Joins two readable records of a kind (undefined: this kind is not joined). */
function join(kind: string, a: unknown, b: unknown): unknown {
  const both = <T>(read: (x: unknown) => T | null, f: (p: T, q: T) => T): T | null => {
    const [p, q] = [read(a), read(b)];
    return p && q ? f(p, q) : (p ?? q);
  };
  switch (kind) {
    case LESSON_KIND:
      return both(readLessonRecord, joinLesson);
    case CARD_KIND: {
      const reviews = distinct([...readCardReviews(a), ...readCardReviews(b)], (r) => `${r.at}|${r.g}`);
      return { reviews: reviews.sort((x, y) => x.at - y.at || (x.g < y.g ? -1 : 1)) };
    }
    case DIAGNOSTIC_KIND:
      return both(readRun, joinDiagnostic);
    case REVISION_KIND:
      return both(readRevision, joinRevision);
    default:
      return undefined;
  }
}

/** The item to store when `remote` arrives. It is newer than the account's when it holds something the account lacks;
 *  then the next comparison sends it. Kinds that are not joined (bookmarks): the later change decides. */
export function joinItem(local: PersonalItem | undefined, remote: PersonalItem): PersonalItem {
  if (!local || local.kind !== remote.kind) return remote;
  const data = join(remote.kind, local.data, remote.data);
  if (data === undefined) {
    if (local.updatedAt === remote.updatedAt) return canonical(local.data) > canonical(remote.data) ? local : remote;
    return local.updatedAt > remote.updatedAt ? local : remote;
  }
  const known = canonical(data) === canonical(join(remote.kind, remote.data, remote.data));
  return { ...remote, data, updatedAt: known ? remote.updatedAt : Math.max(local.updatedAt, remote.updatedAt) + 1 };
}
