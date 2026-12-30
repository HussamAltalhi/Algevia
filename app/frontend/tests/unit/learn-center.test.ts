// Algevia 4.0 Release T (D-83): the Learning Center without a browser: published files, loading and offline copies, the
// prerequisite graph and its drawing, reading and flashcard records that stay apart from mastery, decks and lesson tools.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { REPO_ROOT } from '../../scripts/evidence.ts';
import { checkStates } from '../../src/learning/concepts.ts';
import { readExerciseTypes } from '../../scripts/learn/exercise-types.ts';
import { loadContent } from '../../scripts/learn/model.ts';
import { publish } from '../../scripts/learn/publish.ts';
import { ITEM_KINDS } from '../../src/cloud/protocol.ts';
import { ALL_CATEGORIES } from '../../src/engines/math/registry.ts';
import { LOGIC_KINDS } from '../../src/engines/logic/common.ts';
import { cardsOf } from '../../src/learn/decks.ts';
import {
  conceptMap,
  evidenceFor,
  layoutMap,
  prerequisitesOf,
  studyFirst,
  type Records,
} from '../../src/learn/graph.ts';
import { plainText, segments } from '../../src/learn/inline.ts';
import {
  answeredCheck,
  cardQueue,
  cardState,
  lessonAnswers,
  finishLesson,
  lessonRecords,
  openedLesson,
  readCardReviews,
  readLessonRecord,
  reviewCard,
  type CardReview,
} from '../../src/learn/records.ts';
import { readTool } from '../../src/learn/tools.ts';
import type { DomainReference, Graph, GraphConcept, LearnIndex, PubConcept, PubLesson } from '../../src/learn/types.ts';
import { dayOf } from '../../src/learning/metrics.ts';
import { addDays } from '../../src/learning/review.ts';
import { getItem, listItems, listSessions } from '../../src/learning/store.ts';

const DATA = fileURLToPath(new URL('../../public/data/learn/', import.meta.url));
const json = <T>(p: string) => JSON.parse(readFileSync(join(DATA, p), 'utf8')) as T;
const index = json<LearnIndex>('manifest.json');
const refs = index.domains.map((d) => json<DomainReference>(`${d.id}/reference.json`));
const lessons = index.domains.flatMap((d) =>
  d.subjects.flatMap((s) => s.topics.flatMap((t) => t.lessons.map((e) => ({ d, s, t, e })))),
);
const sha = (s: string | Buffer) => createHash('sha256').update(s).digest('hex');

describe('published content', () => {
  it('is exactly what the source gives, and every file has the digest and size of the index', () => {
    const { content, errors } = loadContent(join(REPO_ROOT, 'data/source/learn'));
    expect(errors).toEqual([]);
    const files = publish(content, readExerciseTypes(join(REPO_ROOT, 'app/frontend/public/data')), sha);
    const onDisk = readdirSync(DATA, { recursive: true, withFileTypes: true }).filter((e) => e.isFile());
    expect(onDisk.length).toBe(files.size);
    for (const [f, s] of files) expect(readFileSync(join(DATA, f), 'utf8') === s, f).toBe(true);
    for (const [f, stamp] of [
      ['names.json', index.names] as const,
      ['graph.json', index.graph] as const,
      ...index.domains.map((d) => [`${d.id}/reference.json`, d.reference] as const),
      ...lessons.map(({ d, e }) => [`${d.id}/${e.id}.json`, e] as const),
    ]) {
      const buf = readFileSync(join(DATA, f));
      expect(sha(buf).startsWith(stamp.h), f).toBe(true);
      expect(stamp.h.length).toBeGreaterThanOrEqual(12);
      expect(buf.length).toBe(stamp.b);
    }
  });
  it('the concept graph for Home says the same as the reference files (Release Z, G09)', () => {
    const graph = json<Graph>('graph.json');
    const facts = ({ id, lesson, requires, tests, assumed }: GraphConcept) => ({
      id,
      lesson,
      requires,
      tests,
      assumed,
    });
    expect(graph.concepts.map(facts)).toEqual(refs.flatMap((r) => r.concepts).map(facts));
    expect(index.graph.b).toBeLessThan(40_000);
  });
  it('holds nothing that only the checks need', () => {
    for (const { d, e } of lessons)
      expect(readFileSync(join(DATA, `${d.id}/${e.id}.json`), 'utf8')).not.toMatch(
        /"(claims|given|stated|check|why)":/,
      );
  });
  it('gives every exercise category and puzzle type one place', () => {
    const covered = index.domains.flatMap((d) => d.subjects.flatMap((s) => s.topics.flatMap((t) => t.covers ?? [])));
    expect([...covered].sort()).toEqual(
      [...ALL_CATEGORIES.map((c) => c.id), ...LOGIC_KINDS, 'sudoku', 'crossword', 'wordsearch'].sort(),
    );
  });
  it('every published lesson has the parts a lesson needs', () => {
    expect(lessons.length).toBeGreaterThanOrEqual(9);
    for (const { d, e } of lessons) {
      const l = json<PubLesson>(`${d.id}/${e.id}.json`);
      expect(l.examples.length, e.id).toBeGreaterThanOrEqual(5);
      expect(l.checks.length, e.id).toBeGreaterThanOrEqual(2);
      for (const x of l.examples) expect(x.steps.length, x.id).toBeGreaterThan(0);
    }
  });
});

describe('loading', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });
  /** a network and a cache in memory */
  async function world(change: (path: string, body: string) => string | null = (_, b) => b) {
    vi.resetModules();
    const stored = new Map<string, string>();
    const asked: string[] = [];
    let online = true;
    const base = (u: string) => u.split('?')[0];
    vi.stubGlobal('location', { href: 'https://example.test/' });
    vi.stubGlobal('caches', {
      open: async () => ({
        match: async (k: string, o?: { ignoreSearch?: boolean }) => {
          const hit = [...stored].find(([u]) => (o?.ignoreSearch ? base(u) === base(k) : u === k));
          return hit && new Response(hit[1]);
        },
        put: async (k: string, r: Response) => void stored.set(k, await r.text()),
        keys: async () => [...stored.keys()].map((url) => ({ url })),
        delete: async (k: string | { url: string }) => stored.delete(typeof k === 'string' ? k : k.url),
      }),
    });
    vi.stubGlobal('fetch', async (u: string) => {
      const path = base(u).split('/data/learn/')[1];
      asked.push(path);
      if (!online) throw new TypeError('offline');
      const body = change(path, readFileSync(join(DATA, path), 'utf8'));
      return body === null ? new Response('', { status: 404 }) : new Response(body);
    });
    return { api: await import('../../src/learn/content.ts'), stored, asked, offline: () => (online = false) };
  }
  it('opens a lesson with one file besides the index, and offers it again offline', async () => {
    const w = await world();
    const l = await w.api.loadLesson('les-cramer');
    expect(l.id).toBe('les-cramer');
    expect(w.asked).toEqual(['manifest.json', 'dom-math/les-cramer.json']);
    w.offline();
    expect((await w.api.loadLesson('les-cramer')).older).toBeUndefined();
    await expect(w.api.loadLesson('les-sql-select')).rejects.toBeInstanceOf(w.api.OfflineError);
  });
  it('refuses a file that does not match its digest and stores nothing', async () => {
    const w = await world((p, b) => (p.endsWith('les-cramer.json') ? b.replace('"id"', '"ID"') : b));
    const e = await w.api.loadLesson('les-cramer').catch((x: unknown) => x);
    expect(String(e)).toMatch(/does not match/);
    expect(e).not.toBeInstanceOf(w.api.OfflineError); // the connection is not the reason
    expect(w.stored.size).toBe(0);
  });
  it('shows the older edition, marked as such, when the new one cannot be loaded', async () => {
    const w = await world((p, b) => (p.endsWith('les-cramer.json') ? null : b));
    w.stored.set('https://example.test/data/learn/dom-math/les-cramer.json?v=old', '{"id":"les-cramer"}');
    expect(await w.api.loadLesson('les-cramer')).toEqual({ id: 'les-cramer', older: true });
  });
  it('the names of an earlier edition hold domains only, so that the search goes on without a connection (D-90)', async () => {
    const w = await world((p, b) => (p === 'names.json' ? null : b));
    const body = readFileSync(join(DATA, 'names.json'), 'utf8');
    w.stored.set('https://example.test/data/learn/names.json?v=old', body);
    const [x, names] = [await w.api.loadIndex(), await w.api.loadNames()];
    expect(Object.keys(names).sort()).toEqual(x.domains.map((d) => d.id).sort());
    const { contentItems } = await import('../../src/ui/searchIndex.ts');
    expect(contentItems('en', x, names).length).toBe(contentItems('en', x, JSON.parse(body) as typeof names).length);
  });
  it('a study guide brings every term and formula of its lessons, also those of another domain (D-90)', async () => {
    const uses = (l: PubLesson) => [...(l.definitions ?? []), ...(l.formulas ?? [])];
    const home = new Map(refs.flatMap((r, i) => [...r.terms, ...r.formulas].map((x) => [x.id, index.domains[i].id])));
    const guides = async (api: Awaited<ReturnType<typeof world>>['api']) => {
      let abroad = 0;
      for (const d of index.domains)
        for (const s of d.subjects) {
          if (!s.topics.some((t) => t.lessons.length)) continue;
          const g = await api.loadGuide(d, s);
          const has = new Set(g.refs.flatMap((r) => [...r.terms, ...r.formulas]).map((q) => q.id));
          const used = g.lessons.flatMap(uses);
          expect(
            used.filter((id) => !has.has(id)),
            s.id,
          ).toEqual([]);
          if (used.some((id) => home.get(id) !== d.id)) abroad++;
        }
      return abroad;
    };
    expect(await guides((await world()).api)).toBeGreaterThan(5);
    // names of an earlier edition may not know a term that a lesson uses now
    const w = await world((p, b) => (p === 'names.json' ? null : b));
    const names = json<Record<string, { terms: unknown[] }>>('names.json');
    for (const d of Object.values(names)) d.terms = d.terms.slice(0, 3);
    w.stored.set('https://example.test/data/learn/names.json?v=old', JSON.stringify(names));
    expect(await guides(w.api)).toBeGreaterThan(5);
  });
  it('keeps a whole domain on request, says so only when it is complete, and removes it', async () => {
    const w = await world();
    const d = (await w.api.loadIndex()).domains.find((x) => x.id === 'dom-cs')!;
    const x = await w.api.loadIndex();
    const state = async () => (await w.api.learnStates(x))[d.id].status;
    expect(await state()).toBe('none');
    await w.api.storeLessons(d.id, null);
    expect(await state()).toBe('current');
    await w.api.removeLessons(d, null);
    expect(await state()).toBe('none');
    // only the names for the search and the concept graph stay; they belong to no domain
    expect([...w.stored.keys()].map((k) => k.split('/').at(-1)!.split('?')[0]).sort()).toEqual(['graph.json', 'names.json']); // prettier-ignore
    w.offline();
    await expect(w.api.storeLessons(d.id, null)).rejects.toBeInstanceOf(w.api.OfflineError);
  });
});

const nothing: Records = { mastery: () => 'none', checked: () => false, finished: () => false };
const concept = (id: string, requires: string[], more: Partial<PubConcept> = {}): PubConcept => ({
  id,
  name: { en: id, ar: id },
  requires,
  ...more,
});

describe('prerequisites', () => {
  const m = conceptMap([
    {
      concepts: [
        concept('school', [], { assumed: true }),
        concept('a', ['school'], { lesson: 'La', evidence: ['C04'] }),
        concept('b', ['a'], { lesson: 'Lb' }),
        concept('c', ['b', 'a'], { lesson: 'Lc' }),
      ],
    },
  ]);
  it('lists what a concept rests on, earliest first', () => {
    expect(prerequisitesOf(m, ['c']).map((x) => x.id)).toEqual(['school', 'a', 'b']);
  });
  it('names the strongest record, and says "none" when there is none', () => {
    const a = m.get('a')!;
    expect(evidenceFor(a, nothing)).toBe('none');
    expect(evidenceFor(a, { ...nothing, finished: () => true })).toBe('read');
    expect(evidenceFor(a, { ...nothing, finished: () => true, checked: () => true })).toBe('checked');
    expect(evidenceFor(a, { ...nothing, checked: () => true, mastery: () => 'proficient' })).toBe('practised');
    for (const l of ['none', 'insufficient', 'developing'])
      expect(evidenceFor(a, { ...nothing, mastery: () => l })).toBe('none');
    expect(evidenceFor(m.get('school')!, nothing)).toBe('assumed');
  });
  it('suggests only lessons of required concepts without a record', () => {
    expect(studyFirst(m, ['c'], nothing)).toEqual(['La', 'Lb']);
    expect(studyFirst(m, ['c'], { ...nothing, finished: (l) => l === 'La' })).toEqual(['Lb']);
    expect(studyFirst(m, ['a'], nothing)).toEqual([]);
  });
});

describe('concept map', () => {
  const size = { node: 168, lane: 12, gap: 20 };
  const all = conceptMap(refs);
  it('draws the edges of the published graph, no more and no fewer', () => {
    const map = layoutMap(all, [...all.keys()], size);
    expect(map.nodes.length).toBe(all.size);
    expect(map.edges.map((e) => `${e.from}>${e.to}`).sort()).toEqual(
      [...all.values()].flatMap((c) => c.requires.map((r) => `${r}>${c.id}`)).sort(),
    );
  });
  it('puts every concept below what it needs, and no box or passing arrow on another box', () => {
    // a wide graph with many long edges besides the real one
    const ids = Array.from({ length: 60 }, (_, i) => `n${i}`);
    const made = conceptMap([
      { concepts: ids.map((id, i) => concept(id, i < 8 ? [] : [ids[(i * 7) % i], ids[(i * 5 + 3) % i]])) },
    ]);
    for (const m of [all, made]) {
      const map = layoutMap(m, [...m.keys()], size);
      const at = new Map(map.nodes.map((n) => [n.id, n]));
      for (const e of map.edges) {
        const from = at.get(e.from)!;
        const to = at.get(e.to)!;
        expect(to.layer).toBeGreaterThan(from.layer);
        expect(e.via.length).toBe(to.layer - from.layer - 1);
        e.via.forEach((x, i) => {
          for (const n of map.nodes.filter((q) => q.layer === from.layer + 1 + i))
            expect(x < n.x || x > n.x + size.node, `${e.from}>${e.to} behind ${n.id}`).toBe(true);
        });
      }
      for (const a of map.nodes) {
        expect(a.x).toBeGreaterThanOrEqual(0);
        expect(a.x + size.node).toBeLessThanOrEqual(map.width);
        for (const b of map.nodes)
          if (a !== b && a.layer === b.layer) expect(Math.abs(a.x - b.x)).toBeGreaterThanOrEqual(size.node);
      }
      expect(layoutMap(m, [...m.keys()], size)).toEqual(map);
    }
  });
  it('survives a cycle in broken data', () => {
    const m = conceptMap([{ concepts: [concept('a', ['b']), concept('b', ['a'])] }]);
    expect(layoutMap(m, ['a', 'b'], size).nodes.length).toBe(2);
    expect(prerequisitesOf(m, ['a']).map((c) => c.id)).toEqual(['b']);
  });
});

const T0 = new Date(2026, 0, 5, 10).getTime();
const DAY = 86_400_000;

describe('records of reading and flashcards', () => {
  it('are personal items of their own kinds: no session, nothing the server accepts', async () => {
    const before = await listSessions();
    await openedLesson('les-x', T0);
    await Promise.all([answeredCheck('les-x', 'k1', false, T0 + 1), answeredCheck('les-x', 'k2', true, T0 + 2)]);
    await answeredCheck('les-x', 'k1', true, T0 + 3);
    await finishLesson('les-x', 1, T0 + 4);
    await reviewCard('trm-x', 'good', T0);
    const r = lessonRecords(await listItems('lesson')).get('les-x')!;
    expect(r).toMatchObject({ openedAt: T0, finishedAt: T0 + 4, version: 1 });
    expect(r.checks).toEqual({ k1: { ok: false, at: T0 + 1, tries: 2 }, k2: { ok: true, at: T0 + 2, tries: 1 } });
    // the first answer of a day counts; a later day adds its own first answer
    expect(checkStates(lessonAnswers(new Map([['les-x', r]]))).get('les-x')).toMatchObject({
      asked: 2,
      missed: ['k1'],
    });
    await answeredCheck('les-x', 'k1', true, T0 + DAY);
    await answeredCheck('les-x', 'k1', false, T0 + DAY + 1);
    const later = lessonRecords(await listItems('lesson'));
    expect(later.get('les-x')!.checks.k1).toEqual({
      ok: false,
      at: T0 + 1,
      tries: 4,
      again: [{ ok: true, at: T0 + DAY }],
    });
    expect(checkStates(lessonAnswers(later)).get('les-x')).toMatchObject({ asked: 2, right: 2, missed: [] });
    expect(await listSessions()).toEqual(before);
    for (const i of await listItems()) expect(ITEM_KINDS as readonly string[]).not.toContain(i.kind);
    await finishLesson('les-x', null, T0 + 5);
    expect(readLessonRecord((await getItem('lesson:les-x'))?.data)?.finishedAt).toBeUndefined();
  });
  it('damaged records are ignored', () => {
    for (const bad of [null, 3, 'x', {}, { openedAt: 'x', lastAt: 1 }, { openedAt: NaN, lastAt: 1 }])
      expect(readLessonRecord(bad)).toBeNull();
    expect(
      readLessonRecord({ openedAt: 1, lastAt: 2, checks: { a: 5, b: { ok: true, at: 1, tries: 1 } } })?.checks,
    ).toEqual({
      b: { ok: true, at: 1, tries: 1 },
    });
    expect(
      readCardReviews({ reviews: [{ at: 1, g: 'good' }, { at: 'x', g: 'good' }, { at: 2, g: 'best' }, null] }),
    ).toEqual([{ at: 1, g: 'good' }]);
  });
  it('the schedule depends on the reviews only, not on their order', () => {
    const r: CardReview[] = [
      { at: T0, g: 'good' },
      { at: T0 + 2 * DAY, g: 'good' },
      { at: T0 + 9 * DAY, g: 'again' },
    ];
    expect(cardState([...r].reverse())).toEqual(cardState(r));
    const s = cardState(r.slice(0, 2))!;
    expect(s.due).toBeGreaterThan(addDays(dayOf(r[1].at), 1));
    expect(cardState(r)!.due).toBe(addDays(dayOf(r[2].at), 1)); // not known: tomorrow
    expect(cardState([])).toBeNull();
  });
  it('today: due cards first, the longest overdue ahead, then at most ten new ones a day', () => {
    const ids = Array.from({ length: 30 }, (_, i) => `c${i}`);
    const rec = new Map<string, CardReview[]>([
      ['c5', [{ at: T0 - 3 * DAY, g: 'again' }]],
      ['c9', [{ at: T0 - 8 * DAY, g: 'again' }]],
      ['c2', [{ at: T0, g: 'good' }]],
    ]);
    const q = cardQueue(ids, rec, T0);
    expect(q.slice(0, 2)).toEqual(['c9', 'c5']);
    expect(q.length).toBe(2 + 9); // one new card was already seen today
    expect(q).not.toContain('c2');
  });
});

describe('decks and lesson tools', () => {
  it('one card for each term, formula and explained concept', () => {
    const cards = refs.flatMap(cardsOf);
    expect(new Set(cards.map((c) => c.id)).size).toBe(cards.length);
    for (const r of refs)
      expect(cards.filter((c) => c.domain === r.id).length).toBe(
        r.terms.length + r.formulas.length + r.concepts.filter((c) => c.recall?.length).length,
      );
    for (const c of cards) expect(c.back.length + (c.tex ? 1 : 0), c.id).toBeGreaterThan(0);
  });
  it('reads the declared presets strictly', () => {
    expect(readTool('matrix2', '2, 1, -1, 3')).toEqual({ tool: 'matrix2', m: [2, 1, -1, 3] });
    expect(readTool('plot', 'a*x^2; a=1 -3:3; x -2:2; y 0:4')).toMatchObject({ x: [-2, 2], y: [0, 4] });
    expect(readTool('truth', 'A & B; !A')).toMatchObject({ tool: 'truth' });
    for (const [tool, p] of [
      ['matrix2', '1, 2, 3'],
      ['matrix2', '1, 2, 3, 40'],
      ['plot', 'a*x; a=9 -3:3'],
      ['plot', 'x; x 5:-5'],
      ['plot', 'alert(1)'],
      ['truth', 'A &'],
      ['truth', 'A; B; C; D; A'],
      ['other', '1'],
    ])
      expect(readTool(tool, p), `${tool} ${p}`).toBeNull();
  });
  it('inline markup: formulas, code and an escaped dollar sign; nothing is HTML', () => {
    expect(segments('a $x$ `b` \\$5')).toEqual([
      { k: 'text', s: 'a ' },
      { k: 'math', s: 'x' },
      { k: 'text', s: ' ' },
      { k: 'code', s: 'b' },
      { k: 'text', s: ' $5' },
    ]);
    expect(segments('<b>$x$</b>')![0]).toEqual({ k: 'text', s: '<b>' });
    expect(segments('$x')).toBeNull();
    expect(plainText('a $x$')).toBe('a x');
  });
});
