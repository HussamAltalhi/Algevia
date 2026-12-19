// Algevia 3.0 Release H (D-63, D-70): the personal feedback notebook. Notes stay on this device (never synchronised,
// never sent); the owner can export them as JSON or Markdown. Release M (D-75): title, priority, the brief's
// categories and four statuses, search and filters, and editing a saved note.
import { useEffect, useState } from 'react';
import { CheckCircle2, Download, FileText, Pencil, RotateCcw, ShieldCheck } from 'lucide-react';
import { download } from '../../data/io.ts';
import { subscribeResults } from '../../learning/store.ts';
import {
  FEEDBACK_MAX_TEXT,
  FEEDBACK_MAX_TITLE,
  FEEDBACK_PRIORITIES,
  FEEDBACK_STATUSES,
  FEEDBACK_TYPES,
  addFeedback,
  feedbackJson,
  feedbackMarkdown,
  filterNotes,
  listFeedback,
  removeFeedback,
  setFeedbackStatus,
  updateFeedback,
  type FeedbackItem,
  type FeedbackNote,
  type FeedbackPriority,
  type FeedbackStatus,
  type FeedbackType,
} from '../../learning/feedback.ts';
import { NAV_GROUPS } from '../nav.ts';
import { Btn, Card, DeleteButton, Field, Select, useT } from '../kit.tsx';

type Filter = FeedbackStatus | 'all';
type Draft = Pick<FeedbackNote, 'type' | 'area' | 'title' | 'text' | 'priority' | 'status'>;
const inputClass = 'focus-ring rounded-md border border-control bg-surface px-2 py-1.5 text-sm';

function useFeedback(): FeedbackItem[] | null {
  const [list, setList] = useState<FeedbackItem[] | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () => void listFeedback().then((l) => alive && setList(l));
    load();
    const off = subscribeResults(load);
    return () => {
      alive = false;
      off();
    };
  }, []);
  return list;
}

/** The fields of a note, for a new note and for editing one. */
function NoteFields({
  d,
  set,
  areaName,
  routes,
  withStatus,
  prefix,
}: {
  d: Draft;
  set: (p: Partial<Draft>) => void;
  areaName: (a: string) => string;
  routes: string[];
  withStatus: boolean;
  prefix: string;
}) {
  const t = useT();
  return (
    <div className="flex flex-col gap-3">
      <Field label={t('fb.noteTitle')}>
        <input
          value={d.title}
          maxLength={FEEDBACK_MAX_TITLE}
          dir="auto"
          onChange={(e) => set({ title: e.target.value })}
          className={inputClass}
          data-testid={`${prefix}-title`}
        />
      </Field>
      <div className={`grid gap-3 sm:grid-cols-2 ${withStatus ? 'lg:grid-cols-4' : 'lg:grid-cols-3'}`}>
        <Field label={t('fb.type')}>
          <Select
            value={d.type}
            onChange={(e) => set({ type: e.target.value as FeedbackType })}
            data-testid={`${prefix}-type`}
          >
            {FEEDBACK_TYPES.map((x) => (
              <option key={x} value={x}>
                {t(`fb.type.${x}`)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('fb.priority')}>
          <Select
            value={d.priority}
            onChange={(e) => set({ priority: e.target.value as FeedbackPriority })}
            data-testid={`${prefix}-priority`}
          >
            {FEEDBACK_PRIORITIES.map((x) => (
              <option key={x} value={x}>
                {t(`fb.priority.${x}`)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('fb.area')}>
          <Select value={d.area} onChange={(e) => set({ area: e.target.value })} data-testid={`${prefix}-area`}>
            <option value="">{t('fb.areaAll')}</option>
            {routes.map((r) => (
              <option key={r} value={r}>
                {areaName(r)}
              </option>
            ))}
          </Select>
        </Field>
        {withStatus && (
          <Field label={t('fb.status')}>
            <Select
              value={d.status}
              onChange={(e) => set({ status: e.target.value as FeedbackStatus })}
              data-testid={`${prefix}-status`}
            >
              {FEEDBACK_STATUSES.map((x) => (
                <option key={x} value={x}>
                  {t(`fb.status.${x}`)}
                </option>
              ))}
            </Select>
          </Field>
        )}
      </div>
      <Field label={t('fb.text')}>
        <textarea
          value={d.text}
          maxLength={FEEDBACK_MAX_TEXT}
          rows={4}
          dir="auto"
          onChange={(e) => set({ text: e.target.value })}
          className={inputClass}
          data-testid={`${prefix}-text`}
        />
      </Field>
    </div>
  );
}

const EMPTY: Draft = { type: 'idea', area: '', title: '', text: '', priority: 'normal', status: 'open' };

export default function FeedbackPage() {
  const t = useT();
  const notes = useFeedback();
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [filter, setFilter] = useState<Filter>('open');
  const [typeFilter, setTypeFilter] = useState<FeedbackType | 'all'>('all');
  const [areaFilter, setAreaFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [saved, setSaved] = useState(false);
  // the note being edited and its unsaved fields
  const [editing, setEditing] = useState<{ id: string; d: Draft } | null>(null);
  const items = NAV_GROUPS.flatMap((g) => g.items);
  const routes = items.map((i) => i.r);
  const areaName = (a: string) => {
    const key = items.find((i) => i.r === a)?.label;
    return key ? t(key) : a || t('fb.areaAll');
  };
  const typeName = (x: FeedbackType) => t(`fb.type.${x}`);
  const statusName = (x: FeedbackStatus) => t(`fb.status.${x}`);
  const save = async () => {
    if (await addFeedback(draft)) {
      setDraft({ ...draft, title: '', text: '' });
      setSaved(true);
    }
  };
  const saveEdit = async (n: FeedbackItem) => {
    if (editing && (await updateFeedback(n, editing.d))) setEditing(null);
  };
  const shown = filterNotes(notes ?? [], { status: filter, type: typeFilter, area: areaFilter, search });
  const count = (s: FeedbackStatus) => (notes ?? []).filter((n) => n.data.status === s).length;
  const stamp = () => new Date().toISOString().slice(0, 10);
  const fmt = (ms: number) =>
    new Date(ms).toLocaleString(t.lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold">{t('fb.title')}</h1>
      <p className="flex items-start gap-2 text-sm text-sub" data-testid="fb-privacy">
        <ShieldCheck size={16} className="mt-0.5 shrink-0" aria-hidden /> {t('fb.privacy')}
      </p>
      <Card title={t('fb.new')}>
        <div className="flex flex-col gap-3">
          <NoteFields
            d={draft}
            set={(p) => {
              setDraft({ ...draft, ...p });
              setSaved(false);
            }}
            areaName={areaName}
            routes={routes}
            withStatus={false}
            prefix="fb"
          />
          <div className="flex flex-wrap items-center gap-2">
            <Btn variant="primary" disabled={!draft.text.trim()} onClick={() => void save()} data-testid="fb-save">
              {t('fb.save')}
            </Btn>
            <span className="text-xs text-sub">
              {draft.text.length} / {FEEDBACK_MAX_TEXT}
            </span>
            {saved && (
              <span role="status" className="text-sm text-sub" data-testid="fb-saved">
                {t('fb.saved')}
              </span>
            )}
          </div>
        </div>
      </Card>
      <Card
        title={t('fb.notes')}
        actions={
          <div className="flex flex-wrap gap-2">
            <Btn
              disabled={!notes?.length}
              onClick={() =>
                notes && download(`algevia-feedback-${stamp()}.json`, JSON.stringify(feedbackJson(notes), null, 2))
              }
              data-testid="fb-export-json"
            >
              <Download size={14} aria-hidden /> JSON
            </Btn>
            <Btn
              disabled={!notes?.length}
              onClick={() =>
                notes &&
                download(
                  `algevia-feedback-${stamp()}.md`,
                  feedbackMarkdown(notes, {
                    title: t('fb.title'),
                    exported: t('fb.exported'),
                    edited: t('fb.edited'),
                    status: statusName,
                    // normal priority is the default and says nothing
                    priority: (p) => (p === 'normal' ? '' : t(`fb.priority.${p}`)),
                    none: t('fb.none'),
                    type: typeName,
                    area: areaName,
                  }),
                  'text/markdown',
                )
              }
              data-testid="fb-export-md"
            >
              <FileText size={14} aria-hidden /> Markdown
            </Btn>
          </div>
        }
      >
        <div className="mb-3 flex flex-wrap gap-1" role="group" aria-label={t('fb.filter')}>
          {([...FEEDBACK_STATUSES, 'all'] as const).map((f) => (
            <Btn
              key={f}
              variant={filter === f ? 'primary' : 'ghost'}
              aria-pressed={filter === f}
              onClick={() => setFilter(f)}
              data-testid={`fb-filter-${f}`}
            >
              {f === 'all' ? t('fb.all') : statusName(f)}
              {f !== 'all' && ` (${count(f)})`}
            </Btn>
          ))}
        </div>
        <div className="mb-3 grid gap-3 sm:grid-cols-3">
          <Field label={t('fb.search')}>
            <input
              type="search"
              value={search}
              dir="auto"
              onChange={(e) => setSearch(e.target.value)}
              className={inputClass}
              data-testid="fb-search"
            />
          </Field>
          <Field label={t('fb.type')}>
            <Select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as FeedbackType | 'all')}
              data-testid="fb-filter-type"
            >
              <option value="all">{t('fb.all')}</option>
              {FEEDBACK_TYPES.map((x) => (
                <option key={x} value={x}>
                  {typeName(x)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('fb.area')}>
            <Select value={areaFilter} onChange={(e) => setAreaFilter(e.target.value)} data-testid="fb-filter-area">
              <option value="all">{t('fb.all')}</option>
              <option value="">{t('fb.areaAll')}</option>
              {routes.map((r) => (
                <option key={r} value={r}>
                  {areaName(r)}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        {notes === null ? (
          <p className="text-sub">{t('common.loading')}</p>
        ) : !shown.length ? (
          <p className="text-sm text-sub" data-testid="fb-empty">
            {t('fb.none')}
          </p>
        ) : (
          <ul className="flex flex-col gap-2" data-testid="fb-list">
            {shown.map((n) =>
              editing?.id === n.id ? (
                <li key={n.id} className="rounded-md border border-accent p-3" data-testid="fb-note">
                  <NoteFields
                    d={editing.d}
                    set={(p) => setEditing({ id: n.id, d: { ...editing.d, ...p } })}
                    areaName={areaName}
                    routes={routes}
                    withStatus
                    prefix="fb-edit"
                  />
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Btn
                      variant="primary"
                      disabled={!editing.d.text.trim()}
                      onClick={() => void saveEdit(n)}
                      data-testid="fb-edit-save"
                    >
                      {t('fb.saveChanges')}
                    </Btn>
                    <Btn variant="ghost" onClick={() => setEditing(null)} data-testid="fb-edit-cancel">
                      {t('fb.cancel')}
                    </Btn>
                  </div>
                </li>
              ) : (
                <li
                  key={n.id}
                  className={`rounded-md border border-line p-3 ${
                    n.data.status === 'done' || n.data.status === 'deferred' ? 'opacity-70' : ''
                  }`}
                  data-testid="fb-note"
                >
                  <div className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-sub">
                    <span className="rounded bg-muted px-1.5 py-0.5 font-medium text-ink">{typeName(n.data.type)}</span>
                    {n.data.priority !== 'normal' && (
                      <span
                        className={`rounded px-1.5 py-0.5 font-medium ${
                          n.data.priority === 'high'
                            ? 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200'
                            : 'bg-muted'
                        }`}
                        data-testid="fb-note-priority"
                      >
                        {t(`fb.priority.${n.data.priority}`)}
                      </span>
                    )}
                    <span>{areaName(n.data.area)}</span>
                    <span>{fmt(n.data.createdAt)}</span>
                    {n.data.editedAt !== undefined && (
                      <span data-testid="fb-edited">{`${t('fb.edited')} ${fmt(n.data.editedAt)}`}</span>
                    )}
                    {n.data.status !== 'open' && (
                      <span className="inline-flex items-center gap-1" data-testid="fb-status">
                        {n.data.status === 'done' && <CheckCircle2 size={12} aria-hidden />} {statusName(n.data.status)}
                      </span>
                    )}
                  </div>
                  {n.data.title && (
                    <p className="font-semibold" dir="auto" data-testid="fb-note-title">
                      {n.data.title}
                    </p>
                  )}
                  <p className="whitespace-pre-wrap break-words text-sm" dir="auto">
                    {n.data.text}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {n.data.status === 'open' || n.data.status === 'in_progress' ? (
                      <Btn variant="ghost" onClick={() => void setFeedbackStatus(n, 'done')} data-testid="fb-mark-done">
                        <CheckCircle2 size={14} aria-hidden /> {t('fb.markDone')}
                      </Btn>
                    ) : (
                      <Btn variant="ghost" onClick={() => void setFeedbackStatus(n, 'open')} data-testid="fb-reopen">
                        <RotateCcw size={14} aria-hidden /> {t('fb.reopen')}
                      </Btn>
                    )}
                    <Btn
                      variant="ghost"
                      onClick={() => setEditing({ id: n.id, d: { ...n.data } })}
                      data-testid="fb-edit"
                    >
                      <Pencil size={14} aria-hidden /> {t('fb.edit')}
                    </Btn>
                    <DeleteButton onDelete={() => void removeFeedback(n.id)} testId="fb-delete" />
                  </div>
                </li>
              ),
            )}
          </ul>
        )}
      </Card>
    </div>
  );
}
