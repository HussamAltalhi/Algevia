// Algevia 4.0 Release Y (F08, D-88): the puzzle editor. The owner's own puzzles are made, checked, kept on this device,
// played and printed here. Whether something is a valid puzzle is decided by engines/custom.ts alone; what is not valid
// can be kept only as a draft.
import { useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { Check, Pencil, Play, Plus, Printer, Save } from 'lucide-react';
import { ulid } from '../../cloud/ulid.ts';
import {
  CUSTOM_KINDS,
  CUSTOM_PROOF,
  NO_EDITOR,
  type CustomCheck,
  type CustomInput,
  type CustomKind,
  type CustomPuzzle,
} from '../../engines/custom.ts';
import { PRINTABLE_KINDS } from '../../engines/logic/common.ts';
import '../../i18n/puzzles.strings.ts';
import { keepPrintFonts, printFonts } from '../../pdf/font-files.ts';
import { discarded } from '../../learning/continuity.ts';
import { CUSTOM_ITEM, isCustom, MAX_CUSTOM, MAX_TITLE, type CustomRecord } from '../../learning/custom.ts';
import { usePuzzleResume, type PuzzleHandover } from '../../learning/launch.ts';
import { deleteItem, listSessions, putItem, saveSession, useItems, type PersonalItem } from '../../learning/store.ts';
import { PUZZLE_KINDS, type LearningSession, type PuzzleItem } from '../../learning/types.ts';
import { getSettings } from '../../settings/store.ts';
import { checkInWorker, CHECK_SECONDS } from '../editor/check.ts';
import { blank, EditorForm } from '../editor/forms.tsx';
import { Preview } from '../editor/Preview.tsx';
import { Btn, Card, DeleteButton, Field, Select, useT } from '../kit.tsx';
import { sayText } from '../logic/shared.tsx';
import { Alert, EmptyState, Loading, PageHeader, TableFrame } from '../parts.tsx';
import { PuzzlePlayer } from '../player.tsx';
import { ConfirmBtn, puzzleName, resumeOf } from '../resume.tsx';

type Stored = PersonalItem<CustomRecord>;
const readable = (i: PersonalItem): i is Stored =>
  CUSTOM_KINDS.includes((i.data as CustomRecord | undefined)?.input?.kind as CustomKind);
const idOf = (item: Stored) => item.id.slice(CUSTOM_ITEM.length + 1);
const printable = (k: string) => (PRINTABLE_KINDS as readonly string[]).includes(k) || !(k in NO_EDITOR);
const itemOf = (s: LearningSession) => s.items[0] as PuzzleItem;

interface Draft {
  /** given when the draft begins, so that every save of it is the same puzzle */
  id: string;
  title: string;
  input: CustomInput;
  createdAt: number;
}
/** What is being edited survives a visit to another page (until the app is closed). */
let working: Draft | null = null;

const current = () => new URLSearchParams(location.hash.split('?')[1] ?? '').get('c');

/** The draft holds something that is not in the list. */
function unsaved(d: Draft, mine: readonly Stored[]): boolean {
  const of = mine.find((i) => i.id === d.id)?.data;
  const input = of?.input ?? blank(d.input.kind, 'language' in d.input ? d.input.language : 'en');
  return JSON.stringify(input) !== JSON.stringify(d.input) || (!of && !!d.title.trim());
}

/** Deletes a puzzle. A paused attempt could no longer be continued without it and is set aside. */
async function remove(i: Stored) {
  for (const s of await listSessions())
    if (s.status === 'active' && isCustom(s) && itemOf(s).ref.params.custom === idOf(i))
      await saveSession(discarded(s));
  await deleteItem(i.id);
}

export default function EditorPage() {
  const t = useT();
  const items = useItems(CUSTOM_ITEM);
  const mine = useMemo(
    () => (items ? items.filter(readable).sort((a, b) => b.updatedAt - a.updatedAt) : null),
    [items],
  );
  // "Continue" in the workspace names the puzzle in the address; the paused session is found from it
  usePuzzleResume(CUSTOM_KINDS);
  const [playing, setPlaying] = useState<string | null>(current);
  const [draft, setDraft] = useState<Draft | null>(() => working);
  useEffect(() => void (working = draft), [draft]);
  useEffect(() => {
    const on = () => setPlaying(current());
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  const open = playing ? mine?.find((i) => idOf(i) === playing) : undefined;
  const edit = (i: Stored) => {
    location.hash = '#/editor';
    setDraft({ id: i.id, title: i.data.title, input: i.data.input, createdAt: i.data.createdAt });
  };
  // a puzzle opened by its address must not push aside another one that is still being made
  const other = open && draft && draft.id !== open.id && mine && unsaved(draft, mine) ? draft : null;
  return (
    <div className="flex flex-col gap-4">
      <PageHeader route="editor" title={t('nav.editor')} intro={t('ed.intro')} />
      {!mine ? (
        <Loading lines={4} />
      ) : playing ? (
        open ? (
          <PlayCustom key={`${open.id}|${open.updatedAt}`} item={open} other={other} onEdit={() => edit(open)} />
        ) : (
          <Alert tone="warning" testId="editor-gone">
            {t('ed.gone')}{' '}
            <a href="#/editor" className="focus-ring underline">
              {t('ed.back')}
            </a>
          </Alert>
        )
      ) : draft ? (
        <Edit
          key={draft.id}
          draft={draft}
          setDraft={setDraft}
          stored={mine.some((i) => i.id === draft.id)}
          full={mine.length >= MAX_CUSTOM}
        />
      ) : (
        <>
          <New
            onStart={(kind) =>
              setDraft({
                id: `${CUSTOM_ITEM}:${ulid()}`,
                title: '',
                input: blank(kind, t.lang),
                createdAt: Date.now(),
              })
            }
          />
          <Library mine={mine} onEdit={edit} />
        </>
      )}
      {!playing && !draft && <Matrix />}
    </div>
  );
}

function New({ onStart }: { onStart: (k: CustomKind) => void }) {
  const t = useT();
  const [kind, setKind] = useState<CustomKind>('sudoku');
  return (
    <Card title={t('ed.new')}>
      <div className="flex flex-wrap items-end gap-3">
        <Field label={t('ed.type')}>
          <Select value={kind} onChange={(e) => setKind(e.target.value as CustomKind)} data-testid="editor-kind">
            {CUSTOM_KINDS.map((k) => (
              <option key={k} value={k}>
                {puzzleName(t, k)}
              </option>
            ))}
          </Select>
        </Field>
        <Btn variant="primary" onClick={() => onStart(kind)} data-testid="editor-new">
          <Plus size={14} aria-hidden /> {t('ed.start')}
        </Btn>
      </div>
      <p className="mt-3 max-w-prose text-sm text-sub">{t(`ed.how.${kind}`)}</p>
    </Card>
  );
}

function Library({ mine, onEdit }: { mine: Stored[]; onEdit: (i: Stored) => void }) {
  const t = useT();
  return (
    <Card title={t('ed.mine')}>
      {!mine.length ? (
        <EmptyState>{t('ed.none')}</EmptyState>
      ) : (
        <ul className="flex flex-col" data-testid="editor-list">
          {mine.map((i) => (
            <li
              key={i.id}
              className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line py-2 last:border-b-0"
              data-testid="editor-item"
            >
              <span className="min-w-52 max-w-full [overflow-wrap:anywhere]">
                <bdi className="font-semibold">{i.data.title}</bdi>{' '}
                <span className="text-sm text-sub">
                  {puzzleName(t, i.data.input.kind)}
                  {i.data.ready ? '' : ` · ${t('ed.draft')}`}
                </span>
              </span>
              {i.data.ready && (
                <a
                  href={`#/editor?c=${idOf(i)}`}
                  className="focus-ring inline-flex items-center gap-1.5 rounded-md border border-control bg-surface px-2.5 py-1.5 text-sm font-medium hover:bg-muted"
                  data-testid="editor-play"
                >
                  <Play size={14} aria-hidden /> {t('ed.play')}
                </a>
              )}
              <Btn variant="ghost" onClick={() => onEdit(i)} data-testid="editor-edit">
                <Pencil size={14} aria-hidden /> {t('ed.edit')}
              </Btn>
              <DeleteButton onDelete={() => void remove(i)} testId="editor-delete" />
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs text-sub">{t('ed.local')}</p>
    </Card>
  );
}

type Outcome = CustomCheck | 'timeout' | 'failed';
const accepted = (r: Outcome | null): r is CustomCheck => !!r && typeof r === 'object' && !!r.puzzle;

/** The verdict in words. */
function Verdict({ r, kind }: { r: Outcome; kind: CustomKind }) {
  const t = useT();
  if (r === 'timeout' || r === 'failed')
    return (
      <Alert tone="warning" testId="editor-verdict">
        {t(`ed.${r}`, { n: CHECK_SECONDS })}
      </Alert>
    );
  const ok = !!r.puzzle;
  return (
    <Alert tone={ok ? 'success' : r.verdict === 'input' ? 'info' : 'warning'} testId="editor-verdict">
      <span data-verdict={r.verdict}>
        {ok ? t(`ed.verdict.${CUSTOM_PROOF[kind]}`) : t(`ed.verdict.${r.verdict}`)}{' '}
        {r.notes.map((n) => sayText(t, n)).join(' ')}
      </span>
    </Alert>
  );
}

function Edit({
  draft,
  setDraft,
  stored,
  full,
}: {
  draft: Draft;
  setDraft: Dispatch<SetStateAction<Draft | null>>;
  /** an earlier version of the draft is in the list */
  stored: boolean;
  full: boolean;
}) {
  const t = useT();
  const { input } = draft;
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<{ of: CustomInput; r: Outcome } | null>(null);
  const [show, setShow] = useState(false);
  const [last, setLast] = useState<{ title: string; input: CustomInput; ready: boolean } | null>(null);
  // "saved" is said only while the form still shows what was saved
  const saved = last && last.input === input && last.title === draft.title ? last : null;
  const cancelled = useRef(false);
  const edit = (patch: Partial<Draft>) => setDraft((d) => d && { ...d, ...patch });
  // a verdict belongs to exactly the input it was made for
  const r = res && res.of === input ? res.r : null;
  const check = async (): Promise<Outcome> => {
    // a check that did not run to its end is no verdict: it is made again
    if (r && typeof r === 'object') return r;
    setBusy(true);
    let out: Outcome;
    try {
      out = await checkInWorker(input);
    } catch {
      out = 'failed';
    }
    setBusy(false);
    setRes({ of: input, r: out });
    return out;
  };
  const change = (x: CustomInput) => {
    setShow(false);
    edit({ input: x });
  };
  /** Checks and stores what the form shows now. What is typed during the check stays in the form and is not saved yet;
   *  a draft that was cancelled is not stored; one whose page was left is. */
  const save = async () => {
    const { id, title } = draft;
    const out = await check();
    if (cancelled.current) return;
    const ready = accepted(out);
    const p = ready ? out.puzzle! : null;
    const data: CustomRecord = {
      title: title.trim() || puzzleName(t, input.kind),
      createdAt: draft.createdAt,
      input,
      ready,
      ...(p ? { level: 'level' in p ? p.level : 1 } : {}),
    };
    await putItem({ id, kind: CUSTOM_ITEM, updatedAt: Date.now(), data });
    setLast({ title, input, ready });
  };
  const cell = r && typeof r === 'object' ? r.cell : undefined;
  return (
    <Card title={`${t(stored ? 'ed.edit' : 'ed.new')}: ${puzzleName(t, input.kind)}`}>
      <div className="flex flex-col gap-4" data-testid="editor-form" data-kind={input.kind}>
        <p className="max-w-prose text-sm text-sub">{t(`ed.how.${input.kind}`)}</p>
        <Field label={t('ed.title')}>
          <input
            className="focus-ring w-full max-w-sm rounded-md border border-control bg-surface px-2 py-1.5 text-sm"
            value={draft.title}
            maxLength={MAX_TITLE}
            placeholder={puzzleName(t, input.kind)}
            onChange={(e) => edit({ title: e.target.value })}
            data-testid="editor-title"
          />
        </Field>
        <div className="flex flex-col items-start gap-4 [&>*]:max-w-full">
          <EditorForm x={input} set={change} mark={cell} />
        </div>
        <div className="flex flex-wrap gap-2">
          <Btn onClick={() => void check()} disabled={busy} data-testid="editor-check">
            <Check size={14} aria-hidden /> {t('ed.check')}
          </Btn>
          <Btn
            variant="primary"
            onClick={() => void save()}
            disabled={busy || (full && !stored)}
            data-testid="editor-save"
          >
            <Save size={14} aria-hidden /> {t('ed.save')}
          </Btn>
          <Btn
            variant="ghost"
            onClick={() => {
              cancelled.current = true;
              setDraft(null);
            }}
            data-testid="editor-close"
          >
            {t(saved ? 'ed.back' : 'practice.cancel')}
          </Btn>
        </div>
        {full && !stored && <p className="text-sm">{t('ed.full', { n: MAX_CUSTOM })}</p>}
        {busy && (
          <p className="text-sm text-sub" role="status">
            {t('ed.checking')}
          </p>
        )}
        {r && <Verdict r={r} kind={input.kind} />}
        {accepted(r) && (
          <div className="flex flex-col gap-2">
            <Btn className="w-fit" aria-expanded={show} onClick={() => setShow(!show)} data-testid="editor-solution">
              {t(show ? 'ed.hideSolution' : 'ed.showSolution')}
            </Btn>
            {show && <Preview kind={input.kind} puzzle={r.puzzle!} />}
          </div>
        )}
        {saved && (
          <p className="text-sm" role="status" data-testid="editor-saved" data-state={saved.ready ? 'ready' : 'draft'}>
            {t(saved.ready ? 'ed.saved.ready' : 'ed.saved.draft')}{' '}
            {saved.ready && (
              <a
                href={`#/editor?c=${draft.id.slice(CUSTOM_ITEM.length + 1)}`}
                onClick={() => setDraft(null)}
                className="focus-ring text-accent underline"
                data-testid="editor-play-saved"
              >
                {t('ed.play')}
              </a>
            )}
          </p>
        )}
      </div>
    </Card>
  );
}

function PlayCustom({
  item,
  other,
  onEdit,
}: {
  item: Stored;
  /** another puzzle that is still being made and is not saved */
  other: Draft | null;
  onEdit: () => void;
}) {
  const t = useT();
  // Every move that is recorded makes the list be read again, with new objects for the same puzzle. The game keeps the
  // ones it was opened with: another puzzle object would start the board from the beginning.
  const [{ id, input, title }] = useState(() => ({ id: idOf(item), ...item.data }));
  const [tries, setTries] = useState(0);
  const [state, setState] = useState<
    { puzzle: CustomPuzzle; resume: PuzzleHandover | null } | 'invalid' | 'timeout' | 'failed' | null
  >(null);
  const [older, setOlder] = useState<LearningSession | null>(null);
  const [printing, setPrinting] = useState<'busy' | 'failed' | 'offline' | null>(null);
  /** characters of the title or a clue that the PDF could not show */
  const [missing, setMissing] = useState<string[]>([]);
  useEffect(() => void keepPrintFonts(printFonts(getSettings().pdf)), []);
  useEffect(() => {
    let alive = true;
    void (async () => {
      const r = await checkInWorker(input).catch(() => 'failed' as const);
      // a check that did not run to its end says nothing about the puzzle
      if (!accepted(r)) return alive && setState(typeof r === 'string' ? r : 'invalid');
      const puzzle = { ...r.puzzle!, custom: id };
      const paused = (await listSessions()).find(
        (s) => s.status === 'active' && isCustom(s) && itemOf(s).ref.params.custom === id,
      );
      let resume: PuzzleHandover | null = null;
      if (paused && itemOf(paused).ref.fingerprint === puzzle.fingerprint) {
        const h = await resumeOf(paused);
        if (h.ok) resume = h.h;
      } else if (paused && alive) setOlder(paused);
      if (alive) setState({ puzzle, resume });
    })();
    return () => {
      alive = false;
    };
  }, [input, id, tries]);
  const print = async () => {
    if (!state || typeof state === 'string') return;
    setPrinting('busy');
    setMissing([]);
    try {
      const { printCustom } = await import('../editor/print.ts');
      const lang = 'language' in input ? input.language : t.lang;
      const { blob, missing } = await printCustom(input.kind, state.puzzle, title, lang, getSettings().pdf);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `algevia-${input.kind}-${id.slice(-6).toLowerCase()}.pdf`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      setPrinting(null);
      setMissing(missing);
    } catch (e) {
      setPrinting((e as Error).name === 'PdfFontError' ? 'offline' : 'failed');
    }
  };
  return (
    <Card>
      <div className="flex flex-col gap-3" data-testid="editor-playing" data-kind={input.kind}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h2 className="min-w-0 text-lg font-semibold [overflow-wrap:anywhere]">
            <bdi>{title}</bdi>
          </h2>
          <span className="text-sm text-sub">
            {puzzleName(t, input.kind)} · {t('ed.own')}
          </span>
          <span className="ms-auto flex flex-wrap gap-1">
            <Btn
              variant="ghost"
              onClick={() => void print()}
              disabled={!state || typeof state === 'string' || printing === 'busy'}
              data-testid="editor-print"
            >
              <Printer size={14} aria-hidden /> {t('ed.print')}
            </Btn>
            {other ? (
              <ConfirmBtn
                label={t('ed.edit')}
                confirm={t('ed.replace', { name: other.title.trim() || puzzleName(t, other.input.kind) })}
                onConfirm={onEdit}
                icon={<Pencil size={14} aria-hidden />}
                testId="editor-edit-open"
              />
            ) : (
              <Btn variant="ghost" onClick={onEdit} data-testid="editor-edit-open">
                <Pencil size={14} aria-hidden /> {t('ed.edit')}
              </Btn>
            )}
            <a href="#/editor" className="focus-ring rounded-md px-2.5 py-1.5 text-sm underline">
              {t('ed.back')}
            </a>
          </span>
        </div>
        {(printing === 'failed' || printing === 'offline') && (
          <Alert tone="warning" testId="editor-print-failed">
            {t(printing === 'failed' ? 'ed.printFailed' : 'pdf.fontOffline')}
          </Alert>
        )}
        {missing.length > 0 && (
          <Alert tone="info" testId="editor-print-missing">
            {t('ed.printMissing')} <bdi>{missing.join(' ')}</bdi>
          </Alert>
        )}
        {older && (
          <Alert tone="info" testId="editor-older">
            {t('ed.older')}{' '}
            <Btn
              variant="ghost"
              onClick={() => {
                void saveSession(discarded(older));
                setOlder(null);
              }}
            >
              {t('resume.discard')}
            </Btn>
          </Alert>
        )}
        {!state ? (
          <Loading lines={4} />
        ) : typeof state === 'string' ? (
          <Alert tone="warning" testId="editor-refused">
            {t(`ed.${state}`, { n: CHECK_SECONDS })}{' '}
            {state !== 'invalid' && (
              <Btn
                onClick={() => {
                  setState(null);
                  setTries(tries + 1);
                }}
                data-testid="editor-check-again"
              >
                <Check size={14} aria-hidden /> {t('ed.check')}
              </Btn>
            )}
          </Alert>
        ) : (
          <PuzzlePlayer kind={input.kind} puzzle={state.puzzle} resume={state.resume} />
        )}
        <p className="text-xs text-sub">{t('ed.results')}</p>
      </div>
    </Card>
  );
}

/** What can be made and printed, type by type (F08, §36): from the same tables the code uses. */
function Matrix() {
  const t = useT();
  return (
    <Card title={t('ed.matrix')}>
      <TableFrame label={t('ed.matrix')}>
        <table className="w-full min-w-[36rem] text-start text-sm" data-testid="editor-matrix">
          <thead>
            <tr className="border-b border-line text-start">
              {['type', 'editor', 'how', 'print'].map((k) => (
                <th key={k} scope="col" className="p-2 text-start font-semibold">
                  {t(`ed.matrix.${k}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {PUZZLE_KINDS.map((k) => {
              const proof = CUSTOM_PROOF[k as CustomKind] as string | undefined;
              return (
                <tr key={k} className="border-b border-line last:border-b-0" data-kind={k}>
                  <th scope="row" className="p-2 text-start font-medium">
                    {puzzleName(t, k)}
                  </th>
                  <td className="p-2">{t(proof ? 'ed.yes' : 'ed.no')}</td>
                  <td className="p-2 text-sub">
                    {t(proof ? `ed.proof.${proof}` : `ed.why.${NO_EDITOR[k as keyof typeof NO_EDITOR]}`)}
                  </td>
                  <td className="p-2">{t(printable(k) ? 'ed.yes' : 'ed.screenOnly')}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </TableFrame>
    </Card>
  );
}
