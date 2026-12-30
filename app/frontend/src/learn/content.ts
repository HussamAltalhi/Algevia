// Algevia 4.0 Release T (D-83): loads the published educational content (public/data/learn/). Only the index belongs to
// the offline shell. A lesson, or the terms and formulas of a domain, is fetched when it is opened, checked against the
// digest in the index and kept in the browser's cache, so what was read once can be read again offline. A whole domain
// is stored when the learner asks for it. Nothing here is personal data and nothing is sent anywhere.
import { useEffect, useState } from 'react';
import { cacheBytes, StorageFullError, type PackState, type Step } from '../data/packs.ts';
import { commonFiles, domainFiles, lessonFiles, subjectFiles } from './files.ts';
import { allPlaces, findPlace, type Place } from './places.ts';
import type { DomainReference, FileStamp, Graph, IndexDomain, LearnIndex, Names, PubLesson } from './types.ts';

type Subject = IndexDomain['subjects'][number];

const BASE = import.meta.env.BASE_URL;
export const LEARN_CACHE = 'algevia-learn-v1';
const url = (path: string) => new URL(`${BASE}data/learn/${path}`, location.href).href;
const versioned = (path: string, h: string) => `${url(path)}?v=${h}`;

const memo = new Map<string, Promise<unknown>>();
function once<T>(key: string, load: () => Promise<T>): Promise<T> {
  if (!memo.has(key))
    memo.set(
      key,
      load().catch((e: unknown) => {
        memo.delete(key); // a failed load can be tried again
        throw e;
      }),
    );
  return memo.get(key) as Promise<T>;
}

async function fetchIndex(): Promise<LearnIndex> {
  const r = await fetch(url('manifest.json'), { cache: 'no-cache' });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const x = (await r.json()) as LearnIndex;
  if (x.format !== 'algevia-learn' || x.schemaVersion !== 1) throw new Error('unknown content format');
  return x;
}
export const loadIndex = (): Promise<LearnIndex> => once('index', fetchIndex);
/** Content was published while the app was open: its files do not match the index in memory any more. */
async function newerIndex(): Promise<LearnIndex | null> {
  const x = await fetchIndex().catch(() => null);
  if (x) memo.set('index', Promise.resolve(x));
  return x;
}

async function digest(buf: ArrayBuffer): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', buf));
  return Array.from(d, (b) => b.toString(16).padStart(2, '0')).join('');
}
const openCache = async (): Promise<Cache | null> => {
  try {
    return typeof caches === 'undefined' ? null : await caches.open(LEARN_CACHE);
  } catch {
    return null; // private window: read from the network only
  }
};
const read = <T>(buf: ArrayBuffer) => JSON.parse(new TextDecoder().decode(buf)) as T;

export class OfflineError extends Error {
  override name = 'OfflineError';
}
/** The published file, from the cache or the network; stored after its digest was checked. Null: what the network gave is
 *  not this edition. */
async function fetchFile(path: string, f: FileStamp, signal?: AbortSignal): Promise<ArrayBuffer | null> {
  const cache = await openCache();
  const key = versioned(path, f.h);
  const hit = await cache?.match(key);
  if (hit) return hit.arrayBuffer();
  let buf: ArrayBuffer;
  try {
    const r = await fetch(key, { signal });
    if (!r.ok) return null;
    buf = await r.arrayBuffer();
  } catch {
    throw new OfflineError(path);
  }
  const got = await digest(buf);
  if (!got.startsWith(f.h)) {
    // without a connection the service worker answers with the edition that is stored
    const old = await olderCopy(path);
    if (old && (await digest(old)) === got) throw new OfflineError(path);
    return null;
  }
  try {
    await cache?.put(key, new Response(buf.slice(0), { headers: { 'content-type': 'application/json' } }));
    for (const k of (await cache?.keys()) ?? [])
      if (k.url !== key && k.url.split('?')[0] === url(path)) await cache!.delete(k);
  } catch {
    /* storage full: the lesson is still shown */
  }
  return buf;
}
/** An earlier edition kept on this device, for reading offline after an update. */
async function olderCopy(path: string): Promise<ArrayBuffer | null> {
  const hit = await (await openCache())?.match(url(path), { ignoreSearch: true });
  return hit ? hit.arrayBuffer() : null;
}

/** The file as it is published now, also when that happened after the index was read. */
async function fetchLatest(path: string, f: FileStamp): Promise<ArrayBuffer | null> {
  const buf = await fetchFile(path, f);
  if (buf) return buf;
  const x = await newerIndex();
  const now = x && [...commonFiles(x), ...x.domains.flatMap(domainFiles)].find(([p]) => p === path)?.[1];
  return now && now.h !== f.h ? fetchFile(path, now) : null;
}
async function load<T>(path: string, f: FileStamp): Promise<T & { older?: boolean }> {
  let error: unknown = new Error(`${path} does not match the index`);
  const buf = await fetchLatest(path, f).catch((e: unknown) => {
    error = e;
    return null;
  });
  if (buf) return read<T & { older?: boolean }>(buf);
  const old = await olderCopy(path);
  if (old) return { ...read<T>(old), older: true };
  throw error;
}

export { allPlaces, findPlace, type Place };

/** The references of a domain and of the domains whose terms or formulas these lessons use. The others, some 600 KB, are
 *  not fetched for them: their concepts are known by name. */
async function referencesFor(domain: string | undefined, lessons: readonly PubLesson[]): Promise<DomainReference[]> {
  const names = await loadNames().catch(() => null);
  const used = new Set(lessons.flatMap((l) => [...(l.definitions ?? []), ...(l.formulas ?? [])]));
  const holds = Object.entries(names ?? {}).map(([d, n]) => ({
    d,
    ids: [...n.terms, ...n.formulas].flatMap(([id]) => (used.has(id) ? [id] : [])),
  }));
  // names of an earlier edition may not know what a lesson uses now: then every domain is asked
  const known = new Set(holds.flatMap((h) => h.ids));
  const only = names && [...used].every((id) => known.has(id));
  const wanted = holds.flatMap((h) => (h.d === domain || h.ids.length ? h.d : []));
  return (await loadReferences(only ? new Set(wanted) : undefined)).all;
}
/** A lesson with the references it needs. */
export async function loadLessonPage(
  id: string,
): Promise<{ l: PubLesson & { older?: boolean }; refs: DomainReference[] }> {
  const place = findPlace(await loadIndex(), id);
  const early = place && loadReference(place.domain).catch(() => null);
  const [l] = await Promise.all([loadLesson(id), loadNames().catch(() => null), early]);
  return { l, refs: await referencesFor(place?.domain.id, [l]) };
}
/** The study guide of a subject: all its lessons, with the terms and formulas they use. */
export async function loadGuide(d: IndexDomain, s: Subject) {
  const ids = s.topics.flatMap((t) => t.lessons.map((l) => l.id));
  const [own, ...lessons] = await Promise.all([loadReference(d), ...ids.map(loadLesson)]);
  return { own, lessons, refs: await referencesFor(d.id, lessons) };
}
export const loadLesson = (id: string): Promise<PubLesson & { older?: boolean }> =>
  loadIndex().then((x) => {
    const p = findPlace(x, id);
    if (!p) throw new Error(`unknown lesson ${id}`);
    return once(`${id}@${p.entry.h}`, () => load<PubLesson>(`${p.domain.id}/${id}.json`, p.entry));
  });
/** Several lessons; one that cannot be read now is null. Fails only when none can be read. */
export async function loadLessons(ids: readonly string[]): Promise<(PubLesson | null)[]> {
  let error: unknown;
  const got = await Promise.all(
    ids.map((id) =>
      loadLesson(id).catch((e: unknown) => {
        error = e;
        return null;
      }),
    ),
  );
  if (ids.length && got.every((l) => !l)) throw error;
  return got;
}
export const loadReference = (d: IndexDomain): Promise<DomainReference & { older?: boolean }> =>
  once(`${d.id}@${d.reference.h}`, () => load<DomainReference>(`${d.id}/reference.json`, d.reference));
/** What the search finds besides the index. Kept on the device once it was loaded, and with every stored domain. */
export const loadNames = (): Promise<Names> =>
  loadIndex().then((x) =>
    once(`names@${x.names.h}`, async () => {
      const names: Record<string, unknown> = await load<Names>('names.json', x.names);
      delete names.older; // every other key names a domain
      return names as Names;
    }),
  );
export const loadGraph = (): Promise<Graph> =>
  loadIndex().then((x) => once(`graph@${x.graph.h}`, () => load<Graph>('graph.json', x.graph)));
/** The references of all domains, and the ids of those that cannot be read now. Of these the concepts are known by their
 *  names and prerequisites as far as names.json and graph.json are on the device: Home computes with the same graph, so
 *  no page shows other numbers, or a goal that is reached only because half of its path is missing. With `only`, the
 *  other domains are given in this short form without being asked for. */
export async function loadReferences(
  only?: ReadonlySet<string>,
): Promise<{ all: DomainReference[]; missing: string[] }> {
  const { domains } = await loadIndex();
  const wanted = (d: IndexDomain) => !only || only.has(d.id);
  const got = await Promise.all(domains.map((d) => (wanted(d) ? loadReference(d).catch(() => null) : null)));
  const missing = domains.filter((d, i) => wanted(d) && !got[i]).map((d) => d.id);
  const [names, graph] = got.every(Boolean)
    ? [null, null]
    : await Promise.all([loadNames().catch(() => null), loadGraph().catch(() => null)]);
  // stored before Release Z, without these two files: what is here are the references themselves
  if (only && !(names && graph)) return loadReferences();
  const known = new Map(graph?.concepts.map((c) => [c.id, c]));
  const outline = (id: string): DomainReference[] => {
    const concepts = (names?.[id]?.concepts ?? []).flatMap(([c, en, ar]) => {
      const g = known.get(c);
      return g ? [{ ...g, name: { en, ar } }] : [];
    });
    return concepts.length ? [{ id, concepts, terms: [], formulas: [], subjects: [] }] : [];
  };
  return { all: domains.flatMap((d, i) => got[i] ?? outline(d.id)), missing };
}

// ------------------------------------------------------------------ keeping content on the device (G07)

type Files = readonly [string, FileStamp][];
export const bytesOf = (files: Files) => files.reduce((n, [, f]) => n + f.b, 0);
/** What a download of a domain, or of one of its subjects, stores: its lessons with the terms, formulas and concepts of
 *  the domain, and the two files with which search and Home work offline. */
export const packFiles = (x: LearnIndex, d: IndexDomain, s: Subject | null): Files => [
  ...commonFiles(x),
  ...(s ? subjectFiles(d, s) : domainFiles(d)),
];
/** Beside the files stands a mark for every domain and subject that was downloaded as a whole. Without it the stored
 *  files are lessons that were read, or a download that did not finish, and nobody asked for updates of the rest. */
const mark = (id: string) => url(`kept/${id}`);

/** What is stored of every domain and subject, by their ids. Without one of its lessons it is "none", but the shared
 *  files that are here already are counted, so that the size of a download is what it will fetch. */
export async function learnStates(x: LearnIndex): Promise<Record<string, PackState>> {
  const cache = await openCache();
  const editions = new Map<string, string[]>();
  for (const k of (await cache?.keys()) ?? []) {
    const [path, v = ''] = k.url.split('?v=');
    editions.set(path, [...(editions.get(path) ?? []), v]);
  }
  const here = ([p, f]: Files[number]) => !!editions.get(url(p))?.includes(f.h);
  // an older edition of these two still serves; a new one comes with the next download, search or visit of Home
  const common = commonFiles(x).every(([p]) => editions.has(url(p)));
  const state = async (d: IndexDomain, s: Subject | null): Promise<PackState> => {
    const all = packFiles(x, d, s);
    const have = all.filter(here);
    const lessons = s ? lessonFiles(d, s) : domainFiles(d).slice(1);
    const complete = lessons.length > 0 && (s ? subjectFiles(d, s) : domainFiles(d)).every(here);
    let kept = editions.has(mark(d.id)) || (!!s && editions.has(mark(s.id)));
    // all of it is here (a download made before Release Z left no mark): from now on it is kept up to date
    if (complete && !kept) kept = await putMark(cache!, (s ?? d).id);
    return {
      status: !kept && !lessons.some(([p]) => editions.has(url(p))) ? 'none' : complete && common ? 'current' : kept ? 'outdated' : 'part', // prettier-ignore
      stored: have.length,
      files: all.length,
      bytes: bytesOf(have),
    };
  };
  const out: [string, PackState][] = [];
  for (const d of x.domains) {
    out.push([d.id, await state(d, null)]);
    for (const s of d.subjects) out.push([s.id, await state(d, s)]);
  }
  return Object.fromEntries(out);
}
const putMark = (cache: Cache, id: string) =>
  cache.put(mark(id), new Response('')).then(
    () => true,
    () => false, // no room: the content is kept, but not offered for updates
  );
/** Size of everything the Learning Center stored, whatever its edition: downloads and what was kept while reading. */
export const storedLessonBytes = (x: LearnIndex | null) =>
  cacheBytes(LEARN_CACHE, () =>
    Promise.resolve(
      new Map(
        x ? [...commonFiles(x), ...x.domains.flatMap(domainFiles)].map(([p, f]) => [versioned(p, f.h), f.b]) : [],
      ),
    ),
  );
/** Stores the missing files of a domain, or of one of its subjects. Fails when one cannot be stored, so "stored" is
 *  never claimed too early; what was complete stays. */
export async function storeLessons(domain: string, subject: string | null, onProgress?: Step, signal?: AbortSignal) {
  const cache = await openCache();
  const wanted = (x: LearnIndex) => {
    const d = x.domains.find((q) => q.id === domain)!;
    return packFiles(x, d, subject ? d.subjects.find((q) => q.id === subject)! : null);
  };
  let files = wanted(await loadIndex());
  let asked = false;
  for (let i = 0; i < files.length; i++) {
    signal?.throwIfAborted();
    const [p, f] = files[i];
    if (!(await fetchFile(p, f, signal))) {
      // content was published meanwhile: the new index says what belongs together now
      const x = asked ? null : await newerIndex();
      if (!x) throw new Error(`${p} does not match the index`);
      asked = true;
      files = wanted(x);
      i = -1; // what is stored is not fetched again
      continue;
    }
    if (!(await cache?.match(versioned(p, f.h)))) throw new StorageFullError(p);
    onProgress?.(i + 1, files.length);
  }
  // removing another subject of the domain meanwhile may have taken their common reference along
  for (const [p, f] of files) if (!(await cache!.match(versioned(p, f.h)))) await fetchFile(p, f, signal);
  await putMark(cache!, subject ?? domain);
}
/** Removes stored lessons, every edition of them; the reference of the domain goes with its last lesson. The files go
 *  first: they may be the room that the marks need. */
export async function removeLessons(d: IndexDomain, s: Subject | null) {
  const cache = await openCache();
  if (!cache) return;
  const folder = url(`${d.id}/`);
  const drop = s && new Set(lessonFiles(d, s).map(([p]) => url(p)));
  // a whole domain: also lessons that are no longer published
  for (const k of await cache.keys())
    if (k.url.startsWith(folder) && (!drop || drop.has(k.url.split('?')[0]))) await cache.delete(k);
  // the other subjects of a domain that was downloaded as a whole stay wanted
  if (s && (await cache.match(mark(d.id)))) for (const o of d.subjects) if (o.id !== s.id) await putMark(cache, o.id);
  for (const id of [d.id, ...(s ? [s] : d.subjects).map((q) => q.id)]) await cache.delete(mark(id));
  const left = (await cache.keys()).filter((k) => k.url.startsWith(folder));
  if (left.every((k) => k.url.startsWith(url(`${d.id}/reference.json`)))) for (const k of left) await cache.delete(k);
}
/** Everything that was downloaded or kept while reading, the names for the search included. */
export const removeAllLessons = async () => void (await caches.delete(LEARN_CACHE));

// ------------------------------------------------------------------ in pages

export type Loaded<T> = { state: 'loading' } | { state: 'ready'; value: T } | { state: 'failed'; offline: boolean };
/** Runs a loader when `key` changes; `retry` runs it again. */
export function useLoaded<T>(key: string, load: () => Promise<T>): Loaded<T> & { retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const now = `${key}#${attempt}`;
  const [got, setGot] = useState<{ key: string; v: Loaded<T> } | null>(null);
  useEffect(() => {
    let alive = true;
    load().then(
      (value) => alive && setGot({ key: now, v: { state: 'ready', value } }),
      (e: unknown) =>
        alive && setGot({ key: now, v: { state: 'failed', offline: e instanceof OfflineError || !navigator.onLine } }),
    );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key names what the loader loads
  }, [now]);
  const v: Loaded<T> = got?.key === now ? got.v : { state: 'loading' };
  return { ...v, retry: () => setAttempt((n) => n + 1) };
}
