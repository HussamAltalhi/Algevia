// Algevia 4.0 Release Z (G07): downloads of lessons for use offline — what is stored, updates, stopping, no room, removal.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LearnIndex } from '../../src/learn/types.ts';
import { PDF_ARABIC_FONTS, PDF_LATIN_FONTS } from '../../src/pdf/fonts.ts';
import { PRINT_FONT_BYTES } from '../../src/pdf/font-files.ts';
import { conceptMap } from '../../src/learn/graph.ts';
import { conceptStates } from '../../src/learning/concepts.ts';
import { pathProgress } from '../../src/learning/pathprogress.ts';
import { installMemoryCaches, PUBLIC, servePublicData } from '../helpers/publicData.ts';

const DATA = join(PUBLIC, 'data/learn');
const published = (): LearnIndex => JSON.parse(readFileSync(join(DATA, 'manifest.json'), 'utf8')) as LearnIndex;
const pathOf = (u: string) => decodeURIComponent(new URL(u).pathname).replace('/data/learn/', '');

let log: { url: string }[];
let stores: ReturnType<typeof installMemoryCaches>;
let api: typeof import('../../src/learn/content.ts');
let packs: typeof import('../../src/data/packs.ts');
/** the app is opened anew: nothing is in memory */
async function visit() {
  vi.resetModules();
  api = await import('../../src/learn/content.ts');
  packs = await import('../../src/data/packs.ts');
}
beforeEach(async () => {
  stores = installMemoryCaches();
  log = servePublicData();
  await visit();
});
afterEach(() => vi.unstubAllGlobals());

const lessons = () => log.map((q) => pathOf(q.url)).filter((p) => p.includes('/les-'));
const place = (x: LearnIndex, id: string) => {
  const d = x.domains.find((q) => q.subjects.some((s) => s.id === id))!;
  return { d, s: d.subjects.find((s) => s.id === id)! };
};
const pack = (x: LearnIndex, id: string) => {
  const { d, s } = place(x, id);
  return {
    id,
    name: id,
    bytes: api.bytesOf(api.packFiles(x, d, s)),
    store: (step: (a: number, b: number) => void, signal: AbortSignal) => api.storeLessons(d.id, s.id, step, signal),
    remove: () => api.removeLessons(d, s),
  };
};
const domain = (x: LearnIndex, d: LearnIndex['domains'][number]) => ({
  id: d.id,
  name: d.id,
  bytes: api.bytesOf(api.packFiles(x, d, null)),
  parts: d.subjects.map((s) => s.id),
  store: (step: (a: number, b: number) => void, signal: AbortSignal) => api.storeLessons(d.id, null, step, signal),
  remove: () => api.removeLessons(d, null),
});
const status = async (x: LearnIndex, id: string) => (await api.learnStates(x))[id].status;
/** The index after a new edition of one lesson, and a site that serves the lesson (and, if asked, the index). */
function newEdition(x: LearnIndex, lesson: string, index = false): LearnIndex {
  const next = structuredClone(x);
  for (const d of next.domains)
    for (const l of d.subjects.flatMap((s) => s.topics.flatMap((t) => t.lessons)))
      if (l.id === lesson) {
        const body = `${readFileSync(join(DATA, d.id, `${lesson}.json`), 'utf8')} `;
        l.h = createHash('sha256').update(body).digest('hex').slice(0, l.h.length);
        l.b += 1;
        log = servePublicData(
          (u) =>
          u.includes(`${lesson}.json`) ? body : index && u.includes('learn/manifest.json') ? JSON.stringify(next) : undefined, // prettier-ignore
        );
        return next;
      }
  throw new Error(lesson);
}
const x = published();
const [A, B] = x.domains[0].subjects;
const lessonsOf = (s: typeof A) => s.topics.flatMap((t) => t.lessons);

describe('downloads of lessons', () => {
  it('a subject brings its own lessons and nothing else; removing it leaves other subjects alone', async () => {
    const steps: number[] = [];
    const off = vi.fn();
    expect(await status(x, A.id)).toBe('none');
    const end = packs.download({ ...pack(x, A.id), store: (step, signal) => pack(x, A.id).store((a, b) => (steps.push(a / b), step(a, b)), signal) }); // prettier-ignore
    expect(await end).toBe('done');
    expect(off).not.toHaveBeenCalled();
    expect(lessons().sort()).toEqual(lessonsOf(A).map((l) => `${x.domains[0].id}/${l.id}.json`).sort()); // prettier-ignore
    expect(steps.at(-1)).toBe(1);
    expect([...steps].sort((a, b) => a - b)).toEqual(steps);
    const s = await api.learnStates(x);
    expect([s[A.id].status, s[B.id].status, s[x.domains[0].id].status]).toEqual(['current', 'none', 'part']);
    expect(s[A.id].bytes).toBe(pack(x, A.id).bytes);

    await packs.download(pack(x, B.id));
    await packs.removePack(pack(x, A.id));
    expect([await status(x, A.id), await status(x, B.id)]).toEqual(['none', 'current']);
    await packs.removePack(pack(x, B.id));
    // the shared reference went with the last lesson
    expect([...stores.get(api.LEARN_CACHE)!.entries.keys()].map(pathOf).sort()).toEqual(['graph.json', 'names.json']);
  });
  it('a newer edition is offered for downloads only, and the update fetches only what changed', async () => {
    const changed = lessonsOf(A)[0].id;
    await packs.download(pack(x, A.id));
    await api.loadLesson(lessonsOf(B)[0].id); // read once, never downloaded
    const next = newEdition(x, changed);
    expect(await status(next, A.id)).toBe('outdated');
    expect(await status(newEdition(x, lessonsOf(B)[0].id), B.id)).not.toBe('outdated');
    newEdition(x, changed, true);
    await visit();
    expect(await packs.download(pack(next, A.id))).toBe('done');
    expect(lessons()).toEqual([`${x.domains[0].id}/${changed}.json`]);
    expect(await status(next, A.id)).toBe('current');
    const kept = [...stores.get(api.LEARN_CACHE)!.entries.keys()].filter((k) => k.includes(`${changed}.json`));
    expect(kept).toHaveLength(1); // the earlier edition is gone
  });
  it('a domain stays wanted when one subject of it is removed', async () => {
    const d = x.domains[0];
    await api.storeLessons(d.id, null);
    expect(await status(x, d.id)).toBe('current');
    await api.removeLessons(d, A);
    const next = newEdition(x, lessonsOf(B)[0].id);
    const s = await api.learnStates(next);
    expect([s[A.id].status, s[B.id].status, s[d.id].status]).toEqual(['none', 'outdated', 'part']);
    await api.removeAllLessons();
    expect(Object.values(await api.learnStates(x)).every((q) => q.status === 'none')).toBe(true);
  });
  it('stopping keeps what is complete, and the next download fetches the rest', async () => {
    const p = pack(x, A.id);
    // the two common files, the reference of the domain and two lessons
    const run = packs.download({ ...p, store: (step, signal) => p.store((a, b) => (step(a, b), a === 5 && packs.stopDownload(A.id)), signal) }); // prettier-ignore
    expect(await run).toBe('stopped');
    const s = (await api.learnStates(x))[A.id];
    expect([s.status, s.stored]).toEqual(['part', 5]);
    log.length = 0;
    expect(await packs.download(p)).toBe('done');
    expect(lessons()).toHaveLength(lessonsOf(A).length - 2);
    expect(await status(x, A.id)).toBe('current');
  });
  it('says why a download ended: no connection, no room', async () => {
    const p = pack(x, A.id);
    globalThis.fetch = (async () => {
      throw new TypeError('Failed to fetch');
    }) as typeof fetch;
    expect(await packs.download(p)).toBe('offline');
    log = servePublicData();
    vi.stubGlobal('navigator', { onLine: true, storage: { estimate: async () => ({ usage: 900, quota: 1000 }) } });
    expect(await packs.download(p)).toBe('space');
    expect(log).toEqual([]); // known before the first byte
    vi.stubGlobal('navigator', { onLine: true });
    const cache = await caches.open(api.LEARN_CACHE);
    const put = cache.put.bind(cache);
    let n = 0;
    cache.put = async (...a: Parameters<typeof put>) => {
      if (++n > 4) throw new DOMException('full', 'QuotaExceededError');
      return put(...a);
    };
    expect(await packs.download(p)).toBe('space');
    expect((await api.learnStates(x))[A.id]).toMatchObject({ status: 'part', stored: 4 });
  });
  it('a browser window that stores nothing is named as the reason', async () => {
    globalThis.caches = { open: () => Promise.reject(new DOMException('insecure', 'SecurityError')) } as never;
    expect(await packs.canStore()).toBe(false);
    expect(await packs.download(pack(x, A.id))).toBe('none');
    expect(log).toEqual([]);
  });
  it('stopping and removing do not wait for a request that hangs', async () => {
    const real = globalThis.fetch;
    globalThis.fetch = ((u: string, init?: RequestInit) =>
      !u.includes('/les-')
        ? real(u, init)
        : new Promise((_, no) =>
            init?.signal?.addEventListener('abort', () => no(new DOMException('aborted', 'AbortError'))),
          )) as typeof fetch;
    const waiting = async () => {
      for (let i = 0; i < 50 && !packs.running().get(A.id); i++) await new Promise((r) => setTimeout(r, 5));
      expect(packs.running().get(A.id)).toBeGreaterThan(0);
    };
    const first = packs.download(pack(x, A.id));
    await waiting();
    packs.stopDownload(A.id);
    expect(await first).toBe('stopped');
    const second = packs.download(pack(x, A.id));
    await waiting();
    await packs.removePack(pack(x, A.id));
    expect(await second).toBe('stopped');
    expect(await status(x, A.id)).toBe('none');
  });
  it('removing stops the running download of the same content; the same download never runs twice', async () => {
    const p = pack(x, A.id);
    let first: Promise<void> | null = null;
    const slow = {
      ...p,
      store: (step: (a: number, b: number) => void, signal: AbortSignal) =>
        p.store((a, b) => {
          step(a, b);
          if (a === 2) first ??= packs.removePack(p);
        }, signal),
    };
    const run = packs.download(slow);
    expect(packs.download(slow)).toBe(run);
    expect(await run).toBe('stopped');
    await first;
    expect(await status(x, A.id)).toBe('none');
  });
  it('removing a part stops the larger download that would put it back, and the other way round', async () => {
    const d = x.domains[0];
    /** runs a download and removes something while it runs */
    const during = async (p: ReturnType<typeof domain>, remove: () => Promise<void>) => {
      let gone: Promise<void> | undefined;
      const end = await packs.download({ ...p, store: (step, signal) => p.store((a, b) => (step(a, b), a > b / 2 && (gone ??= remove())), signal) }); // prettier-ignore
      await gone;
      return end;
    };
    await packs.download(pack(x, A.id));
    expect(await during(domain(x, d), () => packs.removePack(pack(x, A.id)))).toBe('stopped');
    const s = await api.learnStates(x);
    expect([s[A.id].status, s[d.id].status]).toEqual(['none', 'part']);
    await api.removeAllLessons();
    expect(await during({ ...pack(x, A.id), parts: [] }, () => packs.removePack(domain(x, d)))).toBe('stopped');
    const both = packs.together('updates', 'updates', [domain(x, d)]);
    expect(await during({ ...both, parts: [...both.parts!] }, () => packs.removePack(pack(x, A.id)))).toBe('stopped');
    expect((await api.learnStates(x))[A.id].status).toBe('none');
  });
  it('a download that is asked for during a removal begins when that is over', async () => {
    const p = pack(x, A.id);
    await packs.download(p);
    const gone = packs.removePack(p);
    expect(await packs.download(p)).toBe('done');
    await gone;
    expect(await status(x, A.id)).toBe('current');
  });
  it('a reference that went with another subject meanwhile is fetched again', async () => {
    await packs.download(pack(x, B.id));
    let gone: Promise<void> | undefined;
    const p = pack(x, A.id);
    // B is removed when only the common files and the reference of A are there
    const slow = globalThis.fetch;
    globalThis.fetch = (async (u: string, init?: RequestInit) => {
      if (u.includes('/les-')) await (gone ??= packs.removePack(pack(x, B.id)));
      return slow(u, init);
    }) as typeof fetch;
    expect(await packs.download(p)).toBe('done');
    expect(await status(x, A.id)).toBe('current');
  });
  it('removing works when no room is left', async () => {
    const d = x.domains[0];
    await api.storeLessons(d.id, null);
    const cache = await caches.open(api.LEARN_CACHE);
    cache.put = () => Promise.reject(new DOMException('full', 'QuotaExceededError'));
    await packs.removePack(pack(x, A.id));
    const s = await api.learnStates(x);
    expect([s[A.id].status, s[B.id].status]).toEqual(['none', 'current']);
  });
  it('search and Home get their files with every download, also after everything was removed in the same visit', async () => {
    await Promise.all([api.loadNames(), api.loadGraph()]);
    await api.removeAllLessons();
    await packs.download(pack(x, A.id));
    const kept = [...stores.get(api.LEARN_CACHE)!.entries.keys()].map(pathOf);
    expect(kept).toEqual(expect.arrayContaining(['names.json', 'graph.json']));
  });
  it('a domain that an earlier version downloaded is kept up to date from now on', async () => {
    const d = x.domains[0];
    await api.storeLessons(d.id, null);
    const cache = stores.get(api.LEARN_CACHE)!;
    for (const k of [...cache.entries.keys()])
      if (/kept\/|\/names\.json|\/graph\.json/.test(k)) cache.entries.delete(k);
    expect(await status(x, d.id)).toBe('outdated'); // the files for search and Home are missing
    await api.loadNames();
    await api.loadGraph();
    expect(await status(x, d.id)).toBe('current');
    expect(await status(newEdition(x, lessonsOf(A)[0].id), d.id)).toBe('outdated');
  });
  it('content that is published while the app is open: read and downloaded as it is now', async () => {
    const [a, b] = lessonsOf(A);
    await api.loadIndex();
    await packs.download(pack(x, A.id));
    newEdition(x, a.id, true);
    // the open page still knows the older edition and has it: nothing is asked for
    expect((await api.loadLesson(a.id)).older).toBeUndefined();
    const next = newEdition(x, b.id, true);
    await api.removeAllLessons();
    expect((await api.loadLesson(b.id)).id).toBe(b.id);
    expect(await packs.download(pack(x, A.id))).toBe('done');
    const now = await api.loadIndex();
    expect(now.domains[0].subjects[0].topics).toEqual(next.domains[0].subjects[0].topics);
    expect(await status(now, A.id)).toBe('current');
  });
  it('without a connection the stored edition is no news: the download ends for that reason', async () => {
    const lesson = lessonsOf(A)[0].id;
    await packs.download(pack(x, A.id));
    const next = newEdition(x, lesson);
    // offline, the service worker answers with the stored edition
    globalThis.fetch = (async () => {
      const cache = stores.get(api.LEARN_CACHE)!;
      return (await cache.match([...cache.entries.keys()].find((k) => k.includes(`/${lesson}.json`))!))!;
    }) as typeof fetch;
    vi.stubGlobal('navigator', { onLine: true });
    await visit();
    const p = pack(next, A.id);
    const files = api.packFiles(next, next.domains[0], next.domains[0].subjects[0]);
    expect(files.some(([q]) => q.includes(lesson))).toBe(true);
    // the index of the page is the new one
    const index = new Response(JSON.stringify(next));
    const offline = globalThis.fetch;
    globalThis.fetch = (async (u: string) =>
      u.includes('manifest.json') ? index.clone() : offline(u)) as typeof fetch;
    expect(await packs.download(p)).toBe('offline');
    expect((await api.loadLesson(lesson)).older).toBe(true);
  });
  it('the sizes are those of the files: what a download still fetches, and all that is stored', async () => {
    const d = x.domains[0];
    const stored = () => [...stores.get(api.LEARN_CACHE)!.entries.values()].reduce((n, e) => n + e.body.byteLength, 0);
    await api.loadReference(d); // read for the glossary
    const s = (await api.learnStates(x))[A.id];
    expect([s.status, s.bytes]).toEqual(['none', d.reference.b]);
    log.length = 0;
    await packs.download(pack(x, A.id));
    // the common files and the lessons, but not the reference
    expect(log.map((q) => pathOf(q.url)).filter((p) => p !== 'manifest.json')).toHaveLength(lessonsOf(A).length + 2);
    expect(await api.storedLessonBytes(x)).toBe(stored());
    // an edition that is no longer published is counted too
    expect(await api.storedLessonBytes(newEdition(x, lessonsOf(A)[0].id))).toBe(stored());
    expect(await api.storedLessonBytes(null)).toBe(stored());
    await api.removeAllLessons();
    expect(await api.storedLessonBytes(x)).toBe(0);
  });
  it('several packs run as one, measured by size; what is complete stays when it is stopped', async () => {
    const both = packs.together('both', 'both', [pack(x, A.id), pack(x, B.id)]);
    expect(both.parts).toEqual([A.id, B.id]);
    expect(both.bytes).toBe(pack(x, A.id).bytes + pack(x, B.id).bytes);
    const seen: number[] = [];
    const end = await packs.download({
      ...both,
      store: (step, signal) =>
        both.store((a, b) => {
          seen.push(a / b);
          step(a, b);
          // after the first lesson of the second one; the files it shares are there already
          if (a > pack(x, A.id).bytes + (3.5 * pack(x, B.id).bytes) / (lessonsOf(B).length + 3))
            packs.stopDownload('both');
        }, signal),
    });
    expect(end).toBe('stopped');
    expect([...seen].sort((a, b) => a - b)).toEqual(seen);
    expect(await status(x, A.id)).toBe('current');
    expect(await status(x, B.id)).toBe('part');
  });
  it('the state of a group is the worst of its parts that matters', () => {
    const s = (status: 'none' | 'part' | 'current' | 'outdated') => ({ status, stored: 1, files: 2, bytes: 3 });
    expect(packs.sumStates([]).status).toBe('none');
    expect(packs.sumStates([s('none'), s('none')]).status).toBe('none');
    expect(packs.sumStates([s('current'), s('none')])).toEqual({ status: 'part', stored: 2, files: 4, bytes: 6 });
    expect(packs.sumStates([s('current'), s('outdated')]).status).toBe('outdated');
    // an update of the group would download the parts that nobody asked for
    expect(packs.sumStates([s('outdated'), s('none')]).status).toBe('part');
    expect(packs.sumStates([s('outdated'), s('part')]).status).toBe('part');
    expect(packs.sumStates([s('current'), s('current')]).status).toBe('current');
  });
});

it('with one domain on the device a path has as many concepts as with all of them', async () => {
  const progress = async () => {
    const { all, missing } = await api.loadReferences();
    const map = conceptMap(all);
    const states = conceptStates(map.values(), [], new Map(), () => false);
    return { missing, n: x.paths.map((p) => pathProgress(p.lessons, map, states, () => false).concepts), all };
  };
  const whole = await progress();
  expect(whole.missing).toEqual([]);
  await api.storeLessons('dom-cs', null);
  // a new visit without a connection
  await visit();
  const cache = stores.get(api.LEARN_CACHE)!;
  const index = JSON.stringify(x);
  globalThis.fetch = (async (u: string) => {
    if (u.includes('learn/manifest.json')) return new Response(index);
    throw new TypeError('Failed to fetch');
  }) as typeof fetch;
  for (const k of [...cache.entries.keys()])
    if (k.includes('/reference.json') && !k.includes('dom-cs')) cache.entries.delete(k);
  const part = await progress();
  expect(part.missing).toContain('dom-math');
  expect(part.missing).not.toContain('dom-cs');
  expect(part.n).toEqual(whole.n);
  expect(part.all.find((d) => d.id === 'dom-math')!.concepts[0].name.ar).toMatch(/\p{Script=Arabic}/u);
  expect(part.all.find((d) => d.id === 'dom-math')!.terms).toEqual([]);
});

it('the stated size of the print fonts is the size of their files', () => {
  const file = (id: string, part: string) =>
    join(PUBLIC, `../node_modules/@fontsource/${id}/files/${id}-${part}-normal.woff`);
  const files = [
    ...PDF_ARABIC_FONTS.map((id) => file(id, 'arabic-400')).filter((f) => !f.includes('ruqaa-ink')),
    ...PDF_LATIN_FONTS.flatMap((id) => [file(id, 'latin-400'), file(id, 'latin-700')]),
  ];
  expect(files.filter((f) => !existsSync(f))).toEqual([]);
  const size = files.reduce((n, f) => n + statSync(f).size, 0);
  expect(Math.abs(size - PRINT_FONT_BYTES)).toBeLessThan(2000);
});
