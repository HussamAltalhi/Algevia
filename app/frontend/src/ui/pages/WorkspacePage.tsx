// Algevia 3.0 Release B (D-63): My Workspace — the owner's collections of exercises, notes and test templates, a
// summary of goals, and an export of every personal item. Items live in algevia-results ("items" store) and sync
// only when the owner chose "Also sync my workspace". Exercises are kept as references and re-read when practised.
import { Suspense, useEffect, useRef, useState, type MouseEvent } from 'react';
import { Download, Play, ClipboardList, Upload } from 'lucide-react';
import type { Exercise } from '../../core/types.ts';
import { download } from '../../data/io.ts';
import { unfinishedSessions } from '../../learning/continuity.ts';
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
  removeFromCollection,
  renameCollection,
  TEMPLATE_KIND,
  templateConfig,
  type Collection,
  type TestTemplate,
} from '../../learning/workspace.ts';
import { useNotes } from '../../learning/notes.ts';
import { queueCounts } from '../../learning/review.ts';
import { useFavorites } from '../../settings/store.ts';
import { ContinueList, RecentActivity } from '../continue.tsx';
import { UnfinishedPuzzles } from '../resume.tsx';
import { useLearning } from '../learning.tsx';
import { GOALS_ID, normalizeGoals, type Goals } from '../../learning/daily.ts';
import { LEARNING_GOALS_ID, normalizeLearningGoals } from '../../learning/plan.ts';
import { stillHere } from '../arrive.ts';
import { Btn, Card, DeleteButton, LevelBadge, useT } from '../kit.tsx';
import { Loading, PageHeader } from '../parts.tsx';
import { catName, startPractice } from '../learning.tsx';
import { Notebook } from '../notebook.tsx';
import { readStored, savedPuzzles } from '../notelinks.tsx';
import { notify } from '../overlay.tsx';
import { useHashValue } from '../useHashParam.ts';
import { later } from '../later.ts';

const Transfer = later(() => import('../transfer.tsx'));

const LEARNING = ['test', 'practice'] as const;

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

/** `asked`: the address names this collection. */
function CollectionCard({ item, asked }: { item: PersonalItem<Collection>; asked: boolean }) {
  const t = useT();
  const c = item.data;
  const [open, setOpen] = useState(asked);
  const row = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (!asked) return;
    row.current?.scrollIntoView({ block: 'center' });
    row.current?.focus({ preventScroll: true });
  }, [asked]);
  const [name, setName] = useState(c.name);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (how: 'practice' | 'test') => {
    setBusy(true);
    setMsg(null);
    const here = stillHere();
    const { exercises, missing } = await resolveAll(c.refs);
    setBusy(false);
    if (!here()) return;
    if (missing) setMsg(t('ws.missing', { n: missing }));
    if (!exercises.length) return;
    if (how === 'practice') startPractice(exercises, { kind: 'collection' });
    else startTest(exercises);
  };
  return (
    <li ref={row} tabIndex={-1} className="focus-ring rounded-md border border-line p-2" data-testid="collection">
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
        {/* tests and practice; the puzzles have the card below, with what can be done to them */}
        <Card title={t('home.continue')}>
          {data && <ContinueList sessions={data.sessions} kinds={LEARNING} />}
          {data && !unfinishedSessions(data.sessions, 1, undefined, LEARNING).length && (
            <p className="text-sm text-sub">{t('ws.continue.none')}</p>
          )}
        </Card>
        <Card title={t('ws.recent')}>
          <RecentActivity sessions={data?.sessions ?? []} max={8} testId="ws-recent" />
          <a href="#/history" className="focus-ring mt-2 inline-block text-sm underline">
            {t('nav.history')}
          </a>
        </Card>
        <Card title={t('resume.title')} className="lg:col-span-2">
          <UnfinishedPuzzles />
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
  const notes = useNotes() ?? [];
  const tpls = ((useItems(TEMPLATE_KIND) ?? []) as PersonalItem<TestTemplate>[]).sort(
    (a, b) => b.updatedAt - a.updatedAt,
  );
  const prefs = useItems('pref');
  const goalsItem = prefs?.find((p) => p.id === GOALS_ID) as PersonalItem<Goals> | undefined;
  const goals = goalsItem ? normalizeGoals(goalsItem.data) : null;
  const learning = normalizeLearningGoals(prefs?.find((p) => p.id === LEARNING_GOALS_ID)?.data).length;
  const [newName, setNewName] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const input = useRef<HTMLInputElement>(null);
  // #/workspace?k=<collection>, ?part=templates (the search; a note: notebook.tsx)
  const collection = useHashValue('k');
  const part = useHashValue('part');
  const ready = !!prefs;
  useEffect(() => {
    if (ready && part) document.getElementById(`ws-${part}`)?.scrollIntoView({ block: 'start' });
  }, [ready, part]);

  const startTemplate = async (tp: TestTemplate) => {
    setMsg(null);
    const here = stillHere();
    try {
      const { exercises, counts, config } = await loadTest(templateConfig(tp));
      if (!here()) return;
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
              <CollectionCard
                key={`${c.id}|${c.id === `collection:${collection}`}`}
                item={c}
                asked={c.id === `collection:${collection}`}
              />
            ))}
          </ul>
        )}
      </Card>

      <Notebook />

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
          <a href="#/dashboard" className="focus-ring mt-1 inline-block text-sm underline">
            {t('ws.goalsEdit')}
          </a>
          <p className="mt-3 text-sm" data-testid="ws-learning-goals">
            {t('ws.goalsLearning', { n: learning })}
          </p>
          <a href="#/plan" className="focus-ring mt-1 inline-block text-sm underline">
            {t('plan.home')}
          </a>
        </Card>
      </div>

      <Card title={t('tr.title')} id="ws-export">
        <p className="text-sm text-sub">{t('ws.exportNote')}</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Btn
            onClick={() =>
              void exportWorkspace().then((x) =>
                download(`algevia-workspace-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(x, null, 2)),
              )
            }
            data-testid="ws-export"
          >
            <Download size={14} aria-hidden /> {t('ws.exportButton')}
          </Btn>
          <Btn onClick={() => input.current?.click()} data-testid="ws-import">
            <Upload size={14} aria-hidden /> {t('tr.import')}
          </Btn>
          <input
            ref={input}
            type="file"
            accept="application/json,.json"
            aria-label={t('tr.import')}
            className="hidden"
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              e.target.value = ''; // the same file can be chosen again
            }}
            data-testid="ws-import-file"
          />
        </div>
        {file && (
          <div className="mt-3">
            <Suspense fallback={<Loading lines={2} />}>
              <Transfer
                key={`${file.name}|${file.lastModified}|${file.size}`}
                file={file}
                onDone={(n) => {
                  setFile(null);
                  if (n !== null) notify(t('tr.done', { n }));
                }}
              />
            </Suspense>
          </div>
        )}
      </Card>
    </div>
  );
}
