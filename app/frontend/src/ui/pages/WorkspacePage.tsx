// Algevia 3.0 Release B (D-63): My Workspace — the owner's collections of exercises, notes and test templates, a
// summary of goals, and an export of every personal item. Items live in algevia-results ("items" store) and sync
// only when the owner chose "Also sync my workspace". Exercises are kept as references and re-read when practised.
import { useState } from 'react';
import { Download, Play, ClipboardList, Trash2 } from 'lucide-react';
import type { Exercise } from '../../core/types.ts';
import { download } from '../../data/io.ts';
import { setLaunch } from '../../learning/launch.ts';
import { resolveRef } from '../../learning/record.ts';
import { exerciseKey } from '../../learning/review.ts';
import { useItems, type PersonalItem } from '../../learning/store.ts';
import { loadTestExercises } from '../../learning/tests.ts';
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
  type TestTemplate,
} from '../../learning/workspace.ts';
import { GOALS_ID, normalizeGoals, type Goals } from '../../learning/daily.ts';
import { Btn, Card, LevelBadge, useT } from '../kit.tsx';
import { catName, fmtDay, startPractice } from '../learning.tsx';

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

function openTest(exercises: Exercise[], config: TestConfig) {
  setLaunch({ activity: 'test', exercises, config });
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

/** A delete button that asks once more before deleting. */
function DeleteButton({ onDelete, testId }: { onDelete: () => void; testId?: string }) {
  const t = useT();
  const [sure, setSure] = useState(false);
  return sure ? (
    <span className="inline-flex gap-1">
      <Btn onClick={onDelete} data-testid={testId ? `${testId}-confirm` : undefined}>
        {t('ws.confirmDelete')}
      </Btn>
      <Btn variant="ghost" onClick={() => setSure(false)}>
        {t('practice.cancel')}
      </Btn>
    </span>
  ) : (
    <Btn variant="ghost" onClick={() => setSure(true)} data-testid={testId}>
      <Trash2 size={14} aria-hidden /> {t('ws.delete')}
    </Btn>
  );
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

function NoteEditor({ item, onDone }: { item?: PersonalItem<Note>; onDone: () => void }) {
  const t = useT();
  const [title, setTitle] = useState(item?.data.title ?? '');
  const [text, setText] = useState(item?.data.text ?? '');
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
      <div className="flex flex-wrap items-center gap-2">
        <Btn
          variant="primary"
          disabled={!title.trim() && !text.trim()}
          onClick={() => void saveNote({ title, text }, item?.id).then(onDone)}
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
      const cfg = templateConfig(tp);
      const exercises = await loadTestExercises(cfg);
      if (!exercises.length) throw new Error(t('practice.empty'));
      openTest(exercises, { ...cfg, quantity: exercises.length });
    } catch (e) {
      setMsg(String((e as Error).message ?? e));
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold">{t('nav.workspace')}</h1>
      <p className="text-sm text-sub">{t('ws.intro')}</p>

      <Card title={t('ws.collections')}>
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

      <Card title={t('ws.notes')}>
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
        <Card title={t('test.templates')}>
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
