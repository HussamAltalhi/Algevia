// Algevia 4.0 Release Z (G02): notes of earlier versions stay as they are, links and tags have limits, and the text of a note is
// read as data, never as HTML.
import { describe, expect, it } from 'vitest';
import {
  cleanLink,
  contentOf,
  linkKey,
  linksOf,
  MAX_LINKS,
  MAX_NOTE,
  MAX_TAGS,
  noteAt,
  noteHref,
  noteFor,
  pinNote,
  readNote,
  readNotes,
  saveEdited,
  saveNote,
  splitTags,
  type Note,
  type NoteLink,
} from '../../src/learning/notes.ts';
import { MAX_FORMULAS, noteBlocks, safeHref, type NoteBlock, type Span } from '../../src/learning/notetext.ts';
import { getItem, listItems, putItem } from '../../src/learning/store.ts';
import { directionOf } from '../../src/ui/NoteText.tsx';

const T0 = Date.UTC(2026, 0, 5, 10);
const lesson = (n: number): NoteLink => ({
  type: 'lesson',
  id: `les-${n}`,
  title: { en: `Lesson ${n}`, ar: `درس ${n}` },
});
const stored = async (id: string) => (await getItem<Note>(id))!.data;

describe('notes', () => {
  it('a note of an earlier version is read as it is, and editing its text changes nothing else', async () => {
    const old: Note = {
      title: 'Cramer',
      text: '**not** formatted',
      link: { type: 'category', id: 'C04' },
      createdAt: T0,
    };
    await putItem({ id: 'note:OLD', kind: 'note', updatedAt: T0, data: old });
    expect(linksOf(await stored('note:OLD'))).toEqual([{ type: 'category', id: 'C04' }]);
    await saveNote({ title: 'Cramer', text: 'new' }, 'note:OLD', T0 + 1);
    expect(await stored('note:OLD')).toEqual({ ...old, text: 'new' });
  });
  it('one link that earlier versions know keeps their shape; more or newer ones use the list', async () => {
    const category: NoteLink = { type: 'category', id: 'C04' };
    const a = await saveNote({ title: 'a', text: '', links: [category] }, undefined, T0);
    expect(await stored(a)).toEqual({ title: 'a', text: '', link: category, createdAt: T0 });
    await saveNote({ title: 'a', text: '', links: [category, lesson(1), lesson(1)] }, a, T0 + 1);
    expect(await stored(a)).toEqual({ title: 'a', text: '', links: [category, lesson(1)], createdAt: T0 });
    await saveNote({ title: 'a', text: '', links: [] }, a, T0 + 2);
    expect(await stored(a)).toEqual({ title: 'a', text: '', createdAt: T0 });
  });
  it('what is not given stays: tags, links, pin and formatting survive a save from the exercise page', async () => {
    const id = await saveNote({ title: 'n', text: 'x', tags: ['Exam'], links: [lesson(2)], md: true }, undefined, T0);
    await pinNote(id, true, T0 + 1);
    await saveNote({ title: 'n', text: 'y' }, id, T0 + 2);
    expect(await stored(id)).toEqual({
      title: 'n',
      text: 'y',
      tags: ['Exam'],
      links: [lesson(2)],
      pinned: true,
      md: true,
      createdAt: T0,
    });
    await pinNote(id, false, T0 + 3);
    expect((await stored(id)).pinned).toBeUndefined();
  });
  it('tags: separated by commas of both scripts, without #, each once', () => {
    expect(splitTags(' #Exam, exam ، المحددات؛ row  steps ,, ')).toEqual(['Exam', 'المحددات', 'row steps']);
    expect(splitTags(Array.from({ length: 30 }, (_, i) => `t${i}`).join(','))).toHaveLength(MAX_TAGS);
  });
  it('the largest note fits a synchronised item (32 KiB), whatever the script', () => {
    const wide = '∀';
    const n = readNote({
      title: wide.repeat(500),
      text: wide.repeat(MAX_NOTE * 2),
      tags: Array.from({ length: 40 }, (_, i) => `${i}${wide.repeat(60)}`),
      links: Array.from({ length: 40 }, (_, i) => ({
        type: 'lesson',
        id: `les-${'x'.repeat(50)}${i}`,
        title: { en: wide.repeat(400), ar: wide.repeat(400) },
      })),
      pinned: true,
      md: true,
      createdAt: T0,
    })!;
    expect(n.links).toHaveLength(MAX_LINKS);
    expect(new TextEncoder().encode(JSON.stringify(n)).length).toBeLessThan(32 * 1024);
  });
  it('a value from outside becomes a clean note or none', () => {
    for (const bad of [null, 5, 'x', [], {}, { title: 1, text: '' }, { title: ' ', text: '' }])
      expect(readNote(bad)).toBeNull();
    expect(readNote({ title: 'a', text: 'b', html: '<b>', ref: { id: 'x' }, links: ['x', { type: 'url', href: 'https://x' }] })).toEqual({ title: 'a', text: 'b', createdAt: 0 }); // prettier-ignore
    expect(cleanLink({ type: 'lesson', id: '../x', title: { en: 'a', ar: 'b' } })).toBeUndefined();
    expect(cleanLink({ ...lesson(1), href: 'https://x' })).toEqual(lesson(1));
    expect(linkKey(lesson(1))).toBe('lesson:les-1');
  });
  it('a damaged note is left out and stays stored; what a newer version added to a note survives an edit', async () => {
    const odd: unknown[] = [null, 5, {}, { title: 1, text: 'x' }, { title: 'x' }, []];
    for (const [i, data] of odd.entries()) await putItem({ id: `note:BAD${i}`, kind: 'note', updatedAt: T0, data });
    const ref = { id: 'x', category: 'C04', subcategory: 's', difficulty: 1, fingerprint: 'f', generatorVersion: '1', source: 'corpus', datasetVersion: '1' } as const; // prettier-ignore
    const newer = { type: 'video', id: 'v1', start: 5 };
    const data = { title: 'n', text: 'x', links: [lesson(1), newer], tags: 'none', ref, createdAt: T0 };
    await putItem({ id: 'note:NEWER', kind: 'note', updatedAt: T0, data });
    const shown = readNotes(await listItems('note'));
    expect(shown.filter((n) => n.id.startsWith('note:BAD'))).toEqual([]);
    expect(shown.find((n) => n.id === 'note:NEWER')!.data).toMatchObject({ title: 'n', links: [lesson(1)] });
    expect((await noteFor(ref))!.id).toBe('note:NEWER');
    await pinNote('note:NEWER', true, T0 + 1);
    await saveNote({ title: 'n', text: 'y', links: [lesson(2)] }, 'note:NEWER', T0 + 2);
    expect(await stored('note:NEWER')).toEqual({ title: 'n', text: 'y', ref, links: [lesson(2), newer], pinned: true, createdAt: T0 }); // prettier-ignore
    for (const [i, bad] of odd.entries()) {
      expect((await getItem(`note:BAD${i}`))!.data).toEqual(bad);
      await pinNote(`note:BAD${i}`, true); // nothing happens
    }
  });
  it('an edit replaces only the note it began with; otherwise both stay', async () => {
    const id = await saveNote({ title: 'a', text: 'one', md: true }, undefined, T0);
    const base = contentOf(await stored(id));
    // pinning is no change of the content
    await pinNote(id, true, T0 + 1);
    expect(await saveEdited({ title: 'a', text: 'two', md: true }, id, base, T0 + 2)).toEqual({ id, copy: false });
    // the other tab, or another device, still has "one"
    const mine = await saveEdited({ title: 'a', text: 'three', md: true }, id, base, T0 + 3);
    expect(mine.copy).toBe(true);
    expect(mine.id).not.toBe(id);
    expect([(await stored(id)).text, (await stored(mine.id)).text]).toEqual(['two', 'three']);
    expect((await stored(id)).pinned).toBe(true);
    // both wrote the same: one note
    expect((await saveEdited({ title: 'a', text: 'two', md: true }, id, base, T0 + 4)).copy).toBe(false);
    // the note is gone
    const lost = await saveEdited({ title: 'a', text: 'four' }, 'note:GONE', base, T0 + 5);
    expect(lost.copy).toBe(true);
    expect((await stored(lost.id)).text).toBe('four');
    expect(await getItem('note:GONE')).toBeUndefined();
  });
  it('its address names it', () => {
    expect(noteAt(decodeURIComponent(noteHref('note:01JAB').split('n=')[1]!))).toBe('note:01JAB');
  });
});

/** What a reader sees; the address of a link counts too, because it is shown when one points at the link. */
const plain = (s: Span[]): string =>
  s
    .map((x) => {
      if (!('in' in x)) return x.s;
      const inside = plain(x.in);
      return x.k === 'link' && inside !== x.href ? inside + x.href : inside;
    })
    .join('');
const text = (b: NoteBlock[]): string =>
  b
    .map((x) =>
      x.k === 'list'
        ? x.items.map(plain).join('\n')
        : 'in' in x
          ? plain(x.in)
          : ('lang' in x ? `${x.lang}\n` : '') + x.s,
    )
    .join('\n');
const one = (s: string) => {
  const b = noteBlocks(s);
  expect(b).toHaveLength(1);
  return (b[0] as { in: Span[] }).in;
};

describe('the text of a note', () => {
  it('blocks', () => {
    const kinds = noteBlocks(
      ['# Title', 'first', 'second', '', '- a', '  more', '- b', '1. c', '٢. d', '> q', '> r', '```sql', '# no', '```', '$$ x^2 $$', '$$', 'y', '$$'].join('\n'), // prettier-ignore
    );
    expect(kinds).toEqual([
      { k: 'heading', level: 1, in: [{ k: 'text', s: 'Title' }] },
      { k: 'p', in: [{ k: 'text', s: 'first\nsecond' }] },
      { k: 'list', start: null, items: [[{ k: 'text', s: 'a\nmore' }], [{ k: 'text', s: 'b' }]] },
      { k: 'list', start: 1, items: [[{ k: 'text', s: 'c' }], [{ k: 'text', s: 'd' }]] },
      { k: 'quote', in: [{ k: 'text', s: 'q\nr' }] },
      { k: 'code', s: '# no', lang: 'sql' },
      { k: 'math', s: 'x^2' },
      { k: 'math', s: 'y' },
    ]);
  });
  it('words: bold, italic, code, formulas, links, one inside the other', () => {
    expect(one('**a *b*** and `**c**` $a*b*c$ \\*d\\*')).toEqual([
      {
        k: 'bold',
        in: [
          { k: 'text', s: 'a ' },
          { k: 'italic', in: [{ k: 'text', s: 'b' }] },
        ],
      },
      { k: 'text', s: ' and ' },
      { k: 'code', s: '**c**' },
      { k: 'text', s: ' ' },
      { k: 'math', s: 'a*b*c' },
      { k: 'text', s: ' *d*' },
    ]);
    expect(one('*a **b** c*')).toEqual([
      {
        k: 'italic',
        in: [
          { k: 'text', s: 'a ' },
          { k: 'bold', in: [{ k: 'text', s: 'b' }] },
          { k: 'text', s: ' c' },
        ],
      },
    ]);
    expect(one('[the *lesson*](#/learn?l=les-x) https://a.example/b.')).toEqual([
      { k: 'link', href: '#/learn?l=les-x', in: [{ k: 'text', s: 'the ' }, { k: 'italic', in: [{ k: 'text', s: 'lesson' }] }] },
      { k: 'text', s: ' ' },
      { k: 'link', href: 'https://a.example/b', in: [{ k: 'text', s: 'https://a.example/b' }] },
      { k: 'text', s: '.' },
    ]); // prettier-ignore
  });
  it('Arabic words that are joined to a bold one; an empty line in a quotation', () => {
    const bold = (s: string): Span => ({ k: 'bold', in: [{ k: 'text', s }] });
    expect(one('و**المصفوفة** ثم **كلمة**ها')).toEqual([
      { k: 'text', s: 'و' },
      bold('المصفوفة'),
      { k: 'text', s: ' ثم ' },
      bold('كلمة'),
      { k: 'text', s: 'ها' },
    ]);
    expect(one('**2*3** and *a*b*')).toEqual([
      bold('2*3'),
      { k: 'text', s: ' and ' },
      { k: 'italic', in: [{ k: 'text', s: 'a*b' }] },
    ]);
    expect(noteBlocks('> a\n>\n> b')).toEqual([{ k: 'quote', in: [{ k: 'text', s: 'a\n\nb' }] }]);
  });
  it('an address may hold brackets in pairs', () => {
    const href = 'https://a.example/Matrix_(mathematics)';
    expect(one(`[here](${href}) (see ${href}), ${href}.`)).toEqual([
      { k: 'link', href, in: [{ k: 'text', s: 'here' }] },
      { k: 'text', s: ' (see ' },
      { k: 'link', href, in: [{ k: 'text', s: href }] },
      { k: 'text', s: '), ' },
      { k: 'link', href, in: [{ k: 'text', s: href }] },
      { k: 'text', s: '.' },
    ]);
  });
  it('what is not formatting stays as it was typed', () => {
    for (const s of [
      '2 * 3 * 4',
      '2*3*4',
      'A*B = C*D',
      '2**3 + 2**4',
      '(a+b)*(c+d)*(e+f)',
      '|a|*|b|*|c|',
      'س*ص*ع',
      'x²*y²*z²',
      '>= 3',
      '>5',
      'a ** b',
      '$5 and $6',
      '`',
      '$',
      '**',
      '***',
      '[a](b)',
      '#tag',
      '-5',
      '3.14',
      'C:\\new\\dir',
    ])
      expect(text(noteBlocks(s)), s).toBe(s);
  });
  it('a list stands on the side of its first letter', () => {
    const dir = (s: string) => directionOf((noteBlocks(s)[0] as { items: Span[][] }).items);
    expect(dir('- 2 apples\n- تفاح')).toBe('ltr');
    expect(dir('- $x$ هو العدد\n- x is')).toBe('rtl');
    expect(dir('1. **«المصفوفة»**')).toBe('rtl');
    expect(dir('- 12\n- $a$')).toBeUndefined();
  });
  it('signs between formulas stay', () => {
    expect(text(noteBlocks('$x$*$y$*$z$'))).toBe('x*y*z');
  });
  it('only https and pages of this application can be linked', () => {
    for (const bad of [
      'javascript:alert(1)',
      'JaVaScRiPt:alert(1)',
      'data:text/html,x',
      'http://a.example',
      '//a.example',
      '/x',
      '#x',
      '#/learn?x="y"',
      'https://user@a.example/',
      'https://user:pw@a.example/',
      'https://a.example/<b>',
      'https://',
      'vbscript:x',
      'file:///c:/x',
      ' https://a.example',
    ]) {
      expect(safeHref(bad), bad).toBeNull();
      expect(JSON.stringify(noteBlocks(`[x](${bad})`)), bad).not.toContain('"href":"' + bad);
    }
    expect(safeHref('https://a.example/x?y=1#z')).toBe('https://a.example/x?y=1#z');
    expect(safeHref('#/learn?l=les-x&at=s1')).toBe('#/learn?l=les-x&at=s1');
  });
  it('HTML is text', () => {
    const s = '<img src=x onerror=alert(1)> <script>x</script> &lt;';
    expect(noteBlocks(s)).toEqual([{ k: 'p', in: [{ k: 'text', s }] }]);
  });
  it('a formula beyond the limits of the equation editor is shown as typed, and so are too many', () => {
    expect(one(`$\\def\\x{y}\\x$`)).toEqual([{ k: 'code', s: '\\def\\x{y}\\x' }]);
    expect(one(`$${'{'.repeat(60)}${'}'.repeat(60)}$`)[0]!.k).toBe('code');
    const many = one(Array.from({ length: MAX_FORMULAS + 20 }, () => '$x$').join(' '));
    expect(many.filter((x) => x.k === 'math')).toHaveLength(MAX_FORMULAS);
    expect(many.filter((x) => x.k === 'code')).toHaveLength(20);
  });
  it('no word of a note is lost, and hostile input is read quickly', () => {
    const pieces = [
      '*',
      '**',
      '`',
      '$',
      '$$',
      '[',
      '](',
      ')',
      '\\',
      '\n',
      '- ',
      '# ',
      '> ',
      '1. ',
      '```',
      ' ',
      'a',
      'ب',
      'https://a.b/',
    ];
    let seed = 7;
    const pick = () => pieces[(seed = (seed * 48271) % 2147483647) % pieces.length]!;
    for (let i = 0; i < 3000; i++) {
      const s = Array.from({ length: 1 + (i % 40) }, pick).join('');
      const letters = (x: string) => x.replace(/[^aب]/g, '');
      expect(letters(text(noteBlocks(s))), JSON.stringify(s)).toBe(letters(s));
    }
    const from = performance.now();
    for (const p of [
      '*a ',
      '**a ',
      '$',
      '`',
      '[',
      '[a](',
      '\\',
      '- ',
      '> ',
      '```\n',
      '*',
      '**a*',
      'https://',
      '$$\n',
      '1. x\n',
      'https://a.b/(',
      '[a](b(',
      'a*b',
    ])
      noteBlocks(p.repeat(Math.ceil(MAX_NOTE / p.length)).slice(0, MAX_NOTE));
    expect(performance.now() - from).toBeLessThan(1500);
  });
});
