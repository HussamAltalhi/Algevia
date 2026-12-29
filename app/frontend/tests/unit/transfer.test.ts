// Algevia 4.0 Release Z (G02): importing an exported workspace adds and updates, deletes nothing, and trusts nothing.
import { beforeEach, describe, expect, it } from 'vitest';
import { bookmarkItem } from './support/items.ts';
import { deleteItem, getItem, listItems, putItem, type PersonalItem } from '../../src/learning/store.ts';
import { applyTransfer, planTransfer, readWorkspace, TRANSFER_KINDS } from '../../src/learning/transfer.ts';
import { exportWorkspace } from '../../src/learning/workspace.ts';
import { saveNote } from '../../src/learning/notes.ts';
import { ImportError } from '../../src/data/io.ts';
import '../../src/i18n/notes.strings.ts';
import { translate } from '../../src/i18n/strings.ts';

const T0 = Date.UTC(2026, 0, 5, 10);
const NOW = T0 + 1e9;
const ref = {
  id: 'C04-L2-000001',
  category: 'C04',
  subcategory: 'limits',
  difficulty: 2,
  fingerprint: 'abc',
  generatorVersion: 'C04@1.0.0',
  source: 'corpus',
  datasetVersion: '2.1.0',
};
const item = (kind: string, id: string, data: unknown, updatedAt = T0): PersonalItem => ({ id, kind, updatedAt, data });
/** One valid entry of every kind, as this version writes it. */
const VALID: PersonalItem[] = [
  item('note', 'note:N1', { title: 'n', text: 't', tags: ['a'], md: true, createdAt: T0 }),
  item('collection', 'collection:C1', { name: 'c', refs: [ref], createdAt: T0 }),
  item('test-template', 'template:T1', {
    name: 'x',
    config: { categories: ['C04'], level: 'mixed', quantity: 10, source: 'corpus', timeLimitMin: 20 },
    createdAt: T0,
  }),
  item('review', 'review:C04-L2-000001|abc', { key: 'C04-L2-000001|abc', ref, flaggedAt: T0 }),
  item('pref', 'goals', { enabled: true, dailyQuestions: 10, weeklyMinutes: 120, streak: false }),
  bookmarkItem('lesson', 'les-x', T0),
  item('lesson', 'lesson:les-x', { openedAt: T0, lastAt: T0, checks: { q1: { ok: true, at: T0, tries: 1 } } }),
  item('card', 'card:trm-x', { reviews: [{ at: T0, g: 'good' }] }),
  item('diagnostic', 'diagnostic:D1', { path: 'pth-x', at: T0, answers: [] }),
  item('revision', 'revision:R1', {
    at: T0,
    minutes: 20,
    plan: { mistakes: [], checks: [], cards: [], recap: [], practice: [] },
    done: {},
    sessions: {},
    answers: [],
    cards: { again: 0, hard: 0, good: 0 },
  }),
  item('feedback', 'feedback:F1', {
    type: 'idea',
    area: '',
    title: '',
    text: 'x',
    status: 'open',
    priority: 'normal',
    createdAt: T0,
  }),
  item('custom-puzzle', 'custom-puzzle:P1', {
    title: 'mine',
    createdAt: T0,
    input: { kind: 'sudoku', size: 4, givens: Array<number>(16).fill(0) },
    ready: true,
    level: 1,
  }),
];
const file = (items: unknown[]) => JSON.stringify({ format: 'algevia-workspace', version: 1, exportedAt: '', items });

beforeEach(async () => {
  for (const i of await listItems()) await deleteItem(i.id);
});

describe('import of a workspace', () => {
  it('an export of this device comes back unchanged on another one, whatever its kinds', async () => {
    for (const i of VALID) await putItem(i);
    const text = JSON.stringify(await exportWorkspace());
    expect(new Set(VALID.map((i) => i.kind))).toEqual(new Set(TRANSFER_KINDS));
    const got = readWorkspace(text, NOW);
    expect(got.refused).toBe(0);
    expect(planTransfer(got.items, await listItems()).put).toEqual([]); // nothing to do here
    for (const i of VALID) await deleteItem(i.id);
    const plan = await applyTransfer(got.items);
    expect(plan.put).toHaveLength(VALID.length);
    // an own puzzle is a draft until its solution is proved again; everything else is the same
    for (const i of VALID.filter((x) => x.kind !== 'custom-puzzle')) expect(await getItem(i.id)).toEqual(i);
    expect((await getItem<{ ready: boolean }>('custom-puzzle:P1'))!.data.ready).toBe(false);
  });
  it('the later change stays, learning is joined, and what is only here is not touched', async () => {
    const mine = await saveNote({ title: 'only here', text: '' }, undefined, T0);
    await putItem(item('note', 'note:N1', { title: 'newer here', text: '', createdAt: T0 }, T0 + 5));
    await putItem(item('note', 'note:N2', { title: 'older here', text: '', createdAt: T0 }, T0));
    await putItem(
      item('lesson', 'lesson:les-x', {
        openedAt: T0 - 9,
        lastAt: T0 + 9,
        checks: { q2: { ok: false, at: T0, tries: 1 } },
      }),
    );
    const plan = await applyTransfer(
      readWorkspace(
        file([...VALID, item('note', 'note:N2', { title: 'newer there', text: '', createdAt: T0 }, T0 + 1)]),
        NOW,
      ).items,
    );
    expect(plan.counts.note).toEqual({ new: 0, updated: 1, same: 0, older: 1 });
    const title = async (id: string) => (await getItem<{ title: string }>(id))!.data.title;
    expect([await title(mine), await title('note:N1'), await title('note:N2')]).toEqual([
      'only here',
      'newer here',
      'newer there',
    ]);
    const lesson = (await getItem<{ openedAt: number; lastAt: number; checks: object }>('lesson:les-x'))!.data;
    expect([lesson.openedAt, lesson.lastAt, Object.keys(lesson.checks)]).toEqual([T0 - 9, T0 + 9, ['q1', 'q2']]);
    expect((await applyTransfer(readWorkspace(file(VALID), NOW).items)).put).toEqual([]); // a second time changes nothing
  });
  it('damaged, unknown and foreign entries are left out and counted', () => {
    const bad: unknown[] = [
      null,
      5,
      { id: 'note:x' },
      item('note', 'lesson:les-x', { title: 'a', text: '' }),
      item('note', 'note:<b>', { title: 'a', text: '' }),
      item('note', 'note:ok', { title: '', text: '' }),
      item('session', 'session:1', {}),
      item('__proto__', 'x', {}),
      item('toString', 'x', {}),
      item('pref', 'theme', { a: 1 }),
      item('bookmark', 'bookmark:lesson:les-y', { type: 'lesson', id: 'les-x', title: { en: 'a', ar: 'b' } }),
      item('review', 'review:other|key', { ref, flaggedAt: T0 }),
      item('collection', 'collection:1', { name: 'x', refs: 'all' }),
      item('test-template', 'template:1', { name: 'x', config: { categories: ['C99'], quantity: 5 } }),
      item('custom-puzzle', 'custom-puzzle:1', { title: 'x', input: { kind: 'sudoku', size: 9, givens: [1] } }),
      { ...VALID[0], updatedAt: 'now' },
    ];
    const got = readWorkspace(file([...bad, VALID[0]]), NOW);
    expect(got).toEqual({ items: [VALID[0]], refused: bad.length });
  });
  it('of an entry that stands twice in the file the later one stays, wherever it stands, and the other is counted', () => {
    const n = (title: string, at: number) => item('note', 'note:N1', { title, text: '', createdAt: T0 }, at);
    for (const list of [
      [n('late', T0 + 5), n('early', T0)],
      [n('early', T0), n('late', T0 + 5)],
    ]) {
      const got = readWorkspace(file(list), NOW);
      expect(got.refused).toBe(1);
      expect(got.items.map((i) => (i.data as { title: string }).title)).toEqual(['late']);
    }
  });
  it('a time in the future does not win for ever', () => {
    expect(readWorkspace(file([{ ...VALID[0], updatedAt: NOW * 2 }]), NOW).items[0]!.updatedAt).toBe(NOW);
  });
  it('every reason has a text of its own, with all its values filled in', () => {
    const texts = (code: string, params: Record<string, string | number>) =>
      (['en', 'ar'] as const).map((l) => translate(l, `tr.error.${code}`, params));
    const reasons = [
      '{}',
      '{"format":"algevia-workspace","version":2,"items":[]}',
      file(Array.from({ length: 20_001 }, () => null)),
    ].map((text) => {
      try {
        readWorkspace(text);
      } catch (e) {
        return e as ImportError;
      }
      throw new Error('not refused');
    });
    for (const e of [...reasons, new ImportError('tooLarge', '', { mb: 20 }), new ImportError('read' as never, '')])
      for (const text of texts(e.code, e.params)) expect(text).not.toMatch(/[{}]|tr\.error|undefined|algevia-batch/);
  });
  it('another file is refused with its reason', () => {
    const code = (text: string) => {
      try {
        readWorkspace(text);
        return null;
      } catch (e) {
        return (e as { code?: string }).code;
      }
    };
    expect(code('{')).toBe('format');
    expect(code('[]')).toBe('format');
    expect(code('{"format":"algevia-batch","items":[]}')).toBe('format');
    expect(code('{"format":"algevia-workspace","version":2,"items":[]}')).toBe('schemaVersion');
    expect(code(file(Array.from({ length: 20_001 }, () => null)))).toBe('tooMany');
  });
});
