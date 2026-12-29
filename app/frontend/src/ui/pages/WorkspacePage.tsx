// Algevia 3.0 Release B (D-63): My Workspace — the owner's collections of exercises, notes and test templates, a
// summary of goals, and an export of every personal item. Items live in algevia-results ("items" store) and sync
// only when the owner chose "Also sync my workspace". Exercises are kept as references and re-read when practised.
import { useState, type MouseEvent } from 'react';
import { Download, Play, ClipboardList } from 'lucide-react';
import type { Exercise } from '../../core/types.ts';
import { download } from '../../data/io.ts';
import { setLaunch } from '../../learning/launch.ts';
import { resolveRef } from '../../learning/record.ts';
import { exerciseKey } from '../../learning/review.ts';
import { useItems, type PersonalItem } from '../../learning/store.ts';
import { loadTest } from '../../learning/tests.ts';
import type { MathRef, TestConfig } from '../../learning/types.ts';
import {
  COLLECTION_KIND,
  createCollection,
  deleteWorkspaceItem,
  exportWorkspace,
  MAX_COLLECTION,
  MAX_NOTE,
  NOTE_KIND,
  removeFromCollection,
  renameCollection,
  saveNote,
  TEMPLATE_KIND,
  templateConfig,
  type Collection,
  type Note,
  type NoteLink,
  type TestTemplate,
} from '../../learning/workspace.ts';
import { ALL_CATEGORIES } from '../../engines/math/registry.ts';
import { queueCounts } from '../../learning/review.ts';
import { useFavorites } from '../../settings/store.ts';
import { activityName, ContinueList, sessionLine } from '../continue.tsx';
import { UnfinishedPuzzles } from '../resume.tsx';
import { useLearning } from '../learning.tsx';
import { GOALS_ID, normalizeGoals, type Goals } from '../../learning/daily.ts';
import { Btn, Card, DeleteButton, LevelBadge, useT } from '../kit.tsx';
import { PageHeader } from '../parts.tsx';
import { catName, fmtDay, startPractice } from '../learning.tsx';
import { logicAddress } from '../nav.ts';

/** Exercises of a list of references (those that cannot be read now are counted, not shown). */
async function resolveAll(refs: MathRef[]): Promise<{ exercises: Exercise[]; missing: number }> {
  const exercises: Exercise[] = [];
  let missing = 0;
  for (const r of refs) {
    const got = await resolveRef(r);
    if (got.ex) exercises.push(got.ex);
    else missing++;
  }
  return { exercises, missing };
}

function openTest(exercises: Exercise[], config: TestConfig, counts?: number[]) {
  setLaunch({ activity: 'test', exercises, config, counts });
  location.hash = '#/math';
}

function startTest(exercises: Exercise[]) {
  if (!exercises.length) return;
  const categories = [...new Set(exercises.map((e) => e.category))];
  setLaunch({
    activity: 'test',
    exercises,
    config: { categories, level: 'mixed', quantity: exercises.length, source: 'corpus', seed: String(Date.now()) },
  });
  location.hash = '#/math';
}

function CollectionCard({ item }: { item: PersonalItem<Collection> }) {
  const t = useT();
  const c = item.data;
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(c.name);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (how: 'practice' | 'test') => {
    setBusy(true);
    setMsg(null);
    const { exercises, missing } = await resolveAll(c.refs);
    setBusy(false);
    if (missing) setMsg(t('ws.missing', { n: missing }));
    if (!exercises.length) return;
    if (how === 'practice') startPractice(exercises, { kind: 'collection' });
    else startTest(exercises);
  };
  return (
    <li className="rounded-md border border-line p-2" data-testid="collection">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="focus-ring font-semibold underline-offset-2 hover:underline"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          data-testid="collection-name"
        >
          {c.name}
        </button>
        <span className="text-xs text-sub">{t('ws.count', { n: c.refs.length, max: MAX_COLLECTION })}</span>
        <span className="ms-auto flex flex-wrap gap-1">
          <Btn onClick={() => void run('practice')} disabled={busy || !c.refs.length} data-testid="collection-practice">
            <Play size={14} aria-hidden /> {t('ws.practise')}
          </Btn>
          <Btn onClick={() => void run('test')} disabled={busy || !c.refs.length} data-testid="collection-test">
            <ClipboardList size={14} aria-hidden /> {t('ws.test')}
          </Btn>
        </span>
      </div>
      {msg && (
        <p className="mt-1 text-xs text-sub" role="status">
          {msg}
        </p>
      )}
      {open && (
        <div className="mt-2 flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <input
              className="focus-ring h-8 w-56 rounded-md border border-control bg-surface px-2 text-sm"
              value={name}
              maxLength={80}
              aria-label={t('ws.rename')}
              onChange={(e) => setName(e.target.value)}
            />
            <Btn onClick={() => void renameCollection(item.id, name)}>{t('ws.rename')}</Btn>
            <DeleteButton onDelete={() => void deleteWorkspaceItem(item.id)} testId="collection-delete" />
          </div>
          {c.refs.length === 0 ? (
            <p className="text-xs text-sub">{t('ws.collection.empty')}</p>
          ) : (
            <ul className="flex flex-col gap-1 text-sm">
              {c.refs.map((r) => (
                <li key={exerciseKey(r)} className="flex flex-wrap items-center gap-2" data-testid="collection-ref">
                  <code className="text-xs text-sub">{r.id}</code>
                  <span>{catName(t, r.category)}</span>
                  <LevelBadge level={r.difficulty} />
                  <Btn variant="ghost" className="ms-auto" onClick={() => void removeFromCollection(item.id, r)}>
                    {t('ws.remove')}
                  </Btn>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </li>
  );
}

/** Saved logic puzzle configurations and workbook templates live in LocalStorage (their pages own them). */
function readStored(key: string): unknown[] {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
type PuzzleConfig = Parameters<typeof logicAddress>[0];
const savedPuzzles = () =>
  readStored('algevia.logic.saved').filter(
    (c): c is PuzzleConfig =>
      !!c &&
      typeof c === 'object' &&
      typeof (c as PuzzleConfig).kind === 'string' &&
      typeof (c as PuzzleConfig).seed === 'string',
  );
const LANGUAGE = { ar: 'العربية', en: 'English' } as const;
/** What a puzzle is called in a note: type, level, the language of a puzzle with words, and seed. */
const configText = (t: ReturnType<typeof useT>, c: PuzzleConfig) =>
  [activityName(t, c.kind), `${t('common.level')} ${c.level}`, c.lang && LANGUAGE[c.lang], `\u2066${c.seed}\u2069`]
    .filter(Boolean)
    .join(' · ');

function linkKey(l: NoteLink | null): string {
  if (!l) return '';
  return l.type === 'category' ? `c|${l.id}` : l.type === 'session' ? `s|${l.id}` : `p|${logicAddress(l)}`;
}

/** Release N (D-76): what a note refers to, shown on the note (a link where there is a page to open). */
function LinkChip({ link }: { link: NoteLink }) {
  const t = useT();
  const cls = 'rounded bg-accent/10 px-1.5 py-0.5 text-xs text-accent';
  if (link.type === 'category')
    return (
      <span className={cls} data-testid="note-link">
        {`${link.id} · ${catName(t, link.id)}`}
      </span>
    );
  if (link.type === 'session')
    return (
      <a href="#/history" className={`${cls} focus-ring underline`} data-testid="note-link">
        {link.label}
      </a>
    );
  return (
    <a href={logicAddress(link)} className={`${cls} focus-ring underline`} data-testid="note-link">
      {configText(t, link)}
    </a>
  );
}

function NoteEditor({ item, onDone }: { item?: PersonalItem<Note>; onDone: () => void }) {
  const t = useT();
  const data = useLearning();
  const [title, setTitle] = useState(item?.data.title ?? '');
  const [text, setText] = useState(item?.data.text ?? '');
  const [link, setLink] = useState<NoteLink | null>(item?.data.link ?? null);
  const [puzzles] = useState(savedPuzzles);
  const recent = (data?.sessions ?? []).filter((s) => s.status !== 'abandoned').slice(0, 20);
  const options: { key: string; label: string; link: NoteLink }[] = [
    ...ALL_CATEGORIES.map((c) => ({
      key: `c|${c.id}`,
      label: `${t('common.category')}: ${c.id} · ${catName(t, c.id)}`,
      link: { type: 'category' as const, id: c.id },
    })),
    ...recent.map((s) => {
      const label = sessionLine(t, s);
      return {
        key: `s|${s.id}`,
        label: `${t('ws.link.result')}: ${label}`,
        link: { type: 'session' as const, id: s.id, label: label.slice(0, 120) },
      };
    }),
    ...puzzles.map(({ kind, level, seed, lang, opts }) => {
      const link: NoteLink = {
        type: 'puzzle',
        kind,
        level: Number(level),
        seed,
        ...(lang ? { lang } : {}),
        ...(opts ? { opts } : {}),
      };
      return { key: linkKey(link), label: `${t('ws.link.puzzle')}: ${configText(t, link)}`, link };
    }),
  ];
  // a stored link that is no longer offered (an older result) stays selectable as it is
  if (link && !options.some((o) => o.key === linkKey(link)))
    options.unshift({ key: linkKey(link), label: `${t('ws.link.current')}`, link });
  return (
    <div className="flex flex-col gap-2" data-testid="note-editor">
      <input
        className="focus-ring h-8 rounded-md border border-control bg-surface px-2 text-sm"
        value={title}
        maxLength={80}
        placeholder={t('ws.note.title')}
        aria-label={t('ws.note.title')}
        onChange={(e) => setTitle(e.target.value)}
        data-testid="note-title"
      />
      <textarea
        className="focus-ring min-h-28 rounded-md border border-control bg-surface p-2 text-sm"
        value={text}
        maxLength={MAX_NOTE}
        aria-label={t('ws.note')}
        onChange={(e) => setText(e.target.value)}
        data-testid="note-body"
      />
      <label className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-sub">{t('ws.link')}</span>
        <select
          className="focus-ring h-8 max-w-full rounded-md border border-control bg-surface px-2 text-sm"
          value={linkKey(link)}
          onChange={(e) => setLink(options.find((o) => o.key === e.target.value)?.link ?? null)}
          data-testid="note-link-select"
        >
          <option value="">{t('ws.link.none')}</option>
          {options.map((o) => (
            <option key={o.key} value={o.key}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <Btn
          variant="primary"
          disabled={!title.trim() && !text.trim()}
          onClick={() => void saveNote({ title, text, link }, item?.id).then(onDone)}
          data-testid="note-save-ws"
        >
          {t('ws.save')}
        </Btn>
        <Btn variant="ghost" onClick={onDone}>
          {t('practice.cancel')}
        </Btn>
        <span className="text-xs text-sub" dir="ltr">{`${text.length} / ${MAX_NOTE}`}</span>
      </div>
    </div>
  );
}

/** Release N (D-76): the hub — what is kept where, unfinished sessions and recent activity, each read from the
 *  store that owns it (nothing is copied). */
function Overview({ cols, notes, templates }: { cols: number; notes: number; templates: number }) {
  const t = useT();
  const data = useLearning();
  const favs = useFavorites();
  const [now] = useState(() => Date.now());
  const [puzzles] = useState(() => savedPuzzles().length);
  const [workbooks] = useState(() => readStored('algevia.workbook.templates').length);
  const counts = data ? queueCounts(data.bank, now) : null;
  const recent = (data?.sessions ?? []).filter((s) => s.status !== 'abandoned').slice(0, 8);
  const tiles: { label: string; value: string; href: string; id: string }[] = [
    { id: 'favorites', label: t('nav.favorites'), value: String(favs.length), href: '#/favorites' },
    {
      id: 'reviews',
      label: t('ws.hub.reviews'),
      value: counts
        ? t('ws.hub.reviewsValue', { d: counts.overdue + counts.today, o: counts.overdue, a: counts.active })
        : '…',
      href: '#/review',
    },
    { id: 'collections', label: t('ws.collections'), value: String(cols), href: '#ws-collections' },
    { id: 'notes', label: t('ws.notes'), value: String(notes), href: '#ws-notes' },
    { id: 'templates', label: t('test.templates'), value: String(templates), href: '#ws-templates' },
    { id: 'puzzles', label: t('ws.hub.puzzles'), value: String(puzzles), href: '#/logic' },
    { id: 'workbooks', label: t('ws.hub.workbooks'), value: String(workbooks), href: '#/workbook' },
  ];
  const jump = (href: string) => (e: MouseEvent) => {
    if (!href.startsWith('#ws-')) return;
    e.preventDefault();
    document.getElementById(href.slice(1))?.scrollIntoView({ block: 'start' });
  };
  return (
    <>
      <Card title={t('ws.hub')}>
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4" data-testid="ws-hub">
          {tiles.map((x) => (
            <li key={x.id}>
              <a
                href={x.href}
                onClick={jump(x.href)}
                className="focus-ring flex h-full flex-col rounded-md border border-line p-2 hover:bg-muted"
                data-testid={`ws-hub-${x.id}`}
              >
                <span className="text-xs text-sub">{x.label}</span>
                <span className="text-sm font-semibold">{x.value}</span>
              </a>
            </li>
          ))}
        </ul>
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={t('home.continue')}>
          {data && <ContinueList sessions={data.sessions} />}
          {data && !data.sessions.some((s) => s.status === 'active') && (
            <p className="text-sm text-sub">{t('ws.continue.none')}</p>
          )}
        </Card>
        <Card title={t('resume.title')} className="lg:col-span-2">
          <UnfinishedPuzzles />
        </Card>
        <Card title={t('ws.recent')}>
          {recent.length === 0 ? (
            <p className="text-sm text-sub">{t('ws.recent.none')}</p>
          ) : (
            <ul className="flex flex-col gap-1 text-sm" data-testid="ws-recent">
              {recent.map((s) => (
                <li key={s.id}>{sessionLine(t, s)}</li>
              ))}
            </ul>
          )}
          <a href="#/history" className="focus-ring mt-2 inline-block text-sm underline">
            {t('nav.history')}
          </a>
        </Card>
      </div>
    </>
  );
}

export default function WorkspacePage() {
  const t = useT();
  const cols = ((useItems(COLLECTION_KIND) ?? []) as PersonalItem<Collection>[]).sort(
    (a, b) => b.updatedAt - a.updatedAt,
  );
  const notes = ((useItems(NOTE_KIND) ?? []) as PersonalItem<Note>[]).sort((a, b) => b.updatedAt - a.updatedAt);
  const tpls = ((useItems(TEMPLATE_KIND) ?? []) as PersonalItem<TestTemplate>[]).sort(
    (a, b) => b.updatedAt - a.updatedAt,
  );
  const prefs = useItems('pref');
  const goalsItem = prefs?.find((p) => p.id === GOALS_ID) as PersonalItem<Goals> | undefined;
  const goals = goalsItem ? normalizeGoals(goalsItem.data) : null;
  const [newName, setNewName] = useState('');
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const startTemplate = async (tp: TestTemplate) => {
    setMsg(null);
    try {
      const { exercises, counts, config } = await loadTest(templateConfig(tp));
      if (!exercises.length) throw new Error(t('practice.empty'));
      openTest(exercises, config, counts);
    } catch (e) {
      setMsg(String((e as Error).message ?? e));
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader route="workspace" title={t('nav.workspace')} intro={t('ws.intro')} />
      <Overview cols={cols.length} notes={notes.length} templates={tpls.length} />

      <Card title={t('ws.collections')} id="ws-collections">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <input
            className="focus-ring h-8 w-56 rounded-md border border-control bg-surface px-2 text-sm"
            value={newName}
            maxLength={80}
            placeholder={t('ws.collection.newName')}
            aria-label={t('ws.collection.newName')}
            onChange={(e) => setNewName(e.target.value)}
            data-testid="ws-new-collection-name"
          />
          <Btn
            onClick={() => void createCollection(newName || t('ws.collection.untitled')).then(() => setNewName(''))}
            data-testid="ws-new-collection"
          >
            {t('ws.collection.create')}
          </Btn>
        </div>
        {cols.length === 0 ? (
          <p className="text-sm text-sub">{t('ws.collections.none')}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {cols.map((c) => (
              <CollectionCard key={c.id} item={c} />
            ))}
          </ul>
        )}
      </Card>

      <Card title={t('ws.notes')} id="ws-notes">
        {editing === 'new' ? (
          <NoteEditor onDone={() => setEditing(null)} />
        ) : (
          <Btn onClick={() => setEditing('new')} data-testid="ws-new-note">
            {t('ws.note.new')}
          </Btn>
        )}
        {notes.length === 0 ? (
          <p className="mt-2 text-sm text-sub">{t('ws.notes.none')}</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {notes.map((n) => (
              <li key={n.id} className="rounded-md border border-line p-2" data-testid="note">
                {editing === n.id ? (
                  <NoteEditor item={n} onDone={() => setEditing(null)} />
                ) : (
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{n.data.title || '—'}</span>
                      {n.data.ref && (
                        <code className="text-xs text-sub" data-testid="note-ref">
                          {n.data.ref.id}
                        </code>
                      )}
                      {n.data.link && <LinkChip link={n.data.link} />}
                      <span className="text-xs text-sub">{fmtDay(t, n.updatedAt)}</span>
                      <span className="ms-auto flex gap-1">
                        <Btn variant="ghost" onClick={() => setEditing(n.id)}>
                          {t('ws.edit')}
                        </Btn>
                        <DeleteButton onDelete={() => void deleteWorkspaceItem(n.id)} testId="note-delete" />
                      </span>
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-sm" dir="auto">
                      {n.data.text}
                    </p>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={t('test.templates')} id="ws-templates">
          {tpls.length === 0 ? (
            <p className="text-sm text-sub">{t('test.templatesNone')}</p>
          ) : (
            <ul className="flex flex-col gap-2" data-testid="ws-templates">
              {tpls.map((tp) => (
                <li key={tp.id} className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-semibold">{tp.data.name}</span>
                  <span className="text-xs text-sub">
                    {t(`test.kind.${tp.data.config.kind ?? 'standard'}`)}
                    {tp.data.config.timeLimitMin ? ` · ${t('test.minutes', { n: tp.data.config.timeLimitMin })}` : ''}
                  </span>
                  <span className="ms-auto flex gap-1">
                    <Btn onClick={() => void startTemplate(tp.data)} data-testid="ws-template-start">
                      <Play size={14} aria-hidden /> {t('ws.start')}
                    </Btn>
                    <DeleteButton onDelete={() => void deleteWorkspaceItem(tp.id)} />
                  </span>
                </li>
              ))}
            </ul>
          )}
          {msg && (
            <p className="mt-2 text-sm text-sub" role="status">
              {msg}
            </p>
          )}
        </Card>
        <Card title={t('ws.goals')}>
          <p className="text-sm" data-testid="ws-goals">
            {goals?.enabled
              ? t('ws.goalsOn', { daily: goals.dailyQuestions, weekly: goals.weeklyMinutes })
              : t('ws.goalsOff')}
          </p>
          <a href="#/dashboard" className="focus-ring mt-2 inline-block text-sm underline">
            {t('ws.goalsEdit')}
          </a>
        </Card>
      </div>

      <Card title={t('ws.export')}>
        <p className="text-sm text-sub">{t('ws.exportNote')}</p>
        <Btn
          className="mt-2"
          onClick={() =>
            void exportWorkspace().then((x) =>
              download(`algevia-workspace-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(x, null, 2)),
            )
          }
          data-testid="ws-export"
        >
          <Download size={14} aria-hidden /> {t('ws.exportButton')}
        </Btn>
      </Card>
    </div>
  );
}
