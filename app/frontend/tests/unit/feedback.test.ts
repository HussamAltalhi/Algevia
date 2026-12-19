// Release H (D-63, D-70): the personal feedback notebook — notes are local, never synchronised, exportable.
import { describe, expect, it } from 'vitest';
import { ITEM_KINDS } from '../../src/cloud/protocol.ts';
import {
  FEEDBACK_KIND,
  FEEDBACK_MAX_TEXT,
  addFeedback,
  feedbackJson,
  feedbackMarkdown,
  listFeedback,
  newFeedbackId,
  normalizeNote,
  removeFeedback,
  setFeedbackStatus,
  filterNotes,
  updateFeedback,
  type FeedbackItem,
  type FeedbackStatus,
} from '../../src/learning/feedback.ts';
import { listItems, putItem } from '../../src/learning/store.ts';
import { ROUTES } from '../../src/ui/nav.ts';

const labels = {
  title: 'Feedback notebook',
  exported: 'Exported',
  edited: 'edited',
  status: (s: string) => ({ open: 'Open', in_progress: 'In progress', done: 'Resolved', deferred: 'Deferred' })[s]!,
  priority: (p: string) => (p === 'normal' ? '' : `${p} priority`),
  none: 'No notes',
  type: (t: string) => t.toUpperCase(),
  area: (a: string) => a || 'whole app',
};
const item = (n: number, status: FeedbackStatus, text = `note ${n}`): FeedbackItem => ({
  id: `feedback:${n}`,
  kind: FEEDBACK_KIND,
  updatedAt: n,
  data: { type: 'idea', area: '', title: '', text, status, priority: 'normal', createdAt: n },
});

describe('feedback notebook (Release H, D-70)', () => {
  it('is never a synchronised kind: notes stay on the device', () => {
    expect((ITEM_KINDS as readonly string[]).includes(FEEDBACK_KIND)).toBe(false);
  });

  it('normalises stored notes and refuses empty text', () => {
    expect(normalizeNote(null)).toBeNull();
    expect(normalizeNote({ text: '   ' })).toBeNull();
    const n = normalizeNote({ text: ' x ', type: 'nope', status: 'weird', area: 'Bad Area!', extra: 1 }, 5);
    expect(n).toEqual({
      type: 'other',
      area: '',
      title: '',
      text: 'x',
      status: 'open',
      priority: 'normal',
      createdAt: 5,
    });
    expect(normalizeNote({ text: 'a'.repeat(FEEDBACK_MAX_TEXT + 50) })!.text).toHaveLength(FEEDBACK_MAX_TEXT);
    // a note stored by Release H (no title, priority or editedAt) keeps every value it had
    expect(normalizeNote({ text: 'ok', type: 'bug', area: 'logic', status: 'done', createdAt: 9 })).toEqual({
      type: 'bug',
      area: 'logic',
      title: '',
      text: 'ok',
      status: 'done',
      priority: 'normal',
      createdAt: 9,
    });
  });

  it('makes distinct ids that sort by time', () => {
    const ids = new Set(Array.from({ length: 500 }, () => newFeedbackId(1000)));
    expect(ids.size).toBe(500);
    expect(newFeedbackId(1000) < newFeedbackId(2000)).toBe(true);
    for (const id of ids) expect(id).toMatch(/^feedback:[0-9a-z]+-[0-9a-z]{6}$/);
  });

  it('adds, completes, reopens and deletes a note in the local store', async () => {
    const a = await addFeedback({ type: 'bug', area: 'logic', text: 'Kakuro hint' }, 100);
    expect(a).not.toBeNull();
    expect(await addFeedback({ type: 'idea', area: '', text: '  ' })).toBeNull();
    let l = await listFeedback();
    expect(l.find((x) => x.id === a!.id)?.data.status).toBe('open');
    await setFeedbackStatus(a!, 'done', 200);
    l = await listFeedback();
    expect(l.find((x) => x.id === a!.id)?.data).toMatchObject({ status: 'done', createdAt: 100 });
    await removeFeedback(a!.id);
    expect((await listFeedback()).some((x) => x.id === a!.id)).toBe(false);
  });

  it('skips stored items that are not valid notes', async () => {
    await putItem({ id: 'feedback:broken', kind: FEEDBACK_KIND, updatedAt: 1, data: { text: 42 } });
    expect((await listItems(FEEDBACK_KIND)).some((i) => i.id === 'feedback:broken')).toBe(true);
    expect((await listFeedback()).some((i) => i.id === 'feedback:broken')).toBe(false);
    await removeFeedback('feedback:broken');
  });

  it('exports JSON newest first with ids', () => {
    const x = feedbackJson([item(1, 'open'), item(3, 'done'), item(2, 'open')], Date.UTC(2026, 11, 19));
    expect(x.format).toBe('algevia-feedback');
    expect(x.exportedAt).toBe('2026-12-19T00:00:00.000Z');
    expect(x.notes.map((n) => n.id)).toEqual(['feedback:3', 'feedback:2', 'feedback:1']);
  });

  it('exports Markdown with open notes first and every text line quoted', () => {
    const md = feedbackMarkdown(
      [item(1, 'done'), item(2, 'open', '# not a heading\n- not a list')],
      labels,
      Date.UTC(2026, 11, 19, 8, 30),
    );
    expect(md.startsWith('# Feedback notebook\n\nExported: 2026-12-19 08:30 UTC')).toBe(true);
    expect(md.indexOf('## Open (1)')).toBeLessThan(md.indexOf('## Resolved (1)'));
    expect(md).toContain('## In progress (0)');
    expect(md).toContain('## Deferred (0)');
    expect(md).toContain('> # not a heading\n> - not a list');
    // the only headings are the document's own: title, four statuses, two notes
    expect(md.split('\n').filter((l) => l.startsWith('#'))).toHaveLength(7);
    expect(feedbackMarkdown([], labels)).toContain('_No notes_');
  });

  it('edits a saved note: id and creation time stay, editedAt marks content changes only (D-75)', async () => {
    const a = (await addFeedback({ type: 'idea', area: '', text: 'first', title: 'T', priority: 'high' }, 100))!;
    expect(a.data).toMatchObject({ title: 'T', priority: 'high', status: 'open' });
    expect(a.data.editedAt).toBeUndefined();
    const s = (await updateFeedback(a, { status: 'in_progress' }, 150))!;
    expect(s.data.editedAt).toBeUndefined(); // a status change is not an edit of the note
    const e = (await updateFeedback(s, { text: '  second\n', title: '  New   title ', type: 'puzzle' }, 200))!;
    expect(e.id).toBe(a.id);
    expect(e.data).toMatchObject({
      text: 'second',
      title: 'New title',
      type: 'puzzle',
      status: 'in_progress',
      priority: 'high',
      createdAt: 100,
      editedAt: 200,
    });
    expect(await updateFeedback(e, { text: '   ' }, 300)).toBeNull(); // empty text: nothing saved
    const stored = (await listFeedback()).find((x) => x.id === a.id)!;
    expect(stored.data).toMatchObject({ text: 'second', editedAt: 200 });
    await removeFeedback(a.id);
  });

  it('filters by status, type and page, and searches title and text across Arabic letter forms (D-75)', () => {
    const n = (id: number, data: Partial<FeedbackItem['data']>): FeedbackItem => ({
      ...item(id, 'open'),
      data: { ...item(id, 'open').data, ...data },
    });
    const list = [
      n(1, { title: 'Kakuro hint', type: 'puzzle', area: 'logic' }),
      n(2, { text: 'إعادة بناء اللغز بطيئة', type: 'performance', status: 'deferred' }),
      n(3, { text: 'PDF margins', type: 'printing', area: 'workbook', status: 'in_progress' }),
    ];
    const q = { status: 'all' as const, type: 'all' as const, area: 'all', search: '' };
    expect(filterNotes(list, q)).toHaveLength(3);
    expect(filterNotes(list, { ...q, search: 'KAKURO' }).map((x) => x.id)).toEqual(['feedback:1']);
    expect(filterNotes(list, { ...q, search: 'اعاده اللغز' }).map((x) => x.id)).toEqual(['feedback:2']);
    expect(filterNotes(list, { ...q, search: 'pdf hint' })).toEqual([]); // every word must occur
    expect(filterNotes(list, { ...q, status: 'in_progress' }).map((x) => x.id)).toEqual(['feedback:3']);
    expect(filterNotes(list, { ...q, type: 'puzzle' }).map((x) => x.id)).toEqual(['feedback:1']);
    expect(filterNotes(list, { ...q, area: '' }).map((x) => x.id)).toEqual(['feedback:2']);
  });

  it('keeps every earlier route and adds the notebook', () => {
    for (const r of [
      'dashboard',
      'math',
      'mixed',
      'cs',
      'viz',
      'smart',
      'review',
      'sudoku',
      'crosswords',
      'wordsearch',
      'logic',
      'workbook',
      'performance',
      'history',
      'workspace',
      'favorites',
      'settings',
      'typography',
    ])
      expect(ROUTES).toContain(r);
    expect(ROUTES).toContain('feedback');
    expect(new Set(ROUTES).size).toBe(ROUTES.length);
  });
});
