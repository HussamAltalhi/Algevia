// Algevia 4.0 Release T (D-83): loads the published educational content (public/data/learn/). Only the index belongs to
// the offline shell. A lesson, or the terms and formulas of a domain, is fetched when it is opened, checked against the
// digest in the index and kept in the browser's cache, so what was read once can be read again offline. A whole domain
// is stored when the learner asks for it. Nothing here is personal data and nothing is sent anywhere.
import { useEffect, useState } from 'react';
import { domainFiles } from './files.ts';
import type {
  DomainReference,
  FileStamp,
  IndexDomain,
  IndexTopic,
  LearnIndex,
  LessonEntry,
  PubLesson,
} from './types.ts';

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

export const loadIndex = (): Promise<LearnIndex> =>
  once('index', async () => {
    const r = await fetch(url('manifest.json'), { cache: 'no-cache' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const x = (await r.json()) as LearnIndex;
    if (x.format !== 'algevia-learn' || x.schemaVersion !== 1) throw new Error('unknown content format');
    return x;
  });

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

/** The published file, from the cache or the network; stored after its digest was checked. */
async function fetchFile(path: string, f: FileStamp): Promise<ArrayBuffer | null> {
  const cache = await openCache();
  const key = versioned(path, f.h);
  const hit = await cache?.match(key);
  if (hit) return hit.arrayBuffer();
  const r = await fetch(key).catch(() => null);
  const buf = r?.ok ? await r.arrayBuffer() : null;
  if (!buf || !(await digest(buf)).startsWith(f.h)) return null;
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

export class OfflineError extends Error {}
async function load<T>(path: string, f: FileStamp): Promise<T & { older?: boolean }> {
  const buf = await fetchFile(path, f);
  if (buf) return read<T & { older?: boolean }>(buf);
  const old = await olderCopy(path);
  if (old) return { ...read<T>(old), older: true };
  throw new OfflineError(path);
}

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
export const findPlace = (x: LearnIndex, lesson: string) => allPlaces(x).find((p) => p.entry.id === lesson);

export const loadLesson = (id: string): Promise<PubLesson & { older?: boolean }> =>
  loadIndex().then((x) => {
    const p = findPlace(x, id);
    if (!p) throw new Error(`unknown lesson ${id}`);
    return once(`${id}@${p.entry.h}`, () => load<PubLesson>(`${p.domain.id}/${id}.json`, p.entry));
  });
export const loadReference = (d: IndexDomain): Promise<DomainReference & { older?: boolean }> =>
  once(`${d.id}@${d.reference.h}`, () => load<DomainReference>(`${d.id}/reference.json`, d.reference));
/** The references of all domains that can be read now, and the domains that cannot. */
export async function loadReferences(): Promise<{ all: DomainReference[]; missing: string[] }> {
  const { domains } = await loadIndex();
  const got = await Promise.all(domains.map((d) => loadReference(d).catch(() => null)));
  return {
    all: got.filter((x): x is DomainReference => x !== null),
    missing: domains.filter((_, i) => !got[i]).map((d) => d.id),
  };
}

// ------------------------------------------------------------------ keeping a domain on the device

export { domainFiles };
export const domainBytes = (d: IndexDomain) => domainFiles(d).reduce((n, [, f]) => n + f.b, 0);

/** How many of a domain's files are stored at their current edition. */
export async function storedCount(d: IndexDomain): Promise<number> {
  const keys = new Set(((await (await openCache())?.keys()) ?? []).map((k) => k.url));
  return domainFiles(d).filter(([p, f]) => keys.has(versioned(p, f.h))).length;
}
/** Stores every file of a domain. Throws when a file cannot be stored, so "stored" is never claimed too early. */
export async function storeDomain(d: IndexDomain, onProgress?: (done: number, total: number) => void) {
  const files = domainFiles(d);
  let done = 0;
  for (const [p, f] of files) {
    if (!(await fetchFile(p, f))) throw new OfflineError(p);
    onProgress?.(++done, files.length);
  }
  if ((await storedCount(d)) < files.length) throw new Error('storage');
}
export async function removeDomain(d: IndexDomain) {
  const cache = await openCache();
  for (const k of (await cache?.keys()) ?? []) if (k.url.startsWith(url(`${d.id}/`))) await cache!.delete(k);
}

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
