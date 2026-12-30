// The notebook (Release B D-63, 4.0 Release Z G02, D-89): notes with links, tags and formatted text. It stands on My Workspace
// (#/workspace?n=<note>) and, as a dialog, on the pages a note can refer to.
import '../i18n/notes.strings.ts';
import { useEffect, useMemo, useReducer, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { Bold, Code, Heading, Italic, Link, List, Pin, Quote, Sigma } from 'lucide-react';
import {
  contentOf,
  linkKey,
  linksOf,
  MAX_LINKS,
  MAX_NAME,
  MAX_NOTE,
  NOTE_KIND,
  noteAt,
  noteHref,
  pinNote,
  saveEdited,
  saveNote,
  splitTags,
  thingKey,
  useNotes,
  type Note,
  type NoteItem,
  type NoteLink,
} from '../learning/notes.ts';
import { setLaunch } from '../learning/launch.ts';
import { resolveRef } from '../learning/record.ts';
import { deleteItem } from '../learning/store.ts';
import type { MathRef } from '../learning/types.ts';
import { stillHere } from './arrive.ts';
import { Btn, Card, DeleteButton, Field, focusIt, IconBtn, Select, Toggle, useT } from './kit.tsx';
import { catName, fmtDay } from './learning.tsx';
import { LinkChip, LinkPicker } from './notelinks.tsx';
import { NoteText } from './NoteText.tsx';
import { notify } from './overlay.tsx';
import { Alert, Pager, Tabs } from './parts.tsx';
import { normalizeText, search } from './search.ts';
import { keyOf } from './shortcuts.ts';
import { useHashValue } from './useHashParam.ts';

// ------------------------------------------------------------------ writing

interface Draft {
  title: string;
  text: string;
  tags: string;
  links: NoteLink[];
  md: boolean;
  /** the content of the note when writing began (contentOf); null for a new one */
  base: string | null;
}
/** What is being written survives a visit to another page (until the app is closed), by note or "new". */
const drafts = new Map<string, Draft>();
const NEW = 'new';

type Mark = { icon: typeof Bold; key: string; around?: [string, string]; line?: string; short?: string };
const MARKS: Mark[] = [
  { icon: Bold, key: 'bold', around: ['**', '**'], short: 'b' },
  { icon: Italic, key: 'italic', around: ['*', '*'], short: 'i' },
  { icon: Heading, key: 'heading', line: '## ' },
  { icon: List, key: 'list', line: '- ' },
  { icon: Quote, key: 'quote', line: '> ' },
  { icon: Code, key: 'code', around: ['`', '`'] },
  { icon: Sigma, key: 'math', around: ['$', '$'] },
  { icon: Link, key: 'link', around: ['[', '](https://)'] },
];

function NoteEditor({
  item,
  about,
  lost,
  onDone,
}: {
  item?: NoteItem;
  /** a new note begins with this link */
  about?: NoteLink;
  /** the draft of a note that is gone: it is saved as a new one */
  lost?: string;
  onDone: () => void;
}) {
  const t = useT();
  const key = lost ?? item?.id ?? (about ? `${NEW}:${linkKey(about)}` : NEW);
  const [d, setD] = useState<Draft>(
    () =>
      drafts.get(key) ?? {
        title: item?.data.title ?? '',
        text: item?.data.text ?? '',
        tags: (item?.data.tags ?? []).join(t.lang === 'ar' ? '، ' : ', '),
        links: item ? linksOf(item.data) : about ? [about] : [],
        md: item ? !!item.data.md : true,
        base: item ? contentOf(item.data) : null,
      },
  );
  const change = (p: Partial<Draft>) => {
    const next = { ...d, ...p };
    drafts.set(key, next);
    setD(next);
  };
  const close = () => {
    drafts.delete(key);
    onDone();
  };
  const [saving, setSaving] = useState<'no' | 'now' | 'failed'>('no');
  const save = async () => {
    setSaving('now');
    const { title, text, links, md } = d;
    const note = { title, text, links, md, tags: splitTags(d.tags), ref: item?.data.ref };
    try {
      if (!item || d.base === null) await saveNote(note);
      else if ((await saveEdited(note, item.id, d.base)).copy) notify(t('ws.savedCopy'));
      close();
    } catch {
      setSaving('failed'); // what was written stays in the editor
    }
  };
  const [view, setView] = useState<'write' | 'preview'>('write');
  const [begun] = useState(() => !drafts.has(key));
  const [adding, setAdding] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const put = (m: Mark) => {
    const el = area.current;
    if (!el) return;
    const [a, b] = [el.selectionStart, el.selectionEnd];
    const from = m.line ? el.value.lastIndexOf('\n', a - 1) + 1 : a;
    const chosen = el.value.slice(from, b);
    const [before, after] = m.around ?? ['', ''];
    const text = m.line ? chosen.replace(/^/gm, m.line) : before + chosen + after;
    if (el.value.length - chosen.length + text.length > MAX_NOTE) return;
    el.focus();
    el.setSelectionRange(from, b);
    // the browser's own way to type keeps "undo" working; without it the text is set
    if (!document.execCommand('insertText', false, text))
      flushSync(() => change({ text: el.value.slice(0, from) + text + el.value.slice(b) }));
    const at = m.line ? from + text.length : from + before.length;
    // at once: a frame later the writer may be somewhere else already, and what is typed would replace the word
    el.setSelectionRange(at, at + (m.line ? 0 : chosen.length));
  };
  const onKey = (e: KeyboardEvent) => {
    const pressed = keyOf(e.nativeEvent); // by the place of the key on a keyboard of another script
    const m = MARKS.find((k) => k.short && `mod+${k.short}` === pressed);
    if (!m || !d.md) return;
    e.preventDefault();
    put(m);
  };
  const full = d.links.length >= MAX_LINKS;
  const body = (
    <>
      {d.md && (
        <div className="flex flex-wrap gap-1" role="group" aria-label={t('note.md')}>
          {MARKS.map((m) => (
            <IconBtn key={m.key} label={t(`note.f.${m.key}`)} onClick={() => put(m)} data-testid={`note-f-${m.key}`}>
              <m.icon size={16} aria-hidden />
            </IconBtn>
          ))}
        </div>
      )}
      <textarea
        ref={area}
        dir="auto"
        className="focus-ring min-h-40 w-full rounded-md border border-control bg-surface p-2 text-sm"
        value={d.text}
        maxLength={MAX_NOTE}
        aria-label={t('ws.note')}
        onChange={(e) => change({ text: e.target.value })}
        onKeyDown={onKey}
        data-testid="note-body"
      />
      {d.md && (
        <p dir="ltr" className="text-start text-xs text-sub">
          {'## … · **…** · *…* · - … · 1. … · > … · `…` · $…$ · […](https://…)'}
        </p>
      )}
    </>
  );
  return (
    <div className="flex flex-col gap-2" data-testid="note-editor">
      <input
        className="focus-ring rounded-md border border-control bg-surface px-2 py-1.5 text-sm"
        value={d.title}
        maxLength={MAX_NAME}
        dir="auto"
        placeholder={t('ws.note.title')}
        aria-label={t('ws.note.title')}
        onChange={(e) => change({ title: e.target.value })}
        data-testid="note-title"
        ref={begun ? focusIt : undefined}
      />
      {d.md && (
        <Tabs
          items={[
            { id: 'write', label: t('note.write') },
            { id: 'preview', label: t('note.preview') },
          ]}
          value={view}
          onChange={setView}
          label={t('ws.note')}
          testId="note-view"
        />
      )}
      {d.md && view === 'preview' ? (
        <div className="min-h-40 rounded-md border border-line p-2" data-testid="note-preview">
          <NoteText text={d.text} md />
        </div>
      ) : (
        body
      )}
      <Field label={t('note.tags')}>
        <input
          className="focus-ring rounded-md border border-control bg-surface px-2 py-1.5"
          value={d.tags}
          maxLength={300}
          dir="auto"
          onChange={(e) => change({ tags: e.target.value })}
          data-testid="note-tags"
        />
      </Field>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-sub">{t('ws.link')}</span>
        {d.links.map((l) => (
          <LinkChip key={linkKey(l)} link={l} onRemove={() => change({ links: d.links.filter((k) => k !== l) })} />
        ))}
        {full ? (
          <span className="text-xs text-sub">{t('note.link.full', { n: MAX_LINKS })}</span>
        ) : (
          <Btn onClick={() => setAdding(!adding)} aria-expanded={adding} data-testid="note-link-add">
            {t(adding ? 'note.link.close' : 'note.link.add')}
          </Btn>
        )}
      </div>
      {adding && !full && (
        <LinkPicker
          onPick={(l) => {
            if (!d.links.some((k) => linkKey(k) === linkKey(l))) change({ links: [...d.links, l] });
            setAdding(false);
          }}
          onClose={() => setAdding(false)}
        />
      )}
      <Toggle checked={d.md} onChange={(md) => change({ md })} label={t('note.md')} />
      {saving === 'failed' && <Alert tone="danger">{t('ws.notSaved')}</Alert>}
      <div className="flex flex-wrap items-center gap-2">
        <Btn
          variant="primary"
          disabled={saving === 'now' || (!d.title.trim() && !d.text.trim())}
          onClick={() => void save()}
          data-testid="note-save-ws"
        >
          {t('ws.save')}
        </Btn>
        <Btn variant="ghost" onClick={close}>
          {t('practice.cancel')}
        </Btn>
        <span className="text-xs text-sub" dir="ltr">{`${d.text.length} / ${MAX_NOTE}`}</span>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ reading

/** The exercise a note is about, by its category and identifier. A press opens the exercise itself. */
function AboutExercise({ r, named }: { r: MathRef; named: boolean }) {
  const t = useT();
  const [problem, setProblem] = useState<string | null>(null);
  const open = async () => {
    const here = stillHere();
    const got = await resolveRef(r);
    if (!here()) return;
    if (!got.ex) return setProblem(got.reason === 'offline' ? 'history.offline' : 'history.missing');
    setLaunch({ activity: 'practice', exercises: [got.ex] });
    location.hash = /^CS\d/.test(r.category) ? '#/cs' : '#/math';
  };
  return (
    <>
      <button
        type="button"
        onClick={() => void open()}
        aria-label={t('note.exercise', { name: `${catName(t, r.category)}, ${r.id}` })}
        className="focus-ring rounded text-xs underline"
        data-testid="note-ref"
      >
        {catName(t, r.category)}
        {!named && (
          <>
            {' · '}
            <code>{r.id}</code>
          </>
        )}
      </button>
      {problem && (
        <span role="status" className="text-xs text-sub">
          {t(problem)}
        </span>
      )}
    </>
  );
}

const long = (n: Note) => n.text.length > 700 || n.text.split('\n').length > 14;
/** One note as it is read. `open`: shown in full from the start. */
function NoteView({
  item,
  open = false,
  onTag,
  onEdit,
  actions,
}: {
  item: NoteItem;
  open?: boolean;
  onTag?: (tag: string) => void;
  onEdit: () => void;
  actions: ReactNode;
}) {
  const t = useT();
  const n = item.data;
  const [all, setAll] = useState(open);
  const links = linksOf(n);
  const cut = long(n) && !all;
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <h3 className="min-w-0 font-semibold [overflow-wrap:anywhere]" dir="auto">
          {n.title || '—'}
        </h3>
        {n.ref && <AboutExercise r={n.ref} named={n.title === n.ref.id} />}
        <span className="text-xs text-sub">{fmtDay(t, item.updatedAt)}</span>
        <span className="ms-auto flex flex-wrap items-center gap-1">
          {drafts.has(item.id) && (
            <span className="text-xs text-warning" data-testid="note-draft">
              {t('note.draft')}
            </span>
          )}
          <Btn variant="ghost" onClick={onEdit} data-testid="note-edit">
            {t('ws.edit')}
          </Btn>
          {actions}
        </span>
      </div>
      {(links.length > 0 || n.tags) && (
        <div className="mt-1 flex flex-wrap items-center gap-1.5">
          {links.map((l) => (
            <LinkChip key={linkKey(l)} link={l} />
          ))}
          {n.tags?.map((tag) =>
            onTag ? (
              <button
                key={tag}
                type="button"
                onClick={() => onTag(tag)}
                className="focus-ring rounded-full border border-control px-2 py-0.5 text-xs"
                data-testid="note-tag"
              >
                <bdi>{`#${tag}`}</bdi>
              </button>
            ) : (
              <span key={tag} className="rounded-full border border-line px-2 py-0.5 text-xs">
                <bdi>{`#${tag}`}</bdi>
              </span>
            ),
          )}
        </div>
      )}
      {n.text && (
        <div className={`mt-1 ${cut ? 'max-h-48 overflow-hidden' : ''}`} inert={cut}>
          <NoteText text={n.text} md={n.md} />
        </div>
      )}
      {long(n) && (
        <button
          type="button"
          onClick={() => setAll(!all)}
          aria-expanded={all}
          className="focus-ring mt-1 rounded text-sm text-accent underline underline-offset-2"
          data-testid="note-more"
        >
          {t(all ? 'note.less' : 'note.more')}
        </button>
      )}
    </>
  );
}

const PAGE = 20;
const ORDERS = ['changed', 'created', 'title'] as const;
type Order = (typeof ORDERS)[number];
const sameTag = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

function Notes({ all, asked }: { all: NoteItem[]; asked: string | null }) {
  const t = useT();
  const [editing, setEditing] = useState<string | null>(() => (drafts.has(NEW) ? NEW : null));
  const [q, setQ] = useState('');
  const [tag, setTag] = useState('');
  const [order, setOrder] = useState<Order>('changed');
  const [, again] = useReducer((n: number) => n + 1, 0);
  const tags = useMemo(() => {
    const first = new Map<string, string>();
    for (const n of all)
      for (const x of n.data.tags ?? []) if (!first.has(x.toLowerCase())) first.set(x.toLowerCase(), x);
    return [...first.values()].sort((a, b) => a.localeCompare(b, t.lang));
  }, [all, t.lang]);
  // a tag that no note has any more filters nothing
  const chosen = tags.find((x) => sameTag(x, tag)) ?? '';
  const entries = useMemo(
    () =>
      all.map(({ id, data }) => ({
        id,
        title: data.title,
        group: '',
        href: '',
        also: [],
        note: data.tags?.join(' '),
        text: data.text,
      })),
    [all],
  );
  const result = useMemo(() => (normalizeText(q) ? search(entries, q) : null), [entries, q]);
  const list = useMemo(() => {
    const found = result && new Set(result.hits.map((h) => h.id));
    const names = new Intl.Collator(t.lang);
    return all
      .filter((n) => (!found || found.has(n.id)) && (!chosen || n.data.tags?.some((x) => sameTag(x, chosen))))
      .sort(
        (a, b) =>
          Number(!!b.data.pinned) - Number(!!a.data.pinned) ||
          (order === 'title'
            ? names.compare(a.data.title, b.data.title)
            : order === 'created'
              ? b.data.createdAt - a.data.createdAt
              : b.updatedAt - a.updatedAt),
      );
  }, [all, result, chosen, order, t.lang]);
  // what was being written for a note that was deleted elsewhere
  const lost = [...drafts.keys()].filter((k) => k.startsWith(`${NOTE_KIND}:`) && !all.some((n) => n.id === k));
  const place = list.findIndex((n) => n.id === asked);
  const [page, setPage] = useState(() => (place < 0 ? 0 : Math.floor(place / PAGE)));
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  const at = Math.min(page, pages - 1);
  const goal = useRef<HTMLLIElement>(null);
  useEffect(() => {
    // the note named in the address, once: this part is mounted again when the address names another one
    goal.current?.scrollIntoView({ block: 'center' });
    goal.current?.focus({ preventScroll: true });
  }, []);
  const filter = (f: () => void) => {
    f();
    setPage(0);
  };
  return (
    <>
      {lost.map((k) => (
        <div key={k} className="mb-4 flex flex-col gap-2" data-testid="note-lost">
          <Alert tone="warning">{t('note.lost')}</Alert>
          <NoteEditor lost={k} onDone={again} />
        </div>
      ))}
      {editing === NEW ? (
        <NoteEditor onDone={() => setEditing(null)} />
      ) : (
        <Btn onClick={() => setEditing(NEW)} data-testid="ws-new-note">
          {t('ws.note.new')}
        </Btn>
      )}
      {all.length === 0 ? (
        <p className="mt-2 text-sm text-sub">{t('ws.notes.none')}</p>
      ) : (
        <>
          {(all.length > 1 || q) && (
            <div className="mt-3 flex flex-wrap items-end gap-3">
              <Field label={t('note.search')} className="w-full sm:w-64">
                <input
                  type="search"
                  value={q}
                  onChange={(e) => filter(() => setQ(e.target.value))}
                  className="focus-ring rounded-md border border-control bg-surface px-2.5 py-1.5"
                  data-testid="note-search"
                />
              </Field>
              {tags.length > 0 && (
                <Field label={t('note.tag')}>
                  <Select
                    value={chosen}
                    onChange={(e) => filter(() => setTag(e.target.value))}
                    data-testid="note-tag-filter"
                  >
                    <option value="">{t('note.tag.all')}</option>
                    {tags.map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </Select>
                </Field>
              )}
              <Field label={t('note.order')}>
                <Select
                  value={order}
                  onChange={(e) => filter(() => setOrder(e.target.value as Order))}
                  data-testid="note-order"
                >
                  {ORDERS.map((o) => (
                    <option key={o} value={o}>
                      {t(`note.order.${o}`)}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          )}
          {result?.near && list.length > 0 && (
            <p role="status" className="mt-2 text-sm text-sub">
              {t('search.near')}
            </p>
          )}
          {list.length === 0 && (
            <p role="status" className="mt-2 text-sm text-sub">
              {t('note.noMatch')}
            </p>
          )}
          <ul className="mt-3 flex flex-col gap-2">
            {list.slice(at * PAGE, (at + 1) * PAGE).map((n) => (
              <li
                key={n.id}
                ref={n.id === asked ? goal : undefined}
                tabIndex={-1}
                className="focus-ring rounded-md border border-line p-2"
                data-testid="note"
                data-note={n.id}
              >
                {editing === n.id ? (
                  <NoteEditor item={n} onDone={() => setEditing(null)} />
                ) : (
                  <NoteView
                    item={n}
                    open={n.id === asked}
                    onTag={(x) => filter(() => setTag(x))}
                    onEdit={() => setEditing(n.id)}
                    actions={
                      <>
                        <IconBtn
                          label={t('note.pin', { name: n.data.title || '—' })}
                          aria-pressed={!!n.data.pinned}
                          onClick={() => void pinNote(n.id, !n.data.pinned)}
                          className={n.data.pinned ? 'text-accent' : ''}
                          data-testid="note-pin"
                        >
                          <Pin size={16} fill={n.data.pinned ? 'currentColor' : 'none'} aria-hidden />
                        </IconBtn>
                        <DeleteButton
                          onDelete={() => {
                            drafts.delete(n.id);
                            void deleteItem(n.id);
                          }}
                          testId="note-delete"
                        />
                      </>
                    }
                  />
                )}
              </li>
            ))}
          </ul>
          {pages > 1 && <Pager page={at} pages={pages} onPage={setPage} className="mt-3" />}
        </>
      )}
    </>
  );
}
export function Notebook() {
  const t = useT();
  const items = useNotes();
  const n = useHashValue('n');
  const asked = n && noteAt(n);
  return (
    <Card title={t('ws.notes')} id="ws-notes">
      {items && <Notes key={asked ?? ''} all={items} asked={asked} />}
    </Card>
  );
}

/** The notes that refer to one thing, and a new one that does. */
export default function NotesAbout({ link }: { link: NoteLink }) {
  const t = useT();
  const mine = useNotes()?.filter((n) => linksOf(n.data).some((l) => thingKey(l) === thingKey(link)));
  const [chosen, setEditing] = useState<string | null>();
  if (!mine) return null;
  const sorted = mine.sort((a, b) => b.updatedAt - a.updatedAt);
  // the first thing to do here: read what there is, or write the first note
  const editing =
    chosen === undefined ? (sorted.length && !drafts.has(`${NEW}:${linkKey(link)}`) ? null : NEW) : chosen;
  return (
    <div className="flex flex-col gap-3">
      {editing === NEW ? (
        <NoteEditor about={link} onDone={() => setEditing(null)} />
      ) : (
        <Btn className="self-start" onClick={() => setEditing(NEW)} data-testid="note-new">
          {t('ws.note.new')}
        </Btn>
      )}
      <ul className="flex flex-col gap-2">
        {sorted.map((n) => (
          <li key={n.id} className="rounded-md border border-line p-2" data-testid="note" data-note={n.id}>
            {editing === n.id ? (
              <NoteEditor item={n} onDone={() => setEditing(null)} />
            ) : (
              <NoteView
                item={n}
                onEdit={() => setEditing(n.id)}
                actions={
                  <a href={noteHref(n.id)} className="focus-ring rounded px-1 text-sm text-accent underline">
                    {t('note.open')}
                  </a>
                }
              />
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
